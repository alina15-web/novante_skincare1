import React, { useRef, useState } from 'react';
import { Download, FileSpreadsheet, Upload } from 'lucide-react';
import {
  COLUMN_TITLES_RU,
  IMPORT_COLUMNS,
  downloadText,
  mapRows,
  readSpreadsheet,
  toCsv,
  type ImportColumn,
  type MappedRows,
} from '../utils/spreadsheet';

const CHUNK = 500;

interface ImportTotals {
  created: number;
  updated: number;
  skipped: number;
  errors: Array<{ row: number; message: string }>;
  createdBrands: string[];
  createdCategories: string[];
}

const EMPTY: ImportTotals = {
  created: 0,
  updated: 0,
  skipped: 0,
  errors: [],
  createdBrands: [],
  createdCategories: [],
};

/**
 * Bulk import / update of products from Excel (.xlsx) or CSV, and export of the whole catalog.
 * The file is parsed in the browser and sent in chunks of 500 rows, so 15 000+ rows work
 * within serverless request limits; the SKU decides between "update" and "create".
 */
export function ProductImportPanel({ onDone }: { onDone: () => void | Promise<void> }) {
  const fileRef = useRef<HTMLInputElement | null>(null);
  const [fileName, setFileName] = useState('');
  const [parsed, setParsed] = useState<MappedRows | null>(null);
  const [parseError, setParseError] = useState<string | null>(null);
  const [createMissing, setCreateMissing] = useState(true);
  const [progress, setProgress] = useState<{ done: number; total: number } | null>(null);
  const [totals, setTotals] = useState<ImportTotals | null>(null);
  const [fatal, setFatal] = useState<string | null>(null);
  const [exporting, setExporting] = useState<string | null>(null);
  const running = progress !== null && progress.done < progress.total && !fatal;

  // The admin session travels in an HttpOnly cookie, sent automatically.
  const auth = {};

  const downloadTemplate = () => {
    const headers = IMPORT_COLUMNS.map((c) => COLUMN_TITLES_RU[c]);
    const example: Partial<Record<ImportColumn, string>>[] = [
      {
        sku: 'VR-001',
        name_ru: 'Сыворотка с ниацинамидом',
        name_kg: 'Ниацинамид сыворотка',
        brand: 'VERANUM',
        categories: 'Уход за лицом, Сыворотки',
        price: '2450',
        old_price: '2900',
        stock: '12',
        volume: '30 мл',
        image_url: 'https://example.com/photo.jpg',
        description_ru: 'Выравнивает тон кожи.',
        published: 'да',
        is_new: 'да',
      },
      { sku: 'VR-002', price: '1990', stock: '5' },
    ];
    downloadText(
      'novante-shablon-tovarov.csv',
      toCsv(headers, example.map((r) => IMPORT_COLUMNS.map((c) => r[c] || '')))
    );
  };

  const exportAll = async () => {
    setExporting('0%');
    try {
      const rows: string[][] = [];
      let page = 1;
      let pages = 1;
      do {
        const res = await fetch(`/api/admin/products/export?page=${page}`, { headers: auth });
        if (!res.ok) throw new Error('Не удалось выгрузить товары.');
        const data = (await res.json()) as { rows: Record<ImportColumn, string>[]; pages: number };
        pages = data.pages;
        rows.push(...data.rows.map((r) => IMPORT_COLUMNS.map((c) => r[c] ?? '')));
        setExporting(`${Math.round((page / pages) * 100)}%`);
        page++;
      } while (page <= pages);
      const date = new Date().toISOString().slice(0, 10);
      downloadText(`novante-tovary-${date}.csv`, toCsv(IMPORT_COLUMNS.map((c) => COLUMN_TITLES_RU[c]), rows));
    } catch (err) {
      setFatal(err instanceof Error ? err.message : String(err));
    } finally {
      setExporting(null);
    }
  };

  const pickFile = async (file: File) => {
    setParsed(null);
    setParseError(null);
    setTotals(null);
    setFatal(null);
    setProgress(null);
    setFileName(file.name);
    try {
      const sheet = await readSpreadsheet(file);
      const mapped = mapRows(sheet);
      if (!mapped.mapping.includes('sku')) {
        throw new Error(
          'Не найдена колонка «Артикул» (SKU). Она нужна, чтобы понять, какой товар обновить. Скачайте шаблон, чтобы увидеть названия колонок.'
        );
      }
      if (mapped.rows.length === 0) throw new Error('В файле нет строк с товарами.');
      setParsed(mapped);
    } catch (err) {
      setParseError(err instanceof Error ? err.message : String(err));
    }
  };

  const runImport = async () => {
    if (!parsed) return;
    const acc: ImportTotals = { ...EMPTY, errors: [], createdBrands: [], createdCategories: [] };
    setTotals(acc);
    setFatal(null);
    setProgress({ done: 0, total: parsed.rows.length });
    try {
      for (let i = 0; i < parsed.rows.length; i += CHUNK) {
        const chunk = parsed.rows.slice(i, i + CHUNK);
        const send = () =>
          fetch('/api/admin/products/import', {
            method: 'POST',
            headers: { ...auth, 'Content-Type': 'application/json' },
            body: JSON.stringify({ rows: chunk, createMissing }),
          });
        // One retry for a network or server hiccup; re-sending is safe (keyed by SKU).
        let res: Response;
        try {
          res = await send();
          if (res.status >= 500) throw new Error(String(res.status));
        } catch {
          await new Promise((r) => setTimeout(r, 1500));
          res = await send();
        }
        const data = (await res.json().catch(() => ({}))) as Partial<ImportTotals> & { error?: string };
        if (!res.ok) throw new Error(data.error || `Ошибка сервера (${res.status}) на строках ${chunk[0].row}–${chunk[chunk.length - 1].row}.`);
        acc.created += data.created || 0;
        acc.updated += data.updated || 0;
        acc.skipped += data.skipped || 0;
        acc.errors.push(...(data.errors || []));
        acc.createdBrands.push(...(data.createdBrands || []));
        acc.createdCategories.push(...(data.createdCategories || []));
        setTotals({ ...acc });
        setProgress({ done: Math.min(i + CHUNK, parsed.rows.length), total: parsed.rows.length });
      }
      await onDone();
    } catch (err) {
      setFatal(
        `${err instanceof Error ? err.message : String(err)} Уже загруженные строки сохранены — можно запустить импорт того же файла ещё раз.`
      );
    }
  };

  const recognized = parsed
    ? parsed.mapping.filter((c): c is ImportColumn => c !== null).map((c) => COLUMN_TITLES_RU[c])
    : [];
  const pct = progress ? Math.round((progress.done / Math.max(1, progress.total)) * 100) : 0;
  const btn =
    'inline-flex items-center gap-1.5 border border-[#064B40]/30 bg-white px-3 py-2 text-xs font-semibold text-[#064B40] hover:bg-[#F5F6F4] disabled:opacity-50';

  return (
    <section className="border border-[#064B40]/15 bg-white p-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="flex items-center gap-2 font-editorial text-xl font-medium text-[#052F29]">
            <FileSpreadsheet className="h-5 w-5 text-[#064B40]" />
            Импорт товаров из Excel / CSV
          </h2>
          <p className="mt-1 max-w-xl text-xs leading-relaxed text-[#052F29]/70">
            Ключ — артикул: если товар с таким артикулом уже есть, обновятся только заполненные ячейки
            (например, только цена и остаток); новый артикул — новый товар (нужны название и цена).
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <button type="button" onClick={downloadTemplate} className={btn}>
            <Download className="h-3.5 w-3.5" />
            Шаблон
          </button>
          <button type="button" onClick={() => void exportAll()} disabled={Boolean(exporting)} className={btn}>
            <Download className="h-3.5 w-3.5" />
            {exporting ? `Выгрузка… ${exporting}` : 'Выгрузить все товары'}
          </button>
          <button
            type="button"
            onClick={() => fileRef.current?.click()}
            disabled={running}
            className="inline-flex items-center gap-1.5 bg-[#064B40] px-3 py-2 text-xs font-semibold text-white hover:bg-[#05382F] disabled:opacity-50"
          >
            <Upload className="h-3.5 w-3.5" />
            Загрузить файл
          </button>
          <input
            ref={fileRef}
            type="file"
            accept=".xlsx,.csv,.txt,text/csv,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
            className="hidden"
            onChange={(e) => {
              const f = e.target.files?.[0];
              e.target.value = '';
              if (f) void pickFile(f);
            }}
          />
        </div>
      </div>

      {parseError && (
        <p className="mt-4 border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-800">
          {fileName}: {parseError}
        </p>
      )}

      {parsed && (
        <div className="mt-4 space-y-3 border-t border-[#064B40]/10 pt-4 text-xs text-[#052F29]">
          <p>
            <b>{fileName}</b>: строк с товарами — <b>{parsed.rows.length.toLocaleString('ru-RU')}</b>.
          </p>
          <p>
            Распознаны колонки: <span className="text-[#064B40]">{recognized.join(', ')}</span>
          </p>
          {parsed.unknownHeaders.length > 0 && (
            <p className="text-amber-800">
              Пропущены (неизвестные названия): {parsed.unknownHeaders.join(', ')}
            </p>
          )}
          <label className="flex items-center gap-2">
            <input
              type="checkbox"
              checked={createMissing}
              onChange={(e) => setCreateMissing(e.target.checked)}
              className="accent-[#064B40]"
              disabled={running}
            />
            Создавать новые бренды и категории, если их ещё нет
          </label>
          {!progress && (
            <button
              type="button"
              onClick={() => void runImport()}
              className="bg-[#064B40] px-4 py-2.5 text-xs font-semibold uppercase tracking-wider text-white hover:bg-[#05382F]"
            >
              Импортировать {parsed.rows.length.toLocaleString('ru-RU')} строк
            </button>
          )}
        </div>
      )}

      {progress && (
        <div className="mt-4 space-y-2 text-xs text-[#052F29]">
          <div
            className="h-2 w-full bg-[#E9EFEA]"
            role="progressbar"
            aria-valuenow={pct}
            aria-valuemin={0}
            aria-valuemax={100}
          >
            <div className="h-2 bg-[#064B40] transition-all" style={{ width: `${pct}%` }} />
          </div>
          <p className="tabular-nums">
            {progress.done.toLocaleString('ru-RU')} из {progress.total.toLocaleString('ru-RU')} ({pct}%)
            {totals &&
              ` · создано ${totals.created}, обновлено ${totals.updated}, пропущено ${totals.skipped}`}
          </p>
          {!running && !fatal && <p className="font-semibold text-[#064B40]">Импорт завершён.</p>}
          {totals && totals.createdBrands.length > 0 && (
            <p>Новые бренды: {Array.from(new Set(totals.createdBrands)).join(', ')}</p>
          )}
          {totals && totals.createdCategories.length > 0 && (
            <p>Новые категории: {Array.from(new Set(totals.createdCategories)).join(', ')}</p>
          )}
        </div>
      )}

      {fatal && <p className="mt-3 border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-800">{fatal}</p>}

      {totals && totals.errors.length > 0 && (
        <div className="mt-3 border border-amber-200 bg-amber-50 p-3 text-xs text-amber-900">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <b>Строки с ошибками: {totals.errors.length}</b>
            <button
              type="button"
              className="underline"
              onClick={() =>
                downloadText(
                  'oshibki-importa.csv',
                  toCsv(['Строка', 'Ошибка'], totals.errors.map((e) => [String(e.row), e.message]))
                )
              }
            >
              Скачать список
            </button>
          </div>
          <ul className="mt-2 max-h-40 space-y-0.5 overflow-y-auto">
            {totals.errors.slice(0, 50).map((e) => (
              <li key={`${e.row}-${e.message}`}>
                Строка {e.row}: {e.message}
              </li>
            ))}
          </ul>
        </div>
      )}
    </section>
  );
}
