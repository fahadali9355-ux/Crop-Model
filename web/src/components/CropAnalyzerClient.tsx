"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import {
  CATEGORY_OPTIONS,
  NUTRIENT_OPTIONS,
  SOIL_SALINITY_OPTIONS,
  SOIL_TYPE_OPTIONS,
  WATER_AVAILABILITY_OPTIONS,
  type AnalyzerRequestPayload,
  type CategoryValue,
  type CropAnalyzerResponse,
  type LocationResult,
  type MlNumericInputs,
  type MlPredictResponse,
  type NutrientValue,
  type SalinityValue,
  type SavedHistoryEntry,
  type SelectedLocation,
  type SoilTypeValue,
  type WaterValue,
} from "@/lib/types";
import {
  clearHistory,
  deleteHistoryEntry,
  loadHistory,
  saveHistoryEntry,
} from "@/lib/history";
import {
  AlertIcon,
  BookmarkIcon,
  CalendarIcon,
  CheckCircleIcon,
  ChevronDownIcon,
  CloseIcon,
  DropletIcon,
  GpsIcon,
  LandscapeIllustration,
  LeafIcon,
  PinIcon,
  RainIcon,
  RefreshIcon,
  SproutIcon,
  SunIcon,
  TrashIcon,
  TreeIcon,
  TuneIcon,
} from "@/components/Icons";
import { ScoreBreakdownChart } from "@/components/ScoreBreakdownChart";

function useDebounce<T>(value: T, delay: number): T {
  const [debounced, setDebounced] = useState<T>(value);
  useEffect(() => {
    const id = setTimeout(() => setDebounced(value), delay);
    return () => clearTimeout(id);
  }, [value, delay]);
  return debounced;
}

const STEPS = [
  { id: 1, title: "Location & Focus" },
  { id: 2, title: "Soil & Water" },
  { id: 3, title: "Lab & Climate (ML)" },
] as const;

interface CropAnalyzerClientProps {
  cropNames: string[];
}

export function CropAnalyzerClient({ cropNames }: CropAnalyzerClientProps) {
  /* ── Step state ── */
  const [currentStep, setCurrentStep] = useState<1 | 2 | 3>(1);

  /* ── Form state ── */
  const [category, setCategory] = useState<CategoryValue>("CROP");
  const [soilType, setSoilType] = useState<SoilTypeValue>("LOAMY");
  const [soilPh, setSoilPh] = useState<string>("");
  const [waterAvailability, setWaterAvailability] = useState<WaterValue>("MEDIUM");
  const [previousCrop, setPreviousCrop] = useState<string>("");
  const [soilSalinity, setSoilSalinity] = useState<"" | SalinityValue>("");
  const [nitrogenLevel, setNitrogenLevel] = useState<"" | NutrientValue>("");
  const [phosphorusLevel, setPhosphorusLevel] = useState<"" | NutrientValue>("");
  const [potassiumLevel, setPotassiumLevel] = useState<"" | NutrientValue>("");

  /* ── ML numeric inputs (dataset units; never derived from LOW/MEDIUM/HIGH) ── */
  const [mlNitrogen, setMlNitrogen] = useState<string>("90");
  const [mlPhosphorus, setMlPhosphorus] = useState<string>("42");
  const [mlPotassium, setMlPotassium] = useState<string>("43");
  const [mlTemperature, setMlTemperature] = useState<string>("");
  const [mlHumidity, setMlHumidity] = useState<string>("");
  const [mlRainfall, setMlRainfall] = useState<string>("200");
  const [weatherPrefillLoading, setWeatherPrefillLoading] = useState<boolean>(false);

  /* ── Location search state ── */
  const [searchQuery, setSearchQuery] = useState<string>("");
  const [selectedLocation, setSelectedLocation] = useState<SelectedLocation | null>(
    null
  );
  const [searchResults, setSearchResults] = useState<LocationResult[]>([]);
  const [searchLoading, setSearchLoading] = useState<boolean>(false);
  const [searchError, setSearchError] = useState<string | null>(null);
  const [noResults, setNoResults] = useState<boolean>(false);
  const [dropdownOpen, setDropdownOpen] = useState<boolean>(false);
  const [activeOptionIndex, setActiveOptionIndex] = useState<number>(-1);
  const [locationValidationError, setLocationValidationError] = useState<string | null>(
    null
  );
  const [geoLoading, setGeoLoading] = useState<boolean>(false);

  /* ── Results & History state ── */
  const [activeTab, setActiveTab] = useState<"results" | "history">("results");
  const [history, setHistory] = useState<SavedHistoryEntry[]>([]);
  const [saved, setSaved] = useState<boolean>(false);
  const [toast, setToast] = useState<{
    message: string;
    type: "success" | "error";
  } | null>(null);

  /* ── Submit state ── */
  const [loading, setLoading] = useState<boolean>(false);
  const [loadingMessage, setLoadingMessage] = useState<string>(
    "Checking live weather conditions for your land..."
  );
  const [results, setResults] = useState<CropAnalyzerResponse | null>(null);
  const [mlResults, setMlResults] = useState<MlPredictResponse | null>(null);
  const [mlError, setMlError] = useState<{
    message: string;
    mlUnavailable?: boolean;
  } | null>(null);
  const [submitError, setSubmitError] = useState<{
    message: string;
    isWeather: boolean;
  } | null>(null);
  const [lastPayload, setLastPayload] = useState<AnalyzerRequestPayload | null>(
    null
  );
  const [lastMlInputs, setLastMlInputs] = useState<MlNumericInputs | null>(null);
  const [expandedCrops, setExpandedCrops] = useState<Record<string, boolean>>({});

  /* ── Previous crop autocomplete state ── */
  const [prevCropOpen, setPrevCropOpen] = useState<boolean>(false);
  const [prevCropActiveIdx, setPrevCropActiveIdx] = useState<number>(-1);
  const prevCropRef = useRef<HTMLDivElement>(null);
  const searchInputRef = useRef<HTMLInputElement>(null);
  const dropdownRef = useRef<HTMLDivElement>(null);
  const slowTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const debouncedQuery = useDebounce(searchQuery, 300);

  /* ── Load browser history on mount ── */
  useEffect(() => {
    setHistory(loadHistory());
  }, []);

  /* ── Close dropdowns on outside click ── */
  useEffect(() => {
    const handler = (e: MouseEvent) => {
      if (dropdownRef.current && !dropdownRef.current.contains(e.target as Node)) {
        setDropdownOpen(false);
      }
      if (prevCropRef.current && !prevCropRef.current.contains(e.target as Node)) {
        setPrevCropOpen(false);
      }
    };
    document.addEventListener("mousedown", handler);
    return () => document.removeEventListener("mousedown", handler);
  }, []);

  /* ── Geocoding search on debounced query ── */
  useEffect(() => {
    if (debouncedQuery.trim().length < 2) {
      setSearchResults([]);
      setNoResults(false);
      setDropdownOpen(false);
      setSearchError(null);
      setActiveOptionIndex(-1);
      return;
    }

    const controller = new AbortController();

    const doSearch = async () => {
      setSearchLoading(true);
      setSearchError(null);
      setNoResults(false);

      try {
        const res = await fetch(
          `/api/location-search?q=${encodeURIComponent(debouncedQuery.trim())}`,
          { signal: controller.signal }
        );

        if (!res.ok) {
          throw new Error("search_unavailable");
        }

        const data = await res.json();
        const found: LocationResult[] = Array.isArray(data.results)
          ? data.results
          : [];

        setSearchResults(found);
        setNoResults(found.length === 0);
        setDropdownOpen(true);
        setActiveOptionIndex(found.length > 0 ? 0 : -1);
      } catch (err) {
        if (err instanceof Error && err.name === "AbortError") return;
        setSearchError(
          "Location search is temporarily unavailable. You can still use 'My Location' or try again in a moment."
        );
        setDropdownOpen(false);
      } finally {
        setSearchLoading(false);
      }
    };

    doSearch();
    return () => controller.abort();
  }, [debouncedQuery]);

  /* ── Reset saved indicator when inputs change ── */
  useEffect(() => {
    setSaved(false);
  }, [
    category,
    soilType,
    soilPh,
    waterAvailability,
    previousCrop,
    selectedLocation,
    soilSalinity,
    nitrogenLevel,
    phosphorusLevel,
    potassiumLevel,
    mlNitrogen,
    mlPhosphorus,
    mlPotassium,
    mlTemperature,
    mlHumidity,
    mlRainfall,
  ]);

  const showToast = (message: string, type: "success" | "error") => {
    setToast({ message, type });
    setTimeout(() => setToast(null), 3200);
  };

  const prefillLiveWeather = useCallback(async (lat: number, lon: number) => {
    setWeatherPrefillLoading(true);
    try {
      const res = await fetch(
        `/api/weather?lat=${encodeURIComponent(String(lat))}&lon=${encodeURIComponent(String(lon))}`,
        { signal: AbortSignal.timeout(6000) }
      );
      if (!res.ok) return;
      const data = (await res.json()) as {
        temperature?: number;
        humidity?: number;
      };
      if (typeof data.temperature === "number") {
        setMlTemperature(String(Number(data.temperature.toFixed(1))));
      }
      if (typeof data.humidity === "number") {
        setMlHumidity(String(Math.round(data.humidity)));
      }
    } catch {
      // Non-blocking: user can still type temperature/humidity manually
    } finally {
      setWeatherPrefillLoading(false);
    }
  }, []);

  /* ── GPS handler ── */
  const handleUseLocation = () => {
    if (typeof navigator === "undefined" || !navigator.geolocation) {
      setLocationValidationError(
        "Geolocation is not supported by your browser. Please search for your city."
      );
      return;
    }

    setGeoLoading(true);
    setLocationValidationError(null);
    setSearchError(null);

    navigator.geolocation.getCurrentPosition(
      (position) => {
        const lat = position.coords.latitude;
        const lng = position.coords.longitude;
        const fallbackLabel = `${lat.toFixed(4)}° N, ${lng.toFixed(4)}° E (GPS)`;

        // Set coordinates immediately so analysis is never blocked
        setSelectedLocation({
          label: fallbackLabel,
          latitude: lat,
          longitude: lng,
        });
        setSearchQuery("");
        setDropdownOpen(false);
        setGeoLoading(false);
        void prefillLiveWeather(lat, lng);

        // Best-effort reverse geocoding on button click only
        void fetch(
          `/api/reverse-geocode?lat=${encodeURIComponent(String(lat))}&lon=${encodeURIComponent(String(lng))}`,
          { signal: AbortSignal.timeout(9000) }
        )
          .then(async (res) => {
            if (!res.ok) return null;
            const data = (await res.json()) as { label?: string | null };
            return typeof data.label === "string" && data.label.trim().length > 0
              ? data.label.trim()
              : null;
          })
          .then((placeName) => {
            if (!placeName) return;
            setSelectedLocation((prev) => {
              if (!prev || prev.latitude !== lat || prev.longitude !== lng) {
                return prev;
              }
              return { ...prev, label: placeName };
            });
          })
          .catch(() => {
            // Keep raw coordinate label on failure or timeout
          });
      },
      (err) => {
        setGeoLoading(false);
        if (err.code === err.PERMISSION_DENIED) {
          setLocationValidationError(
            "Location access was denied. Please search for your city instead."
          );
        } else {
          setLocationValidationError(
            "Couldn't detect your location. Please search for your city instead."
          );
        }
        setTimeout(() => searchInputRef.current?.focus(), 100);
      },
      { enableHighAccuracy: true, timeout: 10000 }
    );
  };

  const handleSelectLocation = (loc: LocationResult) => {
    const parts = [loc.name, loc.admin1, loc.country].filter(Boolean);
    setSelectedLocation({
      label: parts.join(", "),
      latitude: loc.latitude,
      longitude: loc.longitude,
    });
    setSearchQuery("");
    setDropdownOpen(false);
    setSearchResults([]);
    setNoResults(false);
    setActiveOptionIndex(-1);
    setLocationValidationError(null);
    void prefillLiveWeather(loc.latitude, loc.longitude);
  };

  const clearLocation = () => {
    setSelectedLocation(null);
    setSearchQuery("");
    setLocationValidationError(null);
    setCurrentStep(1);
    setTimeout(() => searchInputRef.current?.focus(), 50);
  };

  const filteredPrevCrops = React.useMemo(() => {
    const q = previousCrop.trim().toLowerCase();
    if (!q) return cropNames.slice(0, 8);
    return cropNames
      .filter((name) => name.toLowerCase().includes(q))
      .slice(0, 8);
  }, [cropNames, previousCrop]);

  const handlePrevCropKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (!prevCropOpen || filteredPrevCrops.length === 0) {
      if (e.key === "ArrowDown" && filteredPrevCrops.length > 0) {
        e.preventDefault();
        setPrevCropOpen(true);
        setPrevCropActiveIdx(0);
      } else if (e.key === "Escape") {
        setPrevCropOpen(false);
      }
      return;
    }

    if (e.key === "ArrowDown") {
      e.preventDefault();
      setPrevCropActiveIdx((prev) => (prev + 1) % filteredPrevCrops.length);
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      setPrevCropActiveIdx((prev) =>
        prev <= 0 ? filteredPrevCrops.length - 1 : prev - 1
      );
    } else if (e.key === "Enter" && prevCropActiveIdx >= 0) {
      e.preventDefault();
      setPreviousCrop(filteredPrevCrops[prevCropActiveIdx]);
      setPrevCropOpen(false);
      setPrevCropActiveIdx(-1);
    } else if (e.key === "Escape") {
      e.preventDefault();
      setPrevCropOpen(false);
      setPrevCropActiveIdx(-1);
    }
  };

  const handleLocationKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (!dropdownOpen || searchResults.length === 0) {
      if (e.key === "Escape") setDropdownOpen(false);
      return;
    }

    if (e.key === "ArrowDown") {
      e.preventDefault();
      setActiveOptionIndex((prev) => (prev + 1) % searchResults.length);
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      setActiveOptionIndex((prev) =>
        prev <= 0 ? searchResults.length - 1 : prev - 1
      );
    } else if (e.key === "Enter" && activeOptionIndex >= 0) {
      e.preventDefault();
      handleSelectLocation(searchResults[activeOptionIndex]);
    } else if (e.key === "Escape") {
      e.preventDefault();
      setDropdownOpen(false);
    }
  };

  const submitAnalysis = useCallback(
    async (
      payload: AnalyzerRequestPayload,
      mlPayload: MlNumericInputs | null,
      mlMissingNote: string | null
    ) => {
      setLoading(true);
      setSubmitError(null);
      setMlError(null);
      setResults(null);
      setMlResults(null);
      setActiveTab("results");
      setLoadingMessage("Checking live weather conditions and running ML + rule models...");

      slowTimerRef.current = setTimeout(() => {
        setLoadingMessage("This is taking a bit longer than usual, hang tight...");
      }, 5000);

      try {
        const rulePromise = fetch("/api/crop-analyzer", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(payload),
        });

        const mlPromise = mlPayload
          ? fetch("/api/ml-predict", {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify(mlPayload),
            })
          : Promise.resolve(null);

        const [ruleRes, mlRes] = await Promise.all([rulePromise, mlPromise]);

        // Process ML prediction result
        if (!mlPayload) {
          setMlError({
            message:
              mlMissingNote ??
              "Enter numeric N, P, K, temperature, humidity, soil pH, and rainfall to run ML prediction.",
          });
        } else if (mlRes) {
          const mlData = await mlRes.json().catch(() => null);
          if (!mlRes.ok) {
            setMlError({
              message:
                mlData && typeof mlData === "object" && "error" in mlData
                  ? String(mlData.error)
                  : "ML prediction failed.",
              mlUnavailable:
                mlRes.status === 503 ||
                Boolean(
                  mlData &&
                    typeof mlData === "object" &&
                    "mlUnavailable" in mlData &&
                    mlData.mlUnavailable
                ),
            });
          } else {
            setMlResults(mlData as MlPredictResponse);
          }
        }

        // Process rule-based comparison result
        const ruleData = await ruleRes.json();
        if (!ruleRes.ok) {
          const isWeather = ruleRes.status === 502;
          setSubmitError({
            message: isWeather
              ? "We couldn't fetch live weather data for this location. Please try again."
              : ruleData.error || "An error occurred while fetching recommendations.",
            isWeather,
          });
          return;
        }

        setResults(ruleData);
        setExpandedCrops({});
      } catch {
        setSubmitError({
          message:
            "Something went wrong connecting to the server. Please check your connection and try again.",
          isWeather: false,
        });
      } finally {
        if (slowTimerRef.current) clearTimeout(slowTimerRef.current);
        setLoading(false);
      }
    },
    []
  );

  const handleAnalyze = async (e: React.FormEvent) => {
    e.preventDefault();

    if (!selectedLocation) {
      setCurrentStep(1);
      setLocationValidationError("Please search and select your location first.");
      setTimeout(() => searchInputRef.current?.focus(), 60);
      return;
    }

    const payload: AnalyzerRequestPayload = {
      latitude: selectedLocation.latitude,
      longitude: selectedLocation.longitude,
      soilType,
      waterAvailability,
      category,
    };

    if (soilPh.trim() !== "") {
      const phVal = parseFloat(soilPh);
      if (!Number.isNaN(phVal)) {
        payload.soilPh = phVal;
      }
    }

    if (category !== "FRUIT" && previousCrop.trim() !== "") {
      payload.previousCrop = previousCrop.trim();
    }

    if (soilSalinity !== "") payload.soilSalinity = soilSalinity;
    if (nitrogenLevel !== "") payload.nitrogenLevel = nitrogenLevel;
    if (phosphorusLevel !== "") payload.phosphorusLevel = phosphorusLevel;
    if (potassiumLevel !== "") payload.potassiumLevel = potassiumLevel;

    // Build ML numeric payload strictly from numeric inputs (never from LOW/MEDIUM/HIGH)
    const parseNum = (raw: string): number | null => {
      if (raw.trim() === "") return null;
      const n = Number(raw);
      return Number.isFinite(n) ? n : null;
    };

    const nVal = parseNum(mlNitrogen);
    const pVal = parseNum(mlPhosphorus);
    const kVal = parseNum(mlPotassium);
    const tempVal = parseNum(mlTemperature);
    const humVal = parseNum(mlHumidity);
    const phValForMl = parseNum(soilPh === "" ? "6.5" : soilPh);
    const rainVal = parseNum(mlRainfall);

    const missingFields: string[] = [];
    if (nVal === null) missingFields.push("N (dataset value)");
    if (pVal === null) missingFields.push("P (dataset value)");
    if (kVal === null) missingFields.push("K (dataset value)");
    if (tempVal === null) missingFields.push("Temperature (°C)");
    if (humVal === null) missingFields.push("Humidity (%)");
    if (phValForMl === null) missingFields.push("Soil pH");
    if (rainVal === null) missingFields.push("Rainfall (mm)");

    const mlPayload: MlNumericInputs | null =
      missingFields.length === 0
        ? {
            N: nVal!,
            P: pVal!,
            K: kVal!,
            temperature: tempVal!,
            humidity: humVal!,
            ph: phValForMl!,
            rainfall: rainVal!,
          }
        : null;

    const mlMissingNote =
      missingFields.length > 0
        ? `ML prediction skipped — missing numeric fields: ${missingFields.join(", ")}.`
        : null;

    setLastPayload(payload);
    setLastMlInputs(mlPayload);
    await submitAnalysis(payload, mlPayload, mlMissingNote);
  };

  const handleRetry = () => {
    if (lastPayload) {
      void submitAnalysis(lastPayload, lastMlInputs, null);
    }
  };

  const handleSave = () => {
    if (!results || !lastPayload) return;

    const entry: SavedHistoryEntry = {
      id:
        typeof crypto !== "undefined" && typeof crypto.randomUUID === "function"
          ? crypto.randomUUID()
          : `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
      createdAt: new Date().toISOString(),
      locationLabel:
        selectedLocation?.label ??
        `${lastPayload.latitude.toFixed(4)}, ${lastPayload.longitude.toFixed(4)}`,
      inputData: lastPayload,
      results,
      mlInputs: lastMlInputs,
      mlResults,
    };

    const res = saveHistoryEntry(entry);
    setHistory(res.history);
    if (res.ok) {
      setSaved(true);
      showToast("Analysis saved to browser history.", "success");
    } else {
      showToast(res.error ?? "Could not save analysis.", "error");
    }
  };

  const loadHistoryItem = (item: SavedHistoryEntry) => {
    setResults(item.results);
    setActiveTab("results");
    setExpandedCrops({});

    const input = item.inputData;
    setCategory(input.category);
    setSoilType(input.soilType);
    setSoilPh(input.soilPh !== undefined ? String(input.soilPh) : "");
    setWaterAvailability(input.waterAvailability);
    setPreviousCrop(input.previousCrop ?? "");
    setSoilSalinity(input.soilSalinity ?? "");
    setNitrogenLevel(input.nitrogenLevel ?? "");
    setPhosphorusLevel(input.phosphorusLevel ?? "");
    setPotassiumLevel(input.potassiumLevel ?? "");

    setSelectedLocation({
      label:
        item.locationLabel ||
        `${input.latitude.toFixed(4)}, ${input.longitude.toFixed(4)}`,
      latitude: input.latitude,
      longitude: input.longitude,
    });
    setLastPayload(input);
    setMlResults(item.mlResults ?? null);
    setLastMlInputs(item.mlInputs ?? null);
    setMlError(null);
    if (item.mlInputs) {
      setMlNitrogen(String(item.mlInputs.N));
      setMlPhosphorus(String(item.mlInputs.P));
      setMlPotassium(String(item.mlInputs.K));
      setMlTemperature(String(item.mlInputs.temperature));
      setMlHumidity(String(item.mlInputs.humidity));
      setMlRainfall(String(item.mlInputs.rainfall));
    }
    setSaved(true);
  };

  const handleDeleteHistory = (id: string, e: React.MouseEvent) => {
    e.stopPropagation();
    const updated = deleteHistoryEntry(id);
    setHistory(updated);
    showToast("Saved analysis removed.", "success");
  };

  const handleClearHistory = () => {
    const updated = clearHistory();
    setHistory(updated);
    showToast("Saved history cleared.", "success");
  };

  const toggleExpand = (cropName: string) => {
    setExpandedCrops((prev) => ({ ...prev, [cropName]: !prev[cropName] }));
  };

  return (
    <div className="min-h-screen bg-[#FAF6EE] text-[#13221B]">
      {/* Toast notification */}
      <AnimatePresence>
        {toast && (
          <motion.div
            initial={{ opacity: 0, y: -12 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -12 }}
            role="status"
            aria-live="polite"
            className={`fixed top-4 left-1/2 -translate-x-1/2 z-50 flex items-center gap-2.5 rounded-xl border px-4 py-3 shadow-lg backdrop-blur-md text-sm font-medium ${toast.type === "success"
              ? "border-[#1B523E]/25 bg-[#E4EFE9]/95 text-[#123C2D]"
              : "border-[#991B1B]/25 bg-[#FEE2E2]/95 text-[#991B1B]"
              }`}
          >
            {toast.type === "success" ? (
              <CheckCircleIcon className="w-5 h-5 shrink-0" />
            ) : (
              <AlertIcon className="w-5 h-5 shrink-0" />
            )}
            <span>{toast.message}</span>
          </motion.div>
        )}
      </AnimatePresence>

      <div className="mx-auto max-w-[1440px] px-4 py-6 sm:px-6 lg:px-10 lg:py-8">
        {/* ── Header ── */}
        <header className="mb-6 flex flex-col gap-4 lg:mb-8 lg:flex-row lg:items-end lg:justify-between">
          <div>
            <div className="mb-2 inline-flex items-center gap-2 rounded-full border border-[#D8CEB8] bg-[#FFFDF8] px-3 py-1 text-xs font-semibold uppercase tracking-wider text-[#1B523E]">
              <SproutIcon className="w-4 h-4 text-[#D97706]" />
              <span>Precision Land Suitability</span>
            </div>
            <h1 className="font-display text-3xl font-bold tracking-tight text-[#123C2D] sm:text-4xl">
              Crop &amp; Land Analyzer
            </h1>
            <p className="mt-1.5 max-w-2xl text-base text-[#43574D]">
              Evaluate land potential using soil conditions, seasonal climate averages, and live Open-Meteo weather.
            </p>
          </div>

          {/* Desktop Weather Strip */}
          <div
            className={`hidden lg:flex items-center gap-6 rounded-2xl border border-[#D8CEB8] bg-[#FFFDF8] px-5 py-3.5 shadow-sm transition-opacity ${results ? "opacity-100" : "opacity-70"
              }`}
          >
            <div className="flex items-center gap-3">
              <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#FEF3C7] text-[#B45309]">
                <SunIcon className="w-5 h-5" />
              </div>
              <div>
                <p className="text-base font-bold text-[#13221B] tabular-nums">
                  {results
                    ? `${Math.round((results.detectedConditions.temperature * 9) / 5 + 32)}°F (${results.detectedConditions.temperature}°C)`
                    : "--°F (--°C)"}
                </p>
                <p className="text-xs text-[#43574D]">
                  {results
                    ? results.detectedConditions.rainfall > 2
                      ? `Rainy (${results.detectedConditions.rainfall} mm)`
                      : `Clear (${results.detectedConditions.season})`
                    : "Waiting for analysis"}
                </p>
              </div>
            </div>

            <div className="h-9 w-px bg-[#D8CEB8]" />

            <div className="flex items-center gap-3">
              <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#E4EFE9] text-[#123C2D]">
                <DropletIcon className="w-5 h-5" />
              </div>
              <div>
                <p className="text-base font-bold text-[#13221B] tabular-nums">
                  {results ? `${results.detectedConditions.humidity}%` : "--%"}
                </p>
                <p className="text-xs text-[#43574D]">Humidity</p>
              </div>
            </div>
          </div>
        </header>

        {/* ── Two-column Layout ── */}
        <main className="grid grid-cols-1 gap-6 lg:grid-cols-12 lg:gap-8 items-start">
          {/* ══ LEFT: Step-by-Step Input Form ══ */}
          <section
            aria-label="Land input parameters"
            className="lg:col-span-7 rounded-2xl border border-[#D8CEB8] bg-[#FFFDF8] p-5 shadow-sm sm:p-7"
          >
            {/* Stepper Header */}
            <nav aria-label="Form steps" className="mb-6">
              <ol className="grid grid-cols-3 gap-2 sm:gap-3">
                {STEPS.map((step) => {
                  const isActive = currentStep === step.id;
                  const isCompleted = currentStep > step.id;
                  return (
                    <li key={step.id}>
                      <button
                        type="button"
                        onClick={() => setCurrentStep(step.id)}
                        className={`w-full rounded-xl border px-3 py-2.5 text-left transition-all ${isActive
                          ? "border-[#123C2D] bg-[#123C2D] text-[#FAF6EE] shadow-sm"
                          : isCompleted
                            ? "border-[#1B523E]/30 bg-[#E4EFE9] text-[#123C2D]"
                            : "border-[#D8CEB8] bg-[#FAF6EE] text-[#43574D] hover:bg-[#F2EAD9]"
                          }`}
                      >
                        <span className="block text-[11px] font-bold uppercase tracking-wider opacity-80">
                          Step {step.id}
                        </span>
                        <span className="block truncate text-sm font-semibold">
                          {step.title}
                        </span>
                      </button>
                    </li>
                  );
                })}
              </ol>
            </nav>

            <form onSubmit={handleAnalyze} className="space-y-6">
              <AnimatePresence mode="wait">
                {currentStep === 1 && (
                  <motion.div
                    key="step-1"
                    initial={{ opacity: 0, y: 8 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: -8 }}
                    transition={{ duration: 0.18 }}
                    className="space-y-6"
                  >
                    {/* Category Selector */}
                    <div>
                      <span className="mb-2.5 block text-sm font-semibold text-[#123C2D]">
                        Analysis Focus
                      </span>
                      <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                        {CATEGORY_OPTIONS.map((cat) => {
                          const checked = category === cat.value;
                          return (
                            <label
                              key={cat.value}
                              className={`cursor-pointer rounded-xl border p-3.5 transition-all ${checked
                                ? "border-[#123C2D] bg-[#E4EFE9] ring-1 ring-[#123C2D]"
                                : "border-[#D8CEB8] bg-[#FAF6EE] hover:bg-[#F2EAD9]"
                                }`}
                            >
                              <input
                                type="radio"
                                name="category"
                                value={cat.value}
                                checked={checked}
                                onChange={() => {
                                  setCategory(cat.value);
                                  if (cat.value === "FRUIT") {
                                    setPreviousCrop("");
                                  }
                                }}
                                className="sr-only"
                              />
                              <span className="block text-sm font-bold text-[#123C2D]">
                                {cat.label}
                              </span>
                              <span className="mt-0.5 block text-xs text-[#43574D]">
                                {cat.subtitle}
                              </span>
                            </label>
                          );
                        })}
                      </div>
                    </div>

                    {/* Location Search */}
                    <div className="space-y-2">
                      <label
                        htmlFor="city-search-input"
                        className="block text-sm font-semibold text-[#123C2D]"
                      >
                        Target Location
                      </label>

                      {selectedLocation ? (
                        <div className="flex min-h-[48px] items-center justify-between gap-3 rounded-xl border border-[#1B523E]/40 bg-[#E4EFE9] px-4 py-2.5">
                          <div className="flex items-center gap-2.5 min-w-0">
                            <PinIcon className="w-5 h-5 shrink-0 text-[#123C2D]" />
                            <span className="truncate text-base font-semibold text-[#123C2D]">
                              {selectedLocation.label}
                            </span>
                          </div>
                          <button
                            type="button"
                            onClick={clearLocation}
                            aria-label="Clear selected location"
                            className="shrink-0 rounded-lg p-1.5 text-[#123C2D] hover:bg-[#123C2D]/10 transition-colors"
                          >
                            <CloseIcon className="w-4 h-4" />
                          </button>
                        </div>
                      ) : (
                        <div className="relative" ref={dropdownRef}>
                          <div className="relative">
                            <span className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-[#43574D]">
                              <PinIcon className="w-5 h-5" />
                            </span>
                            <input
                              id="city-search-input"
                              ref={searchInputRef}
                              type="text"
                              value={searchQuery}
                              onChange={(e) => setSearchQuery(e.target.value)}
                              onKeyDown={handleLocationKeyDown}
                              onFocus={() => {
                                if (searchResults.length > 0) setDropdownOpen(true);
                              }}
                              role="combobox"
                              aria-expanded={dropdownOpen}
                              aria-controls="location-listbox"
                              aria-autocomplete="list"
                              placeholder="Search city (e.g. Lahore, Faisalabad, Multan)..."
                              className={`h-12 w-full rounded-xl border bg-[#FAF6EE] pl-11 pr-12 text-base text-[#13221B] placeholder:text-[#43574D]/70 ${locationValidationError
                                ? "border-[#991B1B]"
                                : "border-[#D8CEB8]"
                                }`}
                            />
                            <button
                              type="button"
                              disabled={geoLoading}
                              onClick={handleUseLocation}
                              aria-label="Use my current GPS location"
                              title="Use my current location"
                              className="absolute right-1.5 top-1/2 -translate-y-1/2 flex h-9 w-9 items-center justify-center rounded-lg text-[#123C2D] hover:bg-[#E4EFE9] disabled:opacity-50 transition-colors"
                            >
                              <GpsIcon
                                className={`w-5 h-5 ${geoLoading ? "animate-spin" : ""}`}
                              />
                            </button>
                          </div>

                          {searchLoading && (
                            <p className="mt-1.5 text-xs text-[#43574D]">
                              Searching cities...
                            </p>
                          )}

                          {dropdownOpen && (searchResults.length > 0 || noResults) && (
                            <ul
                              id="location-listbox"
                              role="listbox"
                              className="absolute left-0 right-0 top-full z-40 mt-2 max-h-64 overflow-y-auto rounded-xl border border-[#D8CEB8] bg-[#FFFDF8] p-1.5 shadow-xl"
                            >
                              {noResults ? (
                                <li className="px-3 py-2.5 text-sm text-[#43574D]">
                                  No matching locations found. Try another city name.
                                </li>
                              ) : (
                                searchResults.map((loc, idx) => {
                                  const isHighlighted = idx === activeOptionIndex;
                                  return (
                                    <li
                                      key={`${loc.name}-${loc.latitude}-${loc.longitude}-${idx}`}
                                      role="option"
                                      aria-selected={isHighlighted}
                                    >
                                      <button
                                        type="button"
                                        onClick={() => handleSelectLocation(loc)}
                                        className={`flex w-full items-center gap-2.5 rounded-lg px-3 py-2.5 text-left transition-colors ${isHighlighted
                                          ? "bg-[#E4EFE9] text-[#123C2D]"
                                          : "hover:bg-[#FAF6EE] text-[#13221B]"
                                          }`}
                                      >
                                        <PinIcon className="w-4 h-4 shrink-0 text-[#1B523E]" />
                                        <div className="min-w-0">
                                          <p className="truncate text-sm font-semibold">
                                            {loc.name}
                                          </p>
                                          <p className="truncate text-xs text-[#43574D]">
                                            {[loc.admin1, loc.country]
                                              .filter(Boolean)
                                              .join(", ")}
                                          </p>
                                        </div>
                                      </button>
                                    </li>
                                  );
                                })
                              )}
                            </ul>
                          )}
                        </div>
                      )}

                      {locationValidationError && (
                        <p className="flex items-center gap-1.5 text-sm text-[#991B1B]">
                          <AlertIcon className="w-4 h-4 shrink-0" />
                          <span>{locationValidationError}</span>
                        </p>
                      )}
                      {searchError && (
                        <p className="flex items-center gap-1.5 text-sm text-[#92400E]">
                          <AlertIcon className="w-4 h-4 shrink-0" />
                          <span>{searchError}</span>
                        </p>
                      )}
                      <p className="text-xs text-[#43574D]/85">
                        GPS place names powered by{" "}
                        <a
                          href="https://www.openstreetmap.org/copyright"
                          target="_blank"
                          rel="noreferrer"
                          className="underline hover:text-[#123C2D]"
                        >
                          © OpenStreetMap contributors
                        </a>
                        .
                      </p>
                    </div>

                    <div className="flex justify-end pt-2">
                      <button
                        type="button"
                        onClick={() => setCurrentStep(2)}
                        className="rounded-xl bg-[#123C2D] px-5 py-2.5 text-sm font-semibold text-[#FAF6EE] hover:bg-[#1B523E] transition-colors"
                      >
                        Next: Soil &amp; Water
                      </button>
                    </div>
                  </motion.div>
                )}

                {currentStep === 2 && (
                  <motion.div
                    key="step-2"
                    initial={{ opacity: 0, y: 8 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: -8 }}
                    transition={{ duration: 0.18 }}
                    className="space-y-6"
                  >
                    <div className="grid grid-cols-1 gap-5 sm:grid-cols-2">
                      {/* Soil Type */}
                      <div className="space-y-1.5">
                        <label
                          htmlFor="soil-type"
                          className="block text-sm font-semibold text-[#123C2D]"
                        >
                          Primary Soil Type
                        </label>
                        <select
                          id="soil-type"
                          value={soilType}
                          onChange={(e) =>
                            setSoilType(e.target.value as SoilTypeValue)
                          }
                          className="h-12 w-full rounded-xl border border-[#D8CEB8] bg-[#FAF6EE] px-3.5 text-base text-[#13221B]"
                        >
                          {SOIL_TYPE_OPTIONS.map((opt) => (
                            <option key={opt.value} value={opt.value}>
                              {opt.label}
                            </option>
                          ))}
                        </select>
                      </div>

                      {/* Water Availability */}
                      <div className="space-y-1.5">
                        <label
                          htmlFor="water-availability"
                          className="block text-sm font-semibold text-[#123C2D]"
                        >
                          Water Availability
                        </label>
                        <select
                          id="water-availability"
                          value={waterAvailability}
                          onChange={(e) =>
                            setWaterAvailability(e.target.value as WaterValue)
                          }
                          className="h-12 w-full rounded-xl border border-[#D8CEB8] bg-[#FAF6EE] px-3.5 text-base text-[#13221B]"
                        >
                          {WATER_AVAILABILITY_OPTIONS.map((opt) => (
                            <option key={opt.value} value={opt.value}>
                              {opt.label}
                            </option>
                          ))}
                        </select>
                      </div>
                    </div>

                    <div className="grid grid-cols-1 gap-5 sm:grid-cols-2">
                      {/* Soil pH */}
                      <div className="space-y-2">
                        <div className="flex items-center justify-between">
                          <label
                            htmlFor="soil-ph-number"
                            className="text-sm font-semibold text-[#123C2D]"
                          >
                            Soil pH (optional)
                          </label>
                          <span className="text-xs font-bold text-[#1B523E]">
                            {soilPh ? `${soilPh} pH` : "Default (6.5)"}
                          </span>
                        </div>
                        <div className="flex h-12 items-center gap-3">
                          <input
                            type="range"
                            min="0"
                            max="14"
                            step="0.1"
                            aria-label="Soil pH slider"
                            value={soilPh || "6.5"}
                            onChange={(e) => setSoilPh(e.target.value)}
                            className="h-2 w-full cursor-pointer accent-[#123C2D]"
                          />
                          <input
                            id="soil-ph-number"
                            type="number"
                            min="0"
                            max="14"
                            step="0.1"
                            value={soilPh}
                            onChange={(e) => setSoilPh(e.target.value)}
                            placeholder="6.5"
                            className="h-12 w-20 rounded-xl border border-[#D8CEB8] bg-[#FAF6EE] text-center text-base text-[#13221B]"
                          />
                        </div>
                      </div>

                      {/* Previous Crop */}
                      {category !== "FRUIT" ? (
                        <div className="space-y-1.5 relative" ref={prevCropRef}>
                          <label
                            htmlFor="previous-crop"
                            className="block text-sm font-semibold text-[#123C2D]"
                          >
                            Previous Crop Grown (optional)
                          </label>
                          <input
                            id="previous-crop"
                            type="text"
                            value={previousCrop}
                            onChange={(e) => {
                              setPreviousCrop(e.target.value);
                              setPrevCropOpen(true);
                              setPrevCropActiveIdx(-1);
                            }}
                            onFocus={() => setPrevCropOpen(true)}
                            onKeyDown={handlePrevCropKeyDown}
                            role="combobox"
                            aria-expanded={prevCropOpen && filteredPrevCrops.length > 0}
                            aria-controls="previous-crop-listbox"
                            aria-autocomplete="list"
                            placeholder="e.g. Wheat (Gandum)"
                            className="h-12 w-full rounded-xl border border-[#D8CEB8] bg-[#FAF6EE] px-3.5 text-base text-[#13221B]"
                          />
                          {prevCropOpen && filteredPrevCrops.length > 0 && (
                            <ul
                              id="previous-crop-listbox"
                              role="listbox"
                              className="absolute left-0 right-0 top-full z-30 mt-1.5 max-h-56 overflow-y-auto rounded-xl border border-[#D8CEB8] bg-[#FFFDF8] p-1.5 shadow-lg"
                            >
                              {filteredPrevCrops.map((name, idx) => {
                                const isHighlighted = idx === prevCropActiveIdx;
                                return (
                                  <li
                                    key={name}
                                    role="option"
                                    aria-selected={isHighlighted}
                                  >
                                    <button
                                      type="button"
                                      onClick={() => {
                                        setPreviousCrop(name);
                                        setPrevCropOpen(false);
                                        setPrevCropActiveIdx(-1);
                                      }}
                                      className={`w-full rounded-lg px-3 py-2 text-left text-sm transition-colors ${isHighlighted
                                        ? "bg-[#E4EFE9] font-semibold text-[#123C2D]"
                                        : "text-[#13221B] hover:bg-[#FAF6EE]"
                                        }`}
                                    >
                                      {name}
                                    </button>
                                  </li>
                                );
                              })}
                            </ul>
                          )}
                        </div>
                      ) : (
                        <div className="flex items-center rounded-xl border border-[#D8CEB8] bg-[#FAF6EE] px-4 py-3 text-sm text-[#43574D]">
                          Previous crop rotation is skipped for perennial fruit orchards.
                        </div>
                      )}
                    </div>

                    <div className="flex items-center justify-between pt-2">
                      <button
                        type="button"
                        onClick={() => setCurrentStep(1)}
                        className="rounded-xl border border-[#D8CEB8] bg-[#FAF6EE] px-4 py-2.5 text-sm font-semibold text-[#13221B] hover:bg-[#F2EAD9] transition-colors"
                      >
                        Back
                      </button>
                      <button
                        type="button"
                        onClick={() => setCurrentStep(3)}
                        className="rounded-xl bg-[#123C2D] px-5 py-2.5 text-sm font-semibold text-[#FAF6EE] hover:bg-[#1B523E] transition-colors"
                      >
                        Next: Lab &amp; Climate (ML)
                      </button>
                    </div>
                  </motion.div>
                )}

                {currentStep === 3 && (
                  <motion.div
                    key="step-3"
                    initial={{ opacity: 0, y: 8 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: -8 }}
                    transition={{ duration: 0.18 }}
                    className="space-y-6"
                  >
                    {/* ML Numeric Inputs (Dataset Units) */}
                    <div className="space-y-4 rounded-xl border border-[#1B523E]/25 bg-[#E4EFE9]/40 p-4">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div>
                          <h3 className="text-sm font-bold text-[#123C2D]">
                            ML Model Inputs (Numeric Dataset Units)
                          </h3>
                          <p className="text-xs text-[#43574D]">
                            Used directly by the ML recommender. Temperature and humidity prefill from live weather when a location is selected.
                          </p>
                        </div>
                        {weatherPrefillLoading && (
                          <span className="text-xs font-medium text-[#1B523E]">
                            Prefilling weather...
                          </span>
                        )}
                      </div>

                      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
                        <div className="space-y-1">
                          <label
                            htmlFor="ml-nitrogen"
                            className="block text-xs font-semibold text-[#123C2D]"
                          >
                            Nitrogen N (dataset value)
                          </label>
                          <input
                            id="ml-nitrogen"
                            type="number"
                            min="0"
                            max="200"
                            step="1"
                            value={mlNitrogen}
                            onChange={(e) => setMlNitrogen(e.target.value)}
                            placeholder="e.g. 90"
                            className="h-11 w-full rounded-xl border border-[#D8CEB8] bg-[#FFFDF8] px-3 text-base text-[#13221B]"
                          />
                        </div>

                        <div className="space-y-1">
                          <label
                            htmlFor="ml-phosphorus"
                            className="block text-xs font-semibold text-[#123C2D]"
                          >
                            Phosphorus P (dataset value)
                          </label>
                          <input
                            id="ml-phosphorus"
                            type="number"
                            min="0"
                            max="200"
                            step="1"
                            value={mlPhosphorus}
                            onChange={(e) => setMlPhosphorus(e.target.value)}
                            placeholder="e.g. 42"
                            className="h-11 w-full rounded-xl border border-[#D8CEB8] bg-[#FFFDF8] px-3 text-base text-[#13221B]"
                          />
                        </div>

                        <div className="space-y-1">
                          <label
                            htmlFor="ml-potassium"
                            className="block text-xs font-semibold text-[#123C2D]"
                          >
                            Potassium K (dataset value)
                          </label>
                          <input
                            id="ml-potassium"
                            type="number"
                            min="0"
                            max="250"
                            step="1"
                            value={mlPotassium}
                            onChange={(e) => setMlPotassium(e.target.value)}
                            placeholder="e.g. 43"
                            className="h-11 w-full rounded-xl border border-[#D8CEB8] bg-[#FFFDF8] px-3 text-base text-[#13221B]"
                          />
                        </div>
                      </div>

                      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
                        <div className="space-y-1">
                          <label
                            htmlFor="ml-temperature"
                            className="block text-xs font-semibold text-[#123C2D]"
                          >
                            Temperature (°C)
                          </label>
                          <input
                            id="ml-temperature"
                            type="number"
                            min="-10"
                            max="60"
                            step="0.1"
                            value={mlTemperature}
                            onChange={(e) => setMlTemperature(e.target.value)}
                            placeholder="e.g. 24.5"
                            className="h-11 w-full rounded-xl border border-[#D8CEB8] bg-[#FFFDF8] px-3 text-base text-[#13221B]"
                          />
                        </div>

                        <div className="space-y-1">
                          <label
                            htmlFor="ml-humidity"
                            className="block text-xs font-semibold text-[#123C2D]"
                          >
                            Humidity (%)
                          </label>
                          <input
                            id="ml-humidity"
                            type="number"
                            min="0"
                            max="100"
                            step="1"
                            value={mlHumidity}
                            onChange={(e) => setMlHumidity(e.target.value)}
                            placeholder="e.g. 70"
                            className="h-11 w-full rounded-xl border border-[#D8CEB8] bg-[#FFFDF8] px-3 text-base text-[#13221B]"
                          />
                        </div>

                        <div className="space-y-1">
                          <label
                            htmlFor="ml-rainfall"
                            className="block text-xs font-semibold text-[#123C2D]"
                          >
                            Rainfall (mm)
                          </label>
                          <input
                            id="ml-rainfall"
                            type="number"
                            min="0"
                            max="1000"
                            step="0.1"
                            value={mlRainfall}
                            onChange={(e) => setMlRainfall(e.target.value)}
                            placeholder="e.g. 200"
                            className="h-11 w-full rounded-xl border border-[#D8CEB8] bg-[#FFFDF8] px-3 text-base text-[#13221B]"
                          />
                        </div>
                      </div>
                    </div>

                    {/* Rule-Based Optional Baseline */}
                    <div className="space-y-4 rounded-xl border border-[#D8CEB8] bg-[#FAF6EE] p-4">
                      <div className="flex items-center gap-2 text-sm font-semibold text-[#123C2D]">
                        <TuneIcon className="w-4 h-4 shrink-0 text-[#1B523E]" />
                        <span>Rule-Based Comparison Baseline (Optional)</span>
                      </div>

                      <div className="space-y-1.5">
                        <label
                          htmlFor="soil-salinity"
                          className="block text-xs font-semibold text-[#123C2D]"
                        >
                          Soil Salinity
                        </label>
                        <select
                          id="soil-salinity"
                          value={soilSalinity}
                          onChange={(e) =>
                            setSoilSalinity(e.target.value as "" | SalinityValue)
                          }
                          className="h-11 w-full rounded-xl border border-[#D8CEB8] bg-[#FFFDF8] px-3.5 text-base text-[#13221B]"
                        >
                          {SOIL_SALINITY_OPTIONS.map((opt) => (
                            <option key={opt.value || "none"} value={opt.value}>
                              {opt.label}
                            </option>
                          ))}
                        </select>
                      </div>

                      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
                        <div className="space-y-1">
                          <label
                            htmlFor="nitrogen-level"
                            className="block text-xs font-medium text-[#123C2D]"
                          >
                            Nitrogen (N) Level
                          </label>
                          <select
                            id="nitrogen-level"
                            value={nitrogenLevel}
                            onChange={(e) =>
                              setNitrogenLevel(e.target.value as "" | NutrientValue)
                            }
                            className="h-11 w-full rounded-xl border border-[#D8CEB8] bg-[#FFFDF8] px-3 text-base text-[#13221B]"
                          >
                            {NUTRIENT_OPTIONS.map((opt) => (
                              <option key={opt.value || "none"} value={opt.value}>
                                {opt.label}
                              </option>
                            ))}
                          </select>
                        </div>

                        <div className="space-y-1">
                          <label
                            htmlFor="phosphorus-level"
                            className="block text-xs font-medium text-[#123C2D]"
                          >
                            Phosphorus (P) Level
                          </label>
                          <select
                            id="phosphorus-level"
                            value={phosphorusLevel}
                            onChange={(e) =>
                              setPhosphorusLevel(e.target.value as "" | NutrientValue)
                            }
                            className="h-11 w-full rounded-xl border border-[#D8CEB8] bg-[#FFFDF8] px-3 text-base text-[#13221B]"
                          >
                            {NUTRIENT_OPTIONS.map((opt) => (
                              <option key={opt.value || "none"} value={opt.value}>
                                {opt.label}
                              </option>
                            ))}
                          </select>
                        </div>

                        <div className="space-y-1">
                          <label
                            htmlFor="potassium-level"
                            className="block text-xs font-medium text-[#123C2D]"
                          >
                            Potassium (K) Level
                          </label>
                          <select
                            id="potassium-level"
                            value={potassiumLevel}
                            onChange={(e) =>
                              setPotassiumLevel(e.target.value as "" | NutrientValue)
                            }
                            className="h-11 w-full rounded-xl border border-[#D8CEB8] bg-[#FFFDF8] px-3 text-base text-[#13221B]"
                          >
                            {NUTRIENT_OPTIONS.map((opt) => (
                              <option key={opt.value || "none"} value={opt.value}>
                                {opt.label}
                              </option>
                            ))}
                          </select>
                        </div>
                      </div>
                    </div>

                    <div className="flex justify-start pt-1">
                      <button
                        type="button"
                        onClick={() => setCurrentStep(2)}
                        className="rounded-xl border border-[#D8CEB8] bg-[#FAF6EE] px-4 py-2.5 text-sm font-semibold text-[#13221B] hover:bg-[#F2EAD9] transition-colors"
                      >
                        Back
                      </button>
                    </div>
                  </motion.div>
                )}
              </AnimatePresence>

              {/* Persistent Submit CTA */}
              <div className="border-t border-[#D8CEB8] pt-5">
                <button
                  type="submit"
                  disabled={loading || geoLoading}
                  className="flex h-14 w-full items-center justify-center gap-2.5 rounded-xl bg-[#D97706] px-6 text-base font-bold text-white shadow-sm hover:bg-[#B45309] disabled:cursor-not-allowed disabled:opacity-60 transition-colors"
                >
                  <SproutIcon className={`w-5 h-5 ${loading ? "animate-pulse" : ""}`} />
                  <span>
                    {loading ? "Analyzing Land..." : "Analyze Land Potential"}
                  </span>
                </button>
              </div>
            </form>
          </section>

          {/* ══ RIGHT: Recommendations & Browser History ══ */}
          <section
            aria-label="Recommendations and history"
            className="lg:col-span-5 rounded-2xl border border-[#D8CEB8] bg-[#FFFDF8] p-5 shadow-sm sm:p-6 flex flex-col"
          >
            {/* Tabs */}
            <div
              role="tablist"
              aria-label="Results view"
              className="mb-5 flex gap-6 border-b border-[#D8CEB8]"
            >
              <button
                type="button"
                role="tab"
                aria-selected={activeTab === "results"}
                onClick={() => setActiveTab("results")}
                className={`border-b-2 pb-3 text-sm font-bold transition-colors ${activeTab === "results"
                  ? "border-[#123C2D] text-[#123C2D]"
                  : "border-transparent text-[#43574D] hover:text-[#13221B]"
                  }`}
              >
                Recommendations
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={activeTab === "history"}
                onClick={() => setActiveTab("history")}
                className={`flex items-center gap-2 border-b-2 pb-3 text-sm font-bold transition-colors ${activeTab === "history"
                  ? "border-[#123C2D] text-[#123C2D]"
                  : "border-transparent text-[#43574D] hover:text-[#13221B]"
                  }`}
              >
                <span>Saved History</span>
                {history.length > 0 && (
                  <span className="rounded-full bg-[#E4EFE9] px-2 py-0.5 text-xs font-bold text-[#123C2D]">
                    {history.length}
                  </span>
                )}
              </button>
            </div>

            {/* Recommendations Panel */}
            {activeTab === "results" && (
              <div className="flex flex-col space-y-4">
                {submitError && (
                  <div
                    role="alert"
                    className="rounded-xl border border-[#991B1B]/25 bg-[#FEE2E2] p-4 text-sm text-[#991B1B] space-y-2.5"
                  >
                    <div className="flex items-center gap-2 font-bold">
                      <AlertIcon className="w-5 h-5 shrink-0" />
                      <span>
                        {submitError.isWeather
                          ? "Weather Data Unavailable"
                          : "Request Failed"}
                      </span>
                    </div>
                    <p>{submitError.message}</p>
                    <button
                      type="button"
                      onClick={handleRetry}
                      disabled={loading}
                      className="inline-flex items-center gap-1.5 rounded-lg bg-[#991B1B] px-3.5 py-1.5 text-xs font-bold text-white hover:opacity-90 disabled:opacity-50"
                    >
                      <RefreshIcon className="w-3.5 h-3.5" />
                      <span>Retry</span>
                    </button>
                  </div>
                )}

                {loading ? (
                  <div className="flex flex-col items-center justify-center py-14 text-center space-y-4">
                    <div className="h-12 w-12 animate-spin rounded-full border-4 border-[#E8DEC8] border-t-[#123C2D]" />
                    <div className="space-y-1">
                      <p className="font-display text-lg font-bold text-[#123C2D]">
                        Scoring Crop Database
                      </p>
                      <p className="max-w-xs text-sm text-[#43574D]">
                        {loadingMessage}
                      </p>
                    </div>
                  </div>
                ) : results || mlResults || mlError ? (
                  <div className="space-y-5">
                    {/* 1. ML Prediction (Main Result) */}
                    <div className="rounded-2xl border-2 border-[#123C2D] bg-[#FAF6EE] p-4 space-y-3.5">
                      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#D8CEB8] pb-2.5">
                        <div>
                          <span className="inline-block rounded-md bg-[#123C2D] px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider text-[#FAF6EE]">
                            Main Result
                          </span>
                          <h2 className="mt-1 font-display text-lg font-bold text-[#123C2D]">
                            ML Prediction (Top 5)
                          </h2>
                        </div>
                        {mlResults && (
                          <div className="text-right">
                            <span className="block text-xs font-bold text-[#123C2D]">
                              {mlResults.model_name}
                            </span>
                            {typeof mlResults.test_accuracy === "number" && (
                              <span className="text-[11px] text-[#43574D]">
                                Test acc: {(mlResults.test_accuracy * 100).toFixed(1)}%
                              </span>
                            )}
                          </div>
                        )}
                      </div>

                      {mlError ? (
                        <div
                          role="alert"
                          className="rounded-xl border border-[#D97706]/40 bg-[#FEF3C7] p-3.5 text-sm text-[#92400E] space-y-1.5"
                        >
                          <p className="font-bold flex items-center gap-1.5">
                            <AlertIcon className="w-4 h-4 shrink-0" />
                            <span>
                              {mlError.mlUnavailable
                                ? "ML API Is Not Running"
                                : "ML Prediction Unavailable"}
                            </span>
                          </p>
                          <p className="text-xs leading-relaxed break-words">
                            {mlError.message}
                          </p>
                        </div>
                      ) : mlResults ? (
                        <div className="space-y-2.5">
                          {mlResults.predictions.map((pred, idx) => {
                            const pct = Math.min(100, Math.max(0, pred.probability * 100));
                            return (
                              <div
                                key={pred.crop}
                                className={`rounded-xl border p-3 ${
                                  idx === 0
                                    ? "border-[#123C2D] bg-[#FFFDF8] shadow-sm"
                                    : "border-[#D8CEB8] bg-[#FFFDF8]/80"
                                }`}
                              >
                                <div className="flex items-center justify-between gap-2">
                                  <div className="flex items-center gap-2 min-w-0">
                                    <span
                                      className={`inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-xs font-bold ${
                                        idx === 0
                                          ? "bg-[#123C2D] text-[#FAF6EE]"
                                          : "bg-[#E4EFE9] text-[#123C2D]"
                                      }`}
                                    >
                                      {idx + 1}
                                    </span>
                                    <span className="font-display truncate text-base font-bold capitalize text-[#123C2D]">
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
                              </div>
                            );
                          })}
                        </div>
                      ) : null}
                    </div>

                    {/* 2. Rule-Based Comparison */}
                    {results && (
                      <>
                        <div className="border-t border-[#D8CEB8] pt-3">
                          <h2 className="font-display text-base font-bold text-[#123C2D]">
                            Rule-Based Comparison ({results.category})
                          </h2>
                          <p className="text-xs text-[#43574D]">
                            Deterministic 95-crop suitability engine using live seasonal climate and soil rules.
                          </p>
                        </div>

                        {/* Compact Weather & Season Strip */}
                        <div className="grid grid-cols-2 gap-3 rounded-xl border border-[#D8CEB8] bg-[#FAF6EE] p-4 text-sm">
                      <div className="space-y-1 border-r border-[#D8CEB8] pr-3">
                        <span className="block text-[11px] font-bold uppercase tracking-wider text-[#43574D]">
                          Live Weather
                        </span>
                        <p className="flex items-center gap-1.5 text-base font-bold text-[#123C2D]">
                          <SunIcon className="w-4 h-4 text-[#D97706]" />
                          <span>{results.detectedConditions.temperature}°C</span>
                        </p>
                        <p className="flex items-center gap-1.5 text-xs text-[#43574D]">
                          <DropletIcon className="w-3.5 h-3.5 text-[#1B523E]" />
                          <span>{results.detectedConditions.humidity}% RH</span>
                        </p>
                        <p className="flex items-center gap-1.5 text-xs text-[#43574D]">
                          <RainIcon className="w-3.5 h-3.5 text-[#1B523E]" />
                          <span>{results.detectedConditions.rainfall} mm rain</span>
                        </p>
                      </div>
                      <div className="space-y-1 pl-2">
                        <span className="block text-[11px] font-bold uppercase tracking-wider text-[#43574D]">
                          Active Season
                        </span>
                        <p className="flex items-center gap-1.5 text-base font-bold text-[#B45309]">
                          <CalendarIcon className="w-4 h-4" />
                          <span>{results.detectedConditions.season}</span>
                        </p>
                        <p className="text-xs text-[#43574D]">
                          5-yr seasonal avg:{" "}
                          <strong className="text-[#13221B]">
                            {results.detectedConditions.seasonalAvgTemperature}°C
                          </strong>
                        </p>
                      </div>
                    </div>

                    {/* Ranked Crop Cards */}
                    <div className="space-y-3.5">
                      {results.recommendations.map((rec, index) => {
                        const isExpanded = !!expandedCrops[rec.cropName];
                        const isTop3 = index < 3;
                        const scorePercent =
                          parseFloat(rec.matchLabel.replace("%", "")) || 0;
                        const clampedBar = Math.min(100, Math.max(0, scorePercent));

                        let badgeStyle =
                          "bg-[#E4EFE9] text-[#123C2D] border-[#1B523E]/25";
                        let badgeLabel = `Excellent (${rec.matchLabel})`;
                        if (scorePercent >= 90) {
                          badgeStyle =
                            "bg-[#E4EFE9] text-[#123C2D] border-[#1B523E]/25";
                          badgeLabel = `Excellent (${rec.matchLabel})`;
                        } else if (scorePercent >= 75) {
                          badgeStyle =
                            "bg-[#FEF3C7] text-[#92400E] border-[#D97706]/30";
                          badgeLabel = `Good (${rec.matchLabel})`;
                        } else if (scorePercent >= 50) {
                          badgeStyle =
                            "bg-[#F2EAD9] text-[#43574D] border-[#D8CEB8]";
                          badgeLabel = `Fair (${rec.matchLabel})`;
                        } else {
                          badgeStyle =
                            "bg-[#FEE2E2] text-[#991B1B] border-[#991B1B]/25";
                          badgeLabel = `Poor (${rec.matchLabel})`;
                        }

                        const rankBadge =
                          index === 0
                            ? "TOP MATCH (#1)"
                            : index === 1
                              ? "RANK #2"
                              : index === 2
                                ? "RANK #3"
                                : null;

                        return (
                          <motion.article
                            key={rec.cropName}
                            initial={{ opacity: 0, y: 10 }}
                            animate={{ opacity: 1, y: 0 }}
                            transition={{ duration: 0.2, delay: index * 0.04 }}
                            className={`relative overflow-hidden rounded-xl border bg-[#FFFDF8] p-4 transition-shadow hover:shadow-md ${index === 0
                              ? "border-[#123C2D] pt-8 shadow-sm ring-1 ring-[#123C2D]/15"
                              : isTop3
                                ? "border-[#D97706]/60 pt-8"
                                : "border-[#D8CEB8]"
                              }`}
                          >
                            {rankBadge && (
                              <span
                                className={`absolute right-0 top-0 rounded-bl-lg px-3 py-1 text-[10px] font-bold tracking-wider ${index === 0
                                  ? "bg-[#123C2D] text-[#FAF6EE]"
                                  : "bg-[#FEF3C7] text-[#92400E]"
                                  }`}
                              >
                                {rankBadge}
                              </span>
                            )}

                            <div className="flex flex-wrap items-center justify-between gap-2">
                              <div className="flex items-center gap-3 min-w-0">
                                <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-lg border border-[#D8CEB8] bg-[#FAF6EE] text-[#123C2D]">
                                  {rec.category === "FRUIT" ? (
                                    <TreeIcon className="w-6 h-6" />
                                  ) : rec.category === "FODDER" ? (
                                    <LeafIcon className="w-6 h-6" />
                                  ) : (
                                    <SproutIcon className="w-6 h-6" />
                                  )}
                                </div>
                                <div className="min-w-0">
                                  <h3 className="font-display truncate text-lg font-bold text-[#123C2D]">
                                    {rec.cropName}
                                  </h3>
                                  <p className="text-xs font-semibold uppercase tracking-wider text-[#43574D]">
                                    {rec.category}
                                  </p>
                                </div>
                              </div>

                              <span
                                className={`rounded-lg border px-2.5 py-1 text-xs font-bold whitespace-nowrap ${badgeStyle}`}
                              >
                                {badgeLabel}
                              </span>
                            </div>

                            {/* Score Bar */}
                            <div className="mt-3 h-2 w-full overflow-hidden rounded-full bg-[#E8DEC8]">
                              <div
                                className={`h-full rounded-full transition-all duration-500 ${index === 0
                                  ? "bg-[#123C2D]"
                                  : isTop3
                                    ? "bg-[#D97706]"
                                    : "bg-[#1B523E]"
                                  }`}
                                style={{ width: `${clampedBar}%` }}
                              />
                            </div>

                            <p className="mt-2.5 text-sm leading-relaxed text-[#43574D]">
                              {rec.reason}
                            </p>

                            {rec.category === "FRUIT" && rec.growthForm && (
                              <div className="mt-2.5 rounded-lg border border-[#D97706]/25 bg-[#FEF3C7]/60 px-3 py-2 text-xs font-semibold text-[#92400E]">
                                {rec.growthForm.charAt(0) +
                                  rec.growthForm.slice(1).toLowerCase()}
                                {rec.spacingMeters
                                  ? ` — space ${rec.spacingMeters}m apart`
                                  : ""}
                              </div>
                            )}

                            <button
                              type="button"
                              aria-expanded={isExpanded}
                              onClick={() => toggleExpand(rec.cropName)}
                              className="mt-3 flex w-full items-center justify-between border-t border-[#E8DEC8] pt-2.5 text-xs font-bold uppercase tracking-wider text-[#123C2D] hover:text-[#B45309] transition-colors"
                            >
                              <span>Scoring Breakdown</span>
                              <ChevronDownIcon
                                className={`w-4 h-4 transition-transform duration-200 ${isExpanded ? "rotate-180" : ""
                                  }`}
                              />
                            </button>

                            {isExpanded && (
                              <ScoreBreakdownChart
                                breakdown={rec.breakdown}
                                totalScore={rec.totalScore}
                              />
                            )}
                          </motion.article>
                        );
                      })}
                    </div>

                    {/* Save Estimate */}
                    {results && (
                      <div className="border-t border-[#D8CEB8] pt-4">
                        <button
                          type="button"
                          onClick={handleSave}
                          disabled={saved}
                          className="flex w-full items-center justify-center gap-2 rounded-xl border border-[#123C2D] px-4 py-3 text-sm font-bold text-[#123C2D] hover:bg-[#E4EFE9] disabled:opacity-60 transition-colors"
                        >
                          <BookmarkIcon className="w-5 h-5" filled={saved} />
                          <span>
                            {saved ? "Saved to Browser History" : "Save Estimate to History"}
                          </span>
                        </button>
                      </div>
                    )}
                      </>
                    )}
                  </div>
                ) : (
                  <div className="flex flex-col items-center justify-center py-12 text-center">
                    <LandscapeIllustration className="mb-3 w-32 h-28" />
                    <h2 className="font-display text-xl font-bold text-[#123C2D]">
                      Ready for Analysis
                    </h2>
                    <p className="mt-1 max-w-xs text-sm text-[#43574D]">
                      Search for your city, configure your soil parameters, and click Analyze Land Potential.
                    </p>
                  </div>
                )}
              </div>
            )}

            {/* Saved History Panel */}
            {activeTab === "history" && (
              <div className="space-y-3">
                {history.length === 0 ? (
                  <div className="flex flex-col items-center justify-center py-12 text-center">
                    <BookmarkIcon className="mb-3 w-10 h-10 text-[#D8CEB8]" />
                    <h2 className="font-display text-xl font-bold text-[#123C2D]">
                      No Saved History
                    </h2>
                    <p className="mt-1 max-w-xs text-sm text-[#43574D]">
                      Run an analysis and click &ldquo;Save Estimate to History&rdquo; to store it locally in your browser.
                    </p>
                  </div>
                ) : (
                  <>
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-semibold text-[#43574D]">
                        Stored locally in this browser
                      </span>
                      <button
                        type="button"
                        onClick={handleClearHistory}
                        className="text-xs font-semibold text-[#991B1B] hover:underline"
                      >
                        Clear All
                      </button>
                    </div>

                    <div className="space-y-2.5">
                      {history.map((item) => {
                        const formattedDate = new Date(item.createdAt).toLocaleDateString(
                          undefined,
                          {
                            month: "short",
                            day: "numeric",
                            year: "numeric",
                            hour: "2-digit",
                            minute: "2-digit",
                          }
                        );
                        const topCrop = item.results.recommendations[0];

                        return (
                          <div
                            key={item.id}
                            className="group relative flex items-center justify-between gap-3 rounded-xl border border-[#D8CEB8] bg-[#FAF6EE] p-3.5 hover:border-[#123C2D] transition-colors"
                          >
                            <button
                              type="button"
                              onClick={() => loadHistoryItem(item)}
                              className="min-w-0 flex-1 text-left"
                            >
                              <div className="flex flex-wrap items-center gap-2">
                                <span className="text-sm font-bold text-[#123C2D]">
                                  {item.inputData.category} Analysis
                                </span>
                                <span className="text-xs text-[#43574D]">
                                  • {formattedDate}
                                </span>
                              </div>
                              <p className="mt-0.5 truncate text-xs text-[#43574D]">
                                {item.locationLabel} • {item.inputData.soilType}
                                {item.inputData.soilPh
                                  ? ` • ${item.inputData.soilPh} pH`
                                  : ""}
                              </p>
                              {topCrop && (
                                <p className="mt-1 text-xs font-semibold text-[#1B523E]">
                                  Top: {topCrop.cropName} ({topCrop.matchLabel})
                                </p>
                              )}
                            </button>

                            <button
                              type="button"
                              onClick={(e) => handleDeleteHistory(item.id, e)}
                              aria-label={`Delete saved analysis from ${formattedDate}`}
                              className="shrink-0 rounded-lg p-2 text-[#43574D] hover:bg-[#FEE2E2] hover:text-[#991B1B] transition-colors"
                            >
                              <TrashIcon className="w-4 h-4" />
                            </button>
                          </div>
                        );
                      })}
                    </div>
                  </>
                )}
              </div>
            )}
          </section>
        </main>
      </div>
    </div>
  );
}
