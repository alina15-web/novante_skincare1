// Export / apply en+ko translations of the store's localized text fields.
//   npm run i18n:export -- out.json   writes every localized field (ru, kg, en, ko) by record id
//   npm run i18n:apply  -- in.json    merges the en/ko values from the file into the database
// Uses TURSO_DATABASE_URL when set, otherwise the local data/novante.db.
import fs from 'node:fs';
import dotenv from 'dotenv';
import { createDbClient, ensureSchema, readDatabase, writeDatabase, type StoreDatabase } from '../server/db.js';
import { readAllProducts, upsertProducts } from '../server/products.js';
import type { LocalizedText, Product } from '../src/types/store.js';

dotenv.config();

type Section = 'brands' | 'categories' | 'products' | 'branches' | 'banners';
type Fields = Record<string, Partial<LocalizedText>>;
type TranslationFile = Partial<Record<Section, Record<string, Fields>>>;

const LOCALIZED: Record<Section, string[]> = {
  brands: ['description'],
  categories: ['name', 'description'],
  products: ['name', 'description', 'howToUse'],
  branches: ['name', 'mallOrLandmark', 'streetAddress', 'city', 'hours'],
  banners: ['title', 'subtitle', 'ctaText'],
};

async function open() {
  const url = process.env.TURSO_DATABASE_URL?.trim() || 'file:data/novante.db';
  const client = await createDbClient(url, process.env.TURSO_AUTH_TOKEN?.trim());
  await ensureSchema(client);
  const store = await readDatabase(client);
  if (!store) throw new Error('The database is empty.');
  const db = { ...store, products: await readAllProducts(client) };
  return { client, db };
}

function recordsOf(
  db: StoreDatabase & { products: Product[] },
  section: Section
): Array<{ id: string } & Record<string, unknown>> {
  return db[section] as unknown as Array<{ id: string } & Record<string, unknown>>;
}

async function exportFile(file: string) {
  const { client, db } = await open();
  const out: TranslationFile = {};
  for (const section of Object.keys(LOCALIZED) as Section[]) {
    out[section] = {};
    for (const rec of recordsOf(db, section)) {
      const fields: Fields = {};
      for (const f of LOCALIZED[section]) {
        if (rec[f]) fields[f] = rec[f] as Partial<LocalizedText>;
      }
      out[section]![rec.id] = fields;
    }
  }
  fs.writeFileSync(file, JSON.stringify(out, null, 2));
  console.log(`Exported to ${file}`);
  client.close();
}

async function applyFile(file: string) {
  const { client, db } = await open();
  const input = JSON.parse(fs.readFileSync(file, 'utf8')) as TranslationFile;
  let updated = 0;
  let missing = 0;
  for (const section of Object.keys(LOCALIZED) as Section[]) {
    for (const [id, fields] of Object.entries(input[section] || {})) {
      const rec = recordsOf(db, section).find((r) => r.id === id);
      if (!rec) {
        missing++;
        continue;
      }
      for (const [f, text] of Object.entries(fields)) {
        if (!LOCALIZED[section].includes(f) || !rec[f]) continue;
        const current = rec[f] as LocalizedText;
        const next: LocalizedText = { ...current };
        if (text.en?.trim()) next.en = text.en.trim();
        if (text.ko?.trim()) next.ko = text.ko.trim();
        if (next.en !== current.en || next.ko !== current.ko) {
          rec[f] = next;
          updated++;
        }
      }
    }
  }
  const { products, ...store } = db;
  await writeDatabase(client, store);
  await upsertProducts(client, products);
  console.log(`Updated ${updated} fields${missing ? `; ${missing} ids not found (skipped)` : ''}.`);
  client.close();
}

const [mode, file] = process.argv.slice(2);
if (!file || (mode !== 'export' && mode !== 'apply')) {
  console.error('Usage: tsx scripts/translations.ts export|apply <file.json>');
  process.exit(1);
}
(mode === 'export' ? exportFile(file) : applyFile(file)).catch((err) => {
  console.error(err instanceof Error ? err.message : err);
  process.exit(1);
});
