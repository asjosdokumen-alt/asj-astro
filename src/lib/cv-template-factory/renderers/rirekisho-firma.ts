/**
 * rirekisho-firma.ts — form CV "FIRMA ELGA PRATAMA" sebagai .xlsx, diisi dari database.
 *
 * ASAL BERKAS
 * -----------
 * Pemilik mengirim versi kedua form ini (2026-10-26, `1. FIRMA ELGA PRATAMA_CV.xlsx`,
 * 2,75 MB) setelah versi pertama dipakai. Bedanya: bagian 家族構成 punya TUJUH
 * baris (bukan tiga), dan pemilik meminta 職歴 memuat TIGA pekerjaan — blok
 * ketiga disisipkan saat template dikosongkan (lihat
 * `templates/rirekisho-firma.b64.ts` dan `blank-firma2.py`).
 *
 * Foto contoh (2,7 MB, 98% berkas) DIBUANG: itu wajah orang lain, dan template
 * tidak boleh membawanya. Lubang pas foto tetap di tempatnya dan diisi foto
 * kandidat saat render.
 *
 * TATA LETAK (jangan diubah tanpa menyesuaikan peta sel)
 *   1-9    identitas          11-14  pendidikan
 *   16-21  tiga blok kerja    22-30  keluarga (7 baris)
 *   31-33  sertifikat & catatan
 *
 * NILAI BAWAAN YANG DISENGAJA
 * ---------------------------
 * Pemilik 2026-10-26: "standar gaji isi sama kayak template saja, mata normal
 * itu standart 1,0 sama kayak template kecuali minus dll". Jadi:
 *   • D9 (希望収入) = `15万円／月` kalau database tidak punya angkanya;
 *   • H9/J9 (visi) = `1,0` (koma desimal, seperti form) kalau kosong — nilai
 *     dari database tetap dipakai apa adanya (mis. `-0,5`);
 *   • M9/O9 = `無` + `Tidak` untuk yang tidak, `有` + `Ya` untuk yang ya,
 *     dengan N9/P9 = jumlah per hari (0 kalau tidak).
 *
 * SEL YANG DULU KOSONG — SEKARANG DIISI
 * --------------------------------------
 * Sampai 2026-10-26 baris 31-33 hanya terisi kolom pertamanya. Migrasi 022
 * memberi kolom untuk sisanya: `D32` 日本語能力 (`bahasa`/`level_bahasa_jepang`),
 * `L31` 日本語学習期間 (`lama_belajar_jp`), `L32` 渡航経験 negara lain
 * (`negara_lain`), `K33` その他事項 (`catatan_cv`). Yang tetap kosong hanya
 * sel sub-judul `G31`/`G32`/`G33` — di template aslinya pun tidak berteks.
 *
 * BAHASA KOLOM — KEPUTUSAN PEMILIK 2026-11-16
 * -------------------------------------------
 * Pemilik mengirim tangkapan layar CV hasil generate dan menandai lima hal.
 * Semuanya soal BAHASA dan SATUAN, bukan tata letak:
 *
 *   1. 学歴: kolom 専攻 dicetak Jepang (`MANAJEMEN PERKANTORAN & BISNIS` →
 *      事務管理・ビジネス, `BAHASA JEPANG` → 日本語) dan baris LPK berlabel
 *      日本語学校 — dulu tercetak `LPK` mentah. Nama sekolah tetap huruf Latin
 *      karena itu nama diri (SD/SMP/SMK tidak punya padanan kanji).
 *   2. 職歴: 職種 (`L`) dan 雇用形態 (`O`) dicetak Jepang — dulu
 *      `SEKRETARIS`/`OPERATOR PRODUKSI`/`MAGANG`/`KARYAWAN KONTRAK` apa adanya.
 *   3. 家族構成: 姓名 kembali ke nama Indonesia (dulu katakana kalau kolomnya
 *      terisi — form ini form Indonesia, dan pemilik mengenali nama keluarganya
 *      dari ejaan Latin), 職業 dicetak Jepang (`PETANI` → 農家).
 *   4. 月収 keluarga DIKONVERSI ke yen (`1500000円` → `¥ 13.636`). Dulu angka
 *      rupiah hanya ditempeli `円`, jadi gaji ayah tercetak 110x lipat.
 *   5. 日本語学習期間: DURASI tetap dicetak (`6ヶ月`), dan RENTANG tanggal
 *      belajar (`2025年8月～2026年2月`) diisi di sel sebelahnya — dulu sel itu
 *      kosong. Durasi menjawab "berapa lama", rentang menjawab "kapan".
 *
 * Urutan sel di baris 31 (keputusan pemilik 2026-11-16, dikoreksi setelah
 * tangkapan layar kedua): `I31:J31` label → `K31` durasi → `L31:P31` rentang.
 * `K31` hanya 48 px, jadi durasi 3 karakter muat di sana sedangkan rentang 14
 * karakter akan terpotong 2-3 baris oleh `wrapText`; karena itu rentangnya
 * duduk di sel NILAI yang lebar (merge 5 kolom), bukan di `K31`.
 *
 * REVISI 2026-11-28 — BARIS 31-33: DUA SEL NILAI, BUKAN SATU
 * ----------------------------------------------------------
 * Pemilik mengirim tangkapan layar CV hasil generate dan contoh tulisan yang
 * ia inginkan. Ternyata masalahnya bukan bahasa, melainkan SEL YANG DIPAKAI:
 * setiap baris di blok ini punya DUA sel nilai — `D:F` dan `G:H` (lihat merge
 * di template) — sedangkan renderer hanya pernah menulis yang pertama. Sel
 * kedua kosong di semua CV, dan fakta yang seharusnya duduk di sana
 * (nama ujian, bab yang sedang dipelajari, 無) menumpuk di sel pertama.
 *
 * Bentuk yang diminta, persis seperti form aslinya (sharedStrings template
 * masih menyimpan contohnya walau selnya dikosongkan `blank-firma2.py`):
 *
 *   31 日本語能力検定  `D31` = LEVEL (`A2`)      `G31` = NAMA ujian (`JFT BASIC`)
 *   32 日本語能力      `D32` = buku (`みんなの 日本語`)  `G32` = `第50課`
 *   33 知り合い        `D33` = `無 Tidak Ada`      `G33` = `無`
 *   31 学習期間        `K31` = durasi (`2年`)      `L31` = rentang 2 baris
 *   32 渡航経験        `L32` = negara, atau hint form `(         国)` + `Negara`
 *
 * Dulu `D31` mencetak NILAI ujian (`224/250`) dan `D32` mencetak `JFT-BASIC
 * A2` — fakta yang sama dua kali, dan tidak ada satu sel pun yang menjawab
 * "lulus apa". NILAI ujian kini tidak dicetak di form ini: form klien memang
 * tidak punya sel untuk itu.
 *
 * Sesi yang sama juga memperbaiki 居住 (`N24:N30`): `TERPISAH` dan `MANDIRI`
 * tercetak `同居` karena pemetaannya hanya mengenal `TIDAK|BEDA|LUAR` —
 * lihat `tinggalJp`.
 */
import type { CvTemplate, CandidateData, RenderContext, RenderResult } from '../types';
import { RIREKISHO_FIRMA_BASE64 } from '../templates/rirekisho-firma.b64';
import { isGood, isLpkTingkat, batasiRiwayatSekolah } from '../../helpers_cv';
import { jpTerm, sudahJp } from '../../cv-jp-terms';
import { isCurrent } from '../../cvPeriod';
import { UJIAN_BAHASA } from '../../opsi-form';
import {
  buildXlsxForm,
  birthDate,
  cvFileName,
  currency,
  durasiJp,
  negatif,
  s,
  yearMonth,
  type PhotoBox,
} from './xlsx-form';

const SHEET_PATH = 'xl/worksheets/sheet1.xml';
/** Foto contoh ada di part ini; renderer menimpanya dengan foto kandidat. */
const PHOTO_PART = 'xl/media/image3.png';
/**
 * Kanvas foto 600x800 px (3:4, bentuk pas foto), EMU = px x 9525.
 *
 * Anchor di template ini `twoCellAnchor` (kotak N2:P6), jadi TIDAK ada
 * `<xdr:ext>` untuk ditambal — ukuran akhir ditentukan sel. Yang perlu
 * disiapkan hanya gambarnya, pada bentuk yang sama dengan kotaknya supaya
 * tidak gepeng.
 */
const PHOTO_BOX: PhotoBox = { cx: 600 * 9525, cy: 800 * 9525 };

/** Baris pertama tiap bagian, persis seperti form cetaknya. */
const EDU_START = 11;
const EDU_ROWS = 4;
const JOB_START = 16;
/** Satu pekerjaan = dua baris (masuk di baris atas, keluar di baris bawah). */
const JOB_BLOCKS = 3;
const FAM_START = 24;
const FAM_ROWS = 7;

const AGAMA_JP: Record<string, string> = {
  ISLAM: 'イスラム教', KRISTEN: 'キリスト教', KATOLIK: 'カトリック',
  HINDU: 'ヒンドゥー教', BUDHA: '仏教', BUDDHA: '仏教', KONGHUCU: '儒教',
};

/**
 * Nilai yang di database ditulis `-` (artinya "belum ada") tidak boleh tercetak
 * sebagai tanda minus di formulir — selnya lebih baik kosong.
 */
function bersih(v: unknown): string {
  const t = s(v);
  return isGood(t) ? t : '';
}

/** "無\nTidak" untuk yang kosong/negatif — dua baris, persis seperti form. */
function tidakAda(raw: unknown, kosong = '無\nTidak'): string {
  return negatif(raw) ? kosong : s(raw).trim();
}

function genderJp(raw: unknown): string {
  const t = s(raw).toUpperCase();
  if (t.includes('PEREMPUAN') || t.includes('WANITA')) return '女';
  if (t.includes('LAKI') || t.includes('PRIA')) return '男';
  return s(raw);
}

function maritalJp(raw: unknown): string {
  const t = s(raw).toUpperCase();
  if (!isGood(t)) return '';
  if (t.includes('BELUM') || t.includes('SINGLE')) return '未婚 Single';
  if (t.includes('MENIKAH') || t.includes('KAWIN')) return '既婚 Menikah';
  return s(raw);
}

function agamaJp(raw: unknown): string {
  const t = s(raw).toUpperCase().trim();
  if (!isGood(t)) return '';
  const jp = AGAMA_JP[t];
  return jp ? `${jp} ${s(raw)}` : s(raw);
}

/** Golongan darah ditulis `O型`, bukan `O`. */
function darahJp(raw: unknown): string {
  const t = s(raw).trim().toUpperCase().replace(/型$/, '');
  if (!isGood(t)) return '';
  return /^(A|B|O|AB)$/.test(t) ? `${t}型` : s(raw);
}

function tanganJp(raw: unknown): string {
  const t = s(raw).toUpperCase();
  if (t.includes('KANAN') || t.includes('RIGHT')) return '右 Kanan';
  if (t.includes('KIRI') || t.includes('LEFT')) return '左 Kiri';
  return s(raw);
}

function kacamataJp(raw: unknown): string {
  return negatif(raw) ? 'かけない' : s(raw);
}

/**
 * Visi: form memakai koma desimal (`1,0`). Nilai dari database dirapikan ke
 * bentuk itu, dan yang kosong memakai standar form.
 */
function mata(raw: unknown): string {
  const t = bersih(raw).replace('.', ',');
  return t || '1,0';
}

/** 希望収入: `15万円／月` — bawaan form kalau database tidak punya angkanya. */
function gajiDiharapkan(raw: unknown): string {
  const t = bersih(raw);
  if (!t) return '15万円／月';
  const n = Number(t.replace(/[^\d]/g, ''));
  if (!Number.isFinite(n) || n <= 0) return t;
  return `${Math.round(n / 10000)}万円／月`;
}

/** Tingkat sekolah → label 分類 yang dipakai form (`小学生 SD`, …). */
function levelJp(raw: unknown): string {
  const t = s(raw).toUpperCase();
  if (!isGood(t)) return '';
  /* LPK/ kursus bahasa Jepang: dulu tercetak `LPK` mentah di kolom 分類 —
     satu-satunya sel blok 学歴 yang tidak berbahasa Jepang. */
  if (isLpkTingkat(t)) return '日本語学校';
  if (/^SD|SEKOLAH DASAR/.test(t)) return '小学生 SD';
  if (/^SMP|SEKOLAH MENENGAH PERTAMA/.test(t)) return '中学生 SMP';
  if (/^SMA|SEKOLAH MENENGAH ATAS/.test(t)) return '高校生 SMA';
  if (/^SMK|KEJURUAN/.test(t)) return '職業高校 SMK';
  if (/UNIVERSITAS|^S1|SARJANA/.test(t)) return '大学生 Universitas';
  return s(raw);
}

/**
 * 雇用形態 (`O16/O18/O20`) — istilah Indonesia → Jepang.
 *
 * Form ini TIDAK punya dropdown (terukur: 0 `dataValidation` di sheet1.xml),
 * jadi tidak ada daftar nilai sah yang membatasi. Urutan cabang = urutan
 * KEKHUSUSAN: `KARYAWAN KONTRAK` memuat kata "KARYAWAN", dan kalau `KARYAWAN`
 * diperiksa lebih dulu ia tercetak 正社員 (pegawai tetap) — kebalikan dari
 * kenyataannya. Karena itu yang spesifik diperiksa lebih dulu.
 *
 * Teks yang tidak dikenali dikembalikan apa adanya: mengarang bentuk kerja
 * lebih buruk daripada mencetak istilah aslinya.
 */
function bentukKerjaJp(raw: unknown): string {
  const t = bersih(raw);
  if (!t) return '';
  if (sudahJp(t)) return t;
  const key = t.toUpperCase().replace(/[^A-Z0-9]+/g, ' ').trim();
  if (/MAGANG|INTERN/.test(key)) return 'インターン';
  if (/HARIAN|PART|LEPAS|ALBAITO|PARUH/.test(key)) return 'アルバイト';
  if (/KONTRAK|HONORER|PKWT/.test(key)) return '契約社員';
  if (/PNS|ASN|TNI|POLRI/.test(key)) return '公務員';
  if (/WIRAUSAHA|PEMILIK|USAHA SENDIRI|SELF EMPLOYED/.test(key)) return '自営業';
  if (/BELUM|TIDAK BEKERJA|PENSIUN/.test(key)) return '無職';
  if (/TETAP|KARYAWAN|KARYAWATI|STAFF/.test(key)) return '正社員';
  return t;
}

/**
 * Level ujian dari teks bebas — `JFT-BASIC A2` → `A2`, `N4` → `N4`,
 * `224/250` → kosong (itu nilai, bukan level).
 */
const LEVEL_UJIAN_RE = /\b(A1|A2|B1|B2|N[1-5])\b/i;

function levelDari(raw: unknown): string {
  const m = LEVEL_UJIAN_RE.exec(s(raw).toUpperCase());
  return m ? m[1].toUpperCase() : '';
}

/**
 * Nama ujian dari kolom `bahasa` — `JFT-BASIC A2` → `JFT BASIC`,
 * `JLPT N4` → `JLPT`, `BJT` → `BJT`. Levelnya dibuang karena sudah pindah ke
 * sel pertama (`D31`); tanda hubung dibuang karena form menulis dengan spasi.
 *
 * Daftar namanya DITURUNKAN dari `UJIAN_BAHASA` (satu pemilik kosakata ujian),
 * bukan diketik ulang: teks bebas lama seperti `JLPT N4 LULUS` dulu akan
 * mencetak `JLPT LULUS` sebagai NAMA sertifikat. Yang tidak dikenal di daftar
 * mengembalikan kosong — lebih baik sel kosong daripada nama ujian karangan.
 */
const NAMA_UJIAN_JP: string[] = UJIAN_BAHASA.map(([v]) =>
  v
    .replace(LEVEL_UJIAN_RE, ' ')
    .replace(/[-_/]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .toUpperCase(),
).filter(Boolean);

function namaUjianDari(raw: unknown): string {
  const t = bersih(raw).toUpperCase().replace(/[-_/]+/g, ' ').replace(/\s+/g, ' ').trim();
  if (!t) return '';
  return NAMA_UJIAN_JP.find((n) => t.includes(n)) ?? '';
}

/**
 * Nama ujian yang HANYA bisa datang dari levelnya.
 *
 * Ini bukan terjemahan karangan: daftar ujian di `UJIAN_BAHASA` memang
 * memetakan satu level ke satu ujian — `A2` hanya dari JFT-Basic (JFT tidak
 * punya level N), dan `N1`–`N5` hanya dari JLPT. Dipakai kalau kolom `bahasa`
 * berisi level saja (`N4`, sisa data lama) sehingga sel kedua tidak kosong.
 */
function ujianDariLevel(level: string): string {
  if (/^N[1-5]$/.test(level)) return 'JLPT';
  if (/^(A1|A2|B1|B2)$/.test(level)) return 'JFT BASIC';
  return '';
}

/** Buku yang dipakai LPK — contoh form aslinya menulis persis ini di `D32`. */
const BUKU_JP = 'みんなの 日本語';

/**
 * Hint bawaan form untuk 渡航経験 (`L32`): `(         国)` + `Negara`.
 *
 * Teks ini MILIK TEMPLATE, bukan karangan: ia masih tersimpan di
 * `sharedStrings.xml` template (entri ke-98) dan hilang dari CV karena
 * `blank-firma2.py` mengosongkan selnya. Pemilik 2026-11-28 menunjukkan form
 * aslinya masih mencetaknya, jadi ia dikembalikan saat kolom `negara_lain`
 * kosong — persis seperti baris 31/32 yang juga memakai label dua bahasa.
 */
const HINT_NEGARA = '(         国)\nNegara';

/**
 * `2024-09` → `{ y: '2024', m: '09' }`. Bulan DUA digit karena contoh pemilik
 * menulis `2024年09月`, bukan `2024年9月`.
 */
function tahunBulan2(v: unknown): { y: string; m: string } | null {
  const p = yearMonth(v);
  if (!p.y) return null;
  const y = p.y.replace(/[^\d]/g, '');
  const m = p.m.replace(/[^\d]/g, '');
  if (!y || !m) return null;
  return { y, m: String(parseInt(m, 10)).padStart(2, '0') };
}

/**
 * 日本語学習期間 (`L31`) — RENTANG tanggal belajar, DUA baris.
 *
 * Pemilik 2026-11-16: *"lama belajar cellnya salah isi … rentang dari tgl bulan
 * tahun sampai tgl bulan tahun belajar nya"*. Pemilik 2026-11-28 menunjukkan
 * bentuk cetaknya: baris Jepang `2024年09月 ～ 現在`, baris Indonesia
 * `09-2024 ~ Sekarang` — satu sel, dua pembaca (klien Jepang dan kandidat).
 *
 * Sumbernya baris LPK di `pendidikan` — baris itulah satu-satunya yang mencatat
 * kapan kandidat belajar bahasa Jepang. Tanpa baris LPK fungsi ini kosong dan
 * pemanggil jatuh ke durasi (`durasiJp`), karena durasi masih lebih baik
 * daripada sel kosong.
 */
function rentangBelajar(pendidikan: Record<string, unknown>[]): string {
  const lpk = pendidikan.find((p) => isLpkTingkat(p.tingkat));
  if (!lpk) return '';
  const masuk = tahunBulan2(lpk.masuk ?? lpk.tahun_masuk);
  if (!masuk) return '';
  const keluarRaw = lpk.lulus ?? lpk.tahun_lulus;
  const keluar = tahunBulan2(keluarRaw);
  /* LPK tanpa tanggal selesai = masih belajar (baris itu sekolah berjalan). */
  if (isCurrent(String(keluarRaw ?? '')) || !keluar) {
    return `${masuk.y}年${masuk.m}月 ～ 現在\n${masuk.m}-${masuk.y} ~ Sekarang`;
  }
  return (
    `${masuk.y}年${masuk.m}月 ～ ${keluar.y}年${keluar.m}月\n` +
    `${masuk.m}-${masuk.y} ~ ${keluar.m}-${keluar.y}`
  );
}

/** 続柄: hubungan keluarga dalam huruf Jepang + Indonesia. */
function hubunganJp(raw: unknown): string {
  const t = s(raw).toUpperCase();
  if (!isGood(t)) return '';
  if (t.includes('AYAH') || t.includes('BAPAK')) return '父 Ayah';
  if (t.includes('IBU') || t.includes('MAMA')) return '母 Ibu';
  if (t.includes('KAKAK') && t.includes('PEREMPUAN')) return '姉 Kakak (Pr)';
  if (t.includes('KAKAK')) return '兄 Kakak (Lk)';
  if (t.includes('ADIK') && t.includes('PEREMPUAN')) return '妹 Adik (Pr)';
  if (t.includes('ADIK')) return '弟 Adik (Lk)';
  if (t.includes('ISTRI')) return '妻 Istri';
  if (t.includes('SUAMI')) return '夫 Suami';
  if (t.includes('ANAK')) return '子 Anak';
  return s(raw);
}

/**
 * 居住: `同居` (serumah), `別居` (terpisah), `独立` (mandiri).
 *
 * Nilai yang disimpan form adalah TIGA kata dari `TINGGAL_PAIRS` — `SERUMAH`,
 * `TERPISAH`, `MANDIRI`. Versi lama hanya memeriksa `TIDAK|BEDA|LUAR`, jadi
 * `TERPISAH` dan `MANDIRI` lolos ke cabang terakhir dan tercetak **同居**
 * (tinggal bersama). Terukur pada ASJ10011: ayah (`TERPISAH`) tercetak 同居
 * padahal anaknya (`SERUMAH`) juga 同居 — dua baris berbeda jadi sama.
 * `PISAH` ditambahkan supaya `TERPISAH` tidak perlu dicocokkan utuh.
 */
function tinggalJp(raw: unknown): string {
  const t = s(raw).toUpperCase();
  if (!isGood(t)) return '';
  if (/MANDIRI|INDEPENDEN|SENDIRI/.test(t)) return '独立';
  if (/TIDAK|BEDA|LUAR|PISAH/.test(t)) return '別居';
  return '同居';
}

/**
 * Pasangan (label, jumlah) untuk kolom kebiasaan — alkohol dan rokok.
 * Form mencetak `無 Tidak` + `0` untuk yang tidak, `有 Ya` + angka untuk yang ya
 * (jumlah batang/gelas per hari).
 */
function kebiasaan(v: unknown): { label: string; jumlah: string } {
  if (negatif(v)) return { label: '無\nTidak', jumlah: '0' };
  const n = s(v).replace(/[^\d]/g, '');
  return { label: '有\nYa', jumlah: n };
}

/**
 * Peta sel → nilai. Sel yang tidak ada di sini dibiarkan seperti template,
 * termasuk label dan seluruh garis.
 */
export function buildValues(data: CandidateData): Record<string, string> {
  const id = data.identitas;
  const minum = kebiasaan(data.medis.alkohol);
  const rokok = kebiasaan(data.medis.rokok);
  const cells: Record<string, string> = {
    /* ── identitas ──────────────────────────────────────────────────────── */
    D2: bersih(id.katakana),
    D3: bersih(id.nama_lengkap),
    D4: bersih(id.alamat),
    D5: birthDate(id.tgl_lahir),
    I5: bersih(id.umur),
    L5: bersih(genderJp(id.gender)),
    D6: bersih(id.hp),
    I6: agamaJp(id.agama),
    L6: bersih(data.fisik.tb),
    D7: darahJp(id.golongan_darah),
    G7: maritalJp(id.status_nikah),
    J7: tidakAda(id.anak),
    L7: bersih(data.fisik.bb),
    P7: tidakAda(id.paspor),
    D8: tidakAda(data.medis.riwayat_medis),
    J8: kacamataJp(data.medis.kacamata),
    H9: mata(data.medis.mata_kiri),
    J9: mata(data.medis.mata_kanan),
    K9: bersih(tanganJp(data.fisik.tangan_dominan)),
    /* 希望収入. Dulu membaca `raw.gaji_diharapkan` / `raw.gaji_diinginkan` — dua
       kunci yang TIDAK PERNAH ada di respons `getDrafCvMaster`, sehingga sel ini
       selalu jatuh ke bawaan `15万円／月` walaupun `harapan_gaji_yen` terisi. */
    D9: gajiDiharapkan(data.wawancara.gaji_yen),
    M9: minum.label,
    N9: minum.jumlah,
    O9: rokok.label,
    P9: rokok.jumlah,
  };

  /* ── pendidikan: 4 baris tetap (11-14) ─────────────────────────────────── */
  const eduRows = batasiRiwayatSekolah((data.pendidikan || []) as Record<string, unknown>[], EDU_ROWS);
  for (let i = 0; i < EDU_ROWS; i++) {
    const row = EDU_START + i;
    const p = eduRows[i] || {};
    const masuk = yearMonth(p.masuk ?? p.tahun_masuk);
    const lulus = yearMonth(p.lulus ?? p.tahun_lulus);
    cells[`D${row}`] = masuk.y;
    cells[`E${row}`] = masuk.m;
    cells[`G${row}`] = lulus.y;
    cells[`H${row}`] = lulus.m;
    cells[`I${row}`] = levelJp(p.tingkat);
    cells[`J${row}`] = s(p.sekolah_jp) || s(p.sekolah ?? p.nama_sekolah ?? p.sekolah_id);
    /* 専攻: kolom `jurusan_jp` menang, lalu kamus istilah (MANAJEMEN
       PERKANTORAN & BISNIS → 事務管理・ビジネス, BAHASA JEPANG → 日本語). */
    cells[`O${row}`] = jpTerm(s(p.jurusan_jp) || s(p.jurusan ?? p.jurusan_id));
  }

  /* ── pengalaman kerja: 3 blok x 2 baris (16-21) ────────────────────────── */
  for (let i = 0; i < JOB_BLOCKS; i++) {
    const top = JOB_START + i * 2;
    const bottom = top + 1;
    const p = (data.pekerjaan[i] || {}) as Record<string, unknown>;
    const masuk = yearMonth(p.masuk ?? p.tahun_masuk);
    const keluarRaw = p.keluar ?? p.tahun_keluar;
    const keluar = yearMonth(keluarRaw);
    /* `SEKARANG` = masih bekerja. `yearMonth()` mengembalikan kosong untuk
       sentinel itu, dan sel kosong di kolom 退職年月 terbaca seperti riwayat
       yang belum lengkap — formulir Jepang menulis 現在. */
    const masihKerja = isCurrent(String(keluarRaw ?? ''));
    cells[`D${top}`] = masuk.y;
    cells[`E${top}`] = masuk.m;
    cells[`D${bottom}`] = masihKerja ? '現在' : keluar.y;
    cells[`E${bottom}`] = masihKerja ? '' : keluar.m;
    cells[`F${top}`] = s(p.perusahaan_jp) || s(p.perusahaan ?? p.nama_perusahaan ?? p.perusahaan_id);
    cells[`J${top}`] = currency(p.gaji ?? p.penghasilan);
    /* 職種 + 雇用形態 — dua kolom yang ditandai pemilik 2026-11-16. */
    cells[`L${top}`] = jpTerm(s(p.jabatan_jp) || s(p.jabatan ?? p.jabatan_id));
    cells[`O${top}`] = bentukKerjaJp(s(p.jenis_jp) || s(p.jenis ?? p.status_kerja ?? p.jenis_pekerjaan));
  }

  /* ── keluarga: 7 baris (24-30) ─────────────────────────────────────────── */
  for (let i = 0; i < FAM_ROWS; i++) {
    const row = FAM_START + i;
    const p = (data.keluarga[i] || {}) as Record<string, unknown>;
    cells[`A${row}`] = hubunganJp(p.hubungan);
    /* 姓名: nama INDONESIA (Latin). Keputusan pemilik 2026-11-16 — dulu kolom
       `katakana` didahulukan, sehingga ayah/ibu tercetak `カツジ`/`アプマ・
      サフルディン` di form yang dibaca keluarganya sendiri. Katakana hanya
       dipakai kalau nama Latinnya memang kosong. */
    cells[`C${row}`] = bersih(p.nama) || bersih(p.katakana);
    cells[`G${row}`] = s(p.usia ?? p.umur).replace(/\D/g, '');
    /* 職業: `pekerjaan_jp` menang, lalu kamus (PETANI → 農家, PELAYAN → 接客). */
    cells[`I${row}`] = jpTerm(s(p.pekerjaan_jp) || s(p.pekerjaan));
    /* 月収: SATU jalur dengan kolom 月収 pekerjaan (`currency` = `fmtGajiYen`).
       Dulu angka rupiah hanya ditempeli `円` — `1500000円` untuk penghasilan
       Rp 1,5 juta, yaitu 110x nilai sebenarnya. */
    cells[`L${row}`] = currency(p.gaji ?? p.penghasilan);
    cells[`N${row}`] = tinggalJp(p.tinggal ?? p.status_tinggal);
    cells[`O${row}`] = s(p.hp ?? p.telepon ?? p.no_hp);
  }

  /* ── sertifikat & kenalan di Jepang (31-33) ────────────────────────────── */
  /* 日本語能力検定 (`D31` + `G31`) — LEVEL di sel pertama, NAMA ujian di sel
     kedua. Dulu `D31` mencetak NILAI ujian (`224/250`) dan `D32` mencetak
     `JFT-BASIC A2`: fakta yang sama dua kali, dan tidak ada sel yang menjawab
     "lulus apa". `level_bahasa_jepang` (bisa dikoreksi admin) menang atas level
     yang dibaca dari teks ujian; `jft` hanya jaring data lama yang isinya level
     (`A2`), bukan skor (`224/250`). */
  const bahasa = bersih(data.sertifikasi.bahasa);
  const levelSertifikat =
    bersih(data.sertifikasi.level_bahasa_jepang) ||
    levelDari(bahasa) ||
    levelDari(data.sertifikasi.jft);
  cells.D31 = levelSertifikat;
  cells.G31 = namaUjianDari(bahasa) || ujianDariLevel(levelSertifikat);

  /* 日本語能力 (`D32` + `G32`) — BUKU dan BAB yang sedang dipelajari, bukan
     level lagi (levelnya sudah di `D31`). Contoh form aslinya: `みんなの 日本語`
     | `第50課`. Buku hanya dicetak kalau kandidat memang belajar di LPK atau
     babnya diisi — tanpa keduanya sel dibiarkan kosong, bukan dikarang. */
  const bab = bersih(data.sertifikasi.bab_belajar_jp).replace(/[^\d]/g, '');
  const adaLpk = ((data.pendidikan || []) as Record<string, unknown>[]).some((p) =>
    isLpkTingkat(p.tingkat),
  );
  cells.D32 = bab || adaLpk ? BUKU_JP : '';
  cells.G32 = bab ? `第${parseInt(bab, 10)}課` : '';

  /* 日本語学習期間: DURASI (`6ヶ月`) di `K31` — sel sempit di kanan label, dan
     RENTANG tanggal dari baris LPK (`2024年09月 ～ 現在` + `09-2024 ~ Sekarang`)
     di `L31:P31`. Pemilik 2026-11-16: *"6 bulannya … sebelahnya rentang
     belajarnya itu kosong"* — dua-duanya harus tercetak. Urutannya durasi dulu
     karena rentang 14 karakter tidak muat di `K31` (48 px, `wrapText`),
     sedangkan `6ヶ月` muat. Tanpa baris LPK, rentangnya kosong dan durasinya
     pindah ke sel lebar supaya tidak menggantung di kolom sempit. */
  const durasiBelajar = durasiJp(data.sertifikasi.lama_belajar_jp);
  const rentang = rentangBelajar((data.pendidikan || []) as Record<string, unknown>[]);
  cells.K31 = rentang ? durasiBelajar : '';
  cells.L31 = rentang || durasiBelajar;

  /* 渡航経験 (`L32`) — negara yang pernah dikunjungi; kalau tidak ada datanya,
     hint bawaan form dikembalikan (lihat `HINT_NEGARA`). */
  cells.L32 = bersih(data.identitas.negara_lain) || HINT_NEGARA;

  cells.K33 = bersih(data.sertifikasi.catatan_cv);

  /* 知り合い (`D33` + `G33`) — `無 Tidak Ada` | `無` saat tidak ada, dan
     NAMA | HUBUNGAN saat ada. Dulu sel kedua tidak pernah ditulis sehingga
     baris ini hanya terisi separuh. `-` adalah tanda "belum ada" di database,
     bukan nama orang. */
  const ken = data.kenalan_jepang;
  const kenalan = bersih(ken.nama_jp) || bersih(ken.nama_id);
  cells.D33 = kenalan || '無 Tidak Ada';
  cells.G33 = kenalan
    ? bersih(ken.hubungan_jp) || bersih(ken.hubungan_id)
    : '無';

  return cells;
}

/** Bangun workbook. Diekspor supaya geometrinya bisa diuji. */
export async function buildFirmaWorkbook(data: CandidateData): Promise<Blob> {
  return buildXlsxForm({
    base64: RIREKISHO_FIRMA_BASE64,
    sheetPath: SHEET_PATH,
    photoPart: PHOTO_PART,
    photoBox: PHOTO_BOX,
    values: buildValues(data),
    photoUrl: s(data.uploads.photo),
    // Tab Excel memakai nama kandidat, bukan "FIRMA ELGA PRATAMA" dari berkas
    // contoh — kalau tidak, semua CV kandidat punya nama tab yang sama.
    sheetName: s(data.identitas.nama_lengkap),
  });
}

const template: CvTemplate = {
  id: 'rirekisho-firma',
  name: 'Rirekisho Excel (Standar)',
  type: 'xlsx',
  description:
    'Form 履歴書 versi standar agensi sebagai Excel — layout, merge, dan pas foto persis berkas aslinya; isinya diambil dari database. Nama di judul sengaja tidak memakai nama klien: pemilik 2026-10-30 meminta label yang netral (nama klien terasa seperti nama orang di daftar pilihan).',
  category: 'form',
  icon: 'file-excel',
  async render(data: CandidateData, _context: RenderContext): Promise<RenderResult> {
    try {
      const blob = await buildFirmaWorkbook(data);
      return { success: true, mimeType: blob.type, fileName: cvFileName(data), blob };
    } catch (e: unknown) {
      return { success: false, mimeType: '', fileName: '', error: e instanceof Error ? e.message : 'Excel render error' };
    }
  },
};

export default template;
