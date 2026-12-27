import {
  buildJobImportColumns,
  JOB_IMPORT_MAX_FILE_BYTES,
  JOB_IMPORT_MAX_ROWS,
  type JobImportColumn,
} from "@/features/jobs/import-mapping";

export class CsvInputError extends Error {}
export type ParsedJobImportCsv = {
  rowNumbers: number[];
  columns: JobImportColumn[];
  csvText: string;
  rows: Array<Record<string, string>>;
};

function parseCsvRows(csvText: string) {
  const rows: string[][] = [];
  let line = 1;
  let start = 1;
  const rowNumbers: number[] = [];
  function finish() {
    if (!rows.length || !isEmptyRow(currentRow)) {
      if (rows.length > JOB_IMPORT_MAX_ROWS)
        throw new CsvInputError("CSV imports are limited to 500 rows.");
      rows.push(currentRow);
      rowNumbers.push(start);
    }
    currentRow = [];
    start = ++line;
  }
  let currentField = "";
  let currentRow: string[] = [];
  let insideQuotes = false;

  for (let index = 0; index < csvText.length; index += 1) {
    const character = csvText[index];
    const nextCharacter = csvText[index + 1];

    if (insideQuotes) {
      if (character === "\n" || (character === "\r" && nextCharacter !== "\n")) line++;
      if (character === '"' && nextCharacter === '"') {
        currentField += '"';
        index += 1;
        continue;
      }

      if (character === '"') {
        insideQuotes = false;
        continue;
      }

      currentField += character;
      continue;
    }

    if (character === '"') {
      insideQuotes = true;
      continue;
    }

    if (character === ",") {
      if (currentRow.length >= 511)
        throw new CsvInputError("Keep up to 512 columns. Remove unused columns and try again.");
      currentRow.push(currentField);
      currentField = "";
      continue;
    }

    if (character === "\r" && nextCharacter === "\n") {
      currentRow.push(currentField);
      finish();
      currentField = "";
      currentRow = [];
      index += 1;
      continue;
    }

    if (character === "\n" || character === "\r") {
      currentRow.push(currentField);
      finish();
      currentField = "";
      currentRow = [];
      continue;
    }

    currentField += character;
  }

  currentRow.push(currentField);
  finish();

  if (insideQuotes) {
    throw new CsvInputError("The CSV file contains an unclosed quoted field.");
  }

  return { rows, rowNumbers };
}

function normalizeCsvText(csvText: string) {
  return csvText.replace(/^\uFEFF/, "");
}

function getCsvTextByteLength(csvText: string) {
  return new TextEncoder().encode(csvText).length;
}

function isEmptyRow(row: string[]) {
  return row.every((value) => value.trim().length === 0);
}

export async function parseJobImportCsvFile(file: File): Promise<ParsedJobImportCsv> {
  if (file.size === 0) {
    throw new CsvInputError("Choose a CSV file with at least one header row.");
  }

  if (file.size > JOB_IMPORT_MAX_FILE_BYTES) {
    throw new CsvInputError("CSV files must be 2 MB or smaller.");
  }

  return parseJobImportCsvText(await file.text());
}

export function parseJobImportCsvText(csvText: string): ParsedJobImportCsv {
  const normalizedCsvText = normalizeCsvText(csvText);

  if (getCsvTextByteLength(normalizedCsvText) > JOB_IMPORT_MAX_FILE_BYTES) {
    throw new CsvInputError("CSV files must be 2 MB or smaller.");
  }

  if (normalizedCsvText.includes("\0"))
    throw new CsvInputError("Remove null characters and use a UTF-8 CSV.");
  const { rows: nonEmptyRows, rowNumbers } = parseCsvRows(normalizedCsvText);
  const [headerRow, ...dataRows] = nonEmptyRows;

  if (headerRow.every((value) => value.trim().length === 0)) {
    throw new CsvInputError("The CSV header row cannot be empty.");
  }

  if (dataRows.length > JOB_IMPORT_MAX_ROWS) {
    throw new CsvInputError(`CSV imports are limited to ${JOB_IMPORT_MAX_ROWS} rows.`);
  }

  const columns = buildJobImportColumns(headerRow);
  const rows = dataRows.map((row) => {
    const normalizedRow: Record<string, string> = {};

    row.forEach((value, index) => {
      if (columns[index]) normalizedRow[columns[index].key] = value;
    });

    return normalizedRow;
  });

  return {
    columns,
    rowNumbers: rowNumbers.slice(1),
    csvText: normalizedCsvText,
    rows,
  };
}
