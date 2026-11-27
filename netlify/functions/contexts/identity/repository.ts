/**
 * contexts/identity/repository.ts — DB queries for auth
 *
 * Owns: admin_credentials, session-related queries
 * Interface: findAdmins(), findCandidateForAuth(), findCandidateForRefresh()
 *
 * These are the ONLY files that may query auth-related tables.
 */

import { supabaseJson } from '../../_lib/db/client';
import { CAND_AUTH_COLS } from '../../_lib/db/projections';
import { nextCandidateId } from '../../_lib/candidate-helpers';
import { invalidateSessionGateSubject } from '../../_lib/session-gate';

// ── Admin credentials ────────────────────────────────────────────────────────
//
// NOTE (Phase D, 2026-09-12): `admin_credentials` is NOT exposed by PostgREST —
// it is absent from the live schema (25 tables, and this is not one of them).
// Every read below therefore answers 404 and is swallowed by the catch, so both
// helpers return null/[] unconditionally. The projection is spelled out rather
// than wildcarded because a wildcard against a table that does not exist is
// still a wildcard; the dead path is recorded in docs/PHASE_D_DATA_LAYER.md
// rather than silently deleted, since removing it changes auth behaviour.
const ADMIN_CREDENTIAL_COLS = 'name,pin,role';

export interface AdminCredential {
  name: string;
  pin: string;
  role?: string;
}

/**
 * Find admin by name. Returns credential row or null.
 */
export async function findAdminByName(name: string): Promise<AdminCredential | null> {
  try {
    const rows = await supabaseJson('GET', 'admin_credentials', {
      query: { select: ADMIN_CREDENTIAL_COLS, name: 'eq.' + name, limit: '1' },
    });
    if (Array.isArray(rows) && rows.length > 0) return rows[0] as AdminCredential;
    return null;
  } catch {
    return null;
  }
}

/**
 * Get all admin credentials (for PIN verification).
 */
export async function findAdmins(): Promise<AdminCredential[]> {
  try {
    const rows = await supabaseJson('GET', 'admin_credentials', {
      query: { select: ADMIN_CREDENTIAL_COLS, limit: '50' },
    });
    return Array.isArray(rows) ? (rows as AdminCredential[]) : [];
  } catch {
    return [];
  }
}

// ── Candidate auth queries ───────────────────────────────────────────────────

export interface CandidateAuth {
  id: string | number;
  no_wa: string;
  nama_lengkap: string;
  password_kandidat: string;
  /**
   * `false`/NULL = baris ini masih memakai password default (4 digit terakhir
   * WA); `true` = kandidat sudah memilih passwordnya sendiri. Dibaca
   * `defaultPasswordAllowed()` di service, dan kolomnya ikut `CAND_AUTH_COLS` —
   * kalau salah satu lupa diperbarui, fallback default diam-diam mati.
   */
  password_diubah?: boolean | null;
  /**
   * Salinan password yang bisa dibuka admin (AES-256-GCM, migrasi 062).
   * `password_kandidat` tetap hash bcrypt dan tetap satu-satunya yang dipakai
   * login; kolom ini hanya untuk dibaca panel admin.
   */
  password_enc?: string | null;
  [key: string]: unknown;
}

const CAND_WA_COLS = ['no_wa'] as const;

/**
 * Find candidate by WA for login (needs password check).
 */
export async function findCandidateForAuth(wa: string): Promise<CandidateAuth | null> {
  const cols = CAND_WA_COLS;
  for (const col of cols) {
    try {
      const rows = await supabaseJson('GET', 'database_candidate', {
        query: { select: CAND_AUTH_COLS, limit: '1', [col]: 'eq.' + wa },
      });
      if (Array.isArray(rows) && rows.length > 0) return rows[0] as CandidateAuth;
    } catch {
      // column doesn't exist, try next
    }
  }
  return null;
}

/**
 * Find candidate by WA for token refresh (lighter query).
 */
export async function findCandidateForRefresh(wa: string): Promise<CandidateAuth | null> {
  try {
    const rows = await supabaseJson('GET', 'database_candidate', {
      query: { select: 'id,no_wa,nama_lengkap,password_kandidat', limit: '1', no_wa: 'eq.' + wa },
    });
    if (Array.isArray(rows) && rows.length > 0) return rows[0] as CandidateAuth;
    return null;
  } catch {
    return null;
  }
}

// ── Session revocation (migration 026) ──────────────────────────────────────
//
// `subject` is `admin:<name>` or `kandidat:<wa>`, ALWAYS derived from a signed
// token payload — never from a request field. The table holds one row per
// subject; a token is refused when its `iat` is strictly older than
// `revoked_at`.

/**
 * The revocation epoch for a subject, in seconds, or null when it has none.
 *
 * Returns null on ANY failure — table missing (migration not applied yet), DB
 * down, malformed timestamp. That is fail-OPEN and it is deliberate: the
 * failure mode we can survive is "revocation does not work yet"; the one we
 * cannot is "every refresh on the site 500s during a DB blip". The migration is
 * applied before the code ships (repo rule), so the null path is a safety net,
 * not the normal path.
 */
export async function getSessionRevokedAt(subject: string): Promise<number | null | undefined> {
  try {
    const rows = await supabaseJson('GET', 'session_revocations', {
      query: { select: 'revoked_at', subject: `eq.${subject}`, limit: '1' },
    });
    if (!Array.isArray(rows) || rows.length === 0) return null;
    const raw = (rows[0] as { revoked_at?: string }).revoked_at;
    const ms = Date.parse(String(raw || ''));
    return Number.isFinite(ms) ? Math.floor(ms / 1000) : null;
  } catch {
    // H-3: "no row" (null) and "query failed" (undefined) must not collapse
    // into one value. A refresh cannot prove it is still authorised when the
    // revocation table is unreachable, so the caller must fail closed there.
    return undefined;
  }
}

/**
 * Bump the revocation epoch for a subject, killing every token issued earlier.
 *
 * UPSERT for the same reason `registerFcmToken` is one: `on_conflict` alone is
 * not enough — PostgREST treats POST as an insert unless
 * `Prefer: resolution=merge-duplicates` is also sent, and a second logout for
 * the same subject would then answer 409 (23505) instead of updating.
 *
 * @returns true when the write landed. Callers must NOT report success on
 *          false: a logout that silently failed is the bug this table exists
 *          to remove.
 */
export async function revokeSessionSubject(subject: string): Promise<boolean> {
  try {
    await supabaseJson('POST', 'session_revocations', {
      query: { on_conflict: 'subject' },
      headers: { Prefer: 'resolution=merge-duplicates' },
      body: { subject, revoked_at: new Date().toISOString() },
    });
    // H-3: the dispatch gate caches "not revoked" briefly to spare Neon reads.
    // A successful kill switch must invalidate that cache immediately on this
    // instance or logout would look successful while old tokens still work.
    invalidateSessionGateSubject(subject);
    return true;
  } catch {
    return false;
  }
}

/**
 * Does this candidate row still exist?
 *
 * TRI-STATE ON PURPOSE — `true` exists, `false` the query SUCCEEDED and found
 * nothing, `null` the query itself failed (table missing, DB unreachable,
 * unexpected shape).
 *
 * The caller may only reject on `false`. A deleted candidate must not keep a
 * 7-day refresh token alive, but a database blip must not log every candidate
 * out of the site — `findCandidateForRefresh` cannot express that difference
 * because it swallows errors into `null` and `null` already means "not found".
 */
export async function candidateExistsForRefresh(wa: string): Promise<boolean | null> {
  try {
    const rows = await supabaseJson('GET', 'database_candidate', {
      query: { select: 'no_wa', limit: '1', no_wa: `eq.${wa}` },
    });
    if (!Array.isArray(rows)) return null;
    return rows.length > 0;
  } catch {
    return null;
  }
}

/**
 * Alokasi nomor kandidat (ASJ#####) untuk pendaftaran mandiri.
 *
 * WHY IT IS RE-EXPORTED HERE (2026-11-14)
 *   `registerKandidat()` used to INSERT into `database_candidate` without this
 *   column at all, so every self-registered candidate was stored with
 *   `id_kandidat = NULL`. Nothing failed: the reader
 *   (`_lib/db/candidates.ts:52`) falls back to the numeric row id, so the admin
 *   table showed "632" where every other row shows "ASJ01011" — a plausible
 *   number that looks like a real ID. Measured before the fix: 2 rows
 *   (2026-11-05, 2026-11-14), both self-registrations, both with a password and
 *   no biodata.
 *
 *   It lives in the repository, not in the service, because the service is only
 *   allowed to touch the DB through this module — that is what lets the test
 *   suite stub `./repository` and keep service-level tests off the network.
 */
export { nextCandidateId, supabaseJson };
