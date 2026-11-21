/**
 * bank-ssw-json.mjs — hasilkan data bank SSW sebagai JSON (build-time).
 *
 * KENAPA
 * ------
 * Bank SSW 3.005 kata (311 KB sumber) dulu dibundel ke dalam `kotoba-ssw.js`.
 * Entry itu jadi 423,7 KB dan — bersama bank buku/N5/matematika — pernah
 * mendorong `kotoba.js` melewati plafon keras 600 KB. Data statis seperti ini
 * tidak butuh Postgres (compute Neon adalah kuota yang sudah pernah habis,
 * lihat `docs/DB_SPLIT_CORE_COMPUTE.md` §5 P2: "bank soal statis → JSON
 * build-time") dan tidak perlu ikut di-parse setiap cold start.
 *
 * Yang dihasilkan: satu berkas per bidang + `manifest.json`, di
 * `netlify/functions/_lib/kotoba/ssw-data/`. Direktori itu sudah tercakup
 * `included_files` di `netlify.toml` (`netlify/functions/_lib/**`), jadi
 * Netlify menyalinnya ke dalam fungsi tanpa konfigurasi tambahan.
 *
 * SUMBER KEBENARAN TETAP `_lib/kotoba/ssw.ts` — berkas ini hanya menurunkan.
 * `e2e/kotoba-bank.test.ts` membandingkan JSON dengan TS, jadi keduanya tidak
 * bisa diam-diam berbeda.
 *
 * Jalankan: node deliverables/bank-ssw-json.mjs
 * (juga: npm run kotoba:ssw:data)
 */
import { build } from 'esbuild';
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const ROOT = dirname(dirname(fileURLToPath(import.meta.url)));
const SUMBER = join(ROOT, 'netlify/functions/_lib/kotoba/ssw.ts');
const TUJUAN = join(ROOT, 'netlify/functions/_lib/kotoba/ssw-data');
const SEMENTARA = join(ROOT, 'node_modules/.cache/kotoba-ssw.mjs');

await build({
  entryPoints: [SUMBER],
  bundle: true,
  format: 'esm',
  platform: 'node',
  outfile: SEMENTARA,
  logLevel: 'silent',
});

const { BIDANG_SSW, JUMLAH_SSW } = await import(pathToFileURL(SEMENTARA).href);

mkdirSync(TUJUAN, { recursive: true });

let total = 0;
for (const b of BIDANG_SSW) {
  writeFileSync(join(TUJUAN, `${b.id}.json`), JSON.stringify(b), 'utf8');
  total += b.kata.length;
}

writeFileSync(
  join(TUJUAN, 'manifest.json'),
  JSON.stringify({
    jumlah: JUMLAH_SSW,
    bidang: BIDANG_SSW.map(({ kata, ...sisa }) => ({ ...sisa, jumlah: kata.length })),
  }),
  'utf8',
);

console.log(`[ssw-json] ${BIDANG_SSW.length} bidang · ${total} kata -> ${TUJUAN}`);
