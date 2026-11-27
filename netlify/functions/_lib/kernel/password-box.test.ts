/**
 * password-box — salinan password yang bisa dibaca admin.
 *
 * Yang dijaga di sini adalah KONTRAK-nya, bukan implementasinya:
 *   1. password yang disegel bisa dibuka kembali (itu satu-satunya alasan
 *      modul ini ada);
 *   2. `password_kandidat` TETAP hash bcrypt — login tidak boleh berubah;
 *   3. bentuk LAMA (`v1|iv|tag|cipher|hash`) masih terbaca, supaya baris yang
 *      terlanjur ditulis sebelum migrasi 062 tidak kehilangan apa pun;
 *   4. salinan yang dirusak / kunci yang berbeda menghasilkan '' (panel
 *      mengatakan tidak terbaca), bukan teks sampah atau crash.
 */
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import bcrypt from 'bcryptjs';

/* `env()` asli jatuh ke `.env.local` bila process.env kosong — di repo ini file
   itu ada dan berisi SESSION_SECRET, sehingga kasus "tanpa kunci" tidak mungkin
   diuji tanpa isolasi. Mock ini membuat modul hanya melihat process.env. */
vi.mock('../env', () => ({
  env: (k: string) => (k === 'SESSION_SECRET' || k === 'PASSWORD_ENC_KEY' ? process.env[k] || '' : ''),
}));

import {
  openPassword,
  passwordFields,
  passwordHashOf,
  passwordPlainOf,
  sealPassword,
} from './password-box';

const SECRET = 'rahasia-uji-2026';

describe('password-box — salinan yang bisa dibuka admin', () => {
  let sebelumnya: string | undefined;

  beforeEach(() => {
    sebelumnya = process.env.SESSION_SECRET;
    process.env.SESSION_SECRET = SECRET;
  });

  afterEach(() => {
    if (sebelumnya === undefined) delete process.env.SESSION_SECRET;
    else process.env.SESSION_SECRET = sebelumnya;
  });

  it('segel → buka mengembalikan teks aslinya', () => {
    const sealed = sealPassword('Rahasia-123');
    expect(sealed.split('|')).toHaveLength(3);
    expect(openPassword(sealed)).toBe('Rahasia-123');
  });

  it('dua penyegelan teks yang sama menghasilkan cipher berbeda (IV acak)', () => {
    expect(sealPassword('sama')).not.toBe(sealPassword('sama'));
  });

  it('passwordFields: hash untuk login, salinan untuk admin — dua kolom terpisah', async () => {
    const hash = await bcrypt.hash('Rahasia-123', 4);
    const f = passwordFields('Rahasia-123', hash);
    // Kontrak login: password_kandidat adalah hash murni, tidak dicampur apa pun.
    expect(f.password_kandidat).toBe(hash);
    expect(f.password_kandidat.startsWith('$2')).toBe(true);
    expect(await bcrypt.compare('Rahasia-123', f.password_kandidat)).toBe(true);
    // Kontrak panel: admin membaca password sebenarnya dari kolom salinan.
    expect(passwordPlainOf(f.password_enc)).toBe('Rahasia-123');
  });

  it('baris LAMA (hash polos tanpa salinan) tidak berubah: hash utuh, tidak ada yang bisa dibaca', async () => {
    const hash = await bcrypt.hash('lama-sekali', 4);
    expect(passwordHashOf(hash)).toBe(hash);
    expect(passwordPlainOf(hash)).toBe('');
    expect(await bcrypt.compare('lama-sekali', passwordHashOf(hash))).toBe(true);
  });

  it('bentuk LAMA satu kolom (`v1|iv|tag|cipher|hash`) masih terbaca', async () => {
    const hash = await bcrypt.hash('bentuk-lama', 4);
    const sealed = sealPassword('bentuk-lama');
    const lama = `v1|${sealed}|${hash}`;
    expect(passwordHashOf(lama)).toBe(hash);
    expect(passwordPlainOf(lama)).toBe('bentuk-lama');
    expect(await bcrypt.compare('bentuk-lama', passwordHashOf(lama))).toBe(true);
  });

  it('salinan dirusak → tidak terbaca, TIDAK melempar', async () => {
    const hash = await bcrypt.hash('x', 4);
    const f = passwordFields('x', hash);
    const rusak = f.password_enc.replace(/^(.{4})/, 'AAAA');
    expect(() => passwordPlainOf(rusak)).not.toThrow();
    expect(passwordPlainOf(rusak)).toBe('');
    // Hash tidak ikut rusak — login tetap jalan.
    expect(f.password_kandidat).toBe(hash);
  });

  it('kunci berbeda (SESSION_SECRET diganti) → tidak terbaca, bukan teks sampah', async () => {
    const hash = await bcrypt.hash('x', 4);
    const f = passwordFields('x', hash);
    process.env.SESSION_SECRET = 'secret-lain';
    expect(passwordPlainOf(f.password_enc)).toBe('');
    expect(await bcrypt.compare('x', f.password_kandidat)).toBe(true);
  });

  it('tanpa secret sama sekali → hanya hash (fitur mati, login tetap jalan)', async () => {
    delete process.env.SESSION_SECRET;
    delete process.env.PASSWORD_ENC_KEY;
    const hash = await bcrypt.hash('tanpa-kunci', 4);
    const f = passwordFields('tanpa-kunci', hash);
    expect(f.password_kandidat).toBe(hash);
    expect(f.password_enc).toBe('');
    expect(passwordPlainOf(f.password_enc)).toBe('');
  });
});
