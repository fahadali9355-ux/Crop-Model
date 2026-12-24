import type { Crop, SoilType, WaterRequirement } from "../types/crop.js";
import type { ScoredCrop, UserLandInput } from "../types/analyzer.js";

// Map water requirement to numeric rankings for distance calculation
const waterRank = (val: "LOW" | "MEDIUM" | "HIGH" | WaterRequirement): number => {
  switch (val) {
    case "LOW":
      return 0;
    case "MEDIUM":
      return 1;
    case "HIGH":
      return 2;
    default:
      return 1;
  }
};

/**
 * Calculates a match score (0-100+) and detailed breakdown for a crop based on land conditions.
 */
export function calculateCropScore(userInput: UserLandInput, crop: Crop): ScoredCrop {
  // a. Soil score (max 22 pts)
  const isSoilMatch = crop.idealSoilTypes.includes(userInput.soilType as SoilType);
  const soilScore = isSoilMatch ? 22 : 0;

  // b. pH score (max 18 pts)
  let phScore = 14; // default if undefined
  if (userInput.soilPh !== undefined && userInput.soilPh !== null) {
    if (userInput.soilPh >= crop.idealPhMin && userInput.soilPh <= crop.idealPhMax) {
      const midpoint = (crop.idealPhMin + crop.idealPhMax) / 2;
      const halfWidth = (crop.idealPhMax - crop.idealPhMin) / 2 || 1;
      const distance = Math.abs(userInput.soilPh - midpoint);
      phScore = 18 * (1 - 0.15 * (distance / halfWidth));
    } else {
      const distance =
        userInput.soilPh < crop.idealPhMin
          ? crop.idealPhMin - userInput.soilPh
          : userInput.soilPh - crop.idealPhMax;
      phScore = Math.max(0, 18 - distance * 3.6);
    }
  }

  // c. Temperature score (max 18 pts)
  let tempScore = 18;
  if (userInput.temperature < crop.idealTempMin || userInput.temperature > crop.idealTempMax) {
    const distance =
      userInput.temperature < crop.idealTempMin
        ? crop.idealTempMin - userInput.temperature
        : userInput.temperature - crop.idealTempMax;
    tempScore = Math.max(0, 18 - distance * 1.8);
  } else {
    const midpoint = (crop.idealTempMin + crop.idealTempMax) / 2;
    const halfWidth = (crop.idealTempMax - crop.idealTempMin) / 2 || 1;
    const distance = Math.abs(userInput.temperature - midpoint);
    tempScore = 18 * (1 - 0.15 * (distance / halfWidth));
  }

  // d. Water score (max 18 pts)
  const userWaterRank = waterRank(userInput.waterAvailability);
  const cropWaterRank = waterRank(crop.waterRequirement);
  const waterDiff = Math.abs(userWaterRank - cropWaterRank);
  let waterScore = 0;
  if (waterDiff === 0) {
    waterScore = 18;
  } else if (waterDiff === 1) {
    waterScore = 9;
  }

  // e. Season score (max 14 pts)
  let seasonScore = 0;
  if (crop.growingSeason === "BOTH" || crop.growingSeason.toString() === userInput.season) {
    seasonScore = 14;
  }

  // f. Humidity score (max 10 pts)
  const getHumidityBucket = (h: number): "LOW" | "MEDIUM" | "HIGH" => {
    if (h < 40) return "LOW";
    if (h <= 70) return "MEDIUM";
    return "HIGH";
  };
  const userHumidityBucket = getHumidityBucket(userInput.humidity);
  const userHumidityRank = waterRank(userHumidityBucket);
  const cropHumidityRank = waterRank(crop.humidityPreference);
  const humidityDiff = Math.abs(userHumidityRank - cropHumidityRank);
  let humidityScore = 0;
  if (humidityDiff === 0) {
    const minHum = userHumidityBucket === "LOW" ? 0 : userHumidityBucket === "MEDIUM" ? 40 : 70;
    const maxHum = userHumidityBucket === "LOW" ? 40 : userHumidityBucket === "MEDIUM" ? 70 : 100;
    const midpoint = (minHum + maxHum) / 2;
    const halfWidth = (maxHum - minHum) / 2;
    const distance = Math.abs(userInput.humidity - midpoint);
    humidityScore = 10 * (1 - 0.15 * (distance / halfWidth));
  } else if (humidityDiff === 1) {
    humidityScore = 5;
  }

  // g. Rotation adjustment (additive adjustment, same as before)
  let rotationAdjustment = 0;
  if (
    userInput.category !== "FRUIT" &&
    userInput.previousCrop !== undefined &&
    userInput.previousCrop !== null
  ) {
    const prevTrimmed = userInput.previousCrop.trim();
    if (prevTrimmed !== "") {
      const prevLower = prevTrimmed.toLowerCase();
      const isGoodAfter = crop.goodAfterCrops.some((c) => c.toLowerCase() === prevLower);
      const isBadAfter = crop.badAfterCrops.some((c) => c.toLowerCase() === prevLower);

      if (isGoodAfter) {
        rotationAdjustment = 8;
      } else if (isBadAfter) {
        rotationAdjustment = -8;
      }
    }
  }

  // h. Optional NPK adjustment (additive)
  let npkAdjustment: number | null = null;
  if (
    userInput.nitrogenLevel !== undefined ||
    userInput.phosphorusLevel !== undefined ||
    userInput.potassiumLevel !== undefined
  ) {
    let npkAdjust = 0;
    const npkRank = (val: "LOW" | "MEDIUM" | "HIGH") => {
      if (val === "LOW") return 0;
      if (val === "MEDIUM") return 1;
      return 2;
    };

    const checkNutrient = (
      userVal: "LOW" | "MEDIUM" | "HIGH" | undefined,
      cropVal: "LOW" | "MEDIUM" | "HIGH" | WaterRequirement
    ) => {
      if (!userVal) return 0;
      const uRank = npkRank(userVal);
      const cRank = npkRank(cropVal as "LOW" | "MEDIUM" | "HIGH");
      const diff = Math.abs(uRank - cRank);
      if (diff === 0) return 3;
      if (diff === 1) return 0;
      return -2;
    };

    npkAdjust += checkNutrient(userInput.nitrogenLevel, crop.nitrogenNeed);
    npkAdjust += checkNutrient(userInput.phosphorusLevel, crop.phosphorusNeed);
    npkAdjust += checkNutrient(userInput.potassiumLevel, crop.potassiumNeed);
    npkAdjustment = npkAdjust;
  }

  // i. Optional Salinity adjustment (additive)
  let salinityAdjustment: number | null = null;
  if (userInput.soilSalinity !== undefined && userInput.soilSalinity !== null) {
    let salinityAdjust = 0;

    // Map internally
    let userSalinityMapped: "LOW" | "MEDIUM" | "HIGH" = "LOW";
    if (userInput.soilSalinity === "NORMAL" || userInput.soilSalinity === "SLIGHT") {
      userSalinityMapped = "LOW";
    } else if (userInput.soilSalinity === "MODERATE") {
      userSalinityMapped = "MEDIUM";
    } else if (userInput.soilSalinity === "HIGH") {
      userSalinityMapped = "HIGH";
    }

    const salinityRank = (val: "LOW" | "MEDIUM" | "HIGH") => {
      if (val === "LOW") return 0;
      if (val === "MEDIUM") return 1;
      return 2;
    };

    const cRank = salinityRank(crop.salinityTolerance as "LOW" | "MEDIUM" | "HIGH");
    const uRank = salinityRank(userSalinityMapped);

    if (cRank >= uRank) {
      if (crop.salinityTolerance === "HIGH" && userSalinityMapped === "HIGH") {
        salinityAdjust = 3;
      } else {
        salinityAdjust = 0;
      }
    } else {
      const diff = uRank - cRank;
      if (diff === 1) {
        salinityAdjust = -10;
      } else if (diff === 2) {
        salinityAdjust = -18;
      }
    }
    salinityAdjustment = salinityAdjust;
  }

  // j. Total score calculation
  const totalScore =
    soilScore +
    phScore +
    tempScore +
    waterScore +
    seasonScore +
    humidityScore +
    rotationAdjustment +
    (npkAdjustment || 0) +
    (salinityAdjustment || 0);
  const displayPercent = Math.max(0, Math.min(100, totalScore));
  const formattedPercent = Number(displayPercent.toFixed(2));
  const matchLabel = `${formattedPercent}% Match`;

  // k. Reason string generation
  const waterPhrase =
    crop.waterRequirement === "LOW"
      ? "low water requirement"
      : crop.waterRequirement === "MEDIUM"
        ? "moderate water needs"
        : "high water requirement";

  const seasonPhrase =
    crop.growingSeason === "BOTH"
      ? "suitable for year-round seasons"
      : `ideal for ${crop.growingSeason.toString().toLowerCase()} season`;

  const humidityPhrase =
    crop.humidityPreference === "LOW"
      ? "low humidity preference"
      : crop.humidityPreference === "MEDIUM"
        ? "moderate humidity preference"
        : "high humidity preference";

  const factors = [
    { key: "soil", relative: soilScore / 22, phrase: "Ideal soil match" },
    { key: "ph", relative: phScore / 18, phrase: "optimal soil pH" },
    { key: "temp", relative: tempScore / 18, phrase: "perfect temperature range" },
    { key: "water", relative: waterScore / 18, phrase: waterPhrase },
    { key: "season", relative: seasonScore / 14, phrase: seasonPhrase },
    { key: "humidity", relative: humidityScore / 10, phrase: humidityPhrase },
  ];

  // Include rotation if it has an impact
  if (rotationAdjustment > 0) {
    factors.push({ key: "rotation", relative: 1.1, phrase: "beneficial crop rotation sequence" });
  } else if (rotationAdjustment < 0) {
    factors.push({ key: "rotation", relative: -0.5, phrase: "poor crop rotation compatibility" });
  }

  // Include optional NPK alignment if provided
  if (npkAdjustment !== null) {
    if (npkAdjustment > 0) {
      factors.push({ key: "npk", relative: 1.0, phrase: "excellent soil nutrient alignment" });
    } else if (npkAdjustment < 0) {
      factors.push({ key: "npk", relative: -0.4, phrase: "low soil nutrients for this crop's needs" });
    }
  }

  // Include optional salinity fit if provided
  if (salinityAdjustment !== null) {
    if (salinityAdjustment > 0) {
      factors.push({ key: "salinity", relative: 1.0, phrase: "excellent salinity tolerance fit" });
    } else if (salinityAdjustment < 0) {
      factors.push({ key: "salinity", relative: -0.8, phrase: "insufficient salinity tolerance for this land" });
    }
  }

  // Sort by relative scores descending
  factors.sort((a, b) => b.relative - a.relative);

  // Take top 3 factors
  const selectedPhrases = factors.slice(0, 3).map((f) => f.phrase);

  // Capitalize the first phrase and join them
  let reason = selectedPhrases.join(", ");
  if (reason.length > 0) {
    reason = reason.charAt(0).toUpperCase() + reason.slice(1);
  } else {
    reason = "Moderate conditions match";
  }

  return {
    cropName: crop.name,
    category: crop.category.toString(),
    totalScore,
    breakdown: {
      soilScore,
      phScore,
      tempScore,
      waterScore,
      seasonScore,
      humidityScore,
      rotationAdjustment,
      npkAdjustment,
      salinityAdjustment,
    },
    matchLabel,
    reason,
    growthForm: crop.growthForm || null,
    spacingMeters: crop.spacingMeters || null,
  };
}

/**
 * Filters crops by category, scores them, and returns top 5 results sorted descending by score.
 */
export function rankCrops(userInput: UserLandInput, allCrops: Crop[]): ScoredCrop[] {
  return allCrops
    .filter((crop) => crop.category.toString() === userInput.category)
    .map((crop) => calculateCropScore(userInput, crop))
    .sort((a, b) => b.totalScore - a.totalScore)
    .slice(0, 5);
}
