/**
 * csp-probe.mjs — daftar PELANGGARAN CSP yang benar-benar terjadi.
 *
 * Situs produksi mengirim `Content-Security-Policy-Report-Only`, jadi browser
 * TIDAK memblokir apa pun tetapi mencatat setiap pelanggaran ke konsol dengan
 * awalan "[Report Only]". Skrip ini membuka rute-rute yang memakai sumber
 * pihak ketiga (peta Google di beranda, pratinjau Drive di modal dokumen) lalu
 * mengumpulkan baris-baris itu — supaya kebijakan yang akan DIPAKSAKAN disusun
 * dari daftar terukur, bukan dari tebakan.
 *
 * Pakai:
 *   node deliverables/csp-probe.mjs                       # produksi (report-only)
 *   node deliverables/csp-probe.mjs http://localhost:4321 # build lokal
 *   CSP_ENFORCE="<policy>" node deliverables/csp-probe.mjs http://localhost:4321
 *     → menyuntikkan policy itu sebagai header YANG MENEGAKKAN pada setiap
 *       respons, lalu melaporkan pelanggaran yang tersisa. Inilah uji "apakah
 *       kebijakan ini mematikan halaman", bukan sekadar "apakah headernya ada".
 *
 * Exit 1 bila ada pelanggaran — skrip ini gerbang, bukan laporan.
 */
import { chromium } from 'playwright';

const BASE = process.argv[2] || 'https://amanahsakura.netlify.app';
const ENFORCE = process.env.CSP_ENFORCE || '';

const ROUTES = ['/', '/public/', '/loker/', '/ai-cv/', '/apply/', '/wawancara/', '/kotoba/', '/arcade/'];

const browser = await chromium.launch();
const violations = [];

for (const route of ROUTES) {
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 900 }, locale: 'id-ID' });
  const page = await ctx.newPage();

  if (ENFORCE) {
    await page.route('**/*', async (r) => {
      // HANYA respons situs ini yang diberi header. `page.route('**/*')` juga
      // menangkap permintaan DI DALAM iframe peta; menyuntikkan policy ke
      // dokumen google.com membuat Google memblokir skripnya sendiri dan
      // pelanggaran itu terbaca seolah-olah milik kita (terukur 2026-12-09:
      // dua "pelanggaran" palsu dari maps.gstatic.com).
      if (!r.request().url().startsWith(BASE)) return r.continue();
      const res = await r.fetch();
      const headers = { ...res.headers(), 'content-security-policy': ENFORCE };
      await r.fulfill({ response: res, headers });
    });
  }

  page.on('console', (m) => {
    const text = m.text();
    if (/content security policy|refused to (load|frame|connect|apply)/i.test(text)) {
      violations.push({ route, text: text.slice(0, 400) });
    }
  });
  page.on('pageerror', (e) => {
    violations.push({ route, text: 'pageerror: ' + String(e).slice(0, 300) });
  });

  try {
    await page.goto(BASE + route, { waitUntil: 'networkidle', timeout: 45_000 });
    // Peta di beranda `loading="lazy"`: hanya dimuat saat hampir terlihat.
    await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight));
    await page.waitForTimeout(2500);
  } catch (err) {
    violations.push({ route, text: 'navigation: ' + String(err).slice(0, 200) });
  }

  await ctx.close();
}

await browser.close();

if (!violations.length) {
  console.log(`[csp] bersih — 0 pelanggaran pada ${ROUTES.length} rute${ENFORCE ? ' (policy DIPAKSAKAN)' : ''}`);
  process.exit(0);
}

console.log(`[csp] ${violations.length} pelanggaran:`);
for (const v of violations) console.log(`  ${v.route}  ${v.text}`);
process.exit(1);
