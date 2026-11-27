/**
 * contexts/documents/service.ts — Business logic for document upload/download
 *
 * Other contexts and surfaces import ONLY from index.ts.
 */
import bcrypt from "bcryptjs";
import {
  normalizeWa,
  pick,
  supabaseJson,
  supabaseUpsert,
  toText,
  findFormByWa,
  findFormByWaJob,
  findCandidateRow,
  findMasterByWa,
  findCandidates,
  findFormsByWa,
  findForms,
  upsertFormRow,
  mapCandidate,
  nextCandidateId,
  hasBackend,
  supabaseUrl,
  // Imported through the repository, not `_lib/db/client` directly — boundary
  // §5.1. Same shape `catalog/service.ts` already uses.
  storageUrl,
} from "./repository";
import { requireRole, isOwnerOrAdmin, defaultPasswordFor } from "../identity";
import { emit } from "../../_lib/kernel/events";
import { syncFormMailDariUpload } from "../applications";
import { cacheClear } from "../../_lib/cache";
import { safeError } from "../../_lib/kernel/errors";
import { buildStoredPassword } from "../../_lib/kernel/password-box";
import { findJobByCodeFiltered, findJobs } from "../../_lib/db/jobs";
import { masterFolder } from "../../_lib/db/berkas";
import { isVipCatatan } from "../../_lib/ai/interview-shared";
import * as session from "../../_lib/session";
import { isAllowedDocumentUrl, isAllowedUploadExtension, ALLOWED_UPLOAD_EXTENSIONS } from "../../_lib/storage";

const _APPLY_WA_COLS = ["no_wa", "wa", "whatsapp"];
// K3 fix: whitelist prefill anonim dipangkas — hapus URL dokumen (pasPhoto,
// jft, ssw, fileCv), email, alamat & TTL yang bisa dipakai enumerasi PII.
// Data lengkap tetap hanya untuk owner/admin.
const PUBLIC_PREFILL_FIELDS = new Set([
  "idKandidat",
  "id",
  "nama",
  "wa",
  "gender",
  "usia",
  "tb",
  "bb",
  "tbBb",
  "pendidikan",
  "tempatLahir",
  "tglLahir",
  "jftText",
  "sswText",
  "idLoker",
  "tahapan",
  "status",
]);

function pickPrefill(data: any) {
  const safe: Record<string, any> = {};
  for (const k of Object.keys(data || {})) {
    if (PUBLIC_PREFILL_FIELDS.has(k)) safe[k] = data[k];
  }
  return safe;
}

// Exported for DB-free parity tests (A05): the modal sends these canonical
// tokens; legacy clients send the long-label aliases further down.
export const FILE_LABEL_COLUMNS: Record<
  string,
  { cand: string | null; master: string | null; pemberkasan: string | null }
> = {
  PAS_PHOTO: { cand: "pas_photo", master: "pas_photo", pemberkasan: null },
  CV: { cand: "file_cv", master: "file_cv", pemberkasan: null },
  CV_REVISI: { cand: "file_cv", master: "file_cv", pemberkasan: null },
  REVISI: { cand: "file_cv", master: "file_cv", pemberkasan: null },
  JFT: { cand: "jft", master: "jft_url", pemberkasan: null },
  SSW: { cand: "ssw", master: "ssw_url", pemberkasan: null },
  KTP: { cand: null, master: "ktp_url", pemberkasan: "ktp_url" },
  "KARTU KELUARGA": { cand: null, master: "kk_url", pemberkasan: "kk_url" },
  KK: { cand: null, master: "kk_url", pemberkasan: "kk_url" },
  "IJAZAH SD": { cand: null, master: "ijazah_sd_url", pemberkasan: "sd_url" },
  "IJAZAH SMP": {
    cand: null,
    master: "ijazah_smp_url",
    pemberkasan: "smp_url",
  },
  "IJAZAH SMA": {
    cand: null,
    master: "ijazah_sma_url",
    pemberkasan: "sma_url",
  },
  UNIVERSITAS: { cand: null, master: "univ_url", pemberkasan: "univ_url" },
  AKTE: { cand: null, master: null, pemberkasan: "akte_url" },
  PASPORT: { cand: null, master: null, pemberkasan: "pasport_url" },
  PASSPORT: { cand: null, master: null, pemberkasan: "pasport_url" },
  MCU: { cand: null, master: null, pemberkasan: "mcu_url" },
  KONTRAK: { cand: null, master: null, pemberkasan: "kontrak_url" },
  SERTIFIKAT: { cand: null, master: null, pemberkasan: "cert_url" },
  "FOTO 2X3": { cand: null, master: null, pemberkasan: "foto2_url" },
  "IZIN ORTU": { cand: null, master: null, pemberkasan: "ijinortu_url" },
  CPMI: { cand: null, master: null, pemberkasan: "cpmi_url" },
  "BUKU NIKAH": { cand: null, master: null, pemberkasan: "kawin_url" },
  "SURAT SEHAT": { cand: null, master: null, pemberkasan: "sehat_url" },
  BPJS: { cand: null, master: null, pemberkasan: "bpjs_url" },
  PSIKOTES: { cand: null, master: null, pemberkasan: "psikotes_url" },
  // Aliases — canonical label strings used by the LIVE legacy client
  // (js/03_candidate.ts prosesUploadPemberkasan & modal-pemberkasan). The
  // rebuild modal now sends the canonical keys above, but rows/robots that
  // still speak legacy labels must map to the same columns instead of being
  // silently dropped (A05 parity fix, 2026-09-04).
  "CERTIFICATE JAPAN": { cand: null, master: null, pemberkasan: "cert_url" },
  "PAS FOTO STUDIO": { cand: null, master: null, pemberkasan: "foto2_url" },
  "SURAT IJIN ORTU": { cand: null, master: null, pemberkasan: "ijinortu_url" },
  "STATUS PERKAWINAN": { cand: null, master: null, pemberkasan: "kawin_url" },
  "SURAT SEHAT PUSKESMAS": {
    cand: null,
    master: null,
    pemberkasan: "sehat_url",
  },
  "HASIL PSIKOTES": { cand: null, master: null, pemberkasan: "psikotes_url" },
  // Alias tambahan 2026-10-11: token yang DIKIRIM klien admin
  // (`InputManualModal.EXTRA_DOC_TYPES`) tapi belum punya entri di sini —
  // "KONTRAK KERJA", "SERTIFIKAT JAPAN", dan "PERNYATAAN CPMI" semuanya berakhir
  // di kolom yang sama dengan bentuk pendeknya.
  "KONTRAK KERJA": { cand: null, master: null, pemberkasan: "kontrak_url" },
  "SERTIFIKAT JAPAN": { cand: null, master: null, pemberkasan: "cert_url" },
  "PERNYATAAN CPMI": { cand: null, master: null, pemberkasan: "cpmi_url" },
  "IJAZAH UNIVERSITAS": {
    cand: null,
    master: "univ_url",
    pemberkasan: "univ_url",
  },
};

export function fileLabelKey(label: string): string | null {
  const raw = String(label || "")
    .trim()
    .toUpperCase();
  if (FILE_LABEL_COLUMNS[raw]) return raw;
  // Spasi dan garis bawah dianggap sama. Klien mengirim "PAS PHOTO" sedangkan
  // tabel ini memakai "PAS_PHOTO"; sebelumnya ketidakcocokan itu membuat berkas
  // dibuang DIAM-DIAM sementara balasannya tetap `success: true`.
  //
  // Urutannya penting: label yang MEMANG memuat spasi ("KARTU KELUARGA",
  // "SURAT IJIN ORTU") harus tetap ketemu lewat jalur pertama — normalisasi
  // tanpa mencoba yang asli lebih dulu akan memutus label yang sudah bekerja.
  const alt = raw.replace(/[\s-]+/g, "_");
  return FILE_LABEL_COLUMNS[alt] ? alt : null;
}

const DOC_URL_SENTINELS = new Set(["-", "null", "undefined"]);

// C6 fix (2026-09-04): every document URL persisted from a request must be
// https and from an allow-listed storage host (see _lib/storage
// isAllowedDocumentUrl). Placeholder values ('-') are skipped. Returns the
// offending entries so callers reject before any DB write / download.
function badDocumentUrls(
  entries: Array<{ key: string; url: unknown }>,
): string[] {
  const bad: string[] = [];
  for (const e of entries) {
    const u = String(e.url ?? "").trim();
    if (!u || DOC_URL_SENTINELS.has(u.toLowerCase())) continue;
    if (!isAllowedDocumentUrl(u)) bad.push(e.key + " (" + u.slice(0, 90) + ")");
  }
  return bad;
}

export async function handleGetUploadUrls(
  payload: any[],
  sessionToken?: string,
) {
  const t = session.verifyToken(sessionToken);
  if (!t || (t.role !== "admin" && t.role !== "kandidat")) {
    return {
      success: false,
      sessionInvalid: true,
      message: "Sesi tidak valid",
    };
  }
  if (!hasBackend())
    return { success: false, error: "Backend belum dikonfigurasi." };
  const body = (payload && payload[0]) || payload || {};
  const files = Array.isArray(body.files) ? body.files : [];
  // K3 fix: folder upload kandidat SELALU turun dari sesi — folder bebas dari
  // klien (dengan hapusJenisVarian di bawah) bisa menghapus/menimpa dokumen
  // kandidat lain di master/<NAMA_LAIN>.
  const rawFolder = String(body.folder || "misc")
    .split("/")
    .filter((s) => s && s !== ".." && s !== ".")
    .join("/");
  const folder =
    t.role === "kandidat"
      ? "kandidat/" + normalizeWa(String(t.wa || ""))
      : rawFolder;
  if (files.length === 0)
    return { success: false, error: "Tidak ada file untuk diupload." };
  const urls: Record<string, any> = {};
  try {
    const { storageRequest, publicUrl, bucket } =
      await import("../../_lib/storage");
    // Two passes, on purpose.
    //
    // Pass 1 validates EVERY entry (extension allow-list) and collects the
    // targets. Validation must still fail the whole request before anything is
    // signed, exactly as the sequential version did.
    const targets: Array<{ key: string; path: string }> = [];
    for (const f of files) {
      const key = String(f.key || "").trim();
      if (!key) continue;
      const prefix =
        String(f.prefix || key)
          .trim()
          .replace(/[^a-zA-Z0-9_-]/g, "_") || "FILE";
      const ext =
        String(f.ext || "bin")
          .replace(/[^a-z0-9]/gi, "")
          .toLowerCase() || "bin";
      // S7 hardening (2026-10-04): `ext` came straight from the client and was
      // only stripped to [a-z0-9], so ANY extension (.svg, .html) was signed and
      // then PUT straight to storage, bypassing this function. Enforce the
      // server-side allow-list BEFORE signing the URL.
      if (!isAllowedUploadExtension(ext)) {
        // Built from the allow-list itself so the message cannot drift from the
        // set that actually gates the request.
        return {
          success: false,
          error:
            `Tipe file tidak diizinkan (${ext}). Gunakan: ` +
            [...ALLOWED_UPLOAD_EXTENSIONS]
              .map((e) => e.toUpperCase())
              .join(", ") +
            ".",
        };
      }
      targets.push({ key, path: (folder ? folder + "/" : "") + prefix + "." + ext });
    }

    // Pass 2 signs them, four at a time.
    //
    // NOTHING IS DELETED HERE (2026-10-28). This handler only SIGNS a URL; the
    // bytes are PUT by the browser afterwards, in a separate request that can
    // fail (offline, tab closed, bucket size limit, 120 s signature expiry).
    // `hapusJenisVarian()` used to run at this exact point, so a failed PUT
    // left the candidate with no document at all while the database still
    // pointed at the deleted object. The superseded variants are retired at
    // the CONFIRMATION step instead — `handleSimpanBerkasTahapan`, which is
    // the first moment the server knows the upload succeeded.
    //
    // Sequential signing cost one storage round-trip per file (~39 ms measured
    // RTT), so a six-document pemberkasan set spent ~0.25 s doing nothing. Four
    // at a time is a 2-4x saving and stays well under the `storage` bulkhead
    // (8 concurrent, kernel/resilience.ts) — going fully parallel would make a
    // large upload batch trip the bulkhead and fail the WHOLE request with
    // "Gagal membuat link upload".
    const SIGN_CONCURRENCY = 4;
    const signed: Array<{ rel: string; path: string }> = [];
    for (let i = 0; i < targets.length; i += SIGN_CONCURRENCY) {
      const chunk = targets.slice(i, i + SIGN_CONCURRENCY);
      const done = await Promise.all(
        chunk.map(async (t) => {
          const res = await storageRequest(
            "POST",
            "object/upload/sign/" + bucket() + "/" + t.path,
            {
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({ expiresIn: 120 }),
            },
          );
          return {
            path: t.path,
            rel:
              res && res.url
                ? String(res.url)
                : `/object/upload/sign/${bucket()}/${t.path}`,
          };
        }),
      );
      signed.push(...done);
    }

    targets.forEach((t, i) => {
      const { rel, path } = signed[i];
      urls[t.key] = {
        signedUrl: `${storageUrl().replace(/\/$/, "")}/storage/v1${rel.startsWith("/") ? rel : `/${rel}`}`,
        publicUrl: publicUrl(path),
      };
    });
    return { success: true, urls };
  } catch (_e: any) {
    return {
      success: false,
      error: "Gagal membuat link upload. Silakan coba lagi.",
    };
  }
}

export async function handleCekDataPelamar(
  payload: any[],
  sessionToken?: string,
) {
  let wa = String((payload && payload[0]) || "");
  const t = session.verifyToken(sessionToken);
  if (!t || (t.role !== "admin" && t.role !== "kandidat")) {
    return {
      success: false,
      sessionInvalid: true,
      message: "Sesi tidak valid",
    };
  }
  // K3 fix: kandidat hanya boleh cek profil DIRINYA — WA payload diabaikan.
  if (t.role === "kandidat") wa = normalizeWa(String(t.wa || ""));
  if (!wa) return { found: false, applications: [] };
  try {
    let rows = await findFormsByWa(wa);
    if (rows === undefined) rows = await findForms();
    const want = normalizeWa(wa);
    const apps = rows
      .filter((r: any) => normalizeWa(String(r.no_wa || r.wa || "")) === want)
      .map((r: any) => ({
        code: toText(r.code_job || ""),
        status: toText(r.status || "MENUNGGU"),
        timestamp: toText(r.timestamp || r.created_at || ""),
      }))
      .sort((a: any, b: any) =>
        String(b.timestamp).localeCompare(String(a.timestamp)),
      );
    const myRows = rows.filter(
      (r: any) => normalizeWa(String(r.no_wa || r.wa || "")) === want,
    );
    if (!myRows.length) {
      const cands = await findCandidates();
      const candRow = (Array.isArray(cands?.rows) ? cands.rows : []).find(
        (r: any) =>
          normalizeWa(String(pick(r, ["no_wa", "wa", "whatsapp"]) || "")) ===
          want,
      );
      if (candRow) {
        return {
          found: true,
          nama: toText(pick(candRow, ["nama_lengkap", "nama"])),
          gender: toText(pick(candRow, ["gender", "jenis_kelamin"])),
          usia: toText(pick(candRow, ["usia", "umur"])),
          tb: toText(pick(candRow, ["tb"])),
          bb: toText(pick(candRow, ["bb"])),
          pasPhoto: toText(pick(candRow, ["pas_photo"])) || "-",
          photoUrl: toText(pick(candRow, ["pas_photo"])) || "-",
          jftUrl: toText(pick(candRow, ["jft"])) || "-",
          sswUrl: toText(pick(candRow, ["ssw"])) || "-",
          email: toText(pick(candRow, ["email"])),
          isVip: isVipCatatan(pick(candRow, ["catatan_internal", "catatan_int"])),
          applications: apps,
        };
      }
      return { found: false, applications: apps };
    }
    const first = myRows[0];
    const pickFirstNonEmpty = (fields: string[]) => {
      for (const r of myRows) {
        const v = toText(pick(r, fields));
        if (v && v !== "-" && v !== "null") return v;
      }
      return "-";
    };
    const extraFilesMap: Record<string, any> = {};
    myRows.forEach((r: any) => {
      const ket = toText(pick(r, ["keterangan"])) || "";
      ket.split(";").forEach((p: string) => {
        const parts = p.split(":");
        if (parts.length >= 2) {
          const key = parts[0].trim().toUpperCase();
          const val = parts.slice(1).join(":").trim();
          if (key && val.startsWith("http") && !extraFilesMap[key])
            extraFilesMap[key] = val;
        }
      });
    });
    let finalPhoto = pickFirstNonEmpty(["pas_photo", "pasPhoto", "photo"]);
    let finalJft = pickFirstNonEmpty(["jft", "jft_url"]);
    let finalSsw = pickFirstNonEmpty(["ssw", "ssw_url"]);
    let finalEmail = "";
    // VIP dihitung di sini (helper server yang sama dengan gerbang lamaran
    // Magang) supaya form bisa melakukan pre-check SEBELUM round-trip. Server
    // tetap otoritatif — ini murni UX.
    let isVip = false;
    try {
      const cands = await findCandidates();
      const candRow = (Array.isArray(cands?.rows) ? cands.rows : []).find(
        (r: any) =>
          normalizeWa(String(pick(r, ["no_wa", "wa", "whatsapp"]) || "")) ===
          want,
      );
      if (candRow) {
        finalEmail = toText(pick(candRow, ["email"]));
        isVip = isVipCatatan(pick(candRow, ["catatan_internal", "catatan_int"]));
        if (finalPhoto === "-") {
          const cPhoto = toText(pick(candRow, ["pas_photo"]));
          if (cPhoto && cPhoto !== "-") finalPhoto = cPhoto;
        }
        if (finalJft === "-") {
          const cJft = toText(pick(candRow, ["jft"]));
          if (cJft && cJft !== "-") finalJft = cJft;
        }
        if (finalSsw === "-") {
          const cSsw = toText(pick(candRow, ["ssw"]));
          if (cSsw && cSsw !== "-") finalSsw = cSsw;
        }
      }
    } catch {
      /* fallback */
    }
    return {
      found: true,
      nama: toText(pick(first, ["nama_lengkap", "nama"])),
      gender: toText(pick(first, ["gender", "jenis_kelamin"])),
      usia: toText(pick(first, ["usia", "umur"])),
      tb: toText(pick(first, ["tb"])),
      bb: toText(pick(first, ["bb"])),
      pasPhoto: finalPhoto,
      photoUrl: finalPhoto,
      jftUrl: finalJft,
      sswUrl: finalSsw,
      email: finalEmail,
      isVip,
      applications: apps,
    };
  } catch {
    return { found: false, applications: [] };
  }
}

export async function handleSubmitApply(payload: any[], sessionToken?: string) {
  const d = (payload && payload[0]) || {};
  const wa = normalizeWa(String(d.wa || ""));
  const code = String(d.job || "").trim();
  if (!wa || !code || !d.nama)
    return { success: false, message: "Data lamaran tidak lengkap." };
  const applyDocCheck: Array<{ key: string; url: unknown }> = [
    { key: "PAS_PHOTO", url: d.photoFile || d.oldPhoto },
    { key: "CV", url: d.cvFile || d.oldCv },
    { key: "JFT", url: d.jftFile || d.oldJft },
    { key: "SSW", url: d.sswFile || d.oldSsw },
  ];
  (d.extraFiles || []).forEach((x: any, i: number) =>
    applyDocCheck.push({
      key: "extra#" + i + ":" + String((x && x.name) || "FILE"),
      url: x && x.url,
    }),
  );
  const badApplyDocs = badDocumentUrls(applyDocCheck);
  if (badApplyDocs.length) {
    return {
      success: false,
      message:
        "URL dokumen tidak valid (https + host penyimpanan resmi saja): " +
        badApplyDocs.join(", "),
    };
  }
  try {
    let job = await findJobByCodeFiltered(code);
    if (job === undefined) {
      const found = await findJobs();
      job =
        found.rows.find(
          (r: any) => String(pick(r, ["code_job", "code"]) || "") === code,
        ) || null;
    }
    if (!job)
      return { success: false, message: "Kode loker tidak ditemukan: " + code };
    const share = String(pick(job, ["dokumen_share"]) || "")
      .split(",")
      .map((s: string) => s.trim().toUpperCase())
      .filter(Boolean);
    const have = new Set();
    if (d.cvFile || d.oldCv) have.add("CV");
    if (d.jftFile || d.oldJft) have.add("JFT");
    if (d.sswFile || d.oldSsw) have.add("SSW");
    (d.extraFiles || []).forEach((x: any) =>
      have.add(String((x && x.name) || "").toUpperCase()),
    );
    const missingCore = share.filter(
      (req: string) => ["CV", "JFT", "SSW"].includes(req) && !have.has(req),
    );
    if (missingCore.length)
      return {
        success: false,
        message:
          "Berkas belum lengkap. Harup upload: " + missingCore.join(", "),
      };
    const jobBidang = String(
      pick(job, ["kategori", "category", "bidang", "sektor"]) || "",
    );
    // ── Gerbang VIP untuk job MAGANG (keputusan owner) ──────────────────────
    // Job kategori "Magang" hanya boleh DILAMAR oleh kandidatsiswa VIP/KELAS.
    // Ini titik ENFORCEMENT-nya: handleSubmitApply dipanggil PUBLIK (surfaces/
    // docs.ts sengaja TIDAK meneruskan sessionToken), jadi TIDAK ada sesi yang
    // bisa diandalkan — pelamar di-resolve dari nomor WA di payload.
    //
    // Predikatnya WAJIB sama dengan gate frontend (src/lib/vip.ts) dan gate AI
    // CV/simulator: `isVipCatatan` dari _lib/ai/interview-shared.ts — tag `[VIP]`
    // LITERAL (case-sensitive) ATAU `[KELAS xx]` (case-insensitive). `[vip]`
    // huruf kecil TIDAK diterima (parity legacy; lihat header vip.ts). Server
    // tidak boleh mengimpor dari src/, dan helper server yang ekuivalen memang
    // sudah ada — itu yang dipakai di sini, bukan regex yang disalin ulang.
    //
    // Ditaruh SETELAH job resolve dan SEBELUM baris lamaran ditulis, supaya
    // ditolak tanpa efek samping apa pun.
    if (String(jobBidang).trim().toLowerCase() === "magang") {
      const applicant = await findCandidateRow(wa);
      const applicantNote = applicant
        ? pick(applicant, ["catatan_internal", "catatan_int"])
        : "";
      if (!isVipCatatan(applicantNote)) {
        return {
          success: false,
          message:
            "Lowongan Magang hanya untuk siswa resmi ASJ (VIP). Hubungi admin untuk pendaftaran kelas.",
        };
      }
    }
    const body: Record<string, any> = {
      timestamp: new Date().toISOString(),
      code_job: code,
      kategory: String(d.bidang || jobBidang || ""),
      nama_lengkap: String(d.nama || "")
        .trim()
        .toUpperCase(),
      no_wa: wa,
      email: String(d.email || "").trim(),
      gender: String(d.gender || ""),
      usia: String(d.usia || ""),
      tb: String(d.tb || ""),
      bb: String(d.bb || ""),
      pas_photo: d.photoFile || d.oldPhoto || "",
      jft: d.jftFile || d.oldJft || "",
      ssw: d.sswFile || d.oldSsw || "",
      file_cv: d.cvFile || d.oldCv || "",
      status: "MENUNGGU",
      keterangan: (d.extraFiles || [])
        .map(
          (x: any) =>
            String((x && x.name) || "") + ":" + String((x && x.url) || ""),
        )
        .join(";"),
    };
    const existing = await findFormByWaJob(wa, code);
    if (existing && existing.id !== undefined) {
      // K3 fix: jalur publik TIDAK boleh menimpa lamaran existing (cukup tahu
      // wa+code bisa membajak/reset status lamaran orang lain) — PATCH hanya
      // untuk pemilik sesi/admin.
      if (!isOwnerOrAdmin(sessionToken, wa)) {
        return {
          success: false,
          message:
            "Lamaran untuk nomor WA ini sudah ada. Silakan login untuk memperbarui lamaran.",
        };
      }
      // FIRST WRITE — invalidate here, not at the top of the function.
      // `cacheClear()` used to be the very first statement, before the
      // `!wa || !code || !d.nama` guard. `submitApply` is public by design
      // (surfaces/docs.ts), so an anonymous POST of `{}` was rejected AND wiped
      // the whole in-process cache — public-base plus every candidate page. In a
      // loop that keeps the cache permanently cold, and every visitor pays the
      // full PostgREST read the cache exists to avoid.
      cacheClear();
      await supabaseJson("PATCH", "database_asj_form", {
        query: { id: "eq." + existing.id },
        body,
        headers: { Prefer: "return=minimal" },
      });
    } else {
      cacheClear();
      await upsertFormRow(body);
    }

    // K3b fix (2026-10-04): sinkronisasi dokumen ke baris kandidat/master HANYA
    // untuk PEMILIK nomor (atau admin).
    //
    // K3 di atas hanya menjaga PATCH `database_asj_form`. Dua blok berikutnya
    // berjalan TANPA cek apa pun, jadi penyerang ANONIM yang tahu nomor WA
    // korban bisa menimpa `database_candidate.pas_photo/jft/ssw/file_cv` dan
    // kolom berkas di `master_database_candidate` — dibuktikan oleh tes
    // `service-apply.test.ts` ("anonim TIDAK menulis ke database_candidate"),
    // yang gagal sebelum perubahan ini.
    //
    // Jalur publik TETAP boleh MEMBUAT lamaran (`upsertFormRow` di atas) —
    // itu memang self-service by design (HANDOVER: "write/link publik
    // self-service"). Yang ditutup hanya penulisan ke baris milik orang lain.
    //
    // `sessionToken` sengaja TIDAK diteruskan oleh surfaces/docs.ts (lihat
    // catatan di gerbang VIP di atas), jadi guard ini selalu `false` hari ini;
    // bentuknya sengaja sama dengan K3 supaya ia tetap benar kalau token itu
    // suatu saat diteruskan.
    if (isOwnerOrAdmin(sessionToken, wa)) {
      try {
        const candRow = await findCandidateRow(wa);
        if (candRow && candRow.id !== undefined) {
          const candPatch: Record<string, any> = {};
          if (String(body.pas_photo || "").trim() && body.pas_photo !== "-")
            candPatch.pas_photo = body.pas_photo;
          if (String(body.jft || "").trim() && body.jft !== "-")
            candPatch.jft = body.jft;
          if (String(body.ssw || "").trim() && body.ssw !== "-")
            candPatch.ssw = body.ssw;
          if (String(body.file_cv || "").trim() && body.file_cv !== "-")
            candPatch.file_cv = body.file_cv;
          if (Object.keys(candPatch).length) {
            await supabaseJson("PATCH", "database_candidate", {
              query: { id: "eq." + candRow.id },
              body: candPatch,
              headers: { Prefer: "return=minimal" },
            });
            /* MASTER IKUT DITULIS (2026-11-03). Sebelumnya blok ini hanya
               menulis `database_candidate`, sementara blok sesudahnya menulis
               master dari `d.extraFiles` — BUKAN dari `candPatch`. Akibatnya
               pas_photo/jft/ssw/file_cv masuk ke salinan saja.
               Dulu itu hanya membuat dua tabel berbeda; sekarang lebih buruk:
               trigger `trg_cermin_master_ke_candidate` mencerminkan master ke
               salinan, jadi nilai yang baru ditulis ke salinan akan TERTIMPA
               kembali oleh nilai master yang lebih lama. Nama kolom master
               berbeda untuk dua di antaranya (`jft`→`jft_url`,
               `ssw`→`ssw_url`). */
            const mRow = await findMasterByWa(wa);
            if (mRow && mRow.id !== undefined) {
              const masterPatch: Record<string, string> = {};
              if (candPatch.pas_photo) masterPatch.pas_photo = candPatch.pas_photo;
              if (candPatch.jft) masterPatch.jft_url = candPatch.jft;
              if (candPatch.ssw) masterPatch.ssw_url = candPatch.ssw;
              if (candPatch.file_cv) masterPatch.file_cv = candPatch.file_cv;
              if (Object.keys(masterPatch).length) {
                await supabaseJson("PATCH", "master_database_candidate", {
                  query: { id: `eq.${mRow.id}` },
                  body: masterPatch,
                  headers: { Prefer: "return=minimal" },
                });
              }
            }
          }
        }
      } catch {
        /* non-fatal */
      }
      try {
        const mRow = await findMasterByWa(wa);
        if (mRow && mRow.id !== undefined) {
          const masterPatch: Record<string, any> = {};
          (d.extraFiles || []).forEach((x: any) => {
            const label = String((x && x.name) || "")
              .trim()
              .toUpperCase();
            const url = String((x && x.url) || "").trim();
            if (!label || !url) return;
            const key = fileLabelKey(label);
            const map = key ? FILE_LABEL_COLUMNS[key] : null;
            if (map && map.master) masterPatch[map.master] = url;
          });
          if (Object.keys(masterPatch).length) {
            await supabaseJson("PATCH", "master_database_candidate", {
              query: { id: "eq." + mRow.id },
              body: masterPatch,
              headers: { Prefer: "return=minimal" },
            });
          }
        }
      } catch {
        /* non-fatal */
      }
    }
    try {
      const { notifyAdmins } = await import("../../_lib/fcm-helpers");
      notifyAdmins(
        "Lamaran Baru!",
        `${d.nama || "Kandidat"} baru saja melamar posisi ${code}.`,
        "/admin",
      );
    } catch {
      /* non-fatal */
    }
    // Item 7 (2026-09-25): parse dokumen kandidat bersifat admin-only — hanya
    // dipicu manual dari menu Parse admin. Upload/apply kandidat tidak boleh
    // memicu parsing otomatis, jadi pemicu ingest di sini sengaja dihapus.
    return {
      success: true,
      message: "Lamaran berhasil dikirim. Terima kasih.",
    };
  } catch (e: any) {
    return { success: false, message: safeError("Gagal simpan lamaran.", e) };
  }
}

export async function handleGetExistingCandidateJsonByWa(
  payload: any[],
  sessionToken?: string,
) {
  const wa = String((payload && payload[0]) || "");
  try {
    const row = await findCandidateRow(wa);
    if (!row) return { success: false, error: "Kandidat tidak ditemukan." };
    const data = mapCandidate(row);
    if (isOwnerOrAdmin(sessionToken, wa)) return { success: true, data };
    return { success: true, data: pickPrefill(data), limited: true };
  } catch (e: any) {
    return { success: false, error: safeError("Gagal memuat data kandidat.", e) };
  }
}

export async function handleSimpanKandidatDanUpload(
  payload: any[],
  sessionToken?: string,
) {
  const guard = requireRole(sessionToken || "", "admin");
  if (guard.error) return guard.error;
  const d = (payload && payload[0]) || {};
  const wa = normalizeWa(String(d.wa || ""));
  if (!d.nama || !wa)
    return { success: false, error: "Nama dan nomor WA wajib diisi." };
  if (wa.length < 12 || wa.length > 13)
    return { success: false, error: "Nomor WA tidak valid (" + wa + ")." };
  try {
    const nama = String(d.nama).trim().toUpperCase();
    let existing = await findCandidateRow(wa);
    const idKand = existing
      ? String(pick(existing, ["id_kandidat", "id"]) || "")
      : await nextCandidateId();
    const folder = masterFolder(nama);
    const uploaded: string[] = [];
    const files = Array.isArray(d.files) ? d.files : [];
    const fileUrls: Record<string, any> = {};
    const { uploadBase64 } = await import("../../_lib/storage");
    for (const f of files) {
      if (!f) continue;
      const label = String(f.label || "").toUpperCase();
      let url = String(f.url || "").trim();
      if (!url && f.data) {
        const ext =
          String(f.name || "file")
            .split(".")
            .pop() || "jpg";
        url =
          (await uploadBase64(f.data, folder, (label || "FILE") + "." + ext)) ??
          "";
      }
      // C6 fix: a client-supplied URL string must be https from an allow-listed
      // storage host (base64 uploads already produced our own public URL).
      const badAdminDocs = badDocumentUrls([{ key: label || "FILE", url }]);
      if (badAdminDocs.length)
        return {
          success: false,
          error:
            "URL file tidak valid (https + host penyimpanan resmi saja): " +
            badAdminDocs.join(", "),
        };
      if (url) {
        fileUrls[label] = url;
        uploaded.push(label);
      }
    }
    const now = new Date().toISOString();
    /* Password login kandidat.
       Dulu: angka ACAK 6 digit, di-hash, dan dikembalikan sebagai
       `generatedPassword` — tetapi tidak ada komponen UI yang membacanya, jadi
       kandidat yang didaftarkan admin tidak pernah bisa login dan admin tidak
       punya apa pun untuk diteruskan (laporan pemilik 2026-11-27, ASJ10018).
       Sekarang: admin boleh menentukan sendiri lewat `d.password`; kalau tidak,
       yang dipakai adalah password default yang SUDAH dijanjikan aplikasi
       (`login.pass_hint_reg`) — 4 digit terakhir nomor WA. Nilainya tetap
       dikembalikan supaya layar bisa menampilkannya. */
    const generatedPassword =
      String(d.password || "").trim() || defaultPasswordFor(wa);
    if (generatedPassword.length < 4)
      return { success: false, error: "Password minimal 4 karakter." };
    const hash = bcrypt.hashSync(generatedPassword, 10);
    const candBody: Record<string, any> = {
      id_kandidat: idKand,
      nama_lengkap: nama,
      gender: String(d.gender || ""),
      usia: String(d.usia || ""),
      tb: String(d.tb || ""),
      bb: String(d.bb || ""),
      pendidikan: String(d.pendidikan || ""),
      no_wa: wa,
      id_loker_pilihan: String(d.loker || ""),
      tahapan_seleksi: "LIST",
      // Keputusan pemilik 2026-11-27: kandidat baru langsung "Aktif". Sebelumnya
      // kolom ini ditulis kosong, sehingga panel menampilkan status kosong untuk
      // 5 kandidat yang lahir dari jalur ini.
      status_kandidat: "Aktif",
      tanggal_daftar: now,
      pas_photo: fileUrls.PAS_PHOTO || "",
      jft: fileUrls.JFT || "",
      ssw: fileUrls.SSW || "",
      file_cv: fileUrls.CV || "",
      password_kandidat: buildStoredPassword(generatedPassword, hash),
      // `false` = "masih memakai password default", sehingga 4 digit terakhir
      // WA ikut berlaku di login. Password pilihan admin menutup jalur itu.
      password_diubah: generatedPassword !== defaultPasswordFor(wa),
      created_at: now,
      updated_at: now,
    };
    const masterBody: Record<string, any> = {
      id_kandidat: idKand,
      nama_lengkap: nama,
      gender: candBody.gender,
      usia: candBody.usia,
      tb: candBody.tb,
      bb: candBody.bb,
      no_wa: wa,
      pas_photo: candBody.pas_photo,
      jft_url: fileUrls.JFT || "",
      ssw_url: fileUrls.SSW || "",
      file_cv: fileUrls.CV || "",
    };
    const formBody: Record<string, any> = {
      timestamp: now,
      code_job: String(d.loker || ""),
      nama_lengkap: nama,
      no_wa: wa,
      gender: candBody.gender,
      usia: candBody.usia,
      tb: candBody.tb,
      bb: candBody.bb,
      pas_photo: candBody.pas_photo,
      jft: fileUrls.JFT || "",
      ssw: fileUrls.SSW || "",
      file_cv: fileUrls.CV || "",
      status: "MENUNGGU",
    };
    // FIRST WRITE (both branches below) — see the note on handleSubmitApply:
    // a rejected request (bad WA, missing nama, invalid document URL) must not
    // invalidate the shared cache, so the clear lives here instead of above the
    // validation.
    cacheClear();
    if (existing && existing.id !== undefined) {
      const upd = Object.assign({}, candBody);
      delete upd.id_kandidat;
      delete upd.password_kandidat;
      delete upd.password_diubah;
      delete upd.tanggal_daftar;
      delete upd.tahapan_seleksi;
      delete upd.status_kandidat;
      delete upd.created_at;
      await supabaseJson("PATCH", "database_candidate", {
        query: { id: "eq." + existing.id },
        body: upd,
        headers: { Prefer: "return=minimal" },
      });
    } else {
      await supabaseUpsert("database_candidate", candBody, ["no_wa"], {
        headers: { Prefer: "return=minimal" },
      });
    }
    const mRow = await findMasterByWa(wa);
    if (mRow && mRow.id !== undefined) {
      await supabaseJson("PATCH", "master_database_candidate", {
        query: { id: "eq." + mRow.id },
        body: Object.assign({}, masterBody, { updated_at: now }),
        headers: { Prefer: "return=minimal" },
      });
    } else {
      await supabaseUpsert(
        "master_database_candidate",
        Object.assign({ created_at: now, updated_at: now }, masterBody),
        ["no_wa"],
        { headers: { Prefer: "return=minimal" } },
      );
    }
    const fRow = await findFormByWa(wa);
    if (fRow && fRow.id !== undefined) {
      await supabaseJson("PATCH", "database_asj_form", {
        query: { id: "eq." + fRow.id },
        body: Object.assign({}, formBody, { updated_at: now }),
        headers: { Prefer: "return=minimal" },
      });
    } else {
      await upsertFormRow(
        Object.assign({ created_at: now, updated_at: now }, formBody),
      );
    }
    // Item 7 (2026-09-25): parse dokumen kandidat bersifat admin-only — hanya
    // dipicu manual dari menu Parse admin, tidak pernah oleh unggahan kandidat.
    // Emit domain event for each uploaded file
    if (wa) {
      for (const label of uploaded) {
        emit({
          type: "document.uploaded",
          wa,
          kind: label,
          path: fileUrls[label] || "",
          at: new Date().toISOString(),
        });
      }
    }
    return { success: true, uploaded, generatedPassword };
  } catch (e: any) {
    return { success: false, error: safeError("Gagal simpan kandidat.", e) };
  }
}

export async function handleSimpanBerkasTahapan(
  payload: any[],
  sessionToken?: string,
) {
  const d = (payload && payload[0]) || {};
  const t = session.verifyToken(sessionToken);
  if (!t || (t.role !== "admin" && t.role !== "kandidat"))
    return {
      success: false,
      sessionInvalid: true,
      message: "Sesi tidak valid",
    };
  if (t.role === "kandidat") {
    const dWa = normalizeWa(String(d.wa || ""));
    if (dWa && normalizeWa(String(t.wa || "")) !== dWa)
      return { success: false, error: "Nomor WA tidak sesuai sesi." };
  }
  // H-1 (2026-11-18): a candidate's WA ALWAYS comes from the session. The
  // payload's `wa` is only allowed to agree with it; an admin may target a
  // different WA, but the storage folder below is still derived from the DB
  // row for that WA — never from client-supplied `nama`.
  const wa = t.role === "kandidat"
    ? normalizeWa(String(t.wa || ""))
    : normalizeWa(String(d.wa || ""));
  const jenis = String(d.jenisBerkas || "")
    .trim()
    .toUpperCase();
  const f = d.file || {};
  const directUrl = String(d.fileUrl || (f && f.url) || "").trim();
  if (!wa || (!directUrl && !f.data))
    return { success: false, error: "Data tidak lengkap." };
  // C6 fix: a direct (client-supplied) URL must be https from an allow-listed host.
  const badBerkasDocs = badDocumentUrls([
    { key: jenis || "DOKUMEN", url: directUrl },
  ]);
  if (badBerkasDocs.length) {
    return {
      success: false,
      error:
        "URL dokumen tidak valid (https + host penyimpanan resmi saja): " +
        badBerkasDocs.join(", "),
    };
  }
  try {
    const candRow = await findCandidateRow(wa);
    const mRow = await findMasterByWa(wa);
    // H-1: sebelumnya folder diambil dari `d.nama` klien. Kandidat A cukup
    // mengirim nama kandidat B untuk menimpa/menghapus varian di folder B.
    // Sekarang nama dan folder turun dari baris DB milik WA yang sudah lolos
    // guard sesi di atas. Fallback dipakai hanya jika kedua baris belum ada.
    const nama = String(
      pick(candRow || {}, ["nama_lengkap", "nama"]) ||
        mRow?.nama_lengkap ||
        "KANDIDAT",
    )
      .trim()
      .toUpperCase();
    const folder = masterFolder(nama);

    // H-1: validasi label dilakukan SEBELUM upload. Sebelumnya jenis tanpa
    // kolom tujuan tetap mengunggah byte, menghapus varian lama, memicu
    // cacheClear(), baru lalu mengembalikan error — pembayaran penuh untuk
    // sebuah penolakan.
    const labelKey = fileLabelKey(jenis);
    const map = labelKey ? FILE_LABEL_COLUMNS[labelKey] : null;
    if (!map) {
      return {
        success: false,
        error: `Jenis berkas "${jenis || "-"}" belum punya kolom penyimpanan — berkas tidak disimpan.`,
      };
    }

    const ext =
      String(f.name || "file")
        .split(".")
        .pop() || "jpg";
    let fileName = (jenis || "DOKUMEN") + "." + ext;
    const isCv = jenis === "CV" || jenis === "CV_REVISI";
    if (isCv && candRow) {
      const jobCode = String(
        pick(candRow, ["id_loker_pilihan", "id_loker"]) || "",
      )
        .trim()
        .toUpperCase()
        .replace(/[^A-Z0-9_-]/g, "_");
      if (jobCode) fileName = "JOB" + jobCode + "_CV." + ext;
    }
    let url = directUrl;
    if (!url) {
      const { uploadBase64 } = await import("../../_lib/storage");
      url = (await uploadBase64(f.data, folder, fileName)) ?? "";
      if (!url) return { success: false, error: "Upload gagal." };
    }
    // CONFIRMATION POINT (2026-10-28). `url` is now a real object — either the
    // client uploaded to the signed URL and told us, or uploadBase64 just stored
    // it. Only here is it safe to retire the older variants of this slot; doing
    // it before the upload (the old `handleGetUploadUrls`) destroyed the
    // previous document whenever the upload failed.
    try {
      const { hapusJenisVarian } = await import("../../_lib/storage");
      const keep = decodeURIComponent(String(url).split("/").pop() || "");
      const stem = keep.replace(/\.[^.]+$/, "");
      if (keep && stem) await hapusJenisVarian(folder, stem, keep);
    } catch {
      /* best-effort: varian lama bukan alasan menolak simpan */
    }
    // FIRST WRITE from here on (syncFormMailDariUpload + the row patches).
    // `cacheClear()` belongs here, not before the session/`wa`/URL validation
    // above: a request that is rejected must not invalidate the public cache.
    cacheClear();
    try {
      await syncFormMailDariUpload(
        wa,
        nama,
        jenis,
        url,
        candRow
          ? String(pick(candRow, ["id_loker_pilihan", "id_loker"]) || "")
          : "",
      );
    } catch {
      /* non-fatal */
    }
    if (map.cand && candRow && candRow.id !== undefined) {
      await supabaseJson("PATCH", "database_candidate", {
        query: { id: "eq." + candRow.id },
        body: { [map.cand]: url },
        headers: { Prefer: "return=minimal" },
      });
    }
    if (map.master && mRow && mRow.id !== undefined) {
      await supabaseJson("PATCH", "master_database_candidate", {
        query: { id: "eq." + mRow.id },
        body: { [map.master]: url },
        headers: { Prefer: "return=minimal" },
      });
    }
    if (map.pemberkasan) {
      await supabaseJson("POST", "pemberkasan_checklist", {
        query: { on_conflict: "wa,tahap" },
        body: {
          wa,
          nama_lengkap: nama,
          tahap: 1,
          updated_at: new Date().toISOString(),
          [map.pemberkasan]: url,
        },
        headers: { Prefer: "return=minimal,resolution=merge-duplicates" },
      });
    }
    // Item 7 (2026-09-25): parse dokumen kandidat bersifat admin-only — unggah
    // berkas tahapan tidak boleh memicu parsing otomatis, jadi ingest dihapus.
    // Emit domain event for document upload
    if (wa && url) {
      emit({
        type: "document.uploaded",
        wa,
        kind: jenis || "UNKNOWN",
        path: url,
        at: new Date().toISOString(),
      });
    }
    try {
      const { notifyAdmins } = await import("../../_lib/fcm-helpers");
      notifyAdmins(
        "Berkas Baru!",
        `${nama || "Kandidat"} mengunggah ${jenis || "dokumen"}.`,
        "/admin",
      );
    } catch {
      /* non-fatal */
    }
    return { success: true };
  } catch (_e: any) {
    return {
      success: false,
      error: "Gagal menyimpan berkas. Silakan coba lagi.",
    };
  }
}

export async function handleSimpanRevisiKandidat(
  payload: any[],
  sessionToken?: string,
) {
  const guard = requireRole(sessionToken || "", "kandidat");
  if (guard.error) return guard.error;
  const wa = String((payload && payload[0]) || "");
  const f = (payload && payload[1]) || {};
  const directUrl = String(f.url || f.fileUrl || "").trim();
  if (!wa || (!directUrl && !f.data))
    return { success: false, error: "Data tidak lengkap." };
  // IDOR guard (2026-09-04): a kandidat may only attach a revisi to their OWN
  // WA — payload[0] names the target row, so scope it to the session.
  const revSession = session.verifyToken(sessionToken);
  if (
    revSession &&
    revSession.role === "kandidat" &&
    normalizeWa(String(revSession.wa || "")) !== normalizeWa(wa)
  ) {
    return {
      success: false,
      error: "Akses ditolak: nomor WA tidak sesuai sesi.",
    };
  }
  // C6 fix: a direct (client-supplied) URL must be https from an allow-listed host.
  const badRevisiDocs = badDocumentUrls([{ key: "CV_REVISI", url: directUrl }]);
  if (badRevisiDocs.length) {
    return {
      success: false,
      error:
        "URL dokumen tidak valid (https + host penyimpanan resmi saja): " +
        badRevisiDocs.join(", "),
    };
  }
  try {
    const row = await findMasterByWa(wa);
    const nama =
      row && row.nama_lengkap
        ? String(row.nama_lengkap).toUpperCase()
        : "KANDIDAT";
    const folder = masterFolder(nama);
    const ext =
      String(f.name || "file")
        .split(".")
        .pop() || "jpg";
    let fileName = "CV_REVISI." + ext;
    let cvJobCode = "";
    const candRow = await findCandidateRow(wa);
    if (candRow) {
      const jobCode = String(
        pick(candRow, ["id_loker_pilihan", "id_loker"]) || "",
      )
        .trim()
        .toUpperCase()
        .replace(/[^A-Z0-9_-]/g, "_");
      if (jobCode) {
        fileName = "JOB" + jobCode + "_CV." + ext;
        cvJobCode = jobCode;
      }
    }
    let url = directUrl;
    if (!url) {
      const { uploadBase64 } = await import("../../_lib/storage");
      url = (await uploadBase64(f.data, folder, fileName)) ?? "";
      if (!url) return { success: false, error: "Upload gagal." };
    }
    // Same confirmation point as handleSimpanBerkasTahapan: the object exists
    // now, so retiring its older variants cannot lose the document.
    try {
      const { hapusJenisVarian } = await import("../../_lib/storage");
      const keep = decodeURIComponent(String(url).split("/").pop() || "");
      const stem = keep.replace(/\.[^.]+$/, "");
      if (keep && stem) await hapusJenisVarian(folder, stem, keep);
    } catch {
      /* best-effort */
    }
    // FIRST WRITE from here on (syncFormMailDariUpload + the row patches) —
    // not before the session/WA/URL validation above.
    cacheClear();
    try {
      await syncFormMailDariUpload(wa, nama, "CV", url, cvJobCode);
    } catch {
      /* non-fatal */
    }
    if (candRow && candRow.id !== undefined) {
      await supabaseJson("PATCH", "database_candidate", {
        query: { id: "eq." + candRow.id },
        body: { file_cv: url },
        headers: { Prefer: "return=minimal" },
      });
    }
    if (row && row.id !== undefined) {
      await supabaseJson("PATCH", "master_database_candidate", {
        query: { id: "eq." + row.id },
        body: { file_cv: url },
        headers: { Prefer: "return=minimal" },
      });
    }
    // Item 7 (2026-09-25): parse dokumen kandidat bersifat admin-only — unggah
    // revisi CV tidak boleh memicu parsing otomatis, jadi ingest dihapus.
    return { success: true };
  } catch (e: any) {
    return { success: false, error: safeError("Gagal upload revisi.", e) };
  }
}
