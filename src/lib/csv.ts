import Papa from "papaparse";
import type {
  ColumnMeta,
  Dataset,
  ExportOptions,
  ParseWarning,
  RowRecord,
  SupportedDelimiter,
} from "@/types/dataset";
import { generateId } from "@/lib/utils";

const CANDIDATE_DELIMITERS: SupportedDelimiter[] = [";", ",", "\t", "|"];
const MAX_STORED_WARNINGS = 150;

/**
 * Decodes raw CSV bytes while supporting UTF-8 (with/without BOM)
 * and falling back to Windows-1254 for legacy Turkish Excel ANSI exports.
 */
export function decodeCsvBytes(bytes: Uint8Array): { text: string; encoding: string } {
  // Check UTF-8 BOM explicitly
  if (bytes.length >= 3 && bytes[0] === 0xef && bytes[1] === 0xbb && bytes[2] === 0xbf) {
    const decoder = new TextDecoder("utf-8");
    return { text: decoder.decode(bytes.subarray(3)), encoding: "UTF-8 BOM" };
  }

  // Try strict UTF-8
  try {
    const decoder = new TextDecoder("utf-8", { fatal: true });
    return { text: decoder.decode(bytes), encoding: "UTF-8" };
  } catch {
    // Fallback to Turkish Windows-1254
    const decoder = new TextDecoder("windows-1254");
    return { text: decoder.decode(bytes), encoding: "Windows-1254" };
  }
}

export function stripBom(text: string): string {
  return text.charCodeAt(0) === 0xfeff ? text.slice(1) : text;
}

/**
 * Counts delimiter occurrences outside double-quoted strings across
 * the first several non-empty lines to pick the most likely CSV separator.
 */
export function detectDelimiter(rawText: string): SupportedDelimiter {
  const clean = stripBom(rawText);
  const sample = clean.slice(0, 16_384);

  const scores = new Map<SupportedDelimiter, number>();
  for (const d of CANDIDATE_DELIMITERS) scores.set(d, 0);

  let inQuotes = false;
  let lineCount = 0;

  for (let i = 0; i < sample.length; i++) {
    const ch = sample[i];
    if (ch === '"') {
      if (inQuotes && sample[i + 1] === '"') {
        i++;
      } else {
        inQuotes = !inQuotes;
      }
      continue;
    }

    if (!inQuotes) {
      if (ch === "\n") {
        lineCount++;
        if (lineCount >= 12) break;
      } else if (scores.has(ch as SupportedDelimiter)) {
        scores.set(ch as SupportedDelimiter, (scores.get(ch as SupportedDelimiter) ?? 0) + 1);
      }
    }
  }

  let best: SupportedDelimiter = ";";
  let bestScore = -1;
  for (const d of CANDIDATE_DELIMITERS) {
    const score = scores.get(d) ?? 0;
    if (score > bestScore) {
      bestScore = score;
      best = d;
    }
  }

  return bestScore > 0 ? best : ";";
}

/** Collapses line breaks and redundant spaces for clean table/form labels */
export function cleanHeaderLabel(raw: string): string {
  return raw.replace(/\r?\n/g, " ").replace(/\s+/g, " ").trim();
}

export function parseCsvText(
  rawInput: string,
  options: {
    sourceFileName: string;
    sourceFilePath: string | null;
    delimiterOverride?: SupportedDelimiter;
  }
): Dataset {
  const text = stripBom(rawInput);
  const delimiter = options.delimiterOverride ?? detectDelimiter(text);

  const result = Papa.parse<string[]>(text, {
    delimiter,
    header: false,
    skipEmptyLines: "greedy",
    dynamicTyping: false,
    quoteChar: '"',
    escapeChar: '"',
  });

  const warnings: ParseWarning[] = [];
  const rawRows = result.data;

  // Record PapaParse-level errors (e.g., unmatched quotes, malformed rows)
  for (const err of result.errors) {
    if (warnings.length >= MAX_STORED_WARNINGS) break;
    warnings.push({
      id: generateId(),
      kind: "parse-error",
      rowNumber: typeof err.row === "number" ? err.row + 1 : undefined,
      message: translatePapaError(err.code, err.message, err.row),
    });
  }

  if (rawRows.length === 0) {
    return {
      sourceFileName: options.sourceFileName,
      sourceFilePath: options.sourceFilePath,
      delimiter,
      columns: [],
      rows: [],
      warnings,
      importedAt: new Date().toISOString(),
    };
  }

  const headerRow = rawRows[0] ?? [];
  const bodyRows = rawRows.slice(1).filter((r) => r.some((cell) => (cell ?? "").trim() !== ""));

  // Determine the widest row across headers and data
  let maxCols = headerRow.length;
  for (const row of bodyRows) {
    if (row.length > maxCols) maxCols = row.length;
  }

  // Track which column indexes contain any non-empty data
  const colHasData = new Array<boolean>(maxCols).fill(false);
  for (const row of bodyRows) {
    for (let c = 0; c < row.length; c++) {
      if ((row[c] ?? "").trim() !== "") {
        colHasData[c] = true;
      }
    }
  }

  // Build dynamic column definitions:
  // - Named headers are always preserved.
  // - Unnamed headers (trailing ";;;;" or extra cells) are kept ONLY if they contain data,
  //   and labeled "Ek Sütun N" so no hidden real data is ever lost.
  const columns: ColumnMeta[] = [];
  const activeColIndices: number[] = [];
  let generatedCount = 0;

  for (let c = 0; c < maxCols; c++) {
    const rawHeader = headerRow[c] ?? "";
    const cleaned = cleanHeaderLabel(rawHeader);

    if (cleaned.length > 0) {
      columns.push({
        id: `col_${c}`,
        label: cleaned,
        rawHeader,
        index: c,
        isGenerated: false,
      });
      activeColIndices.push(c);
    } else if (colHasData[c]) {
      generatedCount++;
      const label = `Ek Sütun ${generatedCount}`;
      columns.push({
        id: `col_${c}`,
        label,
        rawHeader: "",
        index: c,
        isGenerated: true,
      });
      activeColIndices.push(c);

      if (warnings.length < MAX_STORED_WARNINGS) {
        warnings.push({
          id: generateId(),
          kind: "unnamed-column",
          message: `Başlıksız sütun (${c + 1}. sütun) veri içerdiği için "${label}" adıyla korundu.`,
          fix: { kind: "rename-column", columnIds: [`col_${c}`] },
        });
      }
    }
  }

  // Map data rows into stable RowRecord objects keyed by ColumnMeta.id
  const rows: RowRecord[] = bodyRows.map((rawRow, idx) => {
    const record: RowRecord = { __id: generateId() };
    for (const colIdx of activeColIndices) {
      record[`col_${colIdx}`] = rawRow[colIdx] ?? "";
    }

    if (rawRow.length > headerRow.length && warnings.length < MAX_STORED_WARNINGS) {
      const hasExtraNonEmpty = rawRow
        .slice(headerRow.length)
        .some((cell) => (cell ?? "").trim() !== "");
      if (hasExtraNonEmpty) {
        const extraColumnIds = rawRow
          .slice(headerRow.length)
          .map((_, i) => `col_${headerRow.length + i}`);
        warnings.push({
          id: generateId(),
          kind: "extra-columns",
          rowNumber: idx + 2,
          message: `Satır ${idx + 2} başlık sayısından (${headerRow.length}) fazla sütun içeriyor (${rawRow.length} sütun).`,
          fix: { kind: "trim-extra", rowId: record.__id, columnIds: extraColumnIds },
        });
      }
    }

    return record;
  });

  if (result.errors.length > MAX_STORED_WARNINGS) {
    warnings.push({
      id: generateId(),
      kind: "parse-error",
      message: `Toplam ${result.errors.length} ayrıştırma uyarısından ilk ${MAX_STORED_WARNINGS} tanesi listelendi.`,
    });
  }

  return {
    sourceFileName: options.sourceFileName,
    sourceFilePath: options.sourceFilePath,
    delimiter,
    columns,
    rows,
    warnings,
    importedAt: new Date().toISOString(),
  };
}

function translatePapaError(code: string, fallback: string, row?: number): string {
  const rowPrefix = typeof row === "number" ? `Satır ${row + 1}: ` : "";
  switch (code) {
    case "MissingQuotes":
      return `${rowPrefix}Kapatılmamış tırnak işareti algılandı.`;
    case "InvalidQuotes":
      return `${rowPrefix}Geçersiz tırnak kullanımı algılandı.`;
    case "TooFewFields":
      return `${rowPrefix}Beklenenden az sütun bulundu.`;
    case "TooManyFields":
      return `${rowPrefix}Beklenenden fazla sütun bulundu.`;
    case "UndetectableDelimiter":
      return `${rowPrefix}Ayraç otomatik algılanamadı, varsayılan ';' kullanıldı.`;
    default:
      return `${rowPrefix}${fallback}`;
  }
}

/**
 * Rebuilds the column-dependent warnings so they always match the current dataset.
 * Called after structural changes (e.g. deleting a column) so no stale warnings remain.
 * Raw parse errors are preserved untouched.
 */
export function reconcileWarnings(
  warnings: ParseWarning[],
  columns: ColumnMeta[],
  rows: RowRecord[]
): ParseWarning[] {
  // Keep only warnings that are not tied to a specific column or row (e.g. raw parse errors)
  const next = warnings.filter((w) => !w.fix);

  const generatedColumns = columns.filter((c) => c.isGenerated);

  // Headerless columns that hold data are reported once each, with a rename fix
  for (const col of generatedColumns) {
    next.push({
      id: generateId(),
      kind: "unnamed-column",
      message: `Başlıksız sütun ("${col.label}") veri içerdiği için bu adla korundu.`,
      fix: { kind: "rename-column", columnIds: [col.id] },
    });
  }

  // Rows carrying data in headerless columns are flagged as having extra columns
  if (generatedColumns.length > 0) {
    rows.forEach((row, index) => {
      const dataCols = generatedColumns.filter((c) => (row[c.id] ?? "").trim() !== "");
      if (dataCols.length === 0) return;
      next.push({
        id: generateId(),
        kind: "extra-columns",
        rowNumber: index + 2,
        message: `Satır ${index + 2}, başlıksız ${dataCols.length} sütunda veri içeriyor: ${dataCols
          .map((c) => `"${c.label}"`)
          .join(", ")}.`,
        fix: { kind: "trim-extra", rowId: row.__id, columnIds: dataCols.map((c) => c.id) },
      });
    });
  }

  return next;
}

export function serializeDatasetToCsv(dataset: Dataset, options: ExportOptions): string {
  const headers = dataset.columns.map((col) =>
    options.useRawHeaders ? col.rawHeader || col.label : col.label
  );

  const data = dataset.rows.map((row) =>
    dataset.columns.map((col) => row[col.id] ?? "")
  );

  const csvBody = Papa.unparse(
    { fields: headers, data },
    {
      delimiter: options.delimiter,
      newline: "\r\n",
      quotes: false,
      quoteChar: '"',
      escapeChar: '"',
    }
  );

  return options.includeBom ? `\uFEFF${csvBody}` : csvBody;
}

export function suggestExportFileName(sourceFileName: string): string {
  const clean = sourceFileName.trim() || "veriler.csv";
  const withoutExt = clean.replace(/\.csv$/i, "");
  if (withoutExt.endsWith("_guncel")) return `${withoutExt}.csv`;
  return `${withoutExt}_guncel.csv`;
}

export function delimiterLabel(delimiter: SupportedDelimiter): string {
  switch (delimiter) {
    case ";":
      return "Noktalı Virgül (;)";
    case ",":
      return "Virgül (,)";
    case "\t":
      return "Sekme (Tab)";
    case "|":
      return "Dikey Çizgi (|)";
  }
}
