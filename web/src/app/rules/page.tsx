import { getAllCrops } from "../../../../src/index.js";
import { CropAnalyzerClient } from "@/components/CropAnalyzerClient";

export default function RulesPage() {
  const cropNames = Array.from(
    new Set(getAllCrops().map((crop) => crop.name))
  ).sort((a, b) => a.localeCompare(b));

  return <CropAnalyzerClient cropNames={cropNames} />;
}
