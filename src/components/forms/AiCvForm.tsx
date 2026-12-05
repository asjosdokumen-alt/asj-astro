/**
 * AiCvForm.tsx — AI CV Chat + Preview Form (ai_form.html)
 * Source: legacy/ai_form.html (1:1 match)
 * Split panel: Chat AI Jeklin (left 35%) + CV Preview Form (right 65%)
 */
import { useState, useRef, useEffect, useLayoutEffect } from 'preact/hooks';
import { showToast } from '../Toast';
import { authStore } from '../../store/authReactive';
import { t, toggleLang, useLang } from '../../store/i18n';
import { apiClient, type ApiError } from '../../lib/apiClient';
import { aiCvAccessRedirect } from '../../lib/vip';
import { navigateTo } from '../../lib/navigate';
import { kouritsuSekolah } from '../../lib/helpers_cv';
import { validate, waSchema, kandidatLoginSchema } from '../../lib/schemas';

import type { ChatMessage } from '../../types/api';
import Icon from '../ui/Icon';
import AiUnavailableBanner from '../ui/AiUnavailableBanner';
import { mapAiCvDraft } from '../../lib/aiCvDraft';
import { uploadMany, type UploadCollectionError } from '../../lib/cloudinary';
import { AI_FILE_COLUMNS } from '../../lib/documentColumns';
import { AI_CV_FLAT_KEYS, applyAiCvRows, buildAiCvNested, isiYangKosongSaja, parseAiCvDraft, parseAiCvRows, patchAiDenganKonflik, type AiCvRow, type KonflikKolom } from '../../lib/aiCvDraft';
import KonflikAiPanel from '../ui/KonflikAiPanel';
import { PAIRED_FIELDS, resolvePairEdit, jpOf, SEPATU_PAIRS, BAJU_PAIRS, TOPI_PAIRS } from '../../lib/aiCvPairs';
import {
  PEKERJAAN, JURUSAN, HUBUNGAN_KELUARGA, GOLONGAN_DARAH,
  GENDER_PAIRS, AGAMA_PAIRS, STATUS_NIKAH_PAIRS, TANGAN_PAIRS,
  YA_TIDAK_PAIRS, RIWAYAT_JEPANG_PAIRS, JENIS_KERJA_PAIRS, TINGGAL_PAIRS,
  VISA_JEPANG, STATUS_TINGGAL_JP, LEVEL_BAHASA_JEPANG, STATUS_BELAJAR_JP,
  LAMA_BELAJAR_JP, LEVEL_INGGRIS, OLAHRAGA, MBTI_TIPE, BULAN_SIM, PROVINSI,
  SSW_BIDANG, UJIAN_JP, UJIAN_BAHASA,
  /* Angka & ukuran berlabel Jepang (2026-11-13): nilai tetap angka, label
     yang berbahasa Jepang — lihat catatan di `opsi-form.ts` §3f. */
  LAMA_ASRAMA, LAMA_KERJA_JP, VISUS_MATA, KOTA, BIDANG_KERJA,
  /* Saran jawaban (2026-12-05): kolom esai boleh DIISI dari daftar, lalu
     disunting — bukan dropdown yang mengikat nilai. Lihat `TextAreaPair`. */
  KEAHLIAN, SARAN_PROMO, SARAN_LEBIH, SARAN_KURANG, SARAN_HOBI,
  SARAN_MOTIVASI, SARAN_ALASAN, SARAN_PULANG, SARAN_KEINGINAN, SARAN_TUJUAN,
  labelJp, pairDisplay, type Opsi, type SaranJawaban,
} from '../../lib/opsi-form';
import { levelOptions, sortEduRows, tingkatLabel } from '../../lib/cvRows';
import { umurDariTglLahir } from '../../lib/usia';
import { isCurrent, joinPeriod, monthLabel, monthOptions, PERIODE_SEKARANG, splitPeriod, yearOptions } from '../../lib/cvPeriod';
import { useOverlay } from '../ui/useOverlay';
import DocumentPreviewModal from '../DocumentPreviewModal';
import { thumbUrl } from '../../lib/thumbUrl';

/**
 * What the upload row needs to draw a thumbnail and open a preview.
 *
 * `url` is a remote URL for a file that is already stored, or a `blob:` URL
 * for one the candidate just picked (not uploaded yet). `mime` is carried
 * because a blob URL has no extension — see `DocumentPreviewModal`'s prop.
 */
interface DocPreview { url: string; mime: string; name: string; }

/** Best-effort MIME from a stored URL; empty when it cannot be told. */
const mimeOfUrl = (url: string): string => {
  if (/\.pdf(\?|#|$)/i.test(url)) return 'application/pdf';
  if (/\.(jpe?g|png|webp|gif|avif)(\?|#|$)/i.test(url)) return 'image/*';
  return '';
};

/** Last path segment, decoded — the label a thumbnail cannot show. */
const nameOfUrl = (url: string): string => {
  const last = url.split(/[?#]/)[0].split('/').pop() || '';
  try { return decodeURIComponent(last); } catch { return last; }
};

interface CvData {
  nama: string; katakana: string; panggilan: string; panggilan_katakana: string;
  tmplahir: string; tmplahir_jp: string; tgllahir: string; umur: string; gender: string; agama: string;
  /* JP halves of the paired identity columns. Legacy kept these as separate
     columns too (`identitas.gender_jp` / `agama_jp` / `status_nikah_jp`) because
     the employer reads the kanji, not the Indonesian. They are filled
     automatically by `resolvePairEdit` — see `aiCvPairs.ts`. */
  gender_jp: string; agama_jp: string; status_jp: string;
  goldar: string; status: string; anak: string; email: string; alamat: string;
  /* Alamat versi Jepang (〒 + urutan terbesar→terkecil). Diisi AI bersama
     `alamat`; kolomnya sudah dipakai rirekisho/template CV. */
  alamat_jp: string;
  hp: string; hpdarurat: string;
  /** Nama & hubungan kontak darurat — paritas Form Master (2026-10-25). */
  darurat_nama: string; darurat_hubungan: string; ktp: string; paspor: string; sim: string;
  paspor_status: string; sim_status: string;
  /* Paspor: terbit / berlaku / kota terbit. Form Master sudah menanyakan
     ketiganya; CV AI tidak, jadi kandidat VIP tidak punya jalan mengisinya.
     Ditambahkan 2026-10-25 — lihat catatan paritas di `AI_CV_FLAT_KEYS`. */
  tgl_terbit_paspor: string; exp_paspor: string; kota_paspor: string;
  tb: string; bb: string; tangan: string; sepatu: string; baju: string; topi: string; tahan_ac: string;
  matakanan: string; matakiri: string; kacamata: string; butawarna: string; tato: string;
  tindik: string;
  rokok: string; alkohol: string;
  alergi_id: string; alergi_jp: string; medis_id: string; medis_jp: string; laka_id: string; laka_jp: string;
  riwayatjepang: string;
  promo_id: string; promo_jp: string; lebih_id: string; lebih_jp: string;
  kurang_id: string; kurang_jp: string; hobi_id: string; hobi_jp: string;
  keahlian_id: string; keahlian_jp: string; moti_id: string; moti_jp: string;
  alasan_id: string; alasan_jp: string; pulang_id: string; pulang_jp: string;
  keinginan_id: string; keinginan_jp: string; tujuan_id: string; tujuan_jp: string;
  lama: string; gaji_yen: string; tabungan: string;
  /** Migrasi 044 — dipakai template `rirekisho-detail`. */
  kelompok_tinggal: string; bisa_memasak: string; penghasilan: string; restu_keluarga: string;
  bhs_jepang: string; nilai: string; lisensi: string;
  /** Lisensi SSW kedua — Form Master punya dua slot, CV AI dulu hanya satu. */
  lisensi2: string; no_coe: string;
  kenalan_nama_id: string; kenalan_nama_jp: string; kenalan_hub_id: string; kenalan_hub_jp: string;
  kenalan_kerja_id: string; kenalan_kerja_jp: string; kenalan_usia: string;
  kenalan_alamat_id: string; kenalan_alamat_jp: string;
  /* ── Migrasi 022 (2026-10-27): pertanyaan yang sebelumnya tidak ada di form
     mana pun, padahal dicetak salah satu dari empat form CV. Lihat
     `deliverables/cv-template-sel-kosong-2026-10-26.md`. ─────────────────── */
  kenalan_status: string;
  visa: string; negara_lain: string; jarak_jakarta: string; lama_penerbangan: string;
  rencana_sim: string; wilayah_sekolah: string;
  tes_hitung: string; tes_pushup: string; tes_squat: string; tinggal_kursus: string; lamakerja: string; olahraga: string;
  mbti: string;
  lama_belajar_jp: string; status_belajar_jp: string; bab_belajar_jp: string;
  level_jepang: string; bhs_inggris: string; bahasa_lain: string;
  sertifikat_lain: string; catatan_cv: string;
  /* Migrasi 047: pasangan Jepang. Diisi tombol Terjemahkan / AI, bukan diketik
     manual — template memilih sisi mana yang dicetak. */
  level_jepang_jp: string; bhs_inggris_jp: string; bahasa_lain_jp: string;
  sertifikat_lain_jp: string; catatan_cv_jp: string; darurat_nama_jp: string;
  [key: string]: string;
}

const CV_FIELDS = AI_CV_FLAT_KEYS;

/** Balasan `loginKandidat` (surfaces/auth.ts → identity.loginKandidat). */
interface LoginKandidatRes {
  sessionToken?: string;
  token?: string;
  user?: string;
}

/**
 * Balasan `processAIChat`.
 *
 * `data` adalah objek BERSARANG (`{identitas, fisik, medis, …}`) — bentuk yang
 * diminta prompt di _lib/ai/chat.ts, bukan kunci flat. Karena itu ia harus lewat
 * `mapAiCvDraft` sebelum masuk ke state flat `cv`; menebarnya langsung hanya
 * menambahkan kunci `identitas`/`fisik` yang tidak dirender siapa pun.
 */
interface ProcessAIChatRes {
  reply?: string;
  error?: string;
  data?: unknown;
  suggestions?: string[];
}

const EMPTY_CV: CvData = Object.fromEntries(CV_FIELDS.map(k => [k, ''])) as CvData;

/**
 * Repeatable row shapes for the three dynamic CV sections.
 *
 * Legacy kept these as `arrayFields` (`ai_form.ts:309-341`) and rendered them
 * with `renderEditableArray`, capping the lists at 5 / 3 / 5. The port shipped
 * the section headings with a "Belum ada data…" placeholder and no controls, so
 * there was no way to enter education, work history, or family at all — the CV
 * could describe a person's height but not their school.
 *
 * The caps are the legacy caps, not arbitrary: the printed CV template has
 * fixed rows, and a sixth entry would be silently dropped at render time. The
 * UI stops at the cap so the candidate is never asked for data that cannot be
 * shown.
 */
/* `id` is a stable row identity, NOT the array index. The rows are reorderable
   (see `sortEduRows`) and deletable, and both operations make the index a
   moving target: a row keyed by its index hands its DOM node — and any state
   inside it, e.g. `MonthYearField`'s pending month — to whatever row slides
   into that slot. Keying by `id` makes the node travel with the row instead. */
interface EduRow {
  id: number;
  tingkat: string; sekolah_id: string; sekolah_jp: string; kota: string;
  jurusan_id: string; jurusan_jp: string; masuk: string; lulus: string;
  /** NEGERI | SWASTA — 国公私 di form Jepang (migrasi 027). */
  status_sekolah: string;
}
interface JobRow {
  id: number;
  perusahaan_id: string; perusahaan_jp: string; jabatan_id: string; jabatan_jp: string; kota: string;
  /** 退職理由 — migrasi 057. Belum dicetak template mana pun. */
  alasan: string;
  jenis_jp: string; bidang_jp: string; catatan_jp: string;
  masuk: string; keluar: string; gaji: string;
  /** 雇用形態 / 業種 / 備考 — migrasi 022. */
  jenis: string; bidang: string; catatan: string;
}
interface FamRow {
  id: number;
  hubungan_id: string; hubungan_jp: string; nama: string; katakana: string;
  umur: string; pekerjaan_id: string; pekerjaan_jp: string; gaji: string;
  /** 同居区分 / 電話 — migrasi 022. */
  tinggal: string; hp: string;
}

const EDU_MAX = 6; // migrasi 028: slot ke-6 supaya LPK muat tanpa menghapus jenjang lain
/* Batas ini dulu 3, mengikuti jumlah kolom `pekerjaan_1..3`. Sejak
   `candidate_pekerjaan` (migrasi 032) riwayat kerja TIDAK lagi dibatasi kolom,
   jadi 3 bukan batas data — hanya batas cetak: rirekisho punya 3–4 baris.
   Menaikkannya ke 8 membuat kandidat bisa MENYIMPAN lebih banyak (data nyata
   sudah ada yang 8: ASJ00184), sementara template tetap mencetak sebanyak
   barisnya. Form yang memuat draf lama juga tidak lagi memotong: `rowsToState`
   memetakan semua baris, dan `__pekerjaanLengkap` mengirim daftar utuh. */
const JOB_MAX = 8;
const FAM_MAX = 5;

/**
 * Monotonic source of row identities.
 *
 * Module scope rather than `useRef` for two reasons: the id is minted inside a
 * click handler (outside any component instance), and it must be unique across
 * every `AiCvForm` on the page — the admin panel mounts one per applicant, and
 * two instances sharing a counter range would collide on keys. The id is only
 * ever compared for equality: never rendered, never persisted, and never sent
 * (the save payload maps explicit fields, so `id` cannot reach the wire).
 */
let rowSeq = 0;
const nextRowId = (): number => ++rowSeq;

/** A fresh, empty row carrying its own stable identity. */
const newEduRow = (): EduRow => ({ id: nextRowId(), tingkat: '', sekolah_id: '', sekolah_jp: '', jurusan_id: '', jurusan_jp: '', masuk: '', lulus: '', status_sekolah: '', kota: '' });

/**
 * Baris pendidikan BAKU — jenjangnya sudah terisi sejak awal.
 *
 * Keluhan pemilik 2026-10-25: siswa tidak melihat tombol "+", jadi riwayat
 * sekolahnya tidak pernah diisi dan CV-nya salah urutan. Sekarang kelima slot
 * langsung tersedia dengan jenjang yang benar (sama dengan TINGKAT_OPTIONS),
 * tanpa perlu menekan apa pun. TIDAK dikunci: tiap baris tetap bisa diubah
 * jenjangnya, dihapus kalau salah, dan urutannya dinormalkan `sortEduRows`
 * sehingga CV mencetak SD → SMP → SMA/SMK → D3 → S1.
 */
/* SMA dan SMK DIPISAH (2026-11-04). Pemilik: *"kadang gak tahu detail SMA atau
   SMK kandidatnya"* — dan data lama membuktikannya: `SMA/SMK` menyimpan 65
   kandidat dalam satu nilai gabungan, jadi jenis sekolahnya tidak bisa dibaca.
   `MA` ditambahkan karena madrasah aliyah juga ada di data. Nilai lama
   `SMA/SMK` sengaja tetap diterima saat membaca (lihat `tingkatJp`). */
/* Baris AWAL yang sudah disediakan: TETAP ENAM, sama dengan `EDU_MAX` dan
   dengan jumlah baris yang dicetak template. Yang berubah hanya pilihannya —
   SMA dan SMK kini dua opsi terpisah (`TINGKAT_OPTIONS` di `lib/cvRows.ts`),
   jadi baris ke-3 memakai `SMA` sebagai bawaan dan siswa SMK memilih `SMK`
   sendiri. Menambah baris ketujuh di sini akan melanggar `EDU_MAX`. */
const EDU_SEED_LEVELS = ['SD', 'SMP', 'SMA', 'D3', 'S1', 'LPK'] as const;
const seedEduRows = (): EduRow[] => EDU_SEED_LEVELS.map((lv) => ({ ...newEduRow(), tingkat: lv }));

const newJobRow = (): JobRow => ({ id: nextRowId(), perusahaan_id: '', perusahaan_jp: '', jabatan_id: '', jabatan_jp: '', masuk: '', keluar: '', gaji: '', jenis: '', bidang: '', catatan: '', jenis_jp: '', bidang_jp: '', catatan_jp: '', kota: '', alasan: '' });
const newFamRow = (): FamRow => ({ id: nextRowId(), hubungan_id: '', hubungan_jp: '', nama: '', katakana: '', umur: '', pekerjaan_id: '', pekerjaan_jp: '', gaji: '', tinggal: '', hp: '' });

/**
 * Baris tersimpan (`parseAiCvRows`) → state repeater.
 *
 * `id` selalu datang dari `make()`, tidak pernah dari server: identitas baris
 * hanya dipakai sebagai `key` render, dan dua baris dari server tidak punya
 * jaminan membawa id yang unik. Kunci lain menimpa nilai kosong milik `make()`.
 *
 * Daftar kosong tetap menghasilkan SATU baris kosong — seksi tanpa baris sama
 * sekali tidak bisa diketik, dan itu keadaan yang lebih buruk daripada baris
 * kosong.
 */
function rowsToState<T extends { id: number }>(rows: AiCvRow[], make: () => T): T[] {
  if (!rows.length) return [make()];
  return rows.map((row) => Object.assign(make(), row) as T);
}

/** School levels — legacy `TINGKAT_OPTIONS`, and the canonical order. */

/**
 * Periods are month+year controls now — see `MonthYearField` and
 * `lib/cvPeriod.ts`. The old years-only `<select>` and its local
 * `yearOptions()` helper lived here; the helper moved to cvPeriod.ts unchanged
 * (a stored year outside the window must stay selectable, or opening an old CV
 * and saving it would erase that year) and is now shared by both halves.
 */

/** Balasan `loginKandidat` (surfaces/auth.ts → identity.loginKandidat). */

/** Kalimat pill yang menjalankan aksi DETERMINISTIK `terjemahkanKolomCv`. */
const SARAN_TERJEMAH_SEMUA = 'Terjemahkan semua kolom ke JP';

const SUGGESTIONS = [
  'Perkenalkan diriku',
  'Isi data pendidikan',
  SARAN_TERJEMAH_SEMUA,
  'Lengkapi data keluarga',
  'Isi pengalaman kerja',
  'Lengkapi data wawancara',
];

/* ── Satuan di dalam field ──────────────────────────────────────────────
   PARITY ai_form.html:135,159,160,215,216,282 — legacy menempelkan satuan
   DI DALAM field (span absolut di kanan), bukan di label: `170 cm` tetap
   terbaca sebagai angka bersatuan, dan lebar kolom tidak ikut melar.
   Tidak diterjemahkan: legacy pun menampilkannya sama di kedua bahasa. */
type Unit = 'thn' | 'bln' | 'cm' | 'kg' | 'yen' | 'km';

/* ── Warna aksen per seksi ──────────────────────────────────────────────
   Peta kelas EKSPLISIT. Sebelumnya `text-${color}-400` (template literal):
   Tailwind v4 hanya meng-emit utility yang literalnya terlihat di sumber,
   jadi kelas itu hanya ikut ter-build karena kebetulan ada file lain yang
   memuat string yang sama. Tambah warna di sini, bukan di pemanggil. */
const SECTION_COLORS: Record<string, string> = {
  sky: 'text-sky-400',
  amber: 'text-amber-400',
  red: 'text-red-400',
  purple: 'text-purple-400',
  emerald: 'text-emerald-400',
  blue: 'text-blue-400',
  orange: 'text-orange-400',
  pink: 'text-pink-400',
};

/* ── Warna aksen baris unggahan ─────────────────────────────────────────
   PARITY ai_form.html:294-370 — tiap baris punya warnanya sendiri, dan
   label memakai nada -400 dari warna tile -600-nya (foto sky, JFT amber,
   SSW emerald, KTP rose, KK orange, dst). Pasangan tile+label ditulis
   sebagai literal supaya Tailwind benar-benar meng-emit keduanya, dan
   supaya tidak ada jalan bagi keduanya untuk diam-diam berbeda. */
type UploadColor = 'sky' | 'amber' | 'emerald' | 'rose' | 'orange' | 'violet' | 'teal' | 'indigo';
const UPLOAD_COLORS: Record<UploadColor, { tile: string; label: string }> = {
  sky: { tile: 'bg-sky-600', label: 'text-sky-400' },
  amber: { tile: 'bg-amber-600', label: 'text-amber-400' },
  emerald: { tile: 'bg-emerald-600', label: 'text-emerald-400' },
  rose: { tile: 'bg-rose-600', label: 'text-rose-400' },
  orange: { tile: 'bg-orange-600', label: 'text-orange-400' },
  violet: { tile: 'bg-violet-600', label: 'text-violet-400' },
  teal: { tile: 'bg-teal-600', label: 'text-teal-400' },
  indigo: { tile: 'bg-indigo-600', label: 'text-indigo-400' },
};

/* ── Datalist (autocomplete) ────────────────────────────────────────────
   PARITY ai_form.html:227-245 — field bahasa Jepang & lisensi tetap
   `readonly` (isinya datang dari AI), tapi `list=` memberi kandidat daftar
   nilai resmi yang sah. Tanpa ini ejaan bebas kandidat masuk apa adanya.

   Levelnya TIDAK dideklarasikan di sini: `BAHASA_JEPANG` di `opsi-form.ts` juga
   mengisi `<select>` di form CV Master, jadi satu salinan saja — dulu dua, dan
   keduanya sudah berbeda (`-` ada di form Master, tidak di sini). */
/**
 * `uploads` dari `getDrafCvMaster` → `type` di `UploadRow`.
 *
 * Kuncinya SENGAJA tidak seragam: `buildMasterNested` menulis `photo` untuk
 * foto (kolomnya `pas_photo`), sisanya camelCase sama seperti `type`.
 */
const DOC_UPLOAD_SOURCES: [string, string][] = [
  ['foto', 'photo'],
  ['jft', 'jft'],
  ['ssw', 'ssw'],
  ['ktp', 'ktp'],
  ['kk', 'kk'],
  ['ijazahSd', 'ijazahSd'],
  ['ijazahSmp', 'ijazahSmp'],
  ['ijazahSma', 'ijazahSma'],
  ['univ', 'univ'],
];
/* Daftar bidang SSW TIDAK lagi dideklarasikan di sini: `SSW_BIDANG` di
   `lib/opsi-form.ts` sekarang pemiliknya, dan form CV Master memakai daftar
   yang sama. Sebelumnya ada dua salinan — yang di sini tanpa label kanji — dan
   menambah satu bidang berarti dua suntingan. */

/* Enum fields (gender, agama, goldar, …) no longer keep their option lists here.
   They are `<PairSelect>`s over the registry in `lib/aiCvPairs.ts`, which is the
   single owner of both halves (Indonesian + kanji) and is also what
   `opsi-form.ts` feeds — so the two forms cannot drift apart. Seven local
   arrays used to sit at this spot (GENDER_OPTIONS, AGAMA_OPTIONS,
   GOLDAR_OPTIONS, STATUS_NIKAH_OPTIONS, TANGAN_OPTIONS, YA_TIDAK,
   EKS_JEPANG_OPTIONS); they became dead once the dropdowns landed and were
   removed 2026-09-19. Add an enum by extending `aiCvPairs.ts`, never here.
   The note this replaced also said the dynamic sections were placeholders with
   no fields — no longer true: pendidikan/pekerjaan/keluarga are real repeaters
   (EDU_MAX/JOB_MAX/FAM_MAX) and `AiCvForm.test.tsx` covers them. */

/** Strip dangerous HTML tags — prevents XSS from AI output. */
const waFromUrl = () => { try { return new URLSearchParams(window.location.search).get('wa') || ''; } catch { return ''; } };

/**
 * Whole years between an ISO `YYYY-MM-DD` birth date and today.
 *
 * Returns '' for anything that is not a real date, so the caller can keep the
 * existing value instead of wiping the field — legacy `syncUmurFromTglLahir`
 * behaved the same way, and a blank derived field is worse than a stale one
 * because nothing tells the candidate it stopped being computed.
 *
 * Implementasinya tinggal di `lib/usia.ts` sejak 2026-12-05: CV yang dicetak
 * (template + rirekisho admin) memakai aturan yang SAMA, dan dulu aturan itu
 * disalin di tiga tempat dengan hasil yang berbeda.
 */
export function ageFromIso(iso: string): string {
  return umurDariTglLahir(iso);
}

function sanitizeAiHtml(text: string): string {
  return text
    .replace(/<script[\s\S]*?<\/script>/gi, '')
    .replace(/<style[\s\S]*?<\/style>/gi, '')
    .replace(/on\w+\s*=\s*["'][^"']*["']/gi, '')
    .replace(/<[^>]*>/g, '');
}

const JEKLIN_IMG = '/assets/jeklin.webp';

/**
 * P2 (2026-09-14): dipakai dua cara.
 *  - Kandidat  : `<AiCvForm />` di /ai-cv — perilaku lama, tanpa props.
 *  - Admin     : `<AiCvForm waTarget={k.wa} adminMode />` dari tab Pelamar —
 *                gate login dilewati dan draf CV kandidat dimuat dulu.
 */
interface AiCvFormProps {
  /** WA kandidat yang CV-nya dibuka (mode admin). */
  waTarget?: string;
  /** Lewati gate login; backend sudah memberi admin akses ke WA mana pun. */
  adminMode?: boolean;
  /**
   * Isi baris pendidikan baku (SD/SMP/SMA-SMK/D3/S1) saat form dibuka.
   * Default `true` — itu perilaku yang dilihat siswa. Tes yang menguji MEKANIKA
   * pengurutan mematikannya supaya bekerja pada satu baris seperti dulu.
   */
  seedEdu?: boolean;
}

/**
 * The save button's two glyphs, named as constants on purpose.
 *
 * `scripts/build-icon-sprite.mjs` harvests *every* string literal inside an
 * `name={ … }` expression, because that is how it finds icons behind ternaries.
 * A literal that is really a state value — `name={phase === 'done' ? … }` —
 * is then mistaken for a glyph called `done`, which does not exist, and the
 * build reports an unresolvable token. Hoisting the glyphs out keeps the state
 * comparison out of the scanner's view. (The `fa-…` warning from
 * `Icon.test.ts` is the same class of false positive, documented in
 * `docs/archive/HANDOVER.md`.)
 */
const SAVE_ICON_BUSY = 'cloud-upload-alt';
const SAVE_ICON_DONE = 'check';

/**
 * Nilai pembanding mode Jeklin — KONSTANTA, bukan literal di dalam `name={…}`.
 *
 * Alasan yang sama dengan `SAVE_ICON_*` di atas: `build-icon-sprite.mjs`
 * memanen SETIAP literal string di dalam ekspresi `name={ … }`, jadi
 * `name={m === 'chat' ? 'comments' : 'language'}` membuat pemindai percaya ada
 * glyph bernama `chat` — dan `Icon.test.ts` memerah dengan pesan
 * "run: npm run icons" untuk token yang tidak pernah ada. Terukur 2026-10-25.
 */
const MODE_CHAT = 'chat';

export default function AiCvForm({ waTarget, adminMode, seedEdu = true }: AiCvFormProps = {}) {
  const lang = useLang();
  /* MANUAL-FIRST (keputusan pemilik 2026-10-25): *"cv ai isi manual, cuma ada
     bantuan ai"*. Dulu tab awal `chat`, jadi kandidat mendarat di kotak obrolan
     dan form-nya bahkan tidak terlihat di layar ponsel. Sekarang form yang
     terbuka lebih dulu; Jeklin tetap ada sebagai panel bantuan di sampingnya
     (desktop) atau satu ketuk di tab (ponsel). */
  const [tab, setTab] = useState<'chat' | 'form'>('form');
  /* Dua mode bantuan, sesuai permintaan pemilik: mengobrol, atau menerjemahkan.
     Mode terjemah TIDAK mengirim teks bebas — ia mengirim satu permintaan tetap
     yang sudah dikenal server (`chat.ts` mengisi setiap field `_jp` yang kosong
     dari `_id`), jadi kandidat tidak perlu tahu kalimat ajaibnya. */
  const [jeklinMode, setJeklinMode] = useState<'chat' | 'translate'>('chat');
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [input, setInput] = useState('');
  const [sending, setSending] = useState(false);
  const [cv, setCv] = useState<CvData>(EMPTY_CV);
  const [docs, setDocs] = useState<Record<string, File | null>>({});
  const [docStatus, setDocStatus] = useState<Record<string, string>>({});
  const [docPreview, setDocPreview] = useState<Record<string, DocPreview>>({});
  /** Slot whose document is open in the in-app preview (null = closed). */
  const [previewDoc, setPreviewDoc] = useState<{ type: string; title: string } | null>(null);
  const [showSuggestions, setShowSuggestions] = useState(true);
  /**
   * The WA whose draft we are showing.
   *
   *   admin path     — the `waTarget` prop (`TabPelamar` passes the row's WA);
   *   candidate path — their OWN WA. Legacy used
   *                    `formContext.wa || latestCandidateData.identitas.hp`,
   *                    i.e. the URL's `?wa=` or the logged-in number.
   *
   * ⚠ MEASURED 2026-09-26 on `/ai-cv` as a logged-in VIP candidate: the only
   * function called was `get-app-data`. `getDrafCvMaster` was NEVER requested,
   * so a candidate who already had a saved CV saw a completely empty form and
   * pressing Simpan would have overwritten that CV with near-empty data. The
   * gate login did not load it either — it only set `cv.hp`. Root cause: the
   * draft effect was keyed on the `waTarget` PROP alone, and `ai-cv.astro`
   * renders `<AiCvForm />` with no prop (only the admin tab passes one).
   *
   * `loadingDraft` deliberately still keys off `waTarget` ONLY: the blocking
   * overlay exists to stop an ADMIN saving an empty form over someone else's
   * CV. For the candidate's own form the data merges in silently instead, so
   * the form is never unusable if the request is slow.
   */
  const [sessionWa, setSessionWa] = useState(() => {
    const a = authStore.get();
    return a.isLoggedIn && a.role === 'kandidat' ? a.wa || '' : '';
  });
  const draftWa = waTarget || sessionWa || waFromUrl();
  const [loadingDraft, setLoadingDraft] = useState(!!waTarget);
  /**
   * Which fields the candidate edited by hand. Drives the `border-sky-400`
   * marker (legacy `enableManualPreview`) so a human correction is always
   * distinguishable from an AI guess.
   */
  const [touchedFields, setTouchedFields] = useState<Set<string>>(new Set());
  /**
   * Save-button phase. Legacy had five visible states (`saveToDatabase`,
   * `ai_form.ts:1702-1800`); the port had none, so a candidate could fire the
   * same submit twice during a slow document upload and the second request
   * would overwrite the first with an identical payload.
   */
  const [savePhase, setSavePhase] = useState<'idle' | 'extCheck' | 'uploading' | 'saving' | 'done'>('idle');
  /** Tombol "Sinkronkan dari alamat" sedang menunggu server. */
  const [sinkronBusy, setSinkronBusy] = useState(false);
  /* The three dynamic sections. Seeded with one empty row each so the section
     is usable immediately — legacy showed a row and a "tambah" button too. */
  const [eduList, setEduList] = useState<EduRow[]>(() => (seedEdu ? seedEduRows() : [newEduRow()]));
  const [jobList, setJobList] = useState<JobRow[]>([newJobRow()]);
  const [famList, setFamList] = useState<FamRow[]>([newFamRow()]);
  /**
   * Apakah ada perubahan yang BELUM dikirim ke server?
   *
   * KENAPA (2026-10-30, keluhan pemilik *"sudah tersimpan saya keluar pencet
   * rekhisou kok gak hilang"*): `savePhase` bertahan di `'done'` setelah simpan
   * berhasil, jadi tombolnya tetap berbunyi "Tersimpan" walaupun kandidat sudah
   * menghapus separuh isinya. Layar menyatakan tersimpan, server tidak pernah
   * menerima editnya, dan CV cetak memakai nilai lama.
   *
   * SENGAJA flag eksplisit, bukan sidik jari isi form: pemuat draf dan
   * `getAppData` juga menulis `cv` di latar belakang, dan perbandingan berbasis
   * isi akan menandai form "kotor" hanya karena balasan server tiba setelah
   * tombol diklik. Yang boleh menyalakan flag ini hanya aksi user — lihat
   * `markDirty` dan `editEdu`/`editJob`/`editFam`.
   */
  const [dirty, setDirty] = useState(false);
  const markDirty = () => setDirty(true);
  /**
   * Pernahkah user menyentuh seksi repeater ini?
   *
   * Ref, bukan state: nilainya hanya dibaca oleh efek pemuat draf, dan
   * menaikkannya ke state akan me-render ulang seluruh form pada setiap
   * ketikan. Ketiga penulis di bawah adalah SATU-SATUNYA jalan masuk bagi aksi
   * user — pemuat draf memakai `setEduList`/`setJobList`/`setFamList` langsung,
   * jadi draf tidak bisa menandai dirinya sendiri sebagai "sudah diedit".
   */
  const eduEdited = useRef(false);
  const jobEdited = useRef(false);
  const famEdited = useRef(false);
  const editEdu = (fn: (prev: EduRow[]) => EduRow[]) => { eduEdited.current = true; markDirty(); setEduList(fn); };
  const editJob = (fn: (prev: JobRow[]) => JobRow[]) => { jobEdited.current = true; markDirty(); setJobList(fn); };
  const editFam = (fn: (prev: FamRow[]) => FamRow[]) => { famEdited.current = true; markDirty(); setFamList(fn); };
  // §6.5 row 3: set when the backend answers `code: 'AI_UNAVAILABLE'`.
  const [aiDown, setAiDown] = useState<string | null>(null);
  /**
   * Kolom yang SUDAH terisi dan dikirim nilai BERBEDA oleh AI pada giliran
   * terakhir. Tidak diterapkan sampai dipilih (lihat KonflikAiPanel).
   */
  const [konflik, setKonflik] = useState<KonflikKolom[]>([]);
  // C03 (2026-09-05): login gate pola MasterFullForm — backend minta sesi untuk
  // chat (processAIChat H4) DAN simpan (submitDataAsj); apiClient tanpa sesi
  // redirect ke '/' → seluruh state CV hilang. Gate saat mount + guard di
  // saveToDatabase supaya sesi yang hilang tidak pernah drop CV diam-diam.
  //
  // P2 (2026-09-14): saat dipasang sebagai panel admin (tab Pelamar), gate-nya
  // DILEWATI. Backend sudah mengizinkan admin: `isOwnerOrAdmin()` benar untuk
  // `role:'admin'` di WA mana pun, dan `submitDataAsj` menerima sesi admin.
  // Yang kurang cuma UI-nya — kandidat sering salah isi, admin yang membetulkan.
  const [loginGate, setLoginGate] = useState(() => {
    if (adminMode) return false;
    const a = authStore.get();
    return !a.sessionToken || !a.isLoggedIn;
  });
  const [gateWa, setGateWa] = useState(waFromUrl);
  const [gatePass, setGatePass] = useState('');
  const [gateMsg, setGateMsg] = useState('');
  const chatRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  // §4.1(a) — this is a modal WALL, not a dismissible dialog: the state is
  // cleared only by a successful `gateLogin()`, and the form behind it is not
  // rendered at all (early return below). So it takes the dialog semantics and
  // the Tab trap, but NOT the two dismissal routes the hook offers by default
  // — there is no "close" for this overlay to mean, and inventing one would be
  // a silent behaviour change. It carries no <h1>-<h6> (its title is a styled
  // <div>), so the accessible name has to come from `label`.
  const gateOverlay = useOverlay({
    open: loginGate,
    onClose: () => {},
    closeOnEscape: false,
    closeOnBackdrop: false,
    label: t('ai_cv.verify_account'),
  });

  const now = () => new Date().toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' });

  useEffect(() => {
    setMessages([{ role: 'assistant',
      text: t('ai_cv.bot_greeting'),
      time: now() }]);
    setShowSuggestions(true);
  }, []);

  // P2 (2026-09-14): mode admin memuat draf CV kandidat lebih dulu.
  // `getDrafCvMaster` mengembalikan bentuk bersarang + `AIDATAJSON` mentah;
  // `parseAiCvDraft` mem-parse, deep-merge (KOLOM menang, AI hanya mengisi yang
  // kosong — disamakan dengan aturan server 2026-11-03), lalu memetakan ke kunci
  // flat. Tanpa langkah ini admin melihat form KOSONG dan menekan Simpan —
  // yang akan menghapus CV kandidat, persis kebalikan dari yang diminta.
  useEffect(() => {
    if (!draftWa) return;
    let alive = true;
    (async () => {
      try {
        const res = await apiClient<Record<string, unknown>>('getDrafCvMaster', [draftWa]);
        if (!alive) return;
        const loaded = parseAiCvDraft(res);
        if (Object.keys(loaded).length === 0 && typeof res?.error === 'string') {
          showToast(String(res.error), 'error');
        }
        // Tiga seksi repeater hidup sebagai ARRAY, sedangkan `parseAiCvDraft`
        // mengembalikan satu kolom = satu nilai — jadi array itu tidak punya
        // tempat di dalamnya dan dibuang di situ. Akibatnya Pendidikan /
        // Pekerjaan / Keluarga tampil KOSONG walaupun datanya ada (rirekisho
        // membacanya dari balasan yang sama), lalu "Simpan" menuliskan kembali
        // array kosong itu ke `ai_data_json`.
        const rows = parseAiCvRows(res);
        /* Draf tidak pernah menimpa apa yang sudah disentuh manusia: jalur
           kandidat sengaja TIDAK memblokir form selama draf dimuat
           (lihat `loadingDraft`), jadi balasannya bisa tiba setelah baris
           pertama diketik.

           GUARDNYA ADALAH "PERNAH DISENTUH", BUKAN "SEKARANG BERISI"
           (diperbaiki 2026-10-30). Versi lama memakai `eduListUntouched` dan
           `jobRowHasData`: begitu kandidat MENGOSONGKAN sebuah baris, baris itu
           terlihat seperti baris baku yang belum disentuh — lalu draf yang
           datang terlambat mengisinya kembali dengan nilai server. Itu persis
           "sudah saya hapus, kok balik lagi" di layar, sebelum tombol Simpan
           sempat ditekan. Ref hanya bisa dinyalakan oleh aksi user. */
        if (!eduEdited.current) {
          const seeded = sortEduRows(rowsToState(rows.pendidikan, newEduRow));
          if (seeded.length) setEduList(seeded);
        }
        if (!jobEdited.current) setJobList(rowsToState(rows.pekerjaan, newJobRow));
        if (!famEdited.current) setFamList(rowsToState(rows.keluarga, newFamRow));
        // 🔴 "Sudah ada" — helper berkas yang SUDAH terunggah (lapor pemilik
        // 2026-10-12: "bukannya auto filled helper bagi yg sudah upload ya?").
        // `docStatus` dulu HANYA diisi di `handleDocUpload`, jadi berkas yang
        // sudah ada tidak pernah ditandai. Sumbernya `uploads` dari
        // `getDrafCvMaster`; `prev` menang supaya berkas yang baru dipilih di
        // sesi ini tidak tertimpa. Pratinjau foto ikut dipasang supaya sama
        // seperti `PemberkasanModal`.
        const up = (res.uploads ?? {}) as Record<string, unknown>;
        const seeded: Record<string, string> = {};
        for (const [type, key] of DOC_UPLOAD_SOURCES) {
          const v = up[key];
          if (v !== undefined && v !== null && String(v).trim() !== '' && String(v).trim() !== '-') seeded[type] = t('cv.doc_exists');
        }
        setDocStatus(prev => ({ ...seeded, ...prev }));
        // Pratinjau untuk berkas yang SUDAH ada (laporan pemilik 2026-10-21:
        // "data yg upload ada thumbnailnya juga dan bisa di preview langsung di
        // app"). Dulu hanya `foto` yang punya pratinjau, dan hanya kalau URL-nya
        // https — KTP/KK/ijazah tidak pernah menampilkan apa pun. `prev` menang
        // supaya berkas yang baru dipilih di sesi ini tidak tertimpa draf.
        const previews: Record<string, DocPreview> = {};
        for (const [type, key] of DOC_UPLOAD_SOURCES) {
          const v = up[key];
          if (typeof v !== 'string') continue;
          const url = v.trim();
          if (!url || url === '-' || !/^(https?:|blob:)/.test(url)) continue;
          previews[type] = { url, mime: mimeOfUrl(url), name: nameOfUrl(url) };
        }
        setDocPreview(prev => ({ ...previews, ...prev }));
        /* SIM A dibaca dari `ai_data_json.berkas.sim_url`, bukan dari
           `res.uploads` — ia satu-satunya berkas tanpa kolom master (lihat
           catatan di `_lib/ai/cv.ts`). Tanpa baris ini slot SIM tampak kosong
           setiap kali halaman dimuat ulang walaupun berkasnya tersimpan, yaitu
           keluhan "sudah diunggah kok hilang" yang persis sedang dihindari. */
        try {
          const raw = (res as { AIDATAJSON?: unknown }).AIDATAJSON;
          const parsed = typeof raw === 'string' && raw.trim() ? JSON.parse(raw) : null;
          const simUrl = parsed?.berkas?.sim_url;
          if (typeof simUrl === 'string' && /^https?:\/\//.test(simUrl)) {
            setDocPreview(prev => ({ ...prev, sim: { url: simUrl, mime: mimeOfUrl(simUrl), name: nameOfUrl(simUrl) } }));
            setDocStatus(prev => ({ sim: t('cv.doc_exists'), ...prev }));
          }
        } catch { /* JSON lama/rusak: biarkan slot kosong, jangan gagalkan draf */ }
        // hp = WA kandidat; kalau master belum punya no_wa, pakai target supaya
        // payload simpan tetap membawa nomor yang benar. NOTE: sengaja tetap
        // `waTarget`, bukan `draftWa` — pada jalur kandidat `cv.hp` sudah diisi
        // oleh gate login, dan memaksanya di sini akan menghilangkan validasi
        // "Nomor WA belum diisi." yang dijaga tes.
        /* USIA DISEGARKAN SAAT DRAF DIMUAT (2026-12-05). `umur` adalah kolom
           yang disimpan sekali; kalau draf dibuka setahun kemudian angkanya
           sudah basi — pemilik menemukan kandidat 21 tahun masih 20. Tanggal
           lahir tidak berubah, jadi usia diturunkan darinya; nilai tersimpan
           hanya dipakai kalau tanggalnya kosong/rusak. */
        const umurSegar = ageFromIso(String(loaded.tgllahir || ''));
        setCv(prev => ({ ...prev, ...loaded, umur: umurSegar || loaded.umur || '', hp: loaded.hp || prev.hp || waTarget || '' }));
      } catch (e) {
        if (alive) showToast('Gagal memuat draf CV: ' + (e as Error).message, 'error');
      } finally {
        if (alive) setLoadingDraft(false);
      }
    })();
    return () => { alive = false; };
    // `waTarget` is listed because the hp fallback above still reads it (it is
    // the ADMIN's target, which must not be substituted by the session WA).
  }, [draftWa, waTarget]);

  // §6 parity verifikasiAksesAiCv() (legacy js/pages/ai_form.ts:771): halaman AI
  // CV (flow=master) khusus Siswa ASJ. Kandidat non-siswa yang membuka URL-nya
  // langsung diarahkan ke Form Master Lengkap — bukan sekadar ditolak server.
  //
  // Tiga aturan legacy dipertahankan (semuanya soal menghindari loop reload /
  // logout admin): admin (adminMode) lewat; tanpa sesi kandidat valid → JANGAN
  // panggil getAppData (apiClient melakukan logout+redirect ke '/' saat
  // sessionInvalid → loop tanpa akhir); gagal jaringan → jangan blokir.
  useEffect(() => {
    if (adminMode) return;
    const a = authStore.get();
    if (!a.isLoggedIn || a.role !== 'kandidat' || !a.sessionToken) return;
    const wa = a.wa || waFromUrl();
    if (!wa) return;
    let alive = true;
    (async () => {
      try {
        const res = await apiClient<Record<string, unknown>>('getAppData', ['kandidat', wa]);
        if (!alive || !res) return;
        if (res.sessionInvalid) return; // tak bisa diverifikasi → jangan redirect
        const cand = Array.isArray((res as { candidates?: unknown }).candidates)
          ? ((res as { candidates: Record<string, unknown>[] }).candidates[0] ?? null)
          : null;
        const my = (res as { myData?: Record<string, unknown> }).myData;
        // Bentuk respons tak dikenal (tak ada candidates[] maupun myData) →
        // jangan redirect: kita tidak bisa memverifikasi, dan legacy pun
        // fail-open pada keadaan yang tak bisa diverifikasi.
        if (!cand && !my) return;
        // Gate VIP/KELAS dihitung dari FLAG turunan server (`isVIP`/`kelas`).
        // Memo mentah (`catatanInt`/`catatan`) tidak lagi dikirim ke kandidat —
        // lihat `toKandidatView` di netlify/functions/_lib/db/candidates.ts.
        // Bentuk `myData` lama (tak pernah dikirim backend saat ini) tetap
        // dibaca sebagai fallback, flag dulu lalu memo mentahnya.
        let flags = cand
          ? { isVIP: !!cand.isVIP, kelas: String(cand.kelas || '') }
          : null;
        if (!flags && my) {
          flags = {
            isVIP: !!my.isVIP || String(my.catatanInt || '').includes('[VIP]'),
            kelas: String(my.kelas || ''),
          };
        }
        const redirect = aiCvAccessRedirect(flags, wa, a.name);
        if (redirect) navigateTo(redirect);
      } catch { /* gagal jaringan → jangan blokir (fallback aman legacy) */ }
    })();
    return () => { alive = false; };
  }, [adminMode]);

  /** Latest previews, read by the unmount cleanup without re-subscribing. */
  const docPreviewRef = useRef<Record<string, DocPreview>>({});
  useEffect(() => { docPreviewRef.current = docPreview; }, [docPreview]);
  useEffect(() => () => {
    for (const p of Object.values(docPreviewRef.current)) {
      if (p.url.startsWith('blob:')) URL.revokeObjectURL(p.url);
    }
  }, []);

  useEffect(() => {
    if (chatRef.current) chatRef.current.scrollTop = chatRef.current.scrollHeight;
  }, [messages, sending]);

  /** Add assistant message to chat */
  const addBot = (text: string) => {
    setMessages(prev => [...prev, { role: 'assistant', text, time: now() }]);
  };

  /**
   * "Terjemahkan semua kolom" — aksi deterministik, BUKAN pesan chat.
   *
   * Sebelum 2026-10-29 tombol ini mengirim kalimat ke `processAIChat`, jadi
   * hasilnya bergantung pada model yang harus mengembalikan SELURUH objek data
   * dalam satu balasan. Yang tidak pernah ikut: baris pendidikan/pekerjaan/
   * keluarga (klien hanya memetakan kolom tunggal) dan semua kolom `katakana`
   * (tidak ada di daftar pasangan server). Server sekarang membangun daftar
   * tugas dari DATA — yang kosong diisi, yang sudah terisi tidak disentuh.
   */
  const terjemahkanSemua = async () => {
    if (sending) return;
    setMessages(prev => [...prev, { role: 'user', text: t('ai_cv.translate_all'), time: now() }]);
    setSending(true);
    setShowSuggestions(false);
    try {
      const data = buildAiCvNested(cv, { pendidikan: eduList, pekerjaan: jobList, keluarga: famList });
      const res = await apiClient<{
        success?: boolean; data?: unknown; jumlah?: number; sisa?: number; error?: string; pesan?: string;
      }>('terjemahkanKolomCv', [{ data }], { onSessionInvalid: 'throw', silent: true });
      if (res.success === false) {
        addBot(res.error || 'Gagal menerjemahkan kolom. Coba lagi.');
        return;
      }
      const patch = res.data ? mapAiCvDraft(res.data) : {};
      if (Object.keys(patch).length > 0) setCv(prev => isiYangKosongSaja(prev, patch));
      if (res.data) {
        const rowsPatch = res.data as Record<string, unknown>;
        editEdu(l => applyAiCvRows('pendidikan', l, rowsPatch.pendidikan));
        editJob(l => applyAiCvRows('pekerjaan', l, rowsPatch.pekerjaan));
        editFam(l => applyAiCvRows('keluarga', l, rowsPatch.keluarga));
      }
      const n = Number(res.jumlah || 0);
      const sisa = Number(res.sisa || 0);
      addBot(
        n === 0
          ? (res.pesan || 'Semua kolom sudah berbahasa Jepang.')
          : `Selesai — ${n} kolom Jepang terisi. Tekan Simpan untuk menyimpan ke database.${
              sisa > 0 ? ` ${sisa} kolom belum berhasil; tekan lagi untuk mencoba sisanya.` : ''
            }`,
      );
      /* Toast-nya DULU `toast.saved` ("Data berhasil disimpan!") padahal yang
         terjadi baru mengisi FORM — database belum disentuh. Pemilik membacanya
         sebagai "sudah tersimpan" lalu kehilangan hasilnya saat halaman ditutup
         (keluhan 2026-11-04: "harusnya keisi juga di DB"). Sekarang pesannya
         menyebut langkah berikutnya. */
      if (n > 0) showToast(t('ai_cv.translate_filled'), 'success');
    } catch (e) {
      addBot((e as ApiError).message || 'Gagal menerjemahkan kolom. Coba lagi.');
    } finally {
      setSending(false);
    }
  };

  const handleSend = async (text?: string) => {
    const msg = (text || input).trim();
    if (!msg || sending) return;
    setMessages(prev => [...prev, { role: 'user', text: msg, time: now() }]);
    setInput('');
    setSending(true);
    setShowSuggestions(false);
    try {
      // Giliran user HARUS ada di dalam `history`: handleProcessAIChat hanya
      // membaca flow/history/lang/currentData dan TIDAK pernah membaca field
      // `message`. `messages` di sini masih nilai render sebelumnya (setMessages
      // di atas belum diterapkan), jadi mengirisnya apa adanya membuat model
      // tidak pernah melihat kalimat yang baru diketik user. Pola yang sama
      // dipakai SiswaBaruForm (`next.slice(-20)`).
      const trimmedHistory = [...messages, { role: 'user' as const, text: msg }]
        .slice(-20)
        .map(m => ({ role: m.role, content: m.text }));
      // Lewat apiClient, bukan fetch mentah. Dua hal yang didapat: batas waktu
      // 20 s (sebelumnya koneksi macet menahan `sending` selamanya, sehingga
      // input chat terkunci permanen — `finally` tidak pernah jalan selama
      // fetch masih pending), dan `code` server yang terbawa di ApiError.
      //
      // `currentData` — bukan `cvData`. Handler membangun blok "DATA KANDIDAT
      // SAAT INI" dari `p.currentData`, dan `buildRingkasData` /
      // `autoTranslateMissingJp` membacanya BERSARANG (`identitas.alamat`).
      // Sampai 2026-10-29 yang dikirim adalah state FLAT (`cv`), sehingga blok
      // konteksnya kosong dan auto-terjemahan server menemukan nol pasangan —
      // tanpa satu pun galat. `buildAiCvNested` menerjemahkan flat → bersarang
      // dan ikut membawa tiga repeater, yang sebelumnya tidak terkirim sama
      // sekali.
      const currentData = buildAiCvNested(cv, { pendidikan: eduList, pekerjaan: jobList, keluarga: famList });
      const data = await apiClient<ProcessAIChatRes>(
        'processAIChat',
        [{ history: trimmedHistory, currentData }],
        { onSessionInvalid: 'throw', silent: true },
      );
      setAiDown(null);
      // §6 parity: server menolak VIP dengan { success:false, error } TANPA
      // `reply` (chat.ts flow=master). `reply` tetap prioritas; `error` cadangan.
      addBot(String(data?.reply || data?.error || '') || 'Waduh sistem Jeklin lagi sibuk kak, coba beberapa saat lagi ya!');
      // `data.data` — handler mengembalikan `{ reply, data: aiData }`, dan itu
      // kunci yang sama yang dibaca SiswaBaruForm (`res.data`). Membaca
      // `cvData` membuat data hasil ekstraksi AI tidak pernah masuk ke form,
      // padahal modelnya sudah membayarnya.
      // `data.data` BERSARANG (lihat ProcessAIChatRes) — dipetakan dulu ke kunci
      // flat lewat tabel yang sama dengan pemuatan draf. Menebar objek bersarang
      // langsung ke state flat hanya menambah kunci `identitas`/`fisik` yang
      // tidak dirender siapa pun, jadi tidak ada satu kolom pun yang terisi.
      const patch = data.data ? mapAiCvDraft(data.data) : {};
      if (Object.keys(patch).length > 0) {
        // Kolom kosong langsung diisi; kolom yang SUDAH berisi nilai berbeda
        // TIDAK ditimpa dan TIDAK dibuang diam-diam — ia masuk `konflik` dan
        // admin/kandidat memilih sendiri (keputusan pemilik 2026-11-09).
        // Sebelum ini `isiYangKosongSaja` mengabaikannya tanpa jejak, dan
        // keluhan yang muncul adalah "AI-nya tidak mengisi apa-apa".
        const { hasil, konflik: bentrok } = patchAiDenganKonflik(cv, patch);
        /* AI boleh mengisi `umur` dari KTP, tetapi angka yang diketik model
           tidak boleh mengalahkan tanggal lahir yang sama-sama ia isi —
           selisih satu tahun langsung terlihat di CV cetak. */
        setCv({ ...hasil, umur: ageFromIso(hasil.tgllahir) || hasil.umur });
        if (bentrok.length) setKonflik(bentrok);
        else showToast(t('toast.saved'), 'success');
      }
      // Repeater: `mapAiCvDraft` hanya memetakan kolom TUNGGAL, jadi kolom
      // Jepang milik pendidikan/pekerjaan/keluarga dibuang di situ. Tanpa
      // langkah ini "Terjemahkan semua kolom" melaporkan sukses sementara
      // 学校名/会社名/続柄 tetap kosong — laporan pemilik 2026-10-29.
      if (data.data) {
        const rowsPatch = data.data as Record<string, unknown>;
        editEdu(l => applyAiCvRows('pendidikan', l, rowsPatch.pendidikan));
        editJob(l => applyAiCvRows('pekerjaan', l, rowsPatch.pekerjaan));
        editFam(l => applyAiCvRows('keluarga', l, rowsPatch.keluarga));
      }
      if (data.suggestions && data.suggestions.length > 0) {
        setTimeout(() => setShowSuggestions(true), 500) /* SUGGESTION_DELAY_MS */;
      }
    } catch (e) {
      // apiClient melempar untuk SEMUA kegagalan, jadi percabangan `res.ok` yang
      // lama harus dibawa ulang di sini — dengan kode server, bukan hanya teks.
      const err = e as ApiError;
      if (err.code === 'AI_UNAVAILABLE') {
        // §6.5 baris 3 — banner + copy ramah yang SERVER tulis. Kode ini sampai
        // ke sini hanya karena apiClient membawanya (ApiError.code); selama ia
        // hanya membawa `message`, satu-satunya cara melihatnya adalah tetap
        // memakai fetch mentah.
        setAiDown(err.message || null);
        addBot(err.message || 'Waduh sistem Jeklin lagi sibuk kak, coba beberapa saat lagi ya!');
      } else if (err.status) {
        // Server menjawab dengan pesannya sendiri (mis. penolakan VIP: 400 +
        // `error`). Pakai pesan itu — copy generik membuat user tidak tahu
        // kenapa ditolak.
        setAiDown(null);
        addBot(err.message || 'Waduh sistem Jeklin lagi sibuk kak, coba beberapa saat lagi ya!');
      } else {
        // Transport gagal (timeout / offline): tidak ada pesan server untuk
        // ditampilkan, jadi copy ramah yang lama.
        setAiDown(null);
        addBot('Waduh Jeklin lagi sibuk nih, coba beberapa saat lagi ya!');
      }
    } finally {
      setSending(false);
      inputRef.current?.focus();
    }
  };

  const handleKeyDown = (e: KeyboardEvent) => {
    if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); handleSend(); }
  };

  /**
   * Terapkan pilihan pada kolom yang bentrok. `pilihan[key] === 'baru'` berarti
   * pakai nilai dari chat; selain itu nilai lama dipertahankan apa adanya.
   *
   * Nilai `baru` diambil dari `konflik` (bukan dari patch asli) karena panel
   * hanya menampilkan kolom yang memang bentrok — daftar itu satu-satunya
   * sumber yang tersisa setelah `handleSend` selesai.
   */
  const terapkanKonflik = (pilihan: Record<string, 'lama' | 'baru'>) => {
    const dipakai = konflik.filter((k) => pilihan[k.key] === 'baru');
    if (dipakai.length) {
      markDirty();
      setCv((prev) => {
        const next = { ...prev } as Record<string, string>;
        for (const k of dipakai) next[k.key] = k.baru;
        return next as CvData;
      });
    }
    setKonflik([]);
    showToast(t('toast.saved'), 'success');
  };

  /** Label manusia untuk kunci flat AI (`nama_lengkap` → "Nama Lengkap"). */
  const labelKolom = (key: string) => {
    const k = `cv.field_${key}`;
    const v = t(k);
    if (v !== k) return v;
    return key.replace(/_/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase());
  };

  const handleDocUpload = (type: string, file: File | null) => {
    if (!file) return;
    markDirty();
    setDocs(prev => ({ ...prev, [type]: file }));
    setDocStatus(prev => ({ ...prev, [type]: file.name }));
    // Pratinjau LANGSUNG, sebelum Simpan: berkasnya masih di memori browser,
    // jadi `blob:` adalah satu-satunya URL yang ada. Kalau berkas diganti, URL
    // lama dicabut supaya blob-nya tidak menahan memori sampai tab ditutup.
    setDocPreview(prev => {
      const old = prev[type];
      if (old?.url.startsWith('blob:')) URL.revokeObjectURL(old.url);
      return { ...prev, [type]: { url: URL.createObjectURL(file), mime: file.type, name: file.name } };
    });
  };

  /** C03 parity (pola MasterFullForm.gateLogin): login kandidat via loginKandidat. */
  const gateLogin = async () => {
    const wa = gateWa.trim();
    const vg = validate(kandidatLoginSchema, { wa, password: gatePass });
    if (!vg.success) { setGateMsg(vg.errors[0]); return; }
    try {
      // KONTRAK WIRE: kernel/validate.ts memvalidasi loginKandidat dengan
      // z.tuple([waField, passwordField]) — payload WAJIB DUA PRIMITIF.
      // Bentuk lama [{wa,password}] ditolak zod ("Array must contain at least
      // 2 element(s)"), sehingga gate ini tidak pernah bisa lolos dan user
      // selalu melihat "Password salah atau akun tidak ditemukan." LoginModal
      // sudah memakai [wa, password]; hanya kedua gate ini yang menyimpang.
      //
      // `requireAuth: false` WAJIB — ini gerbang login itu sendiri.
      const d = await apiClient<LoginKandidatRes>('loginKandidat', [wa, gatePass], {
        requireAuth: false,
        onSessionInvalid: 'throw',
        silent: true,
      });
      authStore.set({ ...authStore.get(), sessionToken: d.sessionToken || d.token || '', wa, name: d.user || 'kandidat', isLoggedIn: true, role: 'kandidat', lastChecked: Date.now() });
      setCv(prev => ({ ...prev, hp: prev.hp || wa }));
      // Kandidat yang baru lolos gate harus langsung melihat CV lamanya, bukan
      // form kosong — lihat catatan `draftWa` di atas.
      setSessionWa(wa);
      setLoginGate(false);
    } catch (e) {
      // apiClient melempar untuk HTTP gagal MAUPUN kegagalan jaringan, jadi
      // pemisahan lama (`res.ok`) harus dibawa ulang di sini. `status` hanya ada
      // kalau server benar-benar menjawab — tanpa pemisahan ini, password salah
      // terbaca sebagai masalah koneksi.
      const err = e as ApiError;
      setGateMsg(err.status ? 'Password salah atau akun tidak ditemukan.' : 'Error koneksi.');
    }
  };

  /**
   * Whether the last save still describes the form on screen. Kept as a plain
   * boolean rather than inlined into the icon expression so the sprite scanner
   * cannot mistake the `'done'` state value for a glyph name (see
   * `SAVE_ICON_BUSY`).
   *
   * `!dirty` is the load-bearing half: after a save the phase stays `'done'`,
   * so without the flag the button would keep claiming "Tersimpan" over edits
   * the server never received.
   */
  const saveDone = savePhase === 'done' && !dirty;

  /**
   * Link CV AI untuk SATU kandidat (mode admin).
   *
   * `/ai-cv` memakai `?wa=` untuk mengisi nomor di gerbang login
   * (`waFromUrl()` → `gateWa`), jadi admin bisa mengirim link yang berbeda ke
   * tiap kandidat tanpa menyebut nomor secara manual. Link ini BUKAN token:
   * kandidat tetap memasukkan passwordnya sendiri, dan backend tetap
   * memeriksa kepemilikan sesi. Karena itu tidak ada rahasia di URL dan tidak
   * ada yang perlu kedaluwarsa.
   */
  const copyCvLink = () => {
    const wa = (cv.hp || waTarget || '').trim();
    if (!wa) { showToast(t('ai_cv.share_link_no_wa'), 'error'); return; }
    const base = typeof window !== 'undefined' ? window.location.origin : '';
    const url = `${base}/ai-cv?wa=${encodeURIComponent(wa)}`;
    navigator.clipboard.writeText(url).then(
      () => showToast(t('ai_cv.share_link_copied'), 'success'),
      () => showToast(t('ui.toast_copy_text_failed'), 'error'),
    );
  };

  /**
   * "Sinkronkan dari alamat" — buat ulang `alamat_jp` dari `alamat`.
   *
   * Simpan CV hanya mengisi alamat Jepang yang KOSONG, jadi alamat yang sudah
   * pernah dibuat lalu alamat Indonesianya diperbaiki akan tetap tidak cocok
   * selamanya. Tombol ini mengirim satu field saja dengan `timpa: true`, jadi
   * yang ditimpa hanya alamat — bukan kolom Jepang lain yang mungkin sudah
   * dikoreksi tangan.
   */
  const sinkronAlamat = async () => {
    const alamat = cv.alamat.trim();
    if (!alamat) {
      showToast('Isi dulu Alamat Lengkap-nya.', 'error');
      return;
    }
    if (sinkronBusy) return;
    setSinkronBusy(true);
    try {
      const r = await apiClient<{ success?: boolean; data?: unknown; error?: string }>(
        'terjemahkanKolomCv',
        [{ data: { identitas: { alamat } }, timpa: true }],
        { onSessionInvalid: 'throw', silent: true },
      );
      const jp = r?.success !== false && r?.data ? mapAiCvDraft(r.data).alamat_jp : '';
      if (jp) {
        setCv(prev => ({ ...prev, alamat_jp: jp }));
        showToast('Alamat Jepang disinkronkan.', 'success');
      } else {
        showToast(r?.error || 'Alamat Jepang belum bisa dibuat. Coba lagi.', 'error');
      }
    } catch (e) {
      showToast((e as ApiError).message || 'Gagal menyinkronkan alamat.', 'error');
    } finally {
      setSinkronBusy(false);
    }
  };

  /* Dipakai di DUA tempat: payload simpan (kolom `bidangssw`/`bidangssw2`) dan
     JSX (kotak bidang SSW yang menggantikan dua isian manual). Dihitung di
     scope komponen supaya keduanya membaca nilai yang sama — dua perhitungan
     terpisah adalah cara paling mudah membuat layar dan data berbeda. */
  const turunanBidangSsw = deriveBidangSsw(cv.sertifikat_lain);

  const saveToDatabase = async () => {
    // AI2/AI3 parity (2026-09-04): legacy ai_form uploads docs to Cloudinary
    // first, then posts a flat JSON object to submitDataAsj (nested
    // ai_data_json sections). The old code sent raw FormData to
    // /ai-form-submit, which the JSON dispatcher no-ops (false-success toast
    // — nothing was saved).
    // C03 guard: tanpa sesi, buka gate login (bukan apiClient yang redirect ke
    // '/' dan menghapus seluruh CV). Sesi expired di tengah jalan ditangani
    // guard yang sama pada klik berikutnya.
    const auth = authStore.get();
    if (!adminMode && (!auth.sessionToken || !auth.isLoggedIn)) {
      setGateWa(cv.hp || waFromUrl() || auth.wa);
      setLoginGate(true);
      return;
    }
    if (!cv.hp) { showToast('Nomor WA belum diisi.', 'error'); return; }
    const vw = validate(waSchema, cv.hp);
    if (!vw.success) { showToast(vw.errors[0], 'error'); return; }

    // ── Extension guard (legacy `ai_form.ts:1714-1736`) ──────────────────
    // `accept=` on the input is a hint to the file picker, not a guarantee:
    // drag-and-drop, "All files", and a renamed extension all get past it. The
    // server would then store a file the CV builder cannot open, and the failure
    // surfaces days later as an unreadable document. Checked BEFORE anything is
    // uploaded so no wasted bytes leave the device.
    //
    // The two rules differ by document class, matching legacy and
    // `storage-helper.ts`: certificates are exactly PDF; identity documents and
    // diplomas may be a phone photo or a PDF.
    setSavePhase('extCheck');
    const DOC_EXT_RULES: Record<string, string[]> = {
      jft: ['pdf'], ssw: ['pdf'],
      foto: ['jpg', 'jpeg', 'png'],
      ktp: ['pdf', 'jpg', 'jpeg', 'png'],
      kk: ['pdf', 'jpg', 'jpeg', 'png'],
      /* SIM A — foto/scan, sama kelasnya dengan KTP & KK. */
      sim: ['pdf', 'jpg', 'jpeg', 'png'],
      ijazahSd: ['pdf', 'jpg', 'jpeg', 'png'],
      ijazahSmp: ['pdf', 'jpg', 'jpeg', 'png'],
      ijazahSma: ['pdf', 'jpg', 'jpeg', 'png'],
      univ: ['pdf', 'jpg', 'jpeg', 'png'],
    };
    for (const [key, file] of Object.entries(docs)) {
      if (!file) continue;
      const allowed = DOC_EXT_RULES[key];
      if (!allowed) continue;
      const ext = String(file.name || '').split('.').pop()?.toLowerCase() || '';
      if (!allowed.includes(ext)) {
        setSavePhase('idle');
        showToast(`${file.name}: format harus ${allowed.join(' / ').toUpperCase()}`, 'error');
        return;
      }
    }

    try {
      let fileUrls: Record<string, string>;
      setSavePhase('uploading');
      try {
        fileUrls = await uploadMany(docs, AI_FILE_COLUMNS, undefined, { nama: cv.nama });
      } catch (ue) {
        const ue2 = ue as UploadCollectionError;
        setSavePhase('idle');
        showToast('Gagal upload ' + (docStatus[ue2.key] || ue2.key) + ': ' + ue2.message, 'error');
        return;
      }
      setSavePhase('saving');
      /* ── Alamat Jepang: JAMINAN saat simpan, bukan harapan ────────────────
         Prompt sudah menyuruh model mengisi `alamat` DAN `alamat_jp` berbarengan,
         tapi model tidak selalu menaatinya: terukur 2026-10-29 di produksi,
         **34 dari 120** kandidat punya alamat Indonesia tanpa `alamat_jp`
         (dan 207 dari 268 tanpa furigana). Kalau kolomnya kosong, isi di sini
         lewat aksi terjemahan yang sama dengan tombol "Terjemahkan semua
         kolom" — satu panggilan kecil, best-effort: kegagalan TIDAK menahan
         simpan, karena alamat Indonesia-nya tetap tersimpan. */
      let alamatJp = cv.alamat_jp;
      if (cv.alamat.trim() && !alamatJp.trim()) {
        try {
          const r = await apiClient<{ success?: boolean; data?: unknown }>(
            'terjemahkanKolomCv',
            [{ data: { identitas: { alamat: cv.alamat } } }],
            { onSessionInvalid: 'throw', silent: true },
          );
          const patch = r?.success !== false && r?.data ? mapAiCvDraft(r.data) : {};
          const jp = patch.alamat_jp;
          if (jp) {
            alamatJp = jp;
            setCv(prev => ({ ...prev, alamat_jp: jp }));
          }
        } catch { /* best-effort — alamat Indonesia tetap tersimpan */ }
      }
      /* Diturunkan SEKALI di sini, bukan dihitung ulang di dalam objek payload:
         `sertifikat_lain` adalah satu string yang diurai jadi baris, dan
         mengurainya dua kali di tempat berbeda membuka celah dua hasil berbeda. */
      const turunanSertifikasi = deriveSertifikasi(cv.sertifikat_lain);
      const payload = {
        context: { wa: cv.hp },
        /* Daftar pendidikan/pekerjaan/keluarga di bawah ini adalah DAFTAR
           LENGKAP baris yang tersisa — baris kosong sudah dibuang oleh filter
           di masing-masing bagian. Server memakai penanda ini untuk
           MENGOSONGKAN slot riwayat yang tidak terpakai; tanpa itu, menghapus
           sebuah sekolah tidak pernah berlaku: kolom `pendidikan_N_*` yang lama
           tetap tinggal dan barisnya muncul lagi saat CV dibaca. */
        riwayatLengkap: true,
        /* Seluruh field form dikirim di bawah ini, termasuk yang dikosongkan
           kandidat. Tanpa flag ini server hanya MENAMBAH kolom (aturan lama:
           jangan hapus, karena ekstraksi AI bisa parsial) — sehingga field yang
           dihapus di sini hidup lagi di CV cetak dan saat form dibuka ulang,
           karena pembaca master memprioritaskan KOLOM. */
        formLengkap: true,
        identitas: {
          nama_lengkap: cv.nama, katakana: cv.katakana, panggilan: cv.panggilan,
          panggilan_katakana: cv.panggilan_katakana, tempat_lahir: cv.tmplahir,
          /* 出身地 kanji. Tanpa baris ini nilai hasil terjemahan hanya hidup di
             state dan tidak pernah mendarat di kolom — rirekisho tetap mencetak
             nilai lama (atau kata Indonesia, seperti "Jepang"). */
          tempat_lahir_jp: cv.tmplahir_jp,
          /* Usia yang DIKIRIM adalah hasil hitung, bukan angka lama di state:
             kalau kandidat membuka draf setahun kemudian lalu menekan Simpan,
             kolom `umur` ikut diperbarui — bukan menyimpan angka basi sekali
             lagi (laporan pemilik 2026-12-05). */
          tgl_lahir: cv.tgllahir, umur: ageFromIso(cv.tgllahir) || cv.umur, gender: cv.gender, agama: cv.agama,
          /* The kanji halves of the paired columns. `PairSelect` fills them from
             the registry, but they are separate columns on the printed CV and the
             candidate may hand-correct them — so they must be sent, not
             re-derived. Omitting them left the employer's copy with a blank
             kanji column even though the Indonesian half was correct. */
          gender_jp: cv.gender_jp, agama_jp: cv.agama_jp, status_nikah_jp: cv.status_jp,
          golongan_darah: cv.goldar, status_nikah: cv.status, anak: cv.anak,
          email: cv.email, alamat: cv.alamat, alamat_jp: alamatJp, hp: cv.hp, hp_darurat: cv.hpdarurat,
          darurat_nama: cv.darurat_nama, darurat_hubungan: cv.darurat_hubungan,
          /* Nama kontak darurat versi KANJI. Kuncinya WAJIB
             `kontak_darurat_nama_jp` — itu nama yang dibaca balik
             (`AI_CV_PATHS.darurat_nama_jp`), dipetakan ke kolom
             (`kontak_darurat_nama_jp`), DAN ditulis penerjemah AI
             (`_lib/ai/chat.ts`). Dulu baris ini mengirim `darurat_nama_jp`,
             jadi setiap simpan MENGHAPUS hasil terjemahan kanji-nya: `identitas`
             adalah seksi terkelola, sehingga nilai yang ditulis penerjemah
             ditimpa payload yang memakai nama lain. */
          kontak_darurat_nama_jp: cv.darurat_nama_jp,
          ktp: cv.ktp, paspor: cv.paspor, sim: cv.sim,
          // Legacy menyimpan status paspor/SIM di identitas.* (ai_form.ts
          // enableSimPasporConditional). Tanpa ini jawaban "TIDAK ADA" hilang:
          // kolom nomor cuma kosong, tanpa penanda kandidat memang tidak punya.
          paspor_status: cv.paspor_status || (cv.paspor ? 'ADA' : ''),
          sim_status: cv.sim_status || (cv.sim ? 'ADA' : ''),
          status_eks_jepang: cv.riwayatjepang,
          /* Paritas paspor dengan Form Master (2026-10-25). */
          tgl_terbit_paspor: cv.tgl_terbit_paspor, exp_paspor: cv.exp_paspor, kota_paspor: cv.kota_paspor,
          /* Migrasi 022: perjalanan & wilayah sekolah. */
          visa_jepang: cv.visa, negara_lain: cv.negara_lain,
          jarak_jakarta_km: cv.jarak_jakarta, lama_penerbangan: cv.lama_penerbangan,
          rencana_sim_bulan: cv.rencana_sim, wilayah_sekolah: cv.wilayah_sekolah,
        },
        fisik: { tb: cv.tb, bb: cv.bb, tangan_dominan: cv.tangan, sepatu: cv.sepatu, baju: cv.baju, topi: cv.topi, tahan_ac: cv.tahan_ac,
          /* Migrasi 022: tes & kebiasaan fisik (KINKI 計算テスト/体力試験/スポーツ). */
          tes_hitung: cv.tes_hitung, tes_pushup: cv.tes_pushup, tes_squat: cv.tes_squat,
          tinggal_kursus_tahun: cv.tinggal_kursus, olahraga: cv.olahraga },
        medis: {
          mata_kiri: cv.matakiri, mata_kanan: cv.matakanan, kacamata: cv.kacamata,
          buta_warna: cv.butawarna, tato: cv.tato, rokok: cv.rokok, alkohol: cv.alkohol,
          tindik: cv.tindik,
          alergi_id: cv.alergi_id, alergi_jp: cv.alergi_jp,
          riwayat_medis_id: cv.medis_id, riwayat_medis_jp: cv.medis_jp,
          riwayat_kecelakaan_id: cv.laka_id, riwayat_kecelakaan_jp: cv.laka_jp,
        },
        wawancara: {
          promosi_id: cv.promo_id, promosi_jp: cv.promo_jp,
          kelebihan_id: cv.lebih_id, kelebihan_jp: cv.lebih_jp,
          kekurangan_id: cv.kurang_id, kekurangan_jp: cv.kurang_jp,
          hobi_id: cv.hobi_id, hobi_jp: cv.hobi_jp,
          keahlian_khusus: cv.keahlian_id, keahlian_khusus_jp: cv.keahlian_jp,
          motivasi_ke_jepang: cv.moti_id, motivasi_ke_jepang_jp: cv.moti_jp,
          alasan_memilih_bidang: cv.alasan_id, alasan_memilih_bidang_jp: cv.alasan_jp,
          rencana_setelah_pulang: cv.pulang_id, rencana_setelah_pulang_jp: cv.pulang_jp,
          keinginan_pribadi: cv.keinginan_id, keinginan_pribadi_jp: cv.keinginan_jp,
          tujuan_ke_jepang: cv.tujuan_id, tujuan_ke_jepang_jp: cv.tujuan_jp,
          riwayat_jepang: cv.riwayatjepang, gaji_yen: cv.gaji_yen, tabungan: cv.tabungan,
          /* Migrasi 044. Ikut dikirim supaya nilai yang tampil di form ini
             benar-benar tersimpan: `masterColumnsFromAi` hanya menulis kolom
             yang punya baris di `AI_TO_MASTER_COLUMNS`, dan `present` juga
             dihitung dari situ. Tanpa pengiriman ini field-nya hanya hiasan. */
          kelompok_tinggal: cv.kelompok_tinggal, bisa_memasak: cv.bisa_memasak,
          penghasilan: cv.penghasilan, restu_keluarga: cv.restu_keluarga,
          /* `cv.lama` (Lama di Jepang) DIKETIK di form tetapi tidak pernah ikut
             terkirim — nilainya hilang setiap simpan. Sekarang dikirim dan
             mendarat di kolom `lama_di_jepang` (migrasi 022). */
          lama_di_jepang: cv.lama, mbti: cv.mbti,
          /* 🔴 "Harapan lama kerja di Jepang (年)" HILANG SETIAP SIMPAN.
             Baris ini dulu ditulis di TINGKAT ATAS payload
             (`lamakerja_diharapkan: cv.lamakerja`, sejajar dengan `fisik` dan
             `medis`), sedangkan server hanya menyimpan delapan seksi bernama —
             `identitas/fisik/medis/pendidikan/pekerjaan/sertifikasi/keluarga/
             wawancara`. Kunci di luar itu dibuang tanpa peringatan, jadi
             angkanya terlihat terisi sampai halaman dimuat ulang, lalu kembali
             kosong. Pembacanya (`AI_CV_PATHS.lamakerja`) memang menunggu di
             `wawancara.lamakerja_diharapkan` — jadi tempatnya di sini. */
          lamakerja_diharapkan: cv.lamakerja,
        },
        /* `no_coe` dan `ssw2` ikut di seksi `sertifikasi` supaya
           `AI_TO_MASTER_COLUMNS` memetakannya ke kolom `no_coe` / `bidangssw2`
           seperti field lain di seksi ini (paritas Form Master 2026-10-25). */
        sertifikasi: {
          /* `bahasa` (日本語能力) dan `jft` (点数) DITURUNKAN dari baris ujian —
             satu tempat isi, dua kolom tetap terisi. Kalau tidak ada ujian
             bahasa di repeater, nilai lama dipakai apa adanya supaya tidak
             terhapus (lihat `deriveSertifikasi`). */
          bahasa: turunanSertifikasi.bahasa || cv.bhs_jepang,
          jft: turunanSertifikasi.nilai || cv.nilai,
          ssw: turunanBidangSsw[0] || cv.lisensi, bidang: turunanBidangSsw[0] || cv.lisensi,
          ssw2: turunanBidangSsw[1] || cv.lisensi2, no_coe: cv.no_coe,
          /* Migrasi 022: bahasa & sertifikat tambahan. */
          lama_belajar_jp: cv.lama_belajar_jp, status_belajar_jp: cv.status_belajar_jp,
          bab_belajar_jp: cv.bab_belajar_jp, level_bahasa_jepang: cv.level_jepang,
          level_bahasa_inggris: cv.bhs_inggris, bahasa_lain: cv.bahasa_lain,
          sertifikat_lain: cv.sertifikat_lain, catatan_cv: cv.catatan_cv,
          /* Migrasi 047: pasangan Jepang, diisi Terjemahkan/AI. */
          level_bahasa_jepang_jp: cv.level_jepang_jp,
          level_bahasa_inggris_jp: cv.bhs_inggris_jp,
          bahasa_lain_jp: cv.bahasa_lain_jp,
          sertifikat_lain_jp: cv.sertifikat_lain_jp,
          catatan_cv_jp: cv.catatan_cv_jp,
        },
        /* The three dynamic sections. Rows the candidate never filled in are
           dropped rather than sent as empty objects: this payload is what the
           employer's CV is built from, and a blank row would print as an empty
           line in the work history. Unlike CV Master, position is NOT padded —
           there is no legacy rule requiring a fixed row count here. */
        pendidikan: eduList
          // Baris baku hanya berisi JENJANG (belum ada sekolah). Ikut terkirim =
          // CV mencetak lima baris riwayat sekolah kosong. Jadi yang dikirim
          // hanya baris yang benar-benar diisi — sama seperti pekerjaan/keluarga.
          .filter(e => e.sekolah_id || e.sekolah_jp || e.jurusan_id || e.jurusan_jp || e.masuk || e.lulus || e.status_sekolah)
          .map(e => ({
            tingkat: e.tingkat, nama_sekolah: e.sekolah_id, nama_sekolah_jp: e.sekolah_jp,
            jurusan: e.jurusan_id, jurusan_jp: e.jurusan_jp,
            tahun_masuk: e.masuk, tahun_lulus: e.lulus,
            /* 国公私 eksplisit. Tanpa kunci ini dropdown-nya hanya hidup di
               state: `setSlots` menulis `pendidikan_N_status_sekolah` HANYA
               kalau nilainya dikirim, jadi pilihan kandidat hilang saat simpan
               dan renderer kembali menebak dari nama sekolah. */
            status_sekolah: e.status_sekolah,
            /* Migrasi 056: kota sekolah → `pendidikan_N_kota` (dicetak 地域/K20).
               Tanpa kunci ini inputnya hanya hidup di state. */
            kota: e.kota,
          })),
        pekerjaan: jobList
          .filter(j => j.perusahaan_id || j.jabatan_id)
          .map(j => ({
            nama_perusahaan: j.perusahaan_id, nama_perusahaan_jp: j.perusahaan_jp,
            jabatan: j.jabatan_id, jabatan_jp: j.jabatan_jp,
            tahun_masuk: j.masuk, tahun_keluar: j.keluar, gaji: j.gaji,
            /* 雇用形態 / 業種 / 備考 (migrasi 022). */
            jenis: j.jenis, bidang: j.bidang, catatan: j.catatan,
            /* Migrasi 047: pasangan Jepang (diisi Terjemahkan/AI). */
            jenis_jp: j.jenis_jp, bidang_jp: j.bidang_jp, catatan_jp: j.catatan_jp,
            /* Migrasi 056: kota kerja → `pekerjaan_N_kota` (地域/K27..K31). */
            kota: j.kota,
            /* Migrasi 057: alasan berhenti → `pekerjaan_N_alasan`. */
            alasan: j.alasan,
          })),
        keluarga: famList
          .filter(f => f.nama || f.hubungan_id)
          .map(f => ({
            hubungan: f.hubungan_id, hubungan_jp: f.hubungan_jp, nama: f.nama,
            katakana: f.katakana, umur: f.umur,
            pekerjaan: f.pekerjaan_id, pekerjaan_jp: f.pekerjaan_jp, gaji: f.gaji,
            /* 同居区分 / 電話 (migrasi 022). */
            tinggal: f.tinggal, hp: f.hp,
          })),
        kenalan_jepang: {
          nama_id: cv.kenalan_nama_id, nama_jp: cv.kenalan_nama_jp,
          hubungan_id: cv.kenalan_hub_id, hubungan_jp: cv.kenalan_hub_jp,
          pekerjaan_id: cv.kenalan_kerja_id, pekerjaan_jp: cv.kenalan_kerja_jp,
          usia: cv.kenalan_usia,
          alamat_id: cv.kenalan_alamat_id, alamat_jp: cv.kenalan_alamat_jp,
          status_tinggal: cv.kenalan_status,
        },
        ...fileUrls,
      };
      const data2 = await apiClient('submitDataAsj', [payload]);
      if (data2.success) {
        setSavePhase('done');
        // Isi form PADA SAAT KLIK yang dikirim. Kalau kandidat mengetik selama
        // unggahan, handler-nya menyalakan `dirty` lagi dan tombol langsung
        // kembali ke "Simpan".
        setDirty(false);
        showToast(t('toast.saved'), 'success');
        // Legacy left the button green and let the candidate see the result;
        // returning to idle immediately would make a second submit one click
        // away on a screen that already saved.
      } else {
        setSavePhase('idle');
        showToast((data2.message || data2.error || 'Gagal menyimpan.') as string, 'error');
      }
    } catch (e) {
      setSavePhase('idle');
      const msg = (e as Error).message;
      if (msg !== 'No valid session' && msg !== 'Session expired') {
        showToast('Error: ' + msg, 'error');
      }
    }
  };

  const updateCv = (field: string, value: string) => { markDirty(); setCv(prev => ({ ...prev, [field]: value })); };

  /**
   * The only writer for a hand edit on the CV.
   *
   * Three things must happen together, and legacy only got away with doing two
   * because its state was a mutable object:
   *
   *   1. write the field the candidate touched;
   *   2. write its ID↔JP partner, so the two halves cannot disagree (legacy
   *      `setPairedValue`, `ai_form.ts:292-308`);
   *   3. record that a HUMAN wrote it, so the field stays marked and a later AI
   *      reply that contradicts it does not look identical to a fresh fill.
   *
   * Kept as one function rather than three inline handlers so a new field
   * cannot be added with only the first step — the defect that left every
   * paired identity field half-empty in the port.
   */
  const handleManualEdit = (field: string, value: string) => {
    markDirty();
    setCv(prev => ({ ...prev, ...resolvePairEdit(field, value) }));
    setTouchedFields(prev => (prev.has(field) ? prev : new Set(prev).add(field)));
  };

  /**
   * Manual edit for a *pair* field, where the value arrives as the ID half.
   * Same as `handleManualEdit` but marks the JP column too, so the pair is
   * visibly attributable as one correction rather than two.
   */
  const handlePairEdit = (field: string, value: string) => {
    markDirty();
    setCv(prev => ({ ...prev, ...resolvePairEdit(field, value) }));
    setTouchedFields(prev => {
      const next = new Set(prev).add(field);
      const partner = PAIRED_FIELDS[field]?.partner;
      if (partner) next.add(partner);
      return next;
    });
  };

  /**
   * Age is derived, never asked twice.
   *
   * Legacy `syncUmurFromTglLahir()` recomputed it whenever the birth date
   * changed. The port dropped the rule, so a candidate who corrects their birth
   * date keeps the old age and the CV contradicts itself on a field the
   * employer checks against documents.
   */
  const handleTglLahir = (value: string) => {
    markDirty();
    setCv(prev => ({ ...prev, tgllahir: value, umur: ageFromIso(value) || prev.umur }));
    setTouchedFields(prev => (prev.has('tgllahir') ? prev : new Set(prev).add('tgllahir')));
  };

  /* Usia SELALU ditampilkan dari tanggal lahir kalau tanggalnya sah. Kolom
     `umur` di state hanya cadangan untuk draf lama yang tanggalnya kosong —
     tanpa ini, form membuka angka 20 untuk orang yang sudah 21 dan kandidat
     tidak punya cara memperbaikinya (laporan pemilik 2026-12-05). */
  const umurHitung = ageFromIso(cv.tgllahir);

  if (loginGate) {
    return (
      <div ref={gateOverlay.containerRef} class="fixed inset-0 u-modal-shell z-50 bg-black/85 flex items-center justify-center p-4">
        <div class="bg-[#0b1220] border border-amber-500/30 rounded-2xl p-6 w-full max-w-sm shadow-2xl">
          <div class="text-center mb-4">
            <div class="text-2xl mb-1 text-amber-400"><Icon name="lock" /></div>
            <div class="font-bold text-white text-sm">{t("ai_cv.verify_account")}</div>
            <div class="text-slate-400 text-xs mt-1">{t("ai_cv.login_required_desc")}</div>
          </div>
          <label for="ai-gate-wa" class="label">{t("login.wa_label")}</label>
          <input id="ai-gate-wa" type="tel" class="input" value={gateWa} placeholder="08xxxxxxxxxx"
            onInput={(e) => setGateWa((e.target as HTMLInputElement).value)} />
          <label for="ai-gate-pass" class="label mt-3">{t("form.mf_password")}</label>
          <input id="ai-gate-pass" type="password" class="input" value={gatePass} placeholder="••••••••"
            onInput={(e) => setGatePass((e.target as HTMLInputElement).value)}
            onKeyDown={(e) => { if ((e as KeyboardEvent).key === 'Enter') gateLogin(); }} />
          <button type="button" onClick={gateLogin} class="w-full mt-3 min-h-11 bg-amber-600 hover:bg-amber-500 text-white rounded-xl py-2.5 text-sm font-bold">{t("login.btn_masuk")}</button>
          {gateMsg && <div class="text-rose-400 text-xs text-center mt-2">{gateMsg}</div>}
          {/* Jalan keluar untuk kandidat yang nomornya BELUM terdaftar — sama
              seperti gerbang /wawancara. Pesan galatnya tetap tidak dibedakan
              (anti-enumerasi, S9), jadi tautan inilah satu-satunya petunjuk. */}
          <p class="mt-3 text-center text-[12px] text-fg-muted">
            {t('auth.belum_punya_akun')}{' '}
            <button
              type="button"
              data-testid="aicv-gate-daftar"
              onClick={() => window.dispatchEvent(new CustomEvent('asj-kandidat-register'))}
              /* Sasaran sentuh ≥44 px (lantai gate `responsive-sweep`). Tombol ini
                 dulu 70×18 px karena hanya teks bergaris bawah di dalam <p> 12 px —
                 lolos secara visual, gagal di jari. `min-h-11` + `-my-3` memberi
                 kotak 44 px tanpa menggeser tinggi baris paragrafnya. */
              class="inline-flex items-center justify-center min-h-11 px-2 -my-3 align-middle font-bold text-amber-400 underline hover:no-underline"
            >
              {t('header.register')}
            </button>
          </p>
        </div>
      </div>
    );
  }

  // P2: menahan form sampai draf kandidat selesai dimuat. Tanpa ini admin bisa
  // menekan Simpan di atas form yang masih kosong — dan menghapus CV kandidat.
  if (loadingDraft) {
    return (
      // §4.1(a) — a wait screen, not a dialog: the correct semantics is a
      // live region, and trapping focus in a screen with nothing to act on
      // would be worse than leaving it free. Same treatment MasterFullForm
      // already uses for its "Menyinkronkan Data…" overlay.
      <div class="fixed inset-0 u-modal-shell z-50 bg-black/85 flex items-center justify-center p-4" role="status" aria-live="polite">
        <div class="text-center">
          <div class="text-2xl mb-2 text-amber-400"><Icon spin name="spinner" /></div>
          <div class="text-slate-300 text-xs font-bold">{t("ai_cv.loading_draft")}</div>
        </div>
      </div>
    );
  }

  return (
    /* Tinggi kotak ini mengikuti SIAPA yang memasangnya.
       - Di halaman `/ai-cv` (`adminMode=false`) halaman sudah menyisakan
         `--u-toolbar-h` di atasnya, jadi tinggi yang benar adalah
         `100dvh - toolbar`. Dulu di sini ada `pt-[42px]` + `height:100dvh`:
         hasilnya jarak mati 42px di dalam kotak DAN halaman tetap bisa
         digulir 61px karena totalnya melebihi layar.
       - Di panel admin (`adminMode`) komponen ini hidup di dalam overlay
         `fixed inset-0`, tidak ada toolbar di atasnya, jadi 100dvh penuh.
       `42px` yang lama juga BUKAN tinggi toolbar — toolbar 61px. */
    <div
      class="flex flex-col md:flex-row w-full relative"
      style={{ height: adminMode ? '100dvh' : 'calc(100dvh - var(--u-toolbar-h))' }}
    >
      {/* Mobile Tab — `aria-selected` supaya keadaan awal (form, bukan chat)
          bisa dibaca pembaca layar DAN diuji; kelas saja tidak cukup.

          `text-[13px]` + `min-h-12`: dua tab ini adalah SATU-SATUNYA jalan
          berpindah antara mengobrol dan mengisi, dan di 360 px label 12 px
          terbaca sebagai keterangan kecil, bukan tombol. Titik `dirty` di
          tab form menjawab pertanyaan yang paling sering muncul di layar
          telepon — "yang tadi saya isi kesimpan belum?" — tanpa perlu
          menggulir ke tombol Simpan. */}
      <div class="md:hidden flex w-full bg-slate-900 border-b border-slate-800 z-50" role="tablist">
        <button type="button" role="tab" aria-selected={tab === 'chat'} onClick={() => setTab('chat')} class={`flex-1 min-h-12 py-3 text-[13px] font-bold inline-flex items-center justify-center ${tab === 'chat' ? 'bg-amber-600/20 text-amber-400 border-b-2 border-amber-500' : 'text-slate-400'}`}>
          <Icon name="crown" class="mr-2" />{t('form.ai_cv_chat')}
        </button>
        <button type="button" role="tab" aria-selected={tab === 'form'} onClick={() => setTab('form')} class={`flex-1 min-h-12 py-3 text-[13px] font-bold inline-flex items-center justify-center ${tab === 'form' ? 'bg-amber-600/20 text-amber-400 border-b-2 border-amber-500' : 'text-slate-400'}`}>
          <Icon name="file-alt" class="mr-2" />{t('form.preview_cv')}
          {dirty && <span class="ml-1.5 w-2 h-2 rounded-full bg-amber-400" aria-hidden="true"></span>}
        </button>
      </div>

      {/* Chat Panel */}
      <div class={`${tab === 'chat' ? 'flex' : 'hidden'} md:flex w-full md:w-[35%] h-full md:h-full bg-slate-900 border-r border-slate-800 flex-col z-20`}>
        <div class="p-3 bg-slate-950 border-b border-slate-800 flex items-center gap-3 relative overflow-hidden">
          <div class="absolute -top-4 -right-4 w-16 h-16 bg-amber-500 rounded-full blur-2xl opacity-20"></div>
          <div class="w-10 h-10 rounded-full bg-amber-500 p-0.5 shadow-[0_0_15px_rgba(245,158,11,0.4)] flex-shrink-0">
            <img src={JEKLIN_IMG} alt="Qween Jeklin" class="w-full h-full rounded-full object-cover" />
          </div>
          <div>
            {/* Bound to the shared NAME key, not a literal. The body text of this panel
                (`ai_cv.*`) already spells the assistant カタカナ in Japanese, so an
                unbound Latin heading put two spellings of one person on one screen.
                `ai.name_jeklin` is shared with SiswaBaruForm so they cannot drift. */}
            <h2 class="text-sm font-bold text-amber-400" data-lang="ai.name_jeklin">{t("ai.name_jeklin")}</h2>
            <p class="text-[11px] text-slate-400"><span class="inline-block w-1.5 h-1.5 rounded-full bg-emerald-500 mr-1 animate-pulse"></span>{t("ai_cv.hrd_tagline")}</p>
          </div>
        </div>

        {aiDown && (
          <div class="p-3 shrink-0">
            <AiUnavailableBanner message={aiDown} />
          </div>
        )}

        {/* Mode bantuan: mengobrol atau menerjemahkan. Dua tombol, bukan satu
            dropdown, karena hanya ada dua pilihan dan keduanya sering dipakai
            bergantian di layar kecil. */}
        <div class="px-3 pt-2 shrink-0 flex gap-2" role="tablist" aria-label={t('ai.name_jeklin')}>
          {(['chat', 'translate'] as const).map((m) => (
            <button type="button" key={m} role="tab" aria-selected={jeklinMode === m}
              onClick={() => setJeklinMode(m)}
              class={`flex-1 min-h-9 rounded-lg text-[11px] font-bold border transition-colors ${jeklinMode === m
                ? 'bg-amber-600/20 text-amber-400 border-amber-500'
                : 'bg-slate-800 text-slate-400 border-slate-700 hover:text-slate-200'}`}>
              <Icon name={m === MODE_CHAT ? 'comments' : 'language'} class="mr-1" />
              {m === 'chat' ? t('ai_cv.mode_chat') : t('ai_cv.mode_translate')}
            </button>
          ))}
        </div>

        <div ref={chatRef} class="flex-1 u-scroll-area p-3 space-y-4 pb-16 md:pb-4">
          {messages.map((msg, i) => (
            <div key={i} class={`flex ${msg.role === 'user' ? 'justify-end' : 'justify-start'} fade-in`}>
              {msg.role === 'assistant' && (
                <img src={JEKLIN_IMG} alt="Jeklin" class="w-8 h-8 rounded-full object-cover shadow-sm border border-amber-400 flex-shrink-0 mt-1" />
              )}
              <div class={`${msg.role === 'user' ? 'bg-sky-600 text-white rounded-tr-none' : 'bg-slate-800 text-slate-200 border border-amber-500/20 rounded-tl-none'} rounded-2xl px-4 py-2.5 max-w-[80%] shadow-md`}>
                <p class="text-xs leading-relaxed whitespace-pre-wrap m-0" dangerouslySetInnerHTML={{ __html: sanitizeAiHtml(msg.text).replace(/\*\*(.*?)\*\*/g, '<b>$1</b>') }}></p>
                <p class={`text-[11px] mt-1 ${msg.role === 'user' ? 'text-sky-200' : 'text-slate-500'}`}>{msg.time}</p>
              </div>
            </div>
          ))}
          {sending && (
            <div class="flex items-start gap-3 fade-in">
              <img src={JEKLIN_IMG} alt="Jeklin" class="w-8 h-8 rounded-full object-cover shadow-sm border border-amber-400 flex-shrink-0" />
              <div class="bg-slate-800 p-3.5 rounded-2xl rounded-tl-none shadow-md border border-amber-500/20 flex gap-1.5 items-center h-10" style={{ width: 'fit-content' }}>
                <div class="w-2 h-2 bg-amber-500/80 rounded-full animate-bounce"></div>
                <div class="w-2 h-2 bg-amber-500/80 rounded-full animate-bounce" style={{ animationDelay: '0.15s' }}></div>
                <div class="w-2 h-2 bg-amber-500/80 rounded-full animate-bounce" style={{ animationDelay: '0.3s' }}></div>
              </div>
            </div>
          )}
        </div>

        {/* Tautan ke /wawancara. Dilaporkan pemilik 2026-11-04: "helper terlink
            ke wawancaranya hilang". Memang tidak ada — yang tersisa hanya pill
            saran yang mengirim pesan chat, bukan jalan ke halaman wawancara.
            Taruh di sini, bukan di header: halaman ini dipakai kandidat yang
            sedang mengisi CV, dan wawancara adalah langkah berikutnya. */}
        {jeklinMode === 'chat' && (
          <div class="px-3 pb-1">
            <a href="/wawancara"
              class="inline-flex items-center min-h-11 px-2 text-[11px] font-bold text-sky-400 underline hover:no-underline">
              {t('admin.btn_wawancara')}
            </a>
          </div>
        )}

        {/* Suggestion Pills — hanya di mode chat: di mode terjemah ia akan
            bersaing dengan satu tombol yang sudah jelas tugasnya. */}
        {jeklinMode === 'chat' && showSuggestions && !sending && (
          <div class="px-3 pb-2 flex gap-2 u-scroll-x flex-nowrap scrollbar-hide">
            {SUGGESTIONS.map((s, i) => (
              <button type="button" key={i}
                onClick={() => void (s === SARAN_TERJEMAH_SEMUA ? terjemahkanSemua() : handleSend(s))}
                class="whitespace-nowrap px-4 py-2 bg-slate-800 hover:bg-slate-700 text-amber-400 text-xs rounded-full transition-colors font-medium border border-slate-700 flex-shrink-0 shadow-sm">
                {s}
              </button>
            ))}
          </div>
        )}

        {konflik.length > 0 && (
          <div class="p-3 bg-slate-950 border-t border-slate-800">
            <KonflikAiPanel
              konflik={konflik}
              label={labelKolom}
              onTerapkan={terapkanKonflik}
              onBatal={() => setKonflik([])}
            />
          </div>
        )}

        {jeklinMode === 'translate' ? (
          /* Satu tombol, satu tugas. Teksnya sama dengan yang dikirim suggestion
             pill lama, jadi server tidak perlu tahu mode ini ada. */
          <div class="p-3 pb-[calc(0.75rem+env(safe-area-inset-bottom,0px))] bg-slate-950 border-t border-slate-800">
            <button type="button" onClick={() => void terjemahkanSemua()} disabled={sending}
              class="w-full min-h-11 bg-amber-600 hover:bg-amber-500 text-white rounded-xl py-2.5 text-xs font-bold disabled:opacity-50">
              <Icon spin={sending} name="language" class="mr-2" />{t('ai_cv.translate_all')}
            </button>
          </div>
        ) : (
          /* Kolom obrolan 12 px → iOS Safari MEMBESARKAN HALAMAN saat disentuh
             (ambangnya 16 px), dan karena kolom ini di dasar layar, lompatannya
             mendorong bilah tab keluar dari pandangan. 16 px hanya di bawah
             `md`; di layar lebar 12 px tetap, karena di sana tidak ada zoom.
             `pb` memakai `safe-area-inset-bottom` supaya kolom tidak duduk di
             bawah garis gestur iPhone. */
          <div class="p-3 pb-[calc(0.75rem+env(safe-area-inset-bottom,0px))] bg-slate-950 border-t border-slate-800 flex gap-2">
            <input ref={inputRef} type="text" value={input}
              onInput={(e) => setInput((e.target as HTMLInputElement).value)}
              onKeyDown={handleKeyDown}
              class="flex-1 min-w-0 min-h-11 bg-slate-800 text-[16px] md:text-xs text-white px-4 py-2.5 rounded-xl border border-slate-700 focus:outline-none focus:border-amber-500 transition-colors"
              placeholder={t('form.placeholder_chat')} />
            <button type="button" onClick={() => handleSend()} disabled={sending}
              class="min-h-11 min-w-11 bg-amber-600 hover:bg-amber-500 text-white px-4 py-2.5 rounded-xl transition shadow-[0_4px_10px_0_rgba(245,158,11,0.3)] disabled:opacity-50">
              <Icon name="paper-plane" />
            </button>
          </div>
        )}
      </div>

      {/* Form Panel */}
      {/* A div, NOT a main — bug fix 2026-09-28. `src/pages/ai-cv.astro` already
          wraps this island in a `main` element (id="main-content"), so a second
          one here was nested inside the first. Two `main` landmarks on one page
          is invalid; browsers do not merge them and a screen reader cannot tell
          them apart. The class string is unchanged — only the landmark role is. */}
      {/* `items-start` BUKAN hiasan: panel ini `flex`, dan tanpa itu anak
          tunggalnya direntangkan setinggi panel (~800 px) sementara isinya
          ~12.000 px. Kotak acuan `position: sticky` adalah anak itu, jadi
          kepala panel hanya bisa melekat selama 800 px pertama — sesudahnya ia
          ikut tergulir dan tombol Simpan hilang lagi. TERUKUR: `top=-11795`
          setelah digulir ke dasar. Dengan `items-start` tinggi anak mengikuti
          isinya dan kepala panel benar-benar menempel.

          TANPA `p-*` DI PONSEL, dan itu disengaja: kotak acuan sticky adalah
          anak di dalamnya, jadi padding panel menjadi lantai yang tidak bisa
          dilewati kepala panel. Terukur dengan `p-2.5`: kepala panel berhenti
          31 px di bawah tepi atas kotak gulir, dan 31 px itu menjadi jalur
          tempat baris-baris isian lewat DI ATAS judulnya. Padding ponsel
          dipindahkan ke anaknya; `md:p-6` tetap karena di sana tidak melekat. */}
      <div class={`${tab === 'form' ? 'flex' : 'hidden'} md:flex items-start w-full md:w-[65%] h-full u-scroll-area bg-slate-950 md:p-6 u-ai-cv`}>
        <div class="max-w-5xl mx-auto w-full px-2.5 pt-2.5 pb-20 md:px-0 md:pt-0">
          {/* KEPALA PANEL — MELEKAT di ponsel.
              Dulu baris ini ikut tergulir. Form ini ~100 kolom, jadi di layar
              telepon tombol Simpan berada 5.000–6.000 px di ATAS kandidat yang
              baru selesai mengisi bagian paling bawah: satu-satunya jalan
              menyimpan adalah menggulir balik ke puncak, dan yang tidak tahu
              akan mengira isiannya hilang. `sticky top-0` menahannya di tepi
              atas kotak gulir — bukan `fixed`, karena kotak gulirnya sudah
              dibatasi `100dvh - toolbar` sehingga elemen melekat berhenti
              tepat di tempat yang sama tanpa menutupi bilah tab di atasnya.
              Latar WAJIB pekat (`bg-slate-950/95` + blur): panel di belakangnya
              bergulir, dan kepala panel semi-transparan akan membuat label
              kolom terbaca menembus judulnya. */}
          <div class="sticky top-0 z-30 -mx-2.5 px-2.5 mb-4 flex justify-between items-center gap-2 bg-slate-950/95 py-2 backdrop-blur border-b border-slate-800 md:static md:mx-0 md:px-3 md:py-2.5 md:rounded-xl md:border md:border-slate-800 md:bg-slate-900/50">
            <div class="flex items-center gap-2 md:gap-3 min-w-0">
              <img src="/icons/logo-asj.webp" alt="ASJ" class="h-7 md:h-10 object-contain shrink-0" />
              <div class="min-w-0">
                {/* h2, not h1: the page h1 is the FormToolbar title. /ai-cv had
                    NO h1 at all before this (§23) — this panel heading was it,
                    and it only appears once the CV preview panel is open. */}
                <h2 class="text-sm md:text-base font-black text-white truncate">{t("form.preview_cv")}</h2>
                {/* Petunjuk ini 3 baris di 360 px dan membuat kepala panel yang
                    melekat memakan ~90 px layar. Di ponsel ia disembunyikan;
                    isinya sama dengan `ph` tiap kolom yang sudah terbaca. */}
                <p class="hidden md:block text-[11px] text-slate-400">{t('form.cv_edit_hint')}</p>
              </div>
            </div>
            <div class="flex gap-2">
              {adminMode && (
                <button type="button" onClick={copyCvLink} title={t('ai_cv.share_link')}
                  class="min-h-11 px-3 py-2 rounded-lg bg-slate-700 hover:bg-slate-600 text-white text-[11px] font-bold flex items-center gap-1 transition">
                  <Icon name="share-alt" />
                  <span class="hidden md:inline">{t('ai_cv.share_link')}</span>
                </button>
              )}
              {/* The button carries its own progress. Legacy `saveToDatabase`
                  ran five visible states; the port had none, which let a
                  candidate fire the same submit twice while a large document
                  upload was still running. `disabled` is the load-bearing part:
                  the colour and label are for legibility, but only `disabled`
                  prevents the duplicate write. */}
              <button type="button" onClick={saveToDatabase} disabled={savePhase !== 'idle' && savePhase !== 'done'}
                aria-live="polite"
                class={`${saveDone ? 'bg-sky-600' : 'bg-emerald-600 hover:bg-emerald-500'} ${savePhase !== 'idle' && savePhase !== 'done' ? 'opacity-60 cursor-not-allowed' : ''} min-h-11 text-white text-[11px] md:text-xs font-bold px-4 py-2 rounded-lg transition shadow-lg flex items-center gap-2 shrink-0`}>
                <Icon spin={savePhase === 'uploading' || savePhase === 'saving'}
                  name={saveDone ? SAVE_ICON_DONE : SAVE_ICON_BUSY} />
                {savePhase === 'extCheck' ? t('ai_cv.btn_saving')
                  : savePhase === 'uploading' ? t('ai_cv.btn_uploading')
                    : savePhase === 'saving' ? t('ai_cv.btn_saving_db')
                      : saveDone ? t('ai_cv.btn_saved')
                        : t('button.save_db')}
              </button>
              <button type="button" onClick={() => toggleLang()} class="min-h-11 min-w-11 bg-sky-600 hover:bg-sky-500 text-white text-[11px] md:text-xs font-bold px-3 py-2 rounded-lg transition shadow-lg shrink-0">
                <Icon name="language" class="mr-1" />{lang === 'id' ? 'ID' : 'JP'}
              </button>
            </div>
          </div>

          {sending && (
            <div class="text-[11px] text-amber-400 font-bold mb-3 bg-amber-900/20 p-2 rounded border border-amber-500/20 flex items-center">
              <Icon spin name="magic" class="mr-2" />{t('form.ai_analyzing')}
            </div>
          )}

          <Section title={t("ai_cv.sec_identitas")} icon="fa-address-card" color="sky">
            {/* Every field here is editable — see `Field` and `handleManualEdit`.
                The paired ones (gender/agama/status) are `<select>` over a
                registry so the ID and JP halves cannot disagree; the rest take
                free text.

                There is deliberately NO separate input for the kanji half of a
                paired column. The dropdown already shows both halves
                (`MENIKAH（既婚）`), so a second box asked the same question twice
                — and two answers to one question is how the halves drift apart.
                `PairSelect` fills the JP column from the registry
                (`resolvePairEdit`), so the printed CV and the payload still
                carry both values; the owner's rule is "cukup 1 di layar, tetap 2
                di database untuk rirekisho". */}
            {/* TATA LETAK: 5 track di `md`. Setiap baris diisi PERSIS 5 track —
                dulu ada baris berisi 4 (Agama…Anak, Kontak Darurat, Paspor/SIM)
                sehingga menyisakan lubang, dan label 1-track seperti "Nama
                Kontak Darurat" terlipat dua baris sehingga kotaknya turun dan
                tidak sejajar dengan tetangganya (pemilik, 2026-10-27).
                Sub-judul `col-span-full` memisahkan tiga kelompok supaya mata
                tahu di mana blok baru mulai. */}
            <div class="grid grid-cols-2 md:grid-cols-5 gap-2">
              <Field label={t("cv.field_nama")} id="nama" value={cv.nama} span={2}
                touched={touchedFields.has('nama')} onInput={(v) => handleManualEdit('nama', v)} />
              <Field label={t("form.mf_furigana")} id="katakana" value={cv.katakana} span={2} jp
                ph="カタカナ" touched={touchedFields.has('katakana')} onInput={(v) => handleManualEdit('katakana', v)} />
              <Field label={t("form.mf_panggilan")} id="panggilan" value={cv.panggilan}
                touched={touchedFields.has('panggilan')} onInput={(v) => handleManualEdit('panggilan', v)} />
              <Field label={t("form.mf_panggilan_ktk")} id="panggilan_katakana" value={cv.panggilan_katakana} jp
                ph="カタカナ" touched={touchedFields.has('panggilan_katakana')} onInput={(v) => handleManualEdit('panggilan_katakana', v)} />
              <Field label={t("cv.field_tmp_lahir")} id="tmplahir" value={cv.tmplahir}
                touched={touchedFields.has('tmplahir')} onInput={(v) => handleManualEdit('tmplahir', v)} />
              {/* 出身地 kanji — pasangan dari kolom di atas. Dulu tidak dirender,
                  jadi nilai yang salah (mis. "Jepang") mustahil dikoreksi dari
                  layar ini sementara rirekisho tetap mencetaknya. */}
              <Field label={t("cv.field_tmp_lahir")} id="tmplahir_jp" value={cv.tmplahir_jp} jp
                ph="ポノロゴ" touched={touchedFields.has('tmplahir_jp')} onInput={(v) => handleManualEdit('tmplahir_jp', v)} />
              {/* PARITY ai_form.html:134 — legacy `type="date"` (date picker),
                  bukan teks bebas. Editing it recomputes `umur` so the CV cannot
                  show an age that contradicts its own birth date. */}
              <Field label={t("cv.field_tgl_lahir")} id="tgllahir" value={cv.tgllahir} type="date"
                touched={touchedFields.has('tgllahir')} onInput={handleTglLahir} />
              {/* USIA = TURUNAN, BUKAN ISIAN. Kalau tanggal lahirnya sah, kotak
                  ini hanya MEMBACA hasil hitung dan tahunnya bertambah sendiri
                  setiap ulang tahun — itulah keluhan "harusnya sudah 21 kok
                  masih 20". Kalau tanggalnya kosong/rusak ia tetap bisa
                  diketik, supaya draf lama tidak kehilangan angkanya. */}
              <Field label={t("form.mf_usia")} id="umur" value={umurHitung || cv.umur} center unit="thn" mode="numeric"
                readonly={!!umurHitung}
                hint={umurHitung ? 'Dihitung otomatis dari tanggal lahir.' : 'Isi tanggal lahir agar usia bertambah sendiri.'}
                touched={touchedFields.has('umur')} onInput={(v) => handleManualEdit('umur', v)} />
              <PairSelect label={t("form.mf_gender")} id="gender" value={cv.gender} pairs={GENDER_PAIRS}
                touched={touchedFields.has('gender')} testId="ai-pair-gender"
                onChange={(v) => handlePairEdit('gender', v)} />
              <PairSelect label={t("form.mf_agama")} id="agama" value={cv.agama} pairs={AGAMA_PAIRS}
                touched={touchedFields.has('agama')} testId="ai-pair-agama"
                onChange={(v) => handlePairEdit('agama', v)} />
              <PairSelect label={t("form.mf_goldar")} id="goldar" value={cv.goldar} pairs={GOLONGAN_DARAH}
                touched={touchedFields.has('goldar')} testId="ai-pair-goldar"
                onChange={(v) => handlePairEdit('goldar', v)} />
              <PairSelect label={t("cv.field_status_nikah")} id="status" value={cv.status} pairs={STATUS_NIKAH_PAIRS}
                touched={touchedFields.has('status')} testId="ai-pair-status"
                onChange={(v) => handlePairEdit('status', v)} />
              {/* NIK 16 digit tidak muat di satu track pada layar 360 px (kotak
                  155 px, angka 16 digit ≈ 168 px) — angkanya menggulir di dalam
                  kotak dan yang diketik tidak terbaca utuh. `span={2}` membuat
                  kotaknya selebar baris DI PONSEL; `spanMd={1}` mengembalikannya
                  ke 1 track di `md` supaya baris 5-kolom di layar lebar tidak
                  berubah. `Jumlah Anak` di atasnya ikut selebar baris — kalau
                  tidak, ia berdiri sendiri di separuh baris dan grid-nya
                  kelihatan belum selesai. */}
              <Field label={t("form.mf_anak")} id="anak" value={cv.anak} center mode="numeric" span={2} spanMd={1}
                touched={touchedFields.has('anak')} onInput={(v) => handleManualEdit('anak', v)} />
              {/* KTP pindah ke sini (2026-10-27): di baris lama ia menggantung
                  sendirian bersama kontak darurat, menyisakan 1 track kosong. */}
              {/* NIK 16 digit tidak muat di satu track pada layar 360 px (kotak
                  155 px, angka 16 digit ≈ 168 px) — angkanya menggulir di dalam
                  kotak dan yang diketik tidak terbaca utuh. Dua track di ponsel
                  berarti selebar baris; di `md` ia tetap 1 track seperti
                  sebelumnya (`spanMd={1}`), jadi baris 5-kolom tidak berubah. */}
              <Field label={t("form.mf_ktp")} id="ktp" value={cv.ktp} mode="tel" span={2} spanMd={1}
                ph="16 digit" touched={touchedFields.has('ktp')} onInput={(v) => handleManualEdit('ktp', v)} />

              <div class="col-span-full mt-2 mb-0.5 text-[11px] md:text-[10px] font-extrabold uppercase tracking-wider text-sky-400/80">
                Alamat &amp; Kontak
              </div>
              <Field label={t("form.mf_email")} id="email" value={cv.email} span={2}
                touched={touchedFields.has('email')} onInput={(v) => handleManualEdit('email', v)} />
              <Field label={t("cv.field_alamat")} id="alamat" value={cv.alamat} span={3} spanMd={3}
                ph="Jl. / RT-RW / Kec. / Kota / Provinsi"
                touched={touchedFields.has('alamat')} onInput={(v) => handleManualEdit('alamat', v)} />
              <Field label={t("cv.field_alamat_jp")} id="alamat_jp" value={cv.alamat_jp} span={3} spanMd={3} jp
                ph="〒651-… 県… 市…" hint="Dicetak apa adanya di form Jepang — tulis dari yang terbesar (prefektur) ke terkecil."
                action={{ label: 'Sinkronkan dari alamat', onClick: () => void sinkronAlamat(), busy: sinkronBusy }}
                touched={touchedFields.has('alamat_jp')} onInput={(v) => handleManualEdit('alamat_jp', v)} />
              {/* KINKI `O9` mencetak "ジャカルタから…㎞ / 飛行機で…時間…分" —
                  dua angka ini duduk di sebelah alamat karena sama-sama soal
                  lokasi asal, bukan soal perjalanan ke Jepang. */}
              <Field label="Jarak ke Jakarta" id="jarak_jakarta" value={cv.jarak_jakarta} center unit="km" mode="numeric"
                ph="780" hint="Perkiraan dari kota asal."
                touched={touchedFields.has('jarak_jakarta')} onInput={(v) => handleManualEdit('jarak_jakarta', v)} />
              <Field label="Lama penerbangan" id="lama_penerbangan" value={cv.lama_penerbangan}
                ph="1 jam 40 menit"
                touched={touchedFields.has('lama_penerbangan')} onInput={(v) => handleManualEdit('lama_penerbangan', v)} />
              <Field label={t("form.mf_kontak")} id="hp" value={cv.hp} mode="tel"
                ph="08…" touched={touchedFields.has('hp')} onInput={(v) => handleManualEdit('hp', v)} />
              <Field label={t("form.mf_darurat_wa")} id="hpdarurat" value={cv.hpdarurat} mode="tel"
                ph="08…" touched={touchedFields.has('hpdarurat')} onInput={(v) => handleManualEdit('hpdarurat', v)} />
              {/* PARITAS (2026-10-25): Form Master menanyakan nama & hubungan
                  kontak darurat; CV AI hanya nomor WA-nya. Kolom
                  `kontak_darurat_nama`/`_hubungan` sudah ada dan kosong. */}
              <Field label={t("master.darurat_nama")} id="darurat_nama" value={cv.darurat_nama} span={2}
                ph="Nama lengkap" touched={touchedFields.has('darurat_nama')} onInput={(v) => handleManualEdit('darurat_nama', v)} />
              {/* Hubungan kontak darurat — dropdown, bukan teks bebas.
                  Sebelumnya kandidat mengetik "IBU" / "ibu" / "Ibu kandung" /
                  "MAMA", dan yang tercetak di form Jepang adalah salah satu dari
                  itu. Daftar yang sama dengan 続柄 keluarga dipakai di sini
                  supaya satu orang tidak punya dua sebutan di satu CV. Nilai
                  yang disimpan tetap sisi Indonesia ("IBU"); kanji hanya
                  tampil di label dropdown. */}
              <PairSelect label={t("master.darurat_hubungan")} id="darurat_hubungan" value={cv.darurat_hubungan}
                pairs={HUBUNGAN_KELUARGA} touched={touchedFields.has('darurat_hubungan')}
                onChange={(v) => handleManualEdit('darurat_hubungan', v)} />

              <div class="col-span-full mt-2 mb-0.5 text-[11px] md:text-[10px] font-extrabold uppercase tracking-wider text-sky-400/80">
                Dokumen &amp; Perjalanan
              </div>
              {/* ── Kelompok PASPOR ─────────────────────────────────────────
                  Pemilik 2026-10-30: *"mana yg tgl terbit paspor tempat
                  penerbitan sim visa gak jelas bikin binggung yg isi"*.

                  Sebelum ini tiga tanggal + satu kota berdiri tanpa judul,
                  tepat DI BAWAH kotak SIM, dan labelnya hanya "Tgl Terbit" /
                  "Tgl Expired" / "Kota Penerbitan" — tidak ada satu pun yang
                  menyebut paspor. Wajar kalau terbaca sebagai tanggal SIM.
                  Sekarang tiap dokumen punya judulnya sendiri, dan labelnya
                  menyebut dokumennya secara eksplisit. */}
              <div class="col-span-full mt-1 mb-0 text-[10px] font-bold uppercase tracking-wide text-slate-300">
                {t("ai_cv.group_paspor")}
              </div>
              <StatusNumber label={t("form.mf_no_paspor")} statusLabel={t("form.mf_paspor_status")}
                status={cv.paspor_status} value={cv.paspor} statusKey="paspor_status" valueKey="paspor"
                ph={t("form.mf_ph_no_paspor")} basis="38%" span={2} onChange={handleManualEdit} />
              {/* PARITAS FORM MASTER (2026-10-25) — tiga kolom paspor yang hanya
                  ada di sana. Tanpa ini kandidat VIP (yang hanya lewat CV AI)
                  tidak punya jalan mengisi data pemberkasan, dan kolomnya tetap
                  kosong di master walau Form Master menanyakannya. */}
              <Field label={t("form.mf_tgl_terbit")} id="tgl_terbit_paspor" value={cv.tgl_terbit_paspor} type="date"
                touched={touchedFields.has('tgl_terbit_paspor')} onInput={(v) => handleManualEdit('tgl_terbit_paspor', v)} />
              <Field label={t("form.mf_exp")} id="exp_paspor" value={cv.exp_paspor} type="date"
                touched={touchedFields.has('exp_paspor')} onInput={(v) => handleManualEdit('exp_paspor', v)} />
              {/* Kota penerbit — ketik-untuk-menyarig dari daftar kota yang
                  sering muncul di paspor, dan tetap boleh diketik bebas: kota
                  penerbit mengikuti kantor imigrasi, bukan daftar kita. */}
              <ComboSelect label={t("form.mf_kota_paspor")} id="kota_paspor" value={cv.kota_paspor} pairs={KOTA}
                placeholder="ketik kota, mis. SURABAYA"
                onInput={(v) => handleManualEdit('kota_paspor', v)} onPick={(v) => handleManualEdit('kota_paspor', v)} />

              {/* ── Kelompok SIM ────────────────────────────────────────────
                  Hanya status + nomor/kelas + rencana pengambilan. Tanggal
                  terbit/expired TIDAK ditanyakan di sini karena kolomnya tidak
                  ada di database; yang dicetak form Jepang adalah kelas SIM
                  dan bulan rencana ambil (…月取得予定). */}
              <div class="col-span-full mt-1 mb-0 text-[10px] font-bold uppercase tracking-wide text-slate-300">
                {t("ai_cv.group_sim")}
              </div>
              {/* `span={2}` matches the sibling StatusNumber above (`paspor`).
                  MEASURED (2026-09-25): without it this field occupied ONE of the
                  `md:grid-cols-5` tracks — 73.7px at 768 and 140.25px at 1280 —
                  and the status `<select>` refuses to shrink below its widest
                  option ("TIDAK ADA (無)", min-content 117px), which squeezed the
                  number input to 10px and 19.3px. Two tracks gives 155.4/288.5px,
                  i.e. the same box `paspor` already has.
                  `spanMd={3}` + rencana `2` = PERSIS 5 track di md, sesuai aturan
                  tata letak seksi ini (tidak ada baris berlubang). */}
              <StatusNumber label={t("form.mf_sim")} statusLabel={t("form.mf_sim_status")}
                status={cv.sim_status} value={cv.sim} statusKey="sim_status" valueKey="sim"
                ph={t("form.mf_ph_no_sim")} basis="42%" span={2} spanMd={3} onChange={handleManualEdit} />
              {/* Rencana ambil SIM berdampingan dengan kotak SIM-nya, bukan di
                  baris lain: nilainya ANGKA bulan (1–12) — renderer menambahkan
                  sendiri "…月取得予定". */}
              <PairSelect label="Rencana ambil SIM (取得予定)" id="rencana_sim" value={cv.rencana_sim} pairs={BULAN_SIM}
                span={2} onChange={(v) => handleManualEdit('rencana_sim', v)} />

              {/* ── Kelompok VISA & RIWAYAT ───────────────────────────────── */}
              <div class="col-span-full mt-1 mb-0 text-[10px] font-bold uppercase tracking-wide text-slate-300">
                {t("ai_cv.group_visa")}
              </div>
              {/* ビザ種類 (JIPA `E54`) — dropdown, karena jawabannya berulang dan
                  salah ketik satu huruf membuat sel form tidak sah. Teks bebas
                  tetap bisa diketik (ComboSelect) untuk visa di luar daftar. */}
              <ComboSelect label="Visa Jepang (ビザ種類)" id="visa" value={cv.visa} pairs={VISA_JEPANG}
                placeholder="ketik atau pilih" span={2} spanMd={3}
                onInput={(v) => handleManualEdit('visa', v)} onPick={(v) => handleManualEdit('visa', v)} />
              <Field label="Negara lain (渡航経験)" id="negara_lain" value={cv.negara_lain}
                ph="Malaysia 2019" span={2} spanMd={2}
                touched={touchedFields.has('negara_lain')} onInput={(v) => handleManualEdit('negara_lain', v)} />
            </div>
          </Section>

          <div class="u-grid-auto u-grid-auto--form gap-3 mb-3">
            <Section title={t("ai_cv.sec_fisik")} icon="fa-child" color="amber">
              {/* 2 kolom di ponsel, 3 dari `sm`. Kolom isian di sini kini 44 px
                  dengan teks 16 px (aturan §5f global.css); pada 3 kolom di
                  lebar 360 px sisa ruang per kotak hanya ~88 px, dan pilihan
                  berpasangan seperti `YA（はい）` terpotong jadi `YA（は…`. */}
              <div class="grid grid-cols-2 sm:grid-cols-3 gap-2">
                <Field label={t("form.mf_tb")} id="tb" value={cv.tb} center unit="cm" mode="decimal"
                  touched={touchedFields.has('tb')} onInput={(v) => handleManualEdit('tb', v)} />
                <Field label={t("form.mf_bb")} id="bb" value={cv.bb} center unit="kg" mode="decimal"
                  touched={touchedFields.has('bb')} onInput={(v) => handleManualEdit('bb', v)} />
                <PairSelect label={t("cv.field_tgn_dominan")} id="tangan" value={cv.tangan} pairs={TANGAN_PAIRS}
                  touched={touchedFields.has('tangan')} onChange={(v) => handlePairEdit('tangan', v)} />
                {/* Sizes are dropdowns because the ID and JP conventions differ:
                    a bare "XL" is ambiguous on a Japanese form (legacy
                    `SEPATU_PAIRS`/`BAJU_PAIRS`/`TOPI_PAIRS`). */}
                <PairSelect label={t("form.mf_sepatu")} id="sepatu" value={cv.sepatu} pairs={SEPATU_PAIRS}
                  touched={touchedFields.has('sepatu')} onChange={(v) => handlePairEdit('sepatu', v)} />
                <PairSelect label={t("form.mf_baju")} id="baju" value={cv.baju} pairs={BAJU_PAIRS}
                  touched={touchedFields.has('baju')} onChange={(v) => handlePairEdit('baju', v)} />
                <PairSelect label={t("form.mf_topi")} id="topi" value={cv.topi} pairs={TOPI_PAIRS}
                  touched={touchedFields.has('topi')} onChange={(v) => handlePairEdit('topi', v)} />
                <div class="col-span-2 sm:col-span-3">
                  <PairSelect label={t("cv.field_tahan_ac")} id="tahan_ac" value={cv.tahan_ac} pairs={YA_TIDAK_PAIRS}
                    touched={touchedFields.has('tahan_ac')} onChange={(v) => handlePairEdit('tahan_ac', v)} />
                </div>
                {/* ── Tes & kebiasaan fisik (migrasi 022) ────────────────────
                    Diisi agensi saat seleksi; dicetak KINKI (体力試験, 計算テスト,
                    集団生活年数, スポーツ). Olahraga memakai dropdown karena
                    renderer memetakan nama cabang olahraga ke kanji — teks bebas
                    yang tidak dikenali berakhir sebagai sel kosong. */}
                <div class="col-span-2 sm:col-span-3">
                  <ComboSelect label="Olahraga (スポーツ)" id="olahraga" value={cv.olahraga} pairs={OLAHRAGA}
                    placeholder="ketik atau pilih"
                    onInput={(v) => handleManualEdit('olahraga', v)} onPick={(v) => handleManualEdit('olahraga', v)} />
                </div>
                <Field label="Tes hitung (計算テスト)" id="tes_hitung" value={cv.tes_hitung} center
                  ph="85" hint="Skor apa adanya."
                  touched={touchedFields.has('tes_hitung')} onInput={(v) => handleManualEdit('tes_hitung', v)} />
                <Field label="Push-up (回)" id="tes_pushup" value={cv.tes_pushup} center type="number"
                  ph="30" touched={touchedFields.has('tes_pushup')} onInput={(v) => handleManualEdit('tes_pushup', v)} />
                <Field label="Squat (回)" id="tes_squat" value={cv.tes_squat} center type="number"
                  ph="40" touched={touchedFields.has('tes_squat')} onInput={(v) => handleManualEdit('tes_squat', v)} />
                {/* 集団生活年数 & 就業希望年数 — DROPDOWN berlabel Jepang,
                    nilai tetap angka. Renderer yang menerjemahkan: `masaTinggal()`
                    membaca BULAN (6 -> 6ヶ月, 18 -> 1年6ヶ月) dan `masaKerjaJp()`
                    membaca TAHUN (5 -> ５年間). Kotak angka bebas dulu menerima
                    "6 bulan", "enam", atau "0,5" — ketiganya berakhir sebagai sel
                    kosong karena `Number()` gagal. */}
                <PairSelect label="Lama di asrama (集団生活年数)" id="tinggal_kursus" value={cv.tinggal_kursus} pairs={LAMA_ASRAMA}
                  touched={touchedFields.has('tinggal_kursus')} onChange={(v) => handleManualEdit('tinggal_kursus', v)} />
                <PairSelect label="Harapan lama kerja (就業希望年数)" id="lamakerja" value={cv.lamakerja} pairs={LAMA_KERJA_JP}
                  touched={touchedFields.has('lamakerja')} onChange={(v) => handleManualEdit('lamakerja', v)} />
              </div>
            </Section>
            <Section title={t("ai_cv.sec_medis")} icon="fa-notes-medical" color="red">
              {/* 2 kolom di ponsel: `col-span-2` anak-anaknya berarti
                  selebar baris, dan pilihan YA/TIDAK berpasangan tetap utuh. */}
              <div class="grid grid-cols-2 sm:grid-cols-4 gap-2">
                {/* 視力 — skala desimal form Jepang (0,1–2,0), bukan 6/6.
                    Dua kotak teks bebas dulu menerima "1", "1,0", "normal" —
                    yang terakhir tidak bisa dicetak sama sekali. */}
                <PairSelect label={t("cv.field_mata_kanan")} id="matakanan" value={cv.matakanan} pairs={VISUS_MATA}
                  touched={touchedFields.has('matakanan')} onChange={(v) => handleManualEdit('matakanan', v)} />
                <PairSelect label={t("cv.field_mata_kiri")} id="matakiri" value={cv.matakiri} pairs={VISUS_MATA}
                  touched={touchedFields.has('matakiri')} onChange={(v) => handleManualEdit('matakiri', v)} />
                <div class="col-span-2">
                  <PairSelect label={t("form.mf_kacamata")} id="kacamata" value={cv.kacamata} pairs={YA_TIDAK_PAIRS}
                    touched={touchedFields.has('kacamata')} onChange={(v) => handlePairEdit('kacamata', v)} />
                </div>
                <div class="col-span-2">
                  <PairSelect label={t("cv.field_butawarna")} id="butawarna" value={cv.butawarna} pairs={YA_TIDAK_PAIRS}
                    touched={touchedFields.has('butawarna')} onChange={(v) => handlePairEdit('butawarna', v)} />
                </div>
                <div class="col-span-2">
                  <PairSelect label={t("form.mf_tato")} id="tato" value={cv.tato} pairs={YA_TIDAK_PAIRS}
                    touched={touchedFields.has('tato')} onChange={(v) => handlePairEdit('tato', v)} />
                </div>
                {/* PARITAS: `tindik` ada di Form Master sejak awal dan tidak ada
                    di sini, padahal `tato` — satu baris di form cetak — ADA. */}
                <div class="col-span-2">
                  <PairSelect label={t("form.mf_tindik")} id="tindik" value={cv.tindik} pairs={YA_TIDAK_PAIRS}
                    touched={touchedFields.has('tindik')} onChange={(v) => handlePairEdit('tindik', v)} />
                </div>
                <PairSelect label={t("form.mf_merokok")} id="rokok" value={cv.rokok} pairs={YA_TIDAK_PAIRS}
                  touched={touchedFields.has('rokok')} onChange={(v) => handlePairEdit('rokok', v)} />
                <PairSelect label={t("form.mf_alkohol")} id="alkohol" value={cv.alkohol} pairs={YA_TIDAK_PAIRS}
                  touched={touchedFields.has('alkohol')} onChange={(v) => handlePairEdit('alkohol', v)} />
              </div>
              <div class="col-span-4 space-y-1 mt-2 p-2 bg-slate-800/40 rounded border border-slate-700/50">
                <RiwayatYaTidak label="Riwayat alergi (アレルギー)" detailLabel={t("form.mf_alergi")} statusId="alergi_status"
                  idId="alergi_id" idJp="alergi_jp" valueId={cv.alergi_id} valueJp={cv.alergi_jp} onChange={updateCv} />
                <RiwayatYaTidak label="Riwayat penyakit berat (病気)" detailLabel={t("form.mf_penyakit")} statusId="medis_status"
                  idId="medis_id" idJp="medis_jp" valueId={cv.medis_id} valueJp={cv.medis_jp} onChange={updateCv} />
                <RiwayatYaTidak label="Riwayat kecelakaan (事故)" detailLabel={t("cv.field_laka")} statusId="laka_status"
                  idId="laka_id" idJp="laka_jp" valueId={cv.laka_id} valueJp={cv.laka_jp} onChange={updateCv} />
              </div>
            </Section>
          </div>

          <Section title={t("ai_cv.sec_jiko")} icon="fa-comments" color="purple" borderLeft>
            <div class="mb-2">
              <PairSelect label={t("cv.field_riwayat_jp")} id="riwayatjepang" value={cv.riwayatjepang} pairs={RIWAYAT_JEPANG_PAIRS}
                touched={touchedFields.has('riwayatjepang')} onChange={(v) => handlePairEdit('riwayatjepang', v)} />
            </div>
            <div class="u-grid-auto u-grid-auto--form gap-3">
              <div class="space-y-2">
                <TextAreaPair label={t("cv.field_promo_diri")} helper={t("form.ai_promosi_helper")} idId="promo_id" idJp="promo_jp" valueId={cv.promo_id} valueJp={cv.promo_jp} onChange={updateCv} saran={SARAN_PROMO} />
                <TextAreaPair label={t("cv.field_kelebihan")} helper={t("form.ai_kelebihan_helper")} idId="lebih_id" idJp="lebih_jp" valueId={cv.lebih_id} valueJp={cv.lebih_jp} onChange={updateCv} saran={SARAN_LEBIH} />
                <TextAreaPair label={t("cv.field_kekurangan")} helper={t("form.ai_kekurangan_helper")} idId="kurang_id" idJp="kurang_jp" valueId={cv.kurang_id} valueJp={cv.kurang_jp} onChange={updateCv} saran={SARAN_KURANG} />
                <TextAreaPair label={t("cv.hobi")} helper={t("form.ai_hobi_helper")} idId="hobi_id" idJp="hobi_jp" valueId={cv.hobi_id} valueJp={cv.hobi_jp} onChange={updateCv} saran={SARAN_HOBI} />
                <TextAreaPair label={t("cv.field_keahlian")} helper={t("form.ai_keahlian_helper")} idId="keahlian_id" idJp="keahlian_jp" valueId={cv.keahlian_id} valueJp={cv.keahlian_jp} onChange={updateCv}
                  saran={KEAHLIAN} saranTambah />
              </div>
              <div class="space-y-2">
                <TextAreaPair label={t("cv.motivasi")} helper={t("form.ai_motivasi_helper")} idId="moti_id" idJp="moti_jp" valueId={cv.moti_id} valueJp={cv.moti_jp} onChange={updateCv} saran={SARAN_MOTIVASI} />
                <TextAreaPair label={t("cv.field_alasan_bidang")} helper={t("form.ai_alasan_helper")} idId="alasan_id" idJp="alasan_jp" valueId={cv.alasan_id} valueJp={cv.alasan_jp} onChange={updateCv} saran={SARAN_ALASAN} />
                <TextAreaPair label={t("cv.field_rencana_pulang")} helper={t("form.ai_rencana_helper")} idId="pulang_id" idJp="pulang_jp" valueId={cv.pulang_id} valueJp={cv.pulang_jp} onChange={updateCv} saran={SARAN_PULANG} />
                <TextAreaPair label={t("cv.field_target_pribadi")} helper={t("form.ai_keinginan_helper")} idId="keinginan_id" idJp="keinginan_jp" valueId={cv.keinginan_id} valueJp={cv.keinginan_jp} onChange={updateCv} saran={SARAN_KEINGINAN} />
                <TextAreaPair label={t("cv.field_tujuan_jepang")} helper={t("form.ai_tujuan_helper")} idId="tujuan_id" idJp="tujuan_jp" valueId={cv.tujuan_id} valueJp={cv.tujuan_jp} onChange={updateCv} saran={SARAN_TUJUAN} />
                {/* "Lama di Jepang" DIHAPUS dari form (pemilik 2026-11-13:
                    *"kek redundan sama pertanyaan harapan berapa lama kerja di
                    Jepang"*). Yang paling sering diisi kandidat adalah HARAPAN
                    lama kerja — itu yang tetap ada di seksi Fisik sebagai
                    dropdown 就業希望年数. Kolom `lama_di_jepang` TIDAK dihapus:
                    `cv.lama` tetap dimuat dari draf dan tetap ikut terkirim
                    (payload `wawancara.lama_di_jepang`), jadi baris lama yang
                    sudah berisi tidak kehilangan nilainya — hanya tidak ada lagi
                    kotak yang meminta kandidat mengisinya dua kali. */}
                <div class="grid grid-cols-2 gap-2">
                  <Field label={t("cv.field_target_gaji")} id="gaji_yen" value={cv.gaji_yen} center jp unit="yen" mode="numeric"
                    touched={touchedFields.has('gaji_yen')} onInput={(v) => handleManualEdit('gaji_yen', v)} />
                  <Field label={t("cv.field_target_nabung")} id="tabungan" value={cv.tabungan} center jp
                    touched={touchedFields.has('tabungan')} onInput={(v) => handleManualEdit('tabungan', v)} />
                </div>

                {/* ── Empat jawaban wawancara (migrasi 044) ──────────────────
                    Sama dengan Master form: tiga ya/tidak memakai dropdown,
                    bukan kotak teks bebas, karena nilainya dicetak ke CV
                    berbahasa Jepang (有/無, 賛成/反対). */}
                <div class="grid grid-cols-2 gap-2">
                  <PairSelect label={t("form.mf_kelompok_tinggal")} id="kelompok_tinggal" value={cv.kelompok_tinggal} pairs={YA_TIDAK_PAIRS}
                    onChange={(v) => handleManualEdit('kelompok_tinggal', v)} />
                  <PairSelect label={t("form.mf_bisa_memasak")} id="bisa_memasak" value={cv.bisa_memasak} pairs={YA_TIDAK_PAIRS}
                    onChange={(v) => handleManualEdit('bisa_memasak', v)} />
                </div>
                <div class="grid grid-cols-2 gap-2">
                  <Field label={t("form.mf_penghasilan")} id="penghasilan" value={cv.penghasilan}
                    touched={touchedFields.has('penghasilan')} onInput={(v) => handleManualEdit('penghasilan', v)} />
                  <PairSelect label={t("form.mf_restu_keluarga")} id="restu_keluarga" value={cv.restu_keluarga} pairs={YA_TIDAK_PAIRS}
                    onChange={(v) => handleManualEdit('restu_keluarga', v)} />
                </div>
                {/* ── 性格診断 & 付記 (migrasi 022) ──────────────────────────
                    KINKI mencetak tipe MBTI di `Q47`/`U48..U52`; kalau kolom ini
                    kosong, tipe tetap DISIMPULKAN dari teks wawancara seperti
                    sebelumnya. `catatan_cv` dicetak apa adanya di 付記 (Form
                    Asli) dan その他事項 (Firma). */}
                <PairSelect label="Tipe MBTI (性格診断テスト)" id="mbti" value={cv.mbti} pairs={MBTI_TIPE}
                  onChange={(v) => handleManualEdit('mbti', v)} />
                <div class="col-span-2">
                  <Field label="Catatan tambahan CV (付記)" id="catatan_cv" value={cv.catatan_cv}
                    ph="mis. Bersedia kerja shift malam"
                    hint="Dicetak apa adanya di form — kosongkan kalau tidak perlu."
                    touched={touchedFields.has('catatan_cv')} onInput={(v) => handleManualEdit('catatan_cv', v)} />
                </div>
              </div>
            </div>
          </Section>

          {/* TIGA SEKSI BERAT — satu per baris sampai `xl`.
              Dulu `u-grid-auto--cards` (min 15rem): di panel form yang hanya
              65% lebar layar, 15rem berarti DUA kartu berdampingan mulai
              ~500 px, jadi tiap kartu ~240 px — dan pada lebar itu label seperti
              "Sertifikat Lisensi/SSW 2 (特定技能)" terpotong, dropdown berpasangan
              kehilangan sisi kanjinya, dan informasi yang justru paling penting
              untuk siswa hilang di balik tepi kotak. Pemilik 2026-11-13:
              *"kalau di ponsel keknya sempit jadi informasi banyak yg kelewat"*.
              Satu kolom penuh di bawah `xl` membuat kartu ~336 px di 360 px dan
              ~780 px di 1024 — tidak ada yang terpotong. Di `xl` (1280+) ketiganya
              kembali berdampingan seperti desktop yang sudah dipakai. */}
          <div class="grid grid-cols-1 xl:grid-cols-3 gap-3 mb-3">
            <Section title={t("ai_cv.sec_pendidikan")} icon="fa-graduation-cap" color="emerald">
              {/* DULU seksi ini meminta hal yang SAMA dua kali: "Bhs Jepang" +
                  "Nilai" di sini, lalu "Jenis ujian" + "Nilai/skor" di repeater
                  Ujian di bawah. Pemilik 2026-11-03: *"ini kok kembar kembar sih
                  bikin 1 saja tapi yg lengkap"* — dan dia benar: dua kotak untuk
                  satu fakta berarti dua kesempatan mengisi BEDA, sementara
                  template membaca KOLOM, jadi yang menang adalah yang terakhir
                  ditulis, bukan yang benar.
                  Sekarang SATU tempat mengisi: repeater Ujian. Kolom `bahasa`
                  (日本語能力) dan `jft` (点数) tetap ada dan tetap ditulis —
                  nilainya DITURUNKAN saat menyimpan (`deriveSertifikasi`).
                  Yang tersisa di sini memang data LAIN: bidang 在留資格 SSW,
                  bukan ujian, jadi tidak digabung. */}
              <div class="grid grid-cols-3 gap-1.5 p-1.5 bg-slate-800/50 rounded border border-slate-700 mb-2">
                {/* Bidang SSW: SATU tempat mengisi kalau ujiannya sudah ada.
                    Pemilik 2026-11-07: *"bukannya redundan ini 2x … yg bawah
                    lengkap malah ada tgl lulus nya"*. Baris ujian "SSW
                    LIVESTOCK" di bawah SUDAH menyebut bidangnya (plus 合格年月
                    dan skor), jadi mengetiknya lagi di sini adalah pekerjaan
                    ganda yang bisa berbeda hasilnya. Kotak manual tetap muncul
                    kalau baris ujian SSW belum ada — lulusan 技能実習 dengan
                    bidang yang sama dibebaskan dari uji keterampilan, jadi ada
                    orang yang punya 在留資格 tanpa baris ujian. */}
                {turunanBidangSsw.length > 0 && (
                  <div
                    class={`${turunanBidangSsw.length > 1 ? 'col-span-3' : 'col-span-2'} rounded border border-emerald-700/40 bg-emerald-900/20 px-2 py-1.5`}
                  >
                    <p class="text-[11px] font-bold text-emerald-300">
                      Bidang SSW (在留資格): {turunanBidangSsw.join(' · ')}
                    </p>
                    <p class="text-[10px] text-slate-400 leading-tight">
                      Diambil dari baris ujian SSW di bawah — tidak perlu diketik dua kali.
                    </p>
                  </div>
                )}
                {/* Lisensi SSW = daftar TERTUTUP (20 bidang resmi). Dulu ia
                    `<input list=…>` dengan `<datalist>`: di ponsel datalist
                    hanya menampilkan beberapa baris sekaligus dan tidak bisa
                    dicari, sehingga pemilik melaporkan "ssw ternak juga gak
                    ada" padahal daftarnya ada di belakang. ComboSelect memberi
                    satu kotak yang bisa DIKETIK maupun DIPILIH, dan daftarnya
                    difilter saat mengetik — termasuk "ternak"/"畜産". */}
                {turunanBidangSsw.length < 1 && (
                  <ComboSelect label={t("cv.field_lisensi_ssw")} id="lisensi" value={cv.lisensi} pairs={SSW_BIDANG}
                    placeholder="ketik atau pilih"
                    onInput={(v) => handleManualEdit('lisensi', v)} onPick={(v) => handleManualEdit('lisensi', v)} />
                )}
                {/* PARITAS: Form Master punya lisensi SSW KEDUA (`lisensi2`) dan
                    kolom `no_coe`. Keduanya tidak ada di sini, jadi kandidat yang
                    punya dua bidang SSW kehilangan yang kedua — dan nilai itu
                    dulu juga tidak punya kolom sama sekali (migrasi 019
                    menambahkan `bidangssw2`). */}
                {turunanBidangSsw.length < 2 && (
                  <ComboSelect label={t("form.mf_ssw2")} id="lisensi2" value={cv.lisensi2} pairs={SSW_BIDANG}
                    placeholder="ketik atau pilih"
                    onInput={(v) => handleManualEdit('lisensi2', v)} onPick={(v) => handleManualEdit('lisensi2', v)} />
                )}
                {/* No. COE TIDAK diturunkan dari apa pun: ia nomor dokumen
                    (在留資格認定証明書), bukan nama bidang dan bukan hasil ujian.
                    Satu-satunya tempat mengisinya ya di sini. */}
                <Field label={t("form.mf_no_coe")} id="no_coe" value={cv.no_coe}
                  touched={touchedFields.has('no_coe')} onInput={(v) => handleManualEdit('no_coe', v)} />
              </div>
              {/* ── Bahasa & sertifikat tambahan (migrasi 022) ─────────────────
                  Dicetak KINKI (T37 学習期間, T39 学習状況, I4 第…課中, Q41 英語,
                  T41 その他外国語, I3 日本語力), Firma (L31 学習期間, D32 日本語能力)
                  dan JIPA baris 4-5 (その他資格). Yang punya daftar jawaban
                  memakai dropdown — nilai yang tidak ada di daftar membuat sel
                  form Jepang tidak sah. */}
              <div class="grid grid-cols-2 md:grid-cols-3 gap-1.5 p-1.5 bg-slate-800/50 rounded border border-slate-700 mb-2">
                <PairSelect label="Level Jepang (日本語力)" id="level_jepang" value={cv.level_jepang} pairs={LEVEL_BAHASA_JEPANG}
                  onChange={(v) => handleManualEdit('level_jepang', v)} />
                <ComboSelect label="Lama belajar (学習期間)" id="lama_belajar_jp" value={cv.lama_belajar_jp} pairs={LAMA_BELAJAR_JP}
                  placeholder="ketik atau pilih"
                  onInput={(v) => handleManualEdit('lama_belajar_jp', v)} onPick={(v) => handleManualEdit('lama_belajar_jp', v)} />
                <PairSelect label="Status belajar (学習状況)" id="status_belajar_jp" value={cv.status_belajar_jp} pairs={STATUS_BELAJAR_JP}
                  onChange={(v) => handleManualEdit('status_belajar_jp', v)} />
                <Field label="Bab sekarang (第…課)" id="bab_belajar_jp" value={cv.bab_belajar_jp} center type="number"
                  ph="25" hint="Angka bab Minna no Nihongo."
                  touched={touchedFields.has('bab_belajar_jp')} onInput={(v) => handleManualEdit('bab_belajar_jp', v)} />
                <PairSelect label="Bahasa Inggris (英語)" id="bhs_inggris" value={cv.bhs_inggris} pairs={LEVEL_INGGRIS}
                  onChange={(v) => handleManualEdit('bhs_inggris', v)} />
                <Field label="Bahasa lain (その他)" id="bahasa_lain" value={cv.bahasa_lain}
                  ph="Mandarin dasar"
                  touched={touchedFields.has('bahasa_lain')} onInput={(v) => handleManualEdit('bahasa_lain', v)} />
                {/* Dulu satu kotak teks "Sertifikat lain (他資格)" dengan
                    contoh "JLPT / JFT (2023)". Sekarang baris terstruktur:
                    ujian dari daftar + bulan/tahun lulus, ditambah kotak untuk
                    sertifikat yang tidak ada di daftar. Lihat `UjianRepeater`. */}
                <UjianRepeater value={cv.sertifikat_lain}
                  onChange={(v) => handleManualEdit('sertifikat_lain', v)} />
                {/* Umpan balik: kolom 日本語能力 / 点数 tidak lagi diketik, jadi
                    kandidat harus BISA MELIHAT apa yang akan tercetak. Tanpa ini
                    penggabungan terasa seperti data hilang. */}
                <TurunanSertifikasi text={cv.sertifikat_lain} />
                {/* 地域 — KINKI `J19`. Dulu ditaruh di seksi Identitas dan
                    menggantung sendirian di barisnya sendiri; tempatnya di sini,
                    bersama riwayat sekolah. */}
                <div class="col-span-2 md:col-span-3">
                  <ComboSelect label="Wilayah sekolah SMA/SMK (地域)" id="wilayah_sekolah" value={cv.wilayah_sekolah} pairs={PROVINSI}
                    placeholder="ketik atau pilih provinsi"
                    onInput={(v) => handleManualEdit('wilayah_sekolah', v)} onPick={(v) => handleManualEdit('wilayah_sekolah', v)} />
                </div>
              </div>
              {/* Dynamic rows, capped at the legacy maximum (EDU_MAX). The cap is
                  a property of the printed CV template: a sixth row would be
                  dropped at render time, so the form must not accept one. */}
              {eduList.map((edu, i) => (
                <RepeaterRow key={edu.id} index={i} label={t('ai_cv.row_pendidikan')}
                  removable={eduList.length > 1}
                  onRemove={() => editEdu(l => l.filter((_, j) => j !== i))}>
                  {/* SUSUNAN 2026-11-02 — HP dulu.
                      `grid-cols-2` tanpa breakpoint memaksa dua kolom di layar
                      360px, dan tiap `MonthYearField` sendiri sudah berisi DUA
                      <select> (bulan + tahun) — jadi satu sel bisa memuat dua
                      kontrol selebar ~75px. Itu keluhan "dijejalkan".
                      Sekarang: satu kolom di HP (tiap kontrol selebar layar),
                      dua kolom hanya dari `sm` ke atas.
                      Urutan juga diubah: PERIODE lebih dulu, karena rirekisho
                      membaca kronologi dan itu yang ingin dicek siswa. */}
                  <div class="grid grid-cols-1 gap-2 sm:grid-cols-2">
                    <MonthYearField label={t('ai_cv.row_masuk')} id={`ai-edu-masuk-${i}`} value={edu.masuk}
                      yearLabel={t('cv.field_year')} monthLabelText={t('cv.field_month')}
                      onChange={(v) => editEdu(l => l.map((r, j) => j === i ? { ...r, masuk: v } : r))} />
                    <MonthYearField label={t('ai_cv.row_lulus')} id={`ai-edu-lulus-${i}`} value={edu.lulus}
                      yearLabel={t('cv.field_year')} monthLabelText={t('cv.field_month')}
                      onChange={(v) => editEdu(l => l.map((r, j) => j === i ? { ...r, lulus: v } : r))} />
                    <RowSelect label={t('ai_cv.row_tingkat')} id={`ai-edu-tingkat-${i}`} value={edu.tingkat}
                      options={levelOptions(edu.tingkat)} labelOf={tingkatLabel}
                      onChange={(v) => editEdu(l => sortEduRows(l.map((r, j) => j === i ? { ...r, tingkat: v } : r)))} />
                    <Field label={t('ai_cv.row_sekolah')} id={`edu-sekolah-id-${i}`} value={edu.sekolah_id}
                      onInput={(v) => editEdu(l => l.map((r, j) => j === i ? { ...r, sekolah_id: v, status_sekolah: r.status_sekolah || (v.trim() ? (kouritsuSekolah(v) === '公立' ? 'NEGERI' : 'SWASTA') : '') } : r))} />
                    <Field label={t('ai_cv.row_sekolah_jp')} id={`edu-sekolah-jp-${i}`} value={edu.sekolah_jp} jp
                      onInput={(v) => editEdu(l => l.map((r, j) => j === i ? { ...r, sekolah_jp: v } : r))} />
                    {/* 地域 — kota sekolah (migrasi 056). Dropdown `wilayah_sekolah`
                        di atas hanya berisi PROVINSI (keluhan pemilik 2026-11-12:
                        *"dropdownnya provinsi semua yg alamat kota sekolah"*), jadi
                        kota ditanyakan PER BARIS di sini dan dicetak ke K20. */}
                    <ComboSelect label={t('ai_cv.row_kota')} id={`edu-kota-${i}`} value={edu.kota} pairs={KOTA}
                      placeholder="ketik atau pilih kota"
                      onInput={(v) => editEdu(l => l.map((r, j) => j === i ? { ...r, kota: v } : r))}
                      onPick={(v) => editEdu(l => l.map((r, j) => j === i ? { ...r, kota: v } : r))} />
                    {/* 国公私 — dicetak 公立/私立 di form Jepang. Terisi otomatis
                        dari nama sekolah, dan tetap bisa dikoreksi (sekolah negeri
                        yang namanya tidak berawalan SDN/SMPN/SMAN). */}
                    <RowSelect label={t('ai_cv.row_status_sekolah')} id={`ai-edu-status-${i}`}
                      value={edu.status_sekolah || ''} options={['', 'NEGERI', 'SWASTA']}
                      labelOf={(v) => (v === 'NEGERI' ? 'NEGERI（公立）' : v === 'SWASTA' ? 'SWASTA（私立）' : v)}
                      onChange={(v) => editEdu(l => l.map((r, j) => j === i ? { ...r, status_sekolah: v } : r))} />
                    {/* Jurusan memakai daftar resmi yang SAMA dengan CV Master
                        (MasterFullForm -> ManualSelect list JURUSAN), supaya kandidat
                        tidak mengetik bebas di satu form dan memilih di form lain —
                        itu persis drift yang DESIGN.md §5.5 larang. Dulu ini kotak
                        ketik tanpa daftar (keluhan pemilik 2026-10-13: "sama dengan
                        jurusan sekolah smk ke atas?"). Setiap entri sudah membawa
                        label jenjangnya sendiri ("TEKNIK MESIN — KULIAH D3/S1"),
                        jadi satu daftar tetap terbaca untuk SMK ke atas. */}
                    <ComboSelect label={t('ai_cv.row_jurusan')} id={`edu-jurusan-id-${i}`} value={edu.jurusan_id}
                      pairs={JURUSAN} placeholder={t('ai_cv.combo_hint')}
                      onInput={(v) => editEdu(l => l.map((r, j) => j === i ? { ...r, jurusan_id: v } : r))}
                      onPick={(v) => editEdu(l => l.map((r, j) => {
                        if (j !== i) return r;
                        // Sama seperti jabatan: entri daftar mengisi kolom kanji,
                        // teks bebas membiarkan apa yang sudah ada (jangan dihapus).
                        const jp = v ? jpOf(JURUSAN, v) : '';
                        return { ...r, jurusan_jp: jp || r.jurusan_jp };
                      }))} />
                    <Field label={t('ai_cv.row_jurusan_jp')} id={`edu-jurusan-jp-${i}`} value={edu.jurusan_jp} jp
                      onInput={(v) => editEdu(l => l.map((r, j) => j === i ? { ...r, jurusan_jp: v } : r))} />
                  </div>
                </RepeaterRow>
              ))}
              {eduList.length < EDU_MAX && (
                <button type="button" onClick={() => editEdu(l => [...l, newEduRow()])}
                  class="inline-flex items-center min-h-11 text-sky-400 text-[11px] font-bold mb-1">
                  <Icon name="plus" class="mr-1" />{t('ai_cv.row_tambah')}
                </button>
              )}
            </Section>
            <Section title={t("ai_cv.sec_pekerjaan")} icon="fa-briefcase" color="blue">
              {jobList.map((job, i) => (
                <RepeaterRow key={job.id} index={i} label={t('ai_cv.row_pekerjaan')}
                  removable={jobList.length > 1}
                  onRemove={() => editJob(l => l.filter((_, j) => j !== i))}>
                  {/* SUSUNAN 2026-11-02 — HP dulu, periode di paling atas.
                      `grid-cols-2` tanpa breakpoint memaksa dua kolom di layar
                      360px; dengan `MonthYearField` yang berisi dua <select>,
                      satu sel jadi ~75px per kontrol. Sekarang satu kolom di HP,
                      dua kolom dari `sm` ke atas.
                      Periode ditaruh PERTAMA karena rirekisho membaca kronologi
                      — itu yang paling sering salah dan paling ingin dicek.
                      Tiga kolom jarang dipakai (雇用形態/業種/備考) dilipat ke
                      <details> supaya tidak menjejalkan 10 kolom per pekerjaan. */}
                  <div class="grid grid-cols-1 gap-2 sm:grid-cols-2">
                    <MonthYearField label={t('ai_cv.row_masuk')} id={`ai-job-masuk-${i}`} value={job.masuk}
                      yearLabel={t('cv.field_year')} monthLabelText={t('cv.field_month')}
                      onChange={(v) => editJob(l => l.map((r, j) => j === i ? { ...r, masuk: v } : r))} />
                    <MonthYearField label={t('ai_cv.row_keluar')} id={`ai-job-keluar-${i}`} value={job.keluar}
                      yearLabel={t('cv.field_year')} monthLabelText={t('cv.field_month')}
                      currentLabel={t('ai_cv.row_masih_bekerja')}
                      onChange={(v) => editJob(l => l.map((r, j) => j === i ? { ...r, keluar: v } : r))} />
                    <Field label={t('ai_cv.row_perusahaan')} id={`job-perusahaan-id-${i}`} value={job.perusahaan_id}
                      hint="Tulis apa adanya, huruf Latin."
                      onInput={(v) => editJob(l => l.map((r, j) => j === i ? { ...r, perusahaan_id: v } : r))} />
                    <Field label={t('ai_cv.row_perusahaan_jp')} id={`job-perusahaan-jp-${i}`} value={job.perusahaan_jp} jp
                      hint="Nama perusahaan versi huruf Jepang — kosongkan kalau tidak tahu."
                      onInput={(v) => editJob(l => l.map((r, j) => j === i ? { ...r, perusahaan_jp: v } : r))} />
                    {/* 地域 — kota tempat kerja (migrasi 056), dicetak ke K27/K29/K31. */}
                    <ComboSelect label={t('ai_cv.row_kota')} id={`job-kota-${i}`} value={job.kota} pairs={KOTA}
                      placeholder="ketik atau pilih kota"
                      onInput={(v) => editJob(l => l.map((r, j) => j === i ? { ...r, kota: v } : r))}
                      onPick={(v) => editJob(l => l.map((r, j) => j === i ? { ...r, kota: v } : r))} />
                    <ComboSelect label={t('ai_cv.row_jabatan')} id={`job-jabatan-id-${i}`} value={job.jabatan_id}
                      pairs={PEKERJAAN} placeholder={t('ai_cv.combo_hint')}
                      hint="Pekerjaan Anda di sana (職種) — bukan nama perusahaannya."
                      onInput={(v) => editJob(l => l.map((r, j) => j === i ? { ...r, jabatan_id: v } : r))}
                      onPick={(v) => editJob(l => l.map((r, j) => {
                        if (j !== i) return r;
                        const jp = v ? jpOf(PEKERJAAN, v) : '';
                        // A hit fills the kanji from the registry; free text
                        // leaves whatever is there so the candidate can write it
                        // themselves. Never blank it — that would erase a
                        // translation on the next keystroke.
                        return { ...r, jabatan_jp: jp || r.jabatan_jp };
                      }))} />
                    <Field label={t('ai_cv.row_jabatan_jp')} id={`job-jabatan-jp-${i}`} value={job.jabatan_jp} jp
                      onInput={(v) => editJob(l => l.map((r, j) => j === i ? { ...r, jabatan_jp: v } : r))} />
                    <Field label={t('ai_cv.row_gaji')} id={`job-gaji-${i}`} value={job.gaji}
                      onInput={(v) => editJob(l => l.map((r, j) => j === i ? { ...r, gaji: v } : r))} />
                    {/* ── 雇用形態 / 業種 / 備考 / 退職理由 (migrasi 022/057) ──
                        DULU DILIPAT, SEKARANG TERBUKA (pemilik 2026-12-05):
                        *"kadang kan anak sering lupa pencet detail nya, bisa
                        gak auto kebuka saja."* Lipatan memang menghemat tinggi,
                        tetapi yang tersembunyi justru tiga kolom yang dicetak
                        ke form Jepang — dan siswa yang tidak pernah membukanya
                        mengira pekerjaannya sudah lengkap. Terbuka, satu
                        pekerjaan menjadi 10 kolom; itu diterima pemilik karena
                        yang hilang lebih mahal daripada yang dihemat.

                        ID tetap sama (`job-jenis-*` dst.) supaya payload dan
                        tes lama tidak putus. */}
                    <details open class="sm:col-span-2 rounded border border-slate-700/70 bg-slate-900/30 px-2 py-1.5">
                      <summary class="flex items-center min-h-11 cursor-pointer text-[11px] font-bold text-fg-muted">
                        Detail pekerjaan — status kerja, bidang industri, job desk, alasan berhenti
                      </summary>
                      <div class="grid grid-cols-1 gap-2 sm:grid-cols-2 mt-2">
                        <ComboSelect label="Status kerja (雇用形態)" id={`job-jenis-${i}`} value={job.jenis}
                          pairs={JENIS_KERJA_PAIRS} placeholder="ketik atau pilih"
                          hint="Karyawan tetap, kontrak, outsourcing, atau harian."
                          onInput={(v) => editJob(l => l.map((r, j) => j === i ? { ...r, jenis: v } : r))}
                          onPick={(v) => editJob(l => l.map((r, j) => j === i ? { ...r, jenis: v } : r))} />
                        {/* BIDANG PEKERJAAN (業種) — beda dari PROFESI (職種).
                            Profesi = apa yang dikerjakan ("PETANI", "WELDER");
                            bidang = industrinya ("PERTANIAN", "LOGAM & MESIN").
                            Dua dropdown terpisah supaya CV bisa mencetak
                            keduanya, seperti form KINKI (職種 di kolom N,
                            業種 di 備考). */}
                        <ComboSelect label="Bidang pekerjaan (業種)" id={`job-bidang-${i}`} value={job.bidang} pairs={BIDANG_KERJA}
                          placeholder="ketik atau pilih bidang"
                          hint="Industri perusahaannya, bukan jabatan Anda. Contoh: pabrik makanan → MAKANAN & MINUMAN; usaha rumahan → HOME INDUSTRI."
                          onInput={(v) => editJob(l => l.map((r, j) => j === i ? { ...r, bidang: v } : r))}
                          onPick={(v) => editJob(l => l.map((r, j) => j === i ? { ...r, bidang: v } : r))} />
                        {/* 備考 = kolom tempat KINKI/Firma menaruh uraian kerja.
                            Label "Catatan kerja" membuat siswa menulis hal lain
                            (mis. "lembur", "kontrak habis"); pemilik 2026-12-05:
                            *"catatan kerja harusnya detail job desk nya"*. */}
                        <Field label="Detail pekerjaan / job desk (備考)" id={`job-catatan-${i}`} value={job.catatan}
                          ph="mis. mengelas rangka, merakit komponen, memeriksa kualitas"
                          hint="Tulis tugas harian Anda — ini yang dibaca perusahaan Jepang."
                          onInput={(v) => editJob(l => l.map((r, j) => j === i ? { ...r, catatan: v } : r))} />
                        {/* 退職理由 — migrasi 057. Disimpan walau belum ada
                            template yang mencetaknya; pemilik 2026-11-12:
                            "bakal kepake, dulu ada CV model gitu". */}
                        <Field label={t('ai_cv.row_alasan')} id={`job-alasan-${i}`} value={job.alasan}
                          ph="mis. kontrak selesai, pindah domisili"
                          onInput={(v) => editJob(l => l.map((r, j) => j === i ? { ...r, alasan: v } : r))} />
                      </div>
                    </details>
                  </div>
                </RepeaterRow>
              ))}
              {jobList.length < JOB_MAX && (
                <button type="button" onClick={() => editJob(l => [...l, newJobRow()])}
                  class="inline-flex items-center min-h-11 text-sky-400 text-[11px] font-bold mb-1">
                  <Icon name="plus" class="mr-1" />{t('ai_cv.row_tambah')}
                </button>
              )}
            </Section>
            <Section title={t("ai_cv.sec_keluarga")} icon="fa-users" color="orange">
              {famList.map((fam, i) => (
                <RepeaterRow key={fam.id} index={i} label={t('ai_cv.row_keluarga')}
                  removable={famList.length > 1}
                  onRemove={() => editFam(l => l.filter((_, j) => j !== i))}>
                  <div class="grid grid-cols-1 gap-2 sm:grid-cols-2">
                    <PairSelect label={t('ai_cv.row_hubungan')} id={`fam-hubungan-${i}`} value={fam.hubungan_id}
                      pairs={HUBUNGAN_KELUARGA}
                      onChange={(v) => editFam(l => l.map((r, j) => {
                        if (j !== i) return r;
                        const jp = jpOf(HUBUNGAN_KELUARGA, v);
                        return { ...r, hubungan_id: v, hubungan_jp: jp || r.hubungan_jp };
                      }))} />
                    <Field label={t('ai_cv.row_nama')} id={`fam-nama-${i}`} value={fam.nama}
                      onInput={(v) => editFam(l => l.map((r, j) => j === i ? { ...r, nama: v } : r))} />
                    <Field label={t('ai_cv.row_katakana')} id={`fam-katakana-${i}`} value={fam.katakana} jp
                      onInput={(v) => editFam(l => l.map((r, j) => j === i ? { ...r, katakana: v } : r))} />
                    <Field label={t('form.mf_usia')} id={`fam-umur-${i}`} value={fam.umur} unit="thn"
                      onInput={(v) => editFam(l => l.map((r, j) => j === i ? { ...r, umur: v } : r))} />
                    <ComboSelect label={t('ai_cv.row_pekerjaan')} id={`fam-pekerjaan-id-${i}`} value={fam.pekerjaan_id}
                      pairs={PEKERJAAN} placeholder={t('ai_cv.combo_hint')}
                      onInput={(v) => editFam(l => l.map((r, j) => j === i ? { ...r, pekerjaan_id: v } : r))}
                      onPick={(v) => editFam(l => l.map((r, j) => {
                        if (j !== i) return r;
                        const jp = v ? jpOf(PEKERJAAN, v) : '';
                        return { ...r, pekerjaan_jp: jp || r.pekerjaan_jp };
                      }))} />
                    <Field label={t('ai_cv.row_gaji')} id={`fam-gaji-${i}`} value={fam.gaji}
                      onInput={(v) => editFam(l => l.map((r, j) => j === i ? { ...r, gaji: v } : r))} />
                    {/* ── 同居区分 / 電話 (migrasi 022) ────────────────────── */}
                    <ComboSelect label="Tinggal serumah? (同居)" id={`fam-tinggal-${i}`} value={fam.tinggal}
                      pairs={TINGGAL_PAIRS} placeholder="ketik atau pilih"
                      onInput={(v) => editFam(l => l.map((r, j) => j === i ? { ...r, tinggal: v } : r))}
                      onPick={(v) => editFam(l => l.map((r, j) => j === i ? { ...r, tinggal: v } : r))} />
                    <Field label="No. HP anggota (電話)" id={`fam-hp-${i}`} value={fam.hp}
                      onInput={(v) => editFam(l => l.map((r, j) => j === i ? { ...r, hp: v } : r))} />
                  </div>
                </RepeaterRow>
              ))}
              {famList.length < FAM_MAX && (
                <button type="button" onClick={() => editFam(l => [...l, newFamRow()])}
                  class="inline-flex items-center min-h-11 text-sky-400 text-[11px] font-bold mb-1">
                  <Icon name="plus" class="mr-1" />{t('ai_cv.row_tambah')}
                </button>
              )}
            </Section>
          </div>

          <Section title={t("ai_cv.sec_kenalan")} icon="fa-user-friends" color="pink">
            <div class="u-grid-auto u-grid-auto--dense gap-2">
              <Field label={t("cv.field_kenalan_nama_id")} id="kenalan_nama_id" value={cv.kenalan_nama_id}
                touched={touchedFields.has('kenalan_nama_id')} onInput={(v) => handleManualEdit('kenalan_nama_id', v)} />
              <Field label={t("cv.field_kenalan_nama_jp")} id="kenalan_nama_jp" value={cv.kenalan_nama_jp} jp
                touched={touchedFields.has('kenalan_nama_jp')} onInput={(v) => handleManualEdit('kenalan_nama_jp', v)} />
              {/* Relation and occupation are the two paired fields legacy kept
                  in sync (`KENALAN_PAIRS` / `PEKERJAAN_PAIRS`). Choosing the
                  Indonesian term fills the kanji automatically, which is the
                  only way the two columns stay consistent.

                  That sentence was NOT true until 2026-10-08: neither field was
                  registered in `PAIRED_FIELDS`, so `resolvePairEdit` had no
                  partner to fill and the kanji column was really being fed by a
                  second free-text box beside each dropdown. Both boxes are gone
                  (the dropdown shows `AYAH（父）` already), and the two entries
                  added to `PAIRED_FIELDS` are what now fill `hubungan_jp` /
                  `pekerjaan_jp` — so the payload still carries both halves for
                  the rirekisho. */}
              <PairSelect label={t("cv.field_kenalan_hub_id")} id="kenalan_hub_id" value={cv.kenalan_hub_id}
                pairs={HUBUNGAN_KELUARGA}
                touched={touchedFields.has('kenalan_hub_id')}
                onChange={(v) => handlePairEdit('kenalan_hub_id', v)} />
              <PairSelect label={t("cv.field_kenalan_kerja_id")} id="kenalan_kerja_id" value={cv.kenalan_kerja_id}
                pairs={PEKERJAAN}
                touched={touchedFields.has('kenalan_kerja_id')}
                onChange={(v) => handlePairEdit('kenalan_kerja_id', v)} />
              <Field label={t("cv.field_kenalan_usia")} id="kenalan_usia" value={cv.kenalan_usia} unit="thn"
                touched={touchedFields.has('kenalan_usia')} onInput={(v) => handleManualEdit('kenalan_usia', v)} />
              {/* `col-span-full` (= `grid-column: 1 / -1`) rather than
                  `col-span-2 md:col-span-4`. MEASURED (2026-09-25): the auto-fit
                  grid resolved to `192px 192px 0px 0px` at 768 and the
                  `md:col-span-4` child forced a 0px IMPLICIT track — so
                  #ai_kenalan_hub_id/#ai_kenalan_hub_jp landed in it and rendered
                  10x27. `-1` means "the last explicit line", so it can never
                  exceed the track count and never creates an implicit track,
                  while still spanning the full row at every width (it spans the
                  3 explicit tracks at 1280 and all 5 at 1920). */}
              <div class="col-span-full mt-1 grid grid-cols-2 gap-2">
                <Field label={t("cv.field_kenalan_alamat_id")} id="kenalan_alamat_id" value={cv.kenalan_alamat_id}
                  touched={touchedFields.has('kenalan_alamat_id')} onInput={(v) => handleManualEdit('kenalan_alamat_id', v)} />
                <Field label={t("cv.field_kenalan_alamat_jp")} id="kenalan_alamat_jp" value={cv.kenalan_alamat_jp} jp
                  touched={touchedFields.has('kenalan_alamat_jp')} onInput={(v) => handleManualEdit('kenalan_alamat_jp', v)} />
                {/* 在留資格(在留期間) — JIPA `J43` (migrasi 022). Dropdown karena
                    isinya berulang; teks bebas tetap bisa diketik. */}
                <div class="col-span-full">
                  <ComboSelect label="Status tinggal di Jepang (在留資格)" id="kenalan_status" value={cv.kenalan_status} pairs={STATUS_TINGGAL_JP}
                    placeholder="ketik atau pilih, mis. 技能実習2号 (2024-2027)"
                    onInput={(v) => handleManualEdit('kenalan_status', v)} onPick={(v) => handleManualEdit('kenalan_status', v)} />
                </div>
              </div>
            </div>
            {/* The occupation suggestion list that stood here is gone. It
                existed to feed two plain text inputs via `list=`, and both are
                now ComboSelects that carry their own list — so nothing pointed
                at it. The test that forbids an unreferenced suggestion list is
                what caught this, rather than a reviewer noticing a dead node.
                (Written without repeating the tag shape: that test scans this
                file as TEXT, so a tag spelled out inside a comment reads as a
                live element to it.) */}
          </Section>

          {/* DUA kolom tetap, bukan `u-grid-auto--cards`.
              Isinya 10 slot (4 di sini + 6 di blok berikutnya). Dengan auto-fit
              15rem, panel form menghasilkan 2 kolom di jendela sempit dan 3 di
              jendela lebar — dan 10 tidak habis dibagi 3, jadi selalu ada sel
              kosong yang posisinya berpindah mengikuti lebar jendela (itulah
              lubang di samping "Sertifikat SSW" yang dilaporkan pemilik).
              Dua kolom: 4 slot = 2 baris penuh, 6 slot = 3 baris penuh, di
              lebar berapa pun. Efek sampingnya juga lebih baik — di 3 kolom
              kartu hanya ~253 px dan teks "No file chosen" terpotong. */}
          <div class="grid grid-cols-1 sm:grid-cols-2 gap-3 mb-3">
            <UploadRow type="foto" label={t("cv.upload_foto")} icon="fa-camera" color="sky" accept="image/*" status={docStatus['foto']} preview={docPreview.foto} onPreview={() => setPreviewDoc({ type: 'foto', title: t('cv.upload_foto') })} onUpload={handleDocUpload} />
            <UploadRow type="jft" label={t("cv.upload_jft")} icon="fa-file-pdf" color="amber" accept=".pdf" status={docStatus['jft']} preview={docPreview.jft} onPreview={() => setPreviewDoc({ type: 'jft', title: t('cv.upload_jft') })} onUpload={handleDocUpload} />
            <UploadRow type="ssw" label={t("cv.upload_ssw")} icon="fa-file-signature" color="emerald" accept=".pdf" status={docStatus['ssw']} preview={docPreview.ssw} onPreview={() => setPreviewDoc({ type: 'ssw', title: t('cv.upload_ssw') })} onUpload={handleDocUpload} />
            {/* SIM A — mengisi sel kosong di samping "Sertifikat SSW".
                Kandidat sudah mengetik NOMOR SIM di seksi Identitas; yang belum
                ada tempatnya adalah SCAN-nya, padahal agensi memintanya saat
                pemberkasan. Diletakkan tepat setelah SSW supaya grid 2 kolom
                genap (9 slot -> 10) dan tidak menyisakan lubang. */}
            <UploadRow type="sim" label={t('cv.upload_sim')} icon="fa-id-card" color="amber" accept=".pdf,image/*" status={docStatus.sim} preview={docPreview.sim} onPreview={() => setPreviewDoc({ type: 'sim', title: t('cv.upload_sim') })} onUpload={handleDocUpload} />
          </div>
          <div class="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {/* PARITY ai_form.html:325-370 — enam dokumen ini (KTP, KK, dan
                keempat ijazah) menerima `.pdf,image/*`; keempat baris ijazah
                sempat di-port sebagai `.pdf` saja, jadi scan/foto ijazah tidak
                bisa diunggah sama sekali. Bug yang sama sudah diperbaiki di CV
                Master (§4.1 #3) — ini sisa yang terlewat di form AI. */}
            <UploadRow type="ktp" label={t("cv.upload_ktp")} icon="fa-id-card" color="rose" accept=".pdf,image/*" status={docStatus['ktp']} preview={docPreview.ktp} onPreview={() => setPreviewDoc({ type: 'ktp', title: t('cv.upload_ktp') })} onUpload={handleDocUpload} />
            <UploadRow type="kk" label={t("cv.upload_kk")} icon="fa-users" color="orange" accept=".pdf,image/*" status={docStatus['kk']} preview={docPreview.kk} onPreview={() => setPreviewDoc({ type: 'kk', title: t('cv.upload_kk') })} onUpload={handleDocUpload} />
            <UploadRow type="ijazahSd" label={t("cv.upload_ijazah_sd")} icon="fa-graduation-cap" color="violet" accept=".pdf,image/*" status={docStatus['ijazahSd']} preview={docPreview.ijazahSd} onPreview={() => setPreviewDoc({ type: 'ijazahSd', title: t('cv.upload_ijazah_sd') })} onUpload={handleDocUpload} />
            <UploadRow type="ijazahSmp" label={t("cv.upload_ijazah_smp")} icon="fa-graduation-cap" color="sky" accept=".pdf,image/*" status={docStatus['ijazahSmp']} preview={docPreview.ijazahSmp} onPreview={() => setPreviewDoc({ type: 'ijazahSmp', title: t('cv.upload_ijazah_smp') })} onUpload={handleDocUpload} />
            <UploadRow type="ijazahSma" label={t("cv.upload_ijazah_sma")} icon="fa-graduation-cap" color="teal" accept=".pdf,image/*" status={docStatus['ijazahSma']} preview={docPreview.ijazahSma} onPreview={() => setPreviewDoc({ type: 'ijazahSma', title: t('cv.upload_ijazah_sma') })} onUpload={handleDocUpload} />
            <UploadRow type="univ" label={t("cv.upload_ijazah_univ")} icon="fa-university" color="indigo" accept=".pdf,image/*" status={docStatus['univ']} preview={docPreview.univ} onPreview={() => setPreviewDoc({ type: 'univ', title: t('cv.upload_ijazah_univ') })} onUpload={handleDocUpload} />
          </div>
        </div>
      </div>
      {previewDoc && docPreview[previewDoc.type] && (
        <DocumentPreviewModal
          url={docPreview[previewDoc.type].url}
          mime={docPreview[previewDoc.type].mime}
          title={previewDoc.title}
          onClose={() => setPreviewDoc(null)}
        />
      )}
    </div>
  );
}

/* === Sub-components === */

function Section({ title, icon, color, borderLeft, children }: {
  title: string; icon: string; color: string; borderLeft?: boolean; children: preact.ComponentChildren;
}) {
  return (
    <div class={`min-w-0 bg-slate-900/40 border border-slate-800 rounded-lg p-2.5 md:p-3 mb-3 shadow ${borderLeft ? 'border-l-2 border-l-purple-500' : ''}`}>
      {/* Judul seksi memakai metrik `.section-title` yang sama dengan CV Master
          supaya kedua form terasa satu keluarga (legacy pun begitu:
          `class="section-title text-purple-400"`). Kelasnya dipisah karena
          `.section-title` mengunci warna ke accent-sky — ia unlayered, jadi
          warna itu akan mengalahkan utility warna per-seksi di bawah. */}
      <h2 class={`section-title-accent ${SECTION_COLORS[color] || 'text-slate-400'}`}>
        <Icon name={icon} class="mr-1" /> {title}
      </h2>
      {children}
    </div>
  );
}

/**
 * One repeatable row on a dynamic CV section.
 *
 * Extracted so the three sections (education / work / family) share the delete
 * affordance and the dashed-row look instead of each spelling its own. Legacy
 * rendered these with string-built HTML (`renderEditableArray`), which is why
 * its own docs list "no role attributes / no focus management" among the
 * defects — building the rows as components means the controls are real
 * elements with real labels.
 */
function RepeaterRow({ index, label, onRemove, removable, children }: {
  index: number; label: string; onRemove: () => void; removable: boolean;
  children: preact.ComponentChildren;
}) {
  return (
    <div class="p-2 rounded-lg mb-2 bg-slate-800/40 border border-dashed border-slate-600">
      <div class="flex justify-between items-center mb-2">
        <span class="text-[11px] font-bold text-fg-muted">{label} #{index + 1}</span>
        {removable && (
          <button type="button" onClick={onRemove}
            /* `-my-2` + `min-h-11`: sasaran sentuh 44 px tanpa menambah tinggi
               baris. Sebelumnya tombol ini 70×18 px — lolos secara visual, gagal
               di jari, dan yang salah tekan menghapus baris riwayat. */
            class="inline-flex items-center justify-end min-h-11 min-w-11 -my-2 px-1 text-rose-400 text-[11px] font-bold hover:text-rose-300"
            aria-label={`${label} ${index + 1}: ${t('button.delete')}`}>
            <Icon name="trash" class="mr-1" />{t('button.delete')}
          </button>
        )}
      </div>
      {children}
    </div>
  );
}

/** A labelled `<select>` for the dynamic rows (school level, year, month).
 *
 * `labels` menerjemahkan NILAI ke teks yang ditampilkan. Dipakai jenjang
 * sekolah & status sekolah: nilainya tetap `SD`/`NEGERI` (kolom + renderer
 * membacanya), tetapi yang dibaca kandidat adalah `SD（小学校）`. */
function RowSelect({ label, id, value, options, labelOf, onChange }: {
  label: string; id: string; value: string; options: string[];
  labelOf?: (v: string) => string; onChange: (v: string) => void;
}) {
  return (
    <div>
      <label class="block text-[11px] text-[#e2e8f0] mb-0.5" for={id}>{label}</label>
      <select id={id} value={value} onChange={(e) => onChange((e.target as HTMLSelectElement).value)}
        class="input-micro w-full bg-slate-800 border border-slate-600 rounded p-1 text-[12px] text-white">
        {options.map(o => <option key={o} value={o}>{o ? (labelOf ? labelOf(o) : o) : '\u2014'}</option>)}
      </select>
    </div>
  );
}

/**
 * Month + year for a school or employment period.
 *
 * Two controls rather than one `<input type="month">`, and that is the whole
 * point of the component. Legacy used the native month input, which SILENTLY
 * DISCARDS a value it cannot parse — and most stored periods are a bare year
 * ("2021"), because that is all the old form ever asked for. Opening one of
 * those in a month input shows nothing, so saving it writes nothing back: the
 * year disappears with no error anywhere.
 *
 * Splitting the value lets a year-only period be *displayed* as a year, which
 * is what it is, and keeps `joinPeriod` able to return it unchanged. The month
 * stays genuinely optional — no default is invented
 * (see cvPeriod.ts for why that is the property under test).
 *
 * The year is a `<select>`, not a text input: the `masuk`/`lulus` fields feed
 * the CV's chronology, and free-text years were the original cause of a work
 * history that sorted into the wrong order (legacy `ai_form.ts:369-377`).
 */
function MonthYearField({ label, id, value, yearLabel, monthLabelText, onChange, currentLabel }: {
  label: string; id: string; value: string;
  yearLabel: string; monthLabelText: string;
  /**
   * Label untuk pilihan "masih berjalan" (在職中). Kalau diberikan, kontrol ini
   * mendapat kotak centang yang menulis sentinel `PERIODE_SEKARANG`.
   *
   * KENAPA ADA: sentinel-nya sudah ada sejak awal (`cvPeriod.ts`, warisan
   * `job_now_N` legacy) dan sudah dibaca renderer, tetapi TIDAK ADA satu pun
   * kontrol yang bisa menulisnya — jadi kandidat yang masih bekerja tidak punya
   * cara menyatakannya, dan CV-nya mencetak tanggal keluar kosong. Pemilik,
   * 2026-11-13: "在職中 untuk riwayat kerja gak ada pilihannya ya".
   *
   * Hanya diberikan pada tanggal KELUAR; tanggal masuk tidak pernah "sekarang".
   */
  currentLabel?: string;
  onChange: (stored: string) => void;
}) {
  const { year: yearStored, month } = splitPeriod(value);
  /* Sentinel dibaca sebagai "sekarang", bukan sebagai tahun: menampilkannya di
     kotak tahun akan memunculkan opsi literal `SEKARANG` di dropdown. */
  const current = isCurrent(value);
  const year = current ? '' : yearStored;
  /**
   * A month the candidate picked while there is no usable year to attach it
   * to, and `joinPeriod('', '02')` is `''` — so without this the candidate's
   * choice is silently thrown away and the year they pick a moment later
   * arrives with the month already forgotten. Remembering it here makes the
   * two controls order-independent, which matters because "month, then year"
   * is the order the fields are laid out in.
   *
   * The held pick is keyed to the value it was made against, so it is pending
   * state, not stored state: it never reaches `onChange` until a year exists,
   * so a half-filled period is never written to the payload.
   *
   * ⚠ This used to be `useState('')` and only engaged when the year was
   * EMPTY. A year holding "05 MEI" (the AI extraction writes month names into
   * the year column) is not empty, so `emit()` called `onChange` with an
   * unchanged value, cleared the pending month, and the select snapped back to
   * "—" on every pick — the owner's "dropdownnya gak bisa di pakai". The test
   * for "usable" is now `isRealYear`, not "truthy".
   */
  // The pick is stored WITH the value it belongs to, so a new stored value
  // (draft load, AI fill, the other control committing) invalidates it without
  // an effect. An effect keyed on `value` did this before and was worse: its
  // first flush landed AFTER a quick pick and wiped the choice — the exact
  // "snaps back" symptom this whole block exists to remove.
  const [held, setHeld] = useState<{ v: string; m: string } | null>(null);
  const liveMonth = held && held.v === value ? held.m : month;
  const isRealYear = (y: string) => /^\d{4}$/.test(y.trim());

  const emitMonth = (m: string) => {
    if (!isRealYear(year)) { setHeld({ v: value, m }); return; } // hold it until there is a year
    setHeld(null);
    onChange(joinPeriod(year, m));
  };

  const emitYear = (y: string) => {
    // Clearing the year clears the period, as the empty option implies.
    if (!y) { setHeld(null); onChange(''); return; }
    if (!isRealYear(y)) { setHeld({ v: value, m: liveMonth }); return; }
    setHeld(null);
    onChange(joinPeriod(y, liveMonth));
  };
  return (
    <div>
      <span class="block text-[11px] text-[#e2e8f0] mb-0.5">{label}</span>
      <div class="flex gap-1">
        <select id={`${id}-month`} aria-label={monthLabelText} disabled={current}
          value={liveMonth} onChange={(e) => emitMonth((e.target as HTMLSelectElement).value)}
          class="input-micro flex-1 min-w-0 bg-slate-800 border border-slate-600 rounded p-1 text-[12px] text-white disabled:opacity-50">
          {monthOptions().map(m => <option key={m} value={m}>{m ? monthLabel(m) : '\u2014'}</option>)}
        </select>
        <select id={`${id}-year`} aria-label={yearLabel} disabled={current}
          value={year} onChange={(e) => emitYear((e.target as HTMLSelectElement).value)}
          class="input-micro flex-1 min-w-0 bg-slate-800 border border-slate-600 rounded p-1 text-[12px] text-white disabled:opacity-50">
          {yearOptions(year).map(y => <option key={y} value={y}>{y || '\u2014'}</option>)}
        </select>
      </div>
      {currentLabel && (
        /* Lantai 44 px: DESIGN.md §5.1. `onChange` langsung menulis sentinel,
           bukan lewat `joinPeriod` — sentinel bukan tanggal, dan `joinPeriod`
           sengaja menolak menempelkan bulan padanya. */
        <label class="mt-1 inline-flex items-center gap-2 min-h-11 text-[11px] text-[#e2e8f0]">
          <input type="checkbox" checked={current} class="h-4 w-4 accent-sky-500"
            onChange={(e) => { setHeld(null); onChange((e.target as HTMLInputElement).checked ? PERIODE_SEKARANG : ''); }} />
          {currentLabel}
        </label>
      )}
    </div>
  );
}

/**
 * One labelled control on the CV.
 *
 * `readonly` is NOT the default any more. Legacy `enableManualPreview()`
 * (`ai_form.ts:438-459`) removed `readonly` from every input and textarea at
 * init, so the candidate could always correct what the AI had written — the
 * header label "Edit manual aktif" was true. The port left every field locked,
 * which meant an AI mistranslation could not be fixed by the person who knows
 * the answer. Locking is now opt-in via `readonly`, and it is used only for
 * values the candidate must not touch (nothing, currently).
 *
 * `touched` marks a field the candidate edited by hand. Legacy painted those
 * `border-sky-400`; the point is that a human correction must stay visibly
 * distinguishable from an AI guess when the two disagree.
 */
function Field({ label, id, value, readonly, center, jp, span, spanMd, unit, type, mode, list, ph, hint, onInput, touched, action }: {
  label: string; id: string; value: string; readonly?: boolean; center?: boolean;
  jp?: boolean; span?: number; spanMd?: number; unit?: Unit; type?: string; list?: string;
  /**
   * Papan ketik yang muncul di telepon (`inputmode`).
   *
   * Nomor WA dan KTP berisi 12–16 digit; dengan papan ketik huruf kandidat
   * harus menekan tombol "123" dulu untuk SETIAP kolom, dan di Android
   * tombol itu berpindah posisi antar papan ketik. `inputmode` mengubah
   * papannya tanpa mengubah `type`, jadi peran aksesibilitasnya tetap
   * `textbox` — `type="number"` akan mengubahnya jadi `spinbutton` dan
   * mematahkan kueri `getByRole('textbox')` yang sudah ada.
   */
  mode?: 'tel' | 'numeric' | 'decimal';
  /** Petunjuk penulisan: contoh isi yang diharapkan (muncul di dalam kotak). */
  ph?: string;
  /** Petunjuk tambahan di bawah kotak — untuk aturan yang tidak muat di `ph`. */
  hint?: string;
  /**
   * Aksi kecil di kanan baris petunjuk (mis. "Sinkronkan dari alamat").
   *
   * Diletakkan di baris petunjuk, BUKAN di dalam kotak: `Field` ini dipakai
   * ratusan kali, dan tombol yang mengambang di atas input akan menutupi
   * nilai yang sedang dibaca.
   */
  action?: { label: string; onClick: () => void; busy?: boolean };
  onInput?: (value: string) => void; touched?: boolean;
}) {
  // `span` = porsi di grid `md` (5 track). Di ponsel grid-nya 2 track, jadi
  // porsi 2 DAN 3 sama-sama berarti "selebar baris". `col-span-3` di grid 2
  // track BUKAN no-op: ia membuat track implisit KETIGA yang lebarnya
  // mengikuti isi, sehingga barisnya melewati tepi panel dan memunculkan
  // gulir mendatar di dalam kotak form — terukur pada `alamat`/`alamat_jp`,
  // yang satu-satunya kolom ber-`span={3}` di form ini.
  const spanClass = span && span > 1 ? 'col-span-2' : '';
  const mdSpanClass = spanMd === 3 ? 'md:col-span-3' : spanMd === 2 ? 'md:col-span-2' : spanMd === 1 ? 'md:col-span-1' : '';
  const domId = `ai_${id}`;
  return (
    <div class={`${spanClass} ${mdSpanClass}`}>
      <label class="block text-[11px] text-[#e2e8f0] mb-0.5" for={domId}>
        {label}
        {/* Penanda sisi JEPANG. Sebelum ini dua kolom bersebelahan memakai
            label yang SAMA — "Tempat Lahir" dan "Tempat Lahir" — dan yang kiri
            Latin, yang kanan kanji. Di layar lebar bedanya terbaca dari warna
            nilai; di telepon dua kotak identik bersebelahan hanya terlihat
            seperti isian ganda. `aria-hidden` supaya nama aksesibel kolomnya
            tidak berubah (label ini dipakai `getByLabelText`). */}
        {jp && <span aria-hidden="true" class="ml-1 text-[10px] font-bold text-fg-subtle">·JP</span>}
      </label>
      <div class="relative">
        <input id={domId} type={type || 'text'} value={value} readonly={readonly} list={list}
          inputmode={mode}
          placeholder={ph || ''}
          onInput={onInput ? (e) => onInput((e.target as HTMLInputElement).value) : undefined}
          class={`input-micro w-full bg-slate-800 border ${touched ? 'border-sky-400' : 'border-slate-600'} rounded p-1 text-[12px] placeholder:text-slate-500 placeholder:text-[10px] ${center ? 'text-center' : ''} ${unit ? 'pr-7' : ''} ${jp ? 'text-pink-300 font-bold' : 'text-white'}`} />
        {unit && (
          <span class="absolute right-2 top-1/2 -translate-y-1/2 text-[11px] text-fg-subtle pointer-events-none">{unit}</span>
        )}
      </div>
      {(hint || action) && (
        <div class="mt-0.5 flex items-start gap-2">
          {hint && <p class="text-[11px] md:text-[10px] leading-tight text-slate-500">{hint}</p>}
          {action && (
            <button type="button" onClick={action.onClick} disabled={action.busy}
              data-testid={`aksi-${id}`}
              class="ml-auto shrink-0 whitespace-nowrap inline-flex items-center justify-center min-h-11 -my-2 text-[12px] md:text-[10px] font-bold text-sky-400 hover:text-sky-300 disabled:opacity-50">
              {action.busy ? 'Menyinkronkan…' : action.label}
            </button>
          )}
        </div>
      )}
    </div>
  );
}

/**
 * A paired ID↔JP field, rendered as a real `<select>`.
 *
 * Legacy built these at runtime (`enableStaticPairSelects`, `ai_form.ts:475-515`)
 * by replacing the `<input readonly>` in the DOM. Doing it declaratively means
 * the control exists in the source, so it can be tested and cannot silently
 * fail to attach.
 *
 * The label shows both halves — `MENIKAH（既婚）` — because a candidate who only
 * reads Indonesian still needs to recognise the kanji the employer will see.
 * The stored value is always the ID half; `onChange` receives it and the pair
 * registry fills the JP column.
 */
function PairSelect({ label, id, value, pairs, span, spanMd, onChange, touched, testId }: {
  label: string; id: string; value: string; pairs: Opsi[]; span?: number; spanMd?: number;
  onChange: (value: string) => void; touched?: boolean; testId?: string;
}) {
  // `span` = porsi di grid `md` (5 track). Di ponsel grid-nya 2 track, jadi
  // porsi 2 DAN 3 sama-sama berarti "selebar baris". `col-span-3` di grid 2
  // track BUKAN no-op: ia membuat track implisit KETIGA yang lebarnya
  // mengikuti isi, sehingga barisnya melewati tepi panel dan memunculkan
  // gulir mendatar di dalam kotak form — terukur pada `alamat`/`alamat_jp`,
  // yang satu-satunya kolom ber-`span={3}` di form ini.
  const spanClass = span && span > 1 ? 'col-span-2' : '';
  const mdSpanClass = spanMd === 3 ? 'md:col-span-3' : spanMd === 2 ? 'md:col-span-2' : spanMd === 1 ? 'md:col-span-1' : '';
  // A value the registry does not know (typed by an older AI, or free text from
  // a previous session) is kept as its own option rather than silently dropped.
  // Legacy did the same, and dropping it would erase stored data on first edit.
  const known = pairs.some(([v]) => v === value);
  const domId = `ai_${id}`;
  return (
    <div class={`${spanClass} ${mdSpanClass}`}>
      <label class="block text-[11px] text-[#e2e8f0] mb-0.5" for={domId}>{label}</label>
      <select id={domId} data-testid={testId}
        value={value}
        onChange={(e) => onChange((e.target as HTMLSelectElement).value)}
        class={`input-micro w-full bg-slate-800 border ${touched ? 'border-sky-400' : 'border-slate-600'} rounded p-1 text-[12px] text-white`}>
        <option value="">{'\u2014'}</option>
        {pairs.map(([v, l]) => <option key={v} value={v}>{pairDisplay(v, l)}</option>)}
        {!known && value && <option value={value}>{value}</option>}
      </select>
    </div>
  );
}

/**
 * Type-to-filter input with an auto-appearing suggestion list.
 *
 * The owner asked for this shape explicitly — "jgn dropdown bikin model ketikan
 * bila ada auto milih dropdown tersebut" — and it is the right control for the
 * occupation lists specifically, because a plain `<select>` over 100 entries is
 * unusable on a phone while a plain text input loses the pairing: the CV has an
 * ID column and a kanji column, and if the candidate types free text nothing can
 * fill the second one.
 *
 * So the behaviour is chosen per keystroke:
 *
 *   - text matches a list entry exactly → that entry is selected, and the
 *     caller receives it through `onPick`, so the JP column is filled from the
 *     registry (`jpOf`) rather than being left for the candidate to hand-write.
 *   - text does not match anything → it is kept verbatim and `onPick('')`
 *     fires, which marks the JP half manual. A candidate whose job is not on the
 *     list is never blocked, and never silently loses what they typed.
 *
 * Suggestions appear on focus and filter as they type. Keyboard: ArrowUp/Down
 * move, Enter accepts, Escape closes the list without clearing the text.
 *
 * `role="combobox"` + `aria-expanded` + `aria-autocomplete="list"` are not
 * decoration: a screen reader that is told this is a plain text box will not
 * announce that a list of 100 options is available underneath it.
 */
function ComboSelect({ label, id, value, pairs, placeholder, hint, onInput, onPick, span, spanMd }: {
  label: string; id: string; value: string; pairs: Opsi[]; placeholder?: string;
  /** Penjelasan singkat di bawah kotak — dipakai saat dua kolom mirip (職種 vs 業種). */
  hint?: string;
  onInput: (text: string) => void; onPick: (value: string) => void;
  span?: number; spanMd?: number;
}) {
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(-1);
  /**
   * Teks yang DIKETIK pengguna di sesi buka ini, `null` selama belum mengetik.
   *
   * Daftar TIDAK boleh disaring oleh ISI MEDAN: medan yang sudah berisi nilai
   * (draf kandidat) dulu hanya menampilkan SATU baris — nilainya sendiri —
   * sehingga terbaca sebagai "tidak ada pilihan" dan kandidat merasa harus
   * mengetik lebih dulu. Terukur 2026-10-13 di Chromium: medan berisi
   * "OPERATOR PRODUKSI" -> 1 baris; dikosongkan -> 100 baris.
   */
  const [query, setQuery] = useState<string | null>(null);
  const wrapRef = useRef<HTMLDivElement>(null);
  const listRef = useRef<HTMLUListElement>(null);
  /**
   * Which edge the list is anchored to.
   *
   * The list is now wider than its input (see the note on the <ul>), so on the
   * RIGHTMOST column it can cross the panel's right edge: measured at a 1280
   * viewport the list ended at x=1286, i.e. 6px past the edge, and the rounded
   * border was cut. `right-0` is not a blanket fix — the LEFTMOST column would
   * then stick out past the LEFT edge by far more (~174px), which is worse.
   * So: keep `left-0` as the default and only flip when the measured box would
   * actually overflow. `useLayoutEffect` runs before paint, so the list never
   * flashes in the wrong place.
   */
  const [flip, setFlip] = useState(false);
  // `span` = porsi di grid `md` (5 track). Di ponsel grid-nya 2 track, jadi
  // porsi 2 DAN 3 sama-sama berarti "selebar baris". `col-span-3` di grid 2
  // track BUKAN no-op: ia membuat track implisit KETIGA yang lebarnya
  // mengikuti isi, sehingga barisnya melewati tepi panel dan memunculkan
  // gulir mendatar di dalam kotak form — terukur pada `alamat`/`alamat_jp`,
  // yang satu-satunya kolom ber-`span={3}` di form ini.
  const spanClass = span && span > 1 ? 'col-span-2' : '';
  const mdSpanClass = spanMd === 3 ? 'md:col-span-3' : spanMd === 2 ? 'md:col-span-2' : spanMd === 1 ? 'md:col-span-1' : '';
  const domId = `ai_${id}`;
  const listId = `${domId}-list`;

  const typed = (query ?? '').trim();
  const q = typed.toLowerCase();
  // Filter on BOTH halves: a candidate who knows the job by its Japanese name
  // should find it too, and legacy's manual box was kanji-agnostic.
  const matches = typed
    ? pairs.filter(([v, l]) => v.toLowerCase().includes(q) || labelJp(l).includes(typed))
    : pairs;
  // NO CAP. `shown` is every match, deliberately.
  //
  // A `slice(0, 50)` used to sit here. `PEKERJAAN` holds 100 entries, so with no
  // query typed the dropdown rendered 50 and the other 50 could NOT be reached
  // by scrolling — only by guessing a query. Nothing was gained by it: the <ul>
  // is already a scroll container (`max-h-48 overflow-auto`), and 100 <li> is
  // trivial to render. Worse, it was invisible: the CV Master form
  // (`MasterFullForm.tsx`, ManualSelect) shows the same registry in full, so the
  // same candidate saw 100 occupations in one form and half of them in the
  // other, with no hint that the list had been cut.
  //
  // If a cap is ever reintroduced it must be justified by a measurement — not
  // chosen as a round number — because every entry dropped here is an option a
  // candidate can no longer see.
  const shown = matches;

  // Close on outside click. Not merely cosmetic: without it the list floats over
  // the next row's controls and swallows the click that was meant for them.
  useEffect(() => {
    if (!open) return;
    const onDocDown = (e: MouseEvent) => {
      if (!wrapRef.current?.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener('mousedown', onDocDown);
    return () => document.removeEventListener('mousedown', onDocDown);
  }, [open]);

  // Flip the list to the input's right edge only when it would cross the
  // viewport. Runs before paint, so the list never flashes in the wrong place.
  //
  // Depends on `open` only, deliberately: while the list stays open it can only
  // get NARROWER (typing filters it), so a list that already fits cannot start
  // overflowing. Adding `value` here would be an unused dependency.
  useLayoutEffect(() => {
    if (!open) { setFlip(false); return; }
    const el = listRef.current;
    if (!el) return;
    const over = el.getBoundingClientRect().right > document.documentElement.clientWidth - 4;
    setFlip(f => (f === over ? f : over));
  }, [open]);

  const choose = (v: string) => {
    onInput(v); onPick(v); setOpen(false); setActive(-1);
  };

  /**
   * Membuka daftar karena KLIK/FOKUS — bukan karena mengetik.
   *
   * Saat daftar memang belum terbuka, penyaring direset dan kursor diparkir
   * pada nilai yang sedang terpasang (kalau ada), supaya seluruh daftar
   * terlihat dan posisi nilai sekarang tetap terbaca. Saat daftar SUDAH
   * terbuka (mis. klik kedua untuk memindah kursor) penyaring dibiarkan,
   * supaya teks yang sudah diketik tidak mengubah isi daftar.
   */
  const openList = () => {
    if (!open) {
      setQuery(null);
      setActive(pairs.findIndex(([v]) => v === (value || '').trim()));
    }
    setOpen(true);
  };

  const onKeyDown = (e: KeyboardEvent) => {
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault();
      setOpen(true);
      setActive(a => {
        const next = e.key === 'ArrowDown' ? a + 1 : a - 1;
        if (next < -1) return shown.length - 1;
        if (next >= shown.length) return -1;
        return next;
      });
      return;
    }
    if (e.key === 'Enter' && open && active >= 0 && shown[active]) { e.preventDefault(); choose(shown[active][0]); return; }
    if (e.key === 'Escape') { setOpen(false); setActive(-1); }
  };

  return (
    <div class={`${spanClass} ${mdSpanClass}`} ref={wrapRef}>
      <label class="block text-[11px] text-[#e2e8f0] mb-0.5" for={domId}>{label}</label>
      <div class="relative">
        <input id={domId} type="text" value={value} placeholder={placeholder}
          autocomplete="off" role="combobox" aria-expanded={open} aria-controls={listId}
          aria-autocomplete="list" aria-activedescendant={active >= 0 ? `${listId}-${active}` : undefined}
          onInput={(e) => {
            const text = (e.target as HTMLInputElement).value;
            onInput(text);
            // An exact hit resolves the pair immediately (it fills the kanji
            // column from the registry). A MISS must NOT report anything.
            //
            // ⚠ This used to call `onPick('')` on every non-matching keystroke.
            // That is a no-op for `jabatan` (whose onPick only writes the JP
            // column), but it is destructive for every field whose onInput and
            // onPick write the SAME key — `visa`, `olahraga`, `job.jenis`,
            // `fam.tinggal`, `lama_belajar_jp`. There, each keystroke set the
            // field to the typed text and then immediately cleared it back to
            // '', so the box could not be typed into at all: the owner's
            // "ketik atau pilih" field that only accepted a pick. Measured
            // 2026-10-30 — see the ComboSelect test in AiCvForm.test.tsx.
            const hit = pairs.find(([v]) => v === text.trim());
            if (hit) onPick(hit[0]);
            setQuery(text);
            setOpen(true); setActive(-1);
          }}
          onFocus={openList}
          onClick={openList}
          onKeyDown={onKeyDown}
          class="input-micro w-full bg-slate-800 border border-slate-600 rounded p-1 text-[12px] text-white" />
        {open && (
          /* MEASURED 2026-09-26: `left-0 right-0` made the list exactly as wide
             as the INPUT, and the input is one cell of a `grid-cols-2` inside a
             section that is itself one track of the 3-column
             `u-grid-auto--cards` — 97px at a 1280 viewport (245px section →
             201px inner grid → 96.5px cell). With `white-space: normal` every
             bilingual label wrapped to 2–3 lines: "OPERATOR PRODUKSI（工場作業員）"
             rendered 58px tall instead of ~20px, so the list read as garbled and
             looked different from CV Master's native <select>, which shows one
             line per option. Fix: size the list to its content (`w-max`) but
             never below the input (`min-w-full`), cap it so it cannot push a
             horizontal scrollbar into `u-scroll-area` (`max-w-[min(90vw,22rem)]`),
             and stop the wrapping. The cap is measured, not guessed — 22rem is
             the longest label plus padding. */
          <ul id={listId} ref={listRef} class={`absolute z-20 ${flip ? 'right-0' : 'left-0'} min-w-full w-max max-w-[min(90vw,22rem)] mt-0.5 max-h-48 overflow-auto bg-slate-800 border border-slate-600 rounded shadow-lg`}>
            {shown.length === 0 && (
              <li class="px-2 py-1 text-[11px] text-slate-400">{t('ai_cv.combo_manual')}</li>
            )}
            {shown.map(([v, l], idx) => (
              <li key={v} id={`${listId}-${idx}`}
                onMouseDown={(e) => { e.preventDefault(); choose(v); }}
                class={`px-2 py-1 text-[11px] whitespace-nowrap cursor-pointer ${idx === active ? 'bg-sky-600 text-white' : 'text-slate-200 hover:bg-slate-700'}`}>
                {pairDisplay(v, l)}
              </li>
            ))}
          </ul>
        )}
      </div>
      {hint && <p class="text-[11px] md:text-[10px] leading-tight text-slate-500 mt-0.5">{hint}</p>}
    </div>
  );
}

/* ══════════════════════════════════════════════════════════════════════════
   UJIAN & TANGGAL LULUS (JFT / JLPT / SSW / …)
   ══════════════════════════════════════════════════════════════════════════

   Pemilik 2026-10-30: *"tolong masukkan dropdown semua prometric ujian yg bisa
   di indo id-jp nya beserta kasih tgl lulus nya tahun bulan lulus jft ssw
   dsb"*.

   Kenapa baris terstruktur, bukan satu kotak teks: tanggal lulus adalah data
   yang dibaca sisi Jepang (資格の合格年月), dan teks bebas "JFT lulus 2024"
   tidak bisa diurutkan, disaring, atau dicetak ke kolom tanggal. `UJIAN_JP`
   (`lib/opsi-form.ts`) memuat ujian yang memang punya pusat uji di Indonesia —
   JFT-Basic dan seluruh 技能測定試験 SSW lewat CBT Prometric, JLPT lewat ujian
   kertas — ditambah bidang SSW yang diturunkan dari `SSW_BIDANG`, jadi menambah
   satu bidang di sana langsung menambah ujiannya di sini.

   Penyimpanan: `master_database_candidate.sertifikat_lain` (他資格). Kolom ini
   sudah dicetak JIPA/Firma/rirekisho, jadi tidak perlu migrasi baru — tetapi
   ia hanya teks, sehingga baris ujian ditulis dalam format yang bisa dibaca
   BALIK oleh form ini:

       JFT-BASIC（国際交流基金日本語基礎テスト） — lulus 2024-03 (nilai 120)
       簿記3級 (2023)                        ← baris lain dipertahankan apa adanya

   Baris yang tidak cocok pola itu TIDAK dihapus: ia masuk kotak "sertifikat
   lain" di bawah dan disusun ulang sesudah baris ujian. Itu penting karena
   kolom yang sama sudah dipakai sebelum fitur ini ada. */

interface UjianRow { id: number; nama: string; lulus: string; nilai: string }

const newUjianRow = (): UjianRow => ({ id: nextRowId(), nama: '', lulus: '', nilai: '' });

const UJIAN_MAX = 6;

/** Satu baris ujian → satu baris teks yang tercetak di CV. */
function ujianLine(r: UjianRow): string {
  const exam = UJIAN_JP.find(([v]) => v === r.nama);
  const nama = exam ? pairDisplay(exam[0], exam[1]) : r.nama.trim();
  if (!nama) return '';
  const lulus = r.lulus ? ` — lulus ${r.lulus}` : '';
  const nilai = r.nilai.trim() ? ` (nilai ${r.nilai.trim()})` : '';
  return `${nama}${lulus}${nilai}`;
}

/** Balik dari teks tersimpan ke baris. Baris asing dikembalikan di `sisa`. */
const UJIAN_RE = /^(.+?)\s+—\s+lulus\s+(\d{4})-(\d{2})(?:\s+\(nilai\s+([^)]*)\))?\s*$/;

export function parseUjian(text: string): { rows: UjianRow[]; sisa: string } {
  const rows: UjianRow[] = [];
  const sisa: string[] = [];
  for (const raw of String(text || '').split(/\r?\n/)) {
    const line = raw.trim();
    if (!line) continue;
    const m = UJIAN_RE.exec(line);
    if (!m) {
      /* Baris TANPA tanggal. `ujianLine` hanya menambahkan "— lulus YYYY-MM"
         kalau tanggalnya ada, jadi ujian yang sudah dipilih tetapi tanggalnya
         belum diisi menghasilkan baris telanjang, dengan atau tanpa akhiran
         "(nilai …)". Dulu baris itu jatuh ke `sisa` dan barisnya HILANG saat
         form dibuka ulang — ujian yang sudah dipilih berubah jadi teks bebas di
         kotak 他資格, dan kolom 日本語能力/点数 tidak pernah terisi.
         Sekarang nama ujian yang dikenal dikenali kembali sebagai baris. */
      const akhiranNilai = /\s*\(nilai\s+([^)]*)\)\s*$/.exec(line);
      const tanpaNilai = akhiranNilai ? line.slice(0, akhiranNilai.index).trim() : line;
      const telanjang = UJIAN_JP.find(([v, l]) => pairDisplay(v, l) === tanpaNilai || v === tanpaNilai);
      if (telanjang) {
        rows.push({ id: nextRowId(), nama: telanjang[0], lulus: '', nilai: (akhiranNilai?.[1] ?? '').trim() });
        continue;
      }
      sisa.push(line);
      continue;
    }
    const display = m[1].trim();
    const hit = UJIAN_JP.find(([v, l]) => pairDisplay(v, l) === display);
    rows.push({ id: nextRowId(), nama: hit ? hit[0] : display, lulus: `${m[2]}-${m[3]}`, nilai: m[4] ?? '' });
  }
  return { rows, sisa: sisa.join('\n') };
}

function composeUjian(rows: UjianRow[], sisa: string): string {
  const lines = rows.map(ujianLine).filter(Boolean);
  if (sisa.trim()) lines.push(sisa.trim());
  return lines.join('\n');
}

/**
 * Turunkan kolom `bahasa` (日本語能力) dan `jft` (点数) dari baris ujian.
 *
 * KENAPA ADA
 *   Form ini dulu meminta hal yang SAMA dua kali: "Bhs Jepang" + "Nilai" di
 *   baris atas, lalu "Jenis ujian: JFT-BASIC A2" + "Nilai/skor" di repeater
 *   Ujian. Keluhan pemilik 2026-11-03: *"ini kok kembar kembar sih bikin 1 saja
 *   tapi yg lengkap"*. Dua kotak untuk satu fakta juga berarti dua kesempatan
 *   mengisi berbeda — dan template membaca KOLOM, jadi yang menang adalah yang
 *   terakhir ditulis, bukan yang benar.
 *
 *   Sekarang satu tempat mengisi: repeater ujian. Kolom `bahasa`/`jft` tetap
 *   ADA dan tetap ditulis (template membacanya), tetapi nilainya DITURUNKAN —
 *   bukan diketik lagi.
 *
 * KAPAN TIDAK MENURUNKAN
 *   Kalau tidak ada baris ujian bahasa (mis. kandidat hanya punya ujian SSW),
 *   hasilnya kosong dan pemanggil memakai nilai lama apa adanya. Menurunkan
 *   kosong lalu menimpanya akan MENGHAPUS data yang sudah benar.
 */
function deriveSertifikasi(text: string): { bahasa: string; nilai: string } {
  const { rows } = parseUjian(text);
  const bahasaSah = new Set(UJIAN_BAHASA.map(([v]) => v));
  const hit = rows.find((r) => bahasaSah.has(r.nama));
  if (!hit) return { bahasa: '', nilai: '' };
  return { bahasa: hit.nama.trim(), nilai: hit.nilai.trim() };
}

/**
 * Turunkan bidang SSW (在留資格) dari baris ujian SSW.
 *
 * KENAPA ADA — keluhan pemilik 2026-11-07: *"bukannya redundan ini 2x … yg
 * bawah lengkap malah ada tgl lulus nya, sedang atas cuma explicit"*. Bidang SSW
 * memang diminta DUA kali: sebagai "Lisensi/SSW" di kotak atas, dan sebagai
 * jenis ujian "SSW LIVESTOCK" di repeater bawah. Yang bawah lebih lengkap —
 * ada 合格年月 dan skor — jadi yang bawah yang jadi SUMBER; kotak atas hanya
 * muncul kalau kandidat tidak punya baris ujian SSW.
 *
 * KENAPA KOTAK MANUAL TIDAK DIHAPUS TOTAL: lulusan 技能実習 dengan bidang yang
 * sama DIBEBASKAN dari uji keterampilan, jadi ada orang yang benar-benar punya
 * 在留資格 tanpa baris ujian. Menghapus kotaknya akan membuat bidang mereka
 * mustahil diisi, dan sel 在留資格 / 希望職種 di template tercetak kosong.
 *
 * Pemetaannya satu arah dan tidak menebak: nama ujian dibentuk `SSW <bidang>`
 * oleh `UJIAN_SSW`, dan hanya nilai yang PERSIS ada di `SSW_BIDANG` yang
 * diterima. Yang tidak dikenal diabaikan, bukan dipotong asal.
 */
export function deriveBidangSsw(text: string): string[] {
  const { rows } = parseUjian(text);
  const sah = new Set(SSW_BIDANG.map(([v]) => v));
  return rows
    .map((r) => r.nama.trim())
    .filter((n) => n.startsWith('SSW '))
    .map((n) => n.slice('SSW '.length).trim())
    .filter((n) => sah.has(n));
}

/**
 * Repeater ujian. Nilainya SATU string (`sertifikat_lain`), jadi komponen ini
 * menyimpan baris hasil uraian dan menulis ulang seluruh string pada tiap
 * perubahan. `last` mencegah efek di bawah menimpa baris yang sedang diketik:
 * efek hanya jalan kalau `value` berubah dari LUAR (draf dimuat, AI mengisi),
 * bukan karena tulisan komponen ini sendiri.
 */
function UjianRepeater({ value, onChange }: { value: string; onChange: (text: string) => void }) {
  const [rows, setRows] = useState<UjianRow[]>(() => {
    const p = parseUjian(value);
    return p.rows.length ? p.rows : [newUjianRow()];
  });
  const [sisa, setSisa] = useState(() => parseUjian(value).sisa);
  const last = useRef(value);

  useEffect(() => {
    if (value === last.current) return;
    const p = parseUjian(value);
    setRows(p.rows.length ? p.rows : [newUjianRow()]);
    setSisa(p.sisa);
    last.current = value;
  }, [value]);

  const commit = (next: UjianRow[], nextSisa: string) => {
    setRows(next);
    setSisa(nextSisa);
    const text = composeUjian(next, nextSisa);
    last.current = text;
    onChange(text);
  };
  const patch = (i: number, part: Partial<UjianRow>) =>
    commit(rows.map((r, j) => (j === i ? { ...r, ...part } : r)), sisa);

  return (
    <div class="col-span-2 md:col-span-3">
      <div class="text-[11px] text-[#e2e8f0] mb-1">
        Ujian &amp; tanggal lulus (資格・合格年月)
      </div>
      <div class="text-[10px] text-slate-400 mb-1.5">
        JFT-Basic dan ujian keterampilan SSW dilaksanakan CBT Prometric di Indonesia; JLPT ujian kertas.
        Pilih ujiannya, lalu isi bulan &amp; tahun lulus.
      </div>
      {rows.map((r, i) => (
        <RepeaterRow key={r.id} index={i} label="Ujian"
          removable={rows.length > 1}
          onRemove={() => commit(rows.filter((_, j) => j !== i), sisa)}>
          <div class="grid grid-cols-2 gap-2">
            <div class="col-span-2">
              <ComboSelect label="Jenis ujian" id={`ujian-nama-${i}`} value={r.nama} pairs={UJIAN_JP}
                placeholder="ketik atau pilih (mis. JFT, JLPT N4, SSW)"
                onInput={(v) => patch(i, { nama: v })} onPick={(v) => patch(i, { nama: v })} />
            </div>
            <MonthYearField label="Lulus (合格)" id={`ai-ujian-lulus-${i}`} value={r.lulus}
              yearLabel={t('cv.field_year')} monthLabelText={t('cv.field_month')}
              onChange={(v) => patch(i, { lulus: v })} />
            <Field label="Nilai / skor" id={`ujian-nilai-${i}`} value={r.nilai}
              ph="mis. 120/180"
              onInput={(v) => patch(i, { nilai: v })} />
          </div>
        </RepeaterRow>
      ))}
      {rows.length < UJIAN_MAX && (
        /* Label sendiri, BUKAN `ai_cv.row_tambah`: seksi ini dirender SEBELUM
           seksi pendidikan, jadi tombol berlabel sama akan menjadi elemen
           pertama yang dicari tes form (`getAllByText('ai_cv.row_tambah')[0]`)
           dan tes itu lalu menambah baris UJIAN, bukan baris sekolah. */
        <button type="button" onClick={() => commit([...rows, newUjianRow()], sisa)}
          class="inline-flex items-center min-h-11 text-sky-400 text-[11px] font-bold mb-1">
          <Icon name="plus" class="mr-1" />{t('ai_cv.row_tambah_ujian')}
        </button>
      )}
      <div class="mt-1">
        <label class="block text-[11px] text-[#e2e8f0] mb-0.5" for="ai_sertifikat_lain_sisa">
          Sertifikat lain di luar daftar (他資格)
        </label>
        <p class="text-[11px] text-fg-subtle leading-tight mb-1">
          Satu sertifikat per baris. Teks di sini disimpan bersama baris ujian di atas — tidak ada yang hilang.
        </p>
        <textarea id="ai_sertifikat_lain_sisa" rows={2} value={sisa}
          onInput={(e) => commit(rows, (e.target as HTMLTextAreaElement).value)}
          class="input-micro w-full bg-slate-800 border border-slate-600 rounded p-1 text-[12px] text-white resize-y"
          placeholder="mis. 簿記3級 (2023), 調理師 (2022)" />
      </div>
    </div>
  );
}

/**
 * Umpan balik untuk kolom yang kini DITURUNKAN (日本語能力 / 点数).
 *
 * Tanpa ini penggabungan terasa seperti data hilang: dua kotak yang dulu terlihat
 * sekarang lenyap dari layar, padahal kolomnya masih dicetak di CV. Komponen ini
 * menunjukkan nilai yang akan masuk ke sana, dan menghilang sendiri kalau tidak
 * ada ujian bahasa di daftar (supaya tidak mencetak baris kosong).
 */
function TurunanSertifikasi({ text }: { text: string }) {
  const d = deriveSertifikasi(text);
  if (!d.bahasa) return null;
  return (
    <p class="text-[11px] text-fg-subtle leading-tight mt-1">
      Otomatis mengisi kolom CV — 日本語能力: <b class="text-sky-300">{d.bahasa}</b>
      {d.nilai ? <> · 点数: <b class="text-sky-300">{d.nilai}</b></> : null}
      {' '}— tidak perlu diketik dua kali.
    </p>
  );
}

/*
 * There used to be a `JpField` here — a free-text input for the kanji half of a
 * paired column (gender/agama/status/kenalan relation/kenalan occupation).
 *
 * It was removed on 2026-10-08, by the owner's request: the dropdown already
 * prints both halves (`MENIKAH（既婚）`, `AYAH（父）`), so the second box asked the
 * same question twice and only added noise. It also invited the exact defect the
 * pair registry exists to prevent — a hand-typed kanji disagreeing with the
 * Indonesian value it belongs to.
 *
 * Both halves still reach the database: `PairSelect` reports the ID half and
 * `resolvePairEdit` writes the JP column from the registry, so the rirekisho
 * keeps its kanji column. Do not reintroduce a JP input for a field whose ID
 * half is a `PairSelect`.
 */

/**
 * Status + nomor dalam satu baris (legacy ai_form.html:150-151).
 *
 * Paritas: legacy `enableSimPasporConditional()` menyembunyikan kolom nomor saat
 * status `TIDAK ADA`, dan menurunkan status dari ada/tidaknya nomor tersimpan.
 *
 * Satu perbedaan yang DISENGAJA: legacy men-default status ke `TIDAK ADA` saat
 * data masih kosong, lalu `syncSimPasporVisibility()` MENGOSONGKAN nomor yang
 * baru dimuat — nomor paspor/SIM kandidat yang sudah tersimpan hilang tanpa
 * peringatan, dan ikut tersimpan kosong. Di sini status kosong dibiarkan kosong
 * ("—"), nomor tidak pernah dihapus diam-diam, dan `TIDAK ADA` hanya
 * mengosongkan nomor bila kandidat/admin memang memilihnya.
 */
function StatusNumber({ label, statusLabel, status, value, statusKey, valueKey, ph, basis, span, spanMd, onChange }: {
  label: string; statusLabel: string; status: string; value: string;
  statusKey: string; valueKey: string; ph: string; basis: string; span?: number; spanMd?: number;
  onChange: (field: string, value: string) => void;
}) {
  // Status tersimpan menang; kalau belum ada, turunkan dari ada/tidaknya nomor.
  const shown = status || (value ? 'ADA' : '');
  const numberHidden = shown === 'TIDAK ADA';
  // `span` untuk grid 2 kolom di ponsel, `spanMd` untuk grid 5 kolom di md.
  // Dipisah karena `col-span-3` TANPA prefiks akan memaksa kolom ketiga di
  // grid 2 kolom — yaitu baris yang melebar keluar layar di ponsel.
  const spanClass = span === 2 ? 'col-span-2' : '';
  const mdSpanClass = spanMd === 3 ? 'md:col-span-3' : spanMd === 2 ? 'md:col-span-2' : '';
  // Dibangun per-render, bukan di module scope: t() membaca langStore saat
  // dipanggil, jadi array module-level akan membeku di bahasa saat import.
  const options = [
    { value: '', label: '\u2014' },
    { value: 'ADA', label: t('form.mf_status_ada') },
    { value: 'TIDAK ADA', label: t('form.mf_status_tidak_ada') },
  ];
  return (
    <div class={`${spanClass} ${mdSpanClass}`}>
      <label class="block text-[11px] text-[#e2e8f0] mb-0.5" for={`ai_${statusKey}`}>{label}</label>
      <div class="flex gap-1">
        <select id={`ai_${statusKey}`} value={shown} aria-label={statusLabel}
          onChange={(e) => {
            const next = (e.target as HTMLSelectElement).value;
            onChange(statusKey, next);
            if (next === 'TIDAK ADA') onChange(valueKey, '');
          }}
          class="input-micro bg-slate-800 border border-slate-600 rounded p-1 text-[12px] text-white"
          style={{ flex: numberHidden ? '1 1 100%' : `0 0 ${basis}` }}>
          {options.map(o => <option key={o.value} value={o.value}>{o.label}</option>)}
        </select>
        {!numberHidden && (
          <input id={`ai_${valueKey}`} type="text" value={value} placeholder={ph}
            onInput={(e) => onChange(valueKey, (e.target as HTMLInputElement).value)}
            class="input-micro bg-slate-800 border border-slate-600 rounded p-1 text-[12px] text-white"
            style={{ flex: '1 1 auto', minWidth: 0 }} />
        )}
      </div>
    </div>
  );
}

/** FIXED: TextAreaPair now reads from cv state + writes via onChange */
/** Potong teks panjang untuk label <option> — daftar tetap terbaca. */
function ringkasTeks(teks: string, maks = 82): string {
  const t = String(teks ?? '').trim();
  return t.length > maks ? `${t.slice(0, maks - 1).trimEnd()}…` : t;
}

/**
 * Tambahkan satu butir ke isi kotak, tanpa menduplikasi.
 *
 * Dipakai daftar 特技: kandidat memilih beberapa keahlian, dan memilih yang
 * sama dua kali tidak boleh menghasilkan "MENGELAS, MENGELAS". Pemisahnya
 * berbeda per sisi (koma untuk Indonesia, 、 untuk Jepang) karena teks Jepang
 * yang tercetak di form tidak boleh membawa koma Latin.
 */
function tambahKe(lama: string, baru: string, pisah: string): string {
  const isi = String(lama ?? '').trim();
  if (!isi) return baru;
  if (isi.toLowerCase().includes(baru.toLowerCase())) return lama;
  return isi.replace(/[,\u3001\s]+$/, '') + pisah + baru;
}

function TextAreaPair({ label, groupLabel, helper, idId, idJp, valueId, valueJp, onChange, saran, saranTambah }: {
  label?: string; groupLabel?: string; helper?: string; idId: string; idJp: string; valueId: string; valueJp: string;
  onChange: (field: string, value: string) => void;
  /**
   * Daftar pilihan yang MENGISI kotak, bukan mengikat nilainya (2026-12-05).
   * Kandidat boleh memilih contoh lalu menyunting, atau tidak menyentuh daftar
   * sama sekali dan menulis sendiri — dua jalan, satu hasil: teks bebas.
   */
  saran?: SaranJawaban[];
  /** `true` = pilihan DITAMBAHKAN (daftar 特技); `false` = mengganti isi (esai). */
  saranTambah?: boolean;
}) {
  /* groupLabel names BOTH textareas: a for= can only ever name one of them, which
     is why the medical blocks use this instead of a bare <label>.
     <fieldset>+<legend> rather than role="group"+aria-labelledby, because the name
     then comes from the DOM structure itself — there is no id that can drift out
     from under it, and `for=` can never name two controls. The resets are load-
     bearing: a raw fieldset draws a border, pads, and sizes to min-content, which
     breaks the 2-column grid inside it. */
  const fields = (
    <>
      {label && <label class="block text-[11px] text-[#e2e8f0] mb-0.5" for={`ai_${idId}`}>{label}</label>}
      {/* PARITY ai_form.html:202-213 — paragraf petunjuk di antara label dan
          field. Legacy memakai `text-[11px] italic`; di sini `text-fg-subtle`
          supaya benar di kedua tema tanpa perlu shim, dan tanpa italic supaya
          teks Jepangnya tetap tegak dan terbaca. */}
      {helper && <p class="text-[11px] text-fg-subtle leading-tight mb-1">{helper}</p>}
      {saran && saran.length > 0 && (
        /* value="" SELALU: ini menu aksi, bukan kolom yang menyimpan pilihan.
           Kalau select-nya "memegang" nilai, kotak akan terlihat terikat pada
           satu contoh padahal isinya sudah disunting kandidat. Direset setiap
           kali dipakai supaya contoh yang sama bisa dipilih lagi (mis. dua
           keahlian dari daftar yang sama) — `change` tidak berbunyi kalau
           nilainya tidak berubah. */
        <select value="" id={`ai_saran_${idId}`} data-testid={`saran-${idId}`}
          aria-label={`${saranTambah ? 'Tambah keahlian dari daftar' : 'Contoh jawaban'} — ${label || groupLabel || idId}`}
          onChange={(e) => {
            const el = e.target as HTMLSelectElement;
            const i = Number(el.value);
            el.value = '';
            const dipilih = saran?.[i];
            if (!dipilih) return;
            const [idBaru, jpBaru] = dipilih;
            if (!saranTambah) { onChange(idId, idBaru); onChange(idJp, jpBaru); return; }
            onChange(idId, tambahKe(valueId, idBaru, ', '));
            onChange(idJp, tambahKe(valueJp, jpBaru, '、'));
          }}
          class="input-micro w-full mb-1 bg-slate-900 border border-slate-600 rounded p-1 text-[11px] text-sky-300">
          <option value="">
            {saranTambah ? '+ Tambah dari daftar keahlian…' : 'Pilih contoh jawaban — isi kotak diganti, lalu sunting…'}
          </option>
          {saran.map(([id, jp], i) => (
            <option value={i}>{saranTambah ? `${jp} — ${ringkasTeks(id)}` : ringkasTeks(id)}</option>
          ))}
        </select>
      )}
      <div class="grid grid-cols-2 gap-2">
        <textarea id={`ai_${idId}`} value={valueId} rows={2}
          onInput={(e) => onChange(idId, (e.target as HTMLTextAreaElement).value)}
          class="input-micro w-full bg-slate-800 border border-slate-600 rounded p-1 text-[12px] text-white resize-none" placeholder={t("ui.ph_id")} />
        <textarea id={`ai_${idJp}`} value={valueJp} rows={2}
          onInput={(e) => onChange(idJp, (e.target as HTMLTextAreaElement).value)}
          class="input-micro w-full bg-slate-800 border border-slate-600 rounded p-1 text-[12px] text-purple-300 font-bold resize-none" placeholder={t("ui.ph_jp")} />
      </div>
    </>
  );
  if (!groupLabel) return <div>{fields}</div>;
  return (
    <fieldset class="border-0 p-0 m-0 min-w-0">
      <legend class="block text-[11px] text-[#e2e8f0] mb-0.5 p-0">{groupLabel}</legend>
      {fields}
    </fieldset>
  );
}

/**
 * "Ya / tidak" + catatan, untuk ketiga riwayat medis (alergi, penyakit berat,
 * kecelakaan).
 *
 * KENAPA SATU KOMPONEN. Sebelumnya ketiganya adalah dua textarea bebas, jadi
 * jawaban yang paling sering — "tidak ada" — harus DIKETIK, dan yang mengetik
 * "tidak" / "-" / "TIDAK ADA ALERG" menghasilkan tiga ejaan berbeda di form
 * cetak. Pemilik 2026-11-13 menunjukkan kotak yang masih berisi "TIDAK ADA"
 * dan "なし" dan meminta pola yang sama untuk penyakit & kecelakaan.
 *
 * NILAI YANG DISIMPAN (tanpa kolom baru, tanpa migrasi):
 *   tidak → sisi Indonesia `TIDAK ADA`, sisi Jepang `なし`
 *   ya    → sisi Jepang `有り` sebagai penanda, lalu ditimpa catatan kandidat
 * Status DITURUNKAN dari nilai itu, bukan disimpan sebagai state — draf yang
 * dimuat atau AI yang mengisi tidak boleh membuat dropdown bilang "ya"
 * sementara catatannya kosong.
 */
function statusYaTidak(valueId: string, valueJp: string): '' | 'YA' | 'TIDAK' {
  const jp = valueJp.trim();
  if (valueId.trim().toUpperCase() === 'TIDAK ADA' || jp === 'なし') return 'TIDAK';
  return jp === '有り' || valueId.trim() || jp ? 'YA' : '';
}

function RiwayatYaTidak({ label, detailLabel, statusId, idId, idJp, valueId, valueJp, onChange }: {
  label: string; detailLabel: string; statusId: string; idId: string; idJp: string;
  valueId: string; valueJp: string; onChange: (field: string, value: string) => void;
}) {
  const status = statusYaTidak(valueId, valueJp);
  return (
    <>
      <PairSelect label={label} id={statusId} value={status} pairs={YA_TIDAK_PAIRS}
        onChange={(v) => {
          if (v === 'TIDAK') { onChange(idId, 'TIDAK ADA'); onChange(idJp, 'なし'); }
          else if (v === 'YA') { onChange(idId, ''); onChange(idJp, '有り'); }
          else { onChange(idId, ''); onChange(idJp, ''); }
        }} />
      {status === 'YA' && (
        /* `有り` adalah penanda yang tersimpan, bukan isi kotak: menampilkannya
           membuat kandidat mengira sudah menulis sesuatu. Kotak mulai kosong dan
           apa pun yang diketik menggantikan penandanya. */
        <TextAreaPair groupLabel={detailLabel} idId={idId} idJp={idJp}
          valueId={valueId} valueJp={valueJp.trim() === '有り' ? '' : valueJp} onChange={onChange} />
      )}
    </>
  );
}


function UploadRow({ type, label, icon, color, accept, status, preview, onPreview, onUpload }: {
  type: string; label: string; icon: string; color: UploadColor; accept: string; status?: string;
  preview?: DocPreview; onPreview?: () => void; onUpload?: (type: string, file: File | null) => void;
}) {
  const c = UPLOAD_COLORS[color];
  // A blob URL has no extension, so the MIME the picker reported is the only
  // way to know an image from a PDF before the file is uploaded.
  const isImage = !!preview && (preview.mime.startsWith('image/') || /\.(jpe?g|png|webp|gif|avif)(\?|#|$)/i.test(preview.url));
  const ext = (preview?.name.split('.').pop() || 'FILE').toUpperCase().slice(0, 4);
  return (
    <div class="bg-slate-900/60 border border-slate-700 p-3 rounded-lg shadow flex items-center gap-3">
      <div class={`w-10 h-10 rounded ${c.tile} flex items-center justify-center text-white text-lg flex-shrink-0`}>
        <Icon name={icon} />
      </div>
      <div class="flex-1 overflow-hidden">
        <div class="flex items-center gap-2">
          <label class={`block text-xs font-bold ${c.label} mb-0.5`} for={`ai_doc_${type}`}>{label}</label>
          {status && <span class="text-[11px] text-emerald-400 font-medium"><Icon name="check" class="mr-0.5" />{status}</span>}
        </div>
        {/* MEASURED (2026-09-25, /ai-cv at 768/1280): the native file control's
            own box was 21.5px tall — under WCAG 2.5.8 AA's 24px — at all nine
            document slots. min-h-11 lifts the target to the 44px floor without
            touching the `file:` button metrics. */}
        <input id={`ai_doc_${type}`} type="file" accept={accept}
          onChange={(e) => { const f = (e.target as HTMLInputElement).files?.[0] || null; onUpload?.(type, f); }}
          class="w-full min-h-11 text-[11px] text-slate-400 file:mr-2 file:py-1 file:px-2 file:rounded file:border-0 file:bg-slate-800 file:text-white cursor-pointer" />
      </div>
      {/* Thumbnail + pratinjau di dalam app (permintaan pemilik 2026-10-21).
          PARITY ai_form.html:299 hanya menampilkan pratinjau FOTO; sekarang
          SETIAP slot yang sudah berisi berkas menampilkan thumbnail (gambar)
          atau badge jenis berkas (PDF), dan klik membuka modal pratinjau yang
          sama dengan yang dipakai panel admin — bukan tab baru, bukan unduh.
          `thumbUrl` meminta ukuran yang benar-benar digambar (Cloudinary/
          Supabase), jadi thumbnail tidak menarik file aslinya. */}
      {preview && (
        <button type="button" onClick={onPreview}
          title={`${t('ui.preview')}: ${preview.name || label}`}
          aria-label={`${t('ui.preview')}: ${label}`}
          class="shrink-0 min-w-11 min-h-11 rounded border border-slate-600 bg-black/40 overflow-hidden flex items-center justify-center hover:border-sky-500 transition">
          {isImage
            ? <img src={thumbUrl(preview.url, 96, 96)} alt="" class="h-14 w-12 object-cover" />
            : <span class="px-2 text-[10px] font-bold text-slate-300">{ext}</span>}
        </button>
      )}
    </div>
  );
}
