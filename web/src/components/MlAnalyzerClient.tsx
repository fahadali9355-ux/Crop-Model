"use client";

import React, { useEffect, useRef, useState } from "react";
import { motion } from "framer-motion";
import type {
  LocationResult,
  MlNumericInputs,
  MlPredictResponse,
  SelectedLocation,
} from "@/lib/types";
import {
  AlertIcon,
  CloseIcon,
  GpsIcon,
  LandscapeIllustration,
  PinIcon,
  SproutIcon,
  SunIcon,
} from "@/components/Icons";
import { NumericInput } from "@/components/NumericInput";
import { ML_FIELD_LIMITS } from "@/lib/validation";

function useDebounce<T>(value: T, delay: number): T {
  const [debounced, setDebounced] = useState<T>(value);
  useEffect(() => {
    const id = setTimeout(() => setDebounced(value), delay);
    return () => clearTimeout(id);
  }, [value, delay]);
  return debounced;
}

interface FieldRule {
  key: keyof MlNumericInputs;
  label: string;
  min: number;
  max: number;
  step: string;
  unitHint: string;
  placeholder: string;
}

const ML_FIELDS: readonly FieldRule[] = [
  { key: "N", label: "Nitrogen (N)", min: ML_FIELD_LIMITS.N.min, max: ML_FIELD_LIMITS.N.max, step: "1", unitHint: `Dataset value (${ML_FIELD_LIMITS.N.min}–${ML_FIELD_LIMITS.N.max})`, placeholder: "e.g. 90" },
  { key: "P", label: "Phosphorus (P)", min: ML_FIELD_LIMITS.P.min, max: ML_FIELD_LIMITS.P.max, step: "1", unitHint: `Dataset value (${ML_FIELD_LIMITS.P.min}–${ML_FIELD_LIMITS.P.max})`, placeholder: "e.g. 42" },
  { key: "K", label: "Potassium (K)", min: ML_FIELD_LIMITS.K.min, max: ML_FIELD_LIMITS.K.max, step: "1", unitHint: `Dataset value (${ML_FIELD_LIMITS.K.min}–${ML_FIELD_LIMITS.K.max})`, placeholder: "e.g. 43" },
  { key: "temperature", label: "Temperature", min: ML_FIELD_LIMITS.temperature.min, max: ML_FIELD_LIMITS.temperature.max, step: "0.1", unitHint: `°C (${ML_FIELD_LIMITS.temperature.min} to ${ML_FIELD_LIMITS.temperature.max})`, placeholder: "e.g. 24.5" },
  { key: "humidity", label: "Humidity", min: ML_FIELD_LIMITS.humidity.min, max: ML_FIELD_LIMITS.humidity.max, step: "1", unitHint: `% (${ML_FIELD_LIMITS.humidity.min}–${ML_FIELD_LIMITS.humidity.max})`, placeholder: "e.g. 82" },
  { key: "ph", label: "Soil pH", min: ML_FIELD_LIMITS.ph.min, max: ML_FIELD_LIMITS.ph.max, step: "0.1", unitHint: `${ML_FIELD_LIMITS.ph.min}–${ML_FIELD_LIMITS.ph.max}`, placeholder: "e.g. 6.5" },
  { key: "rainfall", label: "Rainfall", min: ML_FIELD_LIMITS.rainfall.min, max: ML_FIELD_LIMITS.rainfall.max, step: "0.1", unitHint: `mm (${ML_FIELD_LIMITS.rainfall.min}–${ML_FIELD_LIMITS.rainfall.max})`, placeholder: "e.g. 203" },
];

function validateField(raw: string, rule: FieldRule): string | null {
  const trimmed = raw.trim();
  if (trimmed === "") {
    return `${rule.label} is required.`;
  }
  const num = Number(trimmed);
  if (!Number.isFinite(num)) {
    return `${rule.label} must be a valid number.`;
  }
  if (num < rule.min || num > rule.max) {
    return `${rule.label} must be between ${rule.min} and ${rule.max}.`;
  }
  return null;
}

export function MlAnalyzerClient() {
  const [values, setValues] = useState<Record<keyof MlNumericInputs, string>>({
    N: "",
    P: "",
    K: "",
    temperature: "",
    humidity: "",
    ph: "",
    rainfall: "",
  });
  const [touched, setTouched] = useState<Record<string, boolean>>({});
  const [showAllErrors, setShowAllErrors] = useState<boolean>(false);

  /* ── Optional live weather prefill state ── */
  const [searchQuery, setSearchQuery] = useState<string>("");
  const [selectedLocation, setSelectedLocation] = useState<SelectedLocation | null>(null);
  const [searchResults, setSearchResults] = useState<LocationResult[]>([]);
  const [searchLoading, setSearchLoading] = useState<boolean>(false);
  const [dropdownOpen, setDropdownOpen] = useState<boolean>(false);
  const [geoLoading, setGeoLoading] = useState<boolean>(false);
  const [weatherLoading, setWeatherLoading] = useState<boolean>(false);
  const [weatherPrefillNote, setWeatherPrefillNote] = useState<string | null>(null);
  const [weatherError, setWeatherError] = useState<string | null>(null);

  /* ── Prediction state ── */
  const [loading, setLoading] = useState<boolean>(false);
  const [mlResults, setMlResults] = useState<MlPredictResponse | null>(null);
  const [mlError, setMlError] = useState<{ message: string; mlUnavailable?: boolean } | null>(
    null
  );

  const dropdownRef = useRef<HTMLDivElement>(null);
  const debouncedQuery = useDebounce(searchQuery, 300);

  useEffect(() => {
    const handler = (e: MouseEvent) => {
      if (dropdownRef.current && !dropdownRef.current.contains(e.target as Node)) {
        setDropdownOpen(false);
      }
    };
    document.addEventListener("mousedown", handler);
    return () => document.removeEventListener("mousedown", handler);
  }, []);

  useEffect(() => {
    if (debouncedQuery.trim().length < 2) {
      setSearchResults([]);
      setDropdownOpen(false);
      return;
    }

    const controller = new AbortController();
    const run = async () => {
      setSearchLoading(true);
      try {
        const res = await fetch(
          `/api/location-search?q=${encodeURIComponent(debouncedQuery.trim())}`,
          { signal: controller.signal }
        );
        if (!res.ok) return;
        const data = (await res.json()) as { results?: LocationResult[] };
        setSearchResults(Array.isArray(data.results) ? data.results : []);
        setDropdownOpen(true);
      } catch (err) {
        if (err instanceof Error && err.name !== "AbortError") {
          setSearchResults([]);
        }
      } finally {
        setSearchLoading(false);
      }
    };
    void run();
    return () => controller.abort();
  }, [debouncedQuery]);

  const prefillWeather = async (lat: number, lon: number, label: string) => {
    setWeatherLoading(true);
    setWeatherError(null);
    try {
      const res = await fetch(
        `/api/weather?lat=${encodeURIComponent(String(lat))}&lon=${encodeURIComponent(String(lon))}`,
        { signal: AbortSignal.timeout(6000) }
      );
      if (!res.ok) {
        setWeatherError("Could not fetch live weather for this location. Enter values manually.");
        return;
      }
      const data = (await res.json()) as { temperature?: number; humidity?: number };
      if (typeof data.temperature === "number" && typeof data.humidity === "number") {
        setValues((prev) => ({
          ...prev,
          temperature: String(Number(data.temperature!.toFixed(1))),
          humidity: String(Math.round(data.humidity!)),
        }));
        setTouched((prev) => ({ ...prev, temperature: true, humidity: true }));
        setWeatherPrefillNote(
          `Temperature (${data.temperature.toFixed(1)}°C) and Humidity (${Math.round(data.humidity)}%) prefilled from live Open-Meteo weather for ${label} — editable.`
        );
      }
    } catch {
      setWeatherError("Could not fetch live weather. Enter temperature and humidity manually.");
    } finally {
      setWeatherLoading(false);
    }
  };

  const handleSelectCity = (loc: LocationResult) => {
    const label = [loc.name, loc.admin1, loc.country].filter(Boolean).join(", ");
    setSelectedLocation({ label, latitude: loc.latitude, longitude: loc.longitude });
    setSearchQuery("");
    setDropdownOpen(false);
    void prefillWeather(loc.latitude, loc.longitude, label);
  };

  const handleUseGps = () => {
    if (typeof navigator === "undefined" || !navigator.geolocation) {
      setWeatherError("Geolocation is not supported in this browser.");
      return;
    }
    setGeoLoading(true);
    setWeatherError(null);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const lat = pos.coords.latitude;
        const lon = pos.coords.longitude;
        const label = `${lat.toFixed(4)}°, ${lon.toFixed(4)}° (GPS)`;
        setSelectedLocation({ label, latitude: lat, longitude: lon });
        setGeoLoading(false);
        void prefillWeather(lat, lon, label);
      },
      () => {
        setGeoLoading(false);
        setWeatherError("Location access denied or unavailable.");
      },
      { enableHighAccuracy: true, timeout: 10000 }
    );
  };

  const fieldErrors: Partial<Record<keyof MlNumericInputs, string>> = {};
  for (const rule of ML_FIELDS) {
    const err = validateField(values[rule.key], rule);
    if (err) fieldErrors[rule.key] = err;
  }
  const isFormValid = Object.keys(fieldErrors).length === 0;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setShowAllErrors(true);
    if (!isFormValid) return;

    setLoading(true);
    setMlError(null);
    setMlResults(null);

    const payload: MlNumericInputs = {
      N: Number(values.N),
      P: Number(values.P),
      K: Number(values.K),
      temperature: Number(values.temperature),
      humidity: Number(values.humidity),
      ph: Number(values.ph),
      rainfall: Number(values.rainfall),
    };

    try {
      const res = await fetch("/api/ml-predict", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const data = await res.json().catch(() => null);
      if (!res.ok) {
        setMlError({
          message:
            data && typeof data === "object" && "error" in data
              ? String(data.error)
              : "ML prediction failed.",
          mlUnavailable:
            res.status === 503 ||
            Boolean(
              data &&
                typeof data === "object" &&
                "mlUnavailable" in data &&
                data.mlUnavailable
            ),
        });
        return;
      }
      setMlResults(data as MlPredictResponse);
    } catch {
      setMlError({
        message: "Failed to reach the ML prediction API route.",
        mlUnavailable: true,
      });
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="mx-auto max-w-[1440px] px-4 py-6 sm:px-6 lg:px-10 lg:py-8">
      <div className="mb-6">
        <span className="inline-flex items-center gap-2 rounded-full border border-[#D8CEB8] bg-[#FFFDF8] px-3 py-1 text-xs font-semibold uppercase tracking-wider text-[#1B523E]">
          <SproutIcon className="w-4 h-4 text-[#D97706]" />
          <span>Random Forest • 22 Crops</span>
        </span>
        <h1 className="mt-2 font-display text-3xl font-bold tracking-tight text-[#123C2D] sm:text-4xl">
          ML Crop Prediction
        </h1>
        <p className="mt-1.5 max-w-2xl text-base text-[#43574D]">
          Enter all 7 required soil and climate values. Predictions run strictly after every required field is filled.
        </p>
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12 lg:gap-8 items-start">
        {/* LEFT: ML Inputs */}
        <section
          aria-label="ML prediction inputs"
          className="lg:col-span-7 rounded-2xl border border-[#D8CEB8] bg-[#FFFDF8] p-5 shadow-sm sm:p-7 space-y-6"
        >
          {/* Optional Weather Prefill Helper */}
          <div className="rounded-xl border border-[#D8CEB8] bg-[#FAF6EE] p-4 space-y-3">
            <div className="flex items-center gap-2 text-sm font-semibold text-[#123C2D]">
              <SunIcon className="w-4 h-4 text-[#D97706]" />
              <span>Optional: Prefill Temperature &amp; Humidity from Live Weather</span>
            </div>

            {selectedLocation ? (
              <div className="flex items-center justify-between gap-2 rounded-xl border border-[#1B523E]/30 bg-[#E4EFE9] px-3.5 py-2.5 text-sm">
                <span className="truncate font-semibold text-[#123C2D]">
                  {selectedLocation.label}
                </span>
                <button
                  type="button"
                  onClick={() => {
                    setSelectedLocation(null);
                    setWeatherPrefillNote(null);
                  }}
                  aria-label="Clear weather location"
                  className="rounded-lg p-1 text-[#123C2D] hover:bg-[#123C2D]/10"
                >
                  <CloseIcon className="w-4 h-4" />
                </button>
              </div>
            ) : (
              <div className="relative" ref={dropdownRef}>
                <div className="relative">
                  <span className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-[#43574D]">
                    <PinIcon className="w-4 h-4" />
                  </span>
                  <input
                    type="text"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder="Optional city lookup for live weather..."
                    aria-label="City lookup for live weather prefill"
                    className="h-11 w-full rounded-xl border border-[#D8CEB8] bg-[#FFFDF8] pl-9 pr-11 text-base text-[#13221B]"
                  />
                  <button
                    type="button"
                    onClick={handleUseGps}
                    disabled={geoLoading}
                    aria-label="Use GPS for live weather prefill"
                    title="Use GPS for live weather"
                    className="absolute right-1.5 top-1/2 -translate-y-1/2 rounded-lg p-2 text-[#123C2D] hover:bg-[#E4EFE9] disabled:opacity-50"
                  >
                    <GpsIcon className={`w-4 h-4 ${geoLoading ? "animate-spin" : ""}`} />
                  </button>
                </div>

                {searchLoading && (
                  <p className="mt-1 text-xs text-[#43574D]">Searching cities...</p>
                )}

                {dropdownOpen && searchResults.length > 0 && (
                  <ul className="absolute left-0 right-0 top-full z-30 mt-1.5 max-h-52 overflow-y-auto rounded-xl border border-[#D8CEB8] bg-[#FFFDF8] p-1.5 shadow-lg">
                    {searchResults.map((loc, idx) => (
                      <li key={`${loc.name}-${idx}`}>
                        <button
                          type="button"
                          onClick={() => handleSelectCity(loc)}
                          className="w-full rounded-lg px-3 py-2 text-left text-sm hover:bg-[#E4EFE9]"
                        >
                          <span className="font-semibold text-[#123C2D]">{loc.name}</span>{" "}
                          <span className="text-xs text-[#43574D]">
                            {[loc.admin1, loc.country].filter(Boolean).join(", ")}
                          </span>
                        </button>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            )}

            {weatherLoading && (
              <p className="text-xs text-[#1B523E]">Fetching live Open-Meteo weather...</p>
            )}
            {weatherPrefillNote && (
              <p className="rounded-lg bg-[#E4EFE9] px-3 py-2 text-xs font-medium text-[#123C2D]">
                {weatherPrefillNote}
              </p>
            )}
            {weatherError && (
              <p className="text-xs text-[#92400E]">{weatherError}</p>
            )}
          </div>

          <form onSubmit={handleSubmit} noValidate className="space-y-5">
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              {ML_FIELDS.map((rule) => {
                const err = fieldErrors[rule.key];
                const showErr = Boolean(err && (touched[rule.key] || showAllErrors));
                const isWeatherPrefilled =
                  Boolean(weatherPrefillNote) &&
                  (rule.key === "temperature" || rule.key === "humidity");

                return (
                  <div key={rule.key} className="space-y-1.5">
                    <div className="flex items-center justify-between gap-2">
                      <label
                        htmlFor={`ml-${rule.key}`}
                        className="text-sm font-semibold text-[#123C2D]"
                      >
                        {rule.label} <span className="text-[#991B1B]">*</span>
                      </label>
                      <span className="text-xs text-[#43574D]">{rule.unitHint}</span>
                    </div>
                    <NumericInput
                      id={`ml-${rule.key}`}
                      min={rule.min}
                      max={rule.max}
                      required
                      value={values[rule.key]}
                      onValueChange={(next) => {
                        setValues((prev) => ({ ...prev, [rule.key]: next }));
                        setTouched((prev) => ({ ...prev, [rule.key]: true }));
                      }}
                      onBlur={() => setTouched((prev) => ({ ...prev, [rule.key]: true }))}
                      placeholder={rule.placeholder}
                      externalError={showErr ? err : null}
                      className={`h-12 w-full rounded-xl border bg-[#FAF6EE] px-3.5 text-base text-[#13221B] ${
                        showErr ? "border-[#991B1B]" : "border-[#D8CEB8]"
                      }`}
                    />
                    {isWeatherPrefilled && !showErr && (
                      <p className="text-xs text-[#1B523E]">
                        Prefilled from live weather (editable)
                      </p>
                    )}
                  </div>
                );
              })}
            </div>

            {!isFormValid && (
              <p className="text-xs text-[#43574D]">
                Fill all 7 required fields with valid values to enable prediction.
              </p>
            )}

            <button
              type="submit"
              disabled={!isFormValid || loading}
              className="flex h-14 w-full items-center justify-center gap-2.5 rounded-xl bg-[#D97706] px-6 text-base font-bold text-white shadow-sm hover:bg-[#B45309] disabled:cursor-not-allowed disabled:opacity-50 transition-colors"
            >
              <SproutIcon className={`w-5 h-5 ${loading ? "animate-pulse" : ""}`} />
              <span>{loading ? "Running ML Prediction..." : "Predict Top 5 Crops"}</span>
            </button>
          </form>
        </section>

        {/* RIGHT: ML Results */}
        <section
          aria-label="ML prediction results"
          className="lg:col-span-5 rounded-2xl border border-[#D8CEB8] bg-[#FFFDF8] p-5 shadow-sm sm:p-6"
        >
          <div className="mb-4 flex items-center justify-between border-b border-[#D8CEB8] pb-3">
            <h2 className="font-display text-xl font-bold text-[#123C2D]">
              ML Prediction (Top 5)
            </h2>
            {mlResults && (
              <div className="text-right">
                <span className="block text-xs font-bold text-[#123C2D]">
                  {mlResults.model_name}
                </span>
                {typeof mlResults.test_accuracy === "number" && (
                  <span className="text-xs text-[#43574D]">
                    Test acc: {(mlResults.test_accuracy * 100).toFixed(1)}%
                  </span>
                )}
              </div>
            )}
          </div>

          {loading ? (
            <div className="flex flex-col items-center justify-center py-14 text-center space-y-3">
              <div className="h-10 w-10 animate-spin rounded-full border-4 border-[#E8DEC8] border-t-[#123C2D]" />
              <p className="text-sm text-[#43574D]">Running Random Forest inference...</p>
            </div>
          ) : mlError ? (
            <div
              role="alert"
              className="rounded-xl border border-[#D97706]/40 bg-[#FEF3C7] p-4 text-sm text-[#92400E] space-y-2"
            >
              <p className="font-bold flex items-center gap-1.5">
                <AlertIcon className="w-4 h-4 shrink-0" />
                <span>
                  {mlError.mlUnavailable
                    ? "ML API Is Not Running"
                    : "ML Prediction Error"}
                </span>
              </p>
              <p className="text-xs leading-relaxed break-words">{mlError.message}</p>
            </div>
          ) : mlResults ? (
            <div className="space-y-3">
              {mlResults.predictions.map((pred, idx) => {
                const pct = Math.min(100, Math.max(0, pred.probability * 100));
                return (
                  <motion.div
                    key={pred.crop}
                    initial={{ opacity: 0, y: 8 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ duration: 0.18, delay: idx * 0.04 }}
                    className={`rounded-xl border p-3.5 ${
                      idx === 0
                        ? "border-[#123C2D] bg-[#FAF6EE] shadow-sm"
                        : "border-[#D8CEB8] bg-[#FFFDF8]"
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2.5 min-w-0">
                        <span
                          className={`inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-xs font-bold ${
                            idx === 0
                              ? "bg-[#123C2D] text-[#FAF6EE]"
                              : "bg-[#E4EFE9] text-[#123C2D]"
                          }`}
                        >
                          {idx + 1}
                        </span>
                        <span className="font-display truncate text-lg font-bold capitalize text-[#123C2D]">
                          {pred.crop}
                        </span>
                        {idx === 0 && (
                          <span className="rounded bg-[#FEF3C7] px-2 py-0.5 text-[10px] font-bold uppercase text-[#92400E]">
                            Top ML Pick
                          </span>
                        )}
                      </div>
                      <span className="text-sm font-bold tabular-nums text-[#123C2D]">
                        {pct.toFixed(1)}%
                      </span>
                    </div>
                    <div className="mt-2 h-2 w-full overflow-hidden rounded-full bg-[#E8DEC8]">
                      <div
                        className={`h-full rounded-full transition-all duration-500 ${
                          idx === 0 ? "bg-[#123C2D]" : "bg-[#D97706]"
                        }`}
                        style={{ width: `${pct}%` }}
                      />
                    </div>
                  </motion.div>
                );
              })}
            </div>
          ) : (
            <div className="flex flex-col items-center justify-center py-12 text-center">
              <LandscapeIllustration className="mb-3 w-32 h-28" />
              <p className="font-display text-lg font-bold text-[#123C2D]">
                Ready for ML Prediction
              </p>
              <p className="mt-1 max-w-xs text-sm text-[#43574D]">
                Fill all 7 required inputs on the left and click Predict Top 5 Crops.
              </p>
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
