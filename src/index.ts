import { z } from "zod";
import { getAllCrops } from "./data/index.js";
import { calculateCropScore, rankCrops } from "./scoring/cropScoring.js";
import { searchLocations } from "./services/geocoding.js";
import {
  getCurrentSeason,
  getSeasonalClimateAverage,
  getWeatherByLocation,
} from "./services/weather.js";
import type {
  AnalyzeLandOptions,
  AnalyzerInput,
  AnalyzerOutput,
  UserLandInput,
} from "./types/analyzer.js";

export const AnalyzeLandSchema = z.object({
  latitude: z.number().min(-90, "Latitude must be at least -90").max(90, "Latitude must be at most 90"),
  longitude: z.number().min(-180, "Longitude must be at least -180").max(180, "Longitude must be at most 180"),
  soilType: z.enum(["CLAY", "SANDY", "LOAMY", "SILTY", "PEATY", "CHALKY"]),
  soilPh: z.number().min(0, "pH must be at least 0").max(14, "pH must be at most 14").optional().nullable(),
  waterAvailability: z.enum(["LOW", "MEDIUM", "HIGH"]),
  category: z.enum(["FRUIT", "CROP", "FODDER"]),
  previousCrop: z.string().optional().nullable(),
  nitrogenLevel: z.enum(["LOW", "MEDIUM", "HIGH"]).optional().nullable(),
  phosphorusLevel: z.enum(["LOW", "MEDIUM", "HIGH"]).optional().nullable(),
  potassiumLevel: z.enum(["LOW", "MEDIUM", "HIGH"]).optional().nullable(),
  soilSalinity: z.enum(["NORMAL", "SLIGHT", "MODERATE", "HIGH"]).optional().nullable(),
});

/**
 * Runs the Crop & Land Analyzer pipeline:
 * 1. Validates land & location input using AnalyzeLandSchema.
 * 2. Resolves weather, 5-year seasonal average temperature (with live fallback), and season
 *    either from injected values (offline/deterministic) or live Open-Meteo APIs (default).
 * 3. Ranks matching crops using the rule-based scoring engine.
 * 4. Returns the structured recommendations and detected conditions.
 */
export async function analyzeLand(
  input: AnalyzerInput,
  options: AnalyzeLandOptions = {}
): Promise<AnalyzerOutput> {
  const valid = AnalyzeLandSchema.parse(input);
  const {
    latitude,
    longitude,
    soilType,
    soilPh,
    waterAvailability,
    category,
    previousCrop,
    nitrogenLevel,
    phosphorusLevel,
    potassiumLevel,
    soilSalinity,
  } = valid;

  let currentTemp: number;
  let humidity: number;
  let rainfall: number;
  let seasonalAvgTemperature: number;

  if (options.weather) {
    currentTemp = options.weather.current.temperature;
    humidity = options.weather.current.humidity;
    rainfall = options.weather.current.rainfall;
    seasonalAvgTemperature =
      options.weather.seasonalAvgTemperature ?? options.weather.current.temperature;
  } else {
    const weatherData = await getWeatherByLocation(latitude, longitude);
    currentTemp = weatherData.temperature;
    humidity = weatherData.humidity;
    rainfall = weatherData.rainfall;

    try {
      const seasonalAvg = await getSeasonalClimateAverage(latitude, longitude);
      seasonalAvgTemperature = seasonalAvg.avgTemperature;
    } catch {
      seasonalAvgTemperature = weatherData.temperature;
    }
  }

  const season = options.weather?.season ?? getCurrentSeason(options.weather?.date);
  const allCrops = options.crops ?? getAllCrops();

  // previousCrop is not applicable for perennial FRUIT crops — discard it even if sent.
  const effectivePreviousCrop = category === "FRUIT" ? undefined : previousCrop;

  const userInput: UserLandInput = {
    soilType,
    soilPh: soilPh ?? undefined,
    temperature: seasonalAvgTemperature,
    rainfall,
    humidity,
    waterAvailability,
    season,
    category,
    previousCrop: effectivePreviousCrop || undefined,
    nitrogenLevel: nitrogenLevel || undefined,
    phosphorusLevel: phosphorusLevel || undefined,
    potassiumLevel: potassiumLevel || undefined,
    soilSalinity: soilSalinity || undefined,
  };

  const rankedCrops = rankCrops(userInput, allCrops);

  const recommendations = rankedCrops.map((item) => ({
    cropName: item.cropName,
    matchLabel: item.matchLabel,
    reason: item.reason,
    breakdown: {
      soilScore: item.breakdown.soilScore,
      phScore: item.breakdown.phScore,
      tempScore: item.breakdown.tempScore,
      waterScore: item.breakdown.waterScore,
      seasonScore: item.breakdown.seasonScore,
      rotationAdjustment: item.breakdown.rotationAdjustment,
    },
  }));

  return {
    location: { latitude, longitude },
    detectedConditions: {
      temperature: currentTemp,
      seasonalAvgTemperature,
      humidity,
      rainfall,
      season,
    },
    category,
    recommendations,
  };
}

export {
  calculateCropScore,
  rankCrops,
  getAllCrops,
  searchLocations,
  getWeatherByLocation,
  getCurrentSeason,
  getSeasonalClimateAverage,
};

export type {
  Crop,
  CropCategory,
  Season,
  WaterRequirement,
  SunlightRequirement,
  SoilType,
  SoilDrainage,
} from "./types/crop.js";

export type {
  NutrientLevel,
  SalinityLevel,
  ActiveSeason,
  UserLandInput,
  ScoreBreakdown,
  ScoredCrop,
  WeatherData,
  LocationResult,
  AnalyzerInput,
  InjectedWeather,
  AnalyzeLandOptions,
  AnalyzerRecommendation,
  AnalyzerOutput,
} from "./types/analyzer.js";
