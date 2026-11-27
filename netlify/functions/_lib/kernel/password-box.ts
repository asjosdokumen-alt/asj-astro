/**
 * _lib/kernel/password-box.ts — password kandidat yang bisa DIBACA ADMIN.
 *
 * KENAPA ADA (permintaan pemilik, 2026-11-27):
 *   "kalaupun ke depannya mereka ganti, pas di panel admin tetap tahu pass baru
 *    mereka" — dan sebelumnya: "siapa tahu mereka lupa".
 *
 *   bcrypt TIDAK bisa dibalik, jadi permintaan itu tidak mungkin dipenuhi dengan
 *   hash saja. Yang dipakai: `database_candidate.password_kandidat` TETAP hash
 *   bcrypt (satu-satunya yang diperiksa login), dan salinan yang bisa dibuka
 *   (AES-256-GCM) disimpan di kolom sebelahnya, `password_enc`.
 *
 *   Harga yang dibayar, dinyatakan terang-terangan: siapa pun yang memegang
 *   DATABASE + kunci enkripsi bisa membaca password kandidat. Ini lebih lemah
 *   dari hash murni. Pemilik memilih ini secara sadar karena operasionalnya
 *   bergantung pada admin bisa memberi tahu password; jangan "merapikan" ini
 *   kembali menjadi hash saja tanpa keputusan pemilik.
 *
 * KENAPA KOLOM SENDIRI (migrasi 062):
 *   Versi pertama menumpuk salinan + hash dalam satu nilai
 *   (`v1|iv|tag|cipher|hash`) karena migrasi DDL belum bisa dijalankan. Sekarang
 *   kolomnya terpisah: `password_kandidat` tetap hash murni, `password_enc`
 *   hanya salinan. Fungsi `passwordHashOf` / `passwordPlainOf` di bawah tetap
 *   TOLERAN terhadap bentuk lama itu, supaya baris yang terlanjur ditulis
 *   sebelum migrasi tidak kehilangan apa pun.
 *
 * KUNCI:
 *   `PASSWORD_ENC_KEY` bila ada, kalau tidak `SESSION_SECRET`. Mengganti nilai
 *   itu membuat salinan lama TIDAK bisa dibuka (login tetap jalan karena hash
 *   tidak terenkripsi; panel menampilkan "tidak terbaca" dan tombol Reset tetap
 *   berfungsi). `SESSION_SECRET` dipakai sebagai fallback supaya tidak ada env
 *   baru yang wajib dipasang sebelum deploy.
 */
import crypto from 'node:crypto';
import { env } from '../env';

/** Penanda bentuk LAMA (salinan menempel di kolom hash). Hanya untuk dibaca. */
const PREFIX_LAMA = 'v1|';

/** Kunci 32 byte dari secret apa pun; null bila tidak ada secret sama sekali. */
function kunci(): Buffer | null {
  const secret = String(env('PASSWORD_ENC_KEY') || env('SESSION_SECRET') || '');
  if (!secret) return null;
  // Konteks dipisah dari pemakaian secret lain (token sesi) supaya kunci yang
  // diturunkan tidak pernah sama dengan kunci penandatangan JWT.
  return crypto.createHash('sha256').update(`asj.password-box.v1|${secret}`).digest();
}

/**
 * Salinan yang bisa dibuka: `iv|tag|cipher` (base64). String kosong bila kunci
 * tidak tersedia — pemanggil lalu menyimpan hash saja, dan panel akan
 * mengatakan nilainya tidak terbaca (bukan menampilkan sampah).
 */
export function sealPassword(plain: string): string {
  const key = kunci();
  const teks = String(plain ?? '');
  if (!key || !teks) return '';
  const iv = crypto.randomBytes(12);
  const c = crypto.createCipheriv('aes-256-gcm', key, iv);
  const ct = Buffer.concat([c.update(teks, 'utf8'), c.final()]);
  return [iv.toString('base64'), c.getAuthTag().toString('base64'), ct.toString('base64')].join('|');
}

/** Buka salinan `iv|tag|cipher`. String kosong untuk data rusak / kunci berbeda. */
export function openPassword(sealed: string): string {
  const key = kunci();
  const bagian = String(sealed ?? '').split('|');
  if (!key || bagian.length !== 3) return '';
  try {
    const d = crypto.createDecipheriv('aes-256-gcm', key, Buffer.from(bagian[0], 'base64'));
    d.setAuthTag(Buffer.from(bagian[1], 'base64'));
    return Buffer.concat([d.update(Buffer.from(bagian[2], 'base64')), d.final()]).toString('utf8');
  } catch {
    return '';
  }
}

/**
 * Dua kolom yang ditulis bersama: hash untuk login, salinan untuk admin.
 * `password_enc` kosong bila kunci tidak tersedia.
 */
export function passwordFields(
  plain: string,
  hash: string,
): { password_kandidat: string; password_enc: string } {
  return { password_kandidat: hash, password_enc: sealPassword(plain) };
}

/**
 * Bagian bcrypt dari `password_kandidat`. Untuk baris normal hasilnya nilai itu
 * sendiri; untuk bentuk LAMA (`v1|…|hash`) diambil bagian terakhirnya.
 * SATU-SATUNYA nilai yang boleh masuk `bcrypt.compare`.
 */
export function passwordHashOf(stored: string): string {
  const s = String(stored ?? '');
  if (!s.startsWith(PREFIX_LAMA)) return s;
  const bagian = s.split('|');
  // v1, iv, tag, cipher, hash — hash tidak memuat `|`, jadi sisanya digabung.
  return bagian.length >= 5 ? bagian.slice(4).join('|') : s;
}

/**
 * Password yang bisa dibaca admin dari nilai tersimpan.
 *
 * Menerima DUA bentuk, dan sengaja: `password_enc` (kolom baru, `iv|tag|cipher`)
 * dan `password_kandidat` bentuk lama (`v1|iv|tag|cipher|hash`). Baris lama
 * tidak boleh kehilangan salinannya hanya karena bentuknya berbeda.
 */
export function passwordPlainOf(stored: string): string {
  const s = String(stored ?? '');
  if (!s) return '';
  if (s.startsWith(PREFIX_LAMA)) {
    const bagian = s.split('|');
    return bagian.length >= 5 ? openPassword(bagian.slice(1, 4).join('|')) : '';
  }
  return openPassword(s);
}
