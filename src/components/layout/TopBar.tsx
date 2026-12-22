import {
  AlertTriangle,
  CheckCircle2,
  CloudOff,
  Download,
  FileSpreadsheet,
  FolderOpen,
  Loader2,
  Moon,
  Plus,
  RotateCcw,
  Save,
  Sun,
} from "lucide-react";
import type { AutoSaveStatus, Dataset } from "@/types/dataset";
import type { Theme } from "@/hooks/useTheme";
import { Button } from "@/components/ui/Button";
import { formatTimeTR } from "@/lib/utils";

interface TopBarProps {
  dataset: Dataset | null;
  autoSaveStatus: AutoSaveStatus;
  lastSavedAt: string | null;
  autoSaveError: string | null;
  isDirty: boolean;
  isImporting: boolean;
  theme: Theme;
  /** Number of columns that can still be restored from the backup for the open file */
  restorableColumnCount: number;
  onToggleTheme: () => void;
  onImportClick: () => void;
  onAddRowClick: () => void;
  onExportClick: () => void;
  onOpenWarnings: () => void;
  onRestoreBackupClick: () => void;
  onManualSave: () => void;
}

export function TopBar({
  dataset,
  autoSaveStatus,
  lastSavedAt,
  autoSaveError,
  isDirty,
  isImporting,
  theme,
  restorableColumnCount,
  onToggleTheme,
  onImportClick,
  onAddRowClick,
  onExportClick,
  onOpenWarnings,
  onRestoreBackupClick,
  onManualSave,
}: TopBarProps) {
  return (
    <header className="flex h-16 shrink-0 items-center justify-between gap-4 border-b border-slate-200 bg-white px-5 dark:border-slate-800 dark:bg-slate-900">
      {/* Brand & Active File */}
      <div className="flex min-w-0 items-center gap-3">
        <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-blue-600 text-white shadow-xs">
          <FileSpreadsheet className="h-5 w-5" />
        </div>

        <div className="min-w-0">
          <div className="flex items-center gap-2">
            <h1 className="truncate text-sm font-semibold tracking-tight text-slate-900 dark:text-slate-100">
              {dataset ? dataset.sourceFileName : "AVD CSV & Veri Yönetim"}
            </h1>
            {dataset && isDirty && (
              <span
                className="inline-flex shrink-0 items-center rounded-full border border-amber-200/80 bg-amber-50 px-2 py-0.5 text-[10px] font-semibold text-amber-700 dark:border-amber-900 dark:bg-amber-950/50 dark:text-amber-300"
                title="Henüz dışa aktarılmamış değişiklikler var"
              >
                Taslak
              </span>
            )}
          </div>
          <p className="truncate text-xs text-slate-500 dark:text-slate-400">
            {dataset
              ? `${dataset.rows.length} kayıt • ${dataset.columns.length} dinamik sütun`
              : "Yerel (offline) modern CSV çalışma alanı"}
          </p>
        </div>
      </div>

      {/* Right Controls */}
      <div className="flex shrink-0 items-center gap-2">
        {dataset && (
          <SaveBadge
            status={autoSaveStatus}
            lastSavedAt={lastSavedAt}
            errorMessage={autoSaveError}
          />
        )}

        {dataset && (
          <Button
            variant="primary"
            size="sm"
            onClick={onManualSave}
            className="bg-emerald-600 text-white border-emerald-600 hover:bg-emerald-700 active:bg-emerald-800 dark:hover:bg-emerald-500 dark:active:bg-emerald-600"
            title="Değişiklikleri şimdi kaydet"
          >
            {autoSaveStatus === "saving" ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
            ) : (
              <Save className="h-3.5 w-3.5" />
            )}
            Kaydet
          </Button>
        )}

        {dataset && dataset.warnings.length > 0 && (
          <Button
            variant="outline"
            size="sm"
            onClick={onOpenWarnings}
            className="border-amber-200 bg-amber-50/70 text-amber-800 hover:bg-amber-100 hover:text-amber-900 dark:border-amber-900 dark:bg-amber-950/40 dark:text-amber-300 dark:hover:bg-amber-950/70 dark:hover:text-amber-200"
            title="İçe aktarma uyarılarını görüntüle"
          >
            <AlertTriangle className="h-3.5 w-3.5 text-amber-600 dark:text-amber-400" />
            {dataset.warnings.length} Uyarı
          </Button>
        )}

        {dataset && restorableColumnCount > 0 && (
          <Button
            variant="outline"
            size="sm"
            onClick={onRestoreBackupClick}
            className="border-emerald-200 bg-emerald-50/70 text-emerald-700 hover:bg-emerald-100 hover:text-emerald-800 dark:border-emerald-900 dark:bg-emerald-950/40 dark:text-emerald-300 dark:hover:bg-emerald-950/70 dark:hover:text-emerald-200"
            title="Silinen sütunları yedekten geri getir"
          >
            <RotateCcw className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400" />
            {restorableColumnCount} Silinen Sütun
          </Button>
        )}

        <Button
          variant="outline"
          size="sm"
          onClick={onImportClick}
          disabled={isImporting}
        >
          <FolderOpen className="h-3.5 w-3.5" />
          {isImporting ? "Açılıyor..." : "CSV İçe Aktar"}
        </Button>

        {dataset && (
          <>
            <Button variant="outline" size="sm" onClick={onAddRowClick}>
              <Plus className="h-3.5 w-3.5" />
              Yeni Satır
            </Button>

            <Button variant="primary" size="sm" onClick={onExportClick}>
              <Download className="h-3.5 w-3.5" />
              CSV Dışa Aktar
            </Button>
          </>
        )}

        <Button
          variant="outline"
          size="icon"
          onClick={onToggleTheme}
          title={theme === "dark" ? "Açık temaya geç" : "Koyu temaya geç"}
          aria-label={theme === "dark" ? "Açık temaya geç" : "Koyu temaya geç"}
        >
          {theme === "dark" ? (
            <Sun className="h-4 w-4" />
          ) : (
            <Moon className="h-4 w-4" />
          )}
        </Button>
      </div>
    </header>
  );
}

function SaveBadge({
  status,
  lastSavedAt,
  errorMessage,
}: {
  status: AutoSaveStatus;
  lastSavedAt: string | null;
  errorMessage: string | null;
}) {
  if (status === "saving") {
    return (
      <span className="hidden items-center gap-1.5 rounded-full border border-slate-200 bg-slate-50 px-2.5 py-1 text-[11px] font-medium text-slate-600 md:inline-flex dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300">
        <Loader2 className="h-3 w-3 animate-spin text-blue-600 dark:text-blue-400" />
        Kaydediliyor...
      </span>
    );
  }

  if (status === "error") {
    return (
      <span
        className="hidden items-center gap-1.5 rounded-full border border-red-200 bg-red-50 px-2.5 py-1 text-[11px] font-medium text-red-700 md:inline-flex dark:border-red-900 dark:bg-red-950/50 dark:text-red-300"
        title={errorMessage ?? "Taslak kaydedilemedi"}
      >
        <CloudOff className="h-3 w-3" />
        Kayıt hatası
      </span>
    );
  }

  if (status === "saved" && lastSavedAt) {
    return (
      <span
        className="hidden items-center gap-1.5 rounded-full border border-emerald-200/80 bg-emerald-50/70 px-2.5 py-1 text-[11px] font-medium text-emerald-700 md:inline-flex dark:border-emerald-900 dark:bg-emerald-950/40 dark:text-emerald-300"
        title="Tüm değişiklikler yerel taslağa kaydedildi"
      >
        <CheckCircle2 className="h-3 w-3" />
        Oto-kayıt • {formatTimeTR(lastSavedAt)}
      </span>
    );
  }

  return null;
}
