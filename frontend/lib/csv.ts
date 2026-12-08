/** Reads a CSV file saved by a spreadsheet: comma or semicolon (the Indonesian default), with quoted cells. */
export function parseCsv(source: string): string[][] {
  const text = source.replace(/^﻿/, '');
  const firstLine = text.slice(0, text.search(/\r?\n|$/));
  const separator = firstLine.split(';').length > firstLine.split(',').length ? ';' : ',';
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = '';
  let quoted = false;
  for (let index = 0; index < text.length; index += 1) {
    const char = text[index];
    if (quoted) {
      if (char !== '"') cell += char;
      else if (text[index + 1] === '"') {
        cell += '"';
        index += 1;
      } else quoted = false;
    } else if (char === '"' && cell === '') quoted = true;
    else if (char === separator) {
      row.push(cell.trim());
      cell = '';
    } else if (char === '\n') {
      row.push(cell.trim());
      rows.push(row);
      row = [];
      cell = '';
    } else if (char !== '\r') cell += char;
  }
  row.push(cell.trim());
  rows.push(row);
  return rows.filter((cells) => cells.some(Boolean));
}

export interface StudentRow {
  studentNumber: string;
  fullName: string;
  birthDate?: string;
  className?: string;
}

const columns: Record<keyof StudentRow, string[]> = {
  studentNumber: ['nis'],
  fullName: ['nama', 'nama lengkap'],
  birthDate: ['tanggal_lahir', 'tanggal lahir'],
  className: ['kelas'],
};

/** Accepts dates as 2010-12-31 or 31/12/2010. */
const isoDate = (value: string) => value.replace(/^(\d{1,2})[/-](\d{1,2})[/-](\d{4})$/, (_, d, m, y) => `${y}-${m.padStart(2, '0')}-${d.padStart(2, '0')}`);

export function studentRows(source: string): StudentRow[] {
  return studentRowsOf(parseCsv(source));
}

/**
 * Students from a table whose first row names the columns, from a CSV file or an Excel sheet.
 * `dateOf` turns a date Excel stored as a day number into 2010-12-31.
 */
export function studentRowsOf(table: string[][], dateOf?: (serial: number) => string): StudentRow[] {
  const [header = [], ...lines] = table;
  const names = header.map((name) => name.trim().toLowerCase());
  const at = Object.fromEntries(
    Object.entries(columns).map(([key, accepted]) => [key, names.findIndex((name) => accepted.includes(name))]),
  ) as Record<keyof StudentRow, number>;
  if (at.studentNumber < 0 || at.fullName < 0) throw new Error('Baris pertama harus memuat kolom "nis" dan "nama".');
  const birthDate = (value: string | undefined) => {
    if (!value) return undefined;
    if (dateOf && /^\d+(\.\d+)?$/.test(value)) return dateOf(Number(value));
    return isoDate(value);
  };
  return lines.map((cells) => ({
    studentNumber: cells[at.studentNumber] ?? '',
    fullName: cells[at.fullName] ?? '',
    birthDate: birthDate(cells[at.birthDate]),
    className: cells[at.className] || undefined,
  }));
}
