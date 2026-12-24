import type { LocationResult } from "../types/analyzer.js";

const geocodeCache = new Map<string, LocationResult[]>();

/**
 * Searches for locations matching the given query using Open-Meteo's free
 * geocoding API (https://geocoding-api.open-meteo.com). No API key required.
 *
 * Returns up to 5 results, or an empty array if no matches found.
 */
export async function searchLocations(query: string): Promise<LocationResult[]> {
  const normalizedQuery = query.trim().toLowerCase();

  // Compute 30-minute time bucket
  const now = new Date();
  const minutes = now.getMinutes();
  const roundedMinutes = Math.floor(minutes / 30) * 30;
  const timeBucket = new Date(
    now.getFullYear(),
    now.getMonth(),
    now.getDate(),
    now.getHours(),
    roundedMinutes,
    0,
    0
  ).getTime();

  const cacheKey = `${normalizedQuery},${timeBucket}`;

  // Check cache
  if (geocodeCache.has(cacheKey)) {
    console.log(`[geocoding cache hit] "${normalizedQuery}" (bucket: ${timeBucket})`);
    return geocodeCache.get(cacheKey)!;
  }

  console.log(`[geocoding cache miss] "${normalizedQuery}" (bucket: ${timeBucket})`);

  const url = `https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(query)}&count=5&language=en&format=json`;

  try {
    const response = await fetch(url, { signal: AbortSignal.timeout(8000) });

    if (!response.ok) {
      console.error(`[GeocodingService] API responded with status ${response.status}`);
      throw new Error(`Geocoding API error: ${response.status}`);
    }

    const data: any = await response.json();

    if (!data.results || !Array.isArray(data.results)) {
      // No results — set empty in cache to prevent repeated useless API calls
      geocodeCache.set(cacheKey, []);
      return [];
    }

    const results = data.results.map((r: any): LocationResult => ({
      name: r.name ?? "Unknown",
      admin1: r.admin1 ?? "",
      country: r.country ?? "",
      latitude: r.latitude,
      longitude: r.longitude,
    }));

    // Eviction if exceeds 500 entries
    if (geocodeCache.size >= 500) {
      const keysToDelete = Array.from(geocodeCache.keys()).slice(0, 250);
      for (const key of keysToDelete) {
        geocodeCache.delete(key);
      }
    }

    // Set cache
    geocodeCache.set(cacheKey, results);

    return results;
  } catch (error: any) {
    console.error("[GeocodingService] searchLocations failed:", error.message);
    throw new Error("Failed to reach geocoding service. Please try again.");
  }
}
