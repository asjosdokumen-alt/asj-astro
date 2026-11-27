/**
 * _lib/kernel/password-box.ts — password kandidat yang bisa DIBACA ADMIN.
 *
 * KENAPA ADA (permintaan pemilik, 2026-11-27):
 *   "kalaupun ke depannya mereka ganti, pas di panel admin tetap tahu pass baru
 *    mereka" — dan sebelumnya: "siapa tahu mereka lupa".
 *
 *   bcrypt TIDAK bisa dibalik, jadi permintaan itu tidak mungkin dipenuhi dengan
 *   hash saja. Yang dipakai di sini: hash bcrypt TETAP menjadi satu-satunya
 *   yang diperiksa saat login, dan salinan yang bisa dibuka (AES-256-GCM)
 *   disimpan di sebelahnya untuk dibaca admin.
 *
 *   Harga yang dibayar, dinyatakan terang-terangan: siapa pun yang memegang
 *   DATABASE + kunci enkripsi bisa membaca password kandidat. Ini lebih lemah
 *   dari hash murni. Pemilik memilih ini secara sadar karena operasionalnya
 *   bergantung pada admin bisa memberi tahu password; jangan "merapikan" ini
 *   kembali menjadi hash saja tanpa keputusan pemilik.
 *
 * KENAPA TIDAK ADA KOLOM BARU:
 *   Migrasi DDL butuh koneksi langsung ke database produksi, dan kredensial
 *   untuk itu tidak tersedia di sesi ini (`.env.local` menunjuk endpoint lama;
 *   endpoint baru menolak `neondb_owner`). Karena itu amplopnya disimpan DI
 *   DALAM `database_candidate.password_kandidat`, yang sudah `text`:
 *
 *       v1|<iv b64>|<tag b64>|<cipher b64>|<bcrypt hash>
 *
 *   `|` tidak pernah muncul di base64 maupun di hash bcrypt, jadi pemisahnya
 *   aman. Baris LAMA (hash polos `$2b$…`) tetap terbaca: `passwordHashOf`
 *   mengembalikan string apa adanya bila tidak berawalan `v1|`. Itu yang
 *   membuat perubahan ini bisa dipasang tanpa menyentuh satu baris data pun.
 *
 * KUNCI:
 *   `PASSWORD_ENC_KEY` bila ada, kalau tidak `SESSION_SECRET`. Mengganti nilai
 *   itu membuat amplop lama TIDAK bisa dibuka (password tetap berlaku untuk
 *   login karena hash-nya tidak terpengaruh; admin kehilangan tampilannya, dan
 *   tombol Reset di panel tetap jalan). `SESSION_SECRET` dipakai sebagai
 *   fallback supaya tidak ada env baru yang wajib dipasang sebelum deploy.
 */
import crypto from 'node:crypto';
import { env } from '../env';

/** Penanda amplop. Baris tanpa penanda = hash bcrypt polos (format lama). */
const PREFIX = 'v1|';

/** Kunci 32 byte dari secret apa pun; null bila tidak ada secret sama sekali. */
function kunci(): Buffer | null {
  const secret = String(env('PASSWORD_ENC_KEY') || env('SESSION_SECRET') || '');
  if (!secret) return null;
  // Konteks dipisah dari pemakaian secret lain (token sesi) supaya kunci yang
  // diturunkan tidak pernah sama dengan kunci penandatangan JWT.
  return crypto.createHash('sha256').update(`asj.password-box.v1|${secret}`).digest();
}

/**
 * Bagian yang bisa dibuka: `iv|tag|cipher` (base64). String kosong bila kunci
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

/** Buka amplop. String kosong untuk amplop rusak / kunci berbeda. */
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
 * Nilai yang DISIMPAN ke `password_kandidat`: amplop + hash, atau hash saja
 * bila kunci tidak tersedia.
 */
export function buildStoredPassword(plain: string, hash: string): string {
  const sealed = sealPassword(plain);
  return sealed ? `${PREFIX}${sealed}|${hash}` : hash;
}

/**
 * Bagian bcrypt dari nilai tersimpan — SATU-SATUNYA yang boleh masuk
 * `bcrypt.compare`. Untuk baris lama hasilnya nilai itu sendiri.
 */
export function passwordHashOf(stored: string): string {
  const s = String(stored ?? '');
  if (!s.startsWith(PREFIX)) return s;
  const bagian = s.split('|');
  // v1, iv, tag, cipher, hash — hash tidak memuat `|`, jadi sisanya digabung.
  return bagian.length >= 5 ? bagian.slice(4).join('|') : s;
}

/**
 * Password yang bisa dibaca admin, atau '' bila tidak ada amplopnya (baris lama
 * yang passwordnya sudah diganti SEBELUM fitur ini ada).
 */
export function passwordPlainOf(stored: string): string {
  const s = String(stored ?? '');
  if (!s.startsWith(PREFIX)) return '';
  const bagian = s.split('|');
  if (bagian.length < 5) return '';
  return openPassword(bagian.slice(1, 4).join('|'));
}
