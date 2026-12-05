// ==========================================
// TESTS: AiCvForm (C03, 2026-09-05) — login gate + simpan tanpa sesi
//
// Parity facts: backend minta sesi untuk chat (processAIChat H4 guard) DAN
// simpan (submitDataAsj admin/kandidat + owner scope); apiClient tanpa sesi
// menampilkan toast + logout + window.location.href='/' → seluruh state CV
// hilang. Fix (pola MasterFullForm): gate login saat mount tanpa sesi, guard
// di saveToDatabase (buka gate, bukan redirect), chat membawa token sesi.
// ==========================================
import { readFileSync } from 'node:fs';
import { render, screen, fireEvent, waitFor, cleanup } from '@testing-library/preact';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import AiCvForm, { parseUjian } from './AiCvForm';
import { showToast } from '../Toast';
import { apiClient } from '../../lib/apiClient';
import { uploadMany } from '../../lib/cloudinary';
import { authStore, type AuthState } from '../../store/authReactive';
import { t } from '../../store/i18n';
import { PEKERJAAN, JURUSAN, pairDisplay } from '../../lib/opsi-form';
import { navigateTo } from '../../lib/navigate';

/**
 * 15 detik (bawaan) TIDAK cukup untuk berkas ini saat suite penuh berjalan.
 *
 * Terukur 2026-10-27 dan sekali lagi di sesi yang sama: `AiCvForm.test.tsx`
 * 72/72 hijau sendirian (≈6 detik untuk seluruh berkas), tetapi satu tes —
 * `pilih TIDAK ADA → kolom nomor disembunyikan` — melewati batas 15 detik
 * ketika 266 berkas berjalan paralel. Yang habis bukan logika tesnya: setiap
 * kasus di sini me-render seluruh AiCvForm di jsdom (ratusan field), dan
 * `render()` itu yang mengantre CPU.
 *
 * Menaikkan anggarannya di SINI, bukan menggelembungkan timeout global: berkas
 * lain tetap di 15 detik, jadi tes yang benar-benar menggantung di tempat lain
 * masih ketahuan. Kalau suatu hari kasus ini butuh >40 detik SENDIRIAN, itu
 * regresi performa form — bukan alasan menaikkan angka ini lagi.
 *
 * 2026-11-21 — 40 detik ternyata sudah tidak cukup, dan yang bergerak adalah
 * BEBANNYA, bukan form-nya. Diukur ulang: tiga kasus terberat butuh 22,8 / 20,2
 * / 22,6 detik SENDIRIAN (jauh di bawah aturan 40 detik di atas), tetapi 54,4 /
 * 49,1 / 51,3 detik ketika suite penuh berjalan — 282 berkas, bukan 266 lagi.
 * Suite penuh karena itu merah 3/4.019 pada dua jalannya yang pertama, padahal
 * ketiganya hijau sendirian. Anggaran dinaikkan ke 60 detik dengan aturan lama
 * tetap berlaku: >40 detik SENDIRIAN = regresi form, bukan alasan menaikkan ini.
 */
vi.setConfig({ testTimeout: 60_000 });

vi.mock('../Toast', () => ({ showToast: vi.fn() }));
vi.mock('../../store/i18n', async () => {
  const { atom } = await import('nanostores');
  return {
    t: (k: string) => {
      if (k === 'ai_cv.verify_account') return 'Verifikasi Akun Kandidat';
      if (k === 'login.btn_masuk') return 'Masuk';
      return k;
    },
    langStore: atom<'id' | 'jp'>('id'),
    toggleLang: vi.fn(),
    useLang: () => 'id',
  };
});
vi.mock('../../lib/cloudinary', () => ({
  uploadToCloudinary: vi.fn(async (f: File) => 'https://cloud.test/' + (f && f.name || 'doc')),
  uploadMany: vi.fn(async (files: Record<string, File | null>, map: Record<string, string>) => {
    const urls: Record<string, string> = {};
    for (const [k, pk] of Object.entries(map)) {
      const f = files[k];
      if (f) urls[pk] = 'https://cloud.test/' + (f && f.name || 'doc');
    }
    return urls;
  }),
}));
vi.mock('../../lib/apiClient', () => ({ apiClient: vi.fn() }));
vi.mock('../../lib/navigate', () => ({ navigateTo: vi.fn() }));

// Jahitan `navigateTo` WAJIB bersih di setiap tes. Tanpa baris ini, panggilan
// dari tes sebelumnya terbawa ke tes berikutnya — dan di berkas ini pernah
// membuat LIMA asersi "TIDAK diarahkan" gagal gara-gara satu redirect yang sah
// di tes pertama. Urutan tes dulu menutupi kebocoran itu di berkas sebelah,
// yang justru lebih berbahaya: hijau karena kebetulan.
beforeEach(() => {
  vi.mocked(navigateTo).mockClear();
});

const fetchMock = vi.fn();

/**
 * Router `apiClient` per action.
 *
 * Komponen ini tidak lagi memanggil `fetch` sendiri, jadi tes harus memberi tahu
 * KLIEN apa yang harus dijawab. Nilai berupa `Error` akan DILEMPAR — itu cara
 * menyatakan kegagalan non-2xx (mis. `AI_UNAVAILABLE` 503), yang kini sampai ke
 * pemanggil sebagai `ApiError` dengan `.code` dan `.status`.
 */
function routeApi(map: Record<string, unknown>) {
  vi.mocked(apiClient).mockImplementation(async (action: string) => {
    const v = action in map ? map[action] : { success: true };
    if (v instanceof Error) throw v;
    return v as never;
  });
}

/** ApiError tiruan: yang penting `.code` dan `.status`, seperti klien sungguhan. */
function apiErr(message: string, code: string, status: number) {
  const e = new Error(message) as Error & { code?: string; status?: number };
  e.code = code;
  e.status = status;
  return e;
}

const GUEST: AuthState = { role: 'guest', name: '', wa: '', sessionToken: '', refreshToken: '', isLoggedIn: false, lastChecked: 0 };
const KANDIDAT: AuthState = { role: 'kandidat', name: 'Budi', wa: '081234567890', sessionToken: 'tok123', refreshToken: '', isLoggedIn: true, lastChecked: Date.now() };

describe('AiCvForm (C03) — login gate & simpan tanpa sesi', () => {
  beforeEach(() => {
    localStorage.clear();
    authStore.set({ ...GUEST });
    fetchMock.mockReset();
    vi.mocked(showToast).mockReset();
    vi.mocked(apiClient).mockReset();
    vi.mocked(apiClient).mockResolvedValue({ success: true } as any);
    vi.stubGlobal('fetch', fetchMock);
  });
  afterEach(() => {
    cleanup();
    vi.unstubAllGlobals();
  });

  it('tanpa sesi → gate login tampil saat mount, TANPA panggilan API (tidak redirect / tidak drop CV)', () => {
    render(<AiCvForm />);
    expect(screen.getByText('Verifikasi Akun Kandidat')).toBeTruthy();
    expect(screen.getByPlaceholderText('08xxxxxxxxxx')).toBeTruthy();
    // Chat & tombol simpan di belakang gate — tidak bisa diakses tanpa login
    expect(screen.queryByRole('button', { name: 'button.save_db' })).toBeNull();
    expect(fetchMock).not.toHaveBeenCalled();
    expect(apiClient).not.toHaveBeenCalled();
  });

  // §4.1(a): the gate used to be a `.u-modal-shell` with no semantics at all.
  // It is a WALL — cleared only by a successful gateLogin(), with the form
  // behind it not rendered — so the contract it owes is "announce + trap", not
  // "close". Both halves are asserted, because a role without the trap would
  // be the same false claim §25 removed from RejectMailModal.
  it('gate login memenuhi kontrak overlay: role=dialog + aria-modal + nama yang RESOLVE', () => {
    render(<AiCvForm />);
    const shell = document.querySelector('.u-modal-shell') as HTMLElement | null;
    if (!shell) throw new Error('gate rendered without a .u-modal-shell');
    expect(shell.getAttribute('role')).toBe('dialog');
    expect(shell.getAttribute('aria-modal')).toBe('true');
    // The gate has no <h1>-<h6> (its title is a styled <div>), so the name can
    // only come from `label`. Asserted against the rendered attribute, not the
    // source — a dangling aria-labelledby would silently yield no name.
    expect(shell.getAttribute('aria-labelledby')).toBeNull();
    expect(shell.getAttribute('aria-label')).toBe('Verifikasi Akun Kandidat');
  });

  it('gate login TIDAK bisa ditutup dengan Escape — dinding, bukan dialog biasa', () => {
    render(<AiCvForm />);
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
    expect(document.querySelector('.u-modal-shell')).not.toBeNull();
    expect(screen.getByText('Verifikasi Akun Kandidat')).toBeTruthy();
  });

  it('login lewat gate → gate tertutup, CV hp terisi, SIMPAN DB jalan dengan sesi baru', async () => {
    // Per-action: `mockResolvedValue` untuk SEMUA action akan membuat
    // `submitDataAsj` ikut menjawab {sessionToken,user} alih-alih {success:true}.
    routeApi({ loginKandidat: { sessionToken: 'tok123', user: 'Budi' } });
    render(<AiCvForm />);
    await fireEvent.input(screen.getByPlaceholderText('08xxxxxxxxxx'), { target: { value: '081234567890' } });
    await fireEvent.input(screen.getByPlaceholderText('••••••••'), { target: { value: 'rahasia123' } });
    await fireEvent.click(screen.getByRole('button', { name: 'Masuk' }));

    await waitFor(() => expect(screen.queryByText('Verifikasi Akun Kandidat')).toBeNull());
    // KONTRAK WIRE: `loginKandidat` divalidasi dengan z.tuple([waField,
    // passwordField]) di kernel/validate.ts — payload-nya DUA PRIMITIF, bukan
    // satu objek. Bentuk lama `[{wa,password}]` ditolak zod dengan "Array must
    // contain at least 2 element(s)", jadi gate ini selalu gagal dan user selalu
    // melihat "Password salah atau akun tidak ditemukan." LoginModal — yang
    // memakai [wa, password] — memang jalan; hanya kedua gate ini yang menyimpang.
    const login = vi.mocked(apiClient).mock.calls.find((c) => c[0] === 'loginKandidat');
    if (!login) throw new Error('loginKandidat tidak dipanggil');
    expect(login[1]).toEqual(['081234567890', 'rahasia123']);
    // Gerbang login TIDAK boleh menuntut sesi (itu justru yang sedang dibuat) dan
    // tidak boleh logout+redirect global saat gagal.
    expect(login[2]).toEqual({ requireAuth: false, onSessionInvalid: 'throw', silent: true });
    // Tidak ada lagi fetch mentah dari komponen ini.
    expect(fetchMock).not.toHaveBeenCalled();

    await fireEvent.click(screen.getByRole('button', { name: 'button.save_db' }));
    await waitFor(() =>
      expect(vi.mocked(apiClient).mock.calls.some((c) => c[0] === 'submitDataAsj')).toBe(true),
    );
    const save = vi.mocked(apiClient).mock.calls.find((c) => c[0] === 'submitDataAsj')!;
    const savedArg = (save[1] as Array<{ context: { wa: string } }>)[0];
    expect(savedArg.context.wa).toBe('081234567890');
    expect(showToast).toHaveBeenCalledWith('toast.saved', 'success');
  });

  it('sudah login → tanpa gate; SIMPAN DB dengan WA kosong → toast validasi, tanpa API', async () => {
    authStore.set({ ...KANDIDAT });
    render(<AiCvForm />);
    expect(screen.queryByText('Verifikasi Akun Kandidat')).toBeNull();
    await fireEvent.click(screen.getByRole('button', { name: 'button.save_db' }));
    expect(showToast).toHaveBeenCalledWith('Nomor WA belum diisi.', 'error');
    // §6 gap 2: kandidat yang sudah login memang memicu SATU panggilan penjaga
    // (getAppData) saat mount — yang tidak boleh terjadi adalah SIMPAN.
    expect(vi.mocked(apiClient).mock.calls.some((c) => c[0] === 'submitDataAsj')).toBe(false);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('sesi hilang di tengah → SIMPAN DB membuka gate, TANPA redirect (fetch/API tidak dipanggil)', async () => {
    authStore.set({ ...KANDIDAT });
    render(<AiCvForm />);
    authStore.set({ ...GUEST });
    await fireEvent.click(screen.getByRole('button', { name: 'button.save_db' }));
    expect(screen.getByText('Verifikasi Akun Kandidat')).toBeTruthy();
    expect(fetchMock).not.toHaveBeenCalled();
    // Sama seperti di atas: penjaga boleh memanggil getAppData, SIMPAN tidak.
    expect(vi.mocked(apiClient).mock.calls.some((c) => c[0] === 'submitDataAsj')).toBe(false);
  });

  it('chat lewat apiClient: payload currentData + giliran user ada DI DALAM history', async () => {
    authStore.set({ ...KANDIDAT });
    vi.mocked(apiClient).mockResolvedValue({ reply: 'Halo Budi!', data: {} } as never);
    render(<AiCvForm />);
    const input = screen.getByPlaceholderText('form.placeholder_chat');
    await fireEvent.input(input, { target: { value: 'Perkenalkan diriku' } });
    await fireEvent.keyDown(input, { key: 'Enter' });

    await waitFor(() =>
      expect(vi.mocked(apiClient).mock.calls.some((c) => c[0] === 'processAIChat')).toBe(true),
    );
    const call = vi.mocked(apiClient).mock.calls.find((c) => c[0] === 'processAIChat')!;
    // `requireAuth` dibiarkan default (true): backend processAIChat butuh sesi,
    // dan gate login di komponen yang menjamin sesinya ada.
    expect(call[2]).toEqual({ onSessionInvalid: 'throw', silent: true });
    const arg = (
      call[1] as Array<{
        history: Array<{ role: string; content: string }>;
        currentData: unknown;
      }>
    )[0];
    // KONTRAK PAYLOAD: handler membaca `history` dan `currentData`. Kunci `cvData`
    // tidak pernah dibaca siapa pun, jadi blok "DATA KANDIDAT SAAT INI" selalu
    // kosong dan Jeklin menanyakan ulang data yang sudah ada di database.
    expect(arg.currentData).toBeDefined();
    expect(arg).not.toHaveProperty('cvData');
    // Handler juga TIDAK membaca field `message` (hanya flow/history/lang/
    // currentData), jadi giliran user harus ada DI DALAM history — kalau tidak,
    // model tidak pernah melihat apa yang baru saja diketik user.
    const history = arg.history;
    expect(history[history.length - 1]).toEqual({ role: 'user', content: 'Perkenalkan diriku' });
    // Token kini disuntik klien, bukan komponen — tidak ada fetch mentah lagi.
    expect(fetchMock).not.toHaveBeenCalled();
    await waitFor(() => expect(screen.getByText('Halo Budi!')).toBeTruthy());
  });

  it('upload gagal → toast "Gagal upload <key>: <msg>" EKSAK + TANPA submitDataAsj (error-return contract dedup)', async () => {
    routeApi({ loginKandidat: { sessionToken: 'tok123', user: 'Budi' } });
    render(<AiCvForm />);
    await fireEvent.input(screen.getByPlaceholderText('08xxxxxxxxxx'), { target: { value: '081234567890' } });
    await fireEvent.input(screen.getByPlaceholderText('••••••••'), { target: { value: 'rahasia123' } });
    await fireEvent.click(screen.getByRole('button', { name: 'Masuk' }));
    await waitFor(() => expect(screen.queryByText('Verifikasi Akun Kandidat')).toBeNull());
    // Bentuk nyata error uploadMany: Error + key file (UploadCollectionError).
    const uploadErr = new Error('Upload Cloudinary gagal (HTTP 500): boom') as Error & { key?: string };
    uploadErr.key = 'foto';
    vi.mocked(uploadMany).mockRejectedValueOnce(uploadErr);
    await fireEvent.click(screen.getByRole('button', { name: 'button.save_db' }));
    await waitFor(() => expect(showToast).toHaveBeenCalledWith('Gagal upload foto: Upload Cloudinary gagal (HTTP 500): boom', 'error'));
    // return path: submitDataAsj tidak pernah dipanggil. Login SENDIRI memang
    // lewat apiClient, jadi yang diperiksa adalah action-nya, bukan jumlah panggilan.
    expect(vi.mocked(apiClient).mock.calls.some((c) => c[0] === 'submitDataAsj')).toBe(false);
  });
});

// ==========================================
// TESTS: status paspor/SIM (paritas ai_form.html:150-151)
//
// Legacy punya <select id="f_paspor_status"> + <select id="f_sim_status">
// (— / ADA / TIDAK ADA) yang nilainya ditulis ke identitas.paspor_status dan
// identitas.sim_status. Astro tidak pernah mem-port-nya: pertanyaan "kandidat
// punya paspor/SIM atau tidak" hilang total, dan kolom nomor kosong jadi ambigu
// (tidak diisi vs memang tidak punya).
//
// Satu perilaku legacy yang SENGAJA tidak diikuti: legacy men-default status ke
// `TIDAK ADA` saat data kosong, lalu syncSimPasporVisibility() mengosongkan
// nomor yang baru dimuat → nomor paspor tersimpan hilang. Dijaga tes terakhir.
// ==========================================
describe('AiCvForm — status paspor/SIM (paritas ai_form.html:150-151)', () => {
  beforeEach(() => {
    localStorage.clear();
    authStore.set({ ...KANDIDAT });
    fetchMock.mockReset();
    vi.mocked(showToast).mockReset();
    vi.mocked(apiClient).mockReset();
    vi.mocked(apiClient).mockResolvedValue({ success: true } as any);
    vi.mocked(uploadMany).mockClear();
    vi.stubGlobal('fetch', fetchMock);
  });
  afterEach(() => {
    cleanup();
    vi.unstubAllGlobals();
  });

  /** Buka gate login supaya cv.hp terisi (tanpa hp, saveToDatabase berhenti). */
  async function loginViaGate() {
    authStore.set({ ...GUEST }); // gate hanya muncul tanpa sesi
    // Login kini lewat apiClient. Token WAJIB non-kosong: saveToDatabase menolak
    // jalan tanpa `sessionToken`, jadi gate tidak akan benar-benar "lewat".
    routeApi({ loginKandidat: { sessionToken: 'tok123', user: 'Budi' } });
    render(<AiCvForm />);
    await fireEvent.input(screen.getByPlaceholderText('08xxxxxxxxxx'), { target: { value: '081234567890' } });
    await fireEvent.input(screen.getByPlaceholderText('••••••••'), { target: { value: 'rahasia123' } });
    await fireEvent.click(screen.getByRole('button', { name: 'Masuk' }));
    await waitFor(() => expect(screen.queryByText('Verifikasi Akun Kandidat')).toBeNull());
  }

  const statusValues = (sel: HTMLSelectElement) => [...sel.options].map((o) => o.value);  /** Payload `submitDataAsj`. Dicari per-action: sejak login juga lewat
   *  apiClient, `calls[0]` bukan lagi panggilan simpan. */
  const savedPayload = (): { identitas: Record<string, string> } => {
    const call = vi.mocked(apiClient).mock.calls.find((c) => c[0] === 'submitDataAsj');
    if (!call) throw new Error('submitDataAsj tidak dipanggil');
    return (call[1] as Array<{ identitas: Record<string, string> }>)[0];
  };

  it('riwayat kerja: centang "masih bekerja" menulis sentinel SEKARANG, bukan tanggal palsu', async () => {
    /* Pemilik 2026-11-13: "在職中 untuk riwayat kerja gak ada pilihannya ya".
       Sentinel `SEKARANG` sudah ada di `cvPeriod.ts` dan sudah dibaca renderer,
       tetapi tidak ada kontrol yang bisa menuliskannya — jadi kandidat yang masih
       bekerja tidak punya cara menyatakannya. */
    await loginViaGate();
    // Baris pekerjaan hanya ikut terkirim kalau perusahaan/jabatannya terisi.
    await fireEvent.input(screen.getByLabelText('ai_cv.row_perusahaan'), { target: { value: 'PT SAKURA' } });

    const tahunKeluar = document.getElementById('ai-job-keluar-0-year') as HTMLSelectElement;
    expect(tahunKeluar.disabled).toBe(false);

    const cb = screen.getByLabelText('ai_cv.row_masih_bekerja') as HTMLInputElement;
    expect(cb.checked).toBe(false);
    await fireEvent.click(cb);
    expect(cb.checked).toBe(true);
    // Kedua select mati selama sentinel aktif — sentinel bukan tanggal.
    expect(tahunKeluar.disabled).toBe(true);
    expect((document.getElementById('ai-job-keluar-0-month') as HTMLSelectElement).disabled).toBe(true);

    await fireEvent.click(screen.getByRole('button', { name: 'button.save_db' }));
    await waitFor(() =>
      expect(vi.mocked(apiClient).mock.calls.some((c) => c[0] === 'submitDataAsj')).toBe(true),
    );
    const pekerjaan = (savedPayload() as unknown as { pekerjaan: Array<Record<string, string>> }).pekerjaan;
    expect(pekerjaan[0].tahun_keluar).toBe('SEKARANG');
  });

  it('riwayat kerja: hapus centang → sentinel hilang, tanggal keluar bisa diisi lagi', async () => {
    await loginViaGate();
    await fireEvent.input(screen.getByLabelText('ai_cv.row_perusahaan'), { target: { value: 'PT SAKURA' } });
    const cb = screen.getByLabelText('ai_cv.row_masih_bekerja') as HTMLInputElement;
    await fireEvent.click(cb);
    await fireEvent.click(cb);
    expect(cb.checked).toBe(false);
    expect((document.getElementById('ai-job-keluar-0-year') as HTMLSelectElement).disabled).toBe(false);

    await fireEvent.click(screen.getByRole('button', { name: 'button.save_db' }));
    await waitFor(() =>
      expect(vi.mocked(apiClient).mock.calls.some((c) => c[0] === 'submitDataAsj')).toBe(true),
    );
    const pekerjaan = (savedPayload() as unknown as { pekerjaan: Array<Record<string, string>> }).pekerjaan;
    expect(pekerjaan[0].tahun_keluar).toBe('');
  });

  it('merender select status paspor & SIM dengan 3 opsi (— / ADA / TIDAK ADA), label lewat t()', () => {
    render(<AiCvForm />);
    const paspor = screen.getByLabelText('form.mf_paspor_status') as HTMLSelectElement;
    const sim = screen.getByLabelText('form.mf_sim_status') as HTMLSelectElement;
    expect(statusValues(paspor)).toEqual(['', 'ADA', 'TIDAK ADA']);
    expect(statusValues(sim)).toEqual(['', 'ADA', 'TIDAK ADA']);
    // Mock t() mengembalikan kunci → bukti label memang lewat t(), bukan hardcode.
    expect([...paspor.options].map((o) => o.textContent)).toEqual([
      '\u2014', 'form.mf_status_ada', 'form.mf_status_tidak_ada',
    ]);
    // Deviasi yang disengaja dari legacy: form kosong TIDAK mengklaim "TIDAK ADA"
    // (legacy men-default ke TIDAK ADA, jadi kolom nomor langsung tersembunyi dan
    // nomor yang baru dimuat ikut dikosongkan). Status kosong + kolom nomor tampil.
    expect(paspor.value).toBe('');
    expect(sim.value).toBe('');
    expect(screen.getByPlaceholderText('form.mf_ph_no_paspor')).toBeTruthy();
    expect(screen.getByPlaceholderText('form.mf_ph_no_sim')).toBeTruthy();
  });

  it('pilih TIDAK ADA → kolom nomor disembunyikan & dikosongkan; kembali ke ADA → muncul lagi', async () => {
    render(<AiCvForm />);
    const sel = screen.getByLabelText('form.mf_paspor_status') as HTMLSelectElement;
    await fireEvent.input(screen.getByPlaceholderText('form.mf_ph_no_paspor'), { target: { value: 'P123456' } });
    expect(screen.getByPlaceholderText('form.mf_ph_no_paspor')).toBeTruthy();

    await fireEvent.change(sel, { target: { value: 'TIDAK ADA' } });
    expect(screen.queryByPlaceholderText('form.mf_ph_no_paspor')).toBeNull();

    await fireEvent.change(sel, { target: { value: 'ADA' } });
    const back = screen.getByPlaceholderText('form.mf_ph_no_paspor') as HTMLInputElement;
    expect(back.value).toBe(''); // nomor ikut dikosongkan saat TIDAK ADA
  });

  it('simpan → identitas.paspor_status / sim_status ikut terkirim (bukan cuma kolom kosong)', async () => {
    await loginViaGate();
    await fireEvent.change(screen.getByLabelText('form.mf_paspor_status'), { target: { value: 'TIDAK ADA' } });
    await fireEvent.change(screen.getByLabelText('form.mf_sim_status'), { target: { value: 'ADA' } });
    await fireEvent.input(screen.getByPlaceholderText('form.mf_ph_no_sim'), { target: { value: 'SIM-99' } });

    await fireEvent.click(screen.getByRole('button', { name: 'button.save_db' }));
    await waitFor(() =>
      expect(vi.mocked(apiClient).mock.calls.some((c) => c[0] === 'submitDataAsj')).toBe(true),
    );
    const identitas = savedPayload().identitas;
    expect(identitas.paspor_status).toBe('TIDAK ADA');
    expect(identitas.paspor).toBe('');
    expect(identitas.sim_status).toBe('ADA');
    expect(identitas.sim).toBe('SIM-99');
  });

  it('bidang SSW DITURUNKAN dari baris ujian — tidak diketik dua kali', async () => {
    // Keluhan pemilik 2026-11-07: kotak "Lisensi/SSW" di atas dan baris ujian
    // "SSW LIVESTOCK" di bawah meminta fakta yang sama, dan yang bawah lebih
    // lengkap (ada 合格年月 + skor). Sekarang yang bawah jadi sumber.
    await loginViaGate();

    // Tanpa baris ujian SSW, kotak manual tetap ada — lulusan 技能実習 dengan
    // bidang yang sama dibebaskan dari uji keterampilan, jadi jalur ini nyata.
    expect(screen.getByLabelText('cv.field_lisensi_ssw')).toBeTruthy();

    await fireEvent.input(screen.getByLabelText('Jenis ujian'), {
      target: { value: 'SSW LIVESTOCK' },
    });

    // Kotak manual hilang; nilai yang akan tercetak ditampilkan sebagai teks.
    expect(screen.queryByLabelText('cv.field_lisensi_ssw')).toBeNull();
    expect(screen.getByText(/Bidang SSW \(在留資格\): LIVESTOCK/)).toBeTruthy();

    await fireEvent.click(screen.getByRole('button', { name: 'button.save_db' }));
    await waitFor(() =>
      expect(vi.mocked(apiClient).mock.calls.some((c) => c[0] === 'submitDataAsj')).toBe(true),
    );

    const p = savedPayload() as unknown as { sertifikasi: Record<string, string> };
    expect(p.sertifikasi.ssw).toBe('LIVESTOCK');
    expect(p.sertifikasi.bidang).toBe('LIVESTOCK');
  });

  it('status belum dipilih → diturunkan dari ada/tidaknya nomor (ADA bila ada nomor, "" bila tidak)', async () => {
    await loginViaGate();
    await fireEvent.input(screen.getByPlaceholderText('form.mf_ph_no_paspor'), { target: { value: 'P777' } });

    await fireEvent.click(screen.getByRole('button', { name: 'button.save_db' }));
    await waitFor(() =>
      expect(vi.mocked(apiClient).mock.calls.some((c) => c[0] === 'submitDataAsj')).toBe(true),
    );
    const identitas = savedPayload().identitas;
    expect(identitas.paspor_status).toBe('ADA');
    // Deviasi yang disengaja: legacy akan menulis 'TIDAK ADA' di sini dan
    // mengosongkan nomornya. Status kosong lebih jujur daripada klaim "tidak ada".
    expect(identitas.sim_status).toBe('');
    expect(identitas.sim).toBe('');
  });

  it('nomor dari AI TIDAK dihapus diam-diam (regresi syncSimPasporVisibility legacy)', async () => {
    // KONTRAK RESPONS: `handleProcessAIChat` mengembalikan data terekstraksi di
    // kunci `data` (lihat `return { reply, data: aiData }` di _lib/ai/chat.ts),
    // dan itu juga kunci yang dibaca SiswaBaruForm (`res.data`). Mock lama memakai
    // `cvData`, jadi tes ini hijau terhadap bentuk yang TIDAK PERNAH dikirim
    // server — sementara di produksi field-nya tetap kosong.
    //
    // Bentuk NESTED — itu yang benar-benar dikirim server. Prompt di
    // _lib/ai/chat.ts meminta AI menjawab {"identitas": {…}, "fisik": {…}, …},
    // dan handler mengembalikan objek itu apa adanya di `data`. Mock lama juga
    // memakai kunci FLAT, yang tidak pernah dihasilkan siapa pun; tanpa
    // mapAiCvDraft, objek bersarang yang ditebar ke state flat tidak mengisi satu
    // kolom pun.
    routeApi({ processAIChat: { reply: 'ok', data: { identitas: { paspor: 'X1234567', sim: 'SIM-A' } } } });
    render(<AiCvForm />);
    const chat = screen.getByPlaceholderText('form.placeholder_chat');
    await fireEvent.input(chat, { target: { value: 'isi paspor' } });
    await fireEvent.keyDown(chat, { key: 'Enter' });

    await waitFor(() => expect((screen.getByPlaceholderText('form.mf_ph_no_paspor') as HTMLInputElement).value).toBe('X1234567'));
    expect((screen.getByPlaceholderText('form.mf_ph_no_sim') as HTMLInputElement).value).toBe('SIM-A');
    // Status diturunkan jadi ADA (bukan TIDAK ADA) → kolom nomor tetap tampil.
    expect((screen.getByLabelText('form.mf_paspor_status') as HTMLSelectElement).value).toBe('ADA');
    expect((screen.getByLabelText('form.mf_sim_status') as HTMLSelectElement).value).toBe('ADA');
  });
});

// ==========================================
// TESTS: mode admin — panel CV AI di tab Pelamar (P2, 2026-09-14)
//
// Owner: "panel admin cv ai itu di tab pelamar sama dengan cv ai dashboard
// kandidat, cuma admin bisa bypass lewat admin authority bisa edit punya
// kandidat, soalnya sering kali kandidat salah isi, admin yg perbaiki."
//
// Backend sudah mengizinkan (isOwnerOrAdmin benar untuk role:'admin' di WA mana
// pun, submitDataAsj menerima sesi admin). Yang diuji di sini adalah sisi UI:
// gate dilewati, draf kandidat DIMUAT dulu, dan yang dimuat ditulis kembali —
// kalau tidak, admin melihat form kosong lalu menyimpan = CV kandidat terhapus.
// ==========================================
describe('AiCvForm — mode admin (panel CV AI di tab Pelamar)', () => {
  const WA = '081234567890';

  /** Balasan getDrafCvMaster yang realistis: bentuk bersarang + AIDATAJSON. */
  const DRAFT = {
    identitas: { nama_lengkap: 'BUDI', hp: WA },
    fisik: { tb: '170' },
    wawancara: { promosi_id: 'Disiplin' },
    // Kunci khusus AI hanya ada di sini — tanpa deep-merge, hilang.
    AIDATAJSON: JSON.stringify({ medis: { alergi_id: 'Udang' }, wawancara: { kelebihan_id: 'Rajin' } }),
  };

  beforeEach(() => {
    localStorage.clear();
    authStore.set({ ...GUEST }); // TANPA sesi: kandidat akan kena gate, admin tidak
    fetchMock.mockReset();
    vi.mocked(showToast).mockReset();
    vi.mocked(apiClient).mockReset();
    vi.mocked(uploadMany).mockClear();
    vi.stubGlobal('fetch', fetchMock);
  });
  afterEach(() => {
    cleanup();
    vi.unstubAllGlobals();
  });

  const settled = () => waitFor(() => expect(screen.queryByText('ai_cv.loading_draft')).toBeNull());

  it('adminMode tanpa sesi → TANPA gate login, dan draf CV kandidat dimuat ke field', async () => {
    vi.mocked(apiClient).mockResolvedValue(DRAFT as any);
    render(<AiCvForm waTarget={WA} adminMode />);
    await settled();

    expect(screen.queryByText('Verifikasi Akun Kandidat')).toBeNull();
    expect(apiClient).toHaveBeenCalledWith('getDrafCvMaster', [WA]);
    // Nilai draf benar-benar terpasang (bentuk bersarang → kunci flat).
    expect((screen.getByDisplayValue('BUDI') as HTMLInputElement).value).toBe('BUDI');
    expect((screen.getByDisplayValue('170') as HTMLInputElement).value).toBe('170');
    expect((screen.getByDisplayValue('Disiplin') as HTMLTextAreaElement).value).toBe('Disiplin');
    // Dari AIDATAJSON.
    expect((screen.getByDisplayValue('Udang') as HTMLTextAreaElement).value).toBe('Udang');
    expect((screen.getByDisplayValue('Rajin') as HTMLTextAreaElement).value).toBe('Rajin');
  });

  it('berkas yang SUDAH terunggah ditandai saat draf dimuat (lapor pemilik 2026-10-12)', async () => {
    // `docStatus` dulu HANYA diisi `handleDocUpload`, jadi berkas yang sudah
    // ada tidak pernah ditandai — pemakai tidak tahu fotonya sudah masuk.
    // Sumber penandanya `uploads` dari `getDrafCvMaster` (buildMasterNested).
    vi.mocked(apiClient).mockResolvedValue({
      identitas: { nama_lengkap: 'BUDI', hp: WA },
      uploads: {
        photo: 'https://cdn.test/pas.jpg',
        kk: 'https://cdn.test/kk.pdf',
        ijazahSd: 'https://cdn.test/sd.pdf',
        jft: '',
        univ: '-',
      },
      AIDATAJSON: '',
    });
    render(<AiCvForm waTarget={WA} adminMode />);
    await settled();

    // Hanya slot yang BERISI yang ditandai; kosong dan "-" tidak.
    expect(screen.getAllByText('cv.doc_exists')).toHaveLength(3);
  });

  it('selama draf dimuat → overlay loading tampil dan tombol Simpan BELUM ada (cegah simpan form kosong)', () => {
    vi.mocked(apiClient).mockReturnValue(new Promise(() => {}) as any);
    render(<AiCvForm waTarget={WA} adminMode />);
    expect(screen.getByText('ai_cv.loading_draft')).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'button.save_db' })).toBeNull();
    // §4.1(a): a wait screen is a live region, NOT a dialog. `aria-modal` here
    // would claim the page is inert while nothing is trapped — and trapping
    // focus in a screen with nothing to act on would be worse than leaving it
    // free. Same treatment MasterFullForm's "Menyinkronkan Data…" already uses.
    const shell = document.querySelector('.u-modal-shell') as HTMLElement | null;
    if (!shell) throw new Error('wait screen rendered without a .u-modal-shell');
    expect(shell.getAttribute('role')).toBe('status');
    expect(shell.getAttribute('aria-live')).toBe('polite');
    expect(shell.getAttribute('aria-modal')).toBeNull();
  });

  it('simpan di mode admin → context.wa = WA kandidat, dan yang dimuat TIDAK terhapus', async () => {
    vi.mocked(apiClient).mockImplementation((async (action: string) =>
      action === 'getDrafCvMaster' ? DRAFT : { success: true }) as any);
    render(<AiCvForm waTarget={WA} adminMode />);
    await settled();

    await fireEvent.click(screen.getByRole('button', { name: 'button.save_db' }));
    await waitFor(() => expect(vi.mocked(apiClient).mock.calls.some((c) => c[0] === 'submitDataAsj')).toBe(true));
    const call = vi.mocked(apiClient).mock.calls.find((c) => c[0] === 'submitDataAsj')!;
    const payload = (call[1] as any)[0];

    // Admin menulis ke WA kandidat, bukan ke akunnya sendiri.
    expect(payload.context.wa).toBe(WA);
    // Round-trip: yang dimuat ikut tersimpan kembali (bukti tidak ada penghapusan).
    expect(payload.identitas.nama_lengkap).toBe('BUDI');
    expect(payload.fisik.tb).toBe('170');
    expect(payload.medis.alergi_id).toBe('Udang');
    expect(payload.wawancara.promosi_id).toBe('Disiplin');
    expect(payload.wawancara.kelebihan_id).toBe('Rajin');
    expect(showToast).toHaveBeenCalledWith('toast.saved', 'success');
  });

  /**
   * Terukur 2026-10-07 (laporan owner): "kenapa data saya gak masuk padahal di
   * supabase ada, di rirekisho juga ada" — Pendidikan / Pekerjaan / Keluarga
   * tampil kosong di form AI CV sementara rirekisho menampilkan isinya.
   *
   * Sebabnya `parseAiCvDraft` hanya memetakan kolom tunggal; array ketiga seksi
   * itu tidak punya tempat dan dibuang. Akibat keduanya bukan cuma tampilan:
   * satu penekanan Simpan menuliskan array KOSONG kembali ke `ai_data_json`,
   * jadi rirekisho kehilangan riwayat yang tadinya ada.
   */
  it('draf dengan riwayat pendidikan/pekerjaan/keluarga → barisnya terisi DAN tersimpan kembali', async () => {
    interface SubmitPayload {
      pendidikan: Array<Record<string, string>>;
      pekerjaan: Array<Record<string, string>>;
      keluarga: Array<Record<string, string>>;
    }
    const DRAFT_ROWS = {
      ...DRAFT,
      // Bentuk `buildMasterNested` (kolom master) dan bentuk payload AI form
      // sekaligus — kedua ejaan harus terbaca.
      pendidikan: [{ tingkat: 'SMA/SMK', nama_sekolah: 'SMAN 1 JAKARTA', tahun_masuk: '2018', tahun_lulus: '2021' }],
      pekerjaan: [{ perusahaan: 'PT ABC', jabatan: 'Operator', gaji: '150000' }],
      keluarga: [{ hubungan: 'Ayah', nama: 'BUDI SENIOR', usia: '55' }],
    };
    routeApi({ getDrafCvMaster: DRAFT_ROWS });
    render(<AiCvForm waTarget={WA} adminMode />);
    await settled();

    // (1) Seksi repeater benar-benar terisi dari draf.
    expect((screen.getByDisplayValue('SMAN 1 JAKARTA') as HTMLInputElement).value).toBe('SMAN 1 JAKARTA');
    expect((screen.getByDisplayValue('PT ABC') as HTMLInputElement).value).toBe('PT ABC');
    expect((screen.getByDisplayValue('BUDI SENIOR') as HTMLInputElement).value).toBe('BUDI SENIOR');

    await fireEvent.click(screen.getByRole('button', { name: 'button.save_db' }));
    await waitFor(() => expect(vi.mocked(apiClient).mock.calls.some((c) => c[0] === 'submitDataAsj')).toBe(true));
    const call = vi.mocked(apiClient).mock.calls.find((c) => c[0] === 'submitDataAsj');
    if (!call) throw new Error('submitDataAsj tidak pernah dipanggil');
    const payload = (call[1] ?? [])[0] as SubmitPayload;

    // (2) Round-trip: riwayat yang dimuat ikut ditulis kembali — bukan `[]`.
    expect(payload.pendidikan).toHaveLength(1);
    expect(payload.pendidikan[0].nama_sekolah).toBe('SMAN 1 JAKARTA');
    expect(payload.pendidikan[0].tahun_lulus).toBe('2021');
    expect(payload.pekerjaan[0].nama_perusahaan).toBe('PT ABC');
    expect(payload.keluarga[0].nama).toBe('BUDI SENIOR');
  });

  it('draf tidak ada → toast pesan server apa adanya, form tetap tampil (tidak crash)', async () => {
    vi.mocked(apiClient).mockResolvedValue({ error: 'Data Master belum ada untuk BUDI (0812). Isi Form Master dulu.' } as any);
    render(<AiCvForm waTarget={WA} adminMode />);
    await waitFor(() => expect(showToast).toHaveBeenCalledWith('Data Master belum ada untuk BUDI (0812). Isi Form Master dulu.', 'error'));
    expect(screen.queryByText('Verifikasi Akun Kandidat')).toBeNull();
    expect(screen.getByRole('button', { name: 'button.save_db' })).toBeTruthy();
  });

  /**
   * Laporan pemilik 2026-10-21: "dropdownnya juga gak bisa di pakai" — pada
   * baris yang tahunnya berisi "05 MEI", memilih bulan langsung kembali ke "—".
   *
   * Sebabnya bukan `<select>`-nya: `splitPeriod` mengembalikan "05 MEI" sebagai
   * TAHUN dengan bulan kosong, jadi `joinPeriod` menolak menempelkan bulan ke
   * nilai yang bukan tahun 4 digit — `onChange` mengirim nilai yang sama, dan
   * pilihan pengguna dibuang. Dua lapis yang diuji di sini: parser mengenali
   * nama bulan, dan kontrol menahan pilihan sampai ada tahun sungguhan.
   */
  it('tahun berisi nama bulan ("05 MEI") → pilihan bulan tetap bisa dipakai', async () => {
    routeApi({
      getDrafCvMaster: {
        ...DRAFT,
        pendidikan: [{ tingkat: 'SMK', nama_sekolah: 'SMK NEGERI 1', tahun_masuk: '05 MEI' }],
      },
    });
    render(<AiCvForm waTarget={WA} adminMode />);
    await settled();

    const month = document.getElementById('ai-edu-masuk-0-month') as HTMLSelectElement;
    // Terbaca Mei, bukan "—": inilah yang membuat kontrolnya hidup.
    expect(month.value).toBe('05');

    fireEvent.change(month, { target: { value: '07' } });
    expect(month.value).toBe('07');

    // Tahun sungguhan dipilih → keduanya menjadi satu periode yang sah.
    fireEvent.change(document.getElementById('ai-edu-masuk-0-year') as HTMLSelectElement, { target: { value: '2024' } });
    expect(month.value).toBe('07');

    await fireEvent.click(screen.getByRole('button', { name: 'button.save_db' }));
    await waitFor(() => expect(vi.mocked(apiClient).mock.calls.some((c) => c[0] === 'submitDataAsj')).toBe(true));
    const call = vi.mocked(apiClient).mock.calls.find((c) => c[0] === 'submitDataAsj');
    if (!call) throw new Error('submitDataAsj tidak pernah dipanggil');
    const payload = (call[1] ?? [])[0] as { pendidikan: Array<Record<string, string>> };
    expect(payload.pendidikan[0].tahun_masuk).toBe('2024-07');
  });

  /**
   * Berkas yang SUDAH tersimpan dulu tidak menampilkan apa pun di form CV AI —
   * hanya tulisan "Sudah ada". Sekarang setiap slot yang berisi berkas
   * menampilkan thumbnail (lewat `thumbUrl`, jadi bukan file aslinya) dan klik
   * membuka pratinjau di dalam app.
   */
  it('berkas tersimpan tampil sebagai thumbnail dan bisa dibuka di app', async () => {
    routeApi({
      getDrafCvMaster: {
        ...DRAFT,
        uploads: { ktp: 'https://res.cloudinary.com/demo/image/upload/v1/ktp.jpg' },
      },
    });
    render(<AiCvForm waTarget={WA} adminMode />);
    await settled();

    const thumb = screen.getByRole('button', { name: 'ui.preview: cv.upload_ktp' });
    const img = thumb.querySelector('img');
    // `w_96` = thumbnail yang diminta, bukan URL asli file KTP.
    expect(img?.getAttribute('src')).toContain('w_96');
    expect(img?.getAttribute('src')).toContain('ktp.jpg');

    fireEvent.click(thumb);
    const modal = document.querySelector('.u-modal-shell');
    expect(modal).toBeTruthy();
    // Pratinjau memakai file ASLI, bukan thumbnail.
    expect(modal?.querySelector('img')?.getAttribute('src')).toBe('https://res.cloudinary.com/demo/image/upload/v1/ktp.jpg');
  });

  /**
   * Permintaan pemilik 2026-10-21: "tiap WA kandidat beda, gimana cara
   * sharenya?" — admin perlu link yang SUDAH membawa nomor kandidat, supaya
   * kandidat tidak salah ketik nomornya sendiri di gerbang login.
   */
  it('mode admin menyalin link /ai-cv?wa=<nomor> untuk kandidat yang sedang dibuka', async () => {
    const writeText = vi.fn(async (_text: string) => {});
    Object.defineProperty(navigator, 'clipboard', { value: { writeText }, configurable: true });
    routeApi({ getDrafCvMaster: DRAFT });
    render(<AiCvForm waTarget={WA} adminMode />);
    await settled();

    fireEvent.click(screen.getByRole('button', { name: 'ai_cv.share_link' }));
    await waitFor(() => expect(writeText).toHaveBeenCalled());

    const url = String(writeText.mock.calls[0][0]);
    expect(url).toContain(`/ai-cv?wa=${WA}`);
    // Nomor kandidat, bukan nomor admin — `waTarget` yang menang di mode ini.
    expect(url).not.toContain('undefined');
  });

  it('tanpa props (kandidat) → perilaku lama utuh: gate muncul, TANPA memuat draf', () => {
    render(<AiCvForm />);
    expect(screen.getByText('Verifikasi Akun Kandidat')).toBeTruthy();
    expect(apiClient).not.toHaveBeenCalled();
  });
});

// ==========================================
// TESTS: draf CV jalur kandidat di /ai-cv (2026-09-26)
//
// ⚠ REGRESI YANG DITEMUKAN DENGAN MENGUKUR, BUKAN MEMBACA KODE.
// `ai-cv.astro` merender `<AiCvForm />` TANPA prop, sementara efek pemuat draf
// dijaga `if (!waTarget) return;`. Jadi halaman publik /ai-cv TIDAK PERNAH
// meminta draf. Diukur di browser pada kandidat VIP yang sudah login: satu-
// satunya fungsi yang dipanggil adalah `get-app-data`; `getDrafCvMaster` tidak
// pernah dipanggil sama sekali. Akibatnya kandidat yang sudah punya CV melihat
// form KOSONG — dan menekan Simpan akan menimpa CV itu dengan data hampir
// kosong, persis kerusakan yang dicegah di jalur admin.
//
// Gate login pun tidak memuatnya: ia hanya mengisi `cv.hp`.
//
// Legacy memuatnya lewat `jalankanAutoFill(targetWa)` dengan
// `targetWa = formContext.wa || latestCandidateData.identitas.hp` — yaitu
// `?wa=` ATAU nomor kandidat yang login. Kedua jalur itu dijaga di bawah.
//
// CATATAN: `loadingDraft` SENGAJA tetap hanya mengikuti `waTarget`. Overlay
// pemblokir itu ada untuk mencegah ADMIN menyimpan form kosong di atas CV orang
// lain; pada form kandidat sendiri datanya menyatu diam-diam supaya form tidak
// pernah tak terpakai saat permintaan lambat.
// ==========================================
describe('AiCvForm — draf CV jalur kandidat di /ai-cv', () => {
  const WA = '081234567890';

  beforeEach(() => {
    localStorage.clear();
    authStore.set({ ...GUEST });
    fetchMock.mockReset();
    vi.mocked(showToast).mockReset();
    vi.mocked(apiClient).mockReset();
    vi.mocked(uploadMany).mockClear();
    vi.stubGlobal('fetch', fetchMock);
  });
  afterEach(() => {
    cleanup();
    vi.unstubAllGlobals();
  });

  it('kandidat yang SUDAH login → draf dimuat dengan nomor WA-nya sendiri, tanpa prop', async () => {
    routeApi({ getDrafCvMaster: { identitas: { nama_lengkap: 'BUDI', hp: WA } } });
    authStore.set({ ...KANDIDAT });
    render(<AiCvForm />);

    await waitFor(() => expect(apiClient).toHaveBeenCalledWith('getDrafCvMaster', [WA]));
    // Dan hasilnya benar-benar terpasang, bukan sekadar dipanggil.
    await waitFor(() => expect((screen.getByDisplayValue('BUDI') as HTMLInputElement).value).toBe('BUDI'));
  });

  it('gate login yang lolos → draf kandidat langsung dimuat (bukan form kosong)', async () => {
    routeApi({
      loginKandidat: { sessionToken: 'tok123', user: 'Budi' },
      getDrafCvMaster: { identitas: { nama_lengkap: 'BUDI', hp: WA } },
    });
    render(<AiCvForm />);
    await fireEvent.input(screen.getByPlaceholderText('08xxxxxxxxxx'), { target: { value: WA } });
    await fireEvent.input(screen.getByPlaceholderText('••••••••'), { target: { value: 'rahasia123' } });
    await fireEvent.click(screen.getByRole('button', { name: 'Masuk' }));

    await waitFor(() => expect(apiClient).toHaveBeenCalledWith('getDrafCvMaster', [WA]));
  });

  it('kontrol negatif: tamu tanpa sesi & tanpa ?wa= TIDAK memuat draf', () => {
    routeApi({ getDrafCvMaster: { identitas: { nama_lengkap: 'BUDI' } } });
    render(<AiCvForm />);
    expect(apiClient).not.toHaveBeenCalled();
  });
});

// ==========================================
// TESTS: pesan penolakan server ditampilkan apa adanya (§6 gap 3, 2026-09-14)
//
// Server menolak flow=master untuk non-siswa dengan { success:false, error }
// TANPA `reply` (netlify/functions/_lib/ai/chat.ts LOCK VIP). Klien dulu hanya
// membaca `data.reply` → jatuh ke copy generik "Jeklin sibuk", jadi kandidat
// tidak pernah tahu ALASANNYA (dan menyangka AI-nya rusak).
// ==========================================
describe('AiCvForm — pesan penolakan server (VIP locked)', () => {
  const LOCKED =
    'Fitur AI CV Master eksklusif untuk Siswa ASJ (VIP / Kelas LPK). Hubungi Admin untuk akses.';

  beforeEach(() => {
    localStorage.clear();
    authStore.set({ ...KANDIDAT });
    fetchMock.mockReset();
    vi.mocked(showToast).mockReset();
    vi.mocked(apiClient).mockReset();
    vi.mocked(apiClient).mockResolvedValue({ success: true } as any);
    vi.stubGlobal('fetch', fetchMock);
  });
  afterEach(() => {
    cleanup();
    vi.unstubAllGlobals();
  });

  async function send(text: string) {
    const input = screen.getByPlaceholderText('form.placeholder_chat');
    await fireEvent.input(input, { target: { value: text } });
    await fireEvent.keyDown(input, { key: 'Enter' });
  }

  it('{ success:false, error } → teks server tampil, BUKAN "Jeklin sibuk"', async () => {
    // Server menjawab **200** dengan {success:false, error}: `outcomeStatusCode`
    // hanya memetakan `code` (tidak ada) dan `message` (tidak ada — fieldnya
    // `error`), jadi statusnya tetap 200 dan apiClient TIDAK melempar. Jalur ini
    // karenanya masih lewat `data.error`.
    routeApi({ processAIChat: { success: false, error: LOCKED } });
    render(<AiCvForm />);
    await send('halo');

    await waitFor(() => expect(screen.getByText(LOCKED)).toBeTruthy());
    expect(screen.queryByText(/Jeklin lagi sibuk/i)).toBeNull();
  });

  it('AI_UNAVAILABLE (503 + code) → copy ramah server tampil, BUKAN "Jeklin sibuk"', async () => {
    // Bentuk nyata: `aiReplyFailure` mengisi `reply` DAN `error` dengan string
    // yang SAMA (keduanya `f.error`), plus `code` — dan statusnya 503, jadi
    // apiClient MELEMPAR. Copy ramah itu sampai ke pemanggil lewat
    // ApiError.message, dan `code` lewat ApiError.code: itulah yang menyalakan
    // AiUnavailableBanner. Mock lama memakai `reply`/`error` yang BERBEDA, yaitu
    // kombinasi yang tidak pernah dihasilkan server.
    const FRIENDLY = 'Asisten AI sedang tidak tersedia. Coba lagi beberapa saat ya!';
    routeApi({ processAIChat: apiErr(FRIENDLY, 'AI_UNAVAILABLE', 503) });
    render(<AiCvForm />);
    await send('halo');

    // Muncul di chat DAN di banner — karena itu `getAllByText`, bukan `getByText`.
    await waitFor(() => expect(screen.getAllByText(FRIENDLY).length).toBeGreaterThan(0));
    expect(screen.queryByText(/Jeklin lagi sibuk/i)).toBeNull();
  });
});

// ==========================================
// TESTS: penjaga akses halaman AI CV (§6 gap 2, 2026-09-14)
//
// Legacy verifikasiAksesAiCv() (js/pages/ai_form.ts:771) mengarahkan kandidat
// NON-siswa yang membuka /ai-cv langsung ke Form Master Lengkap. Astro tidak
// punya penjaga halaman: siapa pun bisa membuka /ai-cv dan baru ditolak server
// dengan pesan generik. Tiga aturan legacy diuji di sini:
//   1. non-siswa → redirect /master?wa=…&nama=…
//   2. siswa (VIP / KELAS) → dibiarkan masuk
//   3. admin (adminMode) → penjaga dilewati (tidak memanggil getAppData)
// Keputusan murninya diuji di src/lib/vip.test.ts; di sini yang diuji adalah
// KABELNYA (efek benar-benar memanggil getAppData dan memasang redirect).
// ==========================================
describe('AiCvForm — penjaga akses VIP halaman AI CV (§6 gap 2)', () => {
  const WA = '081234567890';
  // Navigasi diuji lewat jahitan `navigateTo` (src/lib/navigate.ts). Dulu describe ini
  // menipu `window.location` dengan Object.defineProperty — dan itu MELEMPAR di
  // jsdom 30 karena `location` bersifat [LegacyUnforgeable] (configurable:false),
  // sehingga 6 tes merah dengan "Cannot redefine property: location".
  const navigateToMock = vi.mocked(navigateTo);

  beforeEach(() => {
    localStorage.clear();
    fetchMock.mockReset();
    vi.mocked(showToast).mockReset();
    vi.mocked(apiClient).mockReset();
    vi.stubGlobal('fetch', fetchMock);
  });
  afterEach(() => {
    cleanup();
    vi.unstubAllGlobals();
  });

  it('kandidat non-siswa → diarahkan ke Form Master Lengkap, bukan dibiarkan di /ai-cv', async () => {
    authStore.set({ ...KANDIDAT });
    vi.mocked(apiClient).mockResolvedValue({ candidates: [{ isVIP: false, kelas: '' }] } as any);
    render(<AiCvForm />);

    await waitFor(() => expect(navigateToMock).toHaveBeenCalled());
    expect(navigateToMock).toHaveBeenCalledWith('/master?wa=' + encodeURIComponent(KANDIDAT.wa) + '&nama=' + encodeURIComponent(KANDIDAT.name));
    expect(apiClient).toHaveBeenCalledWith('getAppData', ['kandidat', KANDIDAT.wa]);
  });

  it('kandidat siswa (flag server kelas) → TIDAK diarahkan (boleh masuk)', async () => {
    authStore.set({ ...KANDIDAT });
    vi.mocked(apiClient).mockResolvedValue({ candidates: [{ kelas: 'G' }] } as any);
    render(<AiCvForm />);

    await waitFor(() => expect(apiClient).toHaveBeenCalledWith('getAppData', ['kandidat', KANDIDAT.wa]));
    expect(navigateToMock).not.toHaveBeenCalled();
  });

  it('kandidat VIP (flag server isVIP) → TIDAK diarahkan (boleh masuk)', async () => {
    // Flag kedua dari gate: `isVIP` ([VIP] literal). Memo mentahnya tidak lagi
    // dikirim ke kandidat (lihat toKandidatView di _lib/db/candidates.ts).
    authStore.set({ ...KANDIDAT });
    vi.mocked(apiClient).mockResolvedValue({ candidates: [{ isVIP: true }] } as never);
    render(<AiCvForm />);

    await waitFor(() => expect(apiClient).toHaveBeenCalledWith('getAppData', ['kandidat', KANDIDAT.wa]));
    expect(navigateToMock).not.toHaveBeenCalled();
  });

  it('catatan dari myData (bentuk lama) juga dibaca sebelum memutuskan', async () => {
    authStore.set({ ...KANDIDAT });
    vi.mocked(apiClient).mockResolvedValue({ myData: { catatanInt: '[VIP]' } } as any);
    render(<AiCvForm />);

    await waitFor(() => expect(apiClient).toHaveBeenCalledWith('getAppData', ['kandidat', KANDIDAT.wa]));
    expect(navigateToMock).not.toHaveBeenCalled(); // VIP dari myData → jangan redirect
  });

  it('admin (adminMode) → penjaga dilewati sepenuhnya (TANPA getAppData)', async () => {
    authStore.set({ ...KANDIDAT });
    vi.mocked(apiClient).mockResolvedValue({ identitas: { nama_lengkap: 'BUDI' } } as any);
    render(<AiCvForm waTarget={WA} adminMode />);

    await waitFor(() => expect(apiClient).toHaveBeenCalledWith('getDrafCvMaster', [WA]));
    expect(vi.mocked(apiClient).mock.calls.some((c) => c[0] === 'getAppData')).toBe(false);
    expect(navigateToMock).not.toHaveBeenCalled();
  });

  it('tanpa sesi kandidat (guest) → penjaga tidak memanggil API (keputusan final di server)', () => {
    authStore.set({ ...GUEST });
    render(<AiCvForm />);
    expect(vi.mocked(apiClient).mock.calls.some((c) => c[0] === 'getAppData')).toBe(false);
    expect(navigateToMock).not.toHaveBeenCalled();
  });
});

// ==========================================
// TESTS: datalist wiring (2026-09-14, revised 2026-09-19)
//
// A `<datalist id="x">` with no `<Field list="x">` is dead markup: it renders,
// it looks correct in a diff, and it gives the user nothing. That is exactly
// how three of them shipped — ai_pekerjaan_options / ai_jurusan_options /
// ai_hubungan_options — because the dynamic pendidikan/pekerjaan/keluarga
// sections were still placeholders, so there was no field to attach them to.
// The review doc meanwhile claimed the pekerjaan autocomplete had been
// restored.
//
// A DOM test cannot catch this: an orphan datalist is invisible to queries —
// there is no element to assert against. So this check reads the source and
// asserts the referenced and defined sets match exactly.
//
// REVISION 2026-09-19: the count floor dropped from >5 to >2 on purpose. Four
// datalists (gender/agama/goldar/status-nikah) were the WRONG control for their
// job: the fields were `readonly`, so a datalist could only suggest a spelling
// to a box the user cannot type in — it offered nothing. They are now
// `<PairSelect>` dropdowns over `aiCvPairs.ts`, which is strictly better: the
// value is constrained, and choosing it fills the matching JP column. The three
// remaining datalists (JFT / SSW / pekerjaan) are on genuinely free-text fields
// that want autocomplete rather than an enum, which is what a datalist is for.
//
// The floor is 3, not 0, because the assertion below must not pass vacuously if
// the regexes stop matching. `ai_pekerjaan_options` is now referenced for real
// (the job repeater's jabatan field), which is the outcome the original comment
// asked for: "when the dynamic sections gain real fields, point them at these
// ids rather than deleting this test."
// ==========================================
describe('AiCvForm — datalist wiring (no orphan datalists)', () => {
  // Vitest runs with cwd = repo root (asserted in fcm-server.test.ts), and
  // import.meta.url is not a file: URL under this transform, so resolve from cwd.
  const src = readFileSync('src/components/forms/AiCvForm.tsx', 'utf8');
  const referenced = [...src.matchAll(/list="([a-z0-9_]+)"/g)].map((m) => m[1]).sort();
  const defined = [...src.matchAll(/<datalist id="([a-z0-9_]+)"/g)].map((m) => m[1]).sort();

  it('tidak ada <datalist> tersisa — JFT kini DITURUNKAN dari repeater ujian', () => {
    /* Keadaan ini SENGAJA, bukan kebetulan. `ai_jft_options` adalah datalist
       terakhir: ia menempel pada kotak "Bhs Jepang" yang dihapus 2026-11-03
       karena kembar dengan baris ujian (pemilik: *"ini kok kembar kembar sih
       bikin 1 saja tapi yg lengkap"*). Kolom 日本語能力/点数 sekarang diturunkan
       `deriveSertifikasi` dari baris ujian, jadi tidak ada lagi kotak bebas yang
       butuh saran ejaan.

       Dua tes simetri di bawah tetap menjaga: kalau suatu saat datalist
       diperkenalkan lagi, ia harus dirujuk dan didefinisikan — tidak boleh
       yatim. Tes ini hanya mencatat bahwa saat ini himpunannya kosong, supaya
       kembalinya datalist terjadi secara sadar, bukan tanpa disadari. */
    expect(defined).toEqual([]);
    expect(referenced).toEqual([]);
  });

  it('every referenced datalist is defined', () => {
    const dangling = referenced.filter((id) => !defined.includes(id));
    expect(dangling, 'list="…" with no <datalist id="…">').toEqual([]);
  });

  it('every defined datalist is referenced', () => {
    // When the dynamic sections gain real fields, point them at these ids
    // rather than deleting this test.
    const orphan = defined.filter((id) => !referenced.includes(id));
    expect(orphan, 'orphan <datalist> (never referenced)').toEqual([]);
  });
});

// ==========================================
// TESTS: invarian sumber — tidak ada `fetch` mentah yang tersisa
//
// Sebuah tes DOM tidak bisa membuktikan konversi ke apiClient: kalau komponen
// memanggil `fetch` sendiri, mock apiClient tetap hijau dan yang hilang hanya
// batas waktu 20 s + read cache — persis kerusakan yang tidak terlihat di diff.
// Karena itu diperiksa dari SUMBER, dan ditegakkan juga saat runtime oleh
// `expect(fetchMock).not.toHaveBeenCalled()` di tes chat dan tes gate di atas.
// ==========================================
describe('AiCvForm — invarian sumber', () => {
  it('sumbernya tidak memanggil fetch() mentah sama sekali', () => {
    const src = readFileSync('src/components/forms/AiCvForm.tsx', 'utf8');
    const offenders = src
      .split('\n')
      .map((line, i) => ({ line: line.trim(), n: i + 1 }))
      .filter(({ line }) => /\bfetch\s*\(/.test(line) && !/^(\/\/|\*|\/\*)/.test(line));
    expect(offenders).toEqual([]);
  });
});

// ==========================================
// TESTS: edit manual + seksi dinamis + state tombol SIMPAN (2026-09-19)
//
// Why these exist
// ---------------
// A side-by-side read of legacy `ai_form.html` against this component found
// four regressions that no existing test could catch, because each one was
// about something MISSING rather than something wrong:
//
//   1. every field was `readonly` — legacy `enableManualPreview()` removed
//      `readonly` at init, so a candidate could always correct the AI;
//   2. gender/agama/goldar/status were `readonly` + `datalist`, i.e. a
//      suggestion attached to a box that cannot be typed in — useless twice
//      over, where legacy rendered a real paired `<select>`;
//   3. the pendidikan/pekerjaan/keluarga sections rendered only
//      "Belum ada data…" with no controls, so education and work history could
//      not be entered at all — a CV with a height but no school;
//   4. SIMPAN DB had no `disabled` state, so a slow document upload left the
//      button live and a second click resent the whole payload.
//
// These tests assert the capability directly, because "the field is missing"
// is invisible to a suite that only checks what the component does render.
// ==========================================
describe('AiCvForm — edit manual & seksi dinamis', () => {
  const WA = '081234567890';

  /**
   * The payload of the last `submitDataAsj` call.
   *
   * Typed to the fields these tests assert rather than `any`, so a rename on the
   * component side (say `nama_sekolah` → `sekolah`) fails to compile here
   * instead of silently reading `undefined` and looking like a broken submit.
   * Deliberately narrow: only the paths under test are declared.
   */
  interface SavedPayload {
    identitas: {
      gender: string; gender_jp: string;
      agama: string; agama_jp: string;
      status_nikah: string; status_nikah_jp: string;
    };
    /* Kolom `bahasa` (日本語能力) dan `jft` (点数) TIDAK punya kotak sendiri lagi
       sejak 2026-11-03 — keduanya diturunkan dari baris ujian. Ia tetap harus
       ada di wire karena template membacanya. */
    sertifikasi: {
      bahasa: string; jft: string; ssw: string; bidang: string;
      sertifikat_lain: string;
    };
    // The kenalan block is where the owner's "ayah indo / ayah jp" report
    // landed: the relation and the occupation each have an ID column and a
    // kanji column, and both must still reach the wire now that the second
    // input box for the kanji is gone.
    kenalan_jepang: {
      hubungan_id: string; hubungan_jp: string;
      pekerjaan_id: string; pekerjaan_jp: string;
    };
    // The period halves are part of the wire contract, not incidental: the
    // backend stores them in single text columns (`tahun_masuk` etc.) and
    // `fmtMonthYearJp` renders whichever shape arrives, so a regression that
    // dropped the month — or invented one — would show up here first.
    pendidikan: Array<{ nama_sekolah: string; tingkat: string; tahun_masuk?: string; tahun_lulus?: string }>;
    pekerjaan: Array<{
      nama_perusahaan: string;
      jabatan?: string;
      jabatan_jp?: string;
      tahun_masuk?: string;
      tahun_keluar?: string;
    }>;
    keluarga: unknown[];
  }

  function savedPayload(): SavedPayload {
    const call = vi.mocked(apiClient).mock.calls.find(c => c[0] === 'submitDataAsj');
    if (!call) throw new Error('submitDataAsj was never called — the save did not run');
    const args = call[1] as unknown[];
    return args[0] as SavedPayload;
  }

  beforeEach(() => {
    localStorage.clear();
    authStore.set({ ...KANDIDAT });
    fetchMock.mockReset();
    vi.mocked(showToast).mockReset();
    vi.mocked(apiClient).mockReset();
    vi.mocked(apiClient).mockResolvedValue({ success: true } as never);
    vi.mocked(uploadMany).mockClear();
    vi.stubGlobal('fetch', fetchMock);
  });
  afterEach(() => { cleanup(); vi.unstubAllGlobals(); });

  it('field identitas BISA diketik — bukan readonly lagi', () => {
    render(<AiCvForm />);
    // The regression was `readonly` on every input. Asserting the attribute is
    // absent is the whole point: a DOM query for a value would pass either way,
    // because a readonly input still holds and displays its value.
    const nama = document.getElementById('ai_nama') as HTMLInputElement;
    expect(nama).toBeTruthy();
    expect(nama.readOnly).toBe(false);

    fireEvent.input(nama, { target: { value: 'BUDI SANTOSO' } });
    expect(nama.value).toBe('BUDI SANTOSO');
  });

  it('mengedit field menandainya dengan border-sky-400 (koreksi manusia terlihat)', () => {
    render(<AiCvForm />);
    const nama = document.getElementById('ai_nama') as HTMLInputElement;
    // Before any edit there is no marker — otherwise every field would look
    // hand-corrected and the marker would carry no information.
    expect(nama.className).not.toContain('border-sky-400');

    fireEvent.input(nama, { target: { value: 'BUDI' } });
    expect(nama.className).toContain('border-sky-400');
  });

  it('gender memakai <select> berpasangan, dan kolom JP tetap terkirim', async () => {
    render(<AiCvForm />);
    const sel = screen.getByTestId('ai-pair-gender') as HTMLSelectElement;
    expect(sel.tagName).toBe('SELECT');

    fireEvent.change(sel, { target: { value: 'PEREMPUAN' } });
    // The kanji half has NO input of its own any more — the dropdown already
    // prints `PEREMPUAN（女性）`, so a second box asked the same question twice.
    // What must not change is that the database still receives BOTH halves: the
    // employer's copy of the CV prints the kanji column.
    fireEvent.input(document.getElementById('ai_hp') as HTMLInputElement, { target: { value: WA } });
    await fireEvent.click(screen.getByRole('button', { name: 'button.save_db' }));
    await waitFor(() => expect(vi.mocked(apiClient).mock.calls.some(c => c[0] === 'submitDataAsj')).toBe(true));

    const payload = savedPayload();
    expect(payload.identitas.gender).toBe('PEREMPUAN');
    expect(payload.identitas.gender_jp).toBe('女性');
  });

  it('agama & status nikah juga berpasangan — dan kedua kolom JP ikut terkirim', async () => {
    render(<AiCvForm />);
    const agama = screen.getByTestId('ai-pair-agama') as HTMLSelectElement;
    fireEvent.change(agama, { target: { value: 'ISLAM' } });

    const status = screen.getByTestId('ai-pair-status') as HTMLSelectElement;
    fireEvent.change(status, { target: { value: 'MENIKAH' } });

    fireEvent.input(document.getElementById('ai_hp') as HTMLInputElement, { target: { value: WA } });
    await fireEvent.click(screen.getByRole('button', { name: 'button.save_db' }));
    await waitFor(() => expect(vi.mocked(apiClient).mock.calls.some(c => c[0] === 'submitDataAsj')).toBe(true));

    const payload = savedPayload();
    expect(payload.identitas.agama).toBe('ISLAM');
    expect(payload.identitas.agama_jp).toBe('イスラム教');
    expect(payload.identitas.status_nikah).toBe('MENIKAH');
    expect(payload.identitas.status_nikah_jp).toBe('既婚');
  });

  it('payload simpan menyatakan form LENGKAP — supaya field yang dikosongkan ikut terhapus', async () => {
    // Tanpa dua flag ini server hanya MENAMBAH kolom, dan karena pembaca master
    // memprioritaskan kolom, field yang dihapus kandidat hidup lagi di CV cetak
    // (keluhan pemilik 2026-10-30: "kok gak hilang", "balik ke cv ai terisi
    // lagi"). Flag-nya kontrak wire, jadi diuji di sini.
    render(<AiCvForm />);
    fireEvent.input(document.getElementById('ai_hp') as HTMLInputElement, { target: { value: WA } });
    await fireEvent.click(screen.getByRole('button', { name: 'button.save_db' }));
    await waitFor(() => expect(vi.mocked(apiClient).mock.calls.some(c => c[0] === 'submitDataAsj')).toBe(true));

    const payload = savedPayload() as unknown as Record<string, unknown>;
    expect(payload.formLengkap).toBe(true);
    expect(payload.riwayatLengkap).toBe(true);
  });

  it('setelah simpan, mengedit field mengembalikan tombol ke "Simpan"', async () => {
    // `savePhase` bertahan 'done' setelah simpan berhasil. Tanpa membandingkan
    // isi form, tombolnya tetap berbunyi "Tersimpan" di atas edit yang belum
    // pernah dikirim — persis yang membuat pemilik mengira perubahannya hilang.
    render(<AiCvForm />);
    fireEvent.input(document.getElementById('ai_hp') as HTMLInputElement, { target: { value: WA } });
    await fireEvent.click(screen.getByRole('button', { name: 'button.save_db' }));
    // eslint-disable-next-line no-console
    // eslint-disable-next-line no-console
    await waitFor(() => expect(screen.getByRole('button', { name: 'ai_cv.btn_saved' })).toBeTruthy());

    fireEvent.input(document.getElementById('ai_nama') as HTMLInputElement, { target: { value: 'BUDI SANTOSO' } });

    expect(screen.getByRole('button', { name: 'button.save_db' })).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'ai_cv.btn_saved' })).toBeNull();
  });

  it('baris yang disentuh lalu dikosongkan TIDAK diisi ulang oleh draf yang terlambat', async () => {
    // Guard lama berbasis ISI (`eduListUntouched`): baris baku yang dikosongkan
    // user terlihat sama dengan baris baku yang belum disentuh, jadi draf yang
    // tiba belakangan mengisinya kembali. Guard sekarang berbasis "pernah
    // disentuh", yang hanya bisa dinyalakan aksi user.
    let resolveDraft: (v: unknown) => void = () => {};
    vi.mocked(apiClient).mockImplementation(((action: string) => {
      if (action === 'getDrafCvMaster') return new Promise((r) => { resolveDraft = r; });
      return Promise.resolve({ success: true });
    }) as never);
    render(<AiCvForm />);

    const sekolah = document.getElementById('ai_edu-sekolah-id-3') as HTMLInputElement;
    fireEvent.input(sekolah, { target: { value: 'SMK SEMENTARA' } });
    fireEvent.input(sekolah, { target: { value: '' } });

    resolveDraft({ success: true, pendidikan: [{ tingkat: 'SMA/SMK', nama_sekolah: 'SMK DARI SERVER' }] });
    await waitFor(() => expect(vi.mocked(apiClient).mock.calls.some(c => c[0] === 'getDrafCvMaster')).toBe(true));
    // Satu tick supaya `.then` milik efek sempat jalan.
    await waitFor(() => expect(screen.queryByDisplayValue('SMK DARI SERVER')).toBeNull());
    expect(screen.queryByDisplayValue('SMK DARI SERVER')).toBeNull();
  });

  /**
   * The owner's report, verbatim: *"ada ayah indo ayah jp padahal di tab
   * dropdownnya sudah ada pilihan dual bahasa jadi bikin noise saja, cukup 1
   * tapi database boleh tetap isi 2 untuk build rekishou"*.
   *
   * So the rule has two halves and this test holds BOTH: one control on screen,
   * two values in the payload.
   */
  it('kenalan: "AYAH" satu kali di layar, dua nilai (ID + kanji) di payload', async () => {
    render(<AiCvForm />);
    const hub = document.getElementById('ai_kenalan_hub_id') as HTMLSelectElement;
    expect(hub.tagName).toBe('SELECT');
    // The kanji travels inside the option label, which is why a second input
    // for it is noise rather than a feature.
    expect([...hub.options].map(o => o.textContent).some(l => l?.includes('父'))).toBe(true);

    fireEvent.change(hub, { target: { value: 'AYAH' } });
    fireEvent.input(document.getElementById('ai_hp') as HTMLInputElement, { target: { value: WA } });
    await fireEvent.click(screen.getByRole('button', { name: 'button.save_db' }));
    await waitFor(() => expect(vi.mocked(apiClient).mock.calls.some(c => c[0] === 'submitDataAsj')).toBe(true));

    const payload = savedPayload();
    expect(payload.kenalan_jepang.hubungan_id).toBe('AYAH');
    expect(payload.kenalan_jepang.hubungan_jp).toBe('父');
  });

  it('kenalan: pekerjaan juga mengisi kolom kanji dari daftar, bukan diketik ulang', async () => {
    render(<AiCvForm />);
    const kerja = document.getElementById('ai_kenalan_kerja_id') as HTMLSelectElement;
    fireEvent.change(kerja, { target: { value: 'OPERATOR PRODUKSI' } });

    fireEvent.input(document.getElementById('ai_hp') as HTMLInputElement, { target: { value: WA } });
    await fireEvent.click(screen.getByRole('button', { name: 'button.save_db' }));
    await waitFor(() => expect(vi.mocked(apiClient).mock.calls.some(c => c[0] === 'submitDataAsj')).toBe(true));

    const payload = savedPayload();
    expect(payload.kenalan_jepang.pekerjaan_id).toBe('OPERATOR PRODUKSI');
    // `jpOf` extracts the kanji, never the whole bilingual label.
    expect(payload.kenalan_jepang.pekerjaan_jp).toBe('工場作業員');
  });

  it('tidak ada kotak JP kedua untuk field yang dropdownnya sudah bilingual', () => {
    render(<AiCvForm />);
    // The five boxes removed on 2026-10-08. Asserting ABSENCE is the point:
    // re-adding one restores exactly the noise the owner asked to remove, and a
    // test that only checked what renders would not notice.
    for (const id of ['ai_gender_jp', 'ai_agama_jp', 'ai_status_jp', 'ai_kenalan_hub_jp', 'ai_kenalan_kerja_jp']) {
      expect(document.getElementById(id), `${id} must not be rendered`).toBeNull();
    }
    // Control: the ID halves are still there, so a form that failed to render
    // at all cannot make this test pass vacuously.
    expect(document.getElementById('ai_gender')).toBeTruthy();
    expect(document.getElementById('ai_kenalan_hub_id')).toBeTruthy();
  });

  it('ukuran sepatu/baju/topi memakai dropdown ukuran JP, bukan teks bebas', () => {
    render(<AiCvForm />);
    // "XL" alone is ambiguous on a Japanese form; the dropdown carries the JP
    // equivalent as the label so the candidate picks the right one.
    const sepatu = document.getElementById('ai_sepatu') as HTMLSelectElement;
    expect(sepatu.tagName).toBe('SELECT');
    const labels = [...sepatu.options].map(o => o.textContent);
    expect(labels.some(l => l?.includes('JP 26.0cm'))).toBe(true);

    const baju = document.getElementById('ai_baju') as HTMLSelectElement;
    expect([...baju.options].map(o => o.textContent).some(l => l?.includes('JP LL'))).toBe(true);
  });

  it('tanggal lahir mengisi umur otomatis (turunan, bukan dua pertanyaan)', () => {
    render(<AiCvForm />);
    const tgl = document.getElementById('ai_tgllahir') as HTMLInputElement;
    const umur = document.getElementById('ai_umur') as HTMLInputElement;
    expect(umur.value).toBe('');
    expect(umur.readOnly).toBe(false);

    fireEvent.input(tgl, { target: { value: '2000-01-15' } });
    // Computed, not hardcoded: the test must not break every January.
    const expected = String(new Date().getFullYear() - 2000 - (new Date() < new Date(new Date().getFullYear(), 0, 15) ? 1 : 0));
    expect(umur.value).toBe(expected);
    /* Terkunci setelah tanggal lahir sah: umur adalah TURUNAN. Kalau kotaknya
       tetap bisa diketik, kandidat bisa menulis 20 untuk orang yang sudah 21 —
       persis keluhan pemilik 2026-12-05. */
    expect(umur.readOnly).toBe(true);
  });

  it('usia dihitung dari tanggal lahir, bukan dari kolom umur yang tersimpan', () => {
    // `umurDariTglLahir` diuji terpisah (lib/usia.test.ts); di sini yang
    // dikunci adalah KOTAKNYA memakai hasil hitung, bukan angka state.
    render(<AiCvForm />);
    const tgl = document.getElementById('ai_tgllahir') as HTMLInputElement;
    const umur = document.getElementById('ai_umur') as HTMLInputElement;
    fireEvent.input(tgl, { target: { value: '2005-05-24' } });
    const kini = new Date();
    let harap = kini.getFullYear() - 2005;
    if (kini.getMonth() < 4 || (kini.getMonth() === 4 && kini.getDate() < 24)) harap -= 1;
    expect(umur.value).toBe(String(harap));
  });

  it('kolom esai: pilih contoh mengisi kedua kotak, lalu tetap bisa disunting sendiri', () => {
    render(<AiCvForm />);
    const pilih = document.getElementById('ai_saran_lebih_id') as HTMLSelectElement;
    if (!pilih) throw new Error('dropdown contoh jawaban tidak dirender');
    expect(pilih.options.length).toBeGreaterThan(1);
    // Opsi pertama adalah placeholder; nilai saran dibaca dari atribut `value`.
    const contoh = [...pilih.options].find(o => (o.textContent || '').includes('Cepat belajar'));
    if (!contoh) throw new Error('saran "Cepat belajar" hilang dari daftar');
    fireEvent.change(pilih, { target: { value: contoh.value } });

    const id = document.getElementById('ai_lebih_id') as HTMLTextAreaElement;
    const jp = document.getElementById('ai_lebih_jp') as HTMLTextAreaElement;
    expect(id.value).toContain('Cepat belajar');
    expect(jp.value).toContain('新しいこと');

    // Daftar TIDAK mengikat nilai: kotaknya tetap teks bebas.
    fireEvent.input(id, { target: { value: 'Saya disiplin dan cepat belajar.' } });
    expect(id.value).toBe('Saya disiplin dan cepat belajar.');
    expect(pilih.value).toBe('');
  });

  it('keahlian khusus: pilih dari daftar MENAMBAH butir, tidak menduplikasi', () => {
    render(<AiCvForm />);
    const pilih = document.getElementById('ai_saran_keahlian_id') as HTMLSelectElement;
    if (!pilih) throw new Error('dropdown keahlian tidak dirender');
    const id = document.getElementById('ai_keahlian_id') as HTMLTextAreaElement;
    const jp = document.getElementById('ai_keahlian_jp') as HTMLTextAreaElement;

    // `options[0]` adalah placeholder, jadi indeks DOM ≠ nilai opsi: nilainya
    // dibaca dari atribut `value`, bukan dari posisi.
    const opsiNilai = (cari: string) =>
      [...pilih.options].find(o => (o.textContent || '').includes(cari))?.value ?? '';
    const las = opsiNilai('溶接');
    expect(las).not.toBe('');
    fireEvent.change(pilih, { target: { value: las } });
    expect(id.value).toContain('MENGELAS');
    expect(jp.value).toContain('溶接');

    // Pilih butir kedua: ditambahkan, bukan menimpa.
    const masak = opsiNilai('インドネシア料理');
    fireEvent.change(pilih, { target: { value: masak } });
    expect(id.value).toContain('MEMASAK MASAKAN INDONESIA');
    expect(id.value).toContain('MENGELAS');

    // Pilih butir yang sama dua kali: tidak boleh dobel.
    fireEvent.change(pilih, { target: { value: las } });
    expect(id.value.match(/MENGELAS/g) ?? []).toHaveLength(1);
  });

  it('tanggal lahir tidak masuk akal TIDAK menulis umur palsu', () => {
    render(<AiCvForm />);
    fireEvent.input(document.getElementById('ai_tgllahir') as HTMLInputElement, { target: { value: '2000-02-31' } });
    // 31 February rolls over to 2 March in JS Date. Accepting it would show a
    // plausible age derived from a date the candidate never entered.
    expect((document.getElementById('ai_umur') as HTMLInputElement).value).toBe('');
  });

  it('seksi pendidikan punya kontrol nyata, bukan hanya teks "Belum ada data"', () => {
    render(<AiCvForm />);
    expect(document.getElementById('ai-edu-tingkat-0')).toBeTruthy();
    expect(document.getElementById('ai_edu-sekolah-id-0')).toBeTruthy();
    // Periods are a month+year pair now, so each one is two controls. Asserting
    // both halves is the point: a single leftover <select> would mean the
    // MonthYearField swap only half-landed, and the month (or the year) would
    // be unreachable for that row.
    expect(document.getElementById('ai-edu-masuk-0-month')).toBeTruthy();
    expect(document.getElementById('ai-edu-masuk-0-year')).toBeTruthy();
    expect(document.getElementById('ai-edu-lulus-0-month')).toBeTruthy();
    expect(document.getElementById('ai-edu-lulus-0-year')).toBeTruthy();
    expect(document.getElementById('ai-job-masuk-0-month')).toBeTruthy();
    expect(document.getElementById('ai-job-masuk-0-year')).toBeTruthy();
    expect(document.getElementById('ai-job-keluar-0-month')).toBeTruthy();
    expect(document.getElementById('ai-job-keluar-0-year')).toBeTruthy();
    // And the old single-select ids are gone, so nothing renders both controls.
    expect(document.getElementById('ai-edu-masuk-0')).toBeNull();
  });

  it('baris pendidikan berhenti di enam slot — jumlah yang dicetak template', () => {
    render(<AiCvForm />);
    // Migrasi 028 menaikkan EDU_MAX 5 -> 6 dan seed-nya ikut menjadi SD..LPK,
    // jadi form terbuka dengan SEMUA slot terpakai dan seksi pendidikan tidak
    // lagi menawarkan "+". Tombol "+" pertama di halaman karena itu milik
    // Pekerjaan, bukan pendidikan.
    expect(document.getElementById('ai_edu-sekolah-id-5')).toBeTruthy();
    expect(document.getElementById('ai_edu-sekolah-id-6')).toBeNull();

    fireEvent.click(screen.getAllByText('ai_cv.row_tambah')[0]);
    // Klik itu menambah baris PEKERJAAN; pendidikan tetap enam. Kalau EDU_MAX
    // suatu saat naik tanpa seed/tiang cetak ikut naik, baris ke-7 muncul di
    // sini dan tes ini gagal — itulah gunanya.
    expect(document.getElementById('ai_job-perusahaan-id-1')).toBeTruthy();
    expect(document.getElementById('ai_edu-sekolah-id-6')).toBeNull();
  });

  /* Sejak `candidate_pekerjaan` (migrasi 032) riwayat kerja tidak lagi dibatasi
     kolom `pekerjaan_1..3`, jadi batas 3 berhenti menjadi batas DATA. Angka
     dinaikkan ke 8 supaya kandidat bisa menyimpan lebih banyak — data nyata
     sudah ada yang 8 (ASJ00184) dan dulu 5 di antaranya terpotong saat simpan.
     Pendidikan tetap 6 (slot cetak) dan keluarga 5. */
  it('batas baris: pekerjaan 8 (data tak dibatasi kolom), pendidikan 6, keluarga 5', () => {
    render(<AiCvForm />);
    expect(document.getElementById('ai_job-perusahaan-id-0')).toBeTruthy();
    expect(document.getElementById('ai_fam-nama-0')).toBeTruthy();
    // The caps differ per section, so asserting one does not prove the others.
    const src = readFileSync('src/components/forms/AiCvForm.tsx', 'utf8');
    expect(src).toContain('const JOB_MAX = 8;');
    expect(src).toContain('const FAM_MAX = 5;');
    expect(src).toContain('const EDU_MAX = 6;');
  });

  /* Keluhan pemilik 2026-11-02: form CV "dijejalkan" dan harus nyaman di HP.
     Dua sifat yang dikunci di sini:
       1. PERIODE lebih dulu di DOM — rirekisho membaca kronologi, jadi itu yang
          pertama dicek siswa. Kalau urutan kolom dikembalikan ke perusahaan-dulu,
          tes ini gagal.
       2. Kolom jarang (雇用形態/業種/備考/退職理由) ada di dalam <details> yang
          TERBUKA (pemilik 2026-12-05: "kadang anak sering lupa pencet detail
          nya, bisa gak auto kebuka saja"). ID-nya tetap sama supaya payload
          tidak putus. */
  it('riwayat kerja: periode di urutan pertama, detail pekerjaan terbuka', () => {
    render(<AiCvForm />);
    // `MonthYearField` memakai id apa adanya (`ai-job-masuk-0` + `-month`),
    // sedangkan `Field` menambahkan prefiks `ai_`. Dua ejaan ini memang beda.
    const masuk = document.getElementById('ai-job-masuk-0-month');
    const perusahaan = document.getElementById('ai_job-perusahaan-id-0');
    if (!masuk || !perusahaan) {
      throw new Error(`kolom pekerjaan tidak lengkap (masuk=${!!masuk} perusahaan=${!!perusahaan})`);
    }

    // 1. periode mendahului perusahaan
    expect(masuk.compareDocumentPosition(perusahaan) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();

    // 2. kolom jarang berada di <details> yang SUDAH TERBUKA
    const jenis = document.getElementById('ai_job-jenis-0');
    if (!jenis) throw new Error('status kerja hilang — payload akan kehilangan 雇用形態');
    const details = jenis.closest('details');
    expect(details).toBeTruthy();
    expect(details?.hasAttribute('open')).toBe(true);

    // 3. dan tidak ada grid dua-kolom tanpa breakpoint yang memaksa di HP
    const src = readFileSync('src/components/forms/AiCvForm.tsx', 'utf8');
    const jobBlock = src.slice(src.indexOf("sec_pekerjaan"), src.indexOf("sec_keluarga"));
    expect(jobBlock).toContain('grid-cols-1 gap-2 sm:grid-cols-2');
    expect(jobBlock).not.toContain('"grid grid-cols-2 gap-2"');
  });

  it('baris dinamis ikut terkirim di payload saat terisi', async () => {
    render(<AiCvForm />);
    // `saveToDatabase` refuses to run without a WA (it is the payload's
    // `context.wa`), so the field has to be filled before the button does
    // anything — otherwise this test would pass by asserting nothing.
    fireEvent.input(document.getElementById('ai_hp') as HTMLInputElement, { target: { value: WA } });
    fireEvent.input(document.getElementById('ai_edu-sekolah-id-0') as HTMLInputElement, { target: { value: 'SMA NEGERI 1' } });
    fireEvent.change(document.getElementById('ai-edu-tingkat-0') as HTMLSelectElement, { target: { value: 'SMA' } });
    fireEvent.input(document.getElementById('ai_job-perusahaan-id-0') as HTMLInputElement, { target: { value: 'PT TEST' } });

    await fireEvent.click(screen.getByRole('button', { name: 'button.save_db' }));
    await waitFor(() => expect(vi.mocked(apiClient).mock.calls.some(c => c[0] === 'submitDataAsj')).toBe(true));
    const payload = savedPayload();

    expect(payload.pendidikan).toHaveLength(1);
    expect(payload.pendidikan[0].nama_sekolah).toBe('SMA NEGERI 1');
    expect(payload.pendidikan[0].tingkat).toBe('SMA');
    expect(payload.pekerjaan).toHaveLength(1);
    expect(payload.pekerjaan[0].nama_perusahaan).toBe('PT TEST');
    // Untouched family row is filtered out rather than sent as an empty object,
    // which would print as a blank line on the CV.
    expect(payload.keluarga).toHaveLength(0);
  });

  // Keluhan pemilik 2026-11-03: *"ini kok kembar kembar sih bikin 1 saja tapi
  // yg lengkap"*. "Bhs Jepang" dan "Nilai" dihapus dari form; keduanya kini
  // DITURUNKAN dari baris ujian, sementara kolom `bahasa`/`jft` tetap ditulis
  // karena template membacanya. Tes ini mengunci keduanya sekaligus: tidak ada
  // lagi kotak kembar, DAN kolomnya tetap terisi.
  it('ujian bahasa mengisi kolom 日本語能力 + 点数 — satu tempat isi, dua kolom terisi', async () => {
    render(<AiCvForm />);
    // Kotak kembar itu harus BENAR-BENAR hilang, bukan sekadar disembunyikan.
    expect(document.getElementById('ai_bhs_jepang')).toBeNull();
    expect(document.getElementById('ai_nilai')).toBeNull();

    fireEvent.input(document.getElementById('ai_hp') as HTMLInputElement, { target: { value: WA } });
    fireEvent.input(document.getElementById('ai_ujian-nama-0') as HTMLInputElement, { target: { value: 'JFT-BASIC A2' } });
    fireEvent.input(document.getElementById('ai_ujian-nilai-0') as HTMLInputElement, { target: { value: '120/180' } });

    await fireEvent.click(screen.getByRole('button', { name: 'button.save_db' }));
    await waitFor(() => expect(vi.mocked(apiClient).mock.calls.some(c => c[0] === 'submitDataAsj')).toBe(true));
    const payload = savedPayload();

    expect(payload.sertifikasi.bahasa).toBe('JFT-BASIC A2');
    expect(payload.sertifikasi.jft).toBe('120/180');
    // Bidang SSW tetap terpisah: itu 在留資格, bukan ujian.
    expect(payload.sertifikasi.ssw).toBe(payload.sertifikasi.bidang);
  });

  it('ujian TANPA tanggal tetap dikenali saat form dibuka ulang', () => {
    // `ujianLine` hanya menulis "— lulus YYYY-MM" kalau tanggalnya ada, jadi
    // ujian tanpa tanggal menghasilkan baris telanjang. Dulu baris itu jatuh ke
    // kotak 他資格 dan ujiannya hilang dari repeater.
    const text = 'JFT-BASIC A2';
    const p = parseUjian(text);
    expect(p.rows).toHaveLength(1);
    expect(p.rows[0].nama).toBe('JFT-BASIC A2');
    expect(p.sisa).toBe('');
  });

  // Keluhan pemilik 2026-10-25: siswa tidak melihat tombol "+" sehingga riwayat
  // sekolahnya kosong dan CV-nya salah urutan. Kelima slot harus SUDAH ada,
  // jenjangnya benar, dan baris yang belum diisi tidak boleh ikut terkirim.
  it('form dibuka dengan enam baris pendidikan baku berjenjang SD → LPK', () => {
    render(<AiCvForm />);
    const levels = ['SD', 'SMP', 'SMA', 'D3', 'S1', 'LPK'];
    levels.forEach((lv, i) => {
      expect((document.getElementById(`ai-edu-tingkat-${i}`) as HTMLSelectElement).value).toBe(lv);
      expect(document.getElementById(`ai_edu-sekolah-id-${i}`)).not.toBeNull();
    });
    // Slotnya sudah penuh (EDU_MAX=6) — tidak perlu tombol "+" untuk pendidikan.
  });

  it('urutan baris pendidikan dipaksa SD → SMP → SMA, bukan urutan ketik', () => {
    render(<AiCvForm seedEdu={false} />);
    // Fill the first row with SMA, then add a second and fill it with SD. The
    // candidate typed the most recent school first — the reported complaint —
    // and the form has to put SD back on top regardless.
    fireEvent.input(document.getElementById('ai_edu-sekolah-id-0') as HTMLInputElement, { target: { value: 'SMA NEGERI 1' } });
    fireEvent.change(document.getElementById('ai-edu-tingkat-0') as HTMLSelectElement, { target: { value: 'SMA' } });

    fireEvent.click(screen.getAllByText('ai_cv.row_tambah')[0]);
    fireEvent.input(document.getElementById('ai_edu-sekolah-id-1') as HTMLInputElement, { target: { value: 'SD NEGERI 2' } });
    fireEvent.change(document.getElementById('ai-edu-tingkat-1') as HTMLSelectElement, { target: { value: 'SD' } });

    // Values, not just select states: the school name has to travel with its
    // level, or the reorder would silently swap the two schools' attributes.
    expect((document.getElementById('ai_edu-sekolah-id-0') as HTMLInputElement).value).toBe('SD NEGERI 2');
    expect((document.getElementById('ai-edu-tingkat-0') as HTMLSelectElement).value).toBe('SD');
    expect((document.getElementById('ai_edu-sekolah-id-1') as HTMLInputElement).value).toBe('SMA NEGERI 1');
    expect((document.getElementById('ai-edu-tingkat-1') as HTMLSelectElement).value).toBe('SMA');
  });

  // The two tests above assert VALUES by slot, and a fully controlled input
  // renders the right value even when the wrong DOM node is reused — so they
  // pass with `key={index}` too. The defect index keys actually cause is that
  // the *node* stays in its slot while the row underneath it changes. These two
  // tests pin the node, which is what reorders incorrectly.
  it('key baris = identitas, bukan indeks: node DOM ikut PINDAH saat baris diurut ulang', () => {
    render(<AiCvForm seedEdu={false} />);
    fireEvent.input(document.getElementById('ai_edu-sekolah-id-0') as HTMLInputElement, { target: { value: 'SMA NEGERI 1' } });
    fireEvent.change(document.getElementById('ai-edu-tingkat-0') as HTMLSelectElement, { target: { value: 'SMA' } });
    fireEvent.click(screen.getAllByText('ai_cv.row_tambah')[0]);
    fireEvent.input(document.getElementById('ai_edu-sekolah-id-1') as HTMLInputElement, { target: { value: 'SD NEGERI 2' } });

    // The actual DOM node holding the SD row, captured BEFORE the reorder.
    const sdNode = document.getElementById('ai_edu-sekolah-id-1') as HTMLInputElement;
    expect(sdNode.value).toBe('SD NEGERI 2');

    // Changing the level triggers `sortEduRows`; SD outranks SMA and the
    // two rows swap.
    fireEvent.change(document.getElementById('ai-edu-tingkat-1') as HTMLSelectElement, { target: { value: 'SD' } });

    // With `key={index}` the slot is reused: `sdNode` stays in slot 1 and is
    // handed the SMA row's props, so the SD row silently loses its own input
    // node (and its focus, IME composition and internal state). With `key={id}`
    // the node travels with its row.
    expect(sdNode.value).toBe('SD NEGERI 2');
    expect(document.getElementById('ai_edu-sekolah-id-0')).toBe(sdNode);
    expect((document.getElementById('ai_edu-sekolah-id-1') as HTMLInputElement).value).toBe('SMA NEGERI 1');
  });

  it('state internal baris (bulan pending) ikut PINDAH dengan barisnya saat diurut ulang', () => {
    render(<AiCvForm />);
    fireEvent.input(document.getElementById('ai_edu-sekolah-id-0') as HTMLInputElement, { target: { value: 'SMA NEGERI 1' } });
    fireEvent.change(document.getElementById('ai-edu-tingkat-0') as HTMLSelectElement, { target: { value: 'SMA/SMK' } });
    fireEvent.click(screen.getAllByText('ai_cv.row_tambah')[0]);
    fireEvent.input(document.getElementById('ai_edu-sekolah-id-1') as HTMLInputElement, { target: { value: 'SD NEGERI 2' } });

    // A month picked before a year is held inside `MonthYearField` as
    // `pendingMonth` — per-row state that lives in the DOM subtree rather than
    // in the list, so it is the clearest witness of where a reused node's state
    // ends up.
    fireEvent.change(document.getElementById('ai-edu-masuk-1-month') as HTMLSelectElement, { target: { value: '02' } });
    expect((document.getElementById('ai-edu-masuk-1-month') as HTMLSelectElement).value).toBe('02');

    // SD outranks SMA/SMK → the rows swap.
    fireEvent.change(document.getElementById('ai-edu-tingkat-1') as HTMLSelectElement, { target: { value: 'SD' } });

    // The pending month belongs to the SD row, which is now row 0. It must be
    // shown there — and must NOT be left behind on the SMA row it was typed in.
    expect((document.getElementById('ai-edu-masuk-0-month') as HTMLSelectElement).value).toBe('02');
    expect((document.getElementById('ai-edu-masuk-1-month') as HTMLSelectElement).value).toBe('');
  });

  it('tingkat di luar daftar (mis. "SMK" bawaan data lama) tetap ikut terurut benar', () => {
    render(<AiCvForm seedEdu={false} />);

    // The form's own list spells this "SMA/SMK"; legacy rows carry bare "SMK".
    // Two things have to hold for such a row to survive a round-trip:
    //   - the value stays reachable as an <option> (or the control snaps to the
    //     blank option), and
    //   - the value still ranks correctly (or the row sorts to the bottom).
    // `levelOptions` is asserted directly in cvRows.test.ts; what can only be
    // tested here is that the form actually routes the level through the
    // ranker, so a legacy "SMK" row lands below SMP and above nothing.
    fireEvent.input(document.getElementById('ai_edu-sekolah-id-0') as HTMLInputElement, { target: { value: 'SMK NEGERI 3' } });
    fireEvent.change(document.getElementById('ai-edu-tingkat-0') as HTMLSelectElement, { target: { value: 'SMA/SMK' } });

    fireEvent.click(screen.getAllByText('ai_cv.row_tambah')[0]);
    fireEvent.input(document.getElementById('ai_edu-sekolah-id-1') as HTMLInputElement, { target: { value: 'SMP NEGERI 1' } });
    fireEvent.change(document.getElementById('ai-edu-tingkat-1') as HTMLSelectElement, { target: { value: 'SMP' } });

    // SMP was entered second and must end up first — the same guarantee as the
    // SD/SMA case, asserted with the spellings the dropdown does not offer.
    expect((document.getElementById('ai_edu-sekolah-id-0') as HTMLInputElement).value).toBe('SMP NEGERI 1');
    expect((document.getElementById('ai_edu-sekolah-id-1') as HTMLInputElement).value).toBe('SMK NEGERI 3');
  });

  it('periode sekolah terkirim sebagai "YYYY-MM" saat bulan dipilih', async () => {
    render(<AiCvForm />);
    fireEvent.input(document.getElementById('ai_hp') as HTMLInputElement, { target: { value: WA } });
    fireEvent.input(document.getElementById('ai_edu-sekolah-id-0') as HTMLInputElement, { target: { value: 'SMA NEGERI 1' } });
    fireEvent.change(document.getElementById('ai-edu-masuk-0-month') as HTMLSelectElement, { target: { value: '02' } });
    fireEvent.change(document.getElementById('ai-edu-masuk-0-year') as HTMLSelectElement, { target: { value: '2018' } });

    await fireEvent.click(screen.getByRole('button', { name: 'button.save_db' }));
    await waitFor(() => expect(vi.mocked(apiClient).mock.calls.some(c => c[0] === 'submitDataAsj')).toBe(true));
    const payload = savedPayload();

    // The backend stores one text column per period, so this is the whole wire
    // contract — and fmtMonthYearJp already renders '2018-02' as 2018年2月.
    expect(payload.pendidikan[0].tahun_masuk).toBe('2018-02');
  });

  it('periode tahun-saja terkirim tanpa bulan karangan', async () => {
    render(<AiCvForm />);
    fireEvent.input(document.getElementById('ai_hp') as HTMLInputElement, { target: { value: WA } });
    fireEvent.input(document.getElementById('ai_edu-sekolah-id-0') as HTMLInputElement, { target: { value: 'SMP NEGERI 1' } });
    // Year only — the shape most legacy rows have, and the one a bare
    // <input type="month"> would have silently erased.
    fireEvent.change(document.getElementById('ai-edu-lulus-0-year') as HTMLSelectElement, { target: { value: '2021' } });

    await fireEvent.click(screen.getByRole('button', { name: 'button.save_db' }));
    await waitFor(() => expect(vi.mocked(apiClient).mock.calls.some(c => c[0] === 'submitDataAsj')).toBe(true));
    const payload = savedPayload();

    // NOT '2021-01'. A defaulted month would print 2021年1月 — a graduation
    // date the candidate never gave.
    expect(payload.pendidikan[0].tahun_lulus).toBe('2021');
  });

  it('jabatan pakai ComboSelect: mengetik nama resmi mengisi kolom kanji otomatis', async () => {
    render(<AiCvForm />);
    fireEvent.input(document.getElementById('ai_hp') as HTMLInputElement, { target: { value: WA } });
    fireEvent.input(document.getElementById('ai_job-perusahaan-id-0') as HTMLInputElement, { target: { value: 'PT TEST' } });

    const combo = document.getElementById('ai_job-jabatan-id-0') as HTMLInputElement;
    // Type the list's own spelling. The KI is what matters: the kanji column
    // must receive 工場作業員, NOT the whole bilingual label.
    fireEvent.input(combo, { target: { value: 'OPERATOR PRODUKSI' } });

    expect((document.getElementById('ai_job-jabatan-jp-0') as HTMLInputElement).value).toBe('工場作業員');
  });

  // REGRESSION GUARD: the dropdown used to compute `matches.slice(0, 50)`, so
  // with no query typed it rendered 50 of PEKERJAAN's 100 entries and the other
  // 50 could not be reached by scrolling at all. The cap was silent — the CV
  // Master form shows the same registry in full, so the same candidate saw all
  // 100 in one form and half in the other.
  //
  // The assertion is EQUALITY against the registry length, not `>= 50`: any
  // cap (slice(0, 50), slice(0, 80), slice(0, 99)) reintroduces the defect and
  // must fail this test, so a partial count would leave the door open.
  it('dropdown jabatan menampilkan SELURUH opsi tanpa query — tidak ada cap tersembunyi', () => {
    render(<AiCvForm />);
    fireEvent.input(document.getElementById('ai_hp') as HTMLInputElement, { target: { value: WA } });

    const combo = document.getElementById('ai_job-jabatan-id-0') as HTMLInputElement;
    // Focus — not typing — opens the list, which is exactly the no-query state
    // the cap truncated.
    fireEvent.focus(combo);

    const list = document.getElementById('ai_job-jabatan-id-0-list') as HTMLUListElement | null;
    if (!list) throw new Error('dropdown ComboSelect tidak terbuka saat focus');

    expect(list.querySelectorAll('li').length).toBe(PEKERJAAN.length);
    // The concrete symptom: option #100 (the last entry) was absent from the DOM
    // entirely. Reachable by scrolling means present, so assert presence.
    const last = PEKERJAAN[PEKERJAAN.length - 1];
    expect(list.textContent).toContain(pairDisplay(last[0], last[1]));
  });

  it('jabatan di luar daftar tetap terkirim apa adanya, bukan ditolak', async () => {
    render(<AiCvForm />);
    fireEvent.input(document.getElementById('ai_hp') as HTMLInputElement, { target: { value: WA } });
    fireEvent.input(document.getElementById('ai_job-perusahaan-id-0') as HTMLInputElement, { target: { value: 'PT TEST' } });
    // Owner's requirement: typing must not be blocked. A candidate whose job is
    // not on the list of 100 keeps their own words.
    fireEvent.input(document.getElementById('ai_job-jabatan-id-0') as HTMLInputElement, { target: { value: 'PENJAGA KEBUN' } });

    await fireEvent.click(screen.getByRole('button', { name: 'button.save_db' }));
    await waitFor(() => expect(vi.mocked(apiClient).mock.calls.some(c => c[0] === 'submitDataAsj')).toBe(true));
    const payload = savedPayload();

    expect(payload.pekerjaan[0].jabatan ?? (payload.pekerjaan[0] as Record<string, unknown>).jabatan_id).toBe('PENJAGA KEBUN');
  });

  it('gender_jp ikut terkirim supaya kolom kanji tidak hilang saat submit', async () => {
    render(<AiCvForm />);
    fireEvent.input(document.getElementById('ai_hp') as HTMLInputElement, { target: { value: WA } });
    fireEvent.change(screen.getByTestId('ai-pair-gender') as HTMLSelectElement, { target: { value: 'LAKI-LAKI' } });
    await fireEvent.click(screen.getByRole('button', { name: 'button.save_db' }));
    await waitFor(() => expect(vi.mocked(apiClient).mock.calls.some(c => c[0] === 'submitDataAsj')).toBe(true));
    const payload = savedPayload();
    expect(payload.identitas.gender).toBe('LAKI-LAKI');
    expect(payload.identitas.gender_jp).toBe('男性');
  });
});

describe('AiCvForm — state tombol SIMPAN & guard ekstensi', () => {
  const WA = '081234567890';

  beforeEach(() => {
    localStorage.clear();
    authStore.set({ ...KANDIDAT });
    fetchMock.mockReset();
    vi.mocked(showToast).mockReset();
    vi.mocked(apiClient).mockReset();
    vi.mocked(uploadMany).mockClear();
    vi.stubGlobal('fetch', fetchMock);
    // Every action succeeds; `submitDataAsj` is the one that matters here.
    // `as never` (not `as any`) is the convention `routeApi` above uses: the
    // mock's return type is the apiClient promise, and `never` satisfies it
    // without widening the value to `any` and losing the checks around it.
    vi.mocked(apiClient).mockImplementation(async () => ({ success: true }) as never);
  });
  afterEach(() => { cleanup(); vi.unstubAllGlobals(); });

  it('tombol SIMPAN menjadi disabled selama submit (cegah kirim dua kali)', async () => {
    let release: (v: unknown) => void = () => {};
    const gate = new Promise((r) => { release = r; });
    // `submitDataAsj` never settles until `release()` runs, which is what makes
    // the button's in-flight state observable. Everything else resolves at once
    // so the form reaches the save path. `as never` matches `routeApi` above.
    vi.mocked(apiClient).mockImplementation((async (action: string) => {
      if (action === 'submitDataAsj') return gate;
      return { success: true };
    }) as never);

    render(<AiCvForm />);
    fireEvent.input(document.getElementById('ai_hp') as HTMLInputElement, { target: { value: WA } });
    const btn = screen.getByRole('button', { name: 'button.save_db' }) as HTMLButtonElement;

    await fireEvent.click(btn);
    // The load-bearing assertion: while the submit is in flight the same
    // control cannot be pressed again.
    await waitFor(() => expect(btn.disabled).toBe(true));

    release({ success: true });
    await waitFor(() => expect(btn.disabled).toBe(false));
  });

  it('ekstensi salah DITOLAK sebelum ada byte yang diunggah', async () => {
    render(<AiCvForm />);
    fireEvent.input(document.getElementById('ai_hp') as HTMLInputElement, { target: { value: WA } });
    const file = new File(['x'], 'sertifikat.docx', { type: 'application/vnd.openxmlformats' });
    const input = document.getElementById('ai_doc_jft') as HTMLInputElement;
    Object.defineProperty(input, 'files', { value: [file] });
    fireEvent.change(input);

    await fireEvent.click(screen.getByRole('button', { name: 'button.save_db' }));

    // JFT is a certificate: PDF only. `accept=` is a picker hint that a dialog
    // or a rename gets past, so the rule is enforced in code.
    expect(vi.mocked(uploadMany)).not.toHaveBeenCalled();
    expect(vi.mocked(showToast).mock.calls.some(c => String(c[0]).includes('sertifikat.docx'))).toBe(true);
    expect(vi.mocked(apiClient).mock.calls.some(c => c[0] === 'submitDataAsj')).toBe(false);
  });

  it('KTP boleh foto HP (jpg) — aturan per-kelas dokumen, bukan satu aturan', async () => {
    render(<AiCvForm />);
    fireEvent.input(document.getElementById('ai_hp') as HTMLInputElement, { target: { value: WA } });
    const file = new File(['x'], 'ktp.jpg', { type: 'image/jpeg' });
    const input = document.getElementById('ai_doc_ktp') as HTMLInputElement;
    Object.defineProperty(input, 'files', { value: [file] });
    fireEvent.change(input);

    await fireEvent.click(screen.getByRole('button', { name: 'button.save_db' }));
    await waitFor(() => expect(vi.mocked(uploadMany)).toHaveBeenCalled());
  });

  /**
   * Permintaan pemilik 2026-10-21: "data yg upload ada thumbnailnya juga dan
   * bisa di preview langsung di app".
   *
   * Sebelumnya hanya slot FOTO yang punya pratinjau, dan hanya setelah draf
   * dimuat — berkas yang baru dipilih tidak menampilkan apa pun sampai Simpan,
   * jadi kandidat tidak tahu berkas mana yang sudah masuk.
   */
  it('berkas yang baru dipilih langsung punya thumbnail dan bisa dipratinjau di app', async () => {
    const create = (URL as unknown as { createObjectURL?: unknown }).createObjectURL;
    (URL as unknown as { createObjectURL: unknown }).createObjectURL = vi.fn(() => 'blob:mock-ktp');
    (URL as unknown as { revokeObjectURL: unknown }).revokeObjectURL = vi.fn();
    try {
      render(<AiCvForm />);
      const file = new File(['x'], 'ktp.jpg', { type: 'image/jpeg' });
      const input = document.getElementById('ai_doc_ktp') as HTMLInputElement;
      Object.defineProperty(input, 'files', { value: [file] });
      fireEvent.change(input);

      const thumb = await screen.findByRole('button', { name: 'ui.preview: cv.upload_ktp' });
      expect(thumb.querySelector('img')?.getAttribute('src')).toBe('blob:mock-ktp');

      fireEvent.click(thumb);
      // Modal pratinjau yang sama dengan panel admin — bukan tab baru, bukan unduhan.
      const modal = document.querySelector('.u-modal-shell');
      expect(modal).toBeTruthy();
      expect(modal?.querySelector('img')?.getAttribute('src')).toBe('blob:mock-ktp');
    } finally {
      (URL as unknown as { createObjectURL: unknown }).createObjectURL = create;
    }
  });
});

// ==========================================
// TESTS: keluhan pemilik 2026-10-13 — daftar pilihan yang tidak muncul
//
// (1) "kenapa isi manual di cv ai jenis pekerjaannya gak keluar, emang harus
//     tulis manual ya baru keluar pilihannya?" Daftar ComboSelect DISARING oleh
//     isi medan, jadi medan yang sudah berisi nilai — persis yang dilihat admin
//     setelah draf kandidat dimuat — hanya menampilkan SATU baris: nilainya
//     sendiri. Diukur di browser (Chromium, 1280x900, draf berisi
//     "OPERATOR PRODUKSI"): klik -> 1 baris; dikosongkan -> 100 baris. Klik
//     atau fokus harus MEMBUKA daftar, bukan menyaringnya.
// (2) "sama dengan jurusan sekolah smk ke atas?" Jurusan memang TIDAK punya
//     daftar sama sekali — ia kotak ketik bebas, padahal CV Master
//     (MasterFullForm) memakai daftar resmi JURUSAN yang sama.
// ==========================================
describe('AiCvForm — daftar pilihan pekerjaan & jurusan (2026-10-13)', () => {
  const WA = '081234567890';

  it('klik medan yang SUDAH berisi nilai membuka SELURUH daftar, bukan 1 baris', () => {
    render(<AiCvForm />);
    fireEvent.input(document.getElementById('ai_hp') as HTMLInputElement, { target: { value: WA } });

    const combo = document.getElementById('ai_job-jabatan-id-0') as HTMLInputElement;
    // Nilai yang sudah ada — keadaan setelah draf kandidat dimuat.
    fireEvent.input(combo, { target: { value: 'OPERATOR PRODUKSI' } });
    expect(combo.value).toBe('OPERATOR PRODUKSI');

    // Tutup daftar seperti pengguna (klik di luar), lalu buka lagi.
    fireEvent.mouseDown(document.body);
    fireEvent.focus(combo);

    const list = document.getElementById('ai_job-jabatan-id-0-list') as HTMLUListElement | null;
    if (!list) throw new Error('dropdown ComboSelect tidak terbuka saat fokus');
    expect(list.querySelectorAll('li').length).toBe(PEKERJAAN.length);
  });

  it('medan yang diketik TETAP menyaring daftar (perilaku lama tidak hilang)', () => {
    render(<AiCvForm />);
    fireEvent.input(document.getElementById('ai_hp') as HTMLInputElement, { target: { value: WA } });
    const combo = document.getElementById('ai_job-jabatan-id-0') as HTMLInputElement;
    fireEvent.focus(combo);
    fireEvent.input(combo, { target: { value: 'OPE' } });
    const list = document.getElementById('ai_job-jabatan-id-0-list') as HTMLUListElement | null;
    if (!list) throw new Error('dropdown tidak terbuka setelah mengetik');
    const n = list.querySelectorAll('li').length;
    expect(n).toBeGreaterThan(0);
    expect(n).toBeLessThan(PEKERJAAN.length);
  });

  it('jurusan sekolah punya daftar resmi (SMK ke atas), bukan kotak ketik kosong', () => {
    render(<AiCvForm />);
    fireEvent.input(document.getElementById('ai_hp') as HTMLInputElement, { target: { value: WA } });

    const jur = document.getElementById('ai_edu-jurusan-id-0') as HTMLInputElement | null;
    if (!jur) throw new Error('medan jurusan tidak ada');
    fireEvent.focus(jur);

    const list = document.getElementById('ai_edu-jurusan-id-0-list') as HTMLUListElement | null;
    if (!list) throw new Error('jurusan tidak punya daftar pilihan sama sekali');
    expect(list.querySelectorAll('li').length).toBe(JURUSAN.length);

    // Memilih jurusan resmi mengisi kolom kanji dari registri (sama seperti jabatan).
    fireEvent.input(jur, { target: { value: 'TEKNIK MESIN' } });
    expect((document.getElementById('ai_edu-jurusan-jp-0') as HTMLInputElement).value).toBe('機械工学');
  });
});

/**
 * MANUAL-FIRST + DUA MODE JEKLIN (keputusan pemilik 2026-10-25)
 *   *"cv ai isi manual, cuma ada bantuan ai. jeklin saja bisa mode chat atau
 *   translate kan"*.
 *
 * Yang dikunci di sini dua hal yang tidak bisa dilihat dari CSS:
 *   1. tab awal adalah FORM (dulu `chat`), dan
 *   2. mode terjemah mengirim PERMINTAAN TETAP, bukan teks yang diketik.
 * Tanpa (2), "mode terjemah" hanya tombol yang kelihatan berbeda.
 */
describe('AiCvForm — manual-first & mode Jeklin (2026-10-25)', () => {
  beforeEach(() => {
    localStorage.clear();
    authStore.set({ ...KANDIDAT });
    vi.mocked(showToast).mockReset();
    vi.mocked(apiClient).mockReset();
    routeApi({});
  });
  afterEach(() => {
    cleanup();
  });

  it('tab awal adalah form, bukan chat', () => {
    render(<AiCvForm />);
    const tabs = screen.getAllByRole('tab');
    const formTab = tabs.find((el) => el.textContent?.includes(t('form.preview_cv')));
    const chatTab = tabs.find((el) => el.textContent?.includes(t('form.ai_cv_chat')));
    if (!formTab || !chatTab) throw new Error('tab mobile tidak ditemukan');
    expect(formTab.getAttribute('aria-selected')).toBe('true');
    expect(chatTab.getAttribute('aria-selected')).toBe('false');
  });

  // 2026-10-29 — kontrak BARU. Tombol mode terjemah dulu mengirim kalimat
  // "Terjemahkan semua kolom …" ke `processAIChat`, jadi kelengkapannya
  // bergantung pada model: baris pendidikan/pekerjaan/keluarga dan `katakana`
  // tidak pernah ikut. Sekarang ia memanggil aksi deterministik
  // `terjemahkanKolomCv` dengan data BERSARANG (kontrak yang dibaca server),
  // dan TIDAK mengirim pesan chat.
  it('mode terjemah memanggil terjemahkanKolomCv dengan data bersarang, bukan pesan chat', async () => {
    const { apiClient } = await import('../../lib/apiClient');
    const calls: Array<{ action: string; payload: unknown }> = [];
    vi.mocked(apiClient).mockImplementation((async (action: string, args: unknown) => {
      calls.push({ action, payload: args });
      if (action === 'terjemahkanKolomCv') {
        return { success: true, jumlah: 1, sisa: 0, data: { identitas: { alamat_jp: '〒63453 ポノロゴ' } } };
      }
      return { success: true };
    }) as never);

    render(<AiCvForm />);
    const modeButtons = screen.getAllByRole('tab');
    const translateMode = modeButtons.find((el) => el.textContent?.includes(t('ai_cv.mode_translate')));
    if (!translateMode) throw new Error('tombol mode terjemah tidak ada');
    await fireEvent.click(translateMode);

    // Kotak ketik hilang: satu tombol, satu tugas.
    expect(screen.queryByPlaceholderText(t('form.placeholder_chat'))).toBeNull();
    // Isi satu kolom supaya payload punya bukti bentuk (state kosong = `{}`).
    const alamat = document.querySelector('#ai_alamat') as HTMLInputElement | null;
    if (!alamat) throw new Error('field alamat tidak ada');
    await fireEvent.input(alamat, { target: { value: 'PONOROGO JAWA TIMUR' } });

    await fireEvent.click(screen.getByRole('button', { name: new RegExp(t('ai_cv.translate_all')) }));

    await waitFor(() => {
      const call = calls.find((c) => c.action === 'terjemahkanKolomCv');
      if (!call) throw new Error('terjemahkanKolomCv tidak dipanggil');
      // Kontrak payload: `[{ data }]` — bentuk BERSARANG, karena server membaca
      // `identitas.alamat`, bukan `alamat`.
      const p = (call.payload as Array<{ data?: { identitas?: Record<string, string> } }>)[0];
      expect(p.data?.identitas?.alamat).toBe('PONOROGO JAWA TIMUR');
    });
    // Tidak ada satu pun giliran chat yang dikirim.
    expect(calls.some((c) => c.action === 'processAIChat')).toBe(false);
  });
});

// ==========================================
// 2026-10-29 — "sering gak sync alamatnya".
//
// Simpan CV hanya mengisi `alamat_jp` yang KOSONG, jadi alamat kanji yang sudah
// pernah dibuat tidak pernah diperbaiki setelah alamat Indonesianya berubah.
// Tombol "Sinkronkan dari alamat" mengirim satu field dengan `timpa: true`.
// ==========================================
describe('AiCvForm — sinkron alamat Jepang', () => {
  beforeEach(() => {
    localStorage.clear();
    authStore.set({ ...KANDIDAT });
    vi.mocked(showToast).mockReset();
    vi.mocked(apiClient).mockReset();
  });
  afterEach(() => {
    cleanup();
  });

  it('mengirim { identitas: { alamat } } + timpa, lalu mengisi alamat_jp', async () => {
    const calls: Array<{ action: string; payload: unknown }> = [];
    vi.mocked(apiClient).mockImplementation((async (action: string, args: unknown) => {
      calls.push({ action, payload: args });
      if (action === 'terjemahkanKolomCv') {
        return { success: true, jumlah: 1, sisa: 0, data: { identitas: { alamat_jp: '〒63453 ポノロゴ' } } };
      }
      return { success: true };
    }) as never);

    render(<AiCvForm />);

    const alamat = document.querySelector('#ai_alamat') as HTMLInputElement | null;
    if (!alamat) throw new Error('field alamat tidak ada');
    await fireEvent.input(alamat, { target: { value: 'PONOROGO JAWA TIMUR 63453' } });

    const tombol = screen.getByTestId('aksi-alamat_jp');
    await fireEvent.click(tombol);

    await waitFor(() => {
      const call = calls.find((c) => c.action === 'terjemahkanKolomCv');
      if (!call) throw new Error('terjemahkanKolomCv tidak dipanggil');
      const p = (call.payload as Array<Record<string, unknown>>)[0];
      // HANYA alamat yang dikirim: `timpa` pada formulir penuh akan menimpa
      // kolom Jepang yang sudah dikoreksi tangan.
      expect(p.timpa).toBe(true);
      expect(p.data).toEqual({ identitas: { alamat: 'PONOROGO JAWA TIMUR 63453' } });
    });

    await waitFor(() => {
      const jp = document.querySelector('#ai_alamat_jp') as HTMLInputElement | null;
      expect(jp?.value).toBe('〒63453 ポノロゴ');
    });
  });
});

// ==========================================
// 2026-10-30 — empat keluhan pemilik pada CV AI, semuanya di satu layar:
//
//  1. "mana yg tgl terbit paspor tempat penerbitan sim visa gak jelas" —
//     tiga tanggal berdiri tanpa judul tepat di bawah kotak SIM.
//  2. "dropdown pekerjaannya ga lengkap … karyawan swasta juga gak ada" —
//     daftar 120 baris tanpa pencarian yang jelas.
//  3. "ssw ternak juga gak ada" — datalist SSW tidak bisa dicari.
//  4. "status kerja cuma dikit dan harus milih gak bisa ketik manual" —
//     ini BUG, bukan keluhan selera: lihat tes ComboSelect di bawah.
//
// Nomor 4 adalah yang paling penting di berkas ini. `ComboSelect` memanggil
// `onPick('')` pada SETIAP ketikan yang tidak persis sama dengan satu entri.
// Untuk field yang `onInput` dan `onPick`-nya menulis KUNCI YANG SAMA
// (`visa`, `olahraga`, `job.jenis`, `fam.tinggal`, `lama_belajar_jp`), itu
// berarti: ketik "K" → tersimpan "K" → langsung dihapus jadi "" oleh onPick.
// Kotaknya kembali kosong, dan satu-satunya jalan mengisi adalah memilih dari
// daftar — persis yang dilaporkan.
// ==========================================
describe('AiCvForm — dokumen, status kerja, SSW & ujian (2026-10-30)', () => {
  const WA = '081234567890';

  beforeEach(() => {
    localStorage.clear();
    authStore.set({ ...KANDIDAT });
    vi.mocked(showToast).mockReset();
    vi.mocked(apiClient).mockReset();
    vi.mocked(apiClient).mockImplementation((async () => ({ success: true })) as never);
  });
  afterEach(() => cleanup());

  it('setiap kelompok dokumen punya judulnya sendiri, dan label tanggal menyebut "paspor"', () => {
    render(<AiCvForm />);
    // `t()` di berkas tes ini DIMOCK menjadi pengembalian kunci (lihat
    // `vi.mock('../../store/i18n')` di atas), jadi DOM hanya membuktikan bahwa
    // kelompok & kuncinya DIPAKAI. Redaksi kalimatnya diuji dari kamus di bawah.
    const teks = document.body.textContent || '';
    // Judul kelompok — inilah yang hilang sebelumnya, sehingga "Tgl Terbit"
    // terbaca sebagai tanggal SIM.
    expect(teks).toContain('ai_cv.group_paspor');
    expect(teks).toContain('ai_cv.group_sim');
    expect(teks).toContain('ai_cv.group_visa');

    const labels = [...document.querySelectorAll('label')].map((l) => (l.textContent || '').trim());
    for (const key of ['form.mf_tgl_terbit', 'form.mf_exp', 'form.mf_kota_paspor']) {
      expect(labels, `label ${key} tidak dipakai di form`).toContain(key);
    }

    // Dan redaksi kamusnya benar-benar menyebut dokumennya — inilah yang
    // membuat orang yang mengisi tahu tanggal itu milik paspor, bukan SIM.
    const dict = readFileSync('src/store/i18n.ts', 'utf8');
    for (const key of ['form.mf_tgl_terbit', 'form.mf_exp', 'form.mf_kota_paspor']) {
      const m = new RegExp(`"${key}":\\s*"([^"]+)"`).exec(dict);
      if (!m) throw new Error(`kunci ${key} tidak ada di kamus`);
      expect(m[1].toLowerCase(), `redaksi ${key} tidak menyebut paspor`).toContain('paspor');
    }
  });

  it('ComboSelect menerima teks bebas — status kerja bisa DIKETIK, bukan hanya dipilih', () => {
    render(<AiCvForm />);
    const jenis = document.getElementById('ai_job-jenis-0') as HTMLInputElement;
    if (!jenis) throw new Error('field status kerja tidak ada');

    // Teks yang TIDAK ada di JENIS_KERJA_PAIRS. Sebelum perbaikan, onPick('')
    // menghapusnya pada ketikan yang sama sehingga `value` kembali ''.
    fireEvent.input(jenis, { target: { value: 'KARYAWAN SWASTA KONTRAK' } });
    expect(jenis.value).toBe('KARYAWAN SWASTA KONTRAK');

    // Dan tetap bertahan setelah render berikutnya (state, bukan DOM saja).
    fireEvent.input(jenis, { target: { value: 'KARYAWAN SWASTA KONTRAK BAGIAN GUDANG' } });
    expect(jenis.value).toBe('KARYAWAN SWASTA KONTRAK BAGIAN GUDANG');
  });

  it('visa juga bisa diketik bebas — bukan hanya nilai dari daftar', () => {
    render(<AiCvForm />);
    const visa = document.getElementById('ai_visa') as HTMLInputElement;
    if (!visa) throw new Error('field visa tidak ada');
    fireEvent.input(visa, { target: { value: '特定活動（EPA）' } });
    expect(visa.value).toBe('特定活動（EPA）');
  });

  it('lisensi SSW bisa dicari dengan kata Indonesia dan memuat LIVESTOCK (ternak)', () => {
    render(<AiCvForm />);
    const lisensi = document.getElementById('ai_lisensi') as HTMLInputElement;
    if (!lisensi) throw new Error('field lisensi SSW tidak ada');

    // Daftar penuh memuat bidang ternak.
    fireEvent.focus(lisensi);
    const penuh = document.getElementById('ai_lisensi-list');
    if (!penuh) throw new Error('daftar SSW tidak terbuka saat focus');
    expect(penuh.textContent).toContain('LIVESTOCK');

    // Dan "ternak" benar-benar MENYARING ke bidang itu — kandidat tidak perlu
    // tahu istilah Inggrisnya.
    fireEvent.input(lisensi, { target: { value: 'ternak' } });
    const saring = document.getElementById('ai_lisensi-list');
    if (!saring) throw new Error('daftar SSW tertutup saat mengetik');
    const baris = [...saring.querySelectorAll('li')].map((li) => (li.textContent || ''));
    expect(baris.some((b) => b.includes('LIVESTOCK'))).toBe(true);
    expect(baris.some((b) => b.includes('KAIGO'))).toBe(false);
  });

  it('ujian: pilih JFT-Basic + bulan/tahun lulus → tersimpan sebagai 他資格', async () => {
    render(<AiCvForm />);
    fireEvent.input(document.getElementById('ai_hp') as HTMLInputElement, { target: { value: WA } });

    const nama = document.getElementById('ai_ujian-nama-0') as HTMLInputElement;
    if (!nama) throw new Error('field ujian tidak ada');
    fireEvent.focus(nama);
    const daftar = document.getElementById('ai_ujian-nama-0-list');
    if (!daftar) throw new Error('daftar ujian tidak terbuka');
    const jft = [...daftar.querySelectorAll('li')].find((li) => (li.textContent || '').includes('JFT-BASIC'));
    if (!jft) throw new Error('JFT-Basic tidak ada di daftar ujian');
    fireEvent.mouseDown(jft);

    // Bulan dulu, lalu tahun: urutan yang dipakai kandidat di layar.
    fireEvent.change(document.getElementById('ai-ujian-lulus-0-month') as HTMLSelectElement, { target: { value: '03' } });
    fireEvent.change(document.getElementById('ai-ujian-lulus-0-year') as HTMLSelectElement, { target: { value: '2024' } });

    await fireEvent.click(screen.getByRole('button', { name: 'button.save_db' }));
    await waitFor(() => expect(vi.mocked(apiClient).mock.calls.some((c) => c[0] === 'submitDataAsj')).toBe(true));

    const call = vi.mocked(apiClient).mock.calls.find((c) => c[0] === 'submitDataAsj');
    if (!call) throw new Error('submitDataAsj tidak terpanggil');
    const payload = (call[1] as unknown[])[0] as { sertifikasi: { sertifikat_lain: string } };
    expect(payload.sertifikasi.sertifikat_lain).toContain('JFT-BASIC');
    expect(payload.sertifikasi.sertifikat_lain).toContain('2024-03');
  });

  it('sertifikat lama yang tidak berpola ujian TIDAK dihapus saat form disimpan', async () => {
    render(<AiCvForm />);
    fireEvent.input(document.getElementById('ai_hp') as HTMLInputElement, { target: { value: WA } });

    // Teks bebas lama (sebelum fitur ini ada) masuk kotak "sertifikat lain".
    const sisa = document.getElementById('ai_sertifikat_lain_sisa') as HTMLTextAreaElement;
    if (!sisa) throw new Error('kotak sertifikat lain tidak ada');
    fireEvent.input(sisa, { target: { value: '簿記3級 (2023)' } });

    await fireEvent.click(screen.getByRole('button', { name: 'button.save_db' }));
    await waitFor(() => expect(vi.mocked(apiClient).mock.calls.some((c) => c[0] === 'submitDataAsj')).toBe(true));

    const call = vi.mocked(apiClient).mock.calls.find((c) => c[0] === 'submitDataAsj');
    if (!call) throw new Error('submitDataAsj tidak terpanggil');
    const payload = (call[1] as unknown[])[0] as { sertifikasi: { sertifikat_lain: string } };
    expect(payload.sertifikasi.sertifikat_lain).toBe('簿記3級 (2023)');
  });
});
