import type { SavedHistoryEntry } from "./types";

const STORAGE_KEY = "crop-model-history-v1";
const MAX_HISTORY_ITEMS = 25;

function isValidHistoryEntry(item: unknown): item is SavedHistoryEntry {
  if (!item || typeof item !== "object") return false;
  const candidate = item as Record<string, unknown>;
  if (typeof candidate.id !== "string" || typeof candidate.createdAt !== "string") {
    return false;
  }
  const inputData = candidate.inputData as Record<string, unknown> | undefined;
  const results = candidate.results as Record<string, unknown> | undefined;
  if (!inputData || typeof inputData !== "object") return false;
  if (typeof inputData.latitude !== "number" || typeof inputData.longitude !== "number") {
    return false;
  }
  if (!results || typeof results !== "object" || !Array.isArray(results.recommendations)) {
    return false;
  }
  return true;
}

export function loadHistory(): SavedHistoryEntry[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return [];
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(isValidHistoryEntry);
  } catch {
    return [];
  }
}

function writeHistory(entries: SavedHistoryEntry[]): boolean {
  if (typeof window === "undefined") return false;
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(entries));
    return true;
  } catch {
    return false;
  }
}

export function saveHistoryEntry(entry: SavedHistoryEntry): {
  ok: boolean;
  error?: string;
  history: SavedHistoryEntry[];
} {
  const current = loadHistory();
  const next = [entry, ...current].slice(0, MAX_HISTORY_ITEMS);

  if (writeHistory(next)) {
    return { ok: true, history: next };
  }

  // Handle full localStorage by progressively trimming older items
  let trimmed = next.slice(0, Math.max(1, Math.floor(next.length / 2)));
  while (trimmed.length >= 1) {
    if (writeHistory(trimmed)) {
      return {
        ok: true,
        history: trimmed,
      };
    }
    if (trimmed.length === 1) break;
    trimmed = trimmed.slice(0, Math.max(1, Math.floor(trimmed.length / 2)));
  }

  return {
    ok: false,
    error: "Browser storage is full. Please delete older saved analyses to make room.",
    history: current,
  };
}

export function deleteHistoryEntry(id: string): SavedHistoryEntry[] {
  const current = loadHistory();
  const next = current.filter((item) => item.id !== id);
  writeHistory(next);
  return next;
}

export function clearHistory(): SavedHistoryEntry[] {
  if (typeof window !== "undefined") {
    try {
      window.localStorage.removeItem(STORAGE_KEY);
    } catch {
      // Ignore storage errors on clear
    }
  }
  return [];
}
