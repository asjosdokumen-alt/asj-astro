import * as session from './session';
import * as rateLimit from './kernel/rate-limit';
import { toErrorResponse, GENERIC_ERROR_MESSAGE } from './kernel/errors';
import { log, asyncLocalStorage } from './kernel/log';
import { metrics } from './kernel/metrics';
import { supabaseJson } from './db/client';
import { IDEMPOTENCY_KEY_COLS } from './db/projections';
import { enqueue } from './kernel/job-queue';
import { admit, release, shedResponse, logShed, snapshot, deferralJobTypeFor } from './kernel/admission';
import { checkSessionGate } from './session-gate';

// Register domain event handlers (side-effect import)
import { initEventHandlers } from './event-handlers';
initEventHandlers();

// ── Types ──────────────────────────────────────────────────────────────────

/**
 * Resolves an action name to its handler.
 *
 * WHY THIS IS INJECTED, NOT IMPORTED
 * ----------------------------------
 * This module used to statically `import { getSurfaceHandler } from
 * '../surfaces/registry'`. Because Netlify bundles each function as a single
 * CommonJS file with no code splitting, every dynamic import inside
 * surfaces/registry.ts was inlined — so *every* entry point shipped all 15
 * surfaces plus all 14 contexts. Measured cost: ~690 KB per entry point,
 * 19.4 MB deployed, for 29 entry points that mostly need 40-100 KB.
 *
 * The resolver is therefore supplied by the entry point:
 *   - narrow surfaces pass their own single-surface action map (static
 *     `require('./surfaces/<name>')`), so their graph stays small;
 *   - only the bridge-links catch-all passes the full router, and it is the
 *     only function that pays for it.
 *
 * Absent resolver => no router reachable => NOT_IMPLEMENTED, which fails
 * loudly rather than silently loading everything.
 */
export type SurfaceResolver = (
  action: string,
) => Promise<((payload: unknown[], sessionToken?: string) => Promise<unknown>) | null>;

interface RequestMeta {
  ip?: string;
  /** Injected surface resolver. Omitted by entry points that own no router. */
  resolve?: SurfaceResolver;
  [key: string]: unknown;
}

interface HandlerResult {
  success: boolean;
  error?: string;
  message?: string;
  conflict?: boolean;
  rateLimited?: boolean;
  retryAfter?: number;
  [key: string]: unknown;
}

// Rate limit groups — moved from old action-registry.ts
const LOGIN_ACTIONS = new Set([
  'checkAdminMaster', 'checkAdminPersonal', 'refreshAdminSession',
  'refreshKandidatSession', 'loginKandidat', 'daftarKandidat',
]);
const AI_ACTIONS = new Set([
  'processAIChat', 'processAdminAIChat',
  'processAiInterview', 'parseDokumenBiodata', 'processUploadDoc',
  'generateWawancaraModel',
]);
/**
 * `processSiswaAIChat` (surfaces/ai.ts) is the ONE anonymous AI action.
 *
 * The `/siswa-baru` registration chat is public BY DESIGN, so its surface
 * deliberately drops the session token — see surfaces/ai.ts:28 and
 * SiswaBaruForm.test.tsx:104, which asserts `requireAuth: false` ("pendaftaran
 * siswa baru publik, tanpa sesi"). It therefore cannot be scoped to an identity
 * and gets its own IP-only bucket rather than sharing the authenticated AI
 * group. Limits are the SAME as the AI group (10/min + 60/min), so throttle
 * strength is unchanged — the split exists so this public endpoint's exposure is
 * explicit and tunable on its own, and cannot be silently un-throttled by a
 * future edit to AI_ACTIONS.
 */
const PUBLIC_AI_ACTIONS = new Set(['processSiswaAIChat']);
const FONNTE_ACTIONS = new Set(['kirimSatuPesanFonnte', 'kirimTawaranMassal']);

/**
 * The unauthenticated write (contexts/contact/service.ts) gets its own
 * entry-point limit, and it needs one for a reason the service's own limiter
 * cannot cover.
 *
 * The service counts stored rows to enforce 5 messages per number per hour.
 * That counter can only be read by ONE postgrest round-trip per request, and
 * it runs BEFORE the insert. So a flood of distinct numbers — or one number
 * hammering from many IPs — is charged to the database on every attempt, and
 * the limit that was supposed to bound the traffic is itself the traffic. The
 * IP limit here is in-process and free (kernel/rate-limit), so it sheds the
 * flood before the expensive path; the per-number limit stays where it is,
 * because it is the one that actually describes the abuse.
 *
 * IP-only, not identity-scoped: there is no session to scope it to, by design.
 * The limit is looser than the service's (10/min vs 5/hour) so it never fires
 * for a person who simply had a typo, and tight enough that no script keeps up.
 */
const CONTACT_ACTIONS = new Set(['kirimPesanKontak']);

/**
 * The anonymous candidate-prefill lookup (contexts/documents/service.ts
 * `handleGetExistingCandidateJsonByWa`, exposed by files.js) is deliberately
 * public: the `/apply` and `/master` forms read it BEFORE any session exists,
 * and adding a session requirement would break that prefill contract (a
 * documented trade-off — see the round-1 report, finding #4). Public AND
 * PII-returning, so it must still be metered: before this it sat in NO group at
 * all, i.e. completely unthrottled. IP-only (there is no identity to scope it
 * to). The limit is intentionally loose enough for a human on a shared/CGNAT
 * carrier IP who opens and retries the form, and tight enough that no script
 * enumerates candidate rows at speed.
 */
const PREFILL_ACTIONS = new Set(['getExistingCandidateJsonByWa']);

/**
 * H-4: the two anonymous registration writes used to fall through to
 * `return []` — completely unmetered while each one forced a public cache
 * invalidation and an admin push. IP-only by necessity (there is no session),
 * with a global bucket so one host cannot rotate IPs freely. Deliberately
 * looser than the contact form: a real applicant submits once, while a typo
 * retry is normal and must not be punished.
 */
export const PUBLIC_WRITE_ACTIONS: ReadonlySet<string> = new Set([
  'submitApply',
  'submitDaftarSiswa',
]);

const NOT_IMPLEMENTED =
  'Fungsi ini belum diimplementasi di backend rebuild (repo GitHub hanya berisi frontend).';

function sessionIdentity(sessionToken: string) {
  const t = session.verifyToken(sessionToken);
  if (!t) return null;
  return t.role === 'admin' ? 'admin:' + String(t.name || '') : 'kandidat:' + String(t.wa || '');
}

/** One rate-limit bucket to charge for an action. */
interface RateLimitCheck {
  key: string;
  opts: { limit: number; windowMs: number; lockoutAfter?: number; lockoutMs?: number };
}

// Exported for direct unit coverage of the group→bucket mapping (same rationale
// as `outcomeStatusCode` in netlify-wrapper-surface.ts). Pure: reads only its
// arguments.
/**
 * Aksi ber-sesi admin yang HANYA membaca — tidak dikenai bucket `adminCrud`.
 *
 * KENAPA DAFTAR, BUKAN POLA NAMA
 *   Sebelum ini setiap aksi admin membayar satu RPC `rate_limit_check` ke
 *   Postgres, termasuk `getAppData('admin')` yang cuma membaca. Pada dasbor
 *   admin itu satu round-trip DB tambahan per tab, selain kueri yang sebenarnya
 *   — dan DB-nya ada di region lain (lihat review P4/P7).
 *
 *   Membatasi berdasarkan awalan nama (`get*`/`fetch*`) akan salah dalam dua
 *   arah: `getUploadUrls` MENANDATANGANI URL (bukan sekadar membaca) dan
 *   `approveForm` membaca baris lalu MENULIS status. Jadi daftarnya
 *   eksplisit, dan `handlers.test.ts` menjaga setiap nama di sini benar-benar
 *   ada di `surfaces/registry.ts` — salah ketik tidak boleh membuat sebuah aksi
 *   diam-diam kehilangan perlindungan.
 *
 * ARAH AMAN: default tetap DIBATASI. Aksi baru otomatis kena bucket; hanya
 * yang terdaftar di sini yang dikecualikan.
 *
 * Diekspor untuk penjaga drift itu — bukan bagian dari permukaan publik modul.
 */
export const ADMIN_READ_ACTIONS: ReadonlySet<string> = new Set([
  'getAppData',
  'getCandidatesPage',
  'getMasterDataByWa',
  'getDrafCvMaster',
  'cekDataPelamar',
  'getRincianPresets',
  'getAdminAiContext',
  'getAppConfig',
]);

export function rateLimitChecks(
  action: string,
  meta: RequestMeta,
  sessionToken: string,
): RateLimitCheck[] {
  const ip = (meta && meta.ip && String(meta.ip).trim()) || 'anon';
  const ident = sessionIdentity(sessionToken);
  const adminKey = ident && ident.indexOf('admin:') === 0 ? ident : null;

  if (action === 'checkAdminMaster' || action === 'checkAdminPersonal') {
    return [{ key: 'adminLogin:' + ip, opts: { limit: 5, windowMs: 60000, lockoutAfter: 10, lockoutMs: 300000 } }];
  }
  if (action === 'loginKandidat' || action === 'daftarKandidat') {
    return [{ key: 'kandidatLogin:' + ip, opts: { limit: 10, windowMs: 60000, lockoutAfter: 15, lockoutMs: 300000 } }];
  }
  // Anonymous AI chat — checked BEFORE the authenticated AI group. Must stay
  // IP-only: the surface drops the token on purpose (public /siswa-baru flow).
  if (PUBLIC_AI_ACTIONS.has(action)) {
    return [
      { key: `siswaAi:${ip}`, opts: { limit: 10, windowMs: 60000 } },
      { key: `siswaAiGlobal:${ip}`, opts: { limit: 60, windowMs: 60000 } },
    ];
  }
  if (AI_ACTIONS.has(action)) {
    return [
      { key: 'ai:' + (ident || ip), opts: { limit: 10, windowMs: 60000 } },
      { key: 'aiGlobal:' + ip, opts: { limit: 60, windowMs: 60000 } },
    ];
  }
  if (FONNTE_ACTIONS.has(action)) {
    return [{ key: 'fonnte:' + (adminKey || ip), opts: { limit: 2, windowMs: 60000 } }];
  }
  if (CONTACT_ACTIONS.has(action)) {
    return [
      { key: `contactIp:${ip}`, opts: { limit: 10, windowMs: 60000 } },
      { key: `contactGlobal:${ip}`, opts: { limit: 30, windowMs: 60000 } },
    ];
  }
  // H-4: anonymous writes are public by design, but never unmetered. Checked
  // before the identity branches — these actions carry no usable session.
  if (PUBLIC_WRITE_ACTIONS.has(action)) {
    return [
      { key: `publicWrite:${ip}`, opts: { limit: 6, windowMs: 60000, lockoutAfter: 12, lockoutMs: 300000 } },
      { key: 'publicWriteGlobal', opts: { limit: 120, windowMs: 60000 } },
    ];
  }
  // Anonymous candidate prefill — public by design, PII-returning, IP-only.
  if (PREFILL_ACTIONS.has(action)) {
    return [{ key: `prefill:${ip}`, opts: { limit: 20, windowMs: 60000 } }];
  }
  if (adminKey && !ADMIN_READ_ACTIONS.has(action)) {
    return [{ key: 'adminCrud:' + adminKey, opts: { limit: 120, windowMs: 60000 } }];
  }
  // SECURITY (audit 2026-11-15): an authenticated KANDIDAT session used to fall
  // through to `return []` for every action outside the AI / prefill / contact
  // groups — including getUploadUrls (signed Storage URLs) and all simpan*
  // writes. One candidate token could hammer those endpoints without limit.
  // Default to a per-identity bucket; ADMIN_READ_ACTIONS stays exempt because
  // the dashboard polls those names and the limiter must not throttle a page.
  // Arah aman: aksi BARU otomatis ikut terlindungi.
  if (ident && !ADMIN_READ_ACTIONS.has(action)) {
    return [{ key: `kandidat:${ident}`, opts: { limit: 120, windowMs: 60000 } }];
  }
  return [];
}

async function handleAction(action: string, payload: unknown[], sessionToken: string, meta: RequestMeta) {
  // The wrapper already sets the ALS context (requestId, action, idempotencyKey, traceparent).
  // Do NOT call runWithContext here — it would overwrite the parent store and drop
  // idempotencyKey/traceparent. Just read requestId from the existing store.
  const _requestId = (asyncLocalStorage.getStore() as any)?.requestId || String(Date.now());

  if (action === 'ping') return { statusCode: 200, body: 'pong' };

  // ── Admission control (Phase B: bound the load) ───────────────────────────
  // Deliberately BEFORE the rate limiter. The rate limiter is Postgres-backed
  // and costs 1-2 PostgREST round-trips per call, so charging that cost to a
  // request we are about to shed would amplify the overload it exists to
  // relieve. Admission reads only in-process state and is effectively free.
  // See kernel/admission.ts for what this does and does not bound.
  const admission = admit(action);
  if (!admission.admitted) {
    metrics.increment('admission.shed', {
      action,
      priority: String(admission.priority),
      tier: admission.tier,
    });
    // Record how deep the saturation got. A shed count alone is not
    // actionable — it tells you that you shed, not how close to the edge you
    // were or whether PostgREST latency was the cause.
    const snap = snapshot();
    metrics.gauge('admission.inflight', snap.inflightTotal);
    metrics.gauge('admission.postgrest_ewma_ms', snap.postgrestEwmaMs);
    logShed(action, admission);

    // ── Defer instead of shed, for deferrable P3 work (#9) ──────────────────
    // A 503 is honest but blunt for work that is retryable and not
    // interactive. `deferralJobTypeFor` returns a job type ONLY when a worker
    // exists for it (see the DEFERRABLE table) — enqueuing anything else would
    // leave a job pending forever while telling the caller "accepted".
    const jobType = deferralJobTypeFor(action);
    if (jobType) {
      try {
        const jobId = await enqueue(jobType, {
          payload,
          createdBy: 'shed-deferral',
          deferredFrom: action,
        });
        metrics.increment('admission.deferred', { action, jobType });
        log.info('admission.deferred', { action, jobType, jobId });
        return {
          success: true,
          status: 'accepted',
          queued: true,
          jobId,
          message: 'Server sedang sibuk. Permintaan masuk antrean dan akan diproses otomatis.',
        };
      } catch (err) {
        // Usually the same overload that triggered the shed (enqueue is itself
        // a PostgREST write, so it competes for the saturated resource). Fall
        // through to the plain shed response — never report "accepted" for a
        // request that did not reach the queue.
        log.error('admission.defer-failed', { action, jobType, err: String(err) });
      }
    }

    return shedResponse(admission.retryAfter ?? 5);
  }

  try {
    // H-3: enforce the revocation epoch ONCE at dispatch, before the limiter.
    // A revoked session must not be able to fill someone else's identity-scoped
    // bucket, and `requireRole` / `isOwnerOrAdmin` stay synchronous for their
    // ~67 existing call sites. Fail-closed lives in session-gate.ts.
    const gate = await checkSessionGate(action, sessionToken);
    if (!gate.ok) {
      return { success: false, error: gate.error, sessionInvalid: true };
    }
    const checks = rateLimitChecks(action, meta, sessionToken);
    for (const c of checks) {
      const r = await rateLimit.check(c.key, c.opts);
      if (!r.ok) {
        return { success: false, error: 'Terlalu banyak permintaan. Coba lagi dalam ' + r.retryAfter + ' detik.', rateLimited: true, retryAfter: r.retryAfter };
      }
    }
    log.info('handler.start', { action, ip: meta?.ip });
    const out = await dispatchAction(action, payload, sessionToken, meta?.resolve);
    log.info('handler.end', { action, success: out?.success });
    if (out && out.success === false && !out.rateLimited && LOGIN_ACTIONS.has(action)) {
      for (const c of checks) {
        // The `RateLimitCheck` return type made `c.opts` assignable to
        // RateLimitOpts, so the former `@ts-expect-error JS→TS migration` here
        // became an unused directive (TS2578) and was removed.
        if (c.opts.lockoutAfter) await rateLimit.fail(c.key, c.opts);
      }
    }
    return out;
  } finally {
    // Always release the slot, or the instance sheds itself permanently.
    release(admission.tier);
    // Moved into `finally`: this previously ran only on the dispatch path, so
    // rate-limit and admission counters were collected but never emitted.
    //
    // Phase C item 11: the returned payload is parked on the request context so
    // the wrapper can hand it to the external sink after the response is built.
    // It cannot be read back later — flushMetrics() clears its collections here.
    const flushed = metrics.flushMetrics();
    if (flushed) {
      const store = asyncLocalStorage.getStore();
      if (store) store.flushedMetrics = flushed;
    }
  }
}

async function dispatchAction(
  action: string,
  payload: unknown[],
  sessionToken: string,
  resolve?: SurfaceResolver,
) {
  // B4 fix: Read idempotencyKey from AsyncLocalStorage context, not globalThis.
  const idempotencyKey = (asyncLocalStorage.getStore() as any)?.idempotencyKey as string | undefined;
  // P35 fix: kunci idempotensi di-scope ke <identitas>|<action>|<key> — klien
  // yang menebak key milik orang lain tidak mendapat result-nya, dan retry
  // dengan action berbeda tidak memakai hasil action lain.
  const idempotencyScope =
    idempotencyKey && isMutatingAction(action)
      ? (sessionIdentity(sessionToken) || 'anon') + '|' + action + '|' + idempotencyKey
      : undefined;
  if (idempotencyScope) {
    try {
      const existing = await supabaseJson('GET', 'idempotency_keys', {
        query: { select: IDEMPOTENCY_KEY_COLS, key: 'eq.' + idempotencyScope, limit: '1' },
      }).catch(() => null);
      if (Array.isArray(existing) && existing.length > 0) {
        log.info('idempotency.hit', { action, key: idempotencyKey!.slice(0, 8) });
        return existing[0].result;
      }
    } catch { /* If idempotency table doesn't exist yet, proceed normally */ }
  }

  let result: unknown;
  const stop = metrics.histogram('handler.dispatch', { action });
  const surfaceHandler = resolve ? await resolve(action) : null;
  if (!surfaceHandler) {
    stop();
    return { success: false, message: NOT_IMPLEMENTED + ' (action: ' + action + ')' };
  }
  try {
    result = await surfaceHandler(payload, sessionToken);
  } catch (err) {
    log.error('surface.error', { action, err: String(err) });
    return toErrorResponse(err);
  }

  if (idempotencyScope && result && (result as HandlerResult).success !== false) {
    try {
      await supabaseJson('POST', 'idempotency_keys', {
        query: { on_conflict: 'key' },
        body: { key: idempotencyScope, result, created_at: new Date().toISOString() },
        headers: { Prefer: 'resolution=merge-duplicates,return=minimal' },
      }).catch(() => {});
    } catch { /* Storage failure must not affect the response */ }
  }

  stop();
  return result;
}

function isMutatingAction(action: string): boolean {
  const MUTATING = new Set([
    // Auth
    'daftarKandidat', 'gantiPasswordKandidat', 'resetPasswordKandidat', 'loginKandidat',
    // Jobs
    'simpanJobBaru', 'editLokerFull', 'ubahStatusJob',
    'hapusJobData', 'updateTahapanDbJob', 'updateDokumenShare',
    'tandaiGagalJob',
    // Mail
    'reviewForm', 'approveForm', 'rejectForm', 'deleteForm', 'hapusFormTerpilih',
    // Candidates
    'updateCatatanKandidat', 'updateKandidatSuper',
    // Notify
    'simpanWaTemplate', 'hapusWaTemplate',
    'kirimSatuPesanFonnte', 'kirimTawaranMassal',
    // Master
    'submitMasterForm',
    // Schedule
    'setTugasStatus', 'hapusJadwal', 'simpanJadwalBaru',
    // Config
    'updateSysConfig',
    // AI
    'processUploadDoc',
    // Docs
    'submitFormPelamar', 'simpanBiodataLengkap',
    'simpanKandidatDanUpload', 'simpanBerkasTahapan', 'simpanRevisiKandidat',
    // Register
    'submitDaftarSiswa',
    // Contact — the only unauthenticated write. Listed here so the write path
    // (retry semantics, no-store, metrics) treats it as a mutation rather than a
    // cacheable read; the absence of a session check is a decision recorded in
    // contexts/contact/service.ts, not an omission.
    'kirimPesanKontak',
  ]);
  return MUTATING.has(action);
}

export { handleAction, NOT_IMPLEMENTED };
// GENERIC_ERROR_MESSAGE re-exported so the raw CJS endpoints (share-data.js,
// ingest.js) consume the one owned generic string without a deep import.
//
// CATALOG IS NOT RE-EXPORTED HERE. `handleShareData` used to be, which made
// `contexts/catalog` a dependency of THIS module — and this module is imported
// by every entry point. That single re-export pulled bcryptjs (via
// `catalog/service` → `identity`) and `_lib/demo` (via `catalog/repository`)
// into functions that never serve a share link. The only consumer was
// `share-data.js`, which now imports the handler directly.
export { GENERIC_ERROR_MESSAGE };
