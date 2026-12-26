import { NextRequest, NextResponse } from "next/server";
import { getWeatherByLocation } from "../../../../../src/index.js";

export async function GET(request: NextRequest) {
  const latRaw = request.nextUrl.searchParams.get("lat");
  const lonRaw = request.nextUrl.searchParams.get("lon");

  const lat = latRaw !== null && latRaw.trim() !== "" ? Number(latRaw) : NaN;
  const lon = lonRaw !== null && lonRaw.trim() !== "" ? Number(lonRaw) : NaN;

  if (
    !Number.isFinite(lat) ||
    !Number.isFinite(lon) ||
    lat < -90 ||
    lat > 90 ||
    lon < -180 ||
    lon > 180
  ) {
    return NextResponse.json(
      { error: "Valid lat and lon query parameters are required." },
      { status: 400 }
    );
  }

  try {
    const weather = await getWeatherByLocation(lat, lon);
    return NextResponse.json(
      {
        temperature: weather.temperature,
        humidity: weather.humidity,
        rainfall: weather.rainfall,
      },
      { headers: { "Cache-Control": "public, max-age=300" } }
    );
  } catch (err) {
    const message =
      err instanceof Error ? err.message : "Failed to fetch live weather.";
    return NextResponse.json({ error: message }, { status: 502 });
  }
}
