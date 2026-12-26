# Crop & Land Analyzer (`crop-model`)

Standalone extraction of the Crop & Land Analyzer module from the LandCraft codebase.

> **Important:** The current system is **rule-based**, not a trained machine-learning model. It scores crops deterministically using weighted distance/matching rules across soil type, pH, temperature, water availability, growing season, humidity, crop rotation, NPK levels, and salinity tolerance.

---

## Setup

From the `crop-model` directory (PowerShell):

```powershell
cd crop-model
npm install
```

No environment variables or API keys are required (Open-Meteo APIs are free and keyless). See [.env.example](.env.example).

---

## How to Run & Test

```powershell
cd crop-model
npm run typecheck
npm test
```

### Interactive CLI

```powershell
npm run try
```

### Web UI (`web/`)

From the repository root (PowerShell):

```powershell
cd web
npm install
npm run dev
```

Then open [http://localhost:3000](http://localhost:3000) in your browser.

To typecheck and build `web/` for production:

```powershell
cd web
npm run typecheck
npm run build
```

---

## Machine Learning Recommender (`ml/`)

The ML recommender is the primary crop predictor in the web UI, trained on `ml/data/Crop_recommendation.csv` (**2,200 rows, 22 crops**, 100 samples per class, 0 missing values, 0 duplicates).

- **Dataset Source:** Crop Recommendation Dataset on Kaggle by **Atharva Ingle** (`N`, `P`, `K` content ratio dataset values, `temperature` in °C, `humidity` in %, `ph`, `rainfall` in mm, `label`).

### Setup & Train (`ml/`)

From the repository root (PowerShell):

```powershell
py -3.13 -m venv ml\.venv
ml\.venv\Scripts\python.exe -m pip install -r ml\requirements.txt
ml\.venv\Scripts\python.exe ml\train.py
```

Artifacts are saved to `ml/artifacts/`: `model.joblib`, `metrics.json`, `confusion_matrix.png`, and `feature_importance.png`.

### Run the ML Inference API (`127.0.0.1:8000`)

```powershell
ml\.venv\Scripts\python.exe -m uvicorn ml.api:app --host 127.0.0.1 --port 8000
```

### Model Comparison (5-Fold Stratified CV on 1,760 Training Rows)

| Model | CV Accuracy (Mean ± Std) | CV Macro F1 (Mean ± Std) |
| :--- | :--- | :--- |
| Logistic Regression (StandardScaler) | `0.9682 ± 0.0066` | `0.9678 ± 0.0068` |
| KNN (StandardScaler, k=5) | `0.9653 ± 0.0121` | `0.9650 ± 0.0124` |
| Decision Tree | `0.9852 ± 0.0068` | `0.9852 ± 0.0068` |
| **Random Forest (200 trees)** | **`0.9943 ± 0.0048`** | **`0.9943 ± 0.0048`** |

- **Selected Model:** Random Forest — **Held-out Test Accuracy (440 rows): `0.9955`**, **Test Macro F1: `0.9955`**.

### ML Limitations

1. **Synthetic/curated dataset:** The Kaggle dataset has cleanly separated clusters for 22 crops; real-world field data with noisy soil tests will have lower accuracy than `99.55%`.
2. **22-crop scope:** Only the 22 crops in `Crop_recommendation.csv` can be predicted by the ML model (whereas the rule-based comparison covers 95 Pakistan-oriented crops/fruits/fodders).
3. **Rainfall unit mismatch with live weather:** The ML model expects seasonal/annual rainfall in `mm` (`20–299 mm` in the dataset), whereas live Open-Meteo current rainfall is instantaneous/hourly `mm`.
4. **No soil texture/salinity/rotation features:** The ML model uses `N`, `P`, `K`, `temperature`, `humidity`, `ph`, and `rainfall` only; soil type, salinity, and previous crop are evaluated only in the rule-based comparison.

---

## Input & Output Format

### `analyzeLand(input, options?)`

Single entry point in [src/index.ts](src/index.ts) supporting two modes:
- **Live mode (default):** Fetches current weather, 5-year 3-month seasonal average temperature (falling back to current temperature if the archive API fails), and current season from Open-Meteo.
- **Deterministic / offline mode:** Pass `options.weather` with injected `current` weather, optional `seasonalAvgTemperature`, and optional `season` or `date`.

#### Input (`AnalyzerInput`)

| Field | Type | Required | Description |
| :--- | :--- | :--- | :--- |
| `latitude` | `number` (`-90` to `90`) | Yes | Site latitude |
| `longitude` | `number` (`-180` to `180`) | Yes | Site longitude |
| `soilType` | `"CLAY" \| "SANDY" \| "LOAMY" \| "SILTY" \| "PEATY" \| "CHALKY"` | Yes | Land soil type |
| `soilPh` | `number \| null` (`0` to `14`) | No | Soil pH (defaults to 14/18 pts when omitted) |
| `waterAvailability` | `"LOW" \| "MEDIUM" \| "HIGH"` | Yes | Available irrigation/water level |
| `category` | `"FRUIT" \| "CROP" \| "FODDER"` | Yes | Crop category to rank |
| `previousCrop` | `string \| null` | No | Prior crop name for rotation adjustment (ignored for `FRUIT`) |
| `nitrogenLevel` | `"LOW" \| "MEDIUM" \| "HIGH" \| null` | No | Optional soil nitrogen level |
| `phosphorusLevel` | `"LOW" \| "MEDIUM" \| "HIGH" \| null` | No | Optional soil phosphorus level |
| `potassiumLevel` | `"LOW" \| "MEDIUM" \| "HIGH" \| null` | No | Optional soil potassium level |
| `soilSalinity` | `"NORMAL" \| "SLIGHT" \| "MODERATE" \| "HIGH" \| null` | No | Optional soil salinity level |

#### Output (`AnalyzerOutput`)

```json
{
  "location": { "latitude": 31.4504, "longitude": 73.135 },
  "detectedConditions": {
    "temperature": 29.5,
    "seasonalAvgTemperature": 32,
    "humidity": 65,
    "rainfall": 12,
    "season": "KHARIF"
  },
  "category": "CROP",
  "recommendations": [
    {
      "cropName": "Rice (Basmati)",
      "matchLabel": "96.5% Match",
      "reason": "Ideal soil match, optimal soil pH, perfect temperature range",
      "breakdown": {
        "soilScore": 22,
        "phScore": 17.1,
        "tempScore": 17.4,
        "waterScore": 18,
        "seasonScore": 14,
        "rotationAdjustment": 8
      }
    }
  ]
}
```

### Additional Exports

- `rankCrops(userInput, allCrops)` & `calculateCropScore(userInput, crop)` — direct scoring functions returning full `ScoredCrop` objects (including `totalScore`, `humidityScore`, `npkAdjustment`, `salinityAdjustment`, `growthForm`, `spacingMeters`).
- `getAllCrops()` — returns the bundled 95-crop dataset (`34` `FRUIT`, `46` `CROP`, `15` `FODDER`).
- `searchLocations(query)` — Open-Meteo geocoding lookup.
- `getWeatherByLocation(lat, lng)`, `getSeasonalClimateAverage(lat, lng)`, `getCurrentSeason(date?)`.

---

## Copied / Extracted Files & Original Paths

| File in `crop-model/` | Original Path in Repository | Notes |
| :--- | :--- | :--- |
| `src/data/crops.json` | `prisma/crop-seed-data.json` | Verbatim copy (95 crops; `prisma/seed.ts` applies no transforms or defaults) |
| `src/scoring/cropScoring.ts` | `server/services/cropScoringService.ts` | Identical scoring logic; `@prisma/client` types replaced with local `src/types/` |
| `src/services/weather.ts` | `server/services/weatherService.ts` | Copied Open-Meteo weather, seasonal archive average, and season helper |
| `src/services/geocoding.ts` | `server/services/geocodingService.ts` | Copied Open-Meteo geocoding search |
| `src/types/crop.ts` | `prisma/schema.prisma` | Extracted `Crop` interface and crop enums |
| `src/index.ts` | `server/controllers/cropAnalyzer.ts` | Extracted `AnalyzeLandSchema` validation and `analyzeLand` orchestration (without Express/Prisma/auth) |

---

## Limitations

1. **Rule-based scoring:** Weights and thresholds are hand-tuned heuristics, not learned parameters from yield/outcome data.
2. **Season mapping:** `getCurrentSeason` uses a simplified Pakistan-specific month rule (`Nov–Mar` = `RABI`, `Apr–Oct` = `KHARIF`).
3. **Dataset source:** `src/data/crops.json` is a static copy of `prisma/crop-seed-data.json`. A live PostgreSQL database may differ if records were edited directly after seeding.
4. **Live weather dependency:** Live mode requires outbound HTTPS access to `api.open-meteo.com` and `archive-api.open-meteo.com`; use `options.weather` for offline or reproducible runs.
