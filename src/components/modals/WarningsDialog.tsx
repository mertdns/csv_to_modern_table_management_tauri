import { useMemo, useState } from "react";
import { AlertTriangle, Info, Tag, Trash2, Wrench, X } from "lucide-react";
import type { ColumnMeta, ParseWarning, ParseWarningKind } from "@/types/dataset";
import { Button } from "@/components/ui/Button";

interface WarningsDialogProps {
  warnings: ParseWarning[];
  columns: ColumnMeta[];
  onClose: () => void;
  onRenameColumn: (columnId: string, newLabel: string) => void;
  onTrimExtraColumns: () => void;
}

const GROUP_ORDER: ParseWarningKind[] = [
  "parse-error",
  "extra-columns",
  "missing-columns",
  "unnamed-column",
];

const GROUP_TITLES: Record<ParseWarningKind, string> = {
  "parse-error": "Ayrıştırma Hataları",
  "extra-columns": "Fazla Sütun İçeren Satırlar",
  "missing-columns": "Eksik Sütun İçeren Satırlar",
  "unnamed-column": "Başlıksız Sütunlar",
};

type ConfirmState =
  | { kind: "rename"; columnId: string; columnIndex: number; currentLabel: string }
  | { kind: "trim"; count: number; rowNumbers: number[]; columnLabels: string[] }
  | null;

export function WarningsDialog({
  warnings,
  columns,
  onClose,
  onRenameColumn,
  onTrimExtraColumns,
}: WarningsDialogProps) {
  const [confirmState, setConfirmState] = useState<ConfirmState>(null);
  const [renameValue, setRenameValue] = useState("");

  const groups = useMemo(() => {
    const map = new Map<ParseWarningKind, ParseWarning[]>();
    for (const w of warnings) {
      const arr = map.get(w.kind) ?? [];
      arr.push(w);
      map.set(w.kind, arr);
    }
    return GROUP_ORDER.filter((k) => map.has(k)).map((k) => ({
      kind: k,
      items: map.get(k)!,
    }));
  }, [warnings]);

  // Aggregated targets for the "trim extra columns" fix
  const trimTargets = useMemo(() => {
    const items = warnings.filter(
      (w) => w.kind === "extra-columns" && w.fix?.kind === "trim-extra"
    );
    const rowNumbers = items
      .map((w) => w.rowNumber)
      .filter((n): n is number => typeof n === "number")
      .sort((a, b) => a - b);
    const colIds = new Set<string>();
    for (const w of items) {
      for (const id of w.fix?.columnIds ?? []) colIds.add(id);
    }
    const columnLabels = Array.from(colIds).map(
      (id) => columns.find((c) => c.id === id)?.label ?? id
    );
    return { count: items.length, rowNumbers, columnLabels };
  }, [warnings, columns]);

  const openRename = (warning: ParseWarning) => {
    const columnId = warning.fix?.columnIds?.[0];
    if (!columnId) return;
    const columnIndex = columns.findIndex((c) => c.id === columnId);
    const currentLabel = columns.find((c) => c.id === columnId)?.label ?? "Ek Sütun";
    setRenameValue("");
    setConfirmState({ kind: "rename", columnId, columnIndex, currentLabel });
  };

  const handleConfirm = () => {
    if (!confirmState) return;
    if (confirmState.kind === "rename") {
      const trimmed = renameValue.trim();
      if (!trimmed) return;
      onRenameColumn(confirmState.columnId, trimmed);
    } else {
      onTrimExtraColumns();
    }
    setConfirmState(null);
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/45 p-4 backdrop-blur-[2px] dark:bg-slate-950/70"
      onClick={onClose}
    >
      <div
        className="relative flex max-h-[82vh] w-full max-w-xl flex-col rounded-2xl border border-slate-200 bg-white shadow-2xl dark:border-slate-800 dark:bg-slate-900"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between border-b border-slate-100 px-6 py-4 dark:border-slate-800">
          <div className="flex items-center gap-2.5">
            <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-amber-50 text-amber-600 dark:bg-amber-950/50 dark:text-amber-400">
              <AlertTriangle className="h-4 w-4" />
            </div>
            <div>
              <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
                İçe Aktarma Uyarıları
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Kaynak CSV dosyasında tespit edilen {warnings.length} durum
              </p>
            </div>
          </div>
          <Button variant="ghost" size="icon" onClick={onClose} aria-label="Kapat">
            <X className="h-4 w-4" />
          </Button>
        </div>

        <div className="flex-1 space-y-4 overflow-y-auto px-6 py-4">
          {groups.map(({ kind, items }) => {
            const isInfo = kind === "unnamed-column";
            const canTrimGroup = kind === "extra-columns" && trimTargets.count > 0;
            const canRenameGroup = kind === "unnamed-column";
            const autoFixable = canTrimGroup || canRenameGroup;

            return (
              <div key={kind} className="space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <h3 className="text-xs font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">
                    {GROUP_TITLES[kind]} · {items.length}
                  </h3>

                  {canTrimGroup && (
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() =>
                        setConfirmState({
                          kind: "trim",
                          count: trimTargets.count,
                          rowNumbers: trimTargets.rowNumbers,
                          columnLabels: trimTargets.columnLabels,
                        })
                      }
                      className="border-emerald-200 bg-emerald-50/70 text-emerald-800 hover:bg-emerald-100 hover:text-emerald-900 dark:border-emerald-900 dark:bg-emerald-950/40 dark:text-emerald-300 dark:hover:bg-emerald-950/70"
                    >
                      <Wrench className="h-3.5 w-3.5" />
                      Tümünü Düzelt
                    </Button>
                  )}

                  {!autoFixable && kind === "parse-error" && (
                    <span className="text-[11px] text-slate-400 dark:text-slate-500">
                      Otomatik düzeltilemez
                    </span>
                  )}
                </div>

                {items.map((w) => (
                  <div
                    key={w.id}
                    className={`flex items-start gap-2.5 rounded-lg border px-3 py-2.5 text-xs ${
                      isInfo
                        ? "border-blue-100 bg-blue-50/60 text-blue-800 dark:border-blue-900 dark:bg-blue-950/40 dark:text-blue-200"
                        : "border-amber-200/80 bg-amber-50/70 text-amber-900 dark:border-amber-900 dark:bg-amber-950/40 dark:text-amber-200"
                    }`}
                  >
                    {isInfo ? (
                      <Info className="mt-0.5 h-3.5 w-3.5 shrink-0 text-blue-600 dark:text-blue-400" />
                    ) : (
                      <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-amber-600 dark:text-amber-400" />
                    )}
                    <span className="flex-1 leading-relaxed">{w.message}</span>

                    {canRenameGroup && w.fix?.kind === "rename-column" && (
                      <button
                        type="button"
                        onClick={() => openRename(w)}
                        className="mt-0.5 inline-flex shrink-0 cursor-pointer items-center gap-1 rounded-md border border-blue-200 bg-white px-2 py-0.5 text-[11px] font-semibold text-blue-700 transition-colors hover:bg-blue-50 dark:border-blue-800 dark:bg-slate-900 dark:text-blue-300 dark:hover:bg-blue-950/60"
                      >
                        <Tag className="h-3 w-3" />
                        Adlandır
                      </button>
                    )}
                  </div>
                ))}
              </div>
            );
          })}
        </div>

        <div className="flex items-center justify-end border-t border-slate-100 px-6 py-3.5 dark:border-slate-800">
          <Button variant="primary" size="sm" onClick={onClose}>
            Anladım
          </Button>
        </div>

        {/* Fix confirmation overlay */}
        {confirmState && (
          <div className="absolute inset-0 z-10 flex flex-col rounded-2xl bg-white/95 backdrop-blur-sm dark:bg-slate-900/95">
            <div className="flex items-center gap-2.5 border-b border-slate-100 px-6 py-4 dark:border-slate-800">
              <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-emerald-50 text-emerald-600 dark:bg-emerald-950/50 dark:text-emerald-400">
                {confirmState.kind === "rename" ? (
                  <Tag className="h-4 w-4" />
                ) : (
                  <Trash2 className="h-4 w-4" />
                )}
              </div>
              <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
                {confirmState.kind === "rename"
                  ? "Başlıksız Sütunu Adlandır"
                  : "Fazla Hücreleri Temizle"}
              </h2>
            </div>

            <div className="flex-1 space-y-3 overflow-y-auto px-6 py-5 text-sm">
              {confirmState.kind === "rename" ? (
                <>
                  <p className="text-slate-600 dark:text-slate-300">
                    <strong className="font-semibold text-slate-800 dark:text-slate-200">
                      {confirmState.columnIndex + 1}. sütun
                    </strong>{" "}
                    (şu an{" "}
                    <span className="font-medium text-slate-800 dark:text-slate-200">
                      “{confirmState.currentLabel}”
                    </span>
                    ) için yeni bir başlık girin. Uygulandığında bu sütunun başlığı tabloda ve CSV
                    dışa aktarımında güncellenir.
                  </p>
                  <div>
                    <label
                      htmlFor="rename-column-input"
                      className="mb-1.5 block text-xs font-semibold text-slate-700 dark:text-slate-300"
                    >
                      Yeni başlık adı
                    </label>
                    <input
                      id="rename-column-input"
                      type="text"
                      autoFocus
                      value={renameValue}
                      onChange={(e) => setRenameValue(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === "Enter") handleConfirm();
                      }}
                      placeholder={`Örn: ${confirmState.currentLabel}`}
                      className="h-9 w-full rounded-lg border border-slate-200 bg-slate-50/40 px-3 text-sm text-slate-900 transition-colors focus:border-blue-500 focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-500/20 dark:border-slate-700 dark:bg-slate-800/60 dark:text-slate-100 dark:focus:bg-slate-800"
                    />
                  </div>
                </>
              ) : (
                <>
                  <p className="text-slate-600 dark:text-slate-300">
                    Aşağıdaki{" "}
                    <strong className="font-semibold text-slate-800 dark:text-slate-200">
                      {confirmState.count} satırda
                    </strong>{" "}
                    başlık tanımının dışında kalan fazladan hücreler boşaltılacak.{" "}
                    <span className="font-medium text-red-600 dark:text-red-400">
                      Bu hücrelerdeki veriler silinir.
                    </span>
                  </p>

                  {confirmState.columnLabels.length > 0 && (
                    <div className="rounded-lg border border-slate-200 bg-slate-50/70 px-3 py-2 text-xs text-slate-600 dark:border-slate-800 dark:bg-slate-800/50 dark:text-slate-300">
                      <span className="font-medium text-slate-700 dark:text-slate-200">
                        Etkilenen sütunlar:
                      </span>{" "}
                      {formatList(confirmState.columnLabels)}
                    </div>
                  )}

                  <div className="rounded-lg border border-slate-200 bg-slate-50/70 px-3 py-2 text-xs text-slate-600 dark:border-slate-800 dark:bg-slate-800/50 dark:text-slate-300">
                    <span className="font-medium text-slate-700 dark:text-slate-200">
                      Etkilenen satırlar:
                    </span>{" "}
                    {formatRowNumbers(confirmState.rowNumbers)}
                  </div>
                </>
              )}
            </div>

            <div className="flex items-center justify-end gap-2 border-t border-slate-100 px-6 py-3.5 dark:border-slate-800">
              <Button variant="outline" size="sm" onClick={() => setConfirmState(null)}>
                Vazgeç
              </Button>
              <Button
                variant={confirmState.kind === "rename" ? "primary" : "danger"}
                size="sm"
                disabled={confirmState.kind === "rename" && renameValue.trim().length === 0}
                onClick={handleConfirm}
              >
                {confirmState.kind === "rename" ? (
                  <>
                    <Tag className="h-3.5 w-3.5" />
                    Adlandır ve Uygula
                  </>
                ) : (
                  <>
                    <Trash2 className="h-3.5 w-3.5" />
                    Onayla ve Temizle
                  </>
                )}
              </Button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

function formatList(items: string[], max = 8): string {
  if (items.length <= max) return items.join(", ");
  return `${items.slice(0, max).join(", ")} ve ${items.length - max} tane daha`;
}

function formatRowNumbers(rows: number[], max = 20): string {
  if (rows.length === 0) return "—";
  if (rows.length <= max) return rows.join(", ");
  return `${rows.slice(0, max).join(", ")} … (+${rows.length - max} satır)`;
}
