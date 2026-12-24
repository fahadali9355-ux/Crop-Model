import cropsJson from "./crops.json" with { type: "json" };
import type { Crop } from "../types/crop.js";

export const CROPS: Crop[] = cropsJson as Crop[];

export function getAllCrops(): Crop[] {
  return CROPS;
}
