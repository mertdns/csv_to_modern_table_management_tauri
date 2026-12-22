export type SupportedDelimiter = ";" | "," | "\t" | "|";

export interface ColumnMeta {
  /** Stable internal column key (e.g. col_0) to avoid collisions with Turkish chars, newlines, or empty headers */
  id: string;
  /** Cleaned display label for UI tables and forms */
  label: string;
  /** Original header text from the CSV file (preserved on export) */
  rawHeader: string;
  /** True when the original CSV header was empty (auto-generated Ek Sütun N) */
  isGenerated?: boolean;
  /** Original column index in the imported file */
  index: number;
}

export interface RowRecord {
  /** Unique internal row identifier */
  __id: string;
  /** Dynamic cell values keyed by ColumnMeta.id */
  [columnId: string]: string;
}

export type ParseWarningKind = "parse-error" | "extra-columns" | "missing-columns" | "unnamed-column";

/** Auto-fix strategy that can be applied to a parsed dataset */
export type WarningFixKind = "rename-column" | "trim-extra" | "fill-blank";

export interface WarningFix {
  kind: WarningFixKind;
  /** Column ids involved in the fix */
  columnIds?: string[];
  /** Single affected row id (row-scoped fixes such as trim-extra) */
  rowId?: string;
}

export interface ParseWarning {
  id: string;
  kind: ParseWarningKind;
  /** 1-based approximate row/record number in source data */
  rowNumber?: number;
  message: string;
  /** Present when the warning can be resolved automatically by the app */
  fix?: WarningFix;
}

export interface Dataset {
  sourceFileName: string;
  sourceFilePath: string | null;
  delimiter: SupportedDelimiter;
  columns: ColumnMeta[];
  rows: RowRecord[];
  warnings: ParseWarning[];
  importedAt: string;
}

export interface DraftEnvelope {
  version: 1;
  savedAt: string;
  isDirty: boolean;
  dataset: Dataset;
}

/** Single stored cell belonging to a deleted column. */
export interface BackupCellValue {
  /** Fingerprint of the row computed from the columns that remained after deletion */
  fingerprint: string;
  /** Row order index at deletion time (fallback when the fingerprint cannot be matched) */
  rowIndex: number;
  /** Cell value of the deleted column for this row */
  value: string;
}

/** A deleted column together with all of its row values and restore metadata. */
export interface DeletedColumnBackup {
  /** Column definition captured at deletion time */
  column: ColumnMeta;
  /** Column ids used to compute each row fingerprint at deletion time */
  fingerprintBasis: string[];
  deletedAt: string;
  values: BackupCellValue[];
}

/** Information that identifies the original file a backup belongs to. */
export interface OriginalFileIdentity {
  fileName: string;
  filePath: string | null;
  /** Ordered labels of the columns that remained at deletion time (restore signature) */
  columnSignature: string[];
  rowCount: number;
}

/** Contents of the "_yedek.json" side-car file that holds only the deleted columns. */
export interface ColumnBackupFile {
  version: 1;
  original: OriginalFileIdentity;
  createdAt: string;
  updatedAt: string;
  /** Accumulates every column deleted from the original file across sessions */
  columns: DeletedColumnBackup[];
}

/** localStorage index entry that tracks a backup file and the original it belongs to. */
export interface ColumnBackupIndexRecord {
  /** Canonical file name inside the app backups folder (also used as the index key) */
  backupFileName: string;
  /** Absolute path of the backup file for display (null in the browser fallback) */
  backupPath: string | null;
  originalFileName: string;
  originalFilePath: string | null;
  columnSignature: string[];
  rowCount: number;
  deletedColumnLabels: string[];
  createdAt: string;
  updatedAt: string;
}

export type AutoSaveStatus = "idle" | "saving" | "saved" | "error";

export interface ExportOptions {
  delimiter: SupportedDelimiter;
  includeBom: boolean;
  useRawHeaders: boolean;
}
