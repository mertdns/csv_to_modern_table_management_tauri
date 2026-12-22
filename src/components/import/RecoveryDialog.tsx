import { Clock, FileSpreadsheet, RotateCcw, Trash2 } from "lucide-react";
import type { DraftEnvelope } from "@/types/dataset";
import { Button } from "@/components/ui/Button";
import { formatDateTimeTR } from "@/lib/utils";

interface RecoveryDialogProps {
  draft: DraftEnvelope;
  onRestore: () => void;
  onDiscard: () => void;
}

export function RecoveryDialog({ draft, onRestore, onDiscard }: RecoveryDialogProps) {
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/45 p-4 backdrop-blur-[2px] dark:bg-slate-950/70">
      <div className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-6 shadow-2xl dark:border-slate-800 dark:bg-slate-900">
        <div className="flex items-start gap-3.5">
          <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-amber-200 bg-amber-50 text-amber-600 dark:border-amber-900 dark:bg-amber-950/50 dark:text-amber-400">
            <RotateCcw className="h-5 w-5" />
          </div>
          <div>
            <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
              Kaldığınız yerden devam etmek ister misiniz?
            </h2>
            <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
              Önceki oturumdan otomatik kaydedilmiş bir çalışma taslağı bulundu.
            </p>
          </div>
        </div>

        <div className="mt-5 rounded-xl border border-slate-200 bg-slate-50 p-4 text-sm dark:border-slate-800 dark:bg-slate-800/60">
          <div className="flex items-center gap-2 font-medium text-slate-900 dark:text-slate-100">
            <FileSpreadsheet className="h-4 w-4 text-blue-600 dark:text-blue-400" />
            <span className="truncate">{draft.dataset.sourceFileName}</span>
          </div>
          <div className="mt-2.5 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-slate-600 dark:text-slate-400">
            <span>
              <strong className="font-semibold text-slate-800 dark:text-slate-200">
                {draft.dataset.rows.length}
              </strong>{" "}
              satır
            </span>
            <span>
              <strong className="font-semibold text-slate-800 dark:text-slate-200">
                {draft.dataset.columns.length}
              </strong>{" "}
              sütun
            </span>
            <span className="inline-flex items-center gap-1">
              <Clock className="h-3.5 w-3.5 text-slate-400 dark:text-slate-500" />
              {formatDateTimeTR(draft.savedAt)}
            </span>
          </div>
        </div>

        <div className="mt-6 flex items-center justify-end gap-2.5">
          <Button variant="outline" onClick={onDiscard}>
            <Trash2 className="h-4 w-4 text-slate-500 dark:text-slate-400" />
            Taslağı Sil &amp; Sıfırdan Başla
          </Button>
          <Button variant="primary" onClick={onRestore}>
            <RotateCcw className="h-4 w-4" />
            Devam Et
          </Button>
        </div>
      </div>
    </div>
  );
}
