/**
 * usia.ts — umur yang DIHITUNG dari tanggal lahir, satu sumber untuk semua
 * tempat yang mencetak usia (CV AI, rirekisho admin, template CV).
 *
 * MASALAH YANG DIKUNCI
 *   `master_database_candidate.umur` adalah ANGKA YANG DISIMPAN, bukan nilai
 *   turunan. Kandidat mengisinya sekali (atau AI menyalinnya dari KTP), lalu
 *   baris itu tidak pernah berubah — sementara tanggal lahirnya tetap. Setahun
 *   kemudian CV yang dicetak masih menulis umur yang lama: pemilik 2026-12-05
 *   menemukan kandidat yang seharusnya 21 tahun masih tercetak 20.
 *
 *   Karena itu setiap pembaca yang mencetak usia harus menghitungnya ulang dari
 *   tanggal lahir, dan kolom `umur` hanya dipakai sebagai jaring ketika tanggal
 *   lahirnya kosong atau rusak. Fungsi ini yang melakukan keduanya, supaya
 *   aturan itu tidak disalin ke lima renderer dengan lima pembulatan berbeda.
 *
 * FORMAT TANGGAL
 *   Menerima `YYYY-MM-DD` (nilai `<input type="date">` dan kolom DB),
 *   `YYYY/MM/DD`, serta `DD-MM-YYYY` / `DD/MM/YYYY` yang diketik tangan.
 *   Urutan hari-dulu dipilih untuk bentuk pendek karena itu kebiasaan Indonesia;
 *   `05/12/2000` dibaca 5 Desember, bukan 12 Mei.
 */

/** Tahun, bulan (0-11), tanggal — atau `null` kalau tanggalnya tidak sah. */
function bacaTanggal(nilai: unknown): [number, number, number] | null {
  const teks = String(nilai ?? '').trim();
  if (!teks || teks === '-' || teks === '・') return null;

  const tahunDulu = /^(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})$/.exec(teks);
  const hariDulu = /^(\d{1,2})[-/.](\d{1,2})[-/.](\d{4})$/.exec(teks);
  let y: number, m: number, d: number;
  if (tahunDulu) {
    y = Number(tahunDulu[1]); m = Number(tahunDulu[2]); d = Number(tahunDulu[3]);
  } else if (hariDulu) {
    d = Number(hariDulu[1]); m = Number(hariDulu[2]); y = Number(hariDulu[3]);
  } else {
    return null;
  }
  if (m < 1 || m > 12 || d < 1 || d > 31) return null;

  // Tolak tanggal yang "menggulung": 2024-02-31 akan menjadi 2 Maret kalau
  // diserahkan ke `Date`, dan usia yang tampak masuk akal dari tanggal palsu
  // lebih berbahaya daripada sel yang kosong.
  const uji = new Date(y, m - 1, d);
  if (uji.getFullYear() !== y || uji.getMonth() !== m - 1 || uji.getDate() !== d) return null;
  return [y, m - 1, d];
}

/**
 * Umur dalam tahun penuh pada `sekarang` (default: hari ini).
 *
 * Mengembalikan `''` untuk tanggal yang tidak bisa dibaca, supaya pemanggil
 * bisa jatuh ke kolom `umur` yang tersimpan — bukan menulis angka palsu.
 */
export function umurDariTglLahir(tglLahir: unknown, sekarang: Date = new Date()): string {
  const t = bacaTanggal(tglLahir);
  if (!t) return '';
  const [y, m, d] = t;

  let umur = sekarang.getFullYear() - y;
  const belumUlangTahun =
    sekarang.getMonth() < m || (sekarang.getMonth() === m && sekarang.getDate() < d);
  if (belumUlangTahun) umur -= 1;

  return umur >= 0 && umur < 130 ? String(umur) : '';
}

/**
 * Usia untuk DICETAK: hasil hitung kalau tanggal lahirnya ada, kalau tidak
 * angka tersimpan apa adanya (digit saja). `''` kalau keduanya tidak ada.
 */
export function usiaCetak(tglLahir: unknown, umurTersimpan: unknown, sekarang?: Date): string {
  const hitung = umurDariTglLahir(tglLahir, sekarang);
  if (hitung) return hitung;
  return String(umurTersimpan ?? '').replace(/\D/g, '');
}
