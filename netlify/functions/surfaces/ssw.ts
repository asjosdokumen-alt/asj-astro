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
 * DATA TIDAK LAGI DI DALAM BUNDLE (2026-11-21, lanjutan)
 * -----------------------------------------------------
 * Banknya kini JSON build-time di `_lib/kotoba/ssw-data/` — dihasilkan
 * `deliverables/bank-ssw-json.mjs` dari `_lib/kotoba/ssw.ts` (sumber kebenaran
 * tetap TS; tes bank membandingkan keduanya). Alasannya bukan hanya ukuran:
 * data statis tidak butuh Postgres, dan compute Neon adalah kuota yang sudah
 * pernah habis sampai project di-pause (`docs/DB_SPLIT_CORE_COMPUTE.md` §5 P2
 * mencatat "bank soal statis → JSON build-time" sebagai rencananya sendiri).
 *
 * Dua bentuk permintaan, satu gerbang:
 *   getBankSsw(wa)          → manifest 16 bidang (tanpa kata) + jumlah
 *   getBankSsw(wa, bidang)  → satu bidang LENGKAP dengan katanya
 * Dengan begitu satu kunjungan hanya mengunduh bidang yang dibuka (5-96 KB),
 * bukan 341 KB sekaligus, dan entry ini tetap kecil.
 *
 * Gerbangnya TETAP `tolakKecualiSiswa` — satu penjaga, satu tempat. Daftar
 * bidang juga tetap TERTUTUP: `id` dari klien dicocokkan ke manifest, bukan
 * dipakai menyusun path. Tanpa itu `../` cukup untuk membaca berkas lain.
 */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { tolakKecualiSiswa } from '../_lib/siswa-gate';

/** Satu bidang tanpa daftar kata — bentuk yang dikirim sebagai manifest. */
interface BidangRingkas {
  id: string;
  nama: string;
  namaJp: string;
  ringkas: string;
  jumlah: number;
}

const DATA_DIR = join(process.cwd(), 'netlify/functions/_lib/kotoba/ssw-data');

/**
 * Cache per instance. Isinya data statis yang hanya berubah saat deploy, jadi
 * tidak ada alasan membacanya ulang di setiap permintaan; instance yang di-reuse
 * menghemat satu `readFileSync` + `JSON.parse` (terukur ~1 ms untuk 96 KB).
 */
const cache = new Map<string, unknown>();

function bacaJson<T>(nama: string): T | null {
  const ada = cache.get(nama);
  if (ada !== undefined) return ada as T;
  try {
    const isi = JSON.parse(readFileSync(join(DATA_DIR, nama), 'utf8')) as T;
    cache.set(nama, isi);
    return isi;
  } catch {
    /* Berkas tidak ada / rusak: JANGAN menebak. Pemanggil membalas galat, dan
       tes `kotoba-bank` memastikan berkasnya memang selalu ikut ter-deploy. */
    return null;
  }
}

export const SSW_ACTIONS: Record<
  string,
  (payload: unknown[], sessionToken?: string) => Promise<unknown>
> = {
  getBankSsw: async (p: unknown[], s?: string) => {
    const wa = String(p?.[0] ?? '').trim();
    const tolak = await tolakKecualiSiswa(s, wa);
    if (tolak) return tolak;

    const diminta = String(p?.[1] ?? '').trim();
    const manifest = bacaJson<{ jumlah: number; bidang: BidangRingkas[] }>('manifest.json');
    if (!manifest) {
      return { success: false, error: 'BANK_SSW_TIDAK_ADA', message: 'Data bank SSW tidak ditemukan.' };
    }

    if (!diminta) {
      return { success: true, wa, isVip: true, jumlah: manifest.jumlah, bidang: manifest.bidang };
    }

    /* Daftar TERTUTUP: id harus salah satu yang ada di manifest. */
    const dikenal = manifest.bidang.some((b) => b.id === diminta);
    if (!dikenal) {
      return { success: false, error: 'BIDANG_TIDAK_DIKENAL', message: `Bidang "${diminta}" tidak ada.` };
    }

    const satu = bacaJson<BidangRingkas & { kata: unknown[] }>(`${diminta}.json`);
    if (!satu) {
      return { success: false, error: 'BANK_SSW_TIDAK_ADA', message: 'Data bidang tidak ditemukan.' };
    }
    return { success: true, wa, isVip: true, jumlah: satu.kata.length, bidang: [satu] };
  },
};
