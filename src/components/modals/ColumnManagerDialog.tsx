import { useMemo, useState } from "react";
import {
  AlertTriangle,
  Check,
  Columns3,
  Pencil,
  Plus,
  RotateCcw,
  ShieldCheck,
  Trash2,
  X,
} from "lucide-react";
import type { ColumnMeta, DeletedColumnBackup, RowRecord } from "@/types/dataset";
import { Button } from "@/components/ui/Button";
import { LoadingBar } from "@/components/ui/LoadingBar";
import { cn } from "@/lib/utils";

interface ColumnManagerDialogProps {
  columns: ColumnMeta[];
  rows: RowRecord[];
  /** Deleted-column entries available in the backup of the currently open file */
  backupColumns: DeletedColumnBackup[];
  onAddColumn: (name: string) => void;
  /** Renames an existing column in place */
  onRenameColumn: (columnId: string, newLabel: string) => void;
  onDeleteColumn: (column: ColumnMeta, withBackup: boolean) => Promise<void>;
  onRestoreColumns: (selectedColumnIds: string[]) => Promise<void>;
  /** Permanently discards the backup entry of a single deleted column */
  onDeleteBackupColumn: (columnId: string) => Promise<void>;
  onClose: () => void;
}

export function ColumnManagerDialog({
  columns,
  rows,
  backupColumns,
  onAddColumn,
  onRenameColumn,
  onDeleteColumn,
  onRestoreColumns,
  onDeleteBackupColumn,
  onClose,
}: ColumnManagerDialogProps) {
  const [newName, setNewName] = useState("");
  const [pendingDelete, setPendingDelete] = useState<ColumnMeta | null>(null);
  const [backupChoice, setBackupChoice] = useState<"backup" | "no-backup">("backup");
  const [isDeleting, setIsDeleting] = useState(false);
  const [deleteError, setDeleteError] = useState<string | null>(null);
  const [isRestoring, setIsRestoring] = useState(false);
  const [restoreError, setRestoreError] = useState<string | null>(null);
  const [pendingBackupDelete, setPendingBackupDelete] = useState<string | null>(null);
  const [isDeletingBackup, setIsDeletingBackup] = useState(false);
  const [backupDeleteError, setBackupDeleteError] = useState<string | null>(null);
  // Tracks only the unchecked entries, so newly deleted columns default to "selected"
  const [deselectedKeys, setDeselectedKeys] = useState<Set<string>>(() => new Set());
  // Inline rename state for existing columns
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editingValue, setEditingValue] = useState("");

  const startRename = (column: ColumnMeta) => {
    setEditingId(column.id);
    setEditingValue(column.label);
  };

  const commitRename = () => {
    if (!editingId) return;
    const trimmed = editingValue.trim();
    const original = columns.find((c) => c.id === editingId)?.label;
    if (trimmed && trimmed !== original) {
      onRenameColumn(editingId, trimmed);
    }
    setEditingId(null);
    setEditingValue("");
  };

  const selectedColumns = useMemo(
    () => backupColumns.filter((dc) => !deselectedKeys.has(dc.column.id)),
    [backupColumns, deselectedKeys]
  );

  const toggleKey = (key: string) => {
    setDeselectedKeys((prev) => {
      const next = new Set(prev);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });
  };

  const confirmBackupDelete = async (key: string) => {
    setIsDeletingBackup(true);
    setBackupDeleteError(null);
    try {
      await onDeleteBackupColumn(key);
      setPendingBackupDelete(null);
    } catch (err) {
      setBackupDeleteError(err instanceof Error ? err.message : "Bilinmeyen hata");
    } finally {
      setIsDeletingBackup(false);
    }
  };

  // Count non-empty cells per column in a single pass
  const filledCounts = useMemo(() => {
    const counts = new Map<string, number>();
    for (const col of columns) counts.set(col.id, 0);
    for (const row of rows) {
      for (const col of columns) {
        if ((row[col.id] ?? "").trim() !== "") {
          counts.set(col.id, (counts.get(col.id) ?? 0) + 1);
        }
      }
    }
    return counts;
  }, [columns, rows]);

  const handleAdd = () => {
    const trimmed = newName.trim();
    if (!trimmed) return;
    onAddColumn(trimmed);
    setNewName("");
  };

  const confirmDelete = async () => {
    if (!pendingDelete) return;
    setIsDeleting(true);
    setDeleteError(null);
    try {
      await onDeleteColumn(pendingDelete, backupChoice === "backup");
      setPendingDelete(null);
    } catch (err) {
      setDeleteError(err instanceof Error ? err.message : "Bilinmeyen hata");
    } finally {
      setIsDeleting(false);
    }
  };

  const handleRestore = async () => {
    const ids = selectedColumns.map((dc) => dc.column.id);
    if (ids.length === 0) return;
    setIsRestoring(true);
    setRestoreError(null);
    try {
      await onRestoreColumns(ids);
    } catch (err) {
      setRestoreError(err instanceof Error ? err.message : "Bilinmeyen hata");
    } finally {
      setIsRestoring(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/45 p-4 backdrop-blur-[2px] dark:bg-slate-950/70"
      onClick={onClose}
    >
      <div
        className="relative flex max-h-[85vh] w-full max-w-lg flex-col rounded-2xl border border-slate-200 bg-white shadow-2xl dark:border-slate-800 dark:bg-slate-900"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between border-b border-slate-100 px-6 py-4 dark:border-slate-800">
          <div className="flex items-center gap-2.5">
            <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-blue-50 text-blue-600 dark:bg-blue-950/50 dark:text-blue-400">
              <Columns3 className="h-4 w-4" />
            </div>
            <div>
              <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
                Sütunları Yönet
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Tabloya sütun ekleyin veya mevcut sütunları silin
              </p>
            </div>
          </div>
          <Button variant="ghost" size="icon" onClick={onClose} aria-label="Kapat">
            <X className="h-4 w-4" />
          </Button>
        </div>

        {/* Inline loading bar for restore / delete operations */}
        <LoadingBar
          active={isRestoring || isDeleting || isDeletingBackup}
          label="Sütun işlemi sürüyor"
        />

        <div className="flex-1 space-y-4 overflow-y-auto px-6 py-4">
          {/* Restore deleted columns from backup (manual, on demand) */}
          {backupColumns.length > 0 && (
            <div className="rounded-xl border border-emerald-200 bg-emerald-50/70 p-3.5 dark:border-emerald-900 dark:bg-emerald-950/40">
              <div className="flex items-start gap-2.5">
                <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600 dark:text-emerald-400" />
                <div className="min-w-0 flex-1">
                  <p className="text-xs font-semibold text-emerald-800 dark:text-emerald-300">
                    Yedekten geri getirilebilir sütunlar
                  </p>
                  <p className="mt-0.5 text-[11px] leading-relaxed text-emerald-700 dark:text-emerald-400">
                    Geri getirmek istediğiniz sütunları seçin; yalnızca seçilenler geri getirilir ve
                    yedekten çıkarılır.
                  </p>

                  <div className="mt-2.5 space-y-1.5">
                    {backupColumns.map((dc) => {
                      const key = dc.column.id;
                      if (pendingBackupDelete === key) {
                        return (
                          <div
                            key={key}
                            className="rounded-lg border border-red-200 bg-red-50/70 px-3 py-2 dark:border-red-900 dark:bg-red-950/40"
                          >
                            <p className="text-[11px] leading-relaxed text-red-700 dark:text-red-300">
                              “{dc.column.label}” sütununun yedeği kalıcı olarak silinsin mi? Bu
                              sütun artık geri getirilemez.
                            </p>
                            <div className="mt-1.5 flex items-center gap-1.5">
                              <Button
                                variant="danger"
                                size="sm"
                                onClick={() => void confirmBackupDelete(key)}
                                disabled={isDeletingBackup}
                              >
                                <Trash2 className="h-3.5 w-3.5" />
                                {isDeletingBackup ? "Siliniyor..." : "Yedeği Sil"}
                              </Button>
                              <Button
                                variant="ghost"
                                size="sm"
                                onClick={() => setPendingBackupDelete(null)}
                                disabled={isDeletingBackup}
                              >
                                Vazgeç
                              </Button>
                            </div>
                            {backupDeleteError && (
                              <p className="mt-1.5 text-[11px] text-red-600 dark:text-red-400">
                                {backupDeleteError}
                              </p>
                            )}
                          </div>
                        );
                      }
                      const checked = !deselectedKeys.has(key);
                      return (
                        <div
                          key={key}
                          className="flex items-center gap-2.5 rounded-lg border border-emerald-200/70 bg-white/70 px-3 py-2 dark:border-emerald-900 dark:bg-slate-900/40"
                        >
                          <label className="flex min-w-0 flex-1 cursor-pointer items-center gap-2.5">
                            <input
                              type="checkbox"
                              className="h-3.5 w-3.5 shrink-0 accent-emerald-600"
                              checked={checked}
                              onChange={() => toggleKey(key)}
                            />
                            <span className="min-w-0 flex-1 truncate text-xs font-medium text-slate-800 dark:text-slate-200">
                              {dc.column.label}
                            </span>
                            {dc.column.isGenerated && (
                              <span className="shrink-0 rounded bg-blue-50 px-1.5 py-0.5 text-[10px] font-medium text-blue-600 dark:bg-blue-950/60 dark:text-blue-300">
                                Başlıksız
                              </span>
                            )}
                          </label>
                          <button
                            type="button"
                            title="Yedeği sil"
                            aria-label={`${dc.column.label} yedeğini sil`}
                            onClick={() => {
                              setBackupDeleteError(null);
                              setPendingBackupDelete(key);
                            }}
                            className="flex h-6 w-6 shrink-0 cursor-pointer items-center justify-center rounded-md text-slate-400 transition-colors hover:bg-red-50 hover:text-red-600 dark:hover:bg-red-950/50 dark:hover:text-red-400"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      );
                    })}
                  </div>

                  {restoreError && (
                    <p className="mt-2 text-[11px] text-red-600 dark:text-red-400">
                      Geri getirme başarısız: {restoreError}
                    </p>
                  )}

                  <Button
                    variant="primary"
                    size="sm"
                    className="mt-2.5"
                    onClick={() => void handleRestore()}
                    disabled={isRestoring || selectedColumns.length === 0}
                  >
                    <RotateCcw className="h-3.5 w-3.5" />
                    {isRestoring
                      ? "Geri getiriliyor..."
                      : `Seçilenleri Geri Getir (${selectedColumns.length})`}
                  </Button>
                </div>
              </div>
            </div>
          )}

          {/* Add column */}
          <div className="rounded-xl border border-slate-200 bg-slate-50/60 p-3.5 dark:border-slate-800 dark:bg-slate-800/40">
            <label
              htmlFor="new-column-name"
              className="mb-1.5 block text-xs font-semibold text-slate-700 dark:text-slate-300"
            >
              Yeni Sütun Ekle
            </label>
            <div className="flex items-center gap-2">
              <input
                id="new-column-name"
                type="text"
                value={newName}
                onChange={(e) => setNewName(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter") handleAdd();
                }}
                placeholder="Örn: Sevk Tarihi"
                className="h-9 flex-1 rounded-lg border border-slate-200 bg-white px-3 text-sm text-slate-900 transition-colors focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-500/20 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
              />
              <Button variant="primary" size="sm" onClick={handleAdd} disabled={!newName.trim()}>
                <Plus className="h-3.5 w-3.5" />
                Ekle
              </Button>
            </div>
            <p className="mt-1.5 text-[11px] text-slate-500 dark:text-slate-400">
              Yeni sütun tablonun sonuna eklenir; tüm satırlar için boş değerle başlar.
            </p>
          </div>

          {/* Existing columns */}
          <div className="space-y-2">
            <h3 className="text-xs font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">
              Mevcut Sütunlar · {columns.length}
            </h3>

            {columns.map((col, idx) => {
              const isEditing = editingId === col.id;
              return (
                <div
                  key={col.id}
                  className="flex items-center justify-between gap-3 rounded-lg border border-slate-200 bg-white px-3 py-2 dark:border-slate-800 dark:bg-slate-900"
                >
                  {isEditing ? (
                    <div className="flex min-w-0 flex-1 items-center gap-2">
                      <input
                        autoFocus
                        type="text"
                        value={editingValue}
                        onChange={(e) => setEditingValue(e.target.value)}
                        onKeyDown={(e) => {
                          if (e.key === "Enter") commitRename();
                          else if (e.key === "Escape") {
                            setEditingId(null);
                            setEditingValue("");
                          }
                        }}
                        className="h-8 min-w-0 flex-1 rounded-md border border-blue-400 bg-white px-2 text-sm text-slate-900 transition-colors focus:outline-none focus:ring-2 focus:ring-blue-500/20 dark:border-blue-600 dark:bg-slate-900 dark:text-slate-100"
                      />
                      <Button
                        variant="primary"
                        size="sm"
                        onClick={commitRename}
                        disabled={!editingValue.trim()}
                        title="Adı kaydet"
                      >
                        <Check className="h-3.5 w-3.5" />
                        Kaydet
                      </Button>
                      <Button
                        variant="ghost"
                        size="sm"
                        onClick={() => {
                          setEditingId(null);
                          setEditingValue("");
                        }}
                      >
                        Vazgeç
                      </Button>
                    </div>
                  ) : (
                    <>
                      <div className="min-w-0">
                        <div className="flex items-center gap-2">
                          <span className="truncate text-sm font-medium text-slate-800 dark:text-slate-200">
                            {col.label}
                          </span>
                          {col.isGenerated && (
                            <span className="shrink-0 rounded bg-blue-50 px-1.5 py-0.5 text-[10px] font-medium text-blue-600 dark:bg-blue-950/60 dark:text-blue-300">
                              Başlıksız
                            </span>
                          )}
                        </div>
                        <span className="text-[11px] text-slate-500 dark:text-slate-400">
                          {idx + 1}. sütun • {filledCounts.get(col.id) ?? 0} dolu hücre
                        </span>
                      </div>

                      <div className="flex shrink-0 items-center gap-0.5">
                        <Button
                          variant="ghost"
                          size="icon"
                          title="Sütun adını değiştir"
                          aria-label={`${col.label} sütununun adını değiştir`}
                          onClick={() => startRename(col)}
                          className="text-slate-500 hover:bg-slate-100 hover:text-slate-900 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-slate-100"
                        >
                          <Pencil className="h-3.5 w-3.5" />
                        </Button>
                        <Button
                          variant="ghost"
                          size="sm"
                          disabled={columns.length <= 1}
                          title={
                            columns.length <= 1
                              ? "Son sütun silinemez"
                              : "Sütunu sil (önce yedek alınır)"
                          }
                          onClick={() => {
                            setDeleteError(null);
                            setBackupChoice("backup");
                            setPendingDelete(col);
                          }}
                          className="shrink-0 text-red-600 hover:bg-red-50 hover:text-red-700 disabled:text-slate-300 dark:text-red-400 dark:hover:bg-red-950/50 dark:hover:text-red-300 dark:disabled:text-slate-600"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                          Sil
                        </Button>
                      </div>
                    </>
                  )}
                </div>
              );
            })}
          </div>
        </div>

        <div className="flex items-center justify-end border-t border-slate-100 px-6 py-3.5 dark:border-slate-800">
          <Button variant="primary" size="sm" onClick={onClose}>
            Kapat
          </Button>
        </div>

        {/* Delete confirmation overlay */}
        {pendingDelete && (
          <div className="absolute inset-0 z-10 flex flex-col rounded-2xl bg-white/95 backdrop-blur-sm dark:bg-slate-900/95">
            <div className="flex items-center gap-2.5 border-b border-slate-100 px-6 py-4 dark:border-slate-800">
              <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-red-50 text-red-600 dark:bg-red-950/50 dark:text-red-400">
                <AlertTriangle className="h-4 w-4" />
              </div>
              <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
                Sütunu Sil
              </h2>
            </div>

            <div className="flex-1 space-y-3 overflow-y-auto px-6 py-5 text-sm">
              <p className="text-slate-600 dark:text-slate-300">
                <strong className="font-semibold text-slate-800 dark:text-slate-200">
                  “{pendingDelete.label}”
                </strong>{" "}
                sütunu silinecek. Bu sütundaki{" "}
                <strong className="font-semibold text-red-600 dark:text-red-400">
                  {filledCounts.get(pendingDelete.id) ?? 0} dolu hücre
                </strong>{" "}
                tüm satırlardan kalıcı olarak kaldırılacak.
              </p>

              <div className="space-y-2">
                <p className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                  Silme yöntemi
                </p>

                <label
                  className={cn(
                    "flex cursor-pointer items-start gap-2.5 rounded-lg border px-3 py-2.5 transition-colors",
                    backupChoice === "backup"
                      ? "border-emerald-300 bg-emerald-50/60 dark:border-emerald-800 dark:bg-emerald-950/40"
                      : "border-slate-200 hover:bg-slate-50 dark:border-slate-800 dark:hover:bg-slate-800/50"
                  )}
                >
                  <input
                    type="radio"
                    name="backup-choice"
                    className="mt-0.5 h-3.5 w-3.5 accent-emerald-600"
                    checked={backupChoice === "backup"}
                    onChange={() => setBackupChoice("backup")}
                  />
                  <span className="min-w-0">
                    <span className="block text-xs font-semibold text-slate-800 dark:text-slate-200">
                      Yedek al ve sil (önerilen)
                    </span>
                    <span className="mt-0.5 block text-[11px] leading-relaxed text-slate-500 dark:text-slate-400">
                      Sütunun başlığı ve satır değerleri JSON yedek dosyasına kaydedilir; dosyayı
                      tekrar açtığınızda geri getirebilirsiniz.
                    </span>
                  </span>
                </label>

                <label
                  className={cn(
                    "flex cursor-pointer items-start gap-2.5 rounded-lg border px-3 py-2.5 transition-colors",
                    backupChoice === "no-backup"
                      ? "border-amber-300 bg-amber-50/60 dark:border-amber-800 dark:bg-amber-950/40"
                      : "border-slate-200 hover:bg-slate-50 dark:border-slate-800 dark:hover:bg-slate-800/50"
                  )}
                >
                  <input
                    type="radio"
                    name="backup-choice"
                    className="mt-0.5 h-3.5 w-3.5 accent-amber-600"
                    checked={backupChoice === "no-backup"}
                    onChange={() => setBackupChoice("no-backup")}
                  />
                  <span className="min-w-0">
                    <span className="block text-xs font-semibold text-slate-800 dark:text-slate-200">
                      Yedek almadan sil
                    </span>
                    <span className="mt-0.5 block text-[11px] leading-relaxed text-slate-500 dark:text-slate-400">
                      Gerçekten gereksiz sütunlar için. Yedek oluşturulmaz.
                    </span>
                  </span>
                </label>
              </div>

              {backupChoice === "backup" ? (
                <div className="flex items-start gap-2.5 rounded-lg border border-emerald-200/80 bg-emerald-50/70 px-3 py-2.5 text-xs text-emerald-800 dark:border-emerald-900 dark:bg-emerald-950/40 dark:text-emerald-300">
                  <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600 dark:text-emerald-400" />
                  <span className="leading-relaxed">
                    Silmeden önce bu sütunun verileri JSON yedek dosyasına yazılır. Yedek
                    yazılamazsa silme işlemi yapılmaz.
                  </span>
                </div>
              ) : (
                <div className="flex items-start gap-2.5 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2.5 text-xs text-amber-800 dark:border-amber-900 dark:bg-amber-950/40 dark:text-amber-300">
                  <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-600 dark:text-amber-400" />
                  <span className="leading-relaxed">
                    Yedek oluşturulmayacak. Bu sütun ve verileri kalıcı olarak silinir, sonradan geri
                    getirilemez.
                  </span>
                </div>
              )}

              {deleteError && (
                <div className="flex items-start gap-2.5 rounded-lg border border-red-200 bg-red-50 px-3 py-2.5 text-xs text-red-700 dark:border-red-900 dark:bg-red-950/50 dark:text-red-300">
                  <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                  <span className="leading-relaxed">
                    Yedek alınamadı, silme iptal edildi: {deleteError}
                  </span>
                </div>
              )}
            </div>

            <div className="flex items-center justify-end gap-2 border-t border-slate-100 px-6 py-3.5 dark:border-slate-800">
              <Button
                variant="outline"
                size="sm"
                onClick={() => setPendingDelete(null)}
                disabled={isDeleting}
              >
                Vazgeç
              </Button>
              <Button
                variant="danger"
                size="sm"
                onClick={() => void confirmDelete()}
                disabled={isDeleting}
              >
                <Trash2 className="h-3.5 w-3.5" />
                {isDeleting
                  ? backupChoice === "backup"
                    ? "Yedekleniyor..."
                    : "Siliniyor..."
                  : backupChoice === "backup"
                    ? "Yedekle ve Sil"
                    : "Yedek Olmadan Sil"}
              </Button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
