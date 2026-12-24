"use client";

import React from "react";
import type { ScoreBreakdown } from "@/lib/types";

interface ScoreBreakdownChartProps {
  breakdown: ScoreBreakdown;
  totalScore: number;
}

function formatPts(val: number): string {
  return Number(val.toFixed(1)).toString();
}

export function ScoreBreakdownChart({
  breakdown,
  totalScore,
}: ScoreBreakdownChartProps) {
  const baseFactors = [
    { key: "soil", label: "Ideal Soil Suitability", score: breakdown.soilScore, max: 22 },
    { key: "ph", label: "Soil pH Match", score: breakdown.phScore, max: 18 },
    { key: "temp", label: "Temperature Fit", score: breakdown.tempScore, max: 18 },
    { key: "water", label: "Water Availability", score: breakdown.waterScore, max: 18 },
    { key: "season", label: "Growing Season", score: breakdown.seasonScore, max: 14 },
    { key: "humidity", label: "Humidity Match", score: breakdown.humidityScore, max: 10 },
  ];

  const adjustments: Array<{ label: string; value: number; range: string }> = [
    {
      label: "Crop Rotation Adjustment",
      value: breakdown.rotationAdjustment,
      range: "-8 to +8 pts",
    },
  ];

  if (breakdown.npkAdjustment !== undefined && breakdown.npkAdjustment !== null) {
    adjustments.push({
      label: "Soil Nutrient Match (NPK)",
      value: breakdown.npkAdjustment,
      range: "-6 to +9 pts",
    });
  }

  if (
    breakdown.salinityAdjustment !== undefined &&
    breakdown.salinityAdjustment !== null
  ) {
    adjustments.push({
      label: "Soil Salinity Suitability",
      value: breakdown.salinityAdjustment,
      range: "-18 to +3 pts",
    });
  }

  return (
    <div className="mt-2 rounded-xl border border-[#D8CEB8] bg-[#FAF6EE] p-4 space-y-4 text-sm">
      <div className="flex items-center justify-between border-b border-[#D8CEB8]/70 pb-2">
        <span className="font-semibold text-[#123C2D]">
          Score Breakdown (100 base pts + adjustments)
        </span>
        <span className="font-bold text-[#123C2D]">
          Raw total: {formatPts(totalScore)} pts
        </span>
      </div>

      {/* Visual SVG bar chart + exact numeric labels */}
      <div className="space-y-2.5" role="list" aria-label="Score breakdown factors">
        {baseFactors.map((item) => {
          const pct = Math.min(100, Math.max(0, (item.score / item.max) * 100));
          return (
            <div key={item.key} role="listitem" className="space-y-1">
              <div className="flex items-center justify-between text-xs sm:text-sm">
                <span className="text-[#43574D]">{item.label}</span>
                <span className="font-semibold text-[#13221B] tabular-nums">
                  {formatPts(item.score)} / {item.max} pts
                </span>
              </div>
              <div className="h-2 w-full overflow-hidden rounded-full bg-[#E8DEC8]">
                <div
                  className="h-full rounded-full bg-[#1B523E] transition-all duration-300"
                  style={{ width: `${pct}%` }}
                />
              </div>
            </div>
          );
        })}
      </div>

      {/* Additive adjustments */}
      <div className="space-y-2 border-t border-[#D8CEB8]/70 pt-3">
        {adjustments.map((adj) => {
          const badgeColor =
            adj.value > 0
              ? "bg-[#E4EFE9] text-[#123C2D] border-[#1B523E]/25"
              : adj.value < 0
                ? "bg-[#FEE2E2] text-[#991B1B] border-[#991B1B]/25"
                : "bg-[#F2EAD9] text-[#43574D] border-[#D8CEB8]";
          return (
            <div
              key={adj.label}
              className="flex items-center justify-between gap-2 text-xs sm:text-sm"
            >
              <div>
                <span className="font-medium text-[#43574D]">{adj.label}</span>
                <span className="ml-1.5 text-xs text-[#43574D]/80">({adj.range})</span>
              </div>
              <span
                className={`rounded-full border px-2.5 py-0.5 text-xs font-bold tabular-nums ${badgeColor}`}
              >
                {adj.value > 0 ? `+${adj.value}` : adj.value} pts
              </span>
            </div>
          );
        })}
      </div>
    </div>
  );
}
