import Link from "next/link";
import { LandscapeIllustration, SproutIcon, TuneIcon } from "@/components/Icons";

export default function HomePage() {
  return (
    <main className="mx-auto max-w-[1440px] px-4 py-10 sm:px-6 lg:px-10 lg:py-16">
      <div className="mx-auto max-w-3xl text-center">
        <div className="mb-3 inline-flex items-center gap-2 rounded-full border border-[#D8CEB8] bg-[#FFFDF8] px-3.5 py-1 text-xs font-semibold uppercase tracking-wider text-[#1B523E]">
          <SproutIcon className="w-4 h-4 text-[#D97706]" />
          <span>Precision Agriculture Toolkit</span>
        </div>
        <h1 className="font-display text-3xl font-bold tracking-tight text-[#123C2D] sm:text-5xl">
          Choose Your Analysis Mode
        </h1>
        <p className="mt-3 text-base text-[#43574D] sm:text-lg">
          Run our trained Machine Learning recommender with exact soil and climate measurements, or evaluate 95 crops using deterministic soil, weather, and rotation rules.
        </p>
      </div>

      <div className="mx-auto mt-10 grid max-w-5xl grid-cols-1 gap-6 md:grid-cols-2">
        {/* Card 1: ML Prediction */}
        <Link
          href="/ml"
          className="group flex flex-col justify-between rounded-2xl border-2 border-[#123C2D] bg-[#FFFDF8] p-6 shadow-sm transition-all hover:-translate-y-0.5 hover:shadow-md sm:p-8"
        >
          <div>
            <div className="flex items-center justify-between">
              <span className="rounded-full bg-[#123C2D] px-3 py-1 text-xs font-bold uppercase tracking-wider text-[#FAF6EE]">
                Primary Recommender
              </span>
              <SproutIcon className="w-7 h-7 text-[#D97706]" />
            </div>
            <h2 className="mt-5 font-display text-2xl font-bold text-[#123C2D]">
              ML Prediction
            </h2>
            <p className="mt-2 text-base text-[#43574D]">
              Predict the top 5 crops with class probabilities using the Random Forest model trained on 22 crops (N, P, K, temperature, humidity, pH, and rainfall).
            </p>
            <ul className="mt-4 space-y-1.5 text-sm text-[#43574D]">
              <li>• All 7 numeric inputs required (no silent defaults)</li>
              <li>• Optional live weather prefill for temperature &amp; humidity</li>
              <li>• Top 5 probability ranking</li>
            </ul>
          </div>

          <div className="mt-6 inline-flex items-center gap-2 text-sm font-bold text-[#123C2D] group-hover:text-[#B45309]">
            <span>Open ML Prediction</span>
            <span aria-hidden="true">→</span>
          </div>
        </Link>

        {/* Card 2: Rule-Based Analysis */}
        <Link
          href="/rules"
          className="group flex flex-col justify-between rounded-2xl border border-[#D8CEB8] bg-[#FFFDF8] p-6 shadow-sm transition-all hover:-translate-y-0.5 hover:border-[#123C2D] hover:shadow-md sm:p-8"
        >
          <div>
            <div className="flex items-center justify-between">
              <span className="rounded-full bg-[#E4EFE9] px-3 py-1 text-xs font-bold uppercase tracking-wider text-[#123C2D]">
                95-Crop Engine
              </span>
              <TuneIcon className="w-7 h-7 text-[#1B523E]" />
            </div>
            <h2 className="mt-5 font-display text-2xl font-bold text-[#123C2D]">
              Rule-Based Analysis
            </h2>
            <p className="mt-2 text-base text-[#43574D]">
              Evaluate Crops, Fruits, or Fodder against live Open-Meteo seasonal climate, soil texture, water availability, pH, salinity, NPK levels, and crop rotation.
            </p>
            <ul className="mt-4 space-y-1.5 text-sm text-[#43574D]">
              <li>• City search &amp; GPS reverse geocoding</li>
              <li>• Expandable factor-by-factor score breakdown</li>
              <li>• Browser-saved analysis history</li>
            </ul>
          </div>

          <div className="mt-6 inline-flex items-center gap-2 text-sm font-bold text-[#123C2D] group-hover:text-[#B45309]">
            <span>Open Rule-Based Analysis</span>
            <span aria-hidden="true">→</span>
          </div>
        </Link>
      </div>

      <div className="mt-12 flex justify-center">
        <LandscapeIllustration className="w-36 h-28 opacity-80" />
      </div>
    </main>
  );
}
