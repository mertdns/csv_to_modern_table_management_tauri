import { useCallback, useEffect, useRef, useState } from "react";
import type { AutoSaveStatus, Dataset } from "@/types/dataset";
import { saveDraftAtomic, writeCsvToPath } from "@/lib/storage";
import { serializeDatasetToCsv } from "@/lib/csv";
import { getErrorMessage, isTauriEnvironment } from "@/lib/utils";

interface UseAutoSaveOptions {
  dataset: Dataset | null;
  isDirty: boolean;
  enabled: boolean;
  debounceMs?: number;
}

export function useAutoSave({
  dataset,
  isDirty,
  enabled,
  debounceMs = 300,
}: UseAutoSaveOptions) {
  const [status, setStatus] = useState<AutoSaveStatus>("idle");
  const [lastSavedAt, setLastSavedAt] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const timerRef = useRef<number | null>(null);
  const datasetRef = useRef<Dataset | null>(dataset);
  const isDirtyRef = useRef(isDirty);

  datasetRef.current = dataset;
  isDirtyRef.current = isDirty;

  // Shared persistence routine used by any change and the manual save button
  const persist = useCallback(async (): Promise<boolean> => {
    const current = datasetRef.current;
    if (!current) return false;

    setStatus("saving");
    try {
      const now = new Date().toISOString();

      // Disk-backed files are written straight back to their original path on every
      // change; browser/unsaved datasets fall back to the local draft store
      if (isTauriEnvironment() && current.sourceFilePath) {
        const csvText = serializeDatasetToCsv(current, {
          delimiter: current.delimiter,
          includeBom: true,
          useRawHeaders: true,
        });
        await writeCsvToPath(current.sourceFilePath, csvText);
      } else {
        await saveDraftAtomic({
          version: 1,
          savedAt: now,
          isDirty: isDirtyRef.current,
          dataset: current,
        });
      }

      setLastSavedAt(now);
      setStatus("saved");
      setErrorMessage(null);
      return true;
    } catch (err) {
      console.error("Otomatik kayıt hatası:", err);
      setStatus("error");
      setErrorMessage(getErrorMessage(err, "Kaydedilemedi"));
      return false;
    }
  }, []);

  useEffect(() => {
    if (!enabled || !dataset) {
      return;
    }

    if (timerRef.current !== null) {
      window.clearTimeout(timerRef.current);
    }

    setStatus("saving");
    timerRef.current = window.setTimeout(() => {
      void persist();
    }, debounceMs);

    return () => {
      if (timerRef.current !== null) {
        window.clearTimeout(timerRef.current);
      }
    };
  }, [dataset, isDirty, enabled, debounceMs, persist]);

  // Immediately persists the current draft, cancelling any pending debounced save
  const saveNow = useCallback(async (): Promise<boolean> => {
    if (timerRef.current !== null) {
      window.clearTimeout(timerRef.current);
      timerRef.current = null;
    }
    return persist();
  }, [persist]);

  return { status, lastSavedAt, errorMessage, setLastSavedAt, saveNow };
}
