import type { ActiveSeason, WeatherData } from "../types/analyzer.js";

const weatherCache = new Map<string, WeatherData>();
const inFlightWeather = new Map<string, Promise<WeatherData>>();

/**
 * Fetches current weather data from Open-Meteo API for the given coordinates.
 */
export async function getWeatherByLocation(lat: number, lng: number): Promise<WeatherData> {
  const roundedLat = lat.toFixed(2);
  const roundedLng = lng.toFixed(2);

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

  const cacheKey = `${roundedLat},${roundedLng},${timeBucket}`;

  // Check cache
  if (weatherCache.has(cacheKey)) {
    console.log(`[weather cache hit] ${roundedLat},${roundedLng} (bucket: ${timeBucket})`);
    return weatherCache.get(cacheKey)!;
  }

  // Prevent cache stampede by sharing in-flight request
  if (inFlightWeather.has(cacheKey)) {
    console.log(`[weather cache stampede prevented] joining in-flight request for: ${cacheKey}`);
    return inFlightWeather.get(cacheKey)!;
  }

  console.log(`[weather cache miss] ${roundedLat},${roundedLng} (bucket: ${timeBucket})`);

  const url = `https://api.open-meteo.com/v1/forecast?latitude=${lat}&longitude=${lng}&current=temperature_2m,relative_humidity_2m&daily=precipitation_sum&timezone=auto&forecast_days=1`;

  const fetchPromise = (async () => {
    const response = await fetch(url);
    if (!response.ok) {
      throw new Error(`Open-Meteo API responded with status ${response.status}`);
    }

    const data: any = await response.json();

    if (!data.current || !data.daily) {
      throw new Error("Invalid response format from Open-Meteo API");
    }

    const temperature = data.current.temperature_2m;
    const humidity = data.current.relative_humidity_2m;
    const rainfall = data.daily.precipitation_sum?.[0] ?? 0;

    const result: WeatherData = {
      temperature,
      humidity,
      rainfall,
      fetchedAt: new Date(),
    };

    // Eviction if exceeds 500 entries
    if (weatherCache.size >= 500) {
      const keysToDelete = Array.from(weatherCache.keys()).slice(0, 250);
      for (const key of keysToDelete) {
        weatherCache.delete(key);
      }
    }

    // Set cache
    weatherCache.set(cacheKey, result);

    return result;
  })();

  inFlightWeather.set(cacheKey, fetchPromise);

  try {
    return await fetchPromise;
  } catch (error: any) {
    console.error("Weather fetch failed:", error);
    throw new Error(`Failed to fetch weather data: ${error.message}`);
  } finally {
    inFlightWeather.delete(cacheKey);
  }
}

/**
 * Resolves the current season for Pakistan based on the given date.
 * Sowing and harvesting season definitions:
 * - Rabi: Roughly mid-October to March (sowing Oct-Dec, harvest Mar-Apr)
 * - Kharif: Roughly April to September (sowing Apr-Jun, harvest Sep-Oct)
 * Simplified month-based check:
 * - Months 11, 12, 1, 2, 3 (November to March) -> RABI
 * - Months 4 to 10 (April to October) -> KHARIF
 * Note: This is a simplified approximation and can be refined later.
 */
export function getCurrentSeason(date: Date = new Date()): ActiveSeason {
  const month = date.getMonth() + 1; // 1-based month (1 = Jan, 12 = Dec)
  if (month === 11 || month === 12 || month === 1 || month === 2 || month === 3) {
    return "RABI";
  }
  return "KHARIF";
}

// Cache for historical averages: key: "lat,lng", value: { avgTemperature: number, dataYears: number, fetchedAt: number }
const climateCache = new Map<string, { avgTemperature: number; dataYears: number; fetchedAt: number }>();
const inFlightClimate = new Map<string, Promise<{ avgTemperature: number; dataYears: number }>>();

/**
 * Calculates the average temperature for the upcoming 3-month calendar range over the past 5 years.
 */
export async function getSeasonalClimateAverage(
  lat: number,
  lng: number
): Promise<{ avgTemperature: number; dataYears: number }> {
  const roundedLat = lat.toFixed(2);
  const roundedLng = lng.toFixed(2);
  const cacheKey = `${roundedLat},${roundedLng}`;

  const now = new Date();
  const cacheFreshnessWindow = 24 * 60 * 60 * 1000; // 24 hours

  if (climateCache.has(cacheKey)) {
    const cached = climateCache.get(cacheKey)!;
    if (now.getTime() - cached.fetchedAt < cacheFreshnessWindow) {
      console.log(`[climate cache hit] ${roundedLat},${roundedLng}`);
      return { avgTemperature: cached.avgTemperature, dataYears: cached.dataYears };
    }
  }

  // Prevent cache stampede by sharing in-flight request
  if (inFlightClimate.has(cacheKey)) {
    console.log(`[climate cache stampede prevented] joining in-flight request for: ${cacheKey}`);
    return inFlightClimate.get(cacheKey)!;
  }

  console.log(`[climate cache miss] ${roundedLat},${roundedLng}`);

  const startMonth = now.getMonth();
  const startDate = now.getDate();
  const startYear = now.getFullYear();

  // Past 5 years: from 5 years ago to 1 year ago
  const years = [1, 2, 3, 4, 5].map((offset) => startYear - offset);

  // Earliest start date (5 years ago today)
  const earliestStartDate = new Date(startYear - 5, startMonth, startDate);
  // Latest end date (1 year ago, 3 months from today)
  const latestEndDate = new Date(startYear - 1, startMonth + 3, startDate);

  const formatDate = (d: Date) => d.toISOString().split("T")[0];
  const sDateStr = formatDate(earliestStartDate);
  const eDateStr = formatDate(latestEndDate);

  const url = `https://archive-api.open-meteo.com/v1/archive?latitude=${lat}&longitude=${lng}&start_date=${sDateStr}&end_date=${eDateStr}&daily=temperature_2m_mean&timezone=auto`;

  const fetchPromise = (async () => {
    const response = await fetch(url);
    if (!response.ok) {
      throw new Error(`Open-Meteo Archive API responded with status ${response.status}`);
    }
    const data: any = await response.json();
    if (!data.daily || !data.daily.time || !data.daily.temperature_2m_mean) {
      throw new Error("Invalid daily data structure in Open-Meteo Archive response");
    }

    const times: string[] = data.daily.time;
    const temps: (number | null)[] = data.daily.temperature_2m_mean;

    // Define the 5 target year ranges: [rangeStart, rangeEnd]
    const ranges = years.map((Y) => {
      const rangeStart = new Date(Y, startMonth, startDate);
      const rangeEnd = new Date(Y, startMonth + 3, startDate);
      return { rangeStart, rangeEnd, year: Y };
    });

    let sumTemps = 0;
    let countTemps = 0;
    const contributingYears = new Set<number>();

    for (let i = 0; i < times.length; i++) {
      const tStr = times[i];
      const tempVal = temps[i];
      if (tempVal === null || tempVal === undefined) continue;

      // Parse date to check
      const dateParts = tStr.split("-").map(Number);
      const dateObj = new Date(dateParts[0], dateParts[1] - 1, dateParts[2]);

      // Check which year range it falls into
      for (const range of ranges) {
        if (dateObj >= range.rangeStart && dateObj <= range.rangeEnd) {
          sumTemps += tempVal;
          countTemps++;
          contributingYears.add(range.year);
          break;
        }
      }
    }

    if (countTemps === 0) {
      throw new Error("No daily temperature records found inside target ranges");
    }

    const avgTemperature = sumTemps / countTemps;
    const dataYears = contributingYears.size;

    const result = { avgTemperature, dataYears };

    // Eviction if exceeds 500 entries
    if (climateCache.size >= 500) {
      const keysToDelete = Array.from(climateCache.keys()).slice(0, 250);
      for (const key of keysToDelete) {
        climateCache.delete(key);
      }
    }

    climateCache.set(cacheKey, { ...result, fetchedAt: now.getTime() });

    return result;
  })();

  inFlightClimate.set(cacheKey, fetchPromise);

  try {
    return await fetchPromise;
  } catch (error: any) {
    console.error("[weatherService] Historical archive fetch failed, falling back to current weather:", error);
    // Fallback: fetch current weather
    try {
      const liveWeather = await getWeatherByLocation(lat, lng);
      return { avgTemperature: liveWeather.temperature, dataYears: 0 };
    } catch (fallbackError: any) {
      console.error("[weatherService] Fallback to current weather failed:", fallbackError);
      throw error; // throw original error if fallback also fails
    }
  } finally {
    inFlightClimate.delete(cacheKey);
  }
}
