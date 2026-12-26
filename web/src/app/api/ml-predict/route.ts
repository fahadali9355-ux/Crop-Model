import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";

const MlPredictSchema = z.object({
  N: z.number().min(0, "N must be at least 0").max(200, "N must be at most 200"),
  P: z.number().min(0, "P must be at least 0").max(200, "P must be at most 200"),
  K: z.number().min(0, "K must be at least 0").max(250, "K must be at most 250"),
  temperature: z
    .number()
    .min(-10, "Temperature must be at least -10 °C")
    .max(60, "Temperature must be at most 60 °C"),
  humidity: z
    .number()
    .min(0, "Humidity must be at least 0%")
    .max(100, "Humidity must be at most 100%"),
  ph: z.number().min(0, "pH must be at least 0").max(14, "pH must be at most 14"),
  rainfall: z
    .number()
    .min(0, "Rainfall must be at least 0 mm")
    .max(1000, "Rainfall must be at most 1000 mm"),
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
