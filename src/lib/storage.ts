import {
  BaseDirectory,
  exists,
  mkdir,
  readFile,
  readTextFile,
  remove,
  rename,
  writeTextFile,
} from "@tauri-apps/plugin-fs";
import { appDataDir, join } from "@tauri-apps/api/path";
import type { ColumnBackupIndexRecord, Dataset, DraftEnvelope } from "@/types/dataset";
import { decodeCsvBytes, parseCsvText } from "@/lib/csv";
import { extractFileName, isTauriEnvironment } from "@/lib/utils";

const DRAFT_DIR = "drafts";
const DRAFT_FILE = "drafts/current.draft.json";
const DRAFT_TMP_FILE = "drafts/current.draft.tmp";
const DRAFT_BAK_FILE = "drafts/current.draft.bak.json";
const LOCAL_STORAGE_KEY = "avd_csv_draft_v1";
const BACKUP_DIR = "backups";
const BACKUP_INDEX_KEY = "avd_column_backups_v1";
const BROWSER_BACKUP_PREFIX = "avd_colbackup_content_";
const LAST_FILE_KEY = "avd_last_opened_file_v1";

/**
 * Ensures the appData/drafts directory exists before writing.
 */
async function ensureDraftDir(): Promise<void> {
  const dirExists = await exists(DRAFT_DIR, { baseDir: BaseDirectory.AppData });
  if (!dirExists) {
    await mkdir(DRAFT_DIR, { baseDir: BaseDirectory.AppData, recursive: true });
  }
}

/**
 * Loads an existing draft envelope from appDataDir (Tauri only).
 */
export async function loadDraft(): Promise<DraftEnvelope | null> {
  try {
    if (!isTauriEnvironment()) {
      // Tarayıcıda tüm veri seti localStorage'da tutulmaz; veri yalnızca dosyadan okunur.
      return null;
    }

    const fileExists = await exists(DRAFT_FILE, { baseDir: BaseDirectory.AppData });
    if (!fileExists) return null;

    const raw = await readTextFile(DRAFT_FILE, { baseDir: BaseDirectory.AppData });
    if (!raw.trim()) return null;

    const parsed = JSON.parse(raw) as DraftEnvelope;
    if (parsed?.version !== 1 || !parsed.dataset || !Array.isArray(parsed.dataset.columns)) {
      return null;
    }
    return parsed;
  } catch (err) {
    console.error("Taslak okunamadı:", err);
    return null;
  }
}

/**
 * Atomically persists the current dataset draft to appDataDir.
 * Writes to a temporary file first and then renames it over the target file
 * so a sudden power loss never corrupts the previous good snapshot.
 */
export async function saveDraftAtomic(envelope: DraftEnvelope): Promise<void> {
  if (!isTauriEnvironment()) {
    // Tarayıcıda kalıcı depolama yoktur; tüm veri setini localStorage'da tutmak
    // kotayı aştığı için bu yol tamamen kaldırıldı. Eski sürümden kalan büyük
    // blob'u da temizleyerek kotayı boşalt.
    try {
      window.localStorage.removeItem(LOCAL_STORAGE_KEY);
    } catch {
      // yoksay
    }
    return;
  }

  const payload = JSON.stringify(envelope);

  await ensureDraftDir();
  await writeTextFile(DRAFT_TMP_FILE, payload, { baseDir: BaseDirectory.AppData });

  try {
    await rename(DRAFT_TMP_FILE, DRAFT_FILE, {
      oldPathBaseDir: BaseDirectory.AppData,
      newPathBaseDir: BaseDirectory.AppData,
    });
  } catch {
    // Fallback if a transient Windows lock blocks atomic rename
    await writeTextFile(DRAFT_FILE, payload, { baseDir: BaseDirectory.AppData });
    try {
      await remove(DRAFT_TMP_FILE, { baseDir: BaseDirectory.AppData });
    } catch {
      // Ignore cleanup error
    }
  }
}

/**
 * Backs up the existing draft before clearing or starting a new file.
 */
export async function backupAndClearDraft(): Promise<void> {
  if (!isTauriEnvironment()) {
    window.localStorage.removeItem(LOCAL_STORAGE_KEY);
    return;
  }

  const fileExists = await exists(DRAFT_FILE, { baseDir: BaseDirectory.AppData });
  if (!fileExists) return;

  try {
    await ensureDraftDir();
    const current = await readTextFile(DRAFT_FILE, { baseDir: BaseDirectory.AppData });
    await writeTextFile(DRAFT_BAK_FILE, current, { baseDir: BaseDirectory.AppData });
  } catch (err) {
    console.warn("Taslak yedeği oluşturulamadı:", err);
  }

  await remove(DRAFT_FILE, { baseDir: BaseDirectory.AppData });
}

/**
 * Reads a CSV file from a local filesystem path (Tauri only),
 * auto-detecting encoding (UTF-8 BOM / UTF-8 / Windows-1254) and delimiter.
 */
export async function importCsvFromPath(filePath: string): Promise<{
  dataset: Dataset;
  encoding: string;
}> {
  const bytes = await readFile(filePath);
  const { text, encoding } = decodeCsvBytes(bytes);
  const dataset = parseCsvText(text, {
    sourceFileName: extractFileName(filePath),
    sourceFilePath: filePath,
  });
  return { dataset, encoding };
}

/**
 * Reads a CSV File object (HTML5 drag-drop or browser file input fallback).
 */
export async function importCsvFromFileObject(file: File): Promise<{
  dataset: Dataset;
  encoding: string;
}> {
  const buffer = await file.arrayBuffer();
  const bytes = new Uint8Array(buffer);
  const { text, encoding } = decodeCsvBytes(bytes);
  const dataset = parseCsvText(text, {
    sourceFileName: file.name,
    sourceFilePath: null,
  });
  return { dataset, encoding };
}

/**
 * Writes CSV content to disk using Tauri fs (or browser download fallback).
 */
export async function writeCsvToPath(filePath: string, csvContent: string): Promise<void> {
  await writeTextFile(filePath, csvContent);
}

/** Remembers the most recently opened CSV path so it can be reopened on the next launch. */
export function saveLastOpenedFilePath(filePath: string): void {
  try {
    window.localStorage.setItem(LAST_FILE_KEY, filePath);
  } catch (err) {
    console.warn("Son dosya yolu kaydedilemedi:", err);
  }
}

/** Returns the last opened CSV path, or null when none is stored. */
export function loadLastOpenedFilePath(): string | null {
  try {
    return window.localStorage.getItem(LAST_FILE_KEY);
  } catch {
    return null;
  }
}

/** Forgets the remembered path (used when the file no longer exists on disk). */
export function clearLastOpenedFilePath(): void {
  try {
    window.localStorage.removeItem(LAST_FILE_KEY);
  } catch {
    // Ignore
  }
}

/** Returns true when the given absolute path points to an existing file (Tauri only). */
export async function csvPathExists(filePath: string): Promise<boolean> {
  if (!isTauriEnvironment()) return false;
  try {
    return await exists(filePath);
  } catch {
    return false;
  }
}

/** Reads the localStorage index of deleted-column backup files. */
export function loadBackupIndex(): ColumnBackupIndexRecord[] {
  try {
    const raw = window.localStorage.getItem(BACKUP_INDEX_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as ColumnBackupIndexRecord[]) : [];
  } catch {
    return [];
  }
}

function persistBackupIndex(records: ColumnBackupIndexRecord[]): void {
  try {
    window.localStorage.setItem(BACKUP_INDEX_KEY, JSON.stringify(records));
  } catch (err) {
    console.warn("Yedek indeksi kaydedilemedi:", err);
  }
}

/** Adds or replaces a backup index record (key = backupFileName). */
export function upsertBackupRecord(record: ColumnBackupIndexRecord): void {
  const records = loadBackupIndex().filter((r) => r.backupFileName !== record.backupFileName);
  records.push(record);
  persistBackupIndex(records);
}

/** Removes a backup index record once its backup file is no longer needed. */
export function removeBackupRecord(backupFileName: string): void {
  persistBackupIndex(loadBackupIndex().filter((r) => r.backupFileName !== backupFileName));
}

/**
 * Finds the backup that belongs to the given dataset. Verification order:
 *  1. Exact source path match — the definitive identity when both paths are known.
 *  2. File name + column signature fallback (browser, or a file that was moved).
 *     A name-based candidate is rejected when it is tied to a *different* path that
 *     still exists on disk, so a same-named unrelated file can never be matched.
 */
export async function findMatchingBackup(dataset: Dataset): Promise<ColumnBackupIndexRecord | null> {
  const records = loadBackupIndex();
  if (records.length === 0) return null;

  if (dataset.sourceFilePath) {
    const byPath = records.find(
      (r) => r.originalFilePath !== null && r.originalFilePath === dataset.sourceFilePath
    );
    if (byPath) return byPath;
  }

  const currentLabels = new Set(dataset.columns.map((c) => c.label));
  const candidates = records.filter(
    (r) =>
      r.originalFileName === dataset.sourceFileName &&
      r.columnSignature.every((label) => currentLabels.has(label))
  );

  for (const candidate of candidates) {
    // Kaydın bilinen yolu açık dosyanınkinden farklıysa ve o yol hâlâ diskte varsa,
    // bu başka bir dosyadır. (Yol artık yoksa dosya taşınmış olabilir, o zaman eşleşir.)
    if (
      candidate.originalFilePath &&
      dataset.sourceFilePath &&
      candidate.originalFilePath !== dataset.sourceFilePath &&
      (await csvPathExists(candidate.originalFilePath))
    ) {
      continue;
    }
    return candidate;
  }

  return null;
}

/**
 * Writes a brand-new deleted-columns JSON backup and returns its absolute path for display
 * (null in the browser fallback where the content is kept in localStorage).
 * Throws if the file cannot be written so the caller can abort the destructive deletion.
 */
export async function writeNewColumnBackup(
  fileName: string,
  json: string
): Promise<string | null> {
  if (!isTauriEnvironment()) {
    window.localStorage.setItem(BROWSER_BACKUP_PREFIX + fileName, json);
    return null;
  }

  await ensureBackupDir();
  await writeTextFile(`${BACKUP_DIR}/${fileName}`, json, {
    baseDir: BaseDirectory.AppData,
  });

  try {
    const base = await appDataDir();
    return await join(base, BACKUP_DIR, fileName);
  } catch {
    return `${BACKUP_DIR}/${fileName}`;
  }
}

/** Overwrites an existing deleted-columns JSON backup (used to accumulate further deletions). */
export async function overwriteColumnBackup(fileName: string, json: string): Promise<void> {
  if (!isTauriEnvironment()) {
    window.localStorage.setItem(BROWSER_BACKUP_PREFIX + fileName, json);
    return;
  }
  await ensureBackupDir();
  await writeTextFile(`${BACKUP_DIR}/${fileName}`, json, {
    baseDir: BaseDirectory.AppData,
  });
}

/** Reads a deleted-columns JSON backup, or null when it is missing / unreadable. */
export async function readColumnBackup(fileName: string): Promise<string | null> {
  try {
    if (!isTauriEnvironment()) {
      return window.localStorage.getItem(BROWSER_BACKUP_PREFIX + fileName);
    }
    const relPath = `${BACKUP_DIR}/${fileName}`;
    const fileExists = await exists(relPath, { baseDir: BaseDirectory.AppData });
    if (!fileExists) return null;
    return await readTextFile(relPath, { baseDir: BaseDirectory.AppData });
  } catch (err) {
    console.warn("Yedek dosyası okunamadı:", err);
    return null;
  }
}

/** Deletes a deleted-columns JSON backup after a successful restore. */
export async function deleteColumnBackup(fileName: string): Promise<void> {
  if (!isTauriEnvironment()) {
    window.localStorage.removeItem(BROWSER_BACKUP_PREFIX + fileName);
    return;
  }
  try {
    await remove(`${BACKUP_DIR}/${fileName}`, { baseDir: BaseDirectory.AppData });
  } catch (err) {
    console.warn("Yedek dosyası silinemedi:", err);
  }
}

async function ensureBackupDir(): Promise<void> {
  const dirExists = await exists(BACKUP_DIR, { baseDir: BaseDirectory.AppData });
  if (!dirExists) {
    await mkdir(BACKUP_DIR, { baseDir: BaseDirectory.AppData, recursive: true });
  }
}

export function downloadCsvInBrowser(fileName: string, csvContent: string): void {
  const blob = new Blob([csvContent], { type: "text/csv;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = fileName;
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  URL.revokeObjectURL(url);
}
