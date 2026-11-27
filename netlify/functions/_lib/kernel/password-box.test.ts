/**
 * password-box — amplop password yang bisa dibaca admin.
 *
 * Yang dijaga di sini adalah KONTRAK-nya, bukan implementasinya:
 *   1. password yang disegel bisa dibuka kembali (itu satu-satunya alasan
 *      modul ini ada);
 *   2. hash bcrypt di dalamnya tetap utuh dan tetap yang dipakai login;
 *   3. baris LAMA (hash polos) tidak berubah perilakunya — tanpa ini, deploy
 *      akan mengunci semua kandidat yang sudah ada;
 *   4. amplop yang dirusak / kunci yang berbeda menghasilkan '' (panel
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
  buildStoredPassword,
  openPassword,
  passwordHashOf,
  passwordPlainOf,
  sealPassword,
} from './password-box';

const SECRET = 'rahasia-uji-2026';

describe('password-box — amplop yang bisa dibuka admin', () => {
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

  it('nilai tersimpan = amplop + hash, dan hash-nya tetap yang dipakai login', async () => {
    const hash = await bcrypt.hash('Rahasia-123', 4);
    const stored = buildStoredPassword('Rahasia-123', hash);
    expect(stored.startsWith('v1|')).toBe(true);
    // Kontrak login: bcrypt.compare HANYA boleh menerima bagian hash.
    expect(await bcrypt.compare('Rahasia-123', passwordHashOf(stored))).toBe(true);
    expect(await bcrypt.compare('salah', passwordHashOf(stored))).toBe(false);
    // Kontrak panel: admin membaca password sebenarnya.
    expect(passwordPlainOf(stored)).toBe('Rahasia-123');
  });

  it('baris LAMA (hash polos) tidak berubah: hash utuh, tidak ada yang bisa dibaca', async () => {
    const hash = await bcrypt.hash('lama-sekali', 4);
    expect(passwordHashOf(hash)).toBe(hash);
    expect(passwordPlainOf(hash)).toBe('');
    expect(await bcrypt.compare('lama-sekali', passwordHashOf(hash))).toBe(true);
  });

  it('amplop dirusak → tidak terbaca, TIDAK melempar', async () => {
    const hash = await bcrypt.hash('x', 4);
    const stored = buildStoredPassword('x', hash);
    const rusak = stored.replace(/v1\|(.{4})/, 'v1|AAAA');
    expect(() => passwordPlainOf(rusak)).not.toThrow();
    expect(passwordPlainOf(rusak)).toBe('');
    // Hash-nya tetap harus terbaca, supaya login tidak ikut mati.
    expect(passwordHashOf(rusak)).toBe(hash);
  });

  it('kunci berbeda (SESSION_SECRET diganti) → tidak terbaca, bukan teks sampah', async () => {
    const hash = await bcrypt.hash('x', 4);
    const stored = buildStoredPassword('x', hash);
    process.env.SESSION_SECRET = 'secret-lain';
    expect(passwordPlainOf(stored)).toBe('');
    // Login tetap jalan karena hash tidak terenkripsi.
    expect(await bcrypt.compare('x', passwordHashOf(stored))).toBe(true);
  });

  it('tanpa secret sama sekali → hash saja (fitur mati, login tetap jalan)', async () => {
    delete process.env.SESSION_SECRET;
    delete process.env.PASSWORD_ENC_KEY;
    const hash = await bcrypt.hash('tanpa-kunci', 4);
    const stored = buildStoredPassword('tanpa-kunci', hash);
    expect(stored).toBe(hash);
    expect(passwordHashOf(stored)).toBe(hash);
    expect(passwordPlainOf(stored)).toBe('');
  });
});
