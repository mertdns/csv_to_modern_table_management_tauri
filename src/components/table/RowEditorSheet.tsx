import { useEffect, useState, type FormEvent } from "react";
import { Save, Trash2, X } from "lucide-react";
import type { ColumnMeta, RowRecord } from "@/types/dataset";
import { Button } from "@/components/ui/Button";

interface RowEditorSheetProps {
  mode: "create" | "edit";
  columns: ColumnMeta[];
  initialRow: RowRecord | null;
  rowIndexLabel?: number;
  onSave: (values: Record<string, string>) => void;
  onDelete?: () => void;
  onClose: () => void;
}

export function RowEditorSheet({
  mode,
  columns,
  initialRow,
  rowIndexLabel,
  onSave,
  onDelete,
  onClose,
}: RowEditorSheetProps) {
  const [values, setValues] = useState<Record<string, string>>(() => {
    const initial: Record<string, string> = {};
    for (const col of columns) {
      initial[col.id] = initialRow?.[col.id] ?? "";
    }
    return initial;
  });

  useEffect(() => {
    const next: Record<string, string> = {};
    for (const col of columns) {
      next[col.id] = initialRow?.[col.id] ?? "";
    }
    setValues(next);
  }, [columns, initialRow]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [onClose]);

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    onSave(values);
  };

  return (
    <div
      className="fixed inset-0 z-50 flex justify-end bg-slate-900/35 backdrop-blur-[1px] dark:bg-slate-950/60"
      onClick={onClose}
    >
      <aside
        className="flex h-full w-full max-w-lg flex-col border-l border-slate-200 bg-white shadow-2xl dark:border-slate-800 dark:bg-slate-900"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-center justify-between border-b border-slate-200 px-6 py-4 dark:border-slate-800">
          <div>
            <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
              {mode === "create"
                ? "Yeni Satır Ekle"
                : `Satır Düzenle${rowIndexLabel ? ` (#${rowIndexLabel})` : ""}`}
            </h2>
            <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
              Form alanları aktif CSV sütunlarından ({columns.length}) otomatik oluşturuldu.
            </p>
          </div>
          <Button variant="ghost" size="icon" onClick={onClose} aria-label="Kapat">
            <X className="h-4 w-4" />
          </Button>
        </div>

        {/* Dynamic Fields */}
        <form onSubmit={handleSubmit} className="flex min-h-0 flex-1 flex-col">
          <div className="flex-1 space-y-4 overflow-y-auto px-6 py-5">
            {columns.map((col, idx) => {
              const val = values[col.id] ?? "";
              const useTextarea = val.includes("\n") || val.length > 70;

              return (
                <div key={col.id}>
                  <label
                    htmlFor={`field_${col.id}`}
                    className="mb-1.5 flex items-center justify-between gap-2 text-xs font-semibold text-slate-700 dark:text-slate-300"
                  >
                    <span className="truncate">{col.label}</span>
                    {col.isGenerated && (
                      <span className="rounded bg-blue-50 px-1.5 py-0.5 text-[10px] font-medium text-blue-600 dark:bg-blue-950/60 dark:text-blue-300">
                        Başlıksız Sütun
                      </span>
                    )}
                  </label>

                  {useTextarea ? (
                    <textarea
                      id={`field_${col.id}`}
                      rows={3}
                      value={val}
                      onChange={(e) =>
                        setValues((prev) => ({ ...prev, [col.id]: e.target.value }))
                      }
                      className="w-full rounded-lg border border-slate-200 bg-slate-50/40 px-3 py-2 text-sm text-slate-900 transition-colors focus:border-blue-500 focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-500/20 dark:border-slate-700 dark:bg-slate-800/60 dark:text-slate-100 dark:focus:bg-slate-800"
                    />
                  ) : (
                    <input
                      id={`field_${col.id}`}
                      type="text"
                      autoFocus={idx === 0 && mode === "create"}
                      value={val}
                      onChange={(e) =>
                        setValues((prev) => ({ ...prev, [col.id]: e.target.value }))
                      }
                      className="h-9 w-full rounded-lg border border-slate-200 bg-slate-50/40 px-3 text-sm text-slate-900 transition-colors focus:border-blue-500 focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-500/20 dark:border-slate-700 dark:bg-slate-800/60 dark:text-slate-100 dark:focus:bg-slate-800"
                    />
                  )}
                </div>
              );
            })}
          </div>

          {/* Sticky Footer */}
          <div className="flex items-center justify-between gap-3 border-t border-slate-200 bg-slate-50/80 px-6 py-4 dark:border-slate-800 dark:bg-slate-800/50">
            <div>
              {mode === "edit" && onDelete && (
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={onDelete}
                  className="text-red-600 hover:bg-red-50 hover:text-red-700 dark:hover:bg-red-950/50 dark:hover:text-red-400"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                  Satırı Sil
                </Button>
              )}
            </div>

            <div className="flex items-center gap-2">
              <Button variant="outline" onClick={onClose}>
                İptal
              </Button>
              <Button type="submit" variant="primary">
                <Save className="h-4 w-4" />
                {mode === "create" ? "Satırı Ekle" : "Değişiklikleri Kaydet"}
              </Button>
            </div>
          </div>
        </form>
      </aside>
    </div>
  );
}
