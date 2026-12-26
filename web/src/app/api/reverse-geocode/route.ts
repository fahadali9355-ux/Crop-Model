import { NextRequest, NextResponse } from "next/server";

const reverseGeocodeCache = new Map<string, string | null>();
const MAX_CACHE_ENTRIES = 500;
let lastNominatimRequestAt = 0;

function formatNominatimLabel(data: Record<string, unknown>): string | null {
  const address = data.address as Record<string, unknown> | undefined;
  if (address && typeof address === "object") {
    const area =
      address.neighbourhood ??
      address.hamlet ??
      address.suburb ??
      address.village ??
      address.subdistrict;
    const city =
      address.city ??
      address.town ??
      address.city_district ??
      address.municipality ??
      address.district ??
      address.county;
    const state = address.state ?? address.region ?? address.province;
    const country = address.country;

    const rawParts =
      area && city && state
        ? [area, city, state]
        : [area, city, state, country];

    const parts = rawParts
      .filter((p): p is string => typeof p === "string" && p.trim().length > 0)
      .map((p) => p.trim());

    if (parts.length > 0) {
      return Array.from(new Set(parts)).join(", ");
    }
  }

  if (typeof data.display_name === "string" && data.display_name.trim().length > 0) {
    return data.display_name.trim();
  }

  return null;
}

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

  const cacheKey = `v2:zoom14:${lat.toFixed(4)},${lon.toFixed(4)}`;
  if (reverseGeocodeCache.has(cacheKey)) {
    return NextResponse.json(
      { label: reverseGeocodeCache.get(cacheKey) ?? null },
      { headers: { "Cache-Control": "public, max-age=1800" } }
    );
  }

  // Respect Nominatim usage policy: max 1 request per second
  const now = Date.now();
  const elapsed = now - lastNominatimRequestAt;
  if (elapsed < 1000) {
    await new Promise((resolve) => setTimeout(resolve, 1000 - elapsed));
  }
  lastNominatimRequestAt = Date.now();

  const url = `https://nominatim.openstreetmap.org/reverse?lat=${encodeURIComponent(
    String(lat)
  )}&lon=${encodeURIComponent(String(lon))}&format=jsonv2&accept-language=en&zoom=14&addressdetails=1`;

  try {
    const response = await fetch(url, {
      cache: "no-store",
      headers: {
        "User-Agent": "CropLandAnalyzer/1.0 (crop-model-web)",
        Accept: "application/json",
      },
      signal: AbortSignal.timeout(8000),
    });

    if (!response.ok) {
      return NextResponse.json({ label: null });
    }

    const data = (await response.json()) as Record<string, unknown>;
    const label = formatNominatimLabel(data);

    if (reverseGeocodeCache.size >= MAX_CACHE_ENTRIES) {
      const oldestKey = reverseGeocodeCache.keys().next().value;
      if (oldestKey !== undefined) {
        reverseGeocodeCache.delete(oldestKey);
      }
    }
    reverseGeocodeCache.set(cacheKey, label);

    return NextResponse.json(
      { label },
      { headers: { "Cache-Control": "public, max-age=1800" } }
    );
  } catch {
    return NextResponse.json({ label: null });
  }
}
