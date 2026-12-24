import { createInterface } from "node:readline/promises";
import { stdin as input, stdout as output } from "node:process";
import { ZodError, type z } from "zod";
import {
  AnalyzeLandSchema,
  analyzeLand,
  searchLocations,
  type AnalyzerInput,
  type LocationResult,
} from "../src/index.js";

const FIELD_LABELS: Record<string, string> = {
  latitude: "Latitude",
  longitude: "Longitude",
  soilType: "Soil type",
  soilPh: "Soil pH",
  waterAvailability: "Water availability",
  category: "Category",
  previousCrop: "Previous crop",
  nitrogenLevel: "Nitrogen level",
  phosphorusLevel: "Phosphorus level",
  potassiumLevel: "Potassium level",
  soilSalinity: "Soil salinity",
};

function formatIssue(issue: z.core.$ZodIssue): string {
  const fieldKey = issue.path[0] ? String(issue.path[0]) : "";
  const label = FIELD_LABELS[fieldKey] ?? (fieldKey || "Input");

  if (issue.code === "invalid_value" && "values" in issue && Array.isArray(issue.values)) {
    return `${label} must be one of: ${issue.values.join(", ")}.`;
  }

  if (issue.code === "invalid_type") {
    const expected = "expected" in issue ? String(issue.expected) : "";
    if (expected === "number") {
      return `${label} must be a valid number.`;
    }
    if (expected === "string") {
      return `${label} must be text.`;
    }
    return `${label} is missing or has an invalid value.`;
  }

  if (issue.message) {
    return `${label}: ${issue.message}`;
  }

  return `${label} is invalid.`;
}

function formatZodError(error: ZodError): string[] {
  return error.issues.map(formatIssue);
}

function formatLocationLabel(loc: LocationResult): string {
  const parts = [loc.name, loc.admin1, loc.country].filter((p) => p && p.trim().length > 0);
  return `${parts.join(", ")} (${loc.latitude.toFixed(4)}, ${loc.longitude.toFixed(4)})`;
}

async function promptLocation(
  rl: ReturnType<typeof createInterface>
): Promise<LocationResult> {
  while (true) {
    const query = (await rl.question("City name (for location lookup): ")).trim();
    if (!query) {
      console.log("Please enter a city name.");
      continue;
    }

    let matches: LocationResult[];
    try {
      matches = await searchLocations(query);
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Could not look up locations.";
      console.log(`Location lookup failed: ${msg}`);
      continue;
    }

    if (matches.length === 0) {
      console.log(`No locations found for "${query}". Try another city name.`);
      continue;
    }

    console.log("\nMatching locations:");
    matches.forEach((loc, idx) => {
      console.log(`  ${idx + 1}. ${formatLocationLabel(loc)}`);
    });

    while (true) {
      const choice = (
        await rl.question(`Pick a location (1-${matches.length}, or "r" to search again): `)
      ).trim();

      if (choice.toLowerCase() === "r") {
        break;
      }

      const index = Number(choice);
      if (Number.isInteger(index) && index >= 1 && index <= matches.length) {
        return matches[index - 1];
      }

      console.log(`Please enter a number between 1 and ${matches.length}, or "r" to search again.`);
    }
  }
}

async function promptEnum<T extends string>(
  rl: ReturnType<typeof createInterface>,
  fieldName: keyof typeof AnalyzeLandSchema.shape,
  label: string,
  allowedValues: readonly T[],
  optional: boolean
): Promise<T | undefined> {
  const optionsText = allowedValues.join(", ");
  const suffix = optional ? " (optional, press Enter to skip)" : "";
  const schema = AnalyzeLandSchema.shape[fieldName];

  while (true) {
    const raw = (await rl.question(`${label} [${optionsText}]${suffix}: `)).trim();
    if (optional && raw === "") {
      return undefined;
    }

    const normalized = raw.toUpperCase();
    const parsed = schema.safeParse(normalized);
    if (parsed.success) {
      return parsed.data as T;
    }

    for (const msg of formatZodError(parsed.error)) {
      console.log(`  Invalid input: ${msg}`);
    }
  }
}

async function promptOptionalNumber(
  rl: ReturnType<typeof createInterface>,
  fieldName: keyof typeof AnalyzeLandSchema.shape,
  label: string,
  hint: string
): Promise<number | undefined> {
  const schema = AnalyzeLandSchema.shape[fieldName];

  while (true) {
    const raw = (await rl.question(`${label} (${hint}, optional, press Enter to skip): `)).trim();
    if (raw === "") {
      return undefined;
    }

    const num = Number(raw);
    const parsed = schema.safeParse(Number.isNaN(num) ? raw : num);
    if (parsed.success) {
      return parsed.data as number;
    }

    for (const msg of formatZodError(parsed.error)) {
      console.log(`  Invalid input: ${msg}`);
    }
  }
}

async function promptOptionalString(
  rl: ReturnType<typeof createInterface>,
  fieldName: keyof typeof AnalyzeLandSchema.shape,
  label: string
): Promise<string | undefined> {
  const schema = AnalyzeLandSchema.shape[fieldName];

  while (true) {
    const raw = (await rl.question(`${label} (optional, press Enter to skip): `)).trim();
    if (raw === "") {
      return undefined;
    }

    const parsed = schema.safeParse(raw);
    if (parsed.success) {
      return parsed.data as string;
    }

    for (const msg of formatZodError(parsed.error)) {
      console.log(`  Invalid input: ${msg}`);
    }
  }
}

async function main(): Promise<void> {
  const rl = createInterface({ input, output });

  try {
    console.log("=== Crop & Land Analyzer CLI ===\n");

    const location = await promptLocation(rl);
    console.log(`Selected: ${formatLocationLabel(location)}\n`);

    const soilType = (await promptEnum(
      rl,
      "soilType",
      "Soil type",
      ["CLAY", "SANDY", "LOAMY", "SILTY", "PEATY", "CHALKY"] as const,
      false
    ))!;

    const soilPh = await promptOptionalNumber(rl, "soilPh", "Soil pH", "0-14");

    const waterAvailability = (await promptEnum(
      rl,
      "waterAvailability",
      "Water availability",
      ["LOW", "MEDIUM", "HIGH"] as const,
      false
    ))!;

    const category = (await promptEnum(
      rl,
      "category",
      "Category",
      ["FRUIT", "CROP", "FODDER"] as const,
      false
    ))!;

    const previousCrop = await promptOptionalString(rl, "previousCrop", "Previous crop");

    const nitrogenLevel = await promptEnum(
      rl,
      "nitrogenLevel",
      "Nitrogen level",
      ["LOW", "MEDIUM", "HIGH"] as const,
      true
    );

    const phosphorusLevel = await promptEnum(
      rl,
      "phosphorusLevel",
      "Phosphorus level",
      ["LOW", "MEDIUM", "HIGH"] as const,
      true
    );

    const potassiumLevel = await promptEnum(
      rl,
      "potassiumLevel",
      "Potassium level",
      ["LOW", "MEDIUM", "HIGH"] as const,
      true
    );

    const soilSalinity = await promptEnum(
      rl,
      "soilSalinity",
      "Soil salinity",
      ["NORMAL", "SLIGHT", "MODERATE", "HIGH"] as const,
      true
    );

    const landInput: AnalyzerInput = {
      latitude: location.latitude,
      longitude: location.longitude,
      soilType,
      soilPh,
      waterAvailability,
      category,
      previousCrop,
      nitrogenLevel,
      phosphorusLevel,
      potassiumLevel,
      soilSalinity,
    };

    const validation = AnalyzeLandSchema.safeParse(landInput);
    if (!validation.success) {
      console.error("\nPlease fix the following input errors:");
      for (const msg of formatZodError(validation.error)) {
        console.error(`- ${msg}`);
      }
      process.exitCode = 1;
      return;
    }

    console.log("\nFetching live Open-Meteo weather and analyzing land...");
    const result = await analyzeLand(validation.data);

    console.log("\n--- Detected Conditions ---");
    console.log(`Location:                 ${formatLocationLabel(location)}`);
    console.log(`Current temperature:      ${result.detectedConditions.temperature} °C`);
    console.log(`Seasonal avg temperature: ${result.detectedConditions.seasonalAvgTemperature} °C`);
    console.log(`Humidity:                 ${result.detectedConditions.humidity}%`);
    console.log(`Rainfall:                 ${result.detectedConditions.rainfall} mm`);
    console.log(`Season:                   ${result.detectedConditions.season}`);

    const top10 = result.recommendations.slice(0, 10);
    console.log(`\n--- Top ${top10.length} ${result.category} Recommendations ---`);
    if (top10.length === 0) {
      console.log("No matching crops found.");
    } else {
      top10.forEach((rec, idx) => {
        console.log(`${idx + 1}. ${rec.cropName} — ${rec.matchLabel}`);
        console.log(`   Reason: ${rec.reason}`);
      });
    }
  } catch (err) {
    if (err instanceof ZodError) {
      console.error("\nValidation error:");
      for (const msg of formatZodError(err)) {
        console.error(`- ${msg}`);
      }
      process.exitCode = 1;
      return;
    }

    if (err instanceof Error && err.name === "AbortError") {
      console.log("\nCancelled.");
      return;
    }

    const message = err instanceof Error ? err.message : String(err);
    console.error(`\nError: ${message}`);
    process.exitCode = 1;
  } finally {
    rl.close();
  }
}

main();
