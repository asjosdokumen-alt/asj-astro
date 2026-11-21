/**
 * KotobaGame.test.tsx — tab Kamus harus MUNCUL, bukan cuma "ada di DOM".
 *
 * KENAPA TES INI ADA
 *   2026-11-21 pemilik mengirim tangkapan layar: tab Kamus aktif (ungu), filter
 *   dan papan skor tampil, tetapi tidak ada satu kata pun. Penyebabnya bukan
 *   data — daftarnya dirender SESUDAH `</div>` arena, jadi 71 baris itu berada
 *   di bawah lipatan, di luar kartu, dan mengetuk tab tidak mengubah apa pun
 *   yang terlihat.
 *
 *   Yang dijaga di sini BUKAN "komponennya tidak crash", melainkan dua hal yang
 *   membuat bug itu tidak bisa kembali:
 *     1. daftar kamus benar-benar tergambar saat mode = kamus;
 *     2. ia berada DI DALAM `.arc` dan SEBELUM papan skor — urutan yang membuat
 *        mengetuk tab langsung memperlihatkan isinya.
 *
 *   Tes ini tidak mengukur posisi piksel; itu tugas tangkapan layar. Yang ia
 *   jaga adalah struktur yang membuat posisi itu benar.
 */
import { render, screen, fireEvent, waitFor, cleanup } from '@testing-library/preact';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import KotobaGame from './KotobaGame';

const BANK = {
  success: true,
  isVip: true,
  bab: [1, 2],
  kosakata: [
    { k: '私', h: 'わたし', r: 'watashi', id: 'saya', pos: 'noun', b: 1 },
    { k: '学生', h: 'がくせい', r: 'gakusei', id: 'pelajar', pos: 'noun', b: 1 },
    { k: '行く', h: 'いく', r: 'iku', id: 'pergi', pos: 'verb', b: 2 },
  ],
  n5: [],
};

vi.mock('../Toast', () => ({ showToast: vi.fn() }));
vi.mock('../../store/i18n', async () => {
  const { atom } = await import('nanostores');
  return {
    t: (k: string) => k,
    langStore: atom<'id' | 'jp'>('id'),
    toggleLang: vi.fn(),
    useLang: () => 'id',
  };
});
vi.mock('../../lib/apiClient', () => ({ apiClient: vi.fn(async () => BANK), default: {} }));
vi.mock('../../lib/skorGame', () => ({
  ambilPapanGame: vi.fn(async () => []),
  bolehKirim: vi.fn(() => false),
  kirimSkor: vi.fn(async () => ({ success: true })),
}));
vi.mock('../../lib/tts', () => ({ bunyi: vi.fn() }));
vi.mock('../../store/authReactive', () => ({
  authStore: {
    get: () => ({
      role: 'admin',
      name: 'ADMIN',
      wa: '',
      sessionToken: 't',
      refreshToken: 'r',
      isLoggedIn: true,
      lastChecked: 0,
    }),
  },
}));

describe('KotobaGame · tab Kamus', () => {
  beforeEach(() => localStorage.clear());
  afterEach(() => cleanup());

  it('menggambar daftar kata di dalam arena, sebelum papan skor', async () => {
    render(<KotobaGame adminMode waTarget="628123456789" />);

    const tab = await screen.findByRole('button', { name: 'kotoba.mode_kamus' });
    fireEvent.click(tab);

    const daftar = await waitFor(() => {
      const ul = document.querySelector('ul.kotoba-lembar');
      expect(ul).not.toBeNull();
      return ul as HTMLElement;
    });

    expect(daftar.querySelectorAll('li')).toHaveLength(BANK.kosakata.length);
    expect(daftar.textContent).toContain('私');

    /* 1. Di dalam arena — kalau dirender di luar `.arc`, ia kembali berada di
          bawah papan skor dan filter, yaitu bug 2026-11-21. */
    const arena = document.querySelector('.arc');
    expect(arena).not.toBeNull();
    expect(arena?.contains(daftar)).toBe(true);

    /* 2. Sebelum papan skor di urutan dokumen: itulah yang membuat daftar
          terlihat tanpa harus menggulir melewati papan peringkat. */
    const papan = [...document.querySelectorAll('span')].find((el) =>
      el.textContent?.includes('kotoba.papan_skor'),
    );
    expect(papan).toBeTruthy();
    if (papan) {
      const posisi = daftar.compareDocumentPosition(papan);
      expect(posisi & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    }
  });
});
