import { defineConfig } from 'vitest/config';
import preact from '@preact/preset-vite';

// Dua project: frontend (jsdom, butuh DOM buat komponen Preact) dan backend
// (node, karena netlify functions menyentuh crypto/fs dan tidak punya DOM).
//
// LATAR BELAKANG: sebelumnya `include` cuma `src/**` + `e2e/**`, jadi 13 suite
// backend di netlify/functions/_lib TIDAK PERNAH dijalankan — 4 test gagal
// (bug normalisasi nomor WA) tanpa ada yang tahu. Jangan persempit include ini lagi.
export default defineConfig({
  test: {
    globals: true,
    // ── pool: 'threads' is REQUIRED — jangan dihapus ───────────────────────
    // Dengan pool default 'forks' di Vitest 4.x + Windows, semua test lulus
    // tapi runner TIDAK PERNAH keluar: `npx vitest run` hang selamanya setelah
    // mencetak hasil (terverifikasi: 7 dari 18 file backend, di-kill di 45s).
    // Job CI lalu kena timeout dan dibatalkan tanpa output berguna.
    // 'threads' teardown dengan benar — 223 test selesai ~2.5 detik.
    // Kalau mau balik ke 'forks', verifikasi dulu satu run penuh keluar dengan
    // exit code 0 di Windows sebelum commit.
    //
    // PENTING: `pool` TIDAK diwariskan ke `projects` — harus diset ulang di
    // setiap project di bawah (kalau tidak, file test lulus semua tapi proses
    // tidak pernah exit dan job CI digantung sampai timeout).
    pool: 'threads',
    // Batas atas agar test yang macet tidak bisa menggantung job CI lagi.
    testTimeout: 15000,
    teardownTimeout: 20000,
    // ── Coverage (G-03) ──────────────────────────────────────────────────────
    // Until 2026-09-17 `npm run test:coverage` could not run AT ALL:
    // `@vitest/coverage-v8` was never declared in package.json, so the script
    // died immediately with `MISSING DEPENDENCY`. There was also no `coverage`
    // block here — no provider, no reporter, no threshold — so even once it ran
    // there was nothing holding a line. The open item was recorded as "coverage
    // exists but has no threshold"; the measured truth is that it did not exist.
    //
    // SCOPE: `test:coverage` passes `--project=frontend --project=backend` on
    // purpose. Coverage instrumentation roughly triples the indexer suites'
    // runtime (measured on this tree: the indexer project alone goes 139 s ->
    // 440 s) and pushes `indexer/src/validate.test.ts` past its own 60 s timeout,
    // which turns a coverage run into a timeout report instead of a number. The
    // indexer is a development tool rather than shipped code, and it already has
    // its own ratchets (discover/build/deep-tier). Leaving it out of COVERAGE
    // does not leave it out of CI — `ci:quality` still runs `idx:gate`.
    //
    // THE THRESHOLDS ARE A RATCHET, like `.ci/biome-baseline.json`: set just
    // below what the tree measures today, so coverage may only rise. They are
    // deliberately NOT a quality target. A number picked to look good is a
    // number that gets lowered the first time it fails.
    coverage: {
      provider: 'v8',
      reporter: ['text-summary', 'json-summary'],
      // A test file is not "uncovered product code", and generated output is not
      // code at all. Leaving them in inflates the denominator with files nobody
      // is expected to cover.
      exclude: [
        '**/*.test.{ts,tsx}',
        '**/*.config.{ts,mjs,js}',
        'dist/**',
        'indexer/**',
        'scripts/**',
        'netlify/functions/.netlify-built/**',
      ],
      thresholds: {
        // ── A ratchet measured on 2026-09-17, NOT a target.
        //
        // These four numbers are the measured totals from a real
        // `npm run test:coverage` run (`coverage/coverage-summary.json`),
        // rounded DOWN to the nearest whole percent. A threshold with no
        // measured run behind it is exactly the guess this repo keeps paying
        // for: it gets lowered the first time it fails, and after that it is
        // decoration.
        //
        // Measured, before rounding:
        //   statements 56.38 %   branches 47.85 %
        //   functions  54.21 %   lines    59.21 %
        // ── and the measurement did not come cheaply. This environment could
        //    not run coverage at all at first: the v8 provider removes its own
        //    report directory through `fs.rm`, and the sandbox's bulk-delete
        //    guard refused it (measured: 614 deletions requested against a
        //    50-per-turn quota), crashing `V8CoverageProvider.clean` before the
        //    run and `cleanAfterRun` after it — every attempt ended with no
        //    `coverage-summary.json`. It succeeds when the run is allowed
        //    outside the sandbox.
        //
        // The natural home for that summary file, `coverage/`, is now
        // gitignored (see the bottom of .gitignore). It is evidence, and this
        // config is the only thing that consumes it — so the numbers below must
        // be updated BY HAND after a deliberate re-measure, never by whatever
        // an incidental run happens to leave on disk.
        statements: 56,
        branches: 47,
        functions: 54,
        lines: 59,
      },
    },
    projects: [
      {
        plugins: [preact()],
        test: {
          name: 'frontend',
          // Not inherited from the root config (same as `pool` above), so it has
          // to be repeated here or the project silently runs on vitest's 5 s
          // default while the root appears to promise 15 s.
          testTimeout: 15000,
          environment: 'jsdom',
          pool: 'threads',
          include: ['src/**/*.test.{ts,tsx}', 'e2e/**/*.test.{ts,tsx}'],
          // e2e/share-data.test.ts is a Node-only handler test (node:vm +
          // node:fs readFileSync). It lives in e2e/ because Netlify would
          // otherwise bundle it from netlify/functions/, but it must run in
          // the 'backend' project — jsdom throws `URL must be of scheme file`.
          //
          // Tiga suite backend berikut pindah ke e2e/ pada 2026-10-01 dengan
          // alasan yang sama seperti share-data.test.ts (bukan bundling, tapi
          // counter beku `indexer`): tier `e2e` hanya menghitung mjs/cjs/js,
          // sehingga `.ts` di sini tidak memindahkan counter yang hanya boleh
          // di-baseline ulang team-lead. Semuanya handler-level, tanpa DOM.
          exclude: [
            'node_modules/**',
            'dist/**',
            'e2e/share-data.test.ts',
            'e2e/ai-cv-submit.test.ts',
            'e2e/kernel-metrics-histogram.test.ts',
            'e2e/applications-sync-preloaded.test.ts',
            // 2026-10-25 — tabel keputusan status lowongan: murni tanpa DOM,
            // jadi milik project 'backend'. Tanpa baris ini ia jalan dua kali.
            'e2e/job-status.test.ts',
            // Ditambahkan 2026-10-02. Keduanya handler-level TANPA DOM, jadi
            // memang milik project 'backend' — tapi yang membuat ini wajib
            // (bukan sekadar rapi) adalah `candidates-lookup-stub.test.ts`:
            // di jsdom impor relatifnya (`../../netlify/functions/...`) gagal
            // diselesaikan, dan kegagalannya muncul sebagai "Failed to resolve
            // import", bukan sebagai tes yang salah. `ai-chat-context.test.ts`
            // kebetulan LOLOS di jsdom, yang justru lebih buruk: ia menjalankan
            // suite backend di lingkungan yang bukan miliknya, dan lulusnya
            // menyembunyikan bahwa penempatannya belum terdaftar.
            'e2e/ai-chat-context.test.ts',
            'e2e/candidates-lookup-stub.test.ts',
            // Ditambahkan 2026-10-04 (QA round 2). Keduanya TANPA DOM dan harus
            // jalan di project 'backend' (node): `contact-service.test.ts`
            // meng-import service.ts yang menyentuh node:crypto/async_hooks
            // lewat kernel/log, dan `uploadGuard.test.ts` menguji modul
            // src/lib/uploadGuard.ts. Keduanya tinggal di e2e/ HANYA karena
            // counter beku `indexer` menghitung `src/**` (semua ekstensi) dan
            // `netlify/functions/**/*.ts`; `.ts` di tier e2e tidak dihitung.
            'e2e/contact-service.test.ts',
            'e2e/uploadGuard.test.ts',
            // Ditambahkan 2026-10-11 (migration 016). Handler-level, tanpa DOM:
            // membaca `schema.generated.ts` + berkas migrasi dari cakram. Tinggal
            // di e2e/ HANYA karena counter beku `indexer` menghitung
            // `netlify/functions/**/*.ts` (terukur: 292 -> 293 ts, 535 -> 536
            // berkas bila diletakkan di sana). Lihat R13f-bis: menaruhnya di
            // e2e/ TANPA baris ini membuatnya berjalan di jsdom dan terhitung
            // dua kali.
            'e2e/biodata-cols-contract.test.ts',
            // Ditambahkan 2026-10-12. Handler-level, tanpa DOM: meng-import
            // `_lib/kernel/db.ts` + `_lib/session.ts` dan membaca secret dari
            // `process.env`. Tinggal di e2e/ HANYA karena counter beku
            // `indexer` menghitung `netlify/functions/**/*.ts`; `.ts` di tier
            // e2e tidak dihitung. Lihat R13f-bis: menaruhnya di e2e/ TANPA
            // baris ini membuatnya berjalan di jsdom dan terhitung dua kali.
            'e2e/kernel-db-role.test.ts',
            // Ditambahkan 2026-10-13. Handler-level, tanpa DOM: meng-import
            // `_lib/db/berkas.ts`. Tinggal di e2e/ HANYA karena counter beku
            // `indexer` menghitung `netlify/functions/**/*.ts`. Lihat R13f-bis:
            // menaruhnya di e2e/ TANPA baris ini membuatnya berjalan di jsdom
            // dan terhitung dua kali.
            'e2e/bio-identitas.test.ts',
            // Ditambahkan 2026-10-13. Murni memindai BERKAS sebagai teks
            // (node:fs), tanpa DOM sama sekali — jadi memang milik project
            // 'backend'. Tinggal di e2e/ HANYA karena counter beku `indexer`
            // menghitung `src/**`, sehingga `.ts` baru di sana memindahkan
            // angkanya (R15). Tanpa baris ini ia jalan DUA KALI.
            'e2e/shared-anchor-targets.test.ts',
            // Ditambahkan 2026-10-13. Murni membaca BINER (sharp + node:fs),
            // tanpa DOM sama sekali — jadi memang milik project 'backend'.
            // Tinggal di e2e/ HANYA karena counter beku `indexer` menghitung
            // `src/**` (R15). Tanpa baris ini ia jalan DUA KALI.
            // Ditambahkan 2026-10-20. Murni menguji helper teks SQL
            // (scripts/lib/sql-ddl.mjs): tanpa DOM, tanpa pg, tanpa filesystem —
            // memang milik project 'backend'. Tinggal di e2e/ HANYA karena
            // counter beku `indexer` menghitung `src/**` (R15). Tanpa baris ini
            // ia jalan di jsdom dan gagal dengan "Cannot read properties of
            // undefined (reading 'config')" — yang terlihat seperti bug di tes,
            // padahal hanya lingkungan yang salah.
            'e2e/migrate-concurrently-probe.test.ts',
            // Ditambahkan 2026-10-20 (migration 018). Handler-level, TANPA DOM:
            // meng-import `_lib/db/master.ts` + `_lib/db/berkas.ts`, membaca
            // berkas migrasi dari cakram, dan di describe terakhir membuka
            // koneksi `pg` LANGSUNG ke DB (dilewati kalau kredensial tidak ada).
            // Tinggal di e2e/ HANYA karena counter beku `indexer` menghitung
            // `netlify/functions/**/*.ts`. Lihat R13f-bis: menaruhnya di e2e/
            // TANPA baris ini membuatnya berjalan di jsdom dan dihitung dua
            // kali — dan `pg` di jsdom memakai jalur browser yang salah.
            'e2e/master-light-rpc.test.ts',
            // Ditambahkan 2026-10-22. Meng-import DUA dunia sekaligus —
            // `src/lib/aiCvDraft.ts` (frontend) dan `contexts/master-data`
            // (backend) — jadi memang milik project 'backend'. Tinggal di e2e/
            // HANYA karena counter beku `indexer`; tanpa baris ini ia jalan DUA
            // KALI (R13f-bis).
            'e2e/ai-cv-column-coverage.test.ts',
            // Ditambahkan 2026-10-23. Murni membaca `dist/sitemap.xml` dan
            // `public/robots.txt` sebagai teks (node:fs), tanpa DOM — jadi
            // memang milik project 'backend'. Tinggal di e2e/ HANYA karena
            // counter beku `indexer` menghitung `src/**`; `.ts` di tier e2e
            // tidak dihitung (R15). Tanpa baris ini ia jalan DUA KALI
            // (R13f-bis).
            'e2e/sitemap-robots-agreement.test.ts',
            // Ditambahkan 2026-10-25. Meng-import `netlify/functions/_lib/db/…`
            // (backend) dan kontrak skema; tidak menyentuh DOM sama sekali.
            // Tanpa baris ini ia jalan DUA KALI (R13f-bis).
            'e2e/identity-sync.test.ts',
            // Ditambahkan 2026-10-25. Membandingkan peta kolom backend
            // (`contexts/master-data`) dengan kontrak skema; tanpa DOM.
            // Tanpa baris ini ia jalan DUA KALI (R13f-bis).
            'e2e/form-column-parity.test.ts',
            // Ditambahkan 2026-10-26. Gerbang server bank soal wawancara
            // (`surfaces/ai.ts` → `tolakKecualiSiswa`): meng-import surface
            // backend + memalsukan `contexts/identity` & `_lib/wawancara/bank`.
            // Tanpa DOM sama sekali. Tinggal di e2e/ HANYA karena `*.test.ts` di
            // dalam netlify/functions/ ikut dianggap function oleh Netlify dan
            // memindahkan counter beku `indexer`. Tanpa baris ini ia jalan DUA
            // KALI (R13f-bis) — terbukti: lolos di jsdom juga.
            'e2e/wawancara-guard.test.ts',
            // Ditambahkan 2026-10-27. Gerbang server bank kosakata
            // (`getBankKotoba` di `surfaces/ai.ts`) — meng-import surface
            // backend + memalsukan `contexts/identity` & `_lib/wawancara/bank`.
            // Tanpa DOM. Tanpa baris ini ia jalan DUA KALI (R13f-bis).
            'e2e/kotoba-guard.test.ts',
            // Ditambahkan 2026-10-27. Gerbang server bank soal matematika
            // (`getBankMatematika` di `surfaces/ai.ts`) — meng-import surface
            // backend + memalsukan `contexts/identity` & `_lib/wawancara/bank`.
            // Tanpa DOM. Tanpa baris ini ia jalan DUA KALI (R13f-bis).
            'e2e/matematika-guard.test.ts',
            // Ditambahkan 2026-10-27. Kesehatan bank soal + generator: menyentuh
            // `netlify/functions/_lib/matematika/bank.ts` (backend) DAN
            // `src/lib/matematika.ts` (frontend), tanpa DOM sama sekali — jadi
            // memang milik project 'backend'. Tanpa baris ini ia jalan DUA KALI.
            'e2e/matematika-soal.test.ts',
            // Ditambahkan 2026-10-27. Menguji modul suara `src/lib/ttsJepang.ts`
            // lewat `globalThis` — tanpa DOM sama sekali, jadi memang milik
            // project 'backend'. Tanpa baris ini ia jalan DUA KALI (R13f-bis).
            'e2e/tts-jepang.test.ts',
            // Ditambahkan 2026-10-27. Mesin penilaian Mode Simulasi — murni tanpa
            // DOM, jadi milik project 'backend'. Tanpa baris ini ia jalan DUA KALI.
            'e2e/simulasi-mensetsu.test.ts',
            // Ditambahkan 2026-10-26. Template CV "Firma Elga Pratama": membaca
            // zip template (jszip) + menambal XML, tanpa DOM. Tinggal di e2e/
            // HANYA karena counter beku `indexer` menghitung `src/**`; tanpa
            // baris ini ia jalan DUA KALI (R13f-bis).
            'e2e/rirekisho-firma.test.ts',
            // Ditambahkan 2026-10-26. Pratinjau CV (`xlsxPreviewHtml`): membaca
            // workbook hasil render dengan SheetJS, tanpa DOM. Tanpa baris ini
            // ia jalan DUA KALI (R13f-bis).
            'e2e/cv-preview.test.ts',
            // Ditambahkan 2026-10-26. Template CV "Form KINKI": membaca zip
            // template (jszip) + menambal XML, tanpa DOM. Tinggal di e2e/ HANYA
            // karena counter beku `indexer` menghitung `src/**`; tanpa baris ini
            // ia jalan DUA KALI (R13f-bis).
            'e2e/kinki.test.ts',
            // Ditambahkan 2026-10-26. Template CV 特定技能 "JIPA": sama seperti dua
            // form di atas — membaca zip template (jszip) + menambal XML, tanpa DOM.
            'e2e/jipa.test.ts',
            // Ditambahkan 2026-10-28. `cacheClear()` pada permintaan yang
            // DITOLAK: meng-import tiga handler backend, tanpa DOM. Tinggal di
            // e2e/ HANYA karena counter beku `indexer` menghitung
            // `netlify/functions/**/*.ts`; tanpa baris ini ia jalan DUA KALI
            // (R13f-bis).
            'e2e/public-cache-invalidation.test.ts',
            // Ditambahkan 2026-10-28. `masterFolder()` — aturan folder Storage
            // kandidat, penulis vs pembaca. Tanpa DOM; `.ts` di e2e/ tidak
            // dihitung counter beku `indexer`. Tanpa baris ini ia jalan DUA KALI.
            'e2e/master-folder-parity.test.ts',
            // Ditambahkan 2026-10-28. Batas baca 500 baris (mail inbox) yang
            // terpotong harus tercatat di log. Tanpa DOM; `.ts` di e2e/ tidak
            // dihitung counter beku `indexer`. Tanpa baris ini ia jalan DUA KALI.
            'e2e/read-truncation.test.ts',
            // Ditambahkan 2026-10-31. Isi bank kosakata (Bab 1–50 + 16 bidang
            // SSW): murni data + konverter kana, tanpa DOM. Tanpa baris ini ia
            // jalan di jsdom dan dihitung DUA KALI.
            'e2e/kotoba-bank.test.ts',
            // Ditambahkan 2026-12-09. Membaca `netlify.toml` + dua berkas
            // sumber sebagai TEKS (node:fs), tanpa DOM — jadi memang milik
            // project 'backend'. Tanpa baris ini ia jalan DUA KALI (R13f-bis).
            'e2e/csp-frame-sources.test.ts',
          ],
        },
      },
      {
        test: {
          name: 'backend',
          // Not inherited from the root config — see the note on the frontend
          // project above. A file-writing test (fcm-server) was observed timing
          // out at 5000 ms under full-suite load on 2026-09-12 while passing in
          // 378 ms on its own, which is what surfaced this.
          testTimeout: 15000,
          environment: 'node',
          pool: 'threads',
          /* PAGAR: gagalkan berkas tes yang MENULIS ke database non-lokal.
             `.env.local` menunjuk Neon PRODUKSI; dua suite pernah menulis 35
             baris `notifikasi_kandidat` ke sana tanpa jejak (2026-11-07).
             Lihat `netlify/functions/_lib/db/test-guard.ts`. */
          setupFiles: ['./netlify/functions/_lib/db/test-guard.setup.ts'],
          // e2e/*.test.ts ditambahkan 2026-09-11: share-data.test.ts DIPINDAH
          // keluar dari netlify/functions/ (Netlify menganggap *.test.ts di
          // sana sebagai deployable function → bundling gagal karena `vitest`
          // tidak ada di produksi). Isinya handler-level, bukan browser, jadi
          // harus di project 'node' ini — BUKAN di project frontend (jsdom):
          // ia memakai node:vm + node:fs dan readFileSync ke source CJS.
          include: [
            'netlify/functions/**/*.test.ts',
            'shared/**/*.test.ts',
            'e2e/**/*.test.ts',
          ],
          exclude: ['node_modules/**', 'dist/**', 'netlify/functions/.netlify-built/**'],
        },
      },
      {
        test: {
          // Code index (docs/CODE_INDEX_DESIGN.md). pool: 'threads' is required
          // on Windows — same hang lesson as the backend project above.
          name: 'indexer',
          // Real-tree suites (buildIndex now runs the checker-backed deep
          // tier, ~2-9 s per build) need more than the 5 s vitest default.
          //
          // 60 s -> 180 s (2026-10-04, QA round 2). The five real-tree suites
          // (build, exportTables, resolve, tier2, validate) each rebuild the
          // whole repo, and 60 s sat ON their runtime, so a full-suite run was a
          // coin flip: under parallel file execution they starved each other and
          // blew the cap. MEASURED escalated (round 1): validate 61.9 s,
          // build 51.7 s, tier2 26.8 s — the heaviest already EXCEEDED 60 s on
          // its own, so this was a too-tight cap, not only a parallelism artifact.
          // 180 s is ~3x the worst isolated measurement: headroom for the
          // parallel-contention flake and a slower CI runner, while still
          // bounding a genuine hang (the reason the cap exists at all). The two
          // suites that also set an inline `{ timeout: TIMEOUT }` (validate,
          // tier2) were raised to match, or the inline value would still cap them.
          testTimeout: 180000,
          // SERIALIZE the real-tree suites — this, not the timeout, is what
          // de-flakes them. MEASURED 2026-10-04: run TOGETHER under parallel
          // file execution, `build.test.ts` ("is deterministic across builds")
          // and `validate.test.ts` (disagreeBoundNoCompiler 5 vs 0) FAIL; run
          // ALONE, both PASS (37.1 s / 45.5 s, all green). The failures are
          // cross-suite interference under CPU contention (validate.ts:553 also
          // writes the shared indexer/validate-report.json), NOT a content
          // regression — so a longer timeout cannot fix them, the files simply
          // must not run at the same time. `fileParallelism: false` runs this
          // project's files one at a time.
          fileParallelism: false,
          environment: 'node',
          pool: 'threads',
          include: ['indexer/**/*.test.ts'],
          exclude: ['node_modules/**', 'dist/**', 'indexer/dist/**'],
        },
      },
    ],
  },
});
