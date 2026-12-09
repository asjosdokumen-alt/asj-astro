// ==========================================
// TESTS: CSP yang DITEGAKKAN harus mengizinkan setiap frame pihak ketiga
//
// KENAPA INI ADA
//   Sampai 2026-12-09 `netlify.toml` mengirim `Content-Security-Policy-Report-Only`
//   — tidak memblokir apa pun. Alasannya waktu itu benar: kebijakan yang sama
//   sekali dipaksakan akan MEMATIKAN peta di beranda, karena `frame-src` tidak
//   disebut sehingga jatuh ke `default-src 'self'` (terukur: 0 permintaan ke
//   google.com/maps, 1 pelanggaran "Framing 'https://www.google.com/'").
//
//   Kebijakan sekarang ditegakkan, dan satu-satunya hal yang menjaganya tetap
//   benar adalah daftar asal-usul di dalam string itu. Kalau seseorang
//   menghapus `frame-src` — atau memindahkan header kembali ke Report-Only —
//   tidak ada yang merah: petanya hanya hilang, tanpa error, tanpa 404, dan
//   yang terlihat adalah kotak kosong di halaman profil.
//
//   Karena itu tes ini membaca TIGA berkas dan membandingkannya: kebijakan,
//   sumber URL peta, dan pembangun URL pratinjau Drive. Menambah embed baru
//   berarti menambah asal-usulnya di sini juga — dan itulah intinya.
// ==========================================
import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

const root = process.cwd();
const read = (p: string) => readFileSync(join(root, p), 'utf8');
const TOML = read('netlify.toml');

/** Nilai header yang DITEGAKKAN (bukan Report-Only). */
function csp(): string {
  const m = TOML.match(/^\s*Content-Security-Policy = "([^"]+)"/m);
  if (!m) throw new Error('Content-Security-Policy (enforcing) tidak ada di netlify.toml');
  return m[1];
}

describe('CSP — header yang ditegakkan', () => {
  it('ditegakkan, bukan report-only, dan tetap berakar default-src self', () => {
    expect(TOML).not.toMatch(/Content-Security-Policy-Report-Only/);
    expect(csp()).toContain("default-src 'self'");
  });

  it('mengizinkan frame peta Google yang benar-benar dipasang beranda', () => {
    // Asal-usulnya diambil dari kode yang MEMASANG frame, bukan dari komentar:
    // kalau peta pindah ke host lain, tes ini menuntut kebijakannya ikut pindah.
    const profile = read('src/lib/companyProfile.ts');
    expect(profile).toContain('https://www.google.com/maps');
    expect(csp()).toContain('https://www.google.com');
  });

  it('mengizinkan frame pratinjau Drive di modal dokumen admin', () => {
    const modal = read('src/components/DocumentPreviewModal.tsx');
    expect(modal).toContain('drivePreviewUrl');
    expect(modal).toContain('https://drive.google.com/file/d/');
    expect(csp()).toContain('https://drive.google.com');
  });

  it('mengizinkan iframe srcdoc (render Excel/Word) dan media lokal', () => {
    // `frame-src 'self'` yang menutup `about:srcdoc` akan mematikan pratinjau
    // spreadsheet/dokumen di panel admin. Diverifikasi 2026-12-09: srcdoc tetap
    // dirender di bawah kebijakan ini.
    expect(csp()).toContain("frame-src 'self'");
    expect(csp()).toContain("media-src 'self'");
  });
});
