import { useState } from "react";
import { Download, X } from "lucide-react";
import type { ExportOptions, SupportedDelimiter } from "@/types/dataset";
import { Button } from "@/components/ui/Button";
import { delimiterLabel } from "@/lib/csv";

interface ExportDialogProps {
  defaultDelimiter: SupportedDelimiter;
  rowCount: number;
  columnCount: number;
  onClose: () => void;
  onConfirm: (options: ExportOptions) => void;
  isExporting: boolean;
}

const DELIMITERS: SupportedDelimiter[] = [";", ",", "\t", "|"];

export function ExportDialog({
  defaultDelimiter,
  rowCount,
  columnCount,
  onClose,
  onConfirm,
  isExporting,
}: ExportDialogProps) {
  const [delimiter, setDelimiter] = useState<SupportedDelimiter>(defaultDelimiter || ";");
  const [includeBom, setIncludeBom] = useState(true);
  const [useRawHeaders, setUseRawHeaders] = useState(true);

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/45 p-4 backdrop-blur-[2px] dark:bg-slate-950/70"
      onClick={onClose}
    >
      <div
        className="w-full max-w-md rounded-2xl border border-slate-200 bg-white shadow-2xl dark:border-slate-800 dark:bg-slate-900"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between border-b border-slate-100 px-6 py-4 dark:border-slate-800">
          <div>
            <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
              CSV Olarak Dışa Aktar
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              {rowCount} satır • {columnCount} sütun dışa aktarılacak
            </p>
          </div>
          <Button variant="ghost" size="icon" onClick={onClose} aria-label="Kapat">
            <X className="h-4 w-4" />
          </Button>
        </div>

        <div className="space-y-4 px-6 py-5">
          <div>
            <label className="mb-1.5 block text-xs font-semibold text-slate-700 dark:text-slate-300">
              Sütun Ayracı
            </label>
            <div className="grid grid-cols-2 gap-2">
              {DELIMITERS.map((d) => (
                <button
                  key={d}
                  type="button"
                  onClick={() => setDelimiter(d)}
                  className={`cursor-pointer rounded-lg border px-3 py-2 text-left text-xs font-medium transition-colors ${
                    delimiter === d
                      ? "border-blue-500 bg-blue-50 text-blue-700 ring-1 ring-blue-500 dark:bg-blue-950/50 dark:text-blue-300"
                      : "border-slate-200 bg-white text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300 dark:hover:bg-slate-800"
                  }`}
                >
                  {delimiterLabel(d)}
                </button>
              ))}
            </div>
            <p className="mt-1.5 text-[11px] text-slate-500 dark:text-slate-400">
              Türkiye Excel ayarları için <strong>Noktalı Virgül (;)</strong> önerilir.
            </p>
          </div>

          <label className="flex cursor-pointer items-start gap-2.5 rounded-lg border border-slate-200 p-3 hover:bg-slate-50 dark:border-slate-700 dark:hover:bg-slate-800/60">
            <input
              type="checkbox"
              checked={includeBom}
              onChange={(e) => setIncludeBom(e.target.checked)}
              className="mt-0.5 h-4 w-4 rounded border-slate-300 text-blue-600 focus:ring-blue-500 dark:border-slate-600 dark:bg-slate-800"
            />
            <span>
              <span className="block text-xs font-semibold text-slate-800 dark:text-slate-200">
                UTF-8 BOM ekle (Önerilen)
              </span>
              <span className="block text-[11px] text-slate-500 dark:text-slate-400">
                Türkçe karakterlerin (ğ, ü, ş, ı, İ, ö, ç) Excel’de bozulmadan açılmasını sağlar.
              </span>
            </span>
          </label>

          <label className="flex cursor-pointer items-start gap-2.5 rounded-lg border border-slate-200 p-3 hover:bg-slate-50 dark:border-slate-700 dark:hover:bg-slate-800/60">
            <input
              type="checkbox"
              checked={useRawHeaders}
              onChange={(e) => setUseRawHeaders(e.target.checked)}
              className="mt-0.5 h-4 w-4 rounded border-slate-300 text-blue-600 focus:ring-blue-500 dark:border-slate-600 dark:bg-slate-800"
            />
            <span>
              <span className="block text-xs font-semibold text-slate-800 dark:text-slate-200">
                Orijinal başlık metnini koru
              </span>
              <span className="block text-[11px] text-slate-500 dark:text-slate-400">
                Çok satırlı başlıkları içe aktarıldığı biçimde saklar; kapatılırsa tek satıra
                düzeltir.
              </span>
            </span>
          </label>
        </div>

        <div className="flex items-center justify-end gap-2 border-t border-slate-100 px-6 py-4 dark:border-slate-800">
          <Button variant="outline" onClick={onClose} disabled={isExporting}>
            Vazgeç
          </Button>
          <Button
            variant="primary"
            disabled={isExporting}
            onClick={() => onConfirm({ delimiter, includeBom, useRawHeaders })}
          >
            <Download className="h-4 w-4" />
            {isExporting ? "Kaydediliyor..." : "Kaydet"}
          </Button>
        </div>
      </div>
    </div>
  );
}
