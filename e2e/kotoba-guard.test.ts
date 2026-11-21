/**
 * TESTS: gerbang server bank kosakata — `getBankKotoba` (surfaces/ai.ts).
 *
 * KENAPA ADA
 * ----------
 * `KotobaGame` punya gerbang login dan kartu "khusus siswa", tapi keduanya
 * hanya cermin: yang menentukan adalah apakah SERVER mengirim banknya. Sebelum
 * tes ini, tidak ada satu pun yang memanggil `getBankKotoba`, jadi gerbangnya
 * bisa dibalik (mis. `requireAdmin` dilonggarkan, atau `tolakKecualiSiswa`
 * dilewati "sementara") dan seluruh suite tetap hijau sementara 216 kosakata
 * mengalir ke kandidat biasa.
 *
 * ATURAN YANG DIKUNCI (sama dengan `/wawancara`, keputusan pemilik 2026-10-26):
 *   • tanpa sesi            → ditolak, tanpa satu kata pun;
 *   • kandidat bukan siswa  → ditolak dengan `isVip:false` (BUKAN
 *                             `sessionInvalid`, supaya UI bisa membedakan
 *                             "belum login" dari "bukan siswa");
 *   • kandidat siswa ASJ    → boleh, dan banknya benar-benar dikirim;
 *   • admin                 → boleh untuk WA siapa pun (panel TabPelamar);
 *   • status tidak terbaca  → "gagal memeriksa", bukan menuduh "bukan siswa".
 *
 * KENAPA DI `e2e/`: berkas `.test.ts` di dalam `netlify/functions/` ikut
 * dianggap function oleh Netlify, dan berkas `.ts` baru di sana memindahkan
 * counter beku `indexer`. Tier `e2e` tidak menghitung `.ts` (R13f-bis).
 */
import { describe, it, expect, vi, beforeEach } from 'vitest';

const SISWA = '628999170623';
const BIASA = '628111222333';

const { bankMock } = vi.hoisted(() => ({
  bankMock: { statusVip: vi.fn() },
}));

vi.mock('../netlify/functions/contexts/identity', () => ({
  requireAdmin: (t: string) =>
    t === 'tok-admin'
      ? { token: { role: 'admin' } }
      : { error: { success: false, sessionInvalid: true, message: 'Sesi admin tidak valid' } },
  isOwnerOrAdmin: (t: string | undefined, wa: string) =>
    t === 'tok-admin' || (t === 'tok-siswa' && wa === SISWA) || (t === 'tok-biasa' && wa === BIASA),
}));

vi.mock('../netlify/functions/_lib/wawancara/bank', () => bankMock);

// Bank soal pindah ke surface sendiri 2026-11-05 (ai-chat.js 603,5 → 243 KB).
// Gerbangnya tetap sama; yang berubah hanya modul yang mengekspornya.
const { KOTOBA_ACTIONS: AI_ACTIONS } = await import('../netlify/functions/surfaces/kotoba');
/* `getBankSsw` pindah ke surface sendiri 2026-11-21 (banknya 3.005 kata, dan
   `kotoba.js` melewati plafon 600 KB). Gerbangnya tetap sama — yang diuji di
   sini perilakunya, bukan berkas mana yang menampungnya. */
const { SSW_ACTIONS } = await import('../netlify/functions/surfaces/ssw');

describe('getBankKotoba — siswa ASJ saja', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    bankMock.statusVip.mockImplementation(async (wa: string) => wa === SISWA);
  });

  it('tanpa sesi: ditolak, dan bank tidak dikirim', async () => {
    const r = (await AI_ACTIONS.getBankKotoba([SISWA], undefined)) as Record<string, unknown>;
    expect(r.success).toBe(false);
    expect(r.sessionInvalid).toBe(true);
    expect(r.kosakata).toBeUndefined();
  });

  it('kandidat login yang bukan siswa: ditolak dengan isVip:false, tanpa satu kata pun', async () => {
    const r = (await AI_ACTIONS.getBankKotoba([BIASA], 'tok-biasa')) as Record<string, unknown>;
    expect(r.success).toBe(false);
    expect(r.isVip).toBe(false);
    /* Bukan "sesi tidak valid": UI harus bisa membedakan dari belum login. */
    expect(r.sessionInvalid).toBeUndefined();
    expect(r.kosakata).toBeUndefined();
  });

  it('kandidat siswa ASJ: boleh, dan banknya benar-benar dikirim', async () => {
    const r = (await AI_ACTIONS.getBankKotoba([SISWA], 'tok-siswa')) as Record<string, unknown>;
    expect(r.success).toBe(true);
    expect(r.isVip).toBe(true);
    const kata = r.kosakata as Array<Record<string, unknown>>;
    /* Bukan sekadar "ada array": harus ada isinya, kalau tidak gerbangnya
       lulus hanya karena mengirim daftar kosong. */
    expect(kata.length).toBeGreaterThan(200);
    expect(typeof r.jumlah).toBe('number');
    expect(r.jumlah).toBe(kata.length);
    /* Bentuk satu baris — kunci-kunci ini yang dibaca KotobaGame. */
    const satu = kata[0];
    for (const f of ['b', 'pos', 'k', 'h', 'r', 'id']) expect(satu).toHaveProperty(f);
    /* Dan daftar bab diturunkan dari data, bukan ditulis 1..25. */
    expect(Array.isArray(r.bab)).toBe(true);
    expect((r.bab as number[]).length).toBeGreaterThan(0);
  });

  it('admin: boleh untuk WA siapa pun (panel TabPelamar)', async () => {
    const r = (await AI_ACTIONS.getBankKotoba([BIASA], 'tok-admin')) as Record<string, unknown>;
    expect(r.success).toBe(true);
  });

  it('kandidat tidak bisa membuka WA orang lain, walau dia sendiri siswa', async () => {
    const r = (await AI_ACTIONS.getBankKotoba([BIASA], 'tok-siswa')) as Record<string, unknown>;
    expect(r.success).toBe(false);
    expect(r.sessionInvalid).toBe(true);
  });

  it('pemeriksaan status gagal (DB mati) tidak menuduh kandidat "bukan siswa"', async () => {
    bankMock.statusVip.mockResolvedValue(null);
    const r = (await AI_ACTIONS.getBankKotoba([SISWA], 'tok-siswa')) as Record<string, unknown>;
    expect(r.success).toBe(false);
    expect(r.isVip).toBeUndefined();
    expect(String(r.message)).toMatch(/Gagal memeriksa status siswa/);
  });
});

/**
 * Bank BIDANG KERJA (SSW) — penjaga yang sama, endpoint terpisah.
 *
 * KENAPA TES INI ADA, padahal `getBankKotoba` sudah diuji di atas: penjaga yang
 * dipakai bersama hanya aman kalau SETIAP endpoint yang memakainya diuji.
 * Kalau `getBankSsw` ditambahkan tanpa tes, seseorang bisa menyalin aksinya dan
 * lupa memanggil `tolakKecualiSiswa` — dan 382 kata bidang mengalir ke kandidat
 * biasa tanpa satu gate pun berbunyi. Persis lubang yang ditutup tes di atas
 * untuk bank buku.
 */
describe('getBankSsw — siswa ASJ saja', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    bankMock.statusVip.mockImplementation(async (wa: string) => wa === SISWA);
  });

  it('tanpa sesi: ditolak, dan tidak ada satu bidang pun terkirim', async () => {
    const r = (await SSW_ACTIONS.getBankSsw([SISWA], undefined)) as Record<string, unknown>;
    expect(r.success).toBe(false);
    expect(r.sessionInvalid).toBe(true);
    expect(r.bidang).toBeUndefined();
  });

  it('kandidat bukan siswa: ditolak dengan isVip:false, tanpa data bidang', async () => {
    const r = (await SSW_ACTIONS.getBankSsw([BIASA], 'tok-biasa')) as Record<string, unknown>;
    expect(r.success).toBe(false);
    expect(r.isVip).toBe(false);
    expect(r.sessionInvalid).toBeUndefined();
    expect(r.bidang).toBeUndefined();
  });

  it('kandidat siswa: manifest 16 bidang terkirim, TANPA kata', async () => {
    const r = (await SSW_ACTIONS.getBankSsw([SISWA], 'tok-siswa')) as Record<string, unknown>;
    expect(r.success).toBe(true);
    expect(r.isVip).toBe(true);
    const bidang = r.bidang as Array<Record<string, unknown>>;
    expect(bidang.length).toBe(16);
    /* Manifest sengaja TIDAK membawa kata: 3.005 kata = 341 KB, sedangkan satu
       kunjungan hanya butuh satu bidang. Yang diperiksa di sini justru
       ketiadaan `kata` — kalau ia muncul lagi, berarti pemisahan tahap dua
       diam-diam dibatalkan dan payload kembali penuh. */
    for (const b of bidang) {
      expect(b.kata).toBeUndefined();
      expect(typeof b.id).toBe('string');
      expect(typeof b.namaJp).toBe('string');
      expect(typeof b.jumlah).toBe('number');
      expect(b.jumlah as number).toBeGreaterThan(14);
    }
    expect(typeof r.jumlah).toBe('number');
    expect(r.jumlah).toBe(bidang.reduce((n, b) => n + (b.jumlah as number), 0));
  });

  it('kandidat siswa: satu bidang lengkap dengan katanya', async () => {
    const r = (await SSW_ACTIONS.getBankSsw([SISWA, 'kensetsu'], 'tok-siswa')) as Record<
      string,
      unknown
    >;
    expect(r.success).toBe(true);
    const bidang = r.bidang as Array<Record<string, unknown>>;
    expect(bidang).toHaveLength(1);
    expect(bidang[0].id).toBe('kensetsu');
    const kata = bidang[0].kata as Array<Record<string, unknown>>;
    expect(kata.length).toBeGreaterThan(14);
    for (const f of ['b', 'cat', 'pos', 'k', 'h', 'r', 'id']) expect(kata[0]).toHaveProperty(f);
    expect(r.jumlah).toBe(kata.length);
  });

  it('id bidang di luar daftar ditolak, bukan dibaca sebagai path', async () => {
    const r = (await SSW_ACTIONS.getBankSsw([SISWA, '../ssw'], 'tok-siswa')) as Record<
      string,
      unknown
    >;
    expect(r.success).toBe(false);
    expect(String(r.error)).toBe('BIDANG_TIDAK_DIKENAL');
  });

  it('kandidat tidak bisa membuka WA orang lain, walau dia sendiri siswa', async () => {
    const r = (await SSW_ACTIONS.getBankSsw([BIASA], 'tok-siswa')) as Record<string, unknown>;
    expect(r.success).toBe(false);
    expect(r.sessionInvalid).toBe(true);
  });

  it('pemeriksaan status gagal (DB mati) tidak menuduh kandidat "bukan siswa"', async () => {
    bankMock.statusVip.mockResolvedValue(null);
    const r = (await SSW_ACTIONS.getBankSsw([SISWA], 'tok-siswa')) as Record<string, unknown>;
    expect(r.success).toBe(false);
    expect(r.isVip).toBeUndefined();
    expect(String(r.message)).toMatch(/Gagal memeriksa status siswa/);
  });
});
