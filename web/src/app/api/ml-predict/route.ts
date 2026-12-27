import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { ML_FIELD_LIMITS } from "@/lib/validation";

const finiteNum = (min: number, max: number, label: string) =>
  z
    .number()
    .refine(Number.isFinite, `${label} must be a valid number`)
    .min(min, `${label} must be at least ${min}`)
    .max(max, `${label} must be at most ${max}`);

const MlPredictSchema = z.object({
  N: finiteNum(ML_FIELD_LIMITS.N.min, ML_FIELD_LIMITS.N.max, "N"),
  P: finiteNum(ML_FIELD_LIMITS.P.min, ML_FIELD_LIMITS.P.max, "P"),
  K: finiteNum(ML_FIELD_LIMITS.K.min, ML_FIELD_LIMITS.K.max, "K"),
  temperature: finiteNum(
    ML_FIELD_LIMITS.temperature.min,
    ML_FIELD_LIMITS.temperature.max,
    "Temperature"
  ),
  humidity: finiteNum(
    ML_FIELD_LIMITS.humidity.min,
    ML_FIELD_LIMITS.humidity.max,
    "Humidity"
  ),
  ph: finiteNum(ML_FIELD_LIMITS.ph.min, ML_FIELD_LIMITS.ph.max, "pH"),
  rainfall: finiteNum(
    ML_FIELD_LIMITS.rainfall.min,
    ML_FIELD_LIMITS.rainfall.max,
    "Rainfall"
  ),
});

const ML_API_URL = process.env.ML_API_URL ?? "http://127.0.0.1:8000";

export async function POST(request: NextRequest) {
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json(
      { error: "Invalid JSON request body." },
      { status: 400 }
    );
  }

  const parsed = MlPredictSchema.safeParse(body);
  if (!parsed.success) {
    const first = parsed.error.issues[0];
    return NextResponse.json(
      {
        error: first?.message ?? "Invalid numeric input for ML prediction.",
        issues: parsed.error.issues,
      },
      { status: 400 }
    );
  }

  try {
    const upstream = await fetch(`${ML_API_URL}/predict`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(parsed.data),
      cache: "no-store",
      signal: AbortSignal.timeout(5000),
    });

    const data = await upstream.json().catch(() => null);

    if (!upstream.ok) {
      const detail =
        data && typeof data === "object" && "detail" in data
          ? String(data.detail)
          : "ML API returned an error.";
      return NextResponse.json(
        { error: detail, mlUnavailable: upstream.status >= 500 },
        { status: upstream.status }
      );
    }

    return NextResponse.json(data);
  } catch {
    return NextResponse.json(
      {
        error:
          "ML prediction service is not running on http://127.0.0.1:8000. Start it with: ml\\.venv\\Scripts\\python.exe -m uvicorn ml.api:app --host 127.0.0.1 --port 8000",
        mlUnavailable: true,
      },
      { status: 503 }
    );
  }
}
