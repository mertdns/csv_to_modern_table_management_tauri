import { FileSpreadsheet, FolderOpen, ShieldCheck, Sparkles, UploadCloud } from "lucide-react";
import { Button } from "@/components/ui/Button";
import { cn } from "@/lib/utils";

interface DropZoneProps {
  isDragging: boolean;
  onSelectFile: () => void;
  isLoading: boolean;
}

export function DropZone({ isDragging, onSelectFile, isLoading }: DropZoneProps) {
  return (
    <div className="flex flex-1 items-center justify-center p-6 sm:p-10">
      <div className="w-full max-w-2xl">
        <div
          onClick={!isLoading ? onSelectFile : undefined}
          className={cn(
            "group relative flex cursor-pointer flex-col items-center justify-center rounded-2xl border-2 border-dashed bg-white px-8 py-14 text-center shadow-sm transition-all dark:bg-slate-900",
            isDragging
              ? "scale-[1.01] border-blue-500 bg-blue-50/70 ring-4 ring-blue-100 dark:bg-blue-950/40 dark:ring-blue-900/40"
              : "border-slate-200 hover:border-blue-400 hover:bg-slate-50/50 dark:border-slate-700 dark:hover:border-blue-500 dark:hover:bg-slate-800/50"
          )}
        >
          <div
            className={cn(
              "mb-5 flex h-16 w-16 items-center justify-center rounded-2xl border transition-colors",
              isDragging
                ? "border-blue-200 bg-blue-100 text-blue-700 dark:border-blue-800 dark:bg-blue-950 dark:text-blue-300"
                : "border-slate-200 bg-slate-50 text-blue-600 group-hover:border-blue-200 group-hover:bg-blue-50 dark:border-slate-700 dark:bg-slate-800 dark:text-blue-400 dark:group-hover:border-blue-800 dark:group-hover:bg-blue-950/60"
            )}
          >
            {isDragging ? (
              <UploadCloud className="h-8 w-8" />
            ) : (
              <FileSpreadsheet className="h-8 w-8" />
            )}
          </div>

          <h2 className="text-xl font-semibold tracking-tight text-slate-900 dark:text-slate-100">
            {isDragging ? "CSV dosyasını buraya bırakın" : "Çalışmaya başlamak için CSV yükleyin"}
          </h2>
          <p className="mt-2 max-w-md text-sm leading-relaxed text-slate-500 dark:text-slate-400">
            Bilgisayarınızdaki herhangi bir{" "}
            <span className="font-medium text-slate-700 dark:text-slate-300">.csv</span> dosyasını bu
            alana sürükleyip bırakın veya dosya seçiciyle açın. Sütunlar otomatik algılanır ve tablo
            dinamik olarak oluşturulur.
          </p>

          <div className="mt-6">
            <Button
              variant="primary"
              disabled={isLoading}
              onClick={(e) => {
                e.stopPropagation();
                onSelectFile();
              }}
            >
              <FolderOpen className="h-4 w-4" />
              {isLoading ? "Okunuyor..." : "CSV Dosyası Seç"}
            </Button>
          </div>
        </div>

        <div className="mt-6 grid grid-cols-1 gap-3 sm:grid-cols-3">
          <div className="flex items-start gap-3 rounded-xl border border-slate-200/80 bg-white p-3.5 shadow-xs dark:border-slate-800 dark:bg-slate-900">
            <div className="rounded-lg bg-blue-50 p-2 text-blue-600 dark:bg-blue-950/60 dark:text-blue-400">
              <Sparkles className="h-4 w-4" />
            </div>
            <div>
              <p className="text-xs font-semibold text-slate-900 dark:text-slate-100">Dinamik Şema</p>
              <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                Herhangi bir başlık ve ayracı (; , Tab |) otomatik algılar.
              </p>
            </div>
          </div>

          <div className="flex items-start gap-3 rounded-xl border border-slate-200/80 bg-white p-3.5 shadow-xs dark:border-slate-800 dark:bg-slate-900">
            <div className="rounded-lg bg-emerald-50 p-2 text-emerald-600 dark:bg-emerald-950/60 dark:text-emerald-400">
              <ShieldCheck className="h-4 w-4" />
            </div>
            <div>
              <p className="text-xs font-semibold text-slate-900 dark:text-slate-100">
                Anında Taslak Kayıt
              </p>
              <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                Her değişiklik elektrik kesintisine karşı yerele yedeklenir.
              </p>
            </div>
          </div>

          <div className="flex items-start gap-3 rounded-xl border border-slate-200/80 bg-white p-3.5 shadow-xs dark:border-slate-800 dark:bg-slate-900">
            <div className="rounded-lg bg-indigo-50 p-2 text-indigo-600 dark:bg-indigo-950/60 dark:text-indigo-400">
              <FileSpreadsheet className="h-4 w-4" />
            </div>
            <div>
              <p className="text-xs font-semibold text-slate-900 dark:text-slate-100">
                Türkçe Excel Uyumu
              </p>
              <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                UTF-8 BOM ve Windows-1254 kodlamalarını sorunsuz işler.
              </p>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
