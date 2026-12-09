/**
 * pwa-screenshots.mjs — tangkapan layar ASLI untuk `manifest.webmanifest`.
 *
 * Kenapa di `deliverables/`: indexer hanya menghitung ts/tsx/astro/js/mjs/cjs di
 * luar `deliverables/`, jadi alat bukti sekali pakai tidak menggeser counter
 * beku. Skrip ini TIDAK dipanggil build; ia dijalankan manual saat manifest
 * berubah.
 *
 * Kenapa dari SITUS, bukan dari `dist/` lokal: halaman `/loker` mengambil daftar
 * lowongan dari API, dan server statis lokal tidak punya `/.netlify/functions/`.
 * Tangkapan dari dist akan menampilkan tabel kosong — bukan aplikasi yang
 * dipasang orang.
 *
 * Ukuran HARUS sama dengan `sizes` di manifest; Chrome menolak (dan diam-diam
 * tidak menampilkan) screenshot yang ukurannya tidak cocok.
 *
 * Pakai: node deliverables/pwa-screenshots.mjs [url-situs]
 */
import { chromium } from 'playwright';
import { mkdirSync } from 'node:fs';

const SITE = process.argv[2] || 'https://amanahsakura.netlify.app';
const OUT = 'public/screenshots';

const SHOTS = [
  { file: 'home-wide.png', path: '/', w: 1280, h: 720 },
  { file: 'loker-wide.png', path: '/loker/', w: 1280, h: 720 },
  { file: 'home-narrow.png', path: '/', w: 540, h: 720 },
];

mkdirSync(OUT, { recursive: true });

const browser = await chromium.launch();
try {
  for (const s of SHOTS) {
    const ctx = await browser.newContext({
      viewport: { width: s.w, height: s.h },
      deviceScaleFactor: 1,
      locale: 'id-ID',
      colorScheme: 'dark',
    });
    const page = await ctx.newPage();
    await page.goto(SITE + s.path, { waitUntil: 'networkidle', timeout: 60_000 });
    // Data lowongan datang setelah paint pertama; beri waktu satu putaran.
    await page.waitForTimeout(1500);
    await page.screenshot({ path: `${OUT}/${s.file}`, animations: 'disabled' });
    console.log(`[shot] ${s.file} ← ${s.path} @ ${s.w}x${s.h}`);
    await ctx.close();
  }
} finally {
  await browser.close();
}
