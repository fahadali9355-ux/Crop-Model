export interface LocationResult {
  name: string;
  admin1: string;
  country: string;
  latitude: number;
  longitude: number;
}

export interface SelectedLocation {
  label: string;
  latitude: number;
  longitude: number;
}

export type CategoryValue = "CROP" | "FRUIT" | "FODDER";
export type SoilTypeValue = "CLAY" | "SANDY" | "LOAMY" | "SILTY" | "PEATY" | "CHALKY";
export type WaterValue = "LOW" | "MEDIUM" | "HIGH";
export type NutrientValue = "LOW" | "MEDIUM" | "HIGH";
export type SalinityValue = "NORMAL" | "SLIGHT" | "MODERATE" | "HIGH";

export interface AnalyzerRequestPayload {
  latitude: number;
  longitude: number;
  soilType: SoilTypeValue;
  soilPh?: number;
  waterAvailability: WaterValue;
  category: CategoryValue;
  previousCrop?: string;
  nitrogenLevel?: NutrientValue;
  phosphorusLevel?: NutrientValue;
  potassiumLevel?: NutrientValue;
  soilSalinity?: SalinityValue;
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

export interface ScoredCropItem {
  cropName: string;
  category: string;
  totalScore: number;
  breakdown: ScoreBreakdown;
  matchLabel: string;
  reason: string;
  growthForm?: string | null;
  spacingMeters?: number | null;
}

export interface CropAnalyzerResponse {
  location: { latitude: number; longitude: number };
  detectedConditions: {
    temperature: number;
    seasonalAvgTemperature: number;
    humidity: number;
    rainfall: number;
    season: "RABI" | "KHARIF";
  };
  category: CategoryValue;
  recommendations: ScoredCropItem[];
}

export interface MlPredictionItem {
  crop: string;
  probability: number;
}

export interface MlPredictResponse {
  model_name: string;
  test_accuracy?: number | null;
  predictions: MlPredictionItem[];
}

export interface MlNumericInputs {
  N: number;
  P: number;
  K: number;
  temperature: number;
  humidity: number;
  ph: number;
  rainfall: number;
}

export interface SavedHistoryEntry {
  id: string;
  createdAt: string;
  locationLabel: string;
  inputData: AnalyzerRequestPayload;
  results: CropAnalyzerResponse;
  mlInputs?: MlNumericInputs | null;
  mlResults?: MlPredictResponse | null;
}

export const CATEGORY_OPTIONS: Array<{
  value: CategoryValue;
  label: string;
  subtitle: string;
}> = [
  { value: "CROP", label: "Fasal (Crops)", subtitle: "Grains, pulses & cash crops" },
  { value: "FRUIT", label: "Fruits", subtitle: "Orchards, vines & perennials" },
  { value: "FODDER", label: "Chara (Fodder)", subtitle: "Forage & livestock feed" },
];

export const SOIL_TYPE_OPTIONS: Array<{ value: SoilTypeValue; label: string }> = [
  { value: "LOAMY", label: "Loamy (Mera)" },
  { value: "SANDY", label: "Sandy (Retli)" },
  { value: "CLAY", label: "Clay (Cheeka)" },
  { value: "SILTY", label: "Silty (Ghalib-ret)" },
  { value: "PEATY", label: "Peaty" },
  { value: "CHALKY", label: "Chalky" },
];

export const WATER_AVAILABILITY_OPTIONS: Array<{ value: WaterValue; label: string }> = [
  { value: "LOW", label: "Low (Tubewell / Arid)" },
  { value: "MEDIUM", label: "Medium (Canal + Rain)" },
  { value: "HIGH", label: "High (River delta / Canal)" },
];

export const SOIL_SALINITY_OPTIONS: Array<{ value: "" | SalinityValue; label: string }> = [
  { value: "", label: "Don't know / Normal Salinity" },
  { value: "NORMAL", label: "Normal (Ghair-shora)" },
  { value: "SLIGHT", label: "Slightly Saline (Kallar-shur)" },
  { value: "MODERATE", label: "Moderately Saline (Shora-zada)" },
  { value: "HIGH", label: "Highly Saline (Kallar-zada)" },
];

export const NUTRIENT_OPTIONS: Array<{ value: "" | NutrientValue; label: string }> = [
  { value: "", label: "Unknown" },
  { value: "LOW", label: "Low" },
  { value: "MEDIUM", label: "Medium" },
  { value: "HIGH", label: "High" },
];
