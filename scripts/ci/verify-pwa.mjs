#!/usr/bin/env node
/**
 * verify-pwa.mjs — PWA integrity gate
 *
 * Guards three things that have silently regressed before:
 *
 *   1. `dist/sw.js` parses and its PRECACHE list is non-trivial. A generator
 *      bug once emitted `const VERSION = '...';\n  "/foo",` (syntax error) and
 *      would have shipped a dead service worker.
 *   2. Every manifest icon `src` exists under `public/` (or `dist/`). The
 *      manifest previously pointed at an external Supabase Storage URL, so an
 *      unreachable bucket meant no icon and an un-installable PWA.
 *   3. `BaseLayout.astro` references only local icon paths — no remote `icon`
 *      or `apple-touch-icon` hrefs.
 *
 * Run after `astro build`:  node scripts/ci/verify-pwa.mjs
 */

import { readFileSync, existsSync, statSync } from 'node:fs';
import { join } from 'node:path';

const failures = [];
const notes = [];

function check(cond, msg) {
  if (cond) notes.push(`  ok   ${msg}`);
  else failures.push(`  FAIL ${msg}`);
}

/**
 * Ukuran piksel sebuah PNG/JPEG, dibaca dari header berkasnya sendiri.
 *
 * Manifest hanya MENGAKUI ukuran (`sizes: "1280x720"`). Chrome membandingkan
 * akuit itu dengan berkasnya dan MEMBUANG yang tidak cocok — tanpa pesan, tanpa
 * gambar di dialog pemasangan. Tidak ada bagian lain di repo ini yang bisa
 * membedakan "1280x720" dari berkas yang sebenarnya 1080x608.
 */
function imageSize(buf) {
  // PNG: signature 8 byte, lalu IHDR — lebar di offset 16, tinggi di 20.
  if (buf.length > 24 && buf.toString('ascii', 1, 4) === 'PNG') {
    return { width: buf.readUInt32BE(16), height: buf.readUInt32BE(20) };
  }
  // JPEG: telusuri segmen sampai Start-Of-Frame (SOF0..SOF15, kecuali DHT/JPG/DAC).
  if (buf.length > 4 && buf[0] === 0xff && buf[1] === 0xd8) {
    let i = 2;
    while (i + 9 < buf.length) {
      if (buf[i] !== 0xff) {
        i += 1;
        continue;
      }
      const marker = buf[i + 1];
      if (marker === 0xd8 || marker === 0x01 || (marker >= 0xd0 && marker <= 0xd7)) {
        i += 2;
        continue;
      }
      const len = buf.readUInt16BE(i + 2);
      const isSof = marker >= 0xc0 && marker <= 0xcf && marker !== 0xc4 && marker !== 0xc8 && marker !== 0xcc;
      if (isSof) return { height: buf.readUInt16BE(i + 5), width: buf.readUInt16BE(i + 7) };
      i += 2 + len;
    }
  }
  return null;
}

// ─── 1. Service worker ───────────────────────────────────────────────────────
const SW_DIST = 'dist/sw.js';
if (!existsSync(SW_DIST)) {
  failures.push('  FAIL dist/sw.js missing — run `npm run build` first');
} else {
  const sw = readFileSync(SW_DIST, 'utf8');

  // Parseable as a script? (no DOM/eval; `node --check` equivalent via Function)
  let parseError = null;
  try {
    // eslint-disable-next-line no-new-func
    new Function(sw);
  } catch (e) {
    parseError = e.message;
  }
  check(!parseError, `dist/sw.js is syntactically valid${parseError ? ` (${parseError})` : ''}`);

  const m = sw.match(/const PRECACHE = \[([\s\S]*?)\r?\n\];/);
  check(!!m, 'dist/sw.js declares a PRECACHE array');

  if (m) {
    const urls = [...m[1].matchAll(/"([^"]+)"/g)].map((x) => x[1]);
    check(urls.length >= 20, `PRECACHE has ${urls.length} entries (>= 20)`);
    check(
      urls.some((u) => u.startsWith('/_astro/')),
      'PRECACHE includes hashed /_astro assets',
    );
    check(
      urls.some((u) => u.endsWith('.html') || u.endsWith('/')),
      'PRECACHE includes HTML entry points',
    );
    const bs = String.fromCharCode(92);
    const badSep = urls.filter((u) => u.includes(bs));
    check(badSep.length === 0, `no Windows backslash paths in PRECACHE (${badSep.length} found)`);
    check(
      // Keep this list IDENTICAL to LAZY_EXCLUDE in scripts/build-sw-manifest.mjs.
      // `exceljs` was missing from both until 2026-10-23: 918 KB — the largest
      // file in the build — was precached for every visitor even though only the
      // admin Excel export imports it.
      !urls.some((u) => /\/pdf-parse\.|\/xlsx\.|\/exceljs\.|\/supabase\.|\/i18n-jp\.|\/AdminPanel\.|\/jszip\./.test(u)),
      'lazy-only chunks (pdf-parse, xlsx, exceljs, supabase, i18n-jp, AdminPanel, jszip) are NOT precached',
    );
  }

  // ─── 1a-bis. Godot Web: lazy, but present ────────────────────────────────
  //
  // Tiga kegagalan yang tidak terlihat dari halaman: engine tidak ikut build
  // (game blank), engine ikut precache install (setiap siswa mengunduh 10 MB),
  // atau `activate` menghapus bucket Godot (siswa mengunduh ulang tiap deploy).
  const godotWasm = 'dist/godot/index.wasm';
  const godotPck = 'dist/godot/index.pck';
  check(existsSync(godotWasm), 'dist/godot/index.wasm exists (Godot Web export)');
  check(existsSync(godotPck), 'dist/godot/index.pck exists');
  if (existsSync(godotWasm)) {
    check(statSync(godotWasm).size > 1_000_000, 'index.wasm is a real engine (> 1 MB)');
  }
  check(/const GODOT_CACHE = 'asj-godot-/.test(sw), 'sw.js declares a separate asj-godot-* cache');
  check(
    /!k\.startsWith\('asj-godot-'\)/.test(sw),
    'activate preserves the Godot cache across app updates',
  );
  if (m) {
    const urls = [...m[1].matchAll(/"([^"]+)"/g)].map((x) => x[1]);
    check(
      !urls.some((u) => u.startsWith('/godot/')),
      'Godot engine is NOT in the install precache',
    );
  }

  const v = sw.match(/const VERSION = '([^']+)'/);
  check(!!v, 'dist/sw.js declares a VERSION');
  if (v) {
    check(
      v[1] !== 'asj-astro-dev',
      `VERSION was rewritten at build time (got "${v[1]}")`,
    );
  }

  // ─── 1b. /version.json — the number the UI shows ─────────────────────────
  //
  // VersionBadge.astro compares the worker's VERSION with this file; the whole
  // feature is worthless if the two disagree, if the file is missing (the badge
  // would show "—" and never offer a reload), or if the worker CACHES it (a
  // cached copy always answers "up to date", on exactly the tabs that are not).
  // None of those three failures is visible from the page: the badge renders,
  // it just lies. Hence a gate rather than a comment.
  const VERSION_JSON = 'dist/version.json';
  if (!existsSync(VERSION_JSON)) {
    failures.push(
      `  FAIL ${VERSION_JSON} missing — the build step must publish it (scripts/build-sw-manifest.mjs)`,
    );
  } else {
    let vj = null;
    try {
      vj = JSON.parse(readFileSync(VERSION_JSON, 'utf8'));
      notes.push('  ok   dist/version.json is valid JSON');
    } catch (e) {
      failures.push(`  FAIL dist/version.json is not valid JSON: ${e.message}`);
    }
    if (vj) {
      check(typeof vj.version === 'string' && vj.version.length > 0, 'version.json declares a version');
      if (v && vj.version) {
        check(
          vj.version === v[1],
          `version.json matches the worker's VERSION (${vj.version} vs ${v[1]})`,
        );
      }
      // Live, never precached: it is the ONE thing that must not be stale.
      const pm = sw.match(/const PRECACHE = \[([\s\S]*?)\r?\n\];/);
      const precached = pm ? pm[1].includes('/version.json') : false;
      check(!precached, 'version.json is NOT precached');
    }
  }

  check(
    /if \(url\.pathname === '\/version\.json'\) return;/.test(sw),
    'sw.js bypasses /version.json (never served from cache)',
  );
  check(/'GET_VERSION'/.test(sw), 'sw.js answers GET_VERSION (the badge can read VERSION)');
}

// ─── 2. Manifest icons resolve locally ───────────────────────────────────────
const MANIFEST = 'public/manifest.webmanifest';
if (!existsSync(MANIFEST)) {
  failures.push('  FAIL public/manifest.webmanifest missing');
} else {
  let mf = null;
  try {
    mf = JSON.parse(readFileSync(MANIFEST, 'utf8'));
    notes.push('  ok   manifest is valid JSON');
  } catch (e) {
    failures.push(`  FAIL manifest is not valid JSON: ${e.message}`);
  }

  if (mf) {
    check(Array.isArray(mf.icons) && mf.icons.length > 0, 'manifest declares icons');

    const remote = [];
    const missing = [];
    for (const icon of mf.icons ?? []) {
      if (/^https?:\/\//i.test(icon.src)) {
        remote.push(icon.src);
        continue;
      }
      // Icons live in public/ and are copied verbatim to dist/.
      const candidates = [join('public', icon.src), join('dist', icon.src)];
      if (!candidates.some((p) => existsSync(p))) missing.push(icon.src);
    }
    check(remote.length === 0, `no remote icon URLs in manifest (${remote.length} found)`);
    check(missing.length === 0, `all manifest icons exist on disk (${missing.join(', ')})`);

    const sizes = new Set((mf.icons ?? []).map((i) => i.sizes));
    check(sizes.has('192x192'), 'manifest ships a 192x192 icon');
    check(sizes.has('512x512'), 'manifest ships a 512x512 icon');
    check(
      (mf.icons ?? []).some((i) => i.purpose === 'maskable'),
      'manifest ships a maskable icon',
    );
    check(!!mf.start_url, 'manifest declares start_url');
    check(!!mf.display, 'manifest declares display');

    // ── Screenshots: gambar di dialog pemasangan ────────────────────────────
    //
    // Dua kegagalan yang SENYAP: `src` yang 404, dan `sizes` yang tidak sama
    // dengan berkasnya. Keduanya berakhir sama — tidak ada gambar, tidak ada
    // error — sehingga terlihat persis seperti "aplikasi ini memang tidak punya
    // tangkapan layar". Itu kelas cacat yang gerbang ini memang ada untuknya.
    const shots = Array.isArray(mf.screenshots) ? mf.screenshots : [];
    check(shots.length > 0, 'manifest declares screenshots');
    check(
      shots.some((s) => s.form_factor === 'wide'),
      'manifest ships a wide screenshot',
    );
    check(
      shots.some((s) => s.form_factor === 'narrow'),
      'manifest ships a narrow screenshot',
    );
    for (const shot of shots) {
      if (/^https?:\/\//i.test(shot.src)) {
        check(false, `screenshot ${shot.src} is local`);
        continue;
      }
      const file = join('public', shot.src);
      if (!existsSync(file)) {
        check(false, `screenshot ${shot.src} exists on disk`);
        continue;
      }
      const dim = imageSize(readFileSync(file));
      check(
        !!dim && `${dim.width}x${dim.height}` === shot.sizes,
        `screenshot ${shot.src} is really ${shot.sizes}` +
          (dim ? ` (measured ${dim.width}x${dim.height})` : ' (unreadable image)'),
      );
    }
  }
}

// ─── 3. Layout references only local icons ───────────────────────────────────
const LAYOUT = 'src/layouts/BaseLayout.astro';
if (!existsSync(LAYOUT)) {
  failures.push('  FAIL src/layouts/BaseLayout.astro missing');
} else {
  const lay = readFileSync(LAYOUT, 'utf8');
  const remoteHref = [...lay.matchAll(/<link[^>]*rel="(?:icon|apple-touch-icon)"[^>]*href="(https?:\/\/[^"]+)"/g)];
  check(
    remoteHref.length === 0,
    `BaseLayout uses only local icon hrefs (${remoteHref.length} remote found)`,
  );

  const apple = lay.match(/rel="apple-touch-icon"[^>]*href="([^"]+)"/);
  if (apple && !/^https?:/i.test(apple[1])) {
    const p = join('public', apple[1]);
    check(existsSync(p), `apple-touch-icon target exists (${apple[1]})`);
  }
}

// ─── 4. External SVG sprite exists ───────────────────────────────────────────
check(existsSync('public/icons/sprite.svg'), 'public/icons/sprite.svg exists');
check(existsSync('dist/icons/sprite.svg'), 'dist/icons/sprite.svg exists');

// …and is PRECACHED. The sprite lives at `dist/` root, which the SW manifest
// builds from `_astro/` + HTML only, so "the file exists" and "the file is
// available offline" are two different questions. Before 2026-10-23 the sprite
// was inlined in every page and the distinction could not exist; now an entry
// missing from the precache renders 154 blank glyphs offline with no error.
if (existsSync('dist/sw.js')) {
  const sw = readFileSync('dist/sw.js', 'utf8');
  check(sw.includes('"/icons/sprite.svg"'), 'the icon sprite is in the SW precache');
}

// ─── Report ──────────────────────────────────────────────────────────────────
console.log('[verify-pwa] checks:');
for (const n of notes) console.log(n);
if (failures.length) {
  console.log('[verify-pwa] failures:');
  for (const f of failures) console.log(f);
  console.error(`\n[verify-pwa] FAILED — ${failures.length} check(s) failed.`);
  process.exit(1);
}
console.log(`\n[verify-pwa] OK — ${notes.length} checks passed.`);
