"""Train and evaluate crop recommendation models on ml/data/Crop_recommendation.csv."""

from __future__ import annotations

import json
from pathlib import Path

import joblib
import matplotlib
import numpy as np
import pandas as pd
from sklearn.ensemble import RandomForestClassifier
from sklearn.inspection import permutation_importance
from sklearn.linear_model import LogisticRegression
from sklearn.metrics import (
    accuracy_score,
    classification_report,
    confusion_matrix,
    f1_score,
)
from sklearn.model_selection import StratifiedKFold, cross_validate, train_test_split
from sklearn.neighbors import KNeighborsClassifier
from sklearn.pipeline import Pipeline
from sklearn.preprocessing import StandardScaler
from sklearn.tree import DecisionTreeClassifier

matplotlib.use("Agg")
import matplotlib.pyplot as plt

RANDOM_STATE = 42
FEATURE_COLUMNS = ["N", "P", "K", "temperature", "humidity", "ph", "rainfall"]
TARGET_COLUMN = "label"

BASE_DIR = Path(__file__).resolve().parent
DATA_PATH = BASE_DIR / "data" / "Crop_recommendation.csv"
ARTIFACTS_DIR = BASE_DIR / "artifacts"


def save_confusion_matrix_plot(
    cm: np.ndarray, classes: list[str], output_path: Path, model_name: str
) -> None:
    fig, ax = plt.subplots(figsize=(12, 10))
    im = ax.imshow(cm, interpolation="nearest", cmap="Greens")
    fig.colorbar(im, ax=ax, fraction=0.046, pad=0.04)

    ax.set(
        xticks=np.arange(len(classes)),
        yticks=np.arange(len(classes)),
        xticklabels=classes,
        yticklabels=classes,
        xlabel="Predicted Crop",
        ylabel="Actual Crop",
        title=f"Test Set Confusion Matrix — {model_name}",
    )
    plt.setp(ax.get_xticklabels(), rotation=45, ha="right", rotation_mode="anchor", fontsize=8)
    plt.setp(ax.get_yticklabels(), fontsize=8)

    thresh = cm.max() / 2.0 if cm.size else 0
    for i in range(cm.shape[0]):
        for j in range(cm.shape[1]):
            val = cm[i, j]
            if val > 0:
                ax.text(
                    j,
                    i,
                    str(val),
                    ha="center",
                    va="center",
                    fontsize=7,
                    color="white" if val > thresh else "#13221B",
                )

    fig.tight_layout()
    fig.savefig(output_path, dpi=160)
    plt.close(fig)


def save_feature_importance_plot(
    importances: np.ndarray,
    features: list[str],
    output_path: Path,
    model_name: str,
) -> dict[str, float]:
    order = np.argsort(importances)
    sorted_features = [features[i] for i in order]
    sorted_values = importances[order]

    fig, ax = plt.subplots(figsize=(8, 5))
    ax.barh(sorted_features, sorted_values, color="#1B523E")
    ax.set_xlabel("Relative Importance")
    ax.set_title(f"Feature Importance — {model_name}")
    ax.grid(axis="x", linestyle="--", alpha=0.4)

    for idx, val in enumerate(sorted_values):
        ax.text(val + 0.005, idx, f"{val:.3f}", va="center", fontsize=9)

    ax.set_xlim(0, max(sorted_values) * 1.18 if len(sorted_values) else 1)
    fig.tight_layout()
    fig.savefig(output_path, dpi=160)
    plt.close(fig)

    return {
        features[i]: round(float(importances[i]), 6)
        for i in np.argsort(-importances)
    }


def main() -> None:
    ARTIFACTS_DIR.mkdir(parents=True, exist_ok=True)

    df = pd.read_csv(DATA_PATH)
    missing_counts = {col: int(cnt) for col, cnt in df.isna().sum().items()}
    duplicate_count = int(df.duplicated().sum())
    class_counts = {str(k): int(v) for k, v in df[TARGET_COLUMN].value_counts().sort_index().items()}

    feature_ranges = {
        col: {
            "min": round(float(df[col].min()), 4),
            "max": round(float(df[col].max()), 4),
            "mean": round(float(df[col].mean()), 4),
        }
        for col in FEATURE_COLUMNS
    }

    print("=== Dataset Checks ===")
    print(f"Rows: {len(df)}, Columns: {list(df.columns)}")
    print(f"Missing values: {sum(missing_counts.values())} ({missing_counts})")
    print(f"Duplicate rows: {duplicate_count}")
    print(
        f"Classes: {len(class_counts)} | Min count: {min(class_counts.values())} | "
        f"Max count: {max(class_counts.values())}"
    )

    X = df[FEATURE_COLUMNS]
    y = df[TARGET_COLUMN]

    X_train, X_test, y_train, y_test = train_test_split(
        X,
        y,
        test_size=0.20,
        random_state=RANDOM_STATE,
        stratify=y,
    )
    print(f"\nStratified 80/20 split -> Train: {len(X_train)}, Test: {len(X_test)}")

    candidates = {
        "Logistic Regression": Pipeline(
            [
                ("scaler", StandardScaler()),
                ("clf", LogisticRegression(max_iter=2000, random_state=RANDOM_STATE)),
            ]
        ),
        "KNN": Pipeline(
            [
                ("scaler", StandardScaler()),
                ("clf", KNeighborsClassifier(n_neighbors=5)),
            ]
        ),
        "Decision Tree": DecisionTreeClassifier(random_state=RANDOM_STATE),
        "Random Forest": RandomForestClassifier(
            n_estimators=200, random_state=RANDOM_STATE, n_jobs=-1
        ),
    }

    cv = StratifiedKFold(n_splits=5, shuffle=True, random_state=RANDOM_STATE)
    cv_results: dict[str, dict[str, float]] = {}

    print("\n=== 5-Fold Cross-Validation (Training Set Only) ===")
    for name, estimator in candidates.items():
        scores = cross_validate(
            estimator,
            X_train,
            y_train,
            cv=cv,
            scoring={"accuracy": "accuracy", "macro_f1": "f1_macro"},
            n_jobs=-1,
        )
        acc_mean = float(scores["test_accuracy"].mean())
        acc_std = float(scores["test_accuracy"].std())
        f1_mean = float(scores["test_macro_f1"].mean())
        f1_std = float(scores["test_macro_f1"].std())

        cv_results[name] = {
            "cv_accuracy_mean": round(acc_mean, 6),
            "cv_accuracy_std": round(acc_std, 6),
            "cv_macro_f1_mean": round(f1_mean, 6),
            "cv_macro_f1_std": round(f1_std, 6),
        }
        print(
            f"- {name:<20} | Accuracy: {acc_mean:.4f} (+/- {acc_std:.4f}) | "
            f"Macro F1: {f1_mean:.4f} (+/- {f1_std:.4f})"
        )

    best_name = max(
        cv_results.keys(),
        key=lambda k: (cv_results[k]["cv_accuracy_mean"], cv_results[k]["cv_macro_f1_mean"]),
    )
    best_estimator = candidates[best_name]
    best_estimator.fit(X_train, y_train)

    y_pred = best_estimator.predict(X_test)
    test_accuracy = float(accuracy_score(y_test, y_pred))
    test_macro_f1 = float(f1_score(y_test, y_pred, average="macro"))
    classes = sorted(class_counts.keys())
    cm = confusion_matrix(y_test, y_pred, labels=classes)
    report = classification_report(y_test, y_pred, output_dict=True)

    print(f"\n=== Best Model: {best_name} ===")
    print(f"Held-out Test Accuracy: {test_accuracy:.4f}")
    print(f"Held-out Test Macro F1: {test_macro_f1:.4f}")

    # Save model
    model_path = ARTIFACTS_DIR / "model.joblib"
    joblib.dump(best_estimator, model_path)

    # Save confusion matrix chart
    cm_path = ARTIFACTS_DIR / "confusion_matrix.png"
    save_confusion_matrix_plot(cm, classes, cm_path, best_name)

    # Compute & save feature importance chart
    if hasattr(best_estimator, "feature_importances_"):
        importances = np.asarray(best_estimator.feature_importances_, dtype=float)
    else:
        perm = permutation_importance(
            best_estimator,
            X_test,
            y_test,
            n_repeats=10,
            random_state=RANDOM_STATE,
            n_jobs=-1,
        )
        importances = np.maximum(0.0, perm.importances_mean)

    fi_path = ARTIFACTS_DIR / "feature_importance.png"
    feature_importances = save_feature_importance_plot(
        importances, FEATURE_COLUMNS, fi_path, best_name
    )

    metrics = {
        "dataset": {
            "path": "ml/data/Crop_recommendation.csv",
            "rows": int(len(df)),
            "features": FEATURE_COLUMNS,
            "num_classes": len(classes),
            "classes": classes,
            "missing_values": missing_counts,
            "duplicate_rows": duplicate_count,
            "class_counts": class_counts,
            "feature_ranges": feature_ranges,
        },
        "split": {
            "strategy": "stratified_80_20",
            "random_state": RANDOM_STATE,
            "train_rows": int(len(X_train)),
            "test_rows": int(len(X_test)),
        },
        "cv_comparison": cv_results,
        "best_model": {
            "name": best_name,
            "test_accuracy": round(test_accuracy, 6),
            "test_macro_f1": round(test_macro_f1, 6),
            "feature_importances": feature_importances,
            "per_class_report": report,
        },
    }

    metrics_path = ARTIFACTS_DIR / "metrics.json"
    metrics_path.write_text(json.dumps(metrics, indent=2), encoding="utf-8")
    print(f"\nSaved artifacts to {ARTIFACTS_DIR}")


if __name__ == "__main__":
    main()
