import { useState, useEffect } from 'preact/hooks';
import Icon from '../ui/Icon';
import { useOverlay } from '../ui/useOverlay';
import { useOverlayPresence } from '../ui/useOverlayPresence';
import api, { apiClient } from '../../lib/apiClient';
import { showToast } from '../Toast';
import { t } from '../../store/i18n';
import DocumentPreviewModal from '../DocumentPreviewModal';
import { downloadBiodataDocx, downloadBiodataText } from '../../lib/biodataExport';

interface Props {
  wa: string;
  nama: string;
  isOpen: boolean;
  onClose: () => void;
  /** Exit window (2026-09-28) — see `useOverlayPresence` + `motion.css` §5b. */
  closing?: boolean;
  /**
   * Row kandidat yang SUDAH ter-dekorasi (mapCandidate + berkas/bio/
   * applications dari getCandidatesPage) — dioper dari TabPelamar supaya
   * modal tidak perlu fetch ulang lewat getAppData mode 'kandidat'
   * (mode itu menolak sesi admin → modal selalu tampil kosong).
   */
  candidate?: Record<string, any> | null;
}

interface CandidateData {
  nama: string;
  wa: string;
  idKandidat?: string;
  gender?: string;
  usia?: string;
  fisik?: string;
  pendidikan?: string;
  tmplahir?: string;
  tgllahir?: string;
  email?: string;
  alamat?: string;
  jft?: string;
  ssw?: string;
  tahapan?: string;
  status?: string;
  catatanInternal?: string;
  catatanExternal?: string;
  isVIP?: boolean;
  isSiswaASJ?: boolean;
  /** Class tag (`[KELAS G]` → `"G"`), as `mapCandidate` derives it. */
  kelas?: string;
  foto?: string;
  /** URL berkas — parity tombol BUKA CV/JFT/SSW/FOTO dossier legacy (cvUrl/jftUrl/sswUrl/pasPhoto). */
  cvUrl?: string;
  jftUrl?: string;
  sswUrl?: string;
  applications?: Array<{
    code: string;
    kategori?: string;
    status: string;
  }>;
  berkas?: Record<string, string>;
  bio?: Record<string, string>;
}

// A class tag is [KELAS XX] or a bare [TAG]; [VIP] is not a class (legacy
// js/admin_modal/cv.ts), so it never marks a candidate as an ASJ student.
function hasClassTag(s: string): boolean {
  const tagRe = /\[(?:KELAS\s*)?([A-Z0-9]+)\]/gi;
  let m: RegExpExecArray | null;
  while ((m = tagRe.exec(s)) !== null) {
    if (m[1].toUpperCase() !== 'VIP') return true;
  }
  return false;
}

/**
 * Daftar kelas LPK = NOMOR ANGKATAN, bukan tingkat.
 *
 * Aturan pemilik (2026-10-25): angkatan 1 = kelas A, angkatan 2 = B, dst.
 * Sekarang sudah sampai **K**; kelas baru dibuka tiap 3 bulan, jadi Januari
 * berikutnya jadi **L**. Karena itu daftarnya DIBANGKITKAN A–Z, bukan ditulis
 * tangan: menambah angkatan tidak boleh menuntut perubahan kode.
 *
 * Nilainya ditulis sebagai tag `[KELAS x]` di catatan internal — server
 * (`mapCandidate`) sudah menurunkan flag `kelas` dari tag itu.
 */
const KELAS_OPTIONS: string[] = Array.from({ length: 26 }, (_, i) => String.fromCharCode(65 + i));

function mapApiToCandidate(c: Record<string, any>, fallbackNama: string, fallbackWa: string): CandidateData {
  const catatanInt = String(c.catatanInt || c.catatanInternal || '');
  const catatanExt = String(c.catatanExt || c.catatanExternal || '');
  // Identitas tersebar: baris kandidat → `bio` (ringkasan master + AI).
  // Terukur 226 kandidat (2026-10-13): usia 32 · tb 44 · bb 46 · gender 2
  // berisi di master tapi KOSONG di baris kandidat.
  const tb = c.tb || c.bio?.tb || '';
  const bb = c.bb || c.bio?.bb || '';
  // Fisik = TB/BB gabungan (legacy dossier: cv-tbbb = c.tbBb), bukan URL.
  const fisik = c.fisik || (c.tbBb && c.tbBb !== '-' ? c.tbBb : '') || ((tb || bb) ? [tb, bb].filter(Boolean).join(' / ') : '');
  return {
    nama: c.nama || fallbackNama,
    wa: c.wa || fallbackWa,
    idKandidat: c.idKandidat || c.id,
    gender: c.gender || c.bio?.gender,
    usia: c.usia || c.bio?.usia,
    fisik,
    // Ijazah TERAKHIR (dari slot pendidikan_1..5 di master). `c.pendidikan`
    // hanya satu nilai dan yang tersimpan justru jenjang terendah — terukur
    // ASJ00126: "SD" padahal riwayatnya SD/SMP/SMA-SMK. Master menang.
    pendidikan: c.bio?.pendidikan_terakhir || c.pendidikan,
    tmplahir: c.bio?.tmplahir || c.tempatLahir || c.tmplahir,
    tgllahir: c.bio?.tgllahir || c.tglLahir || c.tgllahir,
    email: c.bio?.email || c.email,
    alamat: c.bio?.alamat || c.alamat_lengkap || c.alamat,
    // Tile JFT/SSW menampilkan NILAI teks (jftText/sswText) seperti legacy
    // dossier (cv-jft-nilai/cv-ssw) — URL sertifikat tetap di data.berkas.
    jft: c.jftText || c.jftNilai || '',
    ssw: c.sswText || c.sswBidang || '',
    tahapan: c.tahapan,
    status: c.status,
    catatanInternal: catatanInt,
    catatanExternal: catatanExt,
    // VIP = tag [VIP] di catatan internal (legacy isVipCatatan); KELAS/tag
    // lain = Siswa ASJ. [VIP] BUKAN tag kelas.
    //
    // Case-SENSITIVE, disengaja: legacy membaca tag literal dengan
    // `catatanInt.includes('[VIP]')` (lihat lib/vip.ts). Versi /\[VIP\]/i yang
    // dulu ada di sini memberi toggle VIP menyala untuk catatan `[vip]`, padahal
    // isVipCatatan — yang menggerbangi AI CV/simulator wawancara — mengembalikan
    // false. Toggle dan gerbang jadi tidak sepakat. `[vip]` huruf kecil bukan VIP.
    isVIP: catatanInt.includes('[VIP]'),
    isSiswaASJ: !!c.isSiswaASJ || hasClassTag(catatanInt),
    kelas: c.kelas || '',
    // Foto: `database_candidate.pas_photo` KOSONG untuk kandidat yang fotonya
    // sudah diunggah — URL-nya hanya ada di master (`bio.foto`). Tanpa cabang
    // itu, avatar selalu jatuh ke inisial huruf nama (ASJ00126, 2026-10-25).
    foto: c.berkas?.foto || c.bio?.foto || c.pasPhoto || c.foto || '',
    // B03: surface sertifikat URL — row ter-dekorasi membawa cvUrl/jftUrl/sswUrl
    // (mapCandidate), dossier legacy #modal-cv membuka tombol BUKA CV/JFT/SSW/FOTO.
    cvUrl: c.cvUrl || c.berkas?.cv || c.fileCv || '',
    jftUrl: c.jftUrl || c.berkas?.jft || '',
    sswUrl: c.sswUrl || c.berkas?.ssw || '',
    applications: c.applications || [],
    berkas: c.berkas || {},
    bio: c.bio || {},
  };
}

export default function CandidateProfileModal({ wa, nama, isOpen, onClose, candidate, closing = false }: Props) {
  const [data, setData] = useState<CandidateData | null>(null);
  // Row MENTAH (ter-dekorasi mapCandidate / getExistingCandidateJsonByWa) —
  // diteruskan apa adanya ke openCandidateEdit supaya EditCandidateModal
  // terisi penuh (A19: dulu yang dikirim data ter-map — fisik digabung,
  // tmplahir ≠ tempatLahir → prefill kosong, defect class A01–A03).
  const [row, setRow] = useState<Record<string, any> | null>(null);
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [catatanInternal, setCatatanInternal] = useState('');
  const [catatanExternal, setCatatanExternal] = useState('');
  const [isVIP, setIsVIP] = useState(false);
  /* Kelas LPK — disimpan sebagai tag `[KELAS x]` di catatan internal, sama
     seperti VIP (`[VIP]`). Server sudah menurunkan `kelas` dari tag itu
     (`mapCandidate`), jadi tidak ada kolom baru yang perlu ditambah.
     ⚠️ Daftar ini satu-satunya tempat menambah kelas. Kalau nanti kelasnya
     bukan A–E, ubah array ini saja. */
  const [kelas, setKelas] = useState('');
  // B03: preview dokumen inline — parity legacy un()/bukaPreviewDokumen di #modal-cv.
  const [preview, setPreview] = useState<{ url: string; title: string } | null>(null);
  /* Password login kandidat (2026-11-27).
     Kenapa ada di sini: kandidat yang didaftarkan admin tidak bisa login sama
     sekali — password dibuat server dan tidak pernah ditampilkan di layar mana
     pun, sementara `gantiPasswordKandidat` menuntut password LAMA. Tanpa tombol
     ini satu-satunya jalan pulih adalah UPDATE langsung ke database.
     Nilai awalnya 4 digit terakhir WA, yaitu aturan yang sudah dipakai admin
     sehari-hari; admin boleh menimpanya sebelum menekan Reset. */
  const [pwValue, setPwValue] = useState('');
  const [pwBusy, setPwBusy] = useState(false);
  /* Status password login yang DIBACA dari server (admin-only).
     `isDefault: true` berarti passwordnya benar-benar 4 digit terakhir WA, dan
     nilainya ditampilkan apa adanya. Setelah kandidat mengganti sendiri yang
     tersimpan hanya hash bcrypt — tidak bisa dibalik — jadi panel menampilkan
     statusnya, bukan nilai palsu. */
  const [pwInfo, setPwInfo] = useState<{ isDefault: boolean; password: string; hasPassword: boolean } | null>(null);
  /* Exit window (2026-09-28) — see `useOverlayPresence`. */
  const previewP = useOverlayPresence(preview);
  const { containerRef, onBackdropClick } = useOverlay({ open: isOpen || closing, onClose, closing });

  // Row yang sudah ter-dekorasi (dari getCandidatesPage) — kalau ada, tidak
  // perlu fetch sama sekali (fix: getAppData mode 'kandidat' menolak sesi
  // admin, jadi modal lama selalu kosong saat dibuka dari TabPelamar).
  const seed =
    candidate && typeof candidate === 'object' && Object.keys(candidate).length > 0
      ? candidate
      : null;

  const targetWa = String(seed?.wa || wa || '').trim();

  /* Status password login dibaca saat modal dibuka (admin-only). Dibaca
     TERPISAH dari baris kandidat karena `password_kandidat` tidak pernah ikut
     proyeksi daftar — dan memang tidak boleh: hash tidak ada gunanya di layar.
     Yang ditampilkan hanya dua keadaan yang bisa dipastikan (lihat
     `kandidatPasswordInfo`). */
  useEffect(() => {
    if (!isOpen || !targetWa) {
      setPwInfo(null);
      return;
    }
    let alive = true;
    api
      .secure('getKandidatPasswordInfo', [targetWa], { onSessionInvalid: 'throw', silent: true })
      .then((raw) => {
        const r = raw as { success?: boolean; isDefault?: boolean; password?: string; hasPassword?: boolean };
        if (!alive || !r || r.success === false) return;
        setPwInfo({
          isDefault: r.isDefault === true,
          password: String(r.password || ''),
          hasPassword: r.hasPassword === true,
        });
      })
      .catch(() => {
        /* Status tidak terbaca: bagian password tetap berguna (reset), dan
           menampilkan tebakan akan lebih buruk daripada menampilkan kosong. */
      });
    return () => {
      alive = false;
    };
  }, [isOpen, targetWa]);

  useEffect(() => {
    if (!isOpen) return;
    const controller = new AbortController();
    const apply = (c: Record<string, any>) => {
      const mapped = mapApiToCandidate(c, nama, wa);
      setData(mapped);
      setRow(c);
      setCatatanInternal(mapped.catatanInternal ?? '');
      setCatatanExternal(mapped.catatanExternal ?? '');
      setIsVIP(mapped.isVIP ?? false);
      // `c.kelas` datang dari server (`mapCandidate`), tapi baris lama/seed bisa
      // belum punya field itu sementara catatannya sudah bertag — kalau jatuh ke
      // kosong, tag yang ada akan TERHAPUS saat simpan. Jadi baca tag sebagai
      // cadangan.
      const noteKelas =
        (String(c.catatanInt ?? c.catatanInternal ?? '').match(/\[KELAS\s*([A-Z0-9]+)\]/i) || [])[1] || '';
      setKelas(String((c.kelas as string) || noteKelas).trim());
      // Default password = 4 digit terakhir WA (lihat `defaultPasswordFor`).
      setPwValue(String(c.wa || wa || '').replace(/\D/g, '').slice(-4));
    };
    if (seed) {
      apply(seed);
      /* Seed = snapshot dari daftar. Setelah edit di modal lain, snapshot itu
         bisa lebih tua daripada DB — dan modal ini dulu TIDAK PERNAH membaca
         ulang, sehingga dua modal bisa menampilkan nilai berbeda untuk orang
         yang sama. Sekarang dibaca ulang di belakang: nilai server menang untuk
         field skalar, dekorasi seed (`berkas`/`bio`/`applications`) dipertahankan
         karena endpoint ini tidak mengirimkannya. */
      apiClient<{ success?: boolean; data?: Record<string, unknown> }>(
        'getExistingCandidateJsonByWa',
        [wa],
        { requireAuth: false, onSessionInvalid: 'throw', silent: true, signal: controller.signal },
      )
        .then((d) => {
          if (controller.signal.aborted) return;
          if (!d || d.success === false || !d.data) return;
          apply({
            ...seed,
            ...d.data,
            berkas: (seed as Record<string, unknown>).berkas,
            bio: (seed as Record<string, unknown>).bio,
            applications: (seed as Record<string, unknown>).applications,
          });
        })
        .catch(() => {
          /* gagal menyegarkan: seed tetap dipakai, jangan kosongkan layar */
        });
      return () => controller.abort();
    }
    if (!wa) {
      setData({ nama, wa, applications: [] });
      return () => controller.abort();
    }
    // Fallback (pemanggil lain yang hanya punya WA): getExistingCandidateJsonByWa
    // — di-guard isOwnerOrAdmin di backend, jadi aman untuk sesi admin.
    setLoading(true);
    setData(null);
    // Sudah TIDAK `fetch` mentah (dikonversi 2026-09-18).
    //
    // Komentar yang dulu ada di sini menyatakan konversinya ditunda karena
    // "`apiClient` belum punya opsi `signal`". Itu tidak benar sejak awal:
    // opsi `signal` ADA di klien, dan doc comment-nya justru menyebut berkas
    // INI sebagai alasan opsi itu dibuat. Penundaan itu tidak pernah dicabut.
    //
    // Pembatalan saat unmount TETAP ADA: `signal` diteruskan ke klien, yang
    // menggabungkannya dengan batas waktu 20 s miliknya sendiri. Abort dari
    // sini bukan kegagalan — ia dilempar ulang sebagai AbortError dan tidak
    // pernah memunculkan toast "timed out" (lihat opsi `signal` di apiClient).
    //
    // `requireAuth: false` — sama dengan perilaku lama: token tetap dikirim,
    // tetapi pemeriksaan sesi diserahkan ke penjaga isOwnerOrAdmin di server.
    // Setiap kegagalan (non-2xx, sessionInvalid, abort) berakhir seperti dulu:
    // data kosong, tanpa logout/redirect global.
    // `silent: true` — fallback ini senyap; tidak ada toast yang diharapkan.
    apiClient<{ success?: boolean; data?: Record<string, unknown> }>(
      'getExistingCandidateJsonByWa',
      [wa],
      {
        requireAuth: false,
        onSessionInvalid: 'throw',
        silent: true,
        signal: controller.signal,
      },
    )
      .then(d => {
        if (controller.signal.aborted) return;
        if (!d || d.success === false || !d.data) {
          setData({ nama, wa, applications: [] });
          return;
        }
        apply(d.data);
      })
      .catch(e => {
        if (e.name === 'AbortError') return;
        setData({ nama, wa, applications: [] });
      })
      .finally(() => { if (!controller.signal.aborted) setLoading(false); });
    return () => controller.abort();
  }, [isOpen, wa, seed]);

  if (!isOpen && !closing) return null;

  // Parity dengan legacy simpanCatatanCv (js/admin_modal/cv.ts): tulis ulang
  // tag [VIP] sesuai toggle & pertahankan tag kelas ([KELAS X] / [X]), lalu
  // simpan catatan internal + external via updateCatatanKandidat.
  const handleSaveCatatan = async () => {
    if (!data || !data.wa) return;
    setSaving(true);
    try {
      // Tag disusun ULANG, bukan ditambal: buang bentuk kanonikal lama, lalu
      // tulis `[VIP]` dan/atau `[KELAS x]` di depan teks bebas. Urutan tetap
      // (`[VIP] [KELAS x] …`) supaya catatan tidak "berubah sendiri" tiap kali
      // disimpan — dan supaya mengganti kelas tidak menumpuk dua tag.
      //
      // Case-SENSITIVE pada `[VIP]`, disengaja (lihat lib/vip.ts): catatan
      // `[vip]` huruf kecil BUKAN tag, jadi ia tetap tinggal di teks bebas dan
      // tidak dianggap sudah ada.
      let rest = catatanInternal
        .replace(/\[KELAS\s*[A-Z0-9]+\]\s*/gi, '')
        .replace(/\[VIP\]\s*/g, '')
        .trim();
      const head: string[] = [];
      if (isVIP) head.push('[VIP]');
      if (kelas) head.push(`[KELAS ${kelas}]`);
      const intNote = [...head, rest].filter(Boolean).join(' ');
      const extNote = catatanExternal.trim();
      // `silent: true` — catch di bawah sudah menampilkan toast, dan ia membaca
      // `e.message` yang kini berisi pesan server (lihat apiClient). Tanpa
      // silent, satu kegagalan muncul dua kali.
      const out = (await api.secure(
        'updateCatatanKandidat',
        // `kelas` dikirim terpisah dari tag: sejak migrasi 042 `mapCandidate`
        // membaca KOLOM lebih dulu, jadi menulis tag saja membuat perubahan
        // kelas tidak pernah terlihat (78 baris produksi terukur 2026-11-27).
        [{ wa: data.wa, catatanInternal: intNote, catatanExternal: extNote, kelas }],
        { onSessionInvalid: 'throw', silent: true },
      )) as { success?: boolean; error?: string };
      if (out && out.success) {
        const patched = { ...data, catatanInternal: intNote, catatanExternal: extNote, isVIP, kelas, isSiswaASJ: data.isSiswaASJ };
        setData(patched);
        setCatatanInternal(intNote);
        setCatatanExternal(extNote);
        showToast(t('ui.toast_eval_note_saved'), 'success');
        window.dispatchEvent(new CustomEvent('candidates-changed', { detail: { wa: data.wa } }));
      } else {
        showToast(String((out && out.error) || t('ui.cv_save_failed')), 'error');
      }
    } catch (e) {
      showToast(t('alert.network') + (e instanceof Error ? e.message : String(e)), 'error');
    } finally {
      setSaving(false);
    }
  };

  /**
   * Reset password login kandidat (admin-only).
   *
   * Sesi lama kandidat dicabut di server sebelum password ditulis, jadi kalau
   * balasannya sukses tidak ada token lama yang masih hidup. Nilai yang
   * dipasang dikembalikan server dan DISIMPAN di layar — tanpa itu admin hanya
   * menukar satu rahasia yang tidak diketahui dengan rahasia lain yang tidak
   * diketahui.
   */
  const handleResetPassword = async () => {
    const target = String(data?.wa || wa || '').trim();
    if (!target) return;
    setPwBusy(true);
    try {
      const out = (await api.secure('resetPasswordKandidat', [target, pwValue.trim()], {
        onSessionInvalid: 'throw',
        silent: true,
      })) as { success?: boolean; password?: string; isDefault?: boolean; message?: string };
      if (out?.success) {
        const plain = String(out.password || pwValue.trim());
        setPwValue(plain);
        // Keadaan di layar harus langsung berubah: admin baru saja menetapkan
        // password ini, jadi ia TIDAK perlu menutup-buka modal untuk melihatnya.
        setPwInfo({ isDefault: out.isDefault === true, password: plain, hasPassword: true });
        showToast(`${t('ui.pw_reset_ok')}: ${plain}`, 'success');
      } else {
        showToast(String(out?.message || t('ui.pw_reset_failed')), 'error');
      }
    } catch (e) {
      showToast(`${t('alert.network')}${e instanceof Error ? e.message : String(e)}`, 'error');
    } finally {
      setPwBusy(false);
    }
  };

  const handleDownloadBiodata = async () => {
    if (!data) return;
    /* Shared formatter — `src/lib/biodataExport.ts`. The candidate's dossier card
       calls the SAME one, which is how legacy worked: one
       `downloadBiodataLengkap()` served both surfaces. Before the extraction this
       body was inline here, so the candidate's copy of the button had nothing to
       call and the two would have drifted on the first format change.

       Berkasnya memuat SELURUH baris master, bukan hanya `bio` yang ikut di
       payload kandidat: `getDrafCvMaster` mengembalikan `buildMasterNested(row)`
       — identitas, fisik, medis, wawancara, sertifikasi, riwayat pendidikan/
       pekerjaan/keluarga, kenalan di Jepang, dan tautan dokumen. Diambil SAAT
       unduh supaya payload daftar kandidat tidak ikut membawa 169 kolom master
       per baris. Gagal ambil ⇒ berkas tetap dibuat dari data yang sudah ada. */
    const master = await fetchMasterForExport();
    downloadBiodataText({ ...data, master });
  };

  /**
   * Unduh versi **Word (.docx)** dari biodata yang sama.
   *
   * Permintaan pemilik 2026-11-07: siswa banyak yang tidak terbiasa mengisi PWA,
   * dan kelas A–I sudah lulus LPK — jadi datanya diambil dari DB lalu diberikan
   * ke admin sebagai dokumen yang rapi untuk disalin ke template CV. Isinya
   * grup master yang sama dengan ekspor teks (satu sumber label), tetapi
   * tersusun tabel per seksi, bukan baris teks.
   */
  const handleDownloadBiodataWord = async () => {
    if (!data) return;
    const master = await fetchMasterForExport();
    try {
      await downloadBiodataDocx({ ...data, master });
    } catch (e) {
      showToast((e as Error)?.message || t('ui.load_failed'), 'error');
    }
  };

  /** Baris master lengkap untuk ekspor. Opsional: gagal ambil ⇒ tetap unduh. */
  async function fetchMasterForExport(): Promise<Record<string, unknown> | undefined> {
    if (!data) return undefined;
    try {
      const m = (await api.secure('getDrafCvMaster', [data.wa], {
        onSessionInvalid: 'throw',
        silent: true,
      })) as Record<string, unknown> | null;
      if (m && !m.error) return m;
    } catch {
      /* master opsional */
    }
    return undefined;
  }

  return (
    <div ref={containerRef} role="none" class="fixed inset-0 u-modal-shell bg-black/80 backdrop-blur-md z-[200] flex items-center justify-center p-4" onClick={onBackdropClick}>
      {/* `containerRef` di SHELL, bukan di panel ini. MEASURED 2026-10-08 di
          browser: dengan ref di panel dalam, `useOverlay` menulis
          role/aria-modal/aria-labelledby ke div yang tidak pernah dibaca sweep
          mana pun, dan `.u-modal-shell` berdiri dengan role=null, nama "".
          Ini contoh KETIGA dari cacat yang sama (lihat EditCandidateModal dan
          MatchmakingModal) — lihat catatan di overlay-contract.test.tsx. */}
      <div class="glass-panel p-6 rounded-[2rem] w-full max-w-2xl max-h-[90vh] u-scroll-area relative">
        {/* Glyph-nya `aria-hidden`, jadi tanpa `aria-label` tombol ini tidak
            punya nama sama sekali di accessibility tree — diukur 2026-10-08. */}
        <button type="button" onClick={onClose} aria-label={t('button.close')} class="min-w-11 min-h-11 inline-flex items-center justify-center absolute top-4 right-5 text-slate-400 hover:text-white z-[100]">
          <Icon name="times" class="text-2xl" />
        </button>

        {loading || !data ? (
          <div class="text-center py-12">
            <Icon spin name="spinner" class="text-2xl text-sky-400" />
            <p class="text-slate-500 mt-2 text-sm">{t('ui.loading_candidates')}</p>
          </div>
        ) : (
          <>
            {/* 1. Digital Student Card */}
            <div class="flex items-start gap-4 mb-6 p-4 bg-slate-800/50 rounded-xl border border-slate-700/50">
              <div class="w-20 h-20 rounded-lg bg-sky-600/20 border-2 border-sky-500/40 flex items-center justify-center overflow-hidden shrink-0">
                {data.foto ? (
                  <img src={data.foto} alt={data.nama} class="w-full h-full object-cover" />
                ) : (
                  <span class="text-sky-400 text-2xl font-bold">{data.nama.charAt(0).toUpperCase()}</span>
                )}
              </div>
              <div class="flex-1 min-w-0">
                <div class="flex items-center gap-2 flex-wrap">
                  <h2 class="text-lg font-bold text-white truncate">{data.nama}</h2>
                  {(data.isSiswaASJ || data.isVIP) ? (
                    <span class="px-2 py-0.5 rounded-full text-[11px] font-bold bg-emerald-500/20 text-emerald-400 border border-emerald-500/40">{t('ui.cv_siswa_asj')}</span>
                  ) : (
                    <span class="px-2 py-0.5 rounded-full text-[11px] font-bold bg-slate-500/20 text-slate-400 border border-slate-500/40">{t('ui.cv_eksternal')}</span>
                  )}
                </div>
                <p class="text-xs text-emerald-400 font-mono mt-1">📱 {data.wa}</p>
                {data.idKandidat && (
                  <span class="inline-block mt-1 px-2 py-0.5 rounded-full text-[11px] font-bold bg-sky-600/30 text-sky-300 border border-sky-500/40">{data.idKandidat}</span>
                )}
                {(data.tahapan || data.status) && (
                  <div class="mt-2 flex items-center gap-1.5 flex-wrap">
                    <span class="text-[11px] text-slate-500 uppercase">{t('ui.cv_status_label')}</span>
                    {data.tahapan && (
                      <span class="px-2 py-0.5 rounded-full text-[11px] font-bold bg-emerald-500/20 text-emerald-400 border border-emerald-500/40">{data.tahapan}</span>
                    )}
                    {data.status && (
                      <span class="px-2 py-0.5 rounded-full text-[11px] font-bold bg-sky-500/20 text-sky-300 border border-sky-500/40">{data.status}</span>
                    )}
                  </div>
                )}
              </div>
            </div>

            {/* 2. Biodata */}
            <div class="mb-4 p-4 bg-slate-800/30 rounded-xl border border-slate-700/30">
              <h3 class="text-xs font-bold text-sky-400 mb-3 uppercase">{t('ui.cv_bio_header')}</h3>
              <div class="grid grid-cols-2 gap-3 text-sm">
                <div>
                  <span class="text-[11px] text-slate-500 uppercase">{t('ui.cv_gender')}</span>
                  <p class="text-white font-bold">{data.gender || '-'}</p>
                </div>
                <div>
                  <span class="text-[11px] text-slate-500 uppercase">{t('ui.cv_usia')}</span>
                  <p class="text-white font-bold">{data.usia ? `${data.usia}${t('ui.age_years_suffix')}` : '-'}</p>
                </div>
                <div>
                  <span class="text-[11px] text-slate-500 uppercase">{t('ui.cv_fisik')}</span>
                  <p class="text-white font-bold">{data.fisik || '-'}</p>
                </div>
                <div>
                  <span class="text-[11px] text-slate-500 uppercase">{t('ui.cv_pendidikan')}</span>
                  <p class="text-white font-bold">{data.pendidikan || '-'}</p>
                </div>
                <div>
                  <span class="text-[11px] text-slate-500 uppercase">{t('ui.cv_ttl')}</span>
                  <p class="text-white font-bold">{data.tmplahir && data.tgllahir ? `${data.tmplahir}, ${data.tgllahir}` : data.tmplahir || data.tgllahir || '-'}</p>
                </div>
                <div>
                  <span class="text-[11px] text-slate-500 uppercase">{t('ui.cv_email')}</span>
                  <p class="text-white font-bold">{data.email || '-'}</p>
                </div>
                <div class="col-span-2">
                  <span class="text-[11px] text-slate-500 uppercase">{t('ui.cv_alamat')}</span>
                  <p class="text-white font-bold">{data.alamat || '-'}</p>
                </div>
              </div>
              <div class="flex gap-3 mt-3">
                <div class="flex-1 p-2 bg-sky-900/30 rounded-lg border border-sky-500/20 text-center">
                  <span class="text-[11px] text-sky-400 uppercase font-bold">{t('ui.jft_jlpt')}</span>
                  <p class="text-white font-bold text-sm">{data.jft || '-'}</p>
                </div>
                <div class="flex-1 p-2 bg-emerald-900/30 rounded-lg border border-emerald-500/20 text-center">
                  <span class="text-[11px] text-emerald-400 uppercase font-bold">{t('ui.ssw_field')}</span>
                  <p class="text-white font-bold text-sm">{data.ssw || '-'}</p>
                </div>
              </div>
            </div>

            {/* 3. Edit Data Cepat */}
            <button type="button"
              onClick={() => {
                // Row mentah supaya EditCandidateModal (A03) ter-prefill penuh:
                // gender/usia/tempatLahir/tglLahir/tb/bb/jftText/sswText/catatanInt.
                window.dispatchEvent(new CustomEvent('openCandidateEdit', { detail: row || data }));
              }}
              class="min-h-11 w-full mb-4 px-4 py-2 bg-sky-600 hover:bg-sky-500 text-white rounded-lg text-sm font-bold transition flex items-center justify-center gap-2"
            >
              <Icon name="edit" /> {t('ui.edit_quick_cv')}
            </button>

            {/* 3b. Pemberkasan & Biodata */}
            <button type="button"
              onClick={() => {
                window.dispatchEvent(new CustomEvent('openPemberkasan', { detail: { wa: data.wa, nama: data.nama, candidate: data } }));
              }}
              class="min-h-11 w-full mb-4 px-4 py-2 bg-emerald-700 hover:bg-emerald-600 text-white rounded-lg text-sm font-bold transition flex items-center justify-center gap-2"
            >
              <Icon name="folder-open" /> {t('ui.complete_berkas_biodata')}
            </button>

            {/* 3c. Preview Dokumen — BUKA CV/JFT/SSW/FOTO (parity dossier legacy btn-cv-jft/dll) */}
            {(data.foto || data.cvUrl || data.jftUrl || data.sswUrl) && (
              <div class="mb-4 p-4 bg-slate-800/30 rounded-xl border border-slate-700/30">
                <h3 class="text-xs font-bold text-sky-400 mb-3 uppercase">{t('ui.doc_preview_title')}</h3>
                <div class="flex flex-wrap gap-2">
                  {data.foto && (
                    <button type="button" onClick={() => setPreview({ url: data.foto!, title: t('ui.open_photo') })}
                      class="px-3 py-2 bg-slate-700 hover:bg-sky-600 text-white rounded-lg text-xs font-bold transition flex items-center gap-1.5 cursor-pointer">
                      <Icon name="camera" class="text-xs" /> {t('ui.open_photo')}
                    </button>
                  )}
                  {data.cvUrl && (
                    <button type="button" onClick={() => setPreview({ url: data.cvUrl!, title: t('ui.open_cv') })}
                      class="px-3 py-2 bg-slate-700 hover:bg-sky-600 text-white rounded-lg text-xs font-bold transition flex items-center gap-1.5 cursor-pointer">
                      <Icon name="file-alt" class="text-xs" /> {t('ui.open_cv')}
                    </button>
                  )}
                  {data.jftUrl && (
                    <button type="button" onClick={() => setPreview({ url: data.jftUrl!, title: t('ui.open_jft') })}
                      class="px-3 py-2 bg-slate-700 hover:bg-sky-600 text-white rounded-lg text-xs font-bold transition flex items-center gap-1.5 cursor-pointer">
                      <Icon name="file-pdf" class="text-xs" /> {t('ui.open_jft')}
                    </button>
                  )}
                  {data.sswUrl && (
                    <button type="button" onClick={() => setPreview({ url: data.sswUrl!, title: t('ui.open_ssw') })}
                      class="px-3 py-2 bg-slate-700 hover:bg-sky-600 text-white rounded-lg text-xs font-bold transition flex items-center gap-1.5 cursor-pointer">
                      <Icon name="file-pdf" class="text-xs" /> {t('ui.open_ssw')}
                    </button>
                  )}
                </div>
              </div>
            )}

            {/* 4. Job Yang Dilamar */}
            <div class="mb-4 p-4 bg-slate-800/30 rounded-xl border border-slate-700/30">
              <h3 class="text-xs font-bold text-sky-400 mb-3 uppercase">{t('ui.cv_jobs_header')}</h3>
              {(!data.applications || data.applications.length === 0) ? (
                <p class="text-slate-500 text-sm">{t('ui.cv_no_applications')}</p>
              ) : (
                <div class="flex flex-wrap gap-2">
                  {data.applications.map((app, i) => (
                    <div key={i} class="flex items-center gap-2 px-3 py-1.5 bg-slate-800 rounded-lg border border-slate-700/50">
                      <Icon name="briefcase" class="text-sky-400 text-xs" />
                      <span class="text-white text-sm font-bold">{app.kategori || app.code}</span>
                      <span class={`px-2 py-0.5 rounded-full text-[11px] font-bold ${
                        app.status === 'DISETUJUI' || app.status === 'LULUS' ? 'bg-emerald-500/20 text-emerald-400 border border-emerald-500/40' :
                        app.status === 'Aktif' ? 'bg-sky-500/20 text-sky-400 border border-sky-500/40' :
                        'bg-slate-600/50 text-slate-300 border border-slate-600'
                      }`}>{app.status}</span>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* 5. Download Full Biodata */}
            <button type="button"
              onClick={handleDownloadBiodata}
              class="min-h-11 w-full mb-2 px-4 py-2 bg-emerald-700 hover:bg-emerald-600 text-white rounded-lg text-sm font-bold transition flex items-center justify-center gap-2"
            >
              <Icon name="download" /> {t('ui.cv_download_biodata')}
            </button>

            {/* 5a. Versi Word — untuk admin yang menyalin ke template CV.
                Siswa yang tidak terbiasa mengisi PWA tidak perlu diminta lagi;
                datanya sudah di DB, dokumennya tinggal diunduh. */}
            <button type="button"
              onClick={handleDownloadBiodataWord}
              class="min-h-11 w-full mb-4 px-4 py-2 bg-sky-700 hover:bg-sky-600 text-white rounded-lg text-sm font-bold transition flex items-center justify-center gap-2"
            >
              <Icon name="file-alt" /> {t('ui.cv_download_biodata_word')}
            </button>

            {/* 5b. Password login kandidat — jalan pulih untuk akun terkunci.
                Dulu tidak ada sama sekali: password dibuat server dan tidak
                pernah ditampilkan, sementara ganti password menuntut password
                lama. Kandidat yang didaftarkan admin karena itu mustahil masuk
                ke /ai-cv (laporan pemilik 2026-11-27). */}
            <div class="mb-4 p-4 bg-slate-800/30 rounded-xl border border-slate-700/30">
              <h3 class="text-xs font-bold text-sky-400 mb-1 uppercase">{t('ui.pw_login_title')}</h3>
              <p class="text-[11px] text-slate-500 mb-2">{t('ui.pw_login_hint')}</p>

              {/* Nilai yang bisa dibaca admin — tanpa ini admin harus menebak
                  dan kandidat yang lupa passwordnya tidak bisa ditolong.
                  Sejak 2026-11-27 password yang DIGANTI kandidat pun terbaca
                  (amplop AES-GCM di samping hash bcrypt), jadi chip-nya hanya
                  membedakan "masih default" vs "sudah diganti" — bukan lagi
                  "terbaca" vs "tidak". */}
              <div class="flex items-center gap-2 flex-wrap mb-2">
                <span class="text-[11px] uppercase text-slate-500">{t('ui.pw_label')}</span>
                {pwInfo === null ? (
                  <span class="text-[11px] text-slate-600">…</span>
                ) : pwInfo.password ? (
                  <>
                    <code class="text-lg font-bold text-white font-mono tracking-wider">{pwInfo.password}</code>
                    <span
                      class={`px-2 py-0.5 rounded-full text-[10px] font-bold border ${
                        pwInfo.isDefault
                          ? 'bg-emerald-500/20 text-emerald-400 border-emerald-500/40'
                          : 'bg-amber-500/20 text-amber-400 border-amber-500/40'
                      }`}
                    >
                      {pwInfo.isDefault ? t('ui.pw_default_chip') : t('ui.pw_changed_chip')}
                    </span>
                    <button
                      type="button"
                      onClick={() => {
                        navigator.clipboard.writeText(pwInfo.password).then(
                          () => showToast(t('ui.pw_copied'), 'success'),
                          () => showToast(t('ui.pw_copied'), 'success'),
                        );
                      }}
                      class="min-h-9 px-3 py-1 bg-slate-700 hover:bg-slate-600 text-white rounded text-[11px] font-bold transition"
                    >
                      {t('ui.pw_copy')}
                    </button>
                  </>
                ) : (
                  <>
                    <code class="text-lg font-bold text-white font-mono tracking-wider">••••••</code>
                    <span class="px-2 py-0.5 rounded-full text-[10px] font-bold bg-amber-500/20 text-amber-400 border border-amber-500/40">
                      {t('ui.pw_unreadable_chip')}
                    </span>
                  </>
                )}
              </div>
              {pwInfo && !pwInfo.password && (
                <p class="text-[11px] text-slate-500 mb-2">{t('ui.pw_changed_hint')}</p>
              )}

              <div class="flex flex-col sm:flex-row gap-2">
                <input
                  type="text"
                  value={pwValue}
                  onInput={(e) => setPwValue((e.target as HTMLInputElement).value)}
                  aria-label={t('ui.pw_login_title')}
                  autocomplete="off"
                  class="min-h-11 flex-1 p-2.5 rounded-lg bg-black/60 border border-slate-700 text-white text-sm font-mono outline-none focus:border-sky-500 transition"
                />
                <button
                  type="button"
                  onClick={handleResetPassword}
                  disabled={pwBusy || !pwValue.trim()}
                  class="min-h-11 px-4 py-2 bg-amber-600 hover:bg-amber-500 disabled:opacity-60 text-white rounded-lg text-sm font-bold transition flex items-center justify-center gap-2"
                >
                  {pwBusy ? <><Icon spin name="spinner" /> {t('ui.saving')}</> : <><Icon name="key" /> {t('ui.pw_reset_btn')}</>}
                </button>
              </div>
            </div>


            {/* 6. Evaluasi Kandidat (VIP Toggle) */}
            <div class="mb-4 p-4 bg-slate-800/30 rounded-xl border border-slate-700/30">
              <h3 class="text-xs font-bold text-sky-400 mb-3 uppercase">{t('ui.cand_eval')}</h3>
              <div class="flex flex-col sm:flex-row gap-2">
                <button type="button"
                  onClick={() => setIsVIP(!isVIP)}
                  class={`min-h-11 flex-1 px-4 py-2 rounded-lg text-sm font-bold transition flex items-center justify-center gap-2 ${
                    isVIP
                      ? 'bg-amber-600 hover:bg-amber-500 text-white'
                      : 'bg-slate-700 hover:bg-slate-600 text-slate-300'
                  }`}
                >
                  {isVIP ? t('ui.cv_vip_on') : t('ui.cv_vip_off')}
                </button>

                {/* Kelas hanya relevan untuk VIP/siswa internal. Disimpan
                    sebagai tag `[KELAS x]` — lihat handleSaveCatatan. */}
                {isVIP && (
                  <label class="flex items-center gap-2 min-h-11 px-3 rounded-lg bg-slate-800/60 border border-slate-700">
                    <span class="text-[11px] font-bold uppercase text-slate-400">Kelas</span>
                    <select
                      value={kelas}
                      onChange={(e) => setKelas((e.target as HTMLSelectElement).value)}
                      class="min-h-9 bg-transparent text-sm font-bold text-white outline-none"
                      aria-label="Kelas LPK"
                    >
                      <option value="">—</option>
                      {KELAS_OPTIONS.map((k) => (
                        <option key={k} value={k} class="bg-slate-800 text-white">{k}</option>
                      ))}
                    </select>
                  </label>
                )}
              </div>
              <p class="mt-2 text-[11px] text-slate-500">
                Kelas ikut tersimpan saat menekan tombol simpan catatan di bawah.
              </p>
            </div>

            {/* 7. Catatan Internal & External */}
            <div class="mb-4 space-y-3">
              <div>
                <label class="text-xs font-bold text-red-400 uppercase mb-1 block" for="cpm-note-int">{t('ui.note_internal')}</label>
                <textarea
                  id="cpm-note-int"
                  value={catatanInternal}
                  onInput={(e) => setCatatanInternal((e.target as HTMLTextAreaElement).value)}
                  placeholder={t('ui.cv_note_int_ph')}
                  class="min-h-11 w-full p-3 bg-slate-800/50 border border-slate-700 rounded-lg text-sm text-white placeholder-slate-500 outline-none focus:border-sky-500 transition resize-none"
                  rows={3}
                />
              </div>
              <div>
                <label class="text-xs font-bold text-sky-400 uppercase mb-1 block" for="cpm-note-ext">{t('ui.note_external')}</label>
                <textarea
                  id="cpm-note-ext"
                  value={catatanExternal}
                  onInput={(e) => setCatatanExternal((e.target as HTMLTextAreaElement).value)}
                  placeholder={t('ui.cv_note_ext_ph')}
                  class="min-h-11 w-full p-3 bg-slate-800/50 border border-slate-700 rounded-lg text-sm text-white placeholder-slate-500 outline-none focus:border-sky-500 transition resize-none"
                  rows={3}
                />
              </div>
            </div>

            {/* 8. Simpan + Footer */}
            <div class="flex flex-col gap-2 mt-4 pt-4 border-t border-slate-700/50">
              <button type="button"
                onClick={handleSaveCatatan}
                disabled={saving}
                class="min-h-11 w-full px-4 py-2.5 bg-pink-600 hover:bg-pink-500 disabled:opacity-60 text-white rounded-lg text-sm font-bold transition flex items-center justify-center gap-2"
              >
                {saving ? <><Icon spin name="spinner" /> {t('ui.saving')}</> : <><Icon name="save" /> {t('ui.cv_save_eval')}</>}
              </button>
              <div class="flex gap-2">
                <a
                  href={`https://wa.me/${data.wa}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  class="flex-1 px-4 py-2 bg-emerald-600 hover:bg-emerald-500 text-white rounded-lg text-sm font-bold transition flex items-center justify-center gap-2"
                >
                  <Icon name="whatsapp" /> {t('ui.cv_wa')}
                </a>
                <button type="button" onClick={onClose} class="min-h-11 flex-1 px-4 py-2 bg-slate-700 hover:bg-slate-600 text-white rounded-lg text-sm font-bold transition">
                  {t('ui.close')}
                </button>
              </div>
            </div>
          </>
        )}
      </div>
      {previewP.present && previewP.held && (
        <DocumentPreviewModal url={previewP.held.url} title={previewP.held.title} onClose={() => setPreview(null)} closing={previewP.closing} />
      )}
    </div>
  );
}
