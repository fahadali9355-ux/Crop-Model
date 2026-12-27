import { NextRequest, NextResponse } from "next/server";
import {
  AnalyzeLandSchema,
  analyzeLand,
  getAllCrops,
  getSeasonalClimateAverage,
  getWeatherByLocation,
  rankCrops,
  type UserLandInput,
} from "../../../../../src/index.js";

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

  if (!body || typeof body !== "object" || Array.isArray(body)) {
    return NextResponse.json(
      { error: "Request body must be a JSON object." },
      { status: 400 }
    );
  }

  for (const [key, val] of Object.entries(body as Record<string, unknown>)) {
    if (typeof val === "string" && val.trim() === "") {
      return NextResponse.json(
        { error: `Field "${key}" must not be an empty string.` },
        { status: 400 }
      );
    }
  }

  const parsed = AnalyzeLandSchema.safeParse(body);
  if (!parsed.success) {
    const firstIssue = parsed.error.issues[0];
    const field = firstIssue?.path?.[0] ? String(firstIssue.path[0]) : "input";
    return NextResponse.json(
      {
        error: firstIssue?.message
          ? `Invalid ${field}: ${firstIssue.message}`
          : "Validation failed for land analysis input.",
        issues: parsed.error.issues,
      },
      { status: 400 }
    );
  }

  try {
    // Warm both Open-Meteo endpoints in parallel so analyzeLand hits the
    // in-memory 30-minute weather caches instead of waiting sequentially.
    await Promise.allSettled([
      getWeatherByLocation(parsed.data.latitude, parsed.data.longitude),
      getSeasonalClimateAverage(parsed.data.latitude, parsed.data.longitude),
    ]);

    const output = await analyzeLand(parsed.data);

    // Re-use the exact detected conditions from analyzeLand to include full
    // ScoredCrop breakdown fields (humidityScore, npkAdjustment, salinityAdjustment,
    // growthForm, spacingMeters) without duplicating any scoring logic.
    const effectivePreviousCrop =
      parsed.data.category === "FRUIT" ? undefined : parsed.data.previousCrop;

    const userInput: UserLandInput = {
      soilType: parsed.data.soilType,
      soilPh: parsed.data.soilPh ?? undefined,
      temperature: output.detectedConditions.seasonalAvgTemperature,
      rainfall: output.detectedConditions.rainfall,
      humidity: output.detectedConditions.humidity,
      waterAvailability: parsed.data.waterAvailability,
      season: output.detectedConditions.season,
      category: parsed.data.category,
      previousCrop: effectivePreviousCrop || undefined,
      nitrogenLevel: parsed.data.nitrogenLevel || undefined,
      phosphorusLevel: parsed.data.phosphorusLevel || undefined,
      potassiumLevel: parsed.data.potassiumLevel || undefined,
      soilSalinity: parsed.data.soilSalinity || undefined,
    };

    const recommendations = rankCrops(userInput, getAllCrops());

    return NextResponse.json({
      location: output.location,
      detectedConditions: output.detectedConditions,
      category: output.category,
      recommendations,
    });
  } catch (err) {
    const message =
      err instanceof Error ? err.message : "Failed to analyze land conditions.";
    const isWeatherError =
      message.toLowerCase().includes("weather") ||
      message.toLowerCase().includes("open-meteo") ||
      message.toLowerCase().includes("fetch");

    return NextResponse.json(
      {
        error: isWeatherError
          ? "We couldn't fetch live weather data for this location. Please try again."
          : message,
      },
      { status: isWeatherError ? 502 : 500 }
    );
  }
}
