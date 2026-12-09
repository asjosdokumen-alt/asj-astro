/**
 * apiClient.ts — Centralized API wrapper with auto-inject session token
 *
 * Routes actions to surface-specific Netlify functions via apiEndpoint.ts.
 * Unknown actions fall back to bridge-links (catch-all).
 *
 * Surface-specific routing enables concurrent scaling:
 * auth requests don't block AI processing, public reads don't contend with writes.
 */
import { authStore, logout } from '../store/authReactive';
import { showToast } from '../components/Toast';
import { getEndpoint } from './apiEndpoint';
import { navigateTo } from './navigate';
import { enqueueOffline, registerOutboxSync } from './offlineOutbox';
import { isNeonDataApiHost } from './supabaseHost';

/**
 * Dibaca sekali di module scope. `PUBLIC_*` di-bake saat build, jadi nilainya
 * tidak berubah selama satu bundel hidup.
 */
const SUPABASE_URL = (import.meta.env.PUBLIC_SUPABASE_URL as string) || '';

/** SWR-lite cache — sessionStorage with TTL (matching legacy api-client.ts) */
const READ_CACHE_TTL_MS = 30 * 1000; // 30 seconds freshness
const CACHEABLE_READS = new Set([
  'getAppData', 'cekDataPelamar', 'getMasterDataByWa',
  'getDrafCvMaster', 'getShareData', 'getJobsPublic',
  'getJadwalList', 'getConfigDropdown', 'getWaTemplates',
  'getAgendaAdmin', 'getApplicantDetail',
]);

/**
 * Aksi tulis yang AMAN ditunda lalu diulang saat jaringan kembali.
 *
 * Isinya sengaja satu, dan syarat masuknya bukan "sering dipakai" melainkan
 * "dikirim dua kali menghasilkan keadaan yang sama". `simpanUpdateMaster`
 * adalah upsert per nomor WA. Aksi yang menambah baris baru tidak boleh masuk —
 * lihat catatan di badan `apiClient`.
 */
const REPLAYABLE_OFFLINE = new Set(['simpanUpdateMaster']);

/**
 * Aksi baca yang hasilnya disimpan di PERANGKAT supaya masih terbaca offline.
 *
 * Kenapa hanya `getJobsPublic`: rute lain punya shell yang sudah di-cache
 * service worker, tetapi daftar lowongan datang dari API — offline, tabelnya
 * kosong dan `/loker` jadi satu-satunya halaman yang benar-benar mati. Yang
 * disimpan hanya data PUBLIK (bukan PII kandidat), jadi tidak perlu dikunci per
 * sesi seperti cache baca biasa.
 */
const OFFLINE_READABLE = new Set(['getJobsPublic']);
const OFFLINE_READ_PREFIX = 'asj_offline_read_';
/** localStorage ±5 MB per origin; satu payload di atas ini tidak layak disimpan. */
const OFFLINE_READ_MAX_CHARS = 800_000;
/** Lowongan sebulan lalu bukan "data terakhir" — itu data yang salah. */
const OFFLINE_READ_MAX_AGE_MS = 30 * 24 * 60 * 60 * 1000;

// PR3 (playbook Day 1–30): cache keys must carry session identity, not just
// (action, args) — sessionStorage survives in-tab account switches, so a
// cached kandidat/admin read used to be served to the next user of the same
// tab. The tag is a short hash OF the token (never the token itself); the
// whole cache is also dropped on every login/logout flip (subscribe below).
//
// DIEPORT 2026-10-22: `store/adminData` punya cache modul sendiri (payload
// admin 107 KB, TTL 5 menit) dan cache itu TIDAK hidup di sessionStorage,
// jadi pembersihan di bawah tidak menyentuhnya. Ia memakai tag yang sama
// supaya satu tab yang berganti akun tidak menyajikan payload akun sebelumnya.
export function tokenTag(): string {
  try {
    const t = authStore.get().sessionToken;
    if (!t) return 'anon';
    let h = 0x811c9dc5; // FNV-1a 32-bit
    for (let i = 0; i < t.length; i++) {
      h ^= t.charCodeAt(i);
      h = Math.imul(h, 0x01000193) >>> 0;
    }
    return 's' + h.toString(36) + (t.length % 97);
  } catch {
    return 'anon';
  }
}

function getCacheKey(action: string, args: unknown[]): string {
  return 'asj_cache_' + tokenTag() + '_' + action + ':' + JSON.stringify(args || []);
}
function getCached(action: string, args: unknown[]): unknown | null {
  try {
    const hitStr = sessionStorage.getItem(getCacheKey(action, args));
    if (hitStr) {
      const hit = JSON.parse(hitStr);
      if (Date.now() - hit.at < READ_CACHE_TTL_MS) return hit.value;
      sessionStorage.removeItem(getCacheKey(action, args));
    }
  } catch {}
  return null;
}
function setCache(action: string, args: unknown[], value: unknown): void {
  try {
    sessionStorage.setItem(getCacheKey(action, args), JSON.stringify({ at: Date.now(), value }));
  } catch {}
}
function invalidateCache(action?: string): void {
  try {
    const prefix = action ? 'asj_cache_' + tokenTag() + '_' + action + ':' : 'asj_cache_';
    for (let i = sessionStorage.length - 1; i >= 0; i--) {
      const key = sessionStorage.key(i);
      if (key && key.startsWith(prefix)) sessionStorage.removeItem(key);
    }
  } catch {}
}

/**
 * Simpan hasil baca terakhir ke localStorage (bertahan setelah tab ditutup).
 *
 * Diam saja kalau kuota penuh, mode privat, atau payload terlalu besar: ini
 * kemudahan offline, bukan syarat agar aplikasi bekerja.
 */
function saveOfflineRead(action: string, value: unknown): void {
  if (!OFFLINE_READABLE.has(action)) return;
  try {
    const raw = JSON.stringify({ at: Date.now(), value });
    if (raw.length > OFFLINE_READ_MAX_CHARS) return;
    localStorage.setItem(OFFLINE_READ_PREFIX + action, raw);
  } catch {
    /* kuota penuh / localStorage diblokir */
  }
}

/** Hasil baca terakhir, atau `null` kalau tidak ada / kedaluwarsa / rusak. */
function readOfflineRead(action: string): unknown | null {
  if (!OFFLINE_READABLE.has(action)) return null;
  try {
    const raw = localStorage.getItem(OFFLINE_READ_PREFIX + action);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as { at?: unknown; value?: unknown };
    if (typeof parsed?.at !== 'number') return null;
    if (Date.now() - parsed.at > OFFLINE_READ_MAX_AGE_MS) return null;
    return parsed.value ?? null;
  } catch {
    return null;
  }
}

// PR3: drop the whole read cache when the session identity flips (logout OR
// login). Checked lazily on each apiClient call instead of subscribing to
// authStore — the only reader of this cache is apiClient itself, so
// invalidating at call time is observably identical and avoids depending on
// store subscription shape (several test double stores only expose get/set).
let lastSeenIdentity: boolean | null = null;
function invalidateOnIdentityFlip(): void {
  try {
    const identity = authStore.get().isLoggedIn;
    if (lastSeenIdentity !== null && identity !== lastSeenIdentity) {
      invalidateCache();
    }
    lastSeenIdentity = identity;
  } catch { /* store unavailable — nothing to invalidate */ }
}

const FALLBACK_ENDPOINT = '/.netlify/functions/bridge-links';

// P7 fix: Cache Supabase token to avoid extra round trip on every API call.
let cachedToken: string | null = null;
let tokenCachedAt = 0;
/**
 * The `authStore` token `cachedToken` belongs to.
 *
 * WHY THIS EXISTS
 * ---------------
 * The 60 s TTL alone outlived the session. `logout()` resets the store, but
 * nothing here observed that: user A logs out, user B logs in in the same tab
 * (client-side navigation, no reload), `isLoggedIn` is true again — and for up
 * to a minute every request is sent with **A's** token, in the `Authorization`
 * header AND in the `sessionToken` field of the body. That is a session-bleed
 * between accounts, not just a stale read.
 *
 * `invalidateOnIdentityFlip()` below already drops the READ cache on the same
 * transition; the token cache was the one that was missed. `store/adminData.ts`
 * solves the same problem with `tokenTag()`; here the raw store token is enough,
 * because it is only ever compared, never persisted.
 */
let cachedFor = '';
const TOKEN_CACHE_TTL_MS = 60_000; // 60s — shorter than session lifetime

// P6 fix: Track write generation to detect stale-cache race.
// When a non-cacheable action runs, bump the generation. A stale read
// that finishes after the write will see the bumped generation and
// refuse to cache its now-stale result.
let writeGeneration = 0;

// P8 fix: upper bound on every request. See the comment at the fetch below —
// without this, a stalled connection held the caller's spinner forever.
const REQUEST_TIMEOUT_MS = 20_000;

interface ApiResponse<T = any> {
  success: boolean;
  sessionInvalid?: boolean;
  error?: string;
  message?: string;
  data?: T;
  [key: string]: unknown;
}

/**
 * The Error this client throws for a non-2xx answer — the server's own verdict,
 * carried alongside its message.
 *
 * `message` is the part every existing caller already used, and it is unchanged.
 * The extra fields exist because a message cannot express "the AI provider is
 * down": that arrives as `code: 'AI_UNAVAILABLE'` on a 503, and three surfaces
 * (AiCvForm, SiswaBaruForm, AdminAiCopilot) render AiUnavailableBanner from it.
 * While the code was dropped here, those callers had no way to see it except by
 * keeping their own `fetch` — which is exactly why they never moved.
 */
export interface ApiError extends Error {
  /** HTTP status the server answered with. */
  status?: number;
  /** Server error code, e.g. `AI_UNAVAILABLE`, `VALIDATION_FAILED`. */
  code?: string;
  /** Seconds the server asked the caller to wait, when it said so. */
  retryAfter?: number;
}

function apiError(
  message: string,
  extra: { status: number; code?: string; retryAfter?: number },
): ApiError {
  const err = new Error(message) as ApiError;
  err.status = extra.status;
  if (extra.code) err.code = extra.code;
  if (extra.retryAfter !== undefined) err.retryAfter = extra.retryAfter;
  return err;
}

/**
 * `exp` (detik epoch) dari payload token sesi, atau `null` kalau tidak terbaca.
 *
 * Token sesi adalah `base64url(payload).hmac` (`_lib/session.ts`), jadi klien
 * bisa tahu kapan ia kedaluwarsa TANPA bertanya ke server. Itu yang membuat
 * penyegaran bisa dilakukan SEBELUM permintaan dikirim, bukan sesudah ditolak.
 */
function sessionExpiry(token: string): number | null {
  const body = String(token || '').split('.')[0];
  if (!body) return null;
  try {
    const b64 = body.replace(/-/g, '+').replace(/_/g, '/');
    const padded = b64 + '='.repeat((4 - (b64.length % 4)) % 4);
    if (typeof atob !== 'function') return null;
    const payload = JSON.parse(atob(padded)) as { exp?: unknown };
    return typeof payload?.exp === 'number' ? payload.exp : null;
  } catch {
    return null;
  }
}

/** Segarkan sesi kalau sisa umurnya tinggal sedikit. */
const REFRESH_MARGIN_S = 60;

/**
 * Satu penyegaran untuk semua permintaan yang menunggu.
 *
 * Tanpa ini, sepuluh permintaan yang berjalan bersamaan saat token hampir habis
 * akan menembak sepuluh kali `refreshKandidatSession` — dan karena server tidak
 * menyimpan status, semuanya sah, jadi tidak ada yang menolak; hasilnya hanya
 * sepuluh token yang saling menimpa.
 */
let refreshing: Promise<string | null> | null = null;

/**
 * Minta token sesi baru dengan token penyegar (7 hari).
 *
 * `fetch` langsung, BUKAN `call()`: `call()` memanggil `getFreshToken()` di
 * awal, jadi menyegarkan lewat jalur itu adalah rekursi. Permintaan ini juga
 * tidak butuh `Authorization` — buktinya ada di payload.
 *
 * @returns token sesi baru, atau `null` kalau tidak ada penyegar / gagal.
 */
async function refreshSessionToken(): Promise<string | null> {
  if (refreshing) return refreshing;
  const st = authStore.get();
  if (!st.isLoggedIn || !st.refreshToken) return null;
  const action = st.role === 'admin' ? 'refreshAdminSession' : 'refreshKandidatSession';
  refreshing = (async () => {
    try {
      const res = await fetch(getEndpoint(action), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action, payload: [st.refreshToken], sessionToken: '' }),
        // Same hole as P8, in the one path that bypasses `call()`: a stalled
        // connection here left `refreshing` set forever, and because every
        // caller awaits `refreshing`, the WHOLE app stopped issuing requests
        // with no error and no retry. Bounded for the same reason and with the
        // same number as a normal call.
        signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
      });
      if (!res.ok) return null;
      const data = (await res.json()) as { success?: boolean; sessionToken?: string };
      const next = data?.success && data.sessionToken ? data.sessionToken : '';
      if (!next) return null;
      authStore.set({ ...authStore.get(), sessionToken: next, lastChecked: Date.now() });
      return next;
    } catch {
      return null;
    } finally {
      refreshing = null;
    }
  })();
  return refreshing;
}

/**
 * Perpanjang sesi diam-diam (keputusan pemilik A3, 2026-10-29).
 *
 * Sampai 2026-10-29 server tidak pernah menerbitkan token penyegar, jadi sesi
 * mati keras 24 jam setelah login. Sekarang token itu ada, dan di sini ia
 * dipakai: begitu sisa umur token sesi di bawah satu menit, token baru diminta
 * SEBELUM permintaan berangkat — pengguna tidak melihat "Sesi expired" sama
 * sekali selama masih di dalam jendela 7 hari penyegar.
 *
 * Kalau penyegaran gagal (penyegar kedaluwarsa, atau server menolak), token lama
 * dikembalikan apa adanya: jalur gagal tetap sama seperti sebelumnya, dan
 * `sessionInvalidVerdict()` yang memutuskan logout.
 */
async function ensureSessionFresh(token: string): Promise<string> {
  const exp = sessionExpiry(token);
  if (exp === null) return token;
  if (exp - Math.floor(Date.now() / 1000) > REFRESH_MARGIN_S) return token;
  return (await refreshSessionToken()) || token;
}

/**
 * Get the freshest session token — checks Supabase first if configured.
 */
async function getFreshToken(): Promise<string> {
  const now = Date.now();
  const sessionToken = authStore.get().sessionToken || '';
  // P7 fix: Return cached token if still fresh, avoiding a round trip per request.
  // …but ONLY for the session that filled the cache. Keying on `cachedFor` is
  // what stops the 60 s window from spanning a logout → login switch; see the
  // note on `cachedFor`.
  if (cachedToken && cachedFor === sessionToken && now - tokenCachedAt < TOKEN_CACHE_TTL_MS) {
    return cachedToken;
  }
  cachedToken = null;

  // Loaded on demand: this module is imported by `App.tsx`, which the landing
  // page hydrates with `client:load`. A static edge here put the whole Supabase
  // auth client (213 KB raw / 56 KB gzip, measured in the built island graph)
  // on the critical path of a page whose first job is to render a hero for an
  // anonymous visitor. Nothing else in this file needs it.
  //
  // …dan jangan unduh sama sekali kalau host-nya tidak punya server auth.
  // Sejak cutover 2026-10-25 `PUBLIC_SUPABASE_URL` menunjuk Neon Data API, yang
  // tidak melayani `/auth/v1`; `isSupabaseConfigured()` di bawah akan menjawab
  // `false` dan chunk 56 KB gzip itu terbuang untuk SETIAP pengguna yang login.
  // Predikatnya diimpor dari `./supabaseHost` (tanpa impor) supaya pemeriksaan
  // ini sendiri tidak menarik modul berat itu.
  if (isNeonDataApiHost(SUPABASE_URL)) return ensureSessionFresh(sessionToken);

  const { supabase, isSupabaseConfigured } = await import('./supabase');
  if (isSupabaseConfigured()) {
    try {
      const { data: { session } } = await supabase.auth.getSession();
      if (session?.access_token) {
        cachedToken = session.access_token;
        cachedFor = sessionToken;
        tokenCachedAt = now;
        return cachedToken;
      }
    } catch { /* fall through */ }
  }
  return ensureSessionFresh(sessionToken);
}

/**
 * One place for the dead-session verdict, so the two call sites cannot drift.
 *
 * A session that has expired is reported by the backend as
 * `{ success:false, sessionInvalid:true, message:'Sesi … tidak valid' }`, and the
 * function wrapper maps `success === false` to **HTTP 400**
 * (netlify-wrapper.ts). Measured against production on 2026-09-17: both
 * `getDrafCvMaster` and `updateKandidatSuper` answer **400 + sessionInvalid** with
 * a bogus token. The `success:true` variant exists too (catalog/service.ts) and
 * arrives as 200.
 *
 * So the signal has to be honoured on BOTH paths. Until this was added, the
 * check lived only on the 2xx path, which meant `onSessionInvalid` — including
 * its `'logout'` default — never fired for a real expiry: the user stayed
 * "logged in" holding a dead token and simply saw an error.
 */
function sessionInvalidVerdict(onSessionInvalid: 'logout' | 'throw'): never {
  if (onSessionInvalid === 'logout') {
    showToast('Sesi expired. Silakan login kembali.', 'error');
    logout();
    navigateTo('/');
  }
  throw new Error('Session expired');
}

/**
 * Build the text for the generic error toast.
 *
 * The old body was a single line — `showToast('Network error: ' + message)` —
 * and it produced the toast the owner screenshotted on 2026-10-11 when closing
 * a job:
 *
 *     Network error: Server sedang sibuk.
 *     Coba lagi beberapa saat lagi.
 *
 * Three things are wrong with that, and they are the same three things:
 *
 *   1. It calls the incident a "Network error" even when the request reached
 *      the server and the server answered. `shedResponse()` (kernel/admission)
 *      returns HTTP 503 with a complete Indonesian sentence; the client's own
 *      network never failed. Mislabelling it sends the user to check their
 *      connection, which is not where the problem is.
 *   2. It prefixes onto a message that is ALREADY a complete sentence, so the
 *      result reads like two sentences glued together. The server text is the
 *      useful half; the prefix is noise that also truncates the visible text.
 *   3. It drops `retryAfter`, which the server bothered to send (2s for P1,
 *      5s for P2, 10s for P3 — `SHED_AT` in kernel/admission.ts). The user is
 *      told "try again in a moment" with no idea how long a moment is.
 *
 * So: when the server supplied a message, show it verbatim and add the retry
 * hint. Reserve the "Network error:" prefix for the case it actually describes
 * — an error carrying no server message, i.e. `fetch` never reached the server.
 *
 * Deliberately NOT an automatic retry. Re-issuing a shed write is a correctness
 * question (the caller may have moved on, the payload may have been edited),
 * and silently retrying a `ubahStatusJob` is not this function's call to make.
 * Telling the user when to retry is; doing it behind their back is not.
 */
function toastTextFor(err: unknown, message: string): string {
  const apiErr = err as ApiError;
  const fromServer = typeof apiErr?.status === 'number' && message.trim().length > 0;
  if (!fromServer) return 'Network error: ' + (message || 'Unknown');

  // Only a shed/throttled response names a delay; a plain 400 does not.
  const retry = typeof apiErr.retryAfter === 'number' && apiErr.retryAfter > 0
    ? ` (coba lagi dalam ${apiErr.retryAfter} detik)`
    : '';
  return message + retry;
}

/**
 * Core fetch wrapper — routes actions to surface-specific endpoints
 */
export async function apiClient<T = ApiResponse>(
  action: string,
  args: unknown[] = [],
  options: {
    requireAuth?: boolean;
    onSessionInvalid?: 'logout' | 'throw';
    /**
     * Suppress the client's own error toast.
     *
     * For callers that OWN their error presentation — a contextual message
     * ("Gagal upload <jenis>."), a field-level error, a retry affordance. The
     * client still THROWS, so the caller catches and can read `err.message`,
     * which now carries the server's own message. Without this, converting such
     * a caller means the user sees TWO toasts for ONE failure: the client's and
     * the caller's.
     *
     * Deliberately narrow: it affects only the network/HTTP error toast below.
     * A logout on `onSessionInvalid` is a global action, not this caller's
     * message to own, so it still reports.
     */
    silent?: boolean;
    /**
     * Skip the read cache for THIS call, and refresh it with the result.
     *
     * Needed by callers that must see fresh data even though their action is in
     * CACHEABLE_READS — the case that forced this option: `fetchMailFromAPI` is
     * called AFTER marking a message read or deleted, and a 30 s stale payload
     * there makes the admin's own write look like it did nothing.
     *
     * It is a bypass, not an invalidation: the fresh value is still written to
     * the cache, so the next ordinary caller benefits instead of refetching.
     */
    force?: boolean;
    /**
     * The caller's own cancellation, combined with this call's timeout.
     *
     * A component that aborts on unmount has to be able to cancel an in-flight
     * request. Until this option existed it had to keep its own `fetch` to do so,
     * and `CandidateProfileModal` was the last site held open on purpose rather
     * than forgotten.
     *
     * The distinction that matters: an abort from HERE is not a failure. It is a
     * cancellation the caller asked for, so it rethrows an `AbortError` and never
     * toasts. Our own timeout IS a failure and still says so. Conflating the two
     * would make every unmount pop a spurious "timed out" toast.
     *
     * Combined with an `abort` listener rather than `AbortSignal.any()`, which is
     * too new for the older Android browsers this app still serves.
     */
    signal?: AbortSignal;
  } = {}
): Promise<T> {
  const {
    requireAuth = true,
    onSessionInvalid = 'logout',
    silent = false,
    force = false,
    signal,
  } = options;

  // PR3: identity flip since the last call (logout/login) → clear stale reads.
  invalidateOnIdentityFlip();

  // SWR-lite: return cached result for read-only actions
  if (CACHEABLE_READS.has(action)) {
    // `force` skips the READ only. The fresh value is still written below, so a
    // forced call REFRESHES the cache for everyone instead of bypassing it —
    // which is what a post-write refresh actually wants.
    if (!force) {
      const cached = getCached(action, args);
      if (cached) return cached as T;
    }
  } else {
    // P5 fix: write actions never match cache keys (only CACHEABLE_READS are
    // cached), so clear the whole asj_cache_ prefix — targeted invalidation
    // was a silent no-op that left stale reads for 30s TTL.
    invalidateCache();
    // P6 fix: Bump generation so any in-flight reads skip caching stale data.
    writeGeneration++;
  }

  // P6 fix: Capture generation at request start for stale-cache detection.
  const genAtStart = writeGeneration;

  const { isLoggedIn } = authStore.get();
  const sessionToken = await getFreshToken();

  if (requireAuth && (!isLoggedIn || !sessionToken)) {
    if (onSessionInvalid === 'logout') {
      showToast('Sesi tidak valid. Silakan login kembali.', 'error');
      logout();
      navigateTo('/');
    }
    throw new Error('No valid session');
  }

  // Route to surface-specific endpoint
  const endpoint = getEndpoint(action);
  const headers: Record<string, string> = { 'Content-Type': 'application/json' };
  if (sessionToken) headers['Authorization'] = 'Bearer ' + sessionToken;

  const body = JSON.stringify({ action, payload: args, sessionToken });

  // ─── Offline outbox (Background Sync) ─────────────────────────────────────
  //
  // HANYA aksi di bawah, dan HANYA kalau perangkat sudah tahu ia offline
  // SEBELUM permintaan berangkat. Dua batasan itu disengaja:
  //
  //   1. `simpanUpdateMaster` adalah UPSERT per nomor WA (alias
  //      `handleSubmitMasterForm`). Mengirimnya dua kali menghasilkan baris yang
  //      sama persis, jadi menunda lalu mengulang tidak mengubah arti apa pun.
  //      Aksi yang membuat baris baru (`submitDataAsj`, `submitDaftarSiswa`)
  //      TIDAK boleh masuk daftar ini: antrean yang terkirim dua kali akan
  //      membuat lamaran ganda, dan itu kerugian yang lebih besar daripada satu
  //      isian yang hilang.
  //   2. `navigator.onLine === false` diperiksa SEBELUM fetch, bukan sesudah
  //      gagal. Artinya permintaan tidak pernah meninggalkan perangkat, sehingga
  //      tidak ada kemungkinan server sudah menerimanya lalu kita kirim lagi.
  //
  // Jawabannya `success: true, queued: true` — bukan error — karena datanya
  // memang tersimpan (di perangkat) dan akan dikirim otomatis. Toast-nya
  // mengatakan itu apa adanya; kalau pengurasan nanti gagal, `sw.js`
  // mengirim `ASJ_OUTBOX_DRAINED` dan halaman memberi tahu pengguna.
  if (REPLAYABLE_OFFLINE.has(action) && typeof navigator !== 'undefined' && navigator.onLine === false) {
    const queued = await enqueueOffline({ url: endpoint, headers, body, action });
    if (queued) {
      if (!silent) {
        showToast('Sedang offline — perubahan disimpan di perangkat dan dikirim otomatis saat online.', 'info');
      }
      // Tidak di-`await`: pendaftaran Background Sync tidak boleh menahan
      // jawaban ke pemanggil, dan kegagalannya sudah ditangani di dalam.
      void registerOutboxSync();
      return { success: true, queued: true } as unknown as T;
    }
    // IndexedDB tidak tersedia ⇒ jatuh ke jalur lama di bawah (fetch akan gagal
    // dan pemanggil menerima pesan jaringan seperti sebelumnya).
  }

  // A fresh controller per call: a module-level one would be shared across
  // concurrent requests, so one timeout would abort every other in-flight call.
  const controller = new AbortController();

  // The caller's signal cancels the request too. Remember WHY we aborted, so the
  // catch below can tell a cancellation apart from our own timeout — see the
  // note on the `signal` option.
  let callerAborted = false;
  const onCallerAbort = () => {
    callerAborted = true;
    controller.abort();
  };
  if (signal) {
    if (signal.aborted) onCallerAbort();
    else signal.addEventListener('abort', onCallerAbort, { once: true });
  }

  // P8 fix — the request had NO upper bound, so a stalled connection left the
  // caller's spinner turning forever with no error and no way out. That is the
  // "menu Tambah Job loading terus" report: TabTambah gates its whole form on
  // `loading`, which only clears in `finally` — correct, but `finally` never
  // runs while `fetch` is still pending.
  //
  // The legacy api-client.ts this was ported from had the same hole (three raw
  // `fetch` calls, zero AbortController), so this is inherited, not introduced.
  // Absence of a timer is invisible in code review precisely because it is an
  // absence — which is why it survived the port.
  //
  // 20s is chosen against real behaviour, not taste: the measured p100 for
  // getAppData is ~1s, and Netlify Functions default to a 10s synchronous
  // limit, so a request still open at 20s is dead, not slow.
  const timeoutId = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);
  const opts = (signal: AbortSignal) => ({ method: 'POST', headers, body, signal });

  try {
    let res = await fetch(endpoint, opts(controller.signal));

    // If surface endpoint returns 404, retry with bridge-links fallback
    if (res.status === 404 && endpoint !== FALLBACK_ENDPOINT) {
      res = await fetch(FALLBACK_ENDPOINT, opts(controller.signal));
    }

    if (!res.ok) {
      // SURFACE THE SERVER'S OWN MESSAGE, don't paraphrase the status line.
      //
      // This used to throw `HTTP 400: Bad Request` and nothing else, which threw
      // away the reason the caller actually needs. The functions return errors
      // as `{ success:false, error:"Nomor ini belum terdaftar" }` with a REAL
      // http status (non-negotiable #6: never 200 + success:false), so the body
      // is the only place that message exists — the status line is a category,
      // not an explanation. Every caller that wanted the real message had to
      // keep its own `fetch` to get it, which is how 23 call sites ended up
      // outside this client in the first place.
      //
      // Best-effort parse on purpose: a non-JSON body is normal here (a CDN 502
      // is HTML), and a parse failure must not replace one error with a
      // different, more confusing one.
      let detail = '';
      let sessionInvalid = false;
      let code = '';
      let retryAfter: number | undefined;
      try {
        const body = (await res.json()) as {
          error?: unknown;
          message?: unknown;
          sessionInvalid?: unknown;
          code?: unknown;
          retryAfter?: unknown;
        } | null;
        const raw = body && (body.error ?? body.message);
        if (typeof raw === 'string' && raw.trim()) detail = raw.trim();
        sessionInvalid = body?.sessionInvalid === true;
        // The code rides alongside the message, not instead of it. A caller that
        // only wants text keeps reading `.message` and sees no change.
        if (typeof body?.code === 'string' && body.code.trim()) code = body.code.trim();
        if (typeof body?.retryAfter === 'number') retryAfter = body.retryAfter;
      } catch {
        /* not JSON — fall through to the status line */
      }
      // THE DEAD SESSION ARRIVES HERE, not on the 2xx path — see
      // sessionInvalidVerdict() above for the measured proof. Checking only the
      // 2xx path made `onSessionInvalid` a no-op in practice.
      if (sessionInvalid) sessionInvalidVerdict(onSessionInvalid);
      throw apiError(detail || `HTTP ${res.status}: ${res.statusText}`, {
        status: res.status,
        code,
        retryAfter,
      });
    }

    const data: ApiResponse<T> = await res.json();

    if (data.sessionInvalid) {
      // `onSessionInvalid: 'throw'` — pembaca yang sudah punya gerbang sendiri
      // (mis. panel admin) menangani sesi mati secara lokal; hanya `throw` yang
      // terjadi, tanpa toast/logout/redirect global. Jawaban sessionInvalid juga
      // TIDAK di-cache (throw terjadi sebelum setCache) — memang benar begitu.
      //
      // Jalur ini untuk varian `success:true, sessionInvalid:true`
      // (catalog/service.ts), yang memang datang sebagai 200.
      sessionInvalidVerdict(onSessionInvalid);
    }

    if (CACHEABLE_READS.has(action)) {
      // P6 fix: Only cache if no write happened during the fetch.
      if (genAtStart === writeGeneration) {
        setCache(action, args, data);
      }
      // Salinan yang bertahan lebih lama dari tab ini — lihat OFFLINE_READABLE.
      saveOfflineRead(action, data);
    }
    return data as T;
  } catch (err: unknown) {
    // An abort surfaces as a DOMException named 'AbortError' with a message the
    // user cannot act on ("The operation was aborted"). Name the real cause so
    // the toast says what happened rather than leaking a browser string.
    if (err instanceof Error && err.name === 'AbortError') {
      // Two very different causes, and conflating them is a real bug: a component
      // that aborts on unmount would pop "timed out". A caller-initiated abort is
      // a cancellation, so it is rethrown as-is for the caller to ignore.
      if (callerAborted) throw err;
      const msg = `Request timed out after ${REQUEST_TIMEOUT_MS / 1000}s (${action})`;
      if (!silent) showToast('Network error: ' + msg, 'error');
      throw new Error(msg);
    }
    const message = err instanceof Error ? err.message : String(err);
    if (message === 'No valid session' || message === 'Session expired') throw err;

    // ─── Offline: pakai salinan terakhir dari perangkat ─────────────────────
    //
    // Hanya kegagalan TINGKAT JARINGAN (`status` kosong). Jawaban HTTP 4xx/5xx
    // tetap dilempar: server sudah menjawab, dan menggantinya dengan data lama
    // akan menyembunyikan penolakan yang sebenarnya.
    if (OFFLINE_READABLE.has(action) && !(err as ApiError).status) {
      const cached = readOfflineRead(action);
      if (cached) {
        if (!silent) showToast('Sedang offline — menampilkan daftar lowongan terakhir.', 'info');
        return cached as T;
      }
    }

    // `silent` callers own their error UI; the throw below still carries the
    // server's message (see the !res.ok branch above), so nothing is lost.
    if (!silent) showToast(toastTextFor(err, message), 'error');
    throw err;
  } finally {
    // Always clear, on every path — success, HTTP error, abort and rethrow.
    // Without this the timer outlives the request and can abort a LATER call
    // that reused the module-level controller identity by accident.
    clearTimeout(timeoutId);
    // The caller's signal outlives this call (it belongs to a component), so the
    // listener must not — otherwise every request leaves one behind on a signal
    // that a long-lived effect keeps reusing.
    if (signal) signal.removeEventListener('abort', onCallerAbort);
  }
}

/**
 * Convenience methods for common patterns
 */
export const api = {
  call: apiClient,
  get(
    action: string,
    args: unknown[] = [],
    options: { silent?: boolean; force?: boolean; signal?: AbortSignal } = {},
  ) {
    return apiClient(action, args, { requireAuth: false, ...options });
  },
  secure(
    action: string,
    args: unknown[] = [],
    options: {
      onSessionInvalid?: 'logout' | 'throw';
      silent?: boolean;
      force?: boolean;
      signal?: AbortSignal;
    } = {},
  ) {
    return apiClient(action, args, { requireAuth: true, ...options });
  },
};

export default api;
