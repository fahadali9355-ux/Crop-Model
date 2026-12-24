export type CropCategory = "FRUIT" | "CROP" | "FODDER";

export type Season = "RABI" | "KHARIF" | "BOTH";

export type WaterRequirement = "LOW" | "MEDIUM" | "HIGH";

export type SunlightRequirement = "FULL_SUN" | "PARTIAL_SHADE" | "FULL_SHADE";

export type SoilType =
  | "CLAY"
  | "SANDY"
  | "LOAMY"
  | "SILTY"
  | "PEATY"
  | "CHALKY";

export type SoilDrainage = "POOR" | "MODERATE" | "WELL_DRAINED";

export interface Crop {
  id?: string;
  name: string;
  category: CropCategory;
  idealSoilTypes: SoilType[];
  idealPhMin: number;
  idealPhMax: number;
  idealDrainage: SoilDrainage | null;
  idealTempMin: number;
  idealTempMax: number;
  waterRequirement: WaterRequirement;
  sunlightRequirement: SunlightRequirement;
  humidityPreference: WaterRequirement;
  salinityTolerance: WaterRequirement;
  nitrogenNeed: WaterRequirement;
  phosphorusNeed: WaterRequirement;
  potassiumNeed: WaterRequirement;
  growingSeason: Season;
  growthDuration: number;
  durationUnit: string;
  goodAfterCrops: string[];
  badAfterCrops: string[];
  spacingMeters: number | null;
  cuttingCycles: number | null;
  growthForm: string | null;
}
