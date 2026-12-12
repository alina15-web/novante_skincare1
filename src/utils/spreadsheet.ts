// Spreadsheet helpers for the admin product import / export (browser side).
// Column headers may be in Russian, Kyrgyz-friendly Russian or English; they are mapped to
// the canonical field names that the server expects (server/productImport.ts).

export const IMPORT_COLUMNS = [
  'sku',
  'name_ru',
  'name_kg',
  'name_en',
  'name_ko',
  'brand',
  'categories',
  'price',
  'old_price',
  'stock',
  'volume',
  'image_url',
  'description_ru',
  'description_kg',
  'description_en',
  'description_ko',
  'how_to_use_ru',
  'how_to_use_kg',
  'ingredients',
  'published',
  'is_new',
  'is_bestseller',
  'is_luxury',
  'skin_types',
] as const;
export type ImportColumn = (typeof IMPORT_COLUMNS)[number];

/** Russian headers used in the template (and accepted on import). */
export const COLUMN_TITLES_RU: Record<ImportColumn, string> = {
  sku: 'Артикул',
  name_ru: 'Название RU',
  name_kg: 'Название KG',
  name_en: 'Название EN',
  name_ko: 'Название KO',
  brand: 'Бренд',
  categories: 'Категории',
  price: 'Цена',
  old_price: 'Старая цена',
  stock: 'Остаток',
  volume: 'Объём',
  image_url: 'Фото (ссылка)',
  description_ru: 'Описание RU',
  description_kg: 'Описание KG',
  description_en: 'Описание EN',
  description_ko: 'Описание KO',
  how_to_use_ru: 'Применение RU',
  how_to_use_kg: 'Применение KG',
  ingredients: 'Состав',
  published: 'На сайте',
  is_new: 'Новинка',
  is_bestseller: 'Хит',
  is_luxury: 'Люкс',
  skin_types: 'Типы кожи',
};

const ALIASES: Record<ImportColumn, string[]> = {
  sku: ['артикул', 'код', 'код товара', 'sku', 'article', 'vendor code', 'штрихкод', 'barcode'],
  name_ru: ['название', 'название ru', 'наименование', 'товар', 'name', 'name ru', 'title'],
  name_kg: ['название kg', 'название кг', 'аталышы', 'name kg'],
  name_en: ['название en', 'name en', 'english name'],
  name_ko: ['название ko', 'name ko', 'korean name'],
  brand: ['бренд', 'марка', 'производитель', 'brand', 'manufacturer'],
  categories: ['категории', 'категория', 'раздел', 'группа', 'categories', 'category'],
  price: ['цена', 'цена сом', 'цена, сом', 'розничная цена', 'стоимость', 'price', 'price kgs'],
  old_price: ['старая цена', 'цена до скидки', 'old price', 'compare at price'],
  stock: ['остаток', 'количество', 'кол-во', 'наличие', 'stock', 'qty', 'quantity'],
  volume: ['объём', 'объем', 'вес', 'volume', 'size'],
  image_url: ['фото', 'фото (ссылка)', 'изображение', 'картинка', 'ссылка на фото', 'image', 'image url', 'photo'],
  description_ru: ['описание', 'описание ru', 'description', 'description ru'],
  description_kg: ['описание kg', 'description kg'],
  description_en: ['описание en', 'description en'],
  description_ko: ['описание ko', 'description ko'],
  how_to_use_ru: ['применение', 'применение ru', 'способ применения', 'how to use'],
  how_to_use_kg: ['применение kg', 'колдонуу'],
  ingredients: ['состав', 'ingredients', 'inci'],
  published: ['на сайте', 'опубликован', 'показывать', 'published', 'active', 'активен'],
  is_new: ['новинка', 'new', 'is new'],
  is_bestseller: ['хит', 'хит продаж', 'бестселлер', 'bestseller'],
  is_luxury: ['люкс', 'премиум', 'luxury', 'premium'],
  skin_types: ['типы кожи', 'тип кожи', 'skin types', 'skin type'],
};

const norm = (s: string) =>
  s
    .toLowerCase()
    .replace(/ё/g, 'е')
    .replace(/[_.:*()]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();

const LOOKUP = new Map<string, ImportColumn>();
for (const col of IMPORT_COLUMNS) {
  LOOKUP.set(norm(col), col);
  LOOKUP.set(norm(COLUMN_TITLES_RU[col]), col);
  for (const a of ALIASES[col]) LOOKUP.set(norm(a), col);
}

/** Header cell → canonical column, or null if it is not recognised. */
export function matchColumn(header: string): ImportColumn | null {
  return LOOKUP.get(norm(header)) ?? null;
}

export interface ParsedSheet {
  headers: string[];
  /** Data rows (header excluded), every cell as a string. */
  rows: string[][];
  /** 1-based row number of the header in the file. */
  headerRow: number;
}

function cellToString(v: unknown): string {
  if (v === null || v === undefined) return '';
  if (v instanceof Date) return v.toISOString().slice(0, 10);
  if (typeof v === 'boolean') return v ? '1' : '0';
  return String(v).trim();
}

/** Finds the header row: the first of the first 10 rows that names an "SKU" column. */
function splitHeader(table: string[][]): ParsedSheet {
  const idx = table.slice(0, 10).findIndex((r) => r.some((c) => matchColumn(c) === 'sku'));
  const h = idx === -1 ? 0 : idx;
  // Blank lines are kept until mapRows so that row numbers match the file.
  return {
    headers: (table[h] || []).map((c) => c.trim()),
    rows: table.slice(h + 1),
    headerRow: h + 1,
  };
}

/** Reads .xlsx / .csv / .txt (CSV with , ; or tab, UTF-8 or Windows-1251). */
export async function readSpreadsheet(file: File): Promise<ParsedSheet> {
  const name = file.name.toLowerCase();
  if (name.endsWith('.xlsx')) {
    const { readSheet } = await import('read-excel-file/browser');
    const data = await readSheet(file);
    return splitHeader(data.map((row) => row.map(cellToString)));
  }
  if (name.endsWith('.xls')) {
    throw new Error('Старый формат .xls не поддерживается: сохраните файл в Excel как .xlsx или CSV.');
  }
  const buf = await file.arrayBuffer();
  let text = new TextDecoder('utf-8').decode(buf);
  // Excel in Russian Windows saves CSV in Windows-1251: undecodable bytes become U+FFFD.
  if (text.includes('�')) text = new TextDecoder('windows-1251').decode(buf);
  const Papa = (await import('papaparse')).default;
  const parsed = Papa.parse<string[]>(text.replace(/^﻿/, ''), { skipEmptyLines: true });
  return splitHeader(parsed.data.map((row) => row.map(cellToString)));
}

export interface MappedRows {
  /** Column index → field (null = ignored column). */
  mapping: Array<ImportColumn | null>;
  rows: Array<{ row: number; fields: Partial<Record<ImportColumn, string>> }>;
  unknownHeaders: string[];
}

/** Rows as {field: value}; empty cells are left out (they mean "don't change"). */
export function mapRows(sheet: ParsedSheet): MappedRows {
  const used = new Set<ImportColumn>();
  const mapping = sheet.headers.map((h) => {
    const col = matchColumn(h);
    if (!col || used.has(col)) return null;
    used.add(col);
    return col;
  });
  const rows = sheet.rows
    .map((cells, i) => {
      const fields: Partial<Record<ImportColumn, string>> = {};
      mapping.forEach((col, c) => {
        const v = (cells[c] ?? '').trim();
        if (col && v !== '') fields[col] = v;
      });
      return { row: sheet.headerRow + 1 + i, fields };
    })
    .filter((r) => Object.keys(r.fields).length > 0);
  return {
    mapping,
    rows,
    unknownHeaders: sheet.headers.filter((h, i) => h && mapping[i] === null),
  };
}

/** CSV that Excel opens correctly in Russian locale: UTF-8 BOM, ";" separator, CRLF. */
export function toCsv(headers: string[], rows: string[][]): string {
  const cell = (v: string) => (/[";\r\n]/.test(v) ? `"${v.replace(/"/g, '""')}"` : v);
  return '﻿' + [headers, ...rows].map((r) => r.map((v) => cell(v ?? '')).join(';')).join('\r\n');
}

export function downloadText(filename: string, content: string, type = 'text/csv;charset=utf-8') {
  const url = URL.createObjectURL(new Blob([content], { type }));
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
