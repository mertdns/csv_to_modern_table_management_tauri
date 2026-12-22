import { clsx, type ClassValue } from "clsx";
import { twMerge } from "tailwind-merge";
import type { RowRecord } from "@/types/dataset";

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

export function generateId(): string {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return crypto.randomUUID();
  }
  return `id_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 10)}`;
}

export function formatTimeTR(iso: string | null): string {
  if (!iso) return "";
  try {
    return new Intl.DateTimeFormat("tr-TR", {
      hour: "2-digit",
      minute: "2-digit",
      second: "2-digit",
    }).format(new Date(iso));
  } catch {
    return "";
  }
}

export function formatDateTimeTR(iso: string | null): string {
  if (!iso) return "";
  try {
    return new Intl.DateTimeFormat("tr-TR", {
      day: "2-digit",
      month: "2-digit",
      year: "numeric",
      hour: "2-digit",
      minute: "2-digit",
    }).format(new Date(iso));
  } catch {
    return "";
  }
}

export function extractFileName(filePath: string): string {
  const parts = filePath.split(/[\\/]/);
  return parts[parts.length - 1] || filePath;
}

/** Builds the side-car backup file name for deleted columns, e.g. "veriler_yedek.json" */
export function buildColumnBackupFileName(sourceFileName: string): string {
  const stem = (sourceFileName.trim() || "veriler.csv")
    .replace(/\.csv$/i, "")
    .replace(/[\\/:*?"<>|]+/g, "_")
    .trim();

  return `${stem || "veriler"}_yedek.json`;
}

/**
 * Computes a stable fingerprint for a row using only the given column ids.
 * Used to relocate a deleted column's values on the correct row after edits/reordering.
 */
export function computeRowFingerprint(row: RowRecord, basisColumnIds: string[]): string {
  let h1 = 5381;
  let h2 = 0;
  for (const id of basisColumnIds) {
    const value = row[id] ?? "";
    for (let i = 0; i < value.length; i++) {
      const code = value.charCodeAt(i);
      h1 = ((h1 * 33) ^ code) | 0;
      h2 = (code + (h2 << 6) + (h2 << 16) - h2) | 0;
    }
    h1 = (h1 * 33) ^ 0x1f;
    h2 = (0x1f + (h2 << 6) + (h2 << 16) - h2) | 0;
  }
  return `${(h1 >>> 0).toString(36)}-${(h2 >>> 0).toString(36)}`;
}

/**
 * Reads a human-readable message out of any thrown value.
 * Tauri's invoke rejects with plain strings/objects (not Error instances), so
 * `err instanceof Error` alone leaves the UI with a useless fallback text.
 */
export function getErrorMessage(err: unknown, fallback = "Bilinmeyen hata"): string {
  if (err instanceof Error && err.message) return err.message;
  if (typeof err === "string" && err.trim()) return err;
  if (err && typeof err === "object") {
    const record = err as Record<string, unknown>;
    const message = record.message ?? record.error ?? record.details;
    if (typeof message === "string" && message.trim()) return message;
    try {
      const json = JSON.stringify(err);
      if (json && json !== "{}") return json;
    } catch {
      // stringify edilemedi, aşağıdaki son çareye düş
    }
  }
  const text = String(err ?? "");
  return text && text !== "[object Object]" ? text : fallback;
}

/** True when a message looks like a Tauri fs scope/permission rejection rather than a plain IO error. */
export function isPermissionError(message: string): boolean {
  return /forbidden path|not allowed|scope|permission denied|access is denied|os error 5\b/i.test(
    message
  );
}

export function isTauriEnvironment(): boolean {
  return (
    typeof window !== "undefined" &&
    ("__TAURI_INTERNALS__" in window || "__TAURI__" in window)
  );
}
