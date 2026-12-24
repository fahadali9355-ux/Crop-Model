import type { Crop, CropCategory, SoilType, WaterRequirement } from "./crop.js";

export type NutrientLevel = "LOW" | "MEDIUM" | "HIGH";
export type SalinityLevel = "NORMAL" | "SLIGHT" | "MODERATE" | "HIGH";
export type ActiveSeason = "RABI" | "KHARIF";

export interface UserLandInput {
  soilType: SoilType;
  soilPh?: number;
  temperature: number;
  rainfall: number;
  humidity: number;
  waterAvailability: WaterRequirement;
  season: ActiveSeason;
  category: CropCategory;
  previousCrop?: string;
  nitrogenLevel?: NutrientLevel;
  phosphorusLevel?: NutrientLevel;
  potassiumLevel?: NutrientLevel;
  soilSalinity?: SalinityLevel;
}

export interface ScoreBreakdown {
  soilScore: number;
  phScore: number;
  tempScore: number;
  waterScore: number;
  seasonScore: number;
  humidityScore: number;
  rotationAdjustment: number;
  npkAdjustment?: number | null;
  salinityAdjustment?: number | null;
}

export interface ScoredCrop {
  cropName: string;
  category: string;
  totalScore: number;
  breakdown: ScoreBreakdown;
  matchLabel: string;
  reason: string;
  growthForm?: string | null;
  spacingMeters?: number | null;
}

export interface WeatherData {
  temperature: number;
  humidity: number;
  rainfall: number;
  fetchedAt: Date;
}

export interface LocationResult {
  name: string;
  admin1: string;
  country: string;
  latitude: number;
  longitude: number;
}

export interface AnalyzerInput {
  latitude: number;
  longitude: number;
  soilType: SoilType;
  soilPh?: number | null;
  waterAvailability: WaterRequirement;
  category: CropCategory;
  previousCrop?: string | null;
  nitrogenLevel?: NutrientLevel | null;
  phosphorusLevel?: NutrientLevel | null;
  potassiumLevel?: NutrientLevel | null;
  soilSalinity?: SalinityLevel | null;
}

export interface InjectedWeather {
  current: {
    temperature: number;
    humidity: number;
    rainfall: number;
  };
  seasonalAvgTemperature?: number;
  season?: ActiveSeason;
  date?: Date;
}

export interface AnalyzeLandOptions {
  /**
   * Optional injected weather/season values for deterministic offline runs.
   * When omitted, live Open-Meteo APIs and current date are used.
   */
  weather?: InjectedWeather;
  /**
   * Optional override for the crop dataset. Defaults to the bundled crops.json.
   */
  crops?: Crop[];
}

export interface AnalyzerRecommendation {
  cropName: string;
  matchLabel: string;
  reason: string;
  breakdown: {
    soilScore: number;
    phScore: number;
    tempScore: number;
    waterScore: number;
    seasonScore: number;
    rotationAdjustment: number;
  };
}

export interface AnalyzerOutput {
  location: { latitude: number; longitude: number };
  detectedConditions: {
    temperature: number;
    seasonalAvgTemperature: number;
    humidity: number;
    rainfall: number;
    season: ActiveSeason;
  };
  category: CropCategory;
  recommendations: AnalyzerRecommendation[];
}
