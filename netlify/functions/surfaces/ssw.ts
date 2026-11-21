/**
 * surfaces/ssw.ts — bank kosakata 16 bidang kerja (特定技能), entry SENDIRI.
 *
 * KENAPA DIPISAH DARI `kotoba.ts` (2026-11-21)
 * --------------------------------------------
 * `kotoba.js` menanggung empat bank sekaligus (buku, SSW, N5, matematika).
 * Setelah bank SSW dilengkapi 2.024 -> 3.005 kata, entry itu terukur
 * **626,9 KB** dan melewati plafon keras 600 KB — plafon yang justru ada untuk
 * menangkap entry sempit yang tidak sengaja menarik seluruh router.
 *
 * Menaikkan plafonnya bukan pilihan: entry yang salah menarik router terukur
 * ~690 KB, jadi plafon 700 KB akan memaafkan persis regresi yang gate itu jaga.
 * Yang benar adalah memisahkan datanya, sama seperti `kotoba` dipisahkan dari
 * `ai-chat` pada 2026-11-05 karena alasan yang sama.
 *
 * Gerbangnya TETAP `tolakKecualiSiswa` — satu penjaga, satu tempat.
 *
 * `bidang` diambil dari daftar tertutup di `_lib/kotoba/ssw.ts`; argumen dari
 * klien TIDAK dipakai untuk memilih data, jadi tidak ada jalur "kirim id
 * sembarang" ke data lain.
 */
import { tolakKecualiSiswa } from '../_lib/siswa-gate';

export const SSW_ACTIONS: Record<
  string,
  (payload: unknown[], sessionToken?: string) => Promise<unknown>
> = {
  getBankSsw: async (p: unknown[], s?: string) => {
    const wa = String(p?.[0] ?? '').trim();
    const tolak = await tolakKecualiSiswa(s, wa);
    if (tolak) return tolak;
    const { BIDANG_SSW, JUMLAH_SSW } = await import('../_lib/kotoba/ssw');
    return {
      success: true,
      wa,
      isVip: true,
      jumlah: JUMLAH_SSW,
      bidang: BIDANG_SSW,
    };
  },
};
