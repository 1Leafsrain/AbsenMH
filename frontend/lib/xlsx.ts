// Reads and writes simple Excel workbooks (.xlsx) in the browser, without a library. An .xlsx file is a zip of XML
// files: writing stores them uncompressed, reading inflates them with the browser's DecompressionStream.
// Only what the app's files need: text and numbers, drop-down lists, the first sheet when reading.

export type CellValue = string | number | null | undefined;
export interface SheetSpec {
  name: string;
  rows: CellValue[][];
  /** Column widths in characters. */
  widths?: number[];
  /** Columns (from 0) kept as text, so that 00123 or 31/12/2010 is not turned into a number or a date. */
  textColumns?: number[];
  /** The first row is bold and stays in view while scrolling. */
  header?: boolean;
  /** Columns whose cells only take a value from a list kept on another sheet, against typing mistakes. */
  dropdowns?: Dropdown[];
}

export interface Dropdown {
  /** The column (from 0) that gets the list. */
  column: number;
  /** The last row (as Excel counts, from 1) with the list; it starts below the header. */
  lastRow: number;
  /** The sheet holding the choices: its first column, below its header row. */
  sheet: string;
  /** How many choices that sheet holds. With none, no list is added. */
  count: number;
  /** Shown when a cell is selected, and when a typed value is not in the list. At most 255 characters each. */
  prompt: string;
  error: string;
}

// ---- zip ----------------------------------------------------------------------------------------------

const CRC_TABLE = (() => {
  const table = new Uint32Array(256);
  for (let n = 0; n < 256; n += 1) {
    let c = n;
    for (let k = 0; k < 8; k += 1) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    table[n] = c >>> 0;
  }
  return table;
})();

function crc32(bytes: Uint8Array) {
  let crc = 0xffffffff;
  for (const byte of bytes) crc = CRC_TABLE[(crc ^ byte) & 0xff] ^ (crc >>> 8);
  return (crc ^ 0xffffffff) >>> 0;
}

/** A zip with every file stored as it is. */
function zip(files: { name: string; data: Uint8Array }[]) {
  const encoder = new TextEncoder();
  const parts: Uint8Array[] = [];
  const central: Uint8Array[] = [];
  let offset = 0;
  for (const file of files) {
    const name = encoder.encode(file.name);
    const crc = crc32(file.data);
    const local = new DataView(new ArrayBuffer(30));
    local.setUint32(0, 0x04034b50, true);
    local.setUint16(4, 20, true);
    local.setUint16(6, 0x0800, true); // names are UTF-8
    local.setUint16(8, 0, true); // stored
    local.setUint16(10, 0, true);
    local.setUint16(12, 0x21, true); // 1980-01-01
    local.setUint32(14, crc, true);
    local.setUint32(18, file.data.length, true);
    local.setUint32(22, file.data.length, true);
    local.setUint16(26, name.length, true);
    local.setUint16(28, 0, true);
    parts.push(new Uint8Array(local.buffer), name, file.data);

    const entry = new DataView(new ArrayBuffer(46));
    entry.setUint32(0, 0x02014b50, true);
    entry.setUint16(4, 20, true);
    entry.setUint16(6, 20, true);
    entry.setUint16(8, 0x0800, true);
    entry.setUint16(10, 0, true);
    entry.setUint16(12, 0, true);
    entry.setUint16(14, 0x21, true);
    entry.setUint32(16, crc, true);
    entry.setUint32(20, file.data.length, true);
    entry.setUint32(24, file.data.length, true);
    entry.setUint16(28, name.length, true);
    entry.setUint32(42, offset, true);
    central.push(new Uint8Array(entry.buffer), name);
    offset += 30 + name.length + file.data.length;
  }
  const size = central.reduce((sum, part) => sum + part.length, 0);
  const end = new DataView(new ArrayBuffer(22));
  end.setUint32(0, 0x06054b50, true);
  end.setUint16(8, files.length, true);
  end.setUint16(10, files.length, true);
  end.setUint32(12, size, true);
  end.setUint32(16, offset, true);
  return new Blob([...parts, ...central, new Uint8Array(end.buffer)] as BlobPart[], {
    type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  });
}

async function unzip(buffer: ArrayBuffer) {
  const bytes = new Uint8Array(buffer);
  const view = new DataView(buffer);
  let end = -1;
  for (let at = bytes.length - 22; at >= Math.max(0, bytes.length - 65_557); at -= 1) {
    if (view.getUint32(at, true) === 0x06054b50) {
      end = at;
      break;
    }
  }
  if (end < 0) throw new Error('Berkas ini bukan Excel (.xlsx) yang valid.');
  const count = view.getUint16(end + 10, true);
  let at = view.getUint32(end + 16, true);
  const decoder = new TextDecoder();
  const files = new Map<string, () => Promise<string>>();
  for (let index = 0; index < count; index += 1) {
    if (view.getUint32(at, true) !== 0x02014b50) throw new Error('Isi berkas Excel rusak.');
    const method = view.getUint16(at + 10, true);
    const compressed = view.getUint32(at + 20, true);
    const nameLength = view.getUint16(at + 28, true);
    const extraLength = view.getUint16(at + 30, true);
    const commentLength = view.getUint16(at + 32, true);
    const local = view.getUint32(at + 42, true);
    const name = decoder.decode(bytes.subarray(at + 46, at + 46 + nameLength));
    const start = local + 30 + view.getUint16(local + 26, true) + view.getUint16(local + 28, true);
    const data = bytes.subarray(start, start + compressed);
    files.set(name, async () => {
      if (method === 0) return decoder.decode(data);
      if (method !== 8) throw new Error('Berkas Excel memakai kompresi yang tidak dikenal.');
      const stream = new Blob([data as BlobPart]).stream().pipeThrough(new DecompressionStream('deflate-raw'));
      return decoder.decode(await new Response(stream).arrayBuffer());
    });
    at += 46 + nameLength + extraLength + commentLength;
  }
  return files;
}

// ---- XML ----------------------------------------------------------------------------------------------

const escape = (value: string) =>
  value
    // Characters XML 1.0 does not allow at all.
    .replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');

const unescape = (value: string) =>
  value
    .replace(/&#x([0-9a-f]+);/gi, (_, hex: string) => String.fromCodePoint(parseInt(hex, 16)))
    .replace(/&#(\d+);/g, (_, decimal: string) => String.fromCodePoint(Number(decimal)))
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&amp;/g, '&')
    // Excel's own escape for control characters, such as _x000D_ for a carriage return.
    .replace(/_x([0-9a-f]{4})_/gi, (_, hex: string) => String.fromCharCode(parseInt(hex, 16)));

/** Attribute of a tag, with or without a namespace prefix. */
const attribute = (tag: string, name: string) => tag.match(new RegExp(`(?:^|\\s)(?:\\w+:)?${name}="([^"]*)"`))?.[1];
/** Every piece of text inside <t> elements, skipping phonetic hints. */
const textOf = (xml: string) =>
  [...xml.replace(/<(?:\w+:)?rPh\b[\s\S]*?<\/(?:\w+:)?rPh>/g, '').matchAll(/<(?:\w+:)?t\b[^>]*>([\s\S]*?)<\/(?:\w+:)?t>/g)].map((match) => unescape(match[1])).join('');

function columnIndex(reference: string) {
  const letters = reference.match(/^[A-Z]+/i)?.[0].toUpperCase() ?? '';
  return [...letters].reduce((sum, letter) => sum * 26 + letter.charCodeAt(0) - 64, 0) - 1;
}
const columnName = (index: number): string => (index < 26 ? String.fromCharCode(65 + index) : columnName(Math.floor(index / 26) - 1) + columnName(index % 26));

// ---- writing ------------------------------------------------------------------------------------------

const sheetName = (name: string) => name.replace(/[\\/?*[\]:]/g, ' ').slice(0, 31);
/** The workbook-wide name of a dropdown's choices, such as Pilihan_1_3 for the first sheet, column D. */
const choicesName = (sheetIndex: number, column: number) => `Pilihan_${sheetIndex + 1}_${column}`;
const usable = (dropdown: Dropdown) => dropdown.count > 0;

function validationsXml(sheet: SheetSpec, sheetIndex: number) {
  const lists = (sheet.dropdowns ?? []).filter(usable);
  if (!lists.length) return '';
  const firstRow = sheet.header ? 2 : 1;
  const items = lists.map((dropdown) => {
    const column = columnName(dropdown.column);
    return (
      `<dataValidation type="list" allowBlank="1" showInputMessage="1" showErrorMessage="1" errorStyle="stop" errorTitle="Pilih dari daftar"` +
      ` error="${escape(dropdown.error.slice(0, 255))}" promptTitle="Pilih dari daftar" prompt="${escape(dropdown.prompt.slice(0, 255))}"` +
      ` sqref="${column}${firstRow}:${column}${dropdown.lastRow}"><formula1>${choicesName(sheetIndex, dropdown.column)}</formula1></dataValidation>`
    );
  });
  return `<dataValidations count="${items.length}">${items.join('')}</dataValidations>`;
}

/** Names pointing at each dropdown's choices. A name, not a reference to another sheet, works in every Excel since 2007. */
function definedNamesXml(sheets: SheetSpec[]) {
  const names = sheets.flatMap((sheet, sheetIndex) =>
    (sheet.dropdowns ?? []).filter(usable).map((dropdown) => {
      const source = sheetName(dropdown.sheet);
      if (!sheets.some((other) => sheetName(other.name) === source)) throw new Error(`Lembar "${dropdown.sheet}" tidak ada.`);
      const range = `'${source.replace(/'/g, "''")}'!$A$2:$A$${dropdown.count + 1}`;
      return `<definedName name="${choicesName(sheetIndex, dropdown.column)}">${escape(range)}</definedName>`;
    }),
  );
  return names.length ? `<definedNames>${names.join('')}</definedNames>` : '';
}

function sheetXml(sheet: SheetSpec, sheetIndex: number) {
  const text = new Set(sheet.textColumns ?? []);
  const width = Math.max(sheet.widths?.length ?? 0, ...sheet.rows.map((row) => row.length), 1);
  const columns = Array.from({ length: width }, (_, index) => {
    const style = text.has(index) ? ' style="2"' : '';
    return `<col min="${index + 1}" max="${index + 1}" width="${sheet.widths?.[index] ?? 14}" customWidth="1"${style}/>`;
  }).join('');
  const rows = sheet.rows
    .map((row, rowIndex) => {
      const cells = row
        .map((value, columnIndexValue) => {
          if (value === null || value === undefined || value === '') return '';
          const reference = `${columnName(columnIndexValue)}${rowIndex + 1}`;
          const style = sheet.header && rowIndex === 0 ? ' s="1"' : text.has(columnIndexValue) ? ' s="2"' : '';
          if (typeof value === 'number' && Number.isFinite(value) && !text.has(columnIndexValue)) return `<c r="${reference}"${style}><v>${value}</v></c>`;
          return `<c r="${reference}"${style} t="inlineStr"><is><t xml:space="preserve">${escape(String(value))}</t></is></c>`;
        })
        .join('');
      return `<row r="${rowIndex + 1}">${cells}</row>`;
    })
    .join('');
  const frozen = sheet.header
    ? '<sheetViews><sheetView workbookViewId="0"><pane ySplit="1" topLeftCell="A2" activePane="bottomLeft" state="frozen"/></sheetView></sheetViews>'
    : '';
  return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">${frozen}<cols>${columns}</cols><sheetData>${rows}</sheetData>${validationsXml(sheet, sheetIndex)}</worksheet>`;
}

const STYLES = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><fonts count="2"><font><sz val="11"/><name val="Calibri"/></font><font><b/><sz val="11"/><name val="Calibri"/></font></fonts><fills count="2"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill></fills><borders count="1"><border/></borders><cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs><cellXfs count="3"><xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/><xf numFmtId="0" fontId="1" fillId="0" borderId="0" xfId="0" applyFont="1"/><xf numFmtId="49" fontId="0" fillId="0" borderId="0" xfId="0" applyNumberFormat="1"/></cellXfs></styleSheet>`;

/** A workbook with the given sheets, ready to download. Sheet names are cut to Excel's 31 characters. */
export function workbook(sheets: SheetSpec[]) {
  const encoder = new TextEncoder();
  const names = sheets.map((sheet) => sheetName(sheet.name));
  const files = [
    {
      name: '[Content_Types].xml',
      data: `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>${sheets
        .map((_, index) => `<Override PartName="/xl/worksheets/sheet${index + 1}.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>`)
        .join('')}</Types>`,
    },
    {
      name: '_rels/.rels',
      data: `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/></Relationships>`,
    },
    {
      name: 'xl/workbook.xml',
      data: `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheets>${names
        .map((name, index) => `<sheet name="${escape(name)}" sheetId="${index + 1}" r:id="rId${index + 1}"/>`)
        .join('')}</sheets>${definedNamesXml(sheets)}</workbook>`,
    },
    {
      name: 'xl/_rels/workbook.xml.rels',
      data: `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">${sheets
        .map((_, index) => `<Relationship Id="rId${index + 1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet${index + 1}.xml"/>`)
        .join('')}<Relationship Id="rId${sheets.length + 1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/></Relationships>`,
    },
    { name: 'xl/styles.xml', data: STYLES },
    ...sheets.map((sheet, index) => ({ name: `xl/worksheets/sheet${index + 1}.xml`, data: sheetXml(sheet, index) })),
  ];
  return zip(files.map((file) => ({ name: file.name, data: encoder.encode(file.data) })));
}

export function download(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.append(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1_000);
}

// ---- reading ------------------------------------------------------------------------------------------

export interface ReadSheet {
  /** Cells as text; numbers as Excel wrote them, for example 40179 for a date. */
  rows: string[][];
  /** Dates count from 1904 instead of 1900 (old Mac workbooks). */
  date1904: boolean;
}

/** The first sheet of a workbook. */
export async function readWorkbook(file: Blob): Promise<ReadSheet> {
  const files = await unzip(await file.arrayBuffer());
  const read = (name: string) => files.get(name)?.() ?? Promise.resolve('');
  const book = await read('xl/workbook.xml');
  if (!book) throw new Error('Berkas ini bukan Excel (.xlsx) yang valid. Simpan ulang dengan format Excel Workbook (.xlsx).');
  const firstSheet = book.match(/<(?:\w+:)?sheet\b[^>]*>/)?.[0] ?? '';
  const relationId = attribute(firstSheet, 'id');
  const relations = await read('xl/_rels/workbook.xml.rels');
  const target = [...relations.matchAll(/<(?:\w+:)?Relationship\b[^>]*>/g)].map((match) => match[0]).find((tag) => attribute(tag, 'Id') === relationId);
  const targetPath = target ? attribute(target, 'Target') ?? '' : '';
  const sheetPath = targetPath.startsWith('/') ? targetPath.slice(1) : `xl/${targetPath.replace(/^\.\//, '')}`;
  const sheet = await read(targetPath ? sheetPath : 'xl/worksheets/sheet1.xml');
  if (!sheet) throw new Error('Lembar pertama berkas Excel tidak ditemukan.');
  const shared = [...(await read('xl/sharedStrings.xml')).matchAll(/<(?:\w+:)?si\b[^>]*>([\s\S]*?)<\/(?:\w+:)?si>/g)].map((match) => textOf(match[1]));

  const rows: string[][] = [];
  for (const rowMatch of sheet.matchAll(/<(?:\w+:)?row\b([^>]*?)(?:\/>|>([\s\S]*?)<\/(?:\w+:)?row>)/g)) {
    const rowNumber = Number(attribute(rowMatch[1], 'r')) || rows.length + 1;
    const cells: string[] = [];
    let next = 0;
    for (const cellMatch of (rowMatch[2] ?? '').matchAll(/<(?:\w+:)?c\b([^>]*?)(?:\/>|>([\s\S]*?)<\/(?:\w+:)?c>)/g)) {
      const reference = attribute(cellMatch[1], 'r');
      const column = reference ? columnIndex(reference) : next;
      next = column + 1;
      const type = attribute(cellMatch[1], 't');
      const inner = cellMatch[2] ?? '';
      const raw = inner.match(/<(?:\w+:)?v\b[^>]*>([\s\S]*?)<\/(?:\w+:)?v>/)?.[1];
      let value = '';
      if (type === 's') value = shared[Number(raw)] ?? '';
      else if (type === 'inlineStr') value = textOf(inner);
      else if (type === 'b') value = raw === '1' ? 'TRUE' : 'FALSE';
      else if (raw !== undefined) value = unescape(raw);
      cells[column] = value.trim();
    }
    rows[rowNumber - 1] = Array.from(cells, (cell) => cell ?? '');
  }
  const filled = Array.from(rows, (row) => row ?? []).filter((row) => row.some(Boolean));
  return { rows: filled, date1904: /<(?:\w+:)?workbookPr\b[^>]*date1904="(?:1|true)"/.test(book) };
}

/** A date Excel stored as a day number, as 2010-12-31. */
export function excelDate(serial: number, date1904 = false) {
  const days = date1904 ? serial + 1462 : serial;
  const time = Date.UTC(1899, 11, 30) + Math.round(days * 86_400) * 1_000;
  return new Date(time).toISOString().slice(0, 10);
}
