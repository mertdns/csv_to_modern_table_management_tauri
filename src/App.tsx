import { useCallback, useEffect, useRef, useState } from "react";
import { open, save } from "@tauri-apps/plugin-dialog";
import { getCurrentWebview } from "@tauri-apps/api/webview";
import { CheckCircle2, Info, RotateCcw, UploadCloud, X } from "lucide-react";
import type {
  ColumnBackupFile,
  ColumnBackupIndexRecord,
  ColumnMeta,
  Dataset,
  DeletedColumnBackup,
  DraftEnvelope,
  ExportOptions,
  RowRecord,
} from "@/types/dataset";
import {
  reconcileWarnings,
  serializeDatasetToCsv,
  suggestExportFileName,
} from "@/lib/csv";
import {
  backupAndClearDraft,
  clearLastOpenedFilePath,
  csvPathExists,
  deleteColumnBackup,
  downloadCsvInBrowser,
  findMatchingBackup,
  importCsvFromFileObject,
  importCsvFromPath,
  loadDraft,
  loadLastOpenedFilePath,
  overwriteColumnBackup,
  readColumnBackup,
  removeBackupRecord,
  saveLastOpenedFilePath,
  upsertBackupRecord,
  writeCsvToPath,
  writeNewColumnBackup,
} from "@/lib/storage";
import {
  buildColumnBackupFileName,
  computeRowFingerprint,
  generateId,
  getErrorMessage,
  isPermissionError,
  isTauriEnvironment,
} from "@/lib/utils";
import { useAutoSave } from "@/hooks/useAutoSave";
import { useTheme } from "@/hooks/useTheme";
import { TopBar } from "@/components/layout/TopBar";
import { DropZone } from "@/components/import/DropZone";
import { RecoveryDialog } from "@/components/import/RecoveryDialog";
import { DataTable } from "@/components/table/DataTable";
import { RowEditorSheet } from "@/components/table/RowEditorSheet";
import { ExportDialog } from "@/components/modals/ExportDialog";
import { WarningsDialog } from "@/components/modals/WarningsDialog";
import { ColumnManagerDialog } from "@/components/modals/ColumnManagerDialog";
import { ConfirmDialog } from "@/components/ui/ConfirmDialog";
import { LoadingBar } from "@/components/ui/LoadingBar";

interface ToastState {
  id: string;
  message: string;
  tone: "success" | "info" | "error";
  undoAction?: () => void;
}

export function App() {
  const [dataset, setDataset] = useState<Dataset | null>(null);
  const [isDirty, setIsDirty] = useState(false);
  const [autoSaveEnabled, setAutoSaveEnabled] = useState(false);
  const [pendingDraft, setPendingDraft] = useState<DraftEnvelope | null>(null);
  const [isCheckingDraft, setIsCheckingDraft] = useState(true);

  const [isImporting, setIsImporting] = useState(false);
  const [isExporting, setIsExporting] = useState(false);
  const [isDragging, setIsDragging] = useState(false);

  const [editorState, setEditorState] = useState<{
    mode: "create" | "edit";
    row: RowRecord | null;
    displayIndex?: number;
  } | null>(null);
  const [showExportDialog, setShowExportDialog] = useState(false);
  const [showWarningsDialog, setShowWarningsDialog] = useState(false);
  const [showColumnManager, setShowColumnManager] = useState(false);
  const [pendingBackup, setPendingBackup] = useState<ColumnBackupIndexRecord | null>(null);
  const [backupColumns, setBackupColumns] = useState<DeletedColumnBackup[]>([]);
  const [pendingDeleteRow, setPendingDeleteRow] = useState<RowRecord | null>(null);
  const [toast, setToast] = useState<ToastState | null>(null);

  const { theme, toggleTheme } = useTheme();

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const toastTimerRef = useRef<number | null>(null);

  const showToast = useCallback(
    (
      message: string,
      tone: ToastState["tone"] = "success",
      undoAction?: () => void
    ) => {
      if (toastTimerRef.current !== null) {
        window.clearTimeout(toastTimerRef.current);
      }
      setToast({ id: generateId(), message, tone, undoAction });
      toastTimerRef.current = window.setTimeout(
        () => setToast(null),
        undoAction ? 6000 : tone === "error" ? 9000 : 3800
      );
    },
    []
  );

  const {
    status: autoSaveStatus,
    lastSavedAt,
    errorMessage: autoSaveError,
    setLastSavedAt,
    saveNow,
  } = useAutoSave({
    dataset,
    isDirty,
    enabled: autoSaveEnabled,
    debounceMs: 300,
  });

  // "Kaydet" button: writes immediately without waiting for the debounced auto-save
  const handleManualSave = useCallback(async () => {
    if (!dataset) return;
    const ok = await saveNow();
    if (ok) {
      showToast("Değişiklikler kaydedildi.", "success");
    }
    // Hata durumunda tam mesaj aşağıdaki autoSaveError effect'i ile gösterilir
  }, [dataset, saveNow, showToast]);

  // Kayıt hatası oluştuğunda tam hata metnini kullanıcıya göster (badge tooltip'inde kalmasın)
  const lastSaveErrorRef = useRef<string | null>(null);
  useEffect(() => {
    if (!autoSaveError) {
      lastSaveErrorRef.current = null;
      return;
    }
    if (autoSaveError === lastSaveErrorRef.current) return;
    lastSaveErrorRef.current = autoSaveError;

    // Dosya izni bayatladıysa hata göstermek yerine ana (dosya seçme) ekranına dön
    if (isPermissionError(autoSaveError)) {
      clearLastOpenedFilePath();
      setDataset(null);
      setIsDirty(false);
      setAutoSaveEnabled(false);
      showToast(
        "Dosya izni süresi doldu. Devam etmek için lütfen dosyayı yeniden seçin.",
        "info"
      );
      return;
    }

    showToast(`Kayıt hatası: ${autoSaveError}`, "error");
  }, [autoSaveError, showToast]);

  // Load the deleted-column entries from the matched backup file so the user can pick which to restore
  useEffect(() => {
    let active = true;
    (async () => {
      if (!pendingBackup) {
        if (active) setBackupColumns([]);
        return;
      }
      const raw = await readColumnBackup(pendingBackup.backupFileName);
      if (!active) return;
      if (!raw) {
        setBackupColumns([]);
        return;
      }
      try {
        const parsed = JSON.parse(raw) as ColumnBackupFile;
        setBackupColumns(Array.isArray(parsed.columns) ? parsed.columns : []);
      } catch {
        setBackupColumns([]);
      }
    })();
    return () => {
      active = false;
    };
  }, [pendingBackup]);

  const loadImportedDataset = useCallback(
    async (newDataset: Dataset, encoding: string) => {
      if (newDataset.columns.length === 0) {
        showToast("Seçilen CSV dosyası boş görünüyor.", "error");
        return;
      }

      if (pendingDraft) {
        await backupAndClearDraft();
        setPendingDraft(null);
      }

      // Remember the path so the file can be reopened automatically on the next launch
      if (newDataset.sourceFilePath) {
        saveLastOpenedFilePath(newDataset.sourceFilePath);
      }

      setDataset(newDataset);
      setIsDirty(false);
      setAutoSaveEnabled(true);
      setEditorState(null);

      // Look up whether a deleted-column backup exists for this file (shown as a manual restore option)
      setPendingBackup(await findMatchingBackup(newDataset));

      const warnSuffix =
        newDataset.warnings.length > 0
          ? ` (${newDataset.warnings.length} uyarı var)`
          : "";
      showToast(
        `${newDataset.rows.length} satır, ${newDataset.columns.length} sütun yüklendi • ${encoding}${warnSuffix}`,
        newDataset.warnings.length > 0 ? "info" : "success"
      );
    },
    [pendingDraft, showToast]
  );

  // Reopens the most recently opened file from disk. Returns true when a file was loaded.
  const openLastOpenedFile = useCallback(async (): Promise<boolean> => {
    const lastPath = loadLastOpenedFilePath();
    if (!lastPath) return false;

    const stillThere = await csvPathExists(lastPath);
    if (!stillThere) {
      clearLastOpenedFilePath();
      showToast("Son açılan dosya bulunamadı, lütfen dosyayı tekrar seçin.", "error");
      return false;
    }

    try {
      const { dataset: parsed, encoding } = await importCsvFromPath(lastPath);
      await loadImportedDataset(parsed, encoding);
      return true;
    } catch (err) {
      console.warn("Son dosya otomatik açılamadı:", err);
      clearLastOpenedFilePath();
      showToast(
        `Son dosya açılamadı: ${getErrorMessage(err)}`,
        "error"
      );
      return false;
    }
  }, [loadImportedDataset, showToast]);

  // On startup: restore an unsaved draft if present, otherwise reopen the last opened file
  useEffect(() => {
    let active = true;
    (async () => {
      const existing = await loadDraft();
      if (!active) return;
      if (existing && existing.dataset.columns.length > 0) {
        setPendingDraft(existing);
        setIsCheckingDraft(false);
        return;
      }
      await openLastOpenedFile();
      if (active) setIsCheckingDraft(false);
    })();
    return () => {
      active = false;
    };
    // Runs only on mount; openLastOpenedFile always reads the latest stored path
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handleImportPath = useCallback(
    async (filePath: string) => {
      if (!filePath.toLowerCase().endsWith(".csv")) {
        showToast("Lütfen yalnızca .csv uzantılı dosya seçin.", "error");
        return;
      }
      setIsImporting(true);
      try {
        const { dataset: parsed, encoding } = await importCsvFromPath(filePath);
        await loadImportedDataset(parsed, encoding);
      } catch (err) {
        console.error("CSV okuma hatası:", err);
        showToast(
          `CSV okunamadı: ${getErrorMessage(err)}`,
          "error"
        );
      } finally {
        setIsImporting(false);
      }
    },
    [loadImportedDataset, showToast]
  );

  const handleImportFileObject = useCallback(
    async (file: File) => {
      if (!file.name.toLowerCase().endsWith(".csv")) {
        showToast("Lütfen yalnızca .csv uzantılı dosya seçin.", "error");
        return;
      }
      setIsImporting(true);
      try {
        const { dataset: parsed, encoding } = await importCsvFromFileObject(file);
        await loadImportedDataset(parsed, encoding);
      } catch (err) {
        console.error("CSV okuma hatası:", err);
        showToast(
          `CSV okunamadı: ${getErrorMessage(err)}`,
          "error"
        );
      } finally {
        setIsImporting(false);
      }
    },
    [loadImportedDataset, showToast]
  );

  const handleSelectFile = useCallback(async () => {
    if (!isTauriEnvironment()) {
      fileInputRef.current?.click();
      return;
    }

    try {
      const selected = await open({
        multiple: false,
        directory: false,
        title: "CSV Dosyası Seç",
        filters: [{ name: "CSV Dosyaları", extensions: ["csv"] }],
      });

      if (typeof selected === "string" && selected.length > 0) {
        await handleImportPath(selected);
      }
    } catch (err) {
      console.error("Dosya seçici hatası:", err);
      showToast("Dosya seçici açılamadı.", "error");
    }
  }, [handleImportPath, showToast]);

  // Native Tauri v2 drag & drop listener
  useEffect(() => {
    if (!isTauriEnvironment()) return;

    let unlisten: (() => void) | undefined;
    let disposed = false;

    getCurrentWebview()
      .onDragDropEvent((event) => {
        if (disposed) return;
        const payload = event.payload;
        if (payload.type === "enter" || payload.type === "over") {
          setIsDragging(true);
        } else if (payload.type === "leave") {
          setIsDragging(false);
        } else if (payload.type === "drop") {
          setIsDragging(false);
          const firstPath = payload.paths[0];
          if (firstPath) {
            void handleImportPath(firstPath);
          }
        }
      })
      .then((fn) => {
        if (disposed) {
          fn();
        } else {
          unlisten = fn;
        }
      })
      .catch((err) => {
        console.warn("Drag-drop dinleyicisi kurulamadı:", err);
      });

    return () => {
      disposed = true;
      unlisten?.();
    };
  }, [handleImportPath]);

  // HTML5 drag & drop fallback (used during browser preview)
  const handleHtmlDragOver = (e: React.DragEvent) => {
    if (isTauriEnvironment()) return;
    e.preventDefault();
    setIsDragging(true);
  };

  const handleHtmlDragLeave = (e: React.DragEvent) => {
    if (isTauriEnvironment()) return;
    if (e.currentTarget === e.target) setIsDragging(false);
  };

  const handleHtmlDrop = (e: React.DragEvent) => {
    if (isTauriEnvironment()) return;
    e.preventDefault();
    setIsDragging(false);
    const file = e.dataTransfer.files?.[0];
    if (file) {
      void handleImportFileObject(file);
    }
  };

  // Recovery handlers
  const handleRestoreDraft = () => {
    if (!pendingDraft) return;
    setDataset(pendingDraft.dataset);
    setIsDirty(pendingDraft.isDirty);
    setLastSavedAt(pendingDraft.savedAt);
    setAutoSaveEnabled(true);
    setPendingDraft(null);
    showToast("Önceki çalışma taslağı geri yüklendi.", "success");
  };

  const handleDiscardDraft = async () => {
    try {
      await backupAndClearDraft();
    } catch (err) {
      console.warn("Taslak temizleme hatası:", err);
    }
    setPendingDraft(null);
    showToast("Taslak temizlendi (yedek alındı).", "info");
    // After discarding the draft, fall back to the file on disk
    await openLastOpenedFile();
  };

  // CRUD handlers
  const handleSaveRow = (values: Record<string, string>) => {
    if (!dataset || !editorState) return;

    if (editorState.mode === "create") {
      const newRow: RowRecord = { __id: generateId(), ...values };
      setDataset((prev) =>
        prev ? { ...prev, rows: [newRow, ...prev.rows] } : prev
      );
      setIsDirty(true);
      setEditorState(null);
      showToast("Yeni satır eklendi.", "success");
      return;
    }

    if (editorState.mode === "edit" && editorState.row) {
      const targetId = editorState.row.__id;
      setDataset((prev) => {
        if (!prev) return prev;
        return {
          ...prev,
          rows: prev.rows.map((r) =>
            r.__id === targetId ? { ...r, ...values } : r
          ),
        };
      });
      setIsDirty(true);
      setEditorState(null);
      showToast("Satır güncellendi.", "success");
    }
  };

  // Actually removes the row (runs only after the user confirms)
  const performDeleteRow = (rowToDelete: RowRecord) => {
    if (!dataset) return;
    const index = dataset.rows.findIndex((r) => r.__id === rowToDelete.__id);
    if (index === -1) return;

    setDataset((prev) =>
      prev
        ? { ...prev, rows: prev.rows.filter((r) => r.__id !== rowToDelete.__id) }
        : prev
    );
    setIsDirty(true);
    setEditorState(null);

    showToast("Satır silindi.", "info", () => {
      setDataset((prev) => {
        if (!prev) return prev;
        const copy = [...prev.rows];
        copy.splice(Math.min(index, copy.length), 0, rowToDelete);
        return { ...prev, rows: copy };
      });
      setIsDirty(true);
    });
  };

  // Opens the confirmation dialog before deleting a row
  const requestDeleteRow = (row: RowRecord) => {
    setEditorState(null);
    setPendingDeleteRow(row);
  };

  // Warning fix: give a generated "Ek Sütun" column a real header
  const handleRenameColumn = (columnId: string, newLabel: string) => {
    setDataset((prev) => {
      if (!prev || !prev.columns.some((c) => c.id === columnId)) return prev;
      const columns = prev.columns.map((c) =>
        c.id === columnId
          ? { ...c, label: newLabel, rawHeader: newLabel, isGenerated: false }
          : c
      );
      return {
        ...prev,
        columns,
        warnings: reconcileWarnings(prev.warnings, columns, prev.rows),
      };
    });
    setIsDirty(true);
    showToast(`Sütun "${newLabel}" olarak adlandırıldı.`, "success");
  };

  // Warning fix: clear surplus cells that fall outside the header definition
  const handleTrimExtraColumns = () => {
    if (!dataset) return;
    const affectedRowIds = new Set<string>();
    for (const w of dataset.warnings) {
      if (w.kind === "extra-columns" && w.fix?.kind === "trim-extra" && w.fix.rowId) {
        affectedRowIds.add(w.fix.rowId);
      }
    }
    if (affectedRowIds.size === 0) return;

    setDataset((prev) => {
      if (!prev) return prev;
      const trimByRow = new Map<string, Set<string>>();
      for (const w of prev.warnings) {
        if (w.kind === "extra-columns" && w.fix?.kind === "trim-extra" && w.fix.rowId) {
          const set = trimByRow.get(w.fix.rowId) ?? new Set<string>();
          for (const colId of w.fix.columnIds ?? []) set.add(colId);
          trimByRow.set(w.fix.rowId, set);
        }
      }
      const rows: RowRecord[] = prev.rows.map((r) => {
        const cols = trimByRow.get(r.__id);
        if (!cols) return r;
        const copy: RowRecord = { __id: r.__id };
        for (const col of prev.columns) {
          if (cols.has(col.id)) continue;
          copy[col.id] = r[col.id] ?? "";
        }
        return copy;
      });
      return {
        ...prev,
        rows,
        warnings: reconcileWarnings(prev.warnings, prev.columns, rows),
      };
    });
    setIsDirty(true);
    showToast(`${affectedRowIds.size} satırdaki fazla hücreler temizlendi.`, "success");
  };

  // Add a brand-new column to the schema and blank-fill it for every row
  const handleAddColumn = (name: string) => {
    const label = name.trim();
    if (!label) return;

    setDataset((prev) => {
      if (!prev) return prev;
      const nextIndex = prev.columns.reduce((max, c) => Math.max(max, c.index), -1) + 1;
      const existing = new Set(prev.columns.map((c) => c.id));
      let id = `col_${nextIndex}`;
      while (existing.has(id)) {
        id = `col_${nextIndex}_${generateId().slice(0, 6)}`;
      }
      const newColumn: ColumnMeta = {
        id,
        label,
        rawHeader: label,
        index: nextIndex,
        isGenerated: false,
      };
      return {
        ...prev,
        columns: [...prev.columns, newColumn],
        rows: prev.rows.map((r) => ({ ...r, [id]: "" })),
      };
    });
    setIsDirty(true);
    showToast(`"${label}" sütunu eklendi.`, "success");
  };

  // Delete a column. When requested, its definition AND row values are written to a side-car JSON backup first
  const handleDeleteColumn = async (
    column: ColumnMeta,
    withBackup: boolean
  ): Promise<void> => {
    if (!dataset) return;

    let backupFileName = "";

    if (withBackup) {
      const remainingColumns = dataset.columns.filter((c) => c.id !== column.id);
      const basis = remainingColumns.map((c) => c.id);
      const deleted: DeletedColumnBackup = {
        column,
        fingerprintBasis: basis,
        deletedAt: new Date().toISOString(),
        values: dataset.rows.map((r, i) => ({
          fingerprint: computeRowFingerprint(r, basis),
          rowIndex: i,
          value: r[column.id] ?? "",
        })),
      };

      const now = new Date().toISOString();
      const signature = remainingColumns.map((c) => c.label);
      const original = {
        fileName: dataset.sourceFileName,
        filePath: dataset.sourceFilePath,
        columnSignature: signature,
        rowCount: dataset.rows.length,
      };

      const existingRecord = pendingBackup ?? (await findMatchingBackup(dataset));
      let backupPath: string | null;
      let backupFile: ColumnBackupFile;

      if (existingRecord) {
        // Accumulate into the existing backup so one file holds every deleted column
        backupFileName = existingRecord.backupFileName;
        let parsed: ColumnBackupFile | null = null;
        const raw = await readColumnBackup(backupFileName);
        if (raw) {
          try {
            parsed = JSON.parse(raw) as ColumnBackupFile;
          } catch {
            parsed = null;
          }
        }
        backupFile =
          parsed && parsed.version === 1 && Array.isArray(parsed.columns)
            ? parsed
            : { version: 1, original, createdAt: now, updatedAt: now, columns: [] };
        backupFile.columns.push(deleted);
        backupFile.original = original;
        backupFile.updatedAt = now;
        await overwriteColumnBackup(backupFileName, JSON.stringify(backupFile));
        backupPath = existingRecord.backupPath;
      } else {
        backupFileName = buildColumnBackupFileName(dataset.sourceFileName);
        backupFile = {
          version: 1,
          original,
          createdAt: now,
          updatedAt: now,
          columns: [deleted],
        };
        // Throws on failure so the caller aborts the destructive deletion
        backupPath = await writeNewColumnBackup(backupFileName, JSON.stringify(backupFile));
      }

      const record: ColumnBackupIndexRecord = {
        backupFileName,
        backupPath,
        originalFileName: dataset.sourceFileName,
        originalFilePath: dataset.sourceFilePath,
        columnSignature: signature,
        rowCount: dataset.rows.length,
        deletedColumnLabels: backupFile.columns.map((c) => c.column.label),
        createdAt: existingRecord?.createdAt ?? now,
        updatedAt: now,
      };
      upsertBackupRecord(record);
      setPendingBackup(record);
    }

    setDataset((prev) => {
      if (!prev) return prev;
      const columns = prev.columns.filter((c) => c.id !== column.id);
      const rows: RowRecord[] = prev.rows.map((r) => {
        const copy: RowRecord = { __id: r.__id };
        for (const col of columns) copy[col.id] = r[col.id] ?? "";
        return copy;
      });
      const warnings = reconcileWarnings(prev.warnings, columns, rows);
      return { ...prev, columns, rows, warnings };
    });
    setIsDirty(true);
    showToast(
      withBackup
        ? `"${column.label}" sütunu silindi ve yedeğe yazıldı (${backupFileName}).`
        : `"${column.label}" sütunu silindi (yedek alınmadı).`,
      "info"
    );
  };

  // Restore the selected deleted columns from the backup; only the restored entries are removed from it
  const handleRestoreColumns = async (selectedColumnIds: string[]): Promise<void> => {
    if (!dataset || !pendingBackup) return;
    if (selectedColumnIds.length === 0) {
      showToast("Geri getirilecek sütun seçilmedi.", "info");
      return;
    }

    const raw = await readColumnBackup(pendingBackup.backupFileName);
    if (!raw) {
      showToast("Yedek dosyası bulunamadı.", "error");
      return;
    }

    let backupFile: ColumnBackupFile;
    try {
      backupFile = JSON.parse(raw) as ColumnBackupFile;
    } catch {
      showToast("Yedek dosyası okunamadı (bozuk olabilir).", "error");
      return;
    }
    if (!backupFile || !Array.isArray(backupFile.columns) || backupFile.columns.length === 0) {
      showToast("Yedekte geri getirilecek sütun yok.", "info");
      return;
    }

    const selectedSet = new Set(selectedColumnIds);
    const columns = [...dataset.columns];
    let rows = dataset.rows.map((r) => ({ ...r }));
    const usedIds = new Set(columns.map((c) => c.id));
    const restoredKeys: string[] = [];

    for (const dc of backupFile.columns) {
      if (!selectedSet.has(dc.column.id)) continue;
      // Skip columns that are already present again (matched by label)
      if (columns.some((c) => c.label === dc.column.label)) continue;

      let id = dc.column.id;
      while (usedIds.has(id)) id = `${id}_r`;
      usedIds.add(id);

      const basis = dc.fingerprintBasis.filter((b) => columns.some((c) => c.id === b));
      const byFingerprint = new Map<string, number[]>();
      rows.forEach((r, i) => {
        const fp = computeRowFingerprint(r, basis);
        const list = byFingerprint.get(fp);
        if (list) list.push(i);
        else byFingerprint.set(fp, [i]);
      });

      const values = new Array<string>(rows.length).fill("");
      const assigned = new Array<boolean>(rows.length).fill(false);
      const placed = new Array<boolean>(dc.values.length).fill(false);

      // Pass 1: relocate values by row fingerprint
      for (let ci = 0; ci < dc.values.length; ci++) {
        const candidates = byFingerprint.get(dc.values[ci].fingerprint);
        if (!candidates) continue;
        const target = candidates.find((i) => !assigned[i]);
        if (target !== undefined) {
          values[target] = dc.values[ci].value;
          assigned[target] = true;
          placed[ci] = true;
        }
      }
      // Pass 2: fall back to the original row order
      for (let ci = 0; ci < dc.values.length; ci++) {
        if (placed[ci]) continue;
        const rowIndex = dc.values[ci].rowIndex;
        if (rowIndex >= 0 && rowIndex < rows.length && !assigned[rowIndex]) {
          values[rowIndex] = dc.values[ci].value;
          assigned[rowIndex] = true;
          placed[ci] = true;
        }
      }
      // Pass 3: place any remaining values into the first free rows
      let cursor = 0;
      for (let ci = 0; ci < dc.values.length; ci++) {
        if (placed[ci]) continue;
        while (cursor < rows.length && assigned[cursor]) cursor++;
        if (cursor >= rows.length) break;
        values[cursor] = dc.values[ci].value;
        assigned[cursor] = true;
        placed[ci] = true;
      }

      columns.push({ ...dc.column, id });
      rows = rows.map((r, i) => ({ ...r, [id]: values[i] ?? "" }));
      restoredKeys.push(dc.column.id);
    }

    if (restoredKeys.length === 0) {
      showToast("Seçilen sütunlar geri getirilemedi (zaten mevcut olabilir).", "info");
      return;
    }

    // Restore original column positions by their original index
    columns.sort((a, b) => a.index - b.index);
    setDataset({ ...dataset, columns, rows });
    setIsDirty(true);

    // Only remove the restored columns from the backup; keep the ones that were not restored
    const restoredSet = new Set(restoredKeys);
    const remaining = backupFile.columns.filter((dc) => !restoredSet.has(dc.column.id));
    const now = new Date().toISOString();

    if (remaining.length === 0) {
      await deleteColumnBackup(pendingBackup.backupFileName);
      removeBackupRecord(pendingBackup.backupFileName);
      setPendingBackup(null);
      showToast(
        `${restoredKeys.length} sütun geri getirildi. Yedekte başka sütun kalmadığı için dosya silindi.`,
        "success"
      );
    } else {
      backupFile.columns = remaining;
      backupFile.updatedAt = now;
      await overwriteColumnBackup(pendingBackup.backupFileName, JSON.stringify(backupFile));
      const updatedRecord: ColumnBackupIndexRecord = {
        ...pendingBackup,
        deletedColumnLabels: remaining.map((c) => c.column.label),
        updatedAt: now,
      };
      upsertBackupRecord(updatedRecord);
      setPendingBackup(updatedRecord);
      showToast(
        `${restoredKeys.length} sütun geri getirildi. Yedekte ${remaining.length} sütun kaldı.`,
        "success"
      );
    }
  };

  // Discard the backup of a single deleted column (without restoring it)
  const handleDeleteBackupColumn = async (columnId: string): Promise<void> => {
    if (!pendingBackup) return;

    const raw = await readColumnBackup(pendingBackup.backupFileName);
    if (!raw) {
      showToast("Yedek dosyası bulunamadı.", "error");
      return;
    }

    let backupFile: ColumnBackupFile;
    try {
      backupFile = JSON.parse(raw) as ColumnBackupFile;
    } catch {
      showToast("Yedek dosyası okunamadı (bozuk olabilir).", "error");
      return;
    }
    if (!backupFile || !Array.isArray(backupFile.columns)) {
      showToast("Yedek dosyası okunamadı (bozuk olabilir).", "error");
      return;
    }

    const target = backupFile.columns.find((dc) => dc.column.id === columnId);
    const remaining = backupFile.columns.filter((dc) => dc.column.id !== columnId);
    const now = new Date().toISOString();
    const label = target?.column.label ?? "Sütun";

    if (remaining.length === 0) {
      await deleteColumnBackup(pendingBackup.backupFileName);
      removeBackupRecord(pendingBackup.backupFileName);
      setPendingBackup(null);
      showToast(
        `"${label}" yedeği silindi. Yedekte başka sütun kalmadığı için dosya kaldırıldı.`,
        "success"
      );
    } else {
      backupFile.columns = remaining;
      backupFile.updatedAt = now;
      await overwriteColumnBackup(pendingBackup.backupFileName, JSON.stringify(backupFile));
      const updatedRecord: ColumnBackupIndexRecord = {
        ...pendingBackup,
        deletedColumnLabels: remaining.map((c) => c.column.label),
        updatedAt: now,
      };
      upsertBackupRecord(updatedRecord);
      setPendingBackup(updatedRecord);
      showToast(`"${label}" yedeği silindi.`, "success");
    }
  };

  // Export handler
  const handleExportConfirm = async (options: ExportOptions) => {
    if (!dataset) return;
    setIsExporting(true);

    try {
      const csvText = serializeDatasetToCsv(dataset, options);
      const suggestedName = suggestExportFileName(dataset.sourceFileName);

      if (!isTauriEnvironment()) {
        downloadCsvInBrowser(suggestedName, csvText);
        setIsDirty(false);
        setShowExportDialog(false);
        showToast("CSV indirildi.", "success");
        return;
      }

      const targetPath = await save({
        title: "CSV Olarak Dışa Aktar",
        defaultPath: suggestedName,
        filters: [{ name: "CSV Dosyaları", extensions: ["csv"] }],
      });

      if (!targetPath) {
        return;
      }

      await writeCsvToPath(targetPath, csvText);
      setIsDirty(false);
      setShowExportDialog(false);
      showToast("CSV başarıyla kaydedildi.", "success");
    } catch (err) {
      console.error("CSV export hatası:", err);
      showToast(
        `Dışa aktarma başarısız: ${getErrorMessage(err)}`,
        "error"
      );
    } finally {
      setIsExporting(false);
    }
  };

  return (
    <div
      className="relative flex h-screen w-screen flex-col overflow-hidden bg-slate-50 dark:bg-slate-950"
      onDragOver={handleHtmlDragOver}
      onDragLeave={handleHtmlDragLeave}
      onDrop={handleHtmlDrop}
    >
      {/* Global loading bar shown during long-running operations */}
      <LoadingBar
        active={isImporting || isExporting || isCheckingDraft}
        fixed
        label="İşleniyor"
      />

      {/* Hidden browser fallback file input */}
      <input
        ref={fileInputRef}
        type="file"
        accept=".csv,text/csv"
        className="hidden"
        onChange={(e) => {
          const file = e.target.files?.[0];
          if (file) void handleImportFileObject(file);
          e.target.value = "";
        }}
      />

      <TopBar
        dataset={dataset}
        autoSaveStatus={autoSaveStatus}
        lastSavedAt={lastSavedAt}
        autoSaveError={autoSaveError}
        isDirty={isDirty}
        isImporting={isImporting}
        theme={theme}
        onToggleTheme={toggleTheme}
        onImportClick={() => void handleSelectFile()}
        onAddRowClick={() => setEditorState({ mode: "create", row: null })}
        onExportClick={() => setShowExportDialog(true)}
        onOpenWarnings={() => setShowWarningsDialog(true)}
        restorableColumnCount={pendingBackup?.deletedColumnLabels.length ?? 0}
        onRestoreBackupClick={() => setShowColumnManager(true)}
        onManualSave={() => void handleManualSave()}
      />

      <main className="flex min-h-0 flex-1 flex-col">
        {isCheckingDraft ? (
          <div className="flex flex-1 items-center justify-center text-sm text-slate-500">
            Çalışma alanı hazırlanıyor...
          </div>
        ) : !dataset ? (
          <DropZone
            isDragging={isDragging}
            onSelectFile={() => void handleSelectFile()}
            isLoading={isImporting}
          />
        ) : (
          <DataTable
            key={dataset.importedAt}
            columns={dataset.columns}
            rows={dataset.rows}
            onEditRow={(row, displayIndex) =>
              setEditorState({ mode: "edit", row, displayIndex })
            }
            onDeleteRow={requestDeleteRow}
            onManageColumns={() => setShowColumnManager(true)}
          />
        )}
      </main>

      {/* Drag overlay when a table is already loaded */}
      {isDragging && dataset && (
        <div className="pointer-events-none fixed inset-0 z-40 flex items-center justify-center bg-blue-600/15 backdrop-blur-[2px]">
          <div className="flex flex-col items-center rounded-2xl border-2 border-dashed border-blue-500 bg-white/95 px-10 py-8 shadow-2xl">
            <UploadCloud className="mb-3 h-10 w-10 text-blue-600" />
            <p className="text-base font-semibold text-slate-900">
              Yeni CSV dosyasını yüklemek için bırakın
            </p>
            <p className="mt-1 text-xs text-slate-500">
              Mevcut tablo yeni dosyayla değiştirilecektir.
            </p>
          </div>
        </div>
      )}

      {/* Startup Draft Recovery Modal */}
      {pendingDraft && (
        <RecoveryDialog
          draft={pendingDraft}
          onRestore={handleRestoreDraft}
          onDiscard={() => void handleDiscardDraft()}
        />
      )}

      {/* Dynamic Row Editor Side Sheet */}
      {dataset && editorState && (
        <RowEditorSheet
          mode={editorState.mode}
          columns={dataset.columns}
          initialRow={editorState.row}
          rowIndexLabel={editorState.displayIndex}
          onSave={handleSaveRow}
          onDelete={
            editorState.mode === "edit" && editorState.row
              ? () => requestDeleteRow(editorState.row!)
              : undefined
          }
          onClose={() => setEditorState(null)}
        />
      )}

      {/* Export Dialog */}
      {dataset && showExportDialog && (
        <ExportDialog
          defaultDelimiter={dataset.delimiter}
          rowCount={dataset.rows.length}
          columnCount={dataset.columns.length}
          isExporting={isExporting}
          onClose={() => setShowExportDialog(false)}
          onConfirm={(opts) => void handleExportConfirm(opts)}
        />
      )}

      {/* Import Warnings Dialog */}
      {dataset && showWarningsDialog && (
        <WarningsDialog
          warnings={dataset.warnings}
          columns={dataset.columns}
          onClose={() => setShowWarningsDialog(false)}
          onRenameColumn={handleRenameColumn}
          onTrimExtraColumns={handleTrimExtraColumns}
        />
      )}

      {/* Column Manager (add / delete columns) */}
      {dataset && showColumnManager && (
        <ColumnManagerDialog
          columns={dataset.columns}
          rows={dataset.rows}
          backupColumns={backupColumns}
          onAddColumn={handleAddColumn}
          onRenameColumn={handleRenameColumn}
          onDeleteColumn={handleDeleteColumn}
          onRestoreColumns={handleRestoreColumns}
          onDeleteBackupColumn={handleDeleteBackupColumn}
          onClose={() => setShowColumnManager(false)}
        />
      )}

      {/* Row delete confirmation */}
      {pendingDeleteRow && (
        <ConfirmDialog
          title="Satırı silmek istediğinize emin misiniz?"
          description="Bu satır tablodan kaldırılacak. Silme işleminden sonra kısa süre 'Geri Al' ile geri getirebilirsiniz."
          confirmLabel="Satırı Sil"
          cancelLabel="Vazgeç"
          tone="danger"
          onConfirm={() => {
            performDeleteRow(pendingDeleteRow);
            setPendingDeleteRow(null);
          }}
          onCancel={() => setPendingDeleteRow(null)}
        />
      )}

      {/* Toast Notification */}
      {toast && (
        <div className="animate-toast-in fixed right-5 top-20 z-[60] flex max-w-[92vw] items-center gap-2.5 rounded-xl border border-slate-200 bg-slate-900 px-4 py-2.5 text-xs font-medium text-white shadow-xl dark:border-slate-700 sm:max-w-md">
          {toast.tone === "success" ? (
            <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-400" />
          ) : toast.tone === "error" ? (
            <X className="h-4 w-4 shrink-0 text-red-400" />
          ) : (
            <Info className="h-4 w-4 shrink-0 text-blue-400" />
          )}
          <span className="min-w-0 break-words">{toast.message}</span>
          {toast.undoAction && (
            <button
              type="button"
              onClick={() => {
                toast.undoAction?.();
                setToast(null);
              }}
              className="ml-1 inline-flex cursor-pointer items-center gap-1 rounded-md bg-white/15 px-2 py-0.5 text-[11px] font-semibold text-white hover:bg-white/25"
            >
              <RotateCcw className="h-3 w-3" />
              Geri Al
            </button>
          )}
          <button
            type="button"
            onClick={() => setToast(null)}
            className="ml-1 cursor-pointer rounded p-0.5 text-slate-400 hover:text-white"
            aria-label="Bildirimi kapat"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      )}
    </div>
  );
}

export default App;
