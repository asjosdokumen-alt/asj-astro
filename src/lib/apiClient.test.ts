// ==========================================
// TESTS: apiClient — cache keyed by session identity (playbook Day 1–30 PR3)
//
// The SWR-lite read cache used to be keyed by (action, args) only. sessionStorage
// survives an in-tab account switch, so a cached getAppData('kandidat')/'admin'
// payload (PII, candidate rows) was served to whoever logged in next in the
// same tab. Invariant pinned here:
//   1. Same action+args + different session → separate cache entries (a
//      logged-out call never serves a logged-in payload and vice versa).
//   2. Login/logout flip clears the whole asj_cache_ set.
//   3. Cache keys carry a tag OF the token, never the token itself.
// ==========================================
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { readFileSync } from 'node:fs';

type AuthState = { isLoggedIn?: boolean; sessionToken?: string };
let state: AuthState = { isLoggedIn: false, sessionToken: '' };

/**
 * Supabase auth, switchable per test.
 *
 * The token cache (P7) is only FILLED on the Supabase branch — with Supabase
 * disabled `getFreshToken()` returns the store token directly and never caches
 * anything, so a test that leaves this off cannot exercise the cache at all
 * (measured: the first version of the token-cache test passed on the BUGGY
 * code for exactly that reason).
 */
let sb: { configured: boolean; token: string | null; calls: number } = {
  configured: false,
  token: null,
  calls: 0,
};

vi.mock('../store/authReactive', () => ({
  authStore: {
    get: () => state,
    set: () => {},
    listen: () => () => {},
  },
  logout: vi.fn(),
}));
vi.mock('./supabase', () => ({
  supabase: {
    auth: {
      getSession: async () => {
        sb.calls += 1;
        return { data: { session: sb.token ? { access_token: sb.token } : null } };
      },
    },
  },
  isSupabaseConfigured: () => sb.configured,
}));
vi.mock('../components/Toast', () => ({ showToast: vi.fn() }));

import { apiClient, type ApiError } from './apiClient';
// Mocked above (vi.mock is hoisted), so this is the spy, not the real toast.
import { showToast } from '../components/Toast';

const RESP = { success: true, jobs: [{ code: 'TG1', nama: 'KANDIDAT PII' }] };

function asjCacheKeys(): string[] {
  const keys: string[] = [];
  for (let i = 0; i < sessionStorage.length; i++) {
    const k = sessionStorage.key(i);
    if (k && k.startsWith('asj_cache_')) keys.push(k);
  }
  return keys;
}

beforeEach(() => {
  sessionStorage.clear();
  // Salinan offline hidup di localStorage dan TIDAK dibersihkan oleh
  // sessionStorage.clear(); tanpa baris ini satu tes bisa mewarisi payload
  // `getJobsPublic` milik tes sebelumnya.
  localStorage.clear();
  vi.mocked(showToast).mockClear();
  vi.stubGlobal('fetch', vi.fn(async () => new Response(JSON.stringify(RESP), {
    status: 200,
    headers: { 'Content-Type': 'application/json' },
  })));
});

afterEach(() => {
  vi.unstubAllGlobals();
  state = { isLoggedIn: false, sessionToken: '' };
  sb = { configured: false, token: null, calls: 0 };
});

describe('apiClient cache — session identity keying (PR3)', () => {
  it('same action+args, different session → fetch kedua TIDAK dilayani cache sesi lama', async () => {
    state = { isLoggedIn: true, sessionToken: 'tok-kandidat-A' };
    await apiClient('getAppData', ['kandidat'], { requireAuth: false });
    expect(fetch).toHaveBeenCalledTimes(1);

    // Cache hit untuk sesi yang sama
    await apiClient('getAppData', ['kandidat'], { requireAuth: false });
    expect(fetch).toHaveBeenCalledTimes(1);

    // Sesi lain (user B login di tab yang sama) → cache TIDAK dipakai
    state = { isLoggedIn: true, sessionToken: 'tok-kandidat-B' };
    await apiClient('getAppData', ['kandidat'], { requireAuth: false });
    expect(fetch).toHaveBeenCalledTimes(2);
  });

  it('logout → cache dikosongkan; anon tidak melihat payload sesi lama', async () => {
    state = { isLoggedIn: true, sessionToken: 'tok-admin-1' };
    await apiClient('getAppData', ['admin'], { requireAuth: false });
    expect(asjCacheKeys().length).toBeGreaterThan(0);

    state = { isLoggedIn: false, sessionToken: '' };
    await apiClient('getAppData', ['admin'], { requireAuth: false });
    expect(fetch).toHaveBeenCalledTimes(2); // bukan cache hit

    const anonKeys = asjCacheKeys();
    expect(anonKeys.every((k) => !k.includes('tok-'))).toBe(true);
  });

  it('login flip juga mengosongkan cache anon', async () => {
    await apiClient('getJobsPublic', [], { requireAuth: false });
    expect(asjCacheKeys().length).toBe(1);

    state = { isLoggedIn: true, sessionToken: 'tok-baru' };
    await apiClient('getJobsPublic', [], { requireAuth: false });
    expect(fetch).toHaveBeenCalledTimes(2); // anon cache tidak terpakai
    expect(asjCacheKeys().length).toBe(1); // satu entri baru, milik sesi baru
  });

  it('kunci cache memuat tag dari token — bukan token mentah', async () => {
    state = { isLoggedIn: true, sessionToken: 'SECRET-SESSION-TOKEN-VALUE' };
    await apiClient('getAppData', ['kandidat'], { requireAuth: false });
    const keys = asjCacheKeys();
    expect(keys.length).toBe(1);
    expect(keys[0]).not.toContain('SECRET-SESSION-TOKEN-VALUE');
    // tag beda token → beda kunci
    state = { isLoggedIn: true, sessionToken: 'SECRET-SESSION-TOKEN-OTHER' };
    await apiClient('getAppData', ['kandidat'], { requireAuth: false });
    expect(asjCacheKeys().length).toBe(2);
  });

  it('aksi non-cacheable tetap mengosongkan cache (P5 regression guard)', async () => {
    state = { isLoggedIn: true, sessionToken: 'tok-x' };
    await apiClient('getAppData', ['kandidat'], { requireAuth: false });
    expect(asjCacheKeys().length).toBe(1);

    vi.stubGlobal('fetch', vi.fn(async () => new Response(JSON.stringify({ success: true }), {
      status: 200, headers: { 'Content-Type': 'application/json' },
    })));
    await apiClient('submitApply', ['x'], { requireAuth: false });
    expect(asjCacheKeys().length).toBe(0);
  });
});

// §26: `onSessionInvalid: 'throw'` — pembaca yang sudah punya gerbang sendiri
// (panel admin) sengaja menangani sesi mati secara LOKAL. Tanpa opsi ini,
// mengalihkan TabKelola dari fetch() mentah ke jalur apiClient (untuk dapat
// cache 30 s) diam-diam mengubah perilakunya menjadi logout + redirect global,
// dan `/admin` (tab default = TabKelola) terlempar ke `/` saat sesinya tidak
// bisa diverifikasi. Default `'logout'` harus tetap utuh untuk 20+ pemanggil
// lain, jadi kedua arah dipaku di sini.
describe('apiClient onSessionInvalid (§26)', () => {
  const DEAD = { success: false, sessionInvalid: true };

  function respondWith(body: unknown) {
    vi.stubGlobal('fetch', vi.fn(async () => new Response(JSON.stringify(body), {
      status: 200, headers: { 'Content-Type': 'application/json' },
    })));
  }

  beforeEach(async () => {
    const mod = await import('../store/authReactive');
    (mod.logout as unknown as ReturnType<typeof vi.fn>).mockClear();
  });

  it('default: sessionInvalid → throw + logout (perilaku lama tidak berubah)', async () => {
    const { logout } = await import('../store/authReactive');
    state = { isLoggedIn: true, sessionToken: 'tok-dead' };
    respondWith(DEAD);

    await expect(apiClient('getAppData', ['admin'])).rejects.toThrow('Session expired');
    expect(logout).toHaveBeenCalled();
  });

  it("'throw': sessionInvalid → tetap throw TANPA logout", async () => {
    const { logout } = await import('../store/authReactive');
    state = { isLoggedIn: true, sessionToken: 'tok-dead' };
    respondWith(DEAD);

    await expect(
      apiClient('getAppData', ['admin'], { onSessionInvalid: 'throw' }),
    ).rejects.toThrow('Session expired');
    expect(logout).not.toHaveBeenCalled();
  });

  it("'throw': cabang tanpa sesi juga tidak logout", async () => {
    const { logout } = await import('../store/authReactive');
    state = { isLoggedIn: false, sessionToken: '' };
    respondWith({ success: true });

    await expect(
      apiClient('getAppData', ['admin'], { onSessionInvalid: 'throw' }),
    ).rejects.toThrow('No valid session');
    expect(logout).not.toHaveBeenCalled();
  });

  it('jawaban sessionInvalid tidak pernah di-cache, apa pun opsinya', async () => {
    state = { isLoggedIn: true, sessionToken: 'tok-dead' };
    respondWith(DEAD);

    await apiClient('getAppData', ['admin'], { onSessionInvalid: 'throw' }).catch(() => {});
    expect(asjCacheKeys().length).toBe(0);
  });
});

// ==========================================
// TESTS: apiClient — request timeout (P8)
//
// WHY THIS EXISTS
//   The report was "menu Tambah Job loading terus". TabTambah gates its whole
//   form on `loading`, cleared in `finally` — which is correct, but `finally`
//   never runs while `fetch` is still pending. With no AbortController, a stalled
//   connection means the spinner turns forever: no error, no toast, no recovery.
//
//   A timeout is the kind of fix that is INVISIBLE until proven, because
//   "it did not hang" is also what a no-op looks like. So these tests pin the
//   three observable consequences, and the guard test below is deliberately
//   written to FAIL if someone deletes the signal — see the mutation note.
//
//   The signal must be per-call. A module-level controller would be RESOLVED
//   BEFORE any timeout test could run, so these tests would pass against the
//   broken implementation too. `expect.any(AbortSignal)` alone is not enough:
//   it proves a signal exists, not that it is wired or distinct per call.
// ==========================================
describe('apiClient — request timeout (P8)', () => {
  /** A fetch that hangs until its own signal aborts, exactly like a stalled socket. */
  function hangingFetch() {
    return vi.fn((_url: string, init?: RequestInit) => {
      return new Promise<Response>((_resolve, reject) => {
        const signal = init?.signal;
        if (!signal) return; // never settles — the bug being fixed
        signal.addEventListener('abort', () => {
          reject(Object.assign(new Error('The operation was aborted.'), { name: 'AbortError' }));
        });
      });
    });
  }

  it('a stalled request is aborted instead of hanging forever', async () => {
    vi.useFakeTimers();
    try {
      vi.stubGlobal('fetch', hangingFetch());
      state = { isLoggedIn: false, sessionToken: '' };

      const p = apiClient('getAppData', ['admin'], { requireAuth: false });
      const assertion = expect(p).rejects.toThrow(/timed out after 20s/);

      // Advance past the bound. Without the fix nothing rejects here and the
      // test dies on the assertion instead of passing — which is the point.
      await vi.advanceTimersByTimeAsync(20_000);
      await assertion;
    } finally {
      vi.useRealTimers();
    }
  });

  it('the timeout is BOUNDED — it must not fire before the deadline', async () => {
    vi.useFakeTimers();
    try {
      const fetchMock = hangingFetch();
      vi.stubGlobal('fetch', fetchMock);

      const p = apiClient('getAppData', ['admin'], { requireAuth: false });
      const settled = vi.fn();
      p.then(settled, settled);

      // Just short of the bound: still in flight, no premature abort.
      await vi.advanceTimersByTimeAsync(19_000);
      expect(settled).not.toHaveBeenCalled();
      // Any request shorter than the bound is unaffected — this is the
      // "did I break normal calls?" guard.
      await vi.advanceTimersByTimeAsync(2_000);
      await expect(p).rejects.toThrow(/timed out/);
    } finally {
      vi.useRealTimers();
    }
  });

  it('the timer is cleared on success — it must not outlive its own request', async () => {
    // WHY THIS IS NOT "two calls both work": with a per-call controller, a
    // leaked timer aborts the controller of the call that already finished —
    // a controller nobody holds any more. So a naive sequential test passes
    // even with clearTimeout deleted (measured: mutant M6 survived).
    //
    // The leak is only observable by watching the timer itself: after a
    // SUCCESSFUL call, the pending-timer count must return to its baseline.
    // A timer still queued would fire later and abort… its own dead controller.
    vi.useFakeTimers();
    try {
      state = { isLoggedIn: false, sessionToken: '' };
      const before = vi.getTimerCount();
      await apiClient('reportWebVital', [{ name: 'LCP' }], { requireAuth: false });
      // The request is done; nothing may still be scheduled on its behalf.
      expect(vi.getTimerCount()).toBe(before);
    } finally {
      vi.useRealTimers();
    }
  });

  it('a leaked timer really would abort a later call (why the clear matters)', async () => {
    // The failure mode clearTimeout prevents, made explicit: a controller whose
    // timer is left armed from a previous request aborts the NEXT request that
    // shares it. Reproduced against a deliberately shared controller so the
    // consequence is observable rather than asserted by construction.
    //
    // The first request must still be IN FLIGHT when the stale timer fires —
    // that is the whole point. (An earlier version of this test awaited a call
    // that had already settled, so the abort candidate no longer existed and
    // the assertion failed for the wrong reason.)
    vi.useFakeTimers();
    try {
      const shared = new AbortController();
      const inFlight = vi.fn((_url: string, init?: RequestInit) => {
        return new Promise<Response>((_resolve, reject) => {
          init?.signal?.addEventListener('abort', () =>
            reject(Object.assign(new Error('aborted'), { name: 'AbortError' })));
          // deliberately never resolves: a stalled socket
        });
      });

      // Request 1 is still pending. Its timer was NOT cleared (simulated leak).
      const p1 = inFlight('/stalled', { signal: shared.signal });
      setTimeout(() => shared.abort(), 20_000);

      await vi.advanceTimersByTimeAsync(20_000);
      await expect(p1).rejects.toThrow('aborted');
    } finally {
      vi.useRealTimers();
    }
  });

  it('each call gets its OWN signal — one timeout cannot cancel a concurrent call', async () => {
    state = { isLoggedIn: false, sessionToken: '' };
    vi.stubGlobal('fetch', vi.fn(async () => new Response(JSON.stringify({ success: true }), {
      status: 200, headers: { 'Content-Type': 'application/json' },
    })));

    await Promise.all([
      apiClient('reportWebVital', [{ name: 'FCP' }], { requireAuth: false }),
      apiClient('simpanWaTemplate', [{ n: 'x' }], { requireAuth: false }),
    ]);

    const fetchMock = fetch as unknown as ReturnType<typeof vi.fn>;
    const signals = fetchMock.mock.calls.map((c) => c[1]?.signal);
    expect(signals[0]).toBeInstanceOf(AbortSignal);
    expect(signals[1]).toBeInstanceOf(AbortSignal);
    // Distinct identities: sharing one controller is the concurrency bug.
    expect(signals[0]).not.toBe(signals[1]);
  });
});

// ==========================================
// TESTS: the server's error message survives (2026-09-17)
//
// `if (!res.ok) throw new Error('HTTP ' + res.status + ': ' + res.statusText)`
// threw away the only place the reason exists. The functions return
// `{ success:false, error:"Nomor ini belum terdaftar" }` WITH a real http status
// (non-negotiable #6: never 200 + success:false), so the status line is a
// category and the body is the explanation. Losing it is why 23 call sites kept
// their own `fetch` — the client was not a drop-in replacement for them, so
// converting them would have traded a specific message for a generic one.
//
// Both halves of the contract are pinned:
//   - a JSON error body is surfaced verbatim (`error`, then `message`)
//   - anything else falls back to the status line, because a CDN 502 is HTML and
//     a parse failure must not replace one error with a more confusing one
// ==========================================
describe('apiClient — server error message is surfaced, not paraphrased', () => {
  const opts = { requireAuth: false } as const;

  function nonOk(body: string, status = 400, type = 'application/json') {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => new Response(body, { status, headers: { 'Content-Type': type } })),
    );
  }

  it("uses the body's `error` field as the thrown message", async () => {
    state = { isLoggedIn: false, sessionToken: '' };
    nonOk(JSON.stringify({ success: false, error: 'Nomor ini belum terdaftar di sistem ASJ.' }));
    await expect(apiClient('cekDataPelamar', [{}], opts)).rejects.toThrow(
      'Nomor ini belum terdaftar di sistem ASJ.',
    );
  });

  it('falls back to `message` when there is no `error` field', async () => {
    state = { isLoggedIn: false, sessionToken: '' };
    nonOk(JSON.stringify({ message: 'Rate limit terlampaui' }), 429);
    await expect(apiClient('cekDataPelamar', [{}], opts)).rejects.toThrow('Rate limit terlampaui');
  });

  it('falls back to the status line when the body is not JSON (a CDN 502 is HTML)', async () => {
    state = { isLoggedIn: false, sessionToken: '' };
    nonOk('<html><body>Bad Gateway</body></html>', 502, 'text/html');
    await expect(apiClient('cekDataPelamar', [{}], opts)).rejects.toThrow('HTTP 502');
  });

  it('falls back to the status line when the error field is blank', async () => {
    state = { isLoggedIn: false, sessionToken: '' };
    nonOk(JSON.stringify({ success: false, error: '   ' }), 500);
    await expect(apiClient('cekDataPelamar', [{}], opts)).rejects.toThrow('HTTP 500');
  });

  // KONTRAK: kode error server ikut terbawa di Error yang dilempar.
  //
  // Bukan kelengkapan belaka. `AI_UNAVAILABLE` datang sebagai 503 dengan `code`
  // di body, dan TIGA permukaan (AiCvForm, SiswaBaruForm, AdminAiCopilot)
  // menyalakan AiUnavailableBanner dari `code` itu. Selama klien hanya membawa
  // `message`, satu-satunya cara membaca kode adalah mempertahankan `fetch`
  // mentah — persis alasan situs-situs itu tidak pernah pindah ke klien ini.
  // Membawa kodenya adalah yang membuat konversi mungkin tanpa kehilangan
  // kontrak degradasi §6.5 baris 3.
  it('membawa `code`, `status` dan `retryAfter` server di Error yang dilempar', async () => {
    state = { isLoggedIn: false, sessionToken: '' };
    nonOk(
      JSON.stringify({
        success: false,
        code: 'AI_UNAVAILABLE',
        error: 'Asisten AI sedang tidak tersedia. Coba lagi beberapa saat ya!',
        retryAfter: 5,
      }),
      503,
    );
    let err: ApiError | null = null;
    try {
      await apiClient('cekDataPelamar', [{}], opts);
    } catch (e) {
      err = e as ApiError;
    }
    if (!err) throw new Error('apiClient tidak melempar pada respons 503');
    expect(err.code).toBe('AI_UNAVAILABLE');
    expect(err.status).toBe(503);
    expect(err.retryAfter).toBe(5);
    // Pesan server tetap utuh — penambahan ini tidak menggantikan perilaku lama.
    expect(err.message).toBe('Asisten AI sedang tidak tersedia. Coba lagi beberapa saat ya!');
  });
});

// ==========================================
// TESTS: `silent` — suppress the toast, never the throw (2026-09-17)
//
// Added so the remaining raw-fetch call sites can be converted without
// double-reporting. Several of them own their error presentation — a contextual
// "Gagal upload <jenis>." that says WHICH document failed, which the client
// cannot know. Converting those without this option would show two toasts for
// one failure, which is a regression dressed up as consistency.
//
// The contract is deliberately one-sided: `silent` removes the TOAST and
// nothing else. The call still throws, and the thrown message still carries the
// server's own text, so a caller that owns its UI loses no information.
// ==========================================
describe('apiClient — silent suppresses the toast, never the throw', () => {
  const fail = () =>
    vi.stubGlobal(
      'fetch',
      vi.fn(
        async () =>
          new Response(JSON.stringify({ success: false, error: 'Gagal simpan berkas' }), {
            status: 400,
            headers: { 'Content-Type': 'application/json' },
          }),
      ),
    );

  it('does not toast, and still throws the server message', async () => {
    state = { isLoggedIn: false, sessionToken: '' };
    fail();
    (showToast as unknown as ReturnType<typeof vi.fn>).mockClear();
    await expect(
      apiClient('simpanBerkasTahapan', [{}], { requireAuth: false, silent: true }),
    ).rejects.toThrow('Gagal simpan berkas');
    expect(showToast).not.toHaveBeenCalled();
  });

  it('still toasts by default — silent is opt-in, not a new default', async () => {
    state = { isLoggedIn: false, sessionToken: '' };
    fail();
    (showToast as unknown as ReturnType<typeof vi.fn>).mockClear();
    await expect(apiClient('simpanBerkasTahapan', [{}], { requireAuth: false })).rejects.toThrow(
      'Gagal simpan berkas',
    );
    expect(showToast).toHaveBeenCalled();
  });
});

// ==========================================
// TESTS: the error toast text (2026-10-11)
//
// The owner screenshotted this toast while closing a job:
//
//     Network error: Server sedang sibuk.
//     Coba lagi beberapa saat lagi.
//
// That is a 503 from `shedResponse()` (kernel/admission.ts) — the request
// REACHED the server and the server answered with a complete Indonesian
// sentence. The client's own network never failed, so "Network error" sends the
// user to check their connection, which is not where the problem is; and the
// prefix is glued onto a message that is already a whole sentence. The server
// also sent `retryAfter` (2s for P1 — `SHED_AT`), which used to be dropped.
//
// These tests pin the three properties, and each fails on the old one-liner.
// ==========================================
describe('apiClient — toast text names the real cause and keeps retryAfter', () => {
  const toastText = () =>
    (showToast as unknown as ReturnType<typeof vi.fn>).mock.calls.at(-1)?.[0] as string;

  it('a 503 shed keeps the server sentence and appends the retry hint', async () => {
    state = { isLoggedIn: true, sessionToken: 'tok' };
    vi.stubGlobal(
      'fetch',
      vi.fn(
        async () =>
          new Response(
            JSON.stringify({
              success: false,
              error: 'Server sedang sibuk. Coba lagi sebentar lagi.',
              code: 'OVERLOADED',
              retryAfter: 2,
            }),
            { status: 503, headers: { 'Content-Type': 'application/json' } },
          ),
      ),
    );
    (showToast as unknown as ReturnType<typeof vi.fn>).mockClear();
    await expect(
      apiClient('ubahStatusJob', ['TG1ASJ', 'CLOSE'], { onSessionInvalid: 'throw' }),
    ).rejects.toThrow(/Server sedang sibuk/);
    const text = toastText();
    // Not mislabelled as a network problem — it was answered.
    expect(text).not.toContain('Network error');
    // The server's own sentence survives, unglued from a prefix.
    expect(text).toContain('Server sedang sibuk. Coba lagi sebentar lagi.');
    // …and the delay it named is shown rather than discarded.
    expect(text).toContain('2 detik');
  });

  it('a plain 400 with a server message is shown verbatim, with no invented delay', async () => {
    state = { isLoggedIn: true, sessionToken: 'tok' };
    vi.stubGlobal(
      'fetch',
      vi.fn(
        async () =>
          new Response(JSON.stringify({ success: false, error: 'Kode loker wajib diisi.' }), {
            status: 400,
            headers: { 'Content-Type': 'application/json' },
          }),
      ),
    );
    (showToast as unknown as ReturnType<typeof vi.fn>).mockClear();
    await expect(
      apiClient('ubahStatusJob', ['', 'CLOSE'], { onSessionInvalid: 'throw' }),
    ).rejects.toThrow(/Kode loker wajib diisi/);
    expect(toastText()).toBe('Kode loker wajib diisi.');
  });

  it('CONTROL: a genuine transport failure still says "Network error:"', async () => {
    // No response at all — this is the case the prefix was written for.
    state = { isLoggedIn: true, sessionToken: 'tok' };
    vi.stubGlobal('fetch', vi.fn(async () => Promise.reject(new TypeError('Failed to fetch'))));
    (showToast as unknown as ReturnType<typeof vi.fn>).mockClear();
    await expect(
      apiClient('ubahStatusJob', ['TG1ASJ', 'CLOSE'], { onSessionInvalid: 'throw' }),
    ).rejects.toThrow(/Failed to fetch/);
    expect(toastText()).toContain('Network error:');
  });
});

// ==========================================
// TESTS: `force` — bypass the read cache, and REFRESH it (2026-09-17)
//
// `getAppData` is in CACHEABLE_READS, so converting a caller that must see fresh
// data after a WRITE would serve it a payload up to 30 s old and make the user's
// own action look like it did nothing. The concrete case: `fetchMailFromAPI` is
// called after marking a message read or deleted.
//
// The contract has two halves and both are asserted, because a "bypass" that
// forgot to write back would leave every other caller refetching:
//   1. a forced call does NOT return the cached value;
//   2. the fresh value REPLACES the cache entry, so the next ordinary call gets
//      the new data without a second request.
// ==========================================
describe('apiClient — force bypasses the read cache but refreshes it', () => {
  const json = (body: unknown) =>
    new Response(JSON.stringify(body), { status: 200, headers: { 'Content-Type': 'application/json' } });

  it('returns the FRESH value, and the cache holds it afterwards', async () => {
    state = { isLoggedIn: true, sessionToken: 'tok-force' };

    // Prime the cache with 'first'.
    vi.stubGlobal('fetch', vi.fn(async () => json({ success: true, tag: 'first' })));
    const first = (await apiClient('getAppData', ['admin'], { onSessionInvalid: 'throw' })) as {
      tag: string;
    };
    expect(first.tag).toBe('first');

    // Same action+args, but forced: must hit the network and return 'second'.
    const fetchMock = vi.fn(async () => json({ success: true, tag: 'second' }));
    vi.stubGlobal('fetch', fetchMock);
    const forced = (await apiClient('getAppData', ['admin'], {
      onSessionInvalid: 'throw',
      force: true,
    })) as { tag: string };
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(forced.tag).toBe('second');

    // Half two: the cache was REFRESHED, not merely skipped — an ordinary call
    // now returns the new value without fetching again.
    const after = (await apiClient('getAppData', ['admin'], { onSessionInvalid: 'throw' })) as {
      tag: string;
    };
    expect(after.tag).toBe('second');
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });
});

// ==========================================
// TESTS: `sessionInvalid` arrives as HTTP 400, not 200 (2026-09-17)
//
// The dead-session verdict used to be read ONLY on the 2xx path. The backend
// reports an expired session as `{ success:false, sessionInvalid:true }`, and the
// function wrapper maps `success === false` to HTTP 400 — measured against
// production with a bogus token:
//
//   getDrafCvMaster      -> 400  success=false sessionInvalid=true
//   updateKandidatSuper  -> 400  success=false sessionInvalid=true
//
// so the 2xx branch was unreachable for a real expiry and `onSessionInvalid` —
// including its `'logout'` default — did nothing. These three cases pin the fix,
// and the third is the CONTROL that keeps it honest: a 400 that is an ordinary
// error must still surface the SERVER'S message and must not log anyone out.
// ==========================================
describe('apiClient — a dead session arrives as HTTP 400', () => {
  function respondWithStatus(body: unknown, status: number) {
    vi.stubGlobal(
      'fetch',
      vi.fn(
        async () =>
          new Response(JSON.stringify(body), {
            status,
            headers: { 'Content-Type': 'application/json' },
          }),
      ),
    );
  }

  beforeEach(async () => {
    const mod = await import('../store/authReactive');
    (mod.logout as unknown as ReturnType<typeof vi.fn>).mockClear();
    (showToast as unknown as ReturnType<typeof vi.fn>).mockClear();
  });

  it('400 + sessionInvalid, default → pesan kanonik + logout', async () => {
    const { logout } = await import('../store/authReactive');
    state = { isLoggedIn: true, sessionToken: 'tok-dead' };
    respondWithStatus({ success: false, sessionInvalid: true, message: 'Sesi tidak valid' }, 400);

    await expect(apiClient('getAppData', ['admin'])).rejects.toThrow('Session expired');
    expect(logout).toHaveBeenCalled();
  });

  it("400 + sessionInvalid, 'throw' → pesan kanonik TANPA logout", async () => {
    const { logout } = await import('../store/authReactive');
    state = { isLoggedIn: true, sessionToken: 'tok-dead' };
    respondWithStatus({ success: false, sessionInvalid: true, message: 'Sesi tidak valid' }, 400);

    await expect(
      apiClient('getAppData', ['admin'], { onSessionInvalid: 'throw' }),
    ).rejects.toThrow('Session expired');
    expect(logout).not.toHaveBeenCalled();
  });

  it('KONTROL: 400 TANPA sessionInvalid tetap memunculkan pesan SERVER, tanpa logout', async () => {
    const { logout } = await import('../store/authReactive');
    state = { isLoggedIn: true, sessionToken: 'tok-live' };
    respondWithStatus({ success: false, error: 'Nomor ini belum terdaftar' }, 400);

    // Kalau ini ikut menjadi 'Session expired', cabang baru itu menelan error
    // biasa — dan itu lebih buruk daripada bug yang diperbaikinya.
    await expect(apiClient('getAppData', ['admin'])).rejects.toThrow('Nomor ini belum terdaftar');
    expect(logout).not.toHaveBeenCalled();
  });
});

// ==========================================
// TESTS: opsi `signal` — batal dari pemanggil vs timeout kita (2026-09-17)
//
// Komponen yang membatalkan permintaan saat unmount butuh ini, dan sebelum ada
// opsi `signal` ia harus mempertahankan `fetch`-nya sendiri.
//
// Yang dipaku: abort DARI PEMANGGIL adalah pembatalan, bukan kegagalan — ia
// melempar `AbortError` apa adanya dan TIDAK memunculkan toast. Timeout 20 detik
// milik klien tetap kegagalan dan tetap bicara. Menyamakan keduanya akan membuat
// setiap unmount memunculkan toast "timed out" palsu.
//
// Tes kedua adalah KONTROL-nya: `AbortError` tanpa `signal` dari pemanggil harus
// TETAP menjadi timeout + toast. Tanpa itu, tes pertama tidak membuktikan apa pun
// selain "klien menelan semua AbortError".
// ==========================================
describe('apiClient — opsi `signal`', () => {
  /** fetch yang benar-benar menghormati signal, seperti fetch asli. */
  function fetchThatHonoursSignal() {
    return vi.fn(
      (_url: string, init: RequestInit) =>
        new Promise<Response>((_resolve, reject) => {
          const s = init.signal as AbortSignal;
          const bail = () =>
            reject(Object.assign(new Error('The operation was aborted'), { name: 'AbortError' }));
          if (s.aborted) return bail();
          s.addEventListener('abort', bail);
        }),
    );
  }

  beforeEach(() => {
    (showToast as unknown as ReturnType<typeof vi.fn>).mockClear();
  });

  it('abort dari pemanggil → AbortError dilempar apa adanya, TANPA toast', async () => {
    state = { isLoggedIn: true, sessionToken: 'tok-abort' };
    vi.stubGlobal('fetch', fetchThatHonoursSignal());

    const ac = new AbortController();
    const p = apiClient('getAppData', ['admin'], {
      onSessionInvalid: 'throw',
      signal: ac.signal,
    });
    ac.abort();

    await expect(p).rejects.toMatchObject({ name: 'AbortError' });
    expect(showToast).not.toHaveBeenCalled();
  });

  it('KONTROL: AbortError TANPA signal pemanggil tetap timeout + toast', async () => {
    state = { isLoggedIn: true, sessionToken: 'tok-timeout' };
    // Menolak dengan AbortError walau tidak ada yang membatalkan: inilah bentuk
    // yang dihasilkan timer internal.
    vi.stubGlobal(
      'fetch',
      vi.fn(
        async () =>
          Promise.reject(
            Object.assign(new Error('The operation was aborted'), { name: 'AbortError' }),
          ),
      ),
    );

    await expect(apiClient('getAppData', ['admin'], { onSessionInvalid: 'throw' })).rejects.toThrow(
      /timed out after/,
    );
    expect(showToast).toHaveBeenCalled();
  });
});

/**
 * Token cache (P7) dulu hanya punya TTL 60 dtk dan tidak terikat ke sesi.
 * `logout()` mereset store, tapi cache modul tidak menyentuhnya: A logout, B
 * login di tab yang sama, `isLoggedIn` kembali true — dan sampai satu menit
 * setiap request dikirim dengan token **A**, di header Authorization DAN di
 * field sessionToken pada body. Itu perpindahan sesi antar-akun, bukan sekadar
 * data basi.
 */
describe('token cache — tidak menyeberangi pergantian sesi', () => {
  function lastRequest(): { auth: string; bodyToken: string } {
    const calls = (fetch as unknown as { mock: { calls: unknown[][] } }).mock.calls;
    const init = calls[calls.length - 1][1] as { headers: Record<string, string>; body: string };
    return {
      auth: init.headers.Authorization,
      bodyToken: (JSON.parse(init.body) as { sessionToken: string }).sessionToken,
    };
  }

  it('logout → login akun lain: request memakai token akun BARU', async () => {
    // Supabase aktif: inilah jalur yang MENGISI cache token.
    sb = { configured: true, token: 'SUPA-A', calls: 0 };
    state = { isLoggedIn: true, sessionToken: 'TOKEN-ADMIN-A' };
    await apiClient('updateKandidatSuper', [{}], { requireAuth: true });
    expect(lastRequest()).toEqual({
      auth: 'Bearer SUPA-A',
      bodyToken: 'SUPA-A',
    });

    // A logout, lalu B login — di tab yang sama, tanpa reload halaman.
    state = { isLoggedIn: false, sessionToken: '' };
    state = { isLoggedIn: true, sessionToken: 'TOKEN-ADMIN-B' };
    sb.token = 'SUPA-B';
    await apiClient('updateKandidatSuper', [{}], { requireAuth: true });

    expect(lastRequest()).toEqual({
      auth: 'Bearer SUPA-B',
      bodyToken: 'SUPA-B',
    });
  });

  it('KONTROL: sesi yang sama tetap memakai cache (tidak ada round-trip tambahan)', async () => {
    sb = { configured: true, token: 'SUPA-STABLE', calls: 0 };
    state = { isLoggedIn: true, sessionToken: 'TOKEN-STABLE' };
    await apiClient('updateKandidatSuper', [{}], { requireAuth: true });
    await apiClient('updateKandidatSuper', [{}], { requireAuth: true });

    expect(lastRequest().auth).toBe('Bearer SUPA-STABLE');
    // Cache benar-benar dipakai: getSession hanya sekali untuk dua request.
    expect(sb.calls).toBe(1);
  });
});

/**
 * BATAS BUNDLE — `App.tsx` adalah island yang di-hydrate landing page dengan
 * `client:load`, dan `App` mengimpor modul ini. Jadi setiap impor statis di
 * sini ikut ke grafik kritis halaman depan.
 *
 * Terukur pada artefak build sebelum perbaikan: grafik statis island = 453 KB
 * mentah, 213 KB di antaranya klien auth Supabase dan 11,6 KB widget admin
 * (`AdminAiCopilot`) yang tidak bisa dibuka pengunjung anonim.
 */
describe('batas bundle: yang ikut ke landing page', () => {
  it('supabase dimuat dinamis, bukan statis', () => {
    const src = readFileSync('src/lib/apiClient.ts', 'utf8');
    expect(src).not.toMatch(/^import\s+\{[^}]*\}\s+from\s+['"]\.\/supabase['"]/m);
    expect(src).toContain("await import('./supabase')");
  });

  it('AdminAiCopilot tidak diimpor statis oleh App', () => {
    const src = readFileSync('src/components/App.tsx', 'utf8');
    expect(src).not.toMatch(/^import\s+AdminAiCopilot\s+from/m);
    expect(src).toContain("import('./admin/AdminAiCopilot')");
  });

  it('userStore tidak mengimpor supabase secara statis', () => {
    // `App` mengimpor userStore, jadi edge ini mengembalikan 213 KB klien auth
    // ke grafik kritis landing page walaupun apiClient sudah dinamis.
    const src = readFileSync('src/store/userStore.ts', 'utf8');
    expect(src).not.toMatch(/^import\s+\{[^}]*\}\s+from\s+['"]\.\.\/lib\/supabase['"]/m);
    expect(src).toContain("import('../lib/supabase')");
  });

  it('getFreshToken berhenti SEBELUM mengunduh klien saat host-nya Neon', () => {
    // Sejak cutover, `PUBLIC_SUPABASE_URL` menunjuk Neon Data API yang tidak
    // punya `/auth/v1`. Tanpa gerbang ini, SETIAP pengguna yang login mengunduh
    // klien 212,7 KB / 56 gz lalu `isSupabaseConfigured()` menjawab `false` —
    // chunk terbuang. Yang dipin: gerbangnya harus MENDAHULUI impor dinamis.
    const src = readFileSync('src/lib/apiClient.ts', 'utf8');
    const gate = src.indexOf('isNeonDataApiHost(SUPABASE_URL)');
    const dyn = src.indexOf("await import('./supabase')");
    expect(gate).toBeGreaterThan(-1);
    expect(dyn).toBeGreaterThan(-1);
    expect(gate).toBeLessThan(dyn);
  });

  it('supabaseHost.ts tidak mengimpor apa pun — kalau tidak, "ringan" cuma klaim', () => {
    // Seluruh penghematan bergantung pada satu sifat: modul ini bebas impor,
    // jadi `apiClient` bisa memeriksa host tanpa menarik klien Supabase.
    const src = readFileSync('src/lib/supabaseHost.ts', 'utf8');
    expect(src).not.toMatch(/^import\s/m);
  });
});

/**
 * B13 — `isSupabaseConfigured()` tidak boleh mengklaim ada server auth di host
 * yang tidak punya `/auth/v1`.
 *
 * Sebelum perbaikan, predikatnya hanya menguji "dua string terisi". Itu cukup
 * selama `PUBLIC_SUPABASE_URL` menunjuk proyek Supabase, tapi cutover 2026-10-25
 * memindahkannya ke **Neon Data API**, yang hanya melayani PostgREST. Akibatnya
 * `getFreshToken()` dan `initializeAuthListener()` tetap membangun klien ke host
 * yang tidak bisa mengautentikasi siapa pun.
 *
 * `vi.importActual` dipakai supaya modul ASLINYA yang dievaluasi (berkas ini
 * mem-mock `./supabase` untuk tes lain), dan `vi.stubEnv` + `resetModules`
 * supaya hasilnya tidak bergantung pada `.env.local` mesin yang menjalankan tes.
 */
describe('isSupabaseConfigured — host Neon bukan server auth (B13)', () => {
  async function realModule(url: string, key: string) {
    vi.resetModules();
    vi.stubEnv('PUBLIC_SUPABASE_URL', url);
    vi.stubEnv('PUBLIC_SUPABASE_ANON_KEY', key);
    return vi.importActual<typeof import('./supabase')>('./supabase');
  }

  afterEach(() => {
    vi.unstubAllEnvs();
    vi.resetModules();
  });

  it('mengenali endpoint Data API Neon, dan tidak menuduh host lain', async () => {
    const real = await realModule('', '');
    expect(
      real.isNeonDataApiHost('https://ep-bold-sunset-b3zy6wb1.apirest.c-4.ap-southeast-1.aws.neon.tech/neondb'),
    ).toBe(true);
    // Neon Auth: domain sama, akhiran sama, TAPI punya server auth. Predikat
    // yang hanya memeriksa `.neon.tech` akan salah menolak host ini.
    expect(
      real.isNeonDataApiHost('https://ep-bold-sunset-b3zy6wb1.neonauth.c-4.ap-southeast-1.aws.neon.tech'),
    ).toBe(false);
    expect(real.isNeonDataApiHost('https://abcdefghijkl.supabase.co')).toBe(false);
    expect(real.isNeonDataApiHost('https://auth.contoh-domain.com')).toBe(false);
    expect(real.isNeonDataApiHost('')).toBe(false);
    expect(real.isNeonDataApiHost('bukan-url')).toBe(false);
  });

  it('FALSE ketika URL menunjuk Neon — dua string terisi bukan berarti ada auth', async () => {
    const real = await realModule(
      'https://ep-bold-sunset-b3zy6wb1.apirest.c-4.ap-southeast-1.aws.neon.tech/neondb',
      'jwt-neon-anon',
    );
    expect(real.isSupabaseConfigured()).toBe(false);
  });

  it('TRUE untuk proyek Supabase sungguhan', async () => {
    const real = await realModule('https://abcdefghijkl.supabase.co', 'anon-key');
    expect(real.isSupabaseConfigured()).toBe(true);
  });

  it('FALSE ketika salah satu variabel kosong', async () => {
    expect((await realModule('https://abcdefghijkl.supabase.co', '')).isSupabaseConfigured()).toBe(false);
    expect((await realModule('', 'anon-key')).isSupabaseConfigured()).toBe(false);
  });
});

// ==========================================
// TESTS: salinan baca terakhir untuk offline (2026-12-09)
//
// `/loker` adalah satu-satunya rute yang benar-benar MATI saat offline: shell-nya
// ter-cache, tetapi daftar lowongan datang dari API, jadi tabelnya kosong.
// Aturan yang dipin di sini:
//   1. hasil `getJobsPublic` yang sukses disimpan di perangkat (localStorage),
//      bukan hanya di sessionStorage 30 detik;
//   2. kegagalan TINGKAT JARINGAN memakai salinan itu;
//   3. jawaban HTTP (4xx/5xx) TIDAK — server sudah menjawab, menutupinya dengan
//      data lama akan menyembunyikan penolakan yang sebenarnya;
//   4. salinan yang terlalu tua tidak dipakai.
// ==========================================
describe('apiClient — salinan baca terakhir saat offline', () => {
  const KEY = 'asj_offline_read_getJobsPublic';

  it('hasil getJobsPublic disimpan di localStorage', async () => {
    await apiClient('getJobsPublic', [], { requireAuth: false });
    const raw = localStorage.getItem(KEY);
    expect(raw).toBeTruthy();
    expect(JSON.parse(String(raw)).value).toEqual(RESP);
  });

  it('jaringan mati → salinan perangkat dipakai, bukan dilempar', async () => {
    await apiClient('getJobsPublic', [], { requireAuth: false });
    // Buang cache sesi 30 detik supaya panggilan berikutnya benar-benar fetch.
    sessionStorage.clear();
    vi.mocked(showToast).mockClear();

    vi.stubGlobal('fetch', vi.fn(async () => {
      throw new TypeError('Failed to fetch');
    }));

    const out = await apiClient('getJobsPublic', [], { requireAuth: false });
    expect(out).toEqual(RESP);
    expect(showToast).toHaveBeenCalledWith(expect.stringContaining('offline'), 'info');
  });

  it('jawaban HTTP 500 tetap dilempar — salinan tidak menutupi penolakan server', async () => {
    await apiClient('getJobsPublic', [], { requireAuth: false });
    sessionStorage.clear();

    vi.stubGlobal('fetch', vi.fn(async () => new Response(
      JSON.stringify({ success: false, error: 'server mati' }),
      { status: 500, headers: { 'Content-Type': 'application/json' } },
    )));

    await expect(apiClient('getJobsPublic', [], { requireAuth: false })).rejects.toThrow('server mati');
  });

  it('salinan yang lebih tua dari 30 hari tidak dipakai', async () => {
    await apiClient('getJobsPublic', [], { requireAuth: false });
    sessionStorage.clear();
    localStorage.setItem(KEY, JSON.stringify({
      at: Date.now() - 31 * 24 * 60 * 60 * 1000,
      value: RESP,
    }));

    vi.stubGlobal('fetch', vi.fn(async () => {
      throw new TypeError('Failed to fetch');
    }));

    await expect(apiClient('getJobsPublic', [], { requireAuth: false })).rejects.toThrow();
  });

  it('aksi yang tidak ada di daftar tidak disimpan', async () => {
    await apiClient('getAppData', ['kandidat'], { requireAuth: false });
    expect(localStorage.getItem('asj_offline_read_getAppData')).toBeNull();
  });
});
