// ==========================================
// TESTS: PWA offline behaviour (#18) — the built service worker
//
// Why this test exists
//   The SW was previously believed "done" because a manifest existed and the
//   precache list was long (63 URLs). Reading that list is not proof of offline
//   behaviour: what matters is whether the URL keys stored in the cache MATCH
//   the URL the browser actually requests when the user navigates offline.
//
//   The real gap found here: `build-sw-manifest.mjs` collects HTML entry points
//   as `/apply/index.html`, but the app links to `/apply` (no trailing slash)
//   and Netlify 301-redirects that to `/apply/`. The SW's navigation fallback
//   does `cache.match(url.pathname)` — i.e. `cache.match('/apply/')` — which is
//   a MISS, so it serves `/index.html`, the public landing page. Offline, the
//   user taps "AI CV" and lands on the homepage with no explanation.
//
//   This file asserts against `dist/sw.js` — the artifact Netlify actually
//   serves — not the source or the manifest generator. If `dist/` is absent the
//   suite is skipped rather than silently passing (see the guard below).
// ==========================================
import { describe, it, expect, vi } from 'vitest';
import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';

const SW_PATH = join(process.cwd(), 'dist', 'sw.js');
const DIST = join(process.cwd(), 'dist');
const hasBuild = existsSync(SW_PATH);

/** Pull the generated PRECACHE array out of the built SW. */
function readPrecache(): string[] {
  const src = readFileSync(SW_PATH, 'utf8');
  const m = src.match(/\/\/ PRECACHE_START\r?\n([\s\S]*?)\r?\n\/\/ PRECACHE_END/);
  if (!m) throw new Error('PRECACHE markers not found in dist/sw.js');
  return [...m[1].matchAll(/"([^"]+)"/g)].map((x) => x[1]);
}

/** Every route the app can be navigated to, as served by Netlify. */
function distRoutes(): string[] {
  const routes: string[] = [];
  for (const name of readdirSync(DIST)) {
    const full = join(DIST, name);
    if (!statSync(full).isDirectory()) continue;
    // `godot/` adalah mini-app terpisah (engine 38 MB, diunduh lewat tombol),
    // bukan rute aplikasi. Ia sengaja TIDAK masuk precache install; lihat
    // `build-sw-manifest.mjs` dan tes "engine Godot punya bucket sendiri".
    if (name.startsWith('_') || name === 'icons' || name === 'godot') continue;
    if (existsSync(join(full, 'index.html'))) routes.push('/' + name + '/');
  }
  return routes.sort();
}

describe.skipIf(!hasBuild)('built service worker — offline navigation (#18)', () => {
  it('the PRECACHE block is machine-generated and non-trivial', () => {
    const pre = readPrecache();
    expect(pre.length).toBeGreaterThan(50);
    expect(pre).toContain('/');
  });

  it('precaches the icon sprite — every page renders through it', () => {
    // Measured 2026-10-23. The sprite used to be INLINED into every page, so it
    // was offline-safe for free. It is now `/icons/sprite.svg`, fetched by
    // `<use href="/icons/sprite.svg#…">` — and a URL at `dist/` root is invisible
    // to the `_astro` sweep that builds this list. Offline, a fresh install then
    // rendered every icon blank: no error, no 404, 154 empty squares.
    //
    // The two assertions belong together. "Not inlined" alone would be satisfied
    // by simply deleting the sprite; "precached" alone would be satisfied by
    // shipping both copies. Only the pair means "renders offline, once".
    const pre = readPrecache();
    expect(pre).toContain('/icons/sprite.svg');
    expect(existsSync(join(DIST, 'icons', 'sprite.svg'))).toBe(true);

    const index = readFileSync(join(DIST, 'index.html'), 'utf8');
    expect(index).not.toContain('<symbol id="fas-');
  });

  it('every directory route is cached under the URL the browser requests', () => {
    // THE regression this test exists for. A route present only as
    // `/x/index.html` cannot satisfy a navigation to `/x/`.
    const pre = readPrecache();
    const missing = distRoutes().filter((r) => !pre.includes(r));
    expect(missing).toEqual([]);
  });

  it('every directory route is also cached with a trailing slash AND without', () => {
    // The app links to `/apply` (no slash) which Netlify redirects to `/apply/`.
    // Caching only one form leaves the other to the network — which is exactly
    // what is unavailable offline.
    const pre = readPrecache();
    const gaps: string[] = [];
    for (const r of distRoutes()) {
      const bare = r.replace(/\/$/, '');
      if (!pre.includes(r)) gaps.push(r);
      if (bare && !pre.includes(bare)) gaps.push(bare);
    }
    expect(gaps).toEqual([]);
  });

  it('the offline fallback never resolves a route to the landing page shell alone', () => {
    // `/index.html` must remain as a last-resort shell, but every real route
    // must be reachable before it — otherwise offline navigation silently
    // rewrites the app to the homepage.
    const src = readFileSync(SW_PATH, 'utf8');
    expect(src).toContain("cache.match('/index.html')");
    const pre = readPrecache();
    expect(pre).toContain('/index.html');
  });

  it('lazy heavy chunks stay OUT of the precache', () => {
    // xlsx (~429 KB), pdf-parse and exceljs are loaded on demand; precaching
    // them inflates install for code most sessions never run.
    //
    // `exceljs` added 2026-10-23: 918 KB — the single largest file in the build —
    // was in the precache because the exclusion list named only the other two.
    // Its only importers are the admin Excel export and the CV template loader,
    // so a public visitor paid for it at install and never ran it.
    const pre = readPrecache();
    expect(pre.filter((u) => /\/xlsx\./.test(u))).toEqual([]);
    expect(pre.filter((u) => /\/pdf-parse\./.test(u))).toEqual([]);
    expect(pre.filter((u) => /\/exceljs\./.test(u))).toEqual([]);
  });

  it('API traffic is never precached and never intercepted', () => {
    const pre = readPrecache();
    expect(pre.filter((u) => u.startsWith('/.netlify/') || u.startsWith('/api/'))).toEqual([]);
    const src = readFileSync(SW_PATH, 'utf8');
    // Both guards must be present: the request path is what keeps authenticated
    // responses out of the cache.
    expect(src).toContain("url.pathname.startsWith('/.netlify/')");
    expect(src).toContain("url.pathname.startsWith('/api/')");
  });

  it('the cache version is content-derived, not a static counter', () => {
    const src = readFileSync(SW_PATH, 'utf8');
    const m = src.match(/const VERSION = '([^']+)';/);
    expect(m, 'VERSION constant missing').toBeTruthy();
    // A content hash means identical builds do not churn the cache, and a
    // changed build always produces a new version (so activate drops the old).
    expect(m![1]).toMatch(/^asj-astro-[0-9a-f]{12}$/);
    expect(m![1]).not.toBe('asj-astro-dev');
  });

  it('activate drops every other cache and force-reloads open tabs', () => {
    const src = readFileSync(SW_PATH, 'utf8');
    // Tanpa filter versi, hash aset lama menumpuk selamanya. Sejak Godot
    // (2026-11-15) filter punya syarat KEDUA: bucket `asj-godot-*` justru
    // dipertahankan, karena isinya engine 38 MB yang sudah diunduh siswa.
    expect(src).toContain("k !== VERSION && !k.startsWith('asj-godot-')");
    expect(src).toContain('caches.delete(k)');
    expect(src).toContain("postMessage({ type: 'ASJ_FORCE_RELOAD' })");
  });

  it('engine Godot punya bucket sendiri dan TIDAK ikut precache install', () => {
    const src = readFileSync(SW_PATH, 'utf8');
    expect(src).toContain("const GODOT_CACHE = 'asj-godot-v1'");
    expect(src).toContain("url.pathname.startsWith('/godot/')");
    // Biner besar cache-first: game kedua harus instan.
    expect(src).toContain('return hit || (await jaringan)');
    // Loader/bridge JS network-first: perbaikan kecil tidak boleh tertahan
    // satu kunjungan hanya karena engine 38 MB memakai cache-first.
    expect(src).toContain('const kecil = /\\.(js|html)$/.test(url.pathname)');
    // 38 MB wasm tidak boleh masuk daftar yang diunduh saat install PWA.
    expect(readPrecache().filter((u) => u.startsWith('/godot/'))).toEqual([]);
  });

  it('navigations are network-first with a cache fallback (never cache-first)', () => {
    const src = readFileSync(SW_PATH, 'utf8');
    // Cache-first navigation would pin users to a stale app shell.
    expect(src).toContain("fetch(req.url, { cache: 'no-cache' })");
    expect(src).toContain("req.mode === 'navigate'");
  });

  it('other origins are left untouched (Supabase, CDNs, fonts)', () => {
    const src = readFileSync(SW_PATH, 'utf8');
    expect(src).toContain('if (url.origin !== self.location.origin) return;');
  });
});

// ==========================================
// TESTS: a redirected response must never be returned to a navigation
//
// The live outage this pins (2026-09-13)
//   Netlify 301-redirects every bare directory route to its trailing-slash form
//   (`/admin` -> `/admin/`), and the app links to the BARE form. The navigation
//   handler fetched the bare path, the fetch FOLLOWED the 301, and the worker
//   handed that redirected response straight back to the navigation request.
//   Chromium refuses it — the navigation dies with `net::ERR_FAILED` before any
//   HTML is parsed, so `/admin`, `/candidate`, `/public` and `/apply` were all
//   unreachable while their trailing-slash twins worked. With the worker in
//   control, the site looked like "redirects are broken".
//
//   Reproduced against production by serving the pre-fix handler for /sw.js and
//   navigating: bare routes failed, slashed routes worked. Same server, one
//   variable.
//
// Why a structural assertion is the right shape here
//   The behaviour lives inside a service worker's fetch handler; there is no way
//   to exercise it from vitest without a browser and a real 301. So this pins the
//   INVARIANT that makes it impossible instead: the handler must inspect
//   `res.redirected` and return the rebuilt response. Removing that, or
//   returning the fetched response again, fails here.
// ==========================================
describe.skipIf(!hasBuild)('built service worker — redirected responses (#31)', () => {
  const src = () => readFileSync(SW_PATH, 'utf8');

  it('rebuilds a redirected response before returning it to a navigation', () => {
    const s = src();
    expect(s).toContain('res.redirected');
    // Rebuilding from the body is what clears the flag.
    expect(s).toContain('new Response(res.body, {');
  });

  it('returns the REBUILT response, not the fetched one', () => {
    const s = src();
    // `return res;` inside the navigation branch would put the bug straight
    // back. The navigation branch must return `out`.
    expect(s).toContain('return out;');
  });

  it('keeps the navigation branch network-first', () => {
    // Guard against "fixing" this by going cache-first, which would trade an
    // outage for permanently stale pages.
    expect(src()).toContain("fetch(req.url, { cache: 'no-cache' })");
  });

  it('never resolves an asset request to undefined', () => {
    const s = src();
    // `respondWith(undefined)` is a failed request; the catch used to return
    // `hit`, which is undefined on a cache miss. A readable 504 is the floor.
    expect(s).not.toMatch(/\.catch\(\(\) => hit\);/);
    expect(s).toContain('status: 504');
  });

  it('does not leave cache.put rejections unhandled', () => {
    // cache.put rejects for responses it will not store (a redirected one, for
    // instance). Inside a fetch handler that rejection is invisible.
    const s = src();
    const puts = [...s.matchAll(/caches\.open\(VERSION\)\.then\(\(c\) => c\.put\([^)]*\)\)/g)];
    expect(puts.length).toBeGreaterThan(0);
    for (const p of puts) expect(s.slice(p.index, p.index + p[0].length + 20)).toContain('.catch(');
  });
});

// ==========================================
// TESTS: notifikasi push benar-benar tampil (2026-10-13)
//
// BUG YANG DIKUNCI
//   Payload kita DATA-ONLY (`buildPushPayload()` mengirim `message.data`,
//   tanpa blok `notification`). Untuk pesan data-only, FCM tidak menampilkan
//   apa pun sendiri — browser menyerahkan PushEvent ke service worker, dan
//   tanpa listener `push` yang memanggil `showNotification()` notifikasinya
//   HILANG tanpa jejak. Itu persis keluhan pemilik "tidak ada notif".
//
//   Jebakannya: SDK Firebase biasanya memasang handler ini sendiri di
//   `firebase-messaging-sw.js`, TAPI `src/lib/fcm.ts` mendaftarkan token
//   dengan `serviceWorkerRegistration` EKSPLISIT ke `/sw.js`, sehingga
//   penanganan bawaan SDK dilewati. Handler-nya harus ada di sw.js.
//
// KENAPA ASUMSI STRUKTURAL
//   Handler ini hidup di dalam service worker dan hanya bisa diuji dengan
//   push sungguhan dari FCM. Yang dipin adalah INVARIAN yang membuat bug itu
//   mustahil: ada listener `push`, ia memanggil `showNotification()`, dan
//   paketnya dibungkus `waitUntil`.
// ==========================================
describe.skipIf(!hasBuild)('built service worker — notifikasi push (#FCM)', () => {
  const src = () => readFileSync(SW_PATH, 'utf8');

  it('punya listener push', () => {
    expect(src()).toContain("addEventListener('push'");
  });

  it('menampilkan notifikasi lewat showNotification', () => {
    const s = src();
    // Ini inti perbaikannya: tanpa panggilan ini PushEvent selesai tanpa
    // menghasilkan apa pun yang terlihat oleh pengguna.
    expect(s).toContain('showNotification');
    expect(s).toContain('self.registration.showNotification');
  });

  it('menahan service worker tetap hidup sampai notifikasi tampil', () => {
    expect(src()).toContain('e.waitUntil(');
  });

  it('membaca title/body/url dari payload DAN tidak melempar pada payload non-JSON', () => {
    const s = src();
    expect(s).toContain('e.data.json()');
    // Payload uji / pesan kontrol bisa bukan JSON; handler yang melempar akan
    // membatalkan seluruh penanganan push.
    expect(s).toMatch(/catch\s*\{/);
  });

  it('menangani notificationclick dan membuka url tujuan', () => {
    const s = src();
    expect(s).toContain("addEventListener('notificationclick'");
    expect(s).toContain('openWindow');
  });

  it('ikon notifikasi menunjuk berkas yang ada', () => {
    // Ikon yang tidak ada ⇒ notifikasi tampil tanpa ikon; ikon opaque ⇒ kotak
    // hitam (lihat e2e/pwa-icons-transparency.test.ts). Keduanya harus ABSOLUT
    // dan benar.
    const s = src();
    const icons = [...s.matchAll(/icon:\s*'([^']+)'/g)].map((m) => m[1]);
    expect(icons.length).toBeGreaterThan(0);
    for (const i of icons) {
      expect(i.startsWith('/icons/'), `${i} bukan path ikon`).toBe(true);
    }
  });
});

// ==========================================
// TESTS: fallback offline tidak boleh mengembalikan respons hasil REDIRECT
//
// BUG YANG DIKUNCI (terukur 2026-10-23, pada worker hasil build)
//   Precaching sengaja menyimpan DUA bentuk tiap route direktori (`/loker` dan
//   `/loker/`). Netlify menjawab bentuk tanpa slash dengan 301, `cache.add()`
//   mengikutinya, dan yang tersimpan di Cache Storage adalah respons dengan
//   `redirected: true`.
//
//   Chromium menolak respons seperti itu untuk sebuah navigation request
//   (navigation memakai redirectMode "manual"), jadi offline SEMUA tautan tanpa
//   slash mati dengan `net::ERR_FAILED` — 8 dari 8 route — sementara kembarannya
//   yang berslash 200. Cabang jaringan sudah menangani kasus ini; cabang cache
//   tidak.
//
// KENAPA TES INI MENJALANKAN worker-nya, bukan membaca teksnya
//   Assertion struktural (`toContain('hit.redirected')`) akan hijau lagi kalau
//   blok itu dipindah, dibungkus, atau urutannya ditukar. Yang menentukan
//   perilaku adalah respons yang benar-benar keluar dari `respondWith()`, jadi
//   tes ini mengeksekusi `public/sw.js` di dalam scope SW tiruan dan memeriksa
//   objek yang dikembalikan.
// ==========================================
describe('public/sw.js — fallback offline membuang flag redirect', () => {
  /** Bangun Response yang tampak seperti hasil `cache.add()` atas URL 301. */
  function redirected(body: string): Response {
    const res = new Response(body, {
      status: 200,
      headers: { 'Content-Type': 'text/html; charset=utf-8' },
    });
    // `redirected` read-only di Response; yang disimpan Cache API adalah respons
    // yang flag-nya sudah terpasang, jadi itu yang ditiru.
    Object.defineProperty(res, 'redirected', { value: true, configurable: true });
    return res;
  }

  type Handler = (e: unknown) => void;

  /** Jalankan sw.js dengan global SW tiruan; kembalikan listener-nya. */
  function loadWorker(cacheHit: Response | null): Record<string, Handler> {
    const listeners: Record<string, Handler> = {};
    const cache = {
      match: async () => cacheHit,
      put: async () => {},
      keys: async () => [],
    };
    const fakeCaches = {
      open: async () => cache,
      match: async () => cacheHit,
      keys: async () => ['asj-test'],
      delete: async () => true,
    };
    const fakeSelf = {
      addEventListener: (type: string, fn: Handler) => {
        listeners[type] = fn;
      },
      skipWaiting: () => {},
      clients: {
        claim: async () => {},
        matchAll: async () => [],
        openWindow: async () => {},
      },
      registration: { showNotification: async () => {} },
      location: { origin: 'https://asj.test' },
    };
    const src = readFileSync(join(process.cwd(), 'public', 'sw.js'), 'utf8');
    // Worker ini adalah script klasik; `new Function` memberi kita scope SW
    // tiruan tanpa DOM maupun Cache Storage sungguhan.
    new Function('self', 'caches', 'Response', 'fetch', src)(
      fakeSelf,
      fakeCaches,
      Response,
      // Offline: jaringan selalu gagal, jadi cabang `.catch()` yang diuji.
      () => Promise.reject(new Error('offline')),
    );
    return listeners;
  }

  async function offlineNavigation(cacheHit: Response | null): Promise<Response> {
    const listeners = loadWorker(cacheHit);
    let responded: Promise<Response> | undefined;
    listeners.fetch({
      request: { method: 'GET', url: 'https://asj.test/loker', mode: 'navigate' },
      respondWith: (p: Promise<Response>) => {
        responded = p;
      },
    });
    expect(responded, 'respondWith tidak dipanggil untuk navigasi').toBeTruthy();
    if (!responded) throw new Error('respondWith tidak dipanggil untuk navigasi');
    return await responded;
  }

  it('halaman yang ter-cache lewat 301 tetap disajikan, tanpa flag redirect', async () => {
    const cached = redirected('<h1>Lowongan</h1>');
    const out = await offlineNavigation(cached);
    // Inti perbaikan: flag inilah yang membuat Chromium membatalkan navigasi.
    expect(out.redirected).toBe(false);
    expect(out.status).toBe(200);
    await expect(out.text()).resolves.toContain('Lowongan');
  });

  it('respons cache yang BUKAN hasil redirect dikembalikan apa adanya', async () => {
    const cached = new Response('<h1>Lowongan</h1>', { status: 200 });
    const out = await offlineNavigation(cached);
    expect(out.status).toBe(200);
    expect(out.redirected).toBe(false);
    await expect(out.text()).resolves.toContain('Lowongan');
  });

  it('tanpa cache sama sekali tetap ada halaman 503 yang bisa dibaca', async () => {
    const out = await offlineNavigation(null);
    expect(out.status).toBe(503);
    await expect(out.text()).resolves.toContain('offline');
  });
});

// ==========================================
// TESTS: notificationclick tidak membajak tab yang sedang dipakai
//
// BUG YANG DIKUNCI (ditemukan di review PWA 2026-10-23, §9 butir 6)
//   Handler lama mengambil client PERTAMA yang origin-nya sama, memfokuskannya,
//   lalu MENAVIGASI tab itu ke tujuan notifikasi. Jadi notifikasi yang datang
//   saat admin sedang mengisi Master Form (atau kandidat mengedit CV) membuang
//   isian itu — kelas kegagalan yang sama dengan force-reload saat deploy,
//   hanya saja pemicunya klik pengguna sendiri.
//
// KENAPA TES INI MENJALANKAN worker-nya
//   Assertion struktural (`toContain('openWindow')`) hijau untuk kedua versi —
//   yang lama juga memanggil openWindow, di cabang lain. Yang menentukan adalah
//   panggilan mana yang BENAR-BENAR terjadi, jadi sw.js dieksekusi dengan
//   `self.clients` tiruan dan panggilan-panggilan itu diperiksa.
// ==========================================
describe('public/sw.js — notificationclick memilih tab, bukan menyerobotnya', () => {
  type Handler = (e: unknown) => void;

  interface FakeClient {
    url: string;
    focus: () => Promise<void>;
    navigate: (u: string) => Promise<void>;
  }

  function client(path: string) {
    return {
      url: `https://asj.test${path}`,
      focus: vi.fn(async () => {}),
      navigate: vi.fn(async () => {}),
    };
  }

  /** Jalankan sw.js dengan `self.clients` tiruan; kembalikan listener + jejak.
   *  `const` + arrow, bukan `function`: deklarasi fungsi di dalam callback
   *  `describe` tidak terikat oleh analisis scope indexer, jadi tiga call site
   *  di bawah muncul sebagai `global-unknown` dan menambah angka beku
   *  `unresolvedRefs` (terukur: 33 -> 36). Bentuk ini terikat. */
  const loadWorker = (clients: FakeClient[]) => {
    const listeners: Record<string, Handler> = {};
    const opened: string[] = [];
    const fakeSelf = {
      addEventListener: (type: string, fn: Handler) => {
        listeners[type] = fn;
      },
      skipWaiting: () => {},
      clients: {
        claim: async () => {},
        matchAll: async () => clients,
        openWindow: async (u: string) => {
          opened.push(u);
          return null;
        },
      },
      registration: { showNotification: async () => {} },
      location: { origin: 'https://asj.test' },
    };
    const cache = { match: async () => null, put: async () => {}, keys: async () => [] };
    const src = readFileSync(join(process.cwd(), 'public', 'sw.js'), 'utf8');
    new Function('self', 'caches', 'Response', 'fetch', src)(
      fakeSelf,
      { open: async () => cache, match: async () => null, keys: async () => [], delete: async () => true },
      Response,
      () => Promise.reject(new Error('offline')),
    );
    return { listeners, opened };
  };

  /** Kirim satu klik notifikasi; kembalikan promise waitUntil-nya. */
  function click(listeners: Record<string, Handler>, data: Record<string, string> | null) {
    const pending: Promise<unknown>[] = [];
    const close = vi.fn();
    listeners.notificationclick({
      notification: { close, data: data ?? undefined },
      waitUntil: (p: Promise<unknown>) => {
        pending.push(p);
      },
    });
    return { done: Promise.all(pending), close };
  }

  it('tab yang SUDAH di halaman tujuan: fokuskan, tanpa navigasi', async () => {
    const master = client('/master/');
    const loker = client('/loker/');
    const { listeners, opened } = loadWorker([master, loker]);

    const { done } = click(listeners, { url: '/loker/' });
    await done;

    expect(loker.focus).toHaveBeenCalledTimes(1);
    expect(loker.navigate).not.toHaveBeenCalled();
    expect(master.focus).not.toHaveBeenCalled();
    expect(master.navigate).not.toHaveBeenCalled();
    expect(opened).toEqual([]);
  });

  it('tab lain TIDAK dinavigasi — tab baru dibuka', async () => {
    const master = client('/master/');
    const { listeners, opened } = loadWorker([master]);

    const { done } = click(listeners, { url: '/loker/J-001' });
    await done;

    // Inti perbaikan: isian form di /master tidak boleh hilang karena klik notif.
    expect(master.navigate).not.toHaveBeenCalled();
    expect(master.focus).not.toHaveBeenCalled();
    expect(opened).toEqual(['https://asj.test/loker/J-001']);
  });

  it('payload tanpa url tetap membuka beranda, dan notifikasi ditutup', async () => {
    const { listeners, opened } = loadWorker([]);
    const { done, close } = click(listeners, null);
    await done;

    expect(close).toHaveBeenCalledTimes(1);
    expect(opened).toEqual(['https://asj.test/']);
  });
});

// ==========================================
// TESTS: ikon notifikasi — `badge` harus SILUET dan cukup besar
//
// Keluhan pemilik 2026-10-29: "notif bagian atas gak bisa apa pake icon atau
// logo amanah?" — yang terlihat di HP adalah bulatan putih kosong di sisi kiri.
//
// Sebabnya aturan Android, bukan logo yang hilang: `badge` digambar sebagai
// SILUET MONOKROM (hanya kanal alpha; warnanya dibuang). `favicon-32.png`
// adalah favicon berwarna dengan bidang penuh, jadi seluruh bidangnya menjadi
// putih — bulatan kosong. Ukurannya juga 32px, sementara Android memakai 24dp
// (≈72px) sehingga hasilnya di-upscale dan kabur.
//
// `icon` (sisi kanan) tetap logo berwarna dan memang sudah benar.
//
// Tes ini membaca SUMBER (`public/sw.js`) dan BERKAS ASET, bukan `dist/`:
// yang dijaga adalah apa yang akan dibangun, bukan artefak build terakhir.
// ==========================================
describe('ikon notifikasi — badge siluet, bukan favicon berwarna', () => {
  const SRC = join(process.cwd(), 'public', 'sw.js');

  /** Lebar/tinggi + apakah PNG punya kanal transparansi. Tanpa dependensi. */
  function pngInfo(path: string) {
    const b = readFileSync(path);
    const width = b.readUInt32BE(16);
    const height = b.readUInt32BE(20);
    const colorType = b[25]; // 4 = gray+alpha, 6 = RGBA, 3 = palette (+tRNS)
    let hasAlpha = colorType === 4 || colorType === 6;
    if (colorType === 3) {
      let o = 8;
      while (o < b.length) {
        const len = b.readUInt32BE(o);
        if (b.slice(o + 4, o + 8).toString('ascii') === 'tRNS') hasAlpha = true;
        o += 12 + len;
      }
    }
    return { width, height, hasAlpha };
  }

  it('badge menunjuk berkas yang benar-benar ada', () => {
    const s = readFileSync(SRC, 'utf8');
    const m = s.match(/badge:\s*'([^']+)'/);
    expect(m).toBeTruthy();
    const rel = String(m?.[1] || '').replace(/^\//, '');
    expect(existsSync(join(process.cwd(), 'public', rel))).toBe(true);
  });

  it('badge minimal 72×72 — Android memakai 24dp, bukan 32px', () => {
    const s = readFileSync(SRC, 'utf8');
    const rel = String(s.match(/badge:\s*'([^']+)'/)?.[1] || '').replace(/^\//, '');
    const { width, height } = pngInfo(join(process.cwd(), 'public', rel));
    expect(width).toBeGreaterThanOrEqual(72);
    expect(height).toBeGreaterThanOrEqual(72);
  });

  it('badge punya kanal transparansi — kalau tidak, latarnya jadi kotak gelap', () => {
    const s = readFileSync(SRC, 'utf8');
    const rel = String(s.match(/badge:\s*'([^']+)'/)?.[1] || '').replace(/^\//, '');
    expect(pngInfo(join(process.cwd(), 'public', rel)).hasAlpha).toBe(true);
  });

  it('badge BUKAN favicon berwarna (itu yang tampil sebagai bulatan putih)', () => {
    const s = readFileSync(SRC, 'utf8');
    expect(s).not.toMatch(/badge:\s*'\/icons\/favicon/);
  });
});

// ==========================================
// TESTS: Background Sync + Periodic Sync (PWABuilder action items, 2026-12-09)
//
// KENAPA STRUKTURAL
//   Keduanya hanya bisa dijalankan browser sungguhan: `sync` menunggu jaringan
//   kembali, `periodicsync` menunggu jadwal yang browser tentukan sendiri
//   (butuh PWA terpasang + engagement). Yang bisa dipin adalah INVARIAN yang
//   membuat keduanya tidak diam-diam mati:
//
//     - handler-nya ADA, dan tag-nya SAMA dengan yang didaftarkan halaman;
//     - pekerjaannya dibungkus `waitUntil` (tanpa itu worker dimatikan sebelum
//       selesai, dan antrean tidak pernah terkuras);
//     - pengurasan membedakan "coba lagi" dari "buang" — tanpa itu, satu token
//       kedaluwarsa menyumbat antrean selamanya.
// ==========================================
describe.skipIf(!hasBuild)('built service worker — Background Sync & Periodic Sync', () => {
  const src = () => readFileSync(SW_PATH, 'utf8');

  it('punya listener sync untuk tag antrean offline', () => {
    const s = src();
    expect(s).toContain("addEventListener('sync'");
    expect(s).toContain("const OUTBOX_TAG = 'asj-outbox'");
    expect(s).toContain('e.tag !== OUTBOX_TAG');
  });

  it('pekerjaan sync ditahan waitUntil', () => {
    const s = src();
    const at = s.indexOf("addEventListener('sync'");
    expect(at).toBeGreaterThan(-1);
    // 200 karakter cukup untuk memuat badan handler yang tiga baris.
    expect(s.slice(at, at + 200)).toContain('e.waitUntil(');
  });

  it('antrean dibuang pada 4xx (kecuali 408/429), diulang pada 5xx/jaringan', () => {
    const s = src();
    // Aturan ini yang mencegah antrean tersumbat satu permintaan yang tidak akan
    // pernah berhasil, tanpa membuang permintaan yang hanya kena gangguan.
    expect(s).toContain('res.status >= 400 && res.status < 500');
    expect(s).toContain('res.status !== 408 && res.status !== 429');
    expect(s).toMatch(/const OUTBOX_MAX_ATTEMPTS = \d+;/);
  });

  it('halaman bisa meminta pengurasan lewat pesan FLUSH_OUTBOX', () => {
    // Jalur untuk browser tanpa Background Sync (Safari/iOS). Tanpa ini, entri
    // hasil offline di iPhone mengendap sampai tab ditutup.
    expect(src()).toContain("e.data?.type === 'FLUSH_OUTBOX'");
  });

  it('punya listener periodicsync untuk tag shell refresh', () => {
    const s = src();
    expect(s).toContain("addEventListener('periodicsync'");
    expect(s).toContain("const SHELL_REFRESH_TAG = 'asj-shell-refresh'");
    expect(s).toContain('e.tag !== SHELL_REFRESH_TAG');
  });

  it('periodic sync hanya menyegarkan rute publik', () => {
    const s = src();
    const routes = s.match(/const SHELL_ROUTES = \[([^\]]+)\]/)?.[1] || '';
    expect(routes).toContain("'/'");
    expect(routes).toContain("'/loker/'");
    expect(routes).toContain("'/public/'");
    // Halaman privat tidak perlu disegarkan: isinya shell statis yang sama, dan
    // menyegarkannya hanya menambah permintaan tanpa manfaat offline.
    expect(routes).not.toContain('/admin/');
    expect(routes).not.toContain('/candidate/');
  });
});
