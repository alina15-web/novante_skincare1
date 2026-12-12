// Copies the local store (data/novante.db) into the Turso database named by
// TURSO_DATABASE_URL / TURSO_AUTH_TOKEN. Run once: npm run db:migrate
// Refuses to overwrite a remote database that already holds data unless --force is given.
import dotenv from 'dotenv';
import { createDbClient, ensureSchema, readDatabase, writeDatabase } from '../server/db.js';
import { readAllProducts, upsertProducts } from '../server/products.js';

dotenv.config();

async function main() {
  const remoteUrl = process.env.TURSO_DATABASE_URL?.trim();
  if (!remoteUrl) {
    throw new Error('Set TURSO_DATABASE_URL (and TURSO_AUTH_TOKEN) in .env first.');
  }
  const force = process.argv.includes('--force');

  const local = await createDbClient('file:data/novante.db');
  const remote = await createDbClient(remoteUrl, process.env.TURSO_AUTH_TOKEN?.trim());

  const store = await readDatabase(local);
  if (!store) {
    throw new Error('Local database data/novante.db is empty or missing.');
  }

  await ensureSchema(remote);
  const existing = await readDatabase(remote);
  if (existing && !force) {
    throw new Error('The Turso database already holds data. Re-run with --force to overwrite it.');
  }

  await writeDatabase(remote, store);
  const products = await readAllProducts(local);
  await upsertProducts(remote, products);

  const media = await local.execute(
    'SELECT filename, mime_type, data, size_bytes, created_at FROM media_files'
  );
  for (const row of media.rows) {
    await remote.execute({
      sql: `INSERT INTO media_files (filename, mime_type, data, size_bytes, created_at)
            VALUES (?, ?, ?, ?, ?)
            ON CONFLICT(filename) DO UPDATE SET
              mime_type = excluded.mime_type, data = excluded.data,
              size_bytes = excluded.size_bytes, created_at = excluded.created_at`,
      args: [row.filename, row.mime_type, row.data, row.size_bytes, row.created_at],
    });
  }

  console.log(
    `Copied ${products.length} products, ${store.orders.length} orders, ` +
      `${store.reviews.length} reviews and ${media.rows.length} images to Turso.`
  );
  local.close();
  remote.close();
}

main().catch((err) => {
  console.error(err instanceof Error ? err.message : err);
  process.exit(1);
});
