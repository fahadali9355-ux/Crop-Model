import { describe, expect, it } from "vitest";
import fixtures from "./fixtures/parity-fixtures.json" with { type: "json" };
import {
  analyzeLand,
  getAllCrops,
  getCurrentSeason,
  rankCrops,
  type ScoredCrop,
  type UserLandInput,
} from "../src/index.js";

interface ParityFixture {
  name: string;
  input: UserLandInput;
  expected: ScoredCrop[];
}

describe("crop-model parity against original cropScoringService", () => {
  const crops = getAllCrops();

  it("loads all 95 crops from crops.json", () => {
    expect(crops).toHaveLength(95);
    const counts = crops.reduce<Record<string, number>>((acc, c) => {
      acc[c.category] = (acc[c.category] ?? 0) + 1;
      return acc;
    }, {});
    expect(counts).toEqual({ FRUIT: 34, CROP: 46, FODDER: 15 });
  });

  for (const fixture of fixtures as ParityFixture[]) {
    it(`matches original output exactly: ${fixture.name}`, () => {
      const actual = rankCrops(fixture.input, crops);
      expect(actual).toEqual(fixture.expected);
    });
  }
});

describe("analyzeLand (injected deterministic mode)", () => {
  it("returns exact controller output shape and matches parity fixture", async () => {
    const firstFixture = (fixtures as ParityFixture[])[0];
    const result = await analyzeLand(
      {
        latitude: 31.4504,
        longitude: 73.135,
        soilType: firstFixture.input.soilType,
        soilPh: firstFixture.input.soilPh,
        waterAvailability: firstFixture.input.waterAvailability,
        category: firstFixture.input.category,
        previousCrop: firstFixture.input.previousCrop,
        nitrogenLevel: firstFixture.input.nitrogenLevel,
        phosphorusLevel: firstFixture.input.phosphorusLevel,
        potassiumLevel: firstFixture.input.potassiumLevel,
        soilSalinity: firstFixture.input.soilSalinity,
      },
      {
        weather: {
          current: {
            temperature: 29.5,
            humidity: firstFixture.input.humidity,
            rainfall: firstFixture.input.rainfall,
          },
          seasonalAvgTemperature: firstFixture.input.temperature,
          season: firstFixture.input.season,
        },
      }
    );

    expect(result.location).toEqual({ latitude: 31.4504, longitude: 73.135 });
    expect(result.detectedConditions).toEqual({
      temperature: 29.5,
      seasonalAvgTemperature: firstFixture.input.temperature,
      humidity: firstFixture.input.humidity,
      rainfall: firstFixture.input.rainfall,
      season: firstFixture.input.season,
    });
    expect(result.category).toBe(firstFixture.input.category);

    const expectedRecommendations = firstFixture.expected.map((item) => ({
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
    expect(result.recommendations).toEqual(expectedRecommendations);
  });

  it("ignores previousCrop when category is FRUIT", async () => {
    const withPrev = await analyzeLand(
      {
        latitude: 30.1575,
        longitude: 71.5249,
        soilType: "LOAMY",
        soilPh: 6.5,
        waterAvailability: "MEDIUM",
        category: "FRUIT",
        previousCrop: "Wheat (Gandum)",
      },
      {
        weather: {
          current: { temperature: 27, humidity: 55, rainfall: 2 },
          season: "BOTH" as never, // overridden below? No, use valid season
        } as never,
      }
    ).catch(() => null);

    // Run with valid ActiveSeason
    const resWithPrev = await analyzeLand(
      {
        latitude: 30.1575,
        longitude: 71.5249,
        soilType: "LOAMY",
        soilPh: 6.5,
        waterAvailability: "MEDIUM",
        category: "FRUIT",
        previousCrop: "Wheat (Gandum)",
      },
      {
        weather: {
          current: { temperature: 27, humidity: 55, rainfall: 2 },
          season: "KHARIF",
        },
      }
    );

    const resWithoutPrev = await analyzeLand(
      {
        latitude: 30.1575,
        longitude: 71.5249,
        soilType: "LOAMY",
        soilPh: 6.5,
        waterAvailability: "MEDIUM",
        category: "FRUIT",
      },
      {
        weather: {
          current: { temperature: 27, humidity: 55, rainfall: 2 },
          season: "KHARIF",
        },
      }
    );

    expect(withPrev).not.toBeUndefined();
    expect(resWithPrev).toEqual(resWithoutPrev);
    expect(resWithPrev.detectedConditions.seasonalAvgTemperature).toBe(27);
  });

  it("validates input bounds with Zod", async () => {
    await expect(
      analyzeLand(
        {
          latitude: 120,
          longitude: 73.1,
          soilType: "LOAMY",
          waterAvailability: "MEDIUM",
          category: "CROP",
        },
        {
          weather: {
            current: { temperature: 25, humidity: 50, rainfall: 0 },
            season: "RABI",
          },
        }
      )
    ).rejects.toThrow();
  });
});

describe("getCurrentSeason", () => {
  it("maps Nov-Mar to RABI and Apr-Oct to KHARIF", () => {
    expect(getCurrentSeason(new Date("2026-01-15T00:00:00Z"))).toBe("RABI");
    expect(getCurrentSeason(new Date("2026-11-15T00:00:00Z"))).toBe("RABI");
    expect(getCurrentSeason(new Date("2026-06-15T00:00:00Z"))).toBe("KHARIF");
    expect(getCurrentSeason(new Date("2026-10-15T00:00:00Z"))).toBe("KHARIF");
  });
});
