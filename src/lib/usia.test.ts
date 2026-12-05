import { describe, expect, it } from 'vitest';
import { umurDariTglLahir, usiaCetak } from './usia';

/* Keluhan pemilik 2026-12-05: kandidat yang sudah 21 tahun masih tercetak 20
   di CV. Akarnya kolom `umur` disimpan sekali dan tidak pernah dihitung ulang.
   Tes ini mengunci aturannya di satu tempat. */
describe('umurDariTglLahir', () => {
  const acuan = new Date(2026, 11, 5); // 5 Desember 2026

  it('menghitung tahun penuh, bukan selisih tahun saja', () => {
    // Ulang tahun 24 Mei sudah lewat -> 21, walaupun selisih tahun 21.
    expect(umurDariTglLahir('2005-05-24', acuan)).toBe('21');
    // Lahir 31 Desember 2005: belum ulang tahun pada 5 Desember -> masih 20.
    expect(umurDariTglLahir('2005-12-31', acuan)).toBe('20');
    // Tepat pada hari ulang tahun -> bertambah.
    expect(umurDariTglLahir('2005-12-05', acuan)).toBe('21');
  });

  it('menerima tanggal yang diketik tangan (DD/MM/YYYY dan DD-MM-YYYY)', () => {
    expect(umurDariTglLahir('24/05/2005', acuan)).toBe('21');
    expect(umurDariTglLahir('24-05-2005', acuan)).toBe('21');
    expect(umurDariTglLahir('2005/05/24', acuan)).toBe('21');
  });

  it('menolak tanggal yang tidak ada — jangan mengarang usia', () => {
    expect(umurDariTglLahir('2024-02-31', acuan)).toBe('');
    expect(umurDariTglLahir('2005-13-01', acuan)).toBe('');
    expect(umurDariTglLahir('', acuan)).toBe('');
    expect(umurDariTglLahir('-', acuan)).toBe('');
    expect(umurDariTglLahir('bukan tanggal', acuan)).toBe('');
  });

  it('menolak tanggal di masa depan dan usia yang mustahil', () => {
    expect(umurDariTglLahir('2030-01-01', acuan)).toBe('');
    expect(umurDariTglLahir('1800-01-01', acuan)).toBe('');
  });
});

describe('usiaCetak', () => {
  it('memakai hasil hitung dan MENGABAIKAN angka tersimpan yang basi', () => {
    expect(usiaCetak('2005-05-24', '20', new Date(2026, 11, 5))).toBe('21');
  });

  it('jatuh ke angka tersimpan kalau tanggal lahir tidak ada', () => {
    expect(usiaCetak('', '33', new Date(2026, 11, 5))).toBe('33');
    expect(usiaCetak('-', '33', new Date(2026, 11, 5))).toBe('33');
  });

  it('kosong kalau keduanya tidak ada', () => {
    expect(usiaCetak('', '', new Date(2026, 11, 5))).toBe('');
    expect(usiaCetak(undefined, null, new Date(2026, 11, 5))).toBe('');
  });
});
