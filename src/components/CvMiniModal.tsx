/**
 * CvMiniModal.tsx — CV Mini quick-edit dialog
 * Migrated from legacy/js/03_candidate.ts bukaModalCvMini()/prosesSimpanCvMini()
 * + partials/modals-shared.html #modal-cv-mini.
 *
 * A09 parity fixes (2026-09-05) against the legacy ground truth:
 *   - Opens PREFILLED from the candidate's decorated row (gender normalized
 *     PRIA/L→LAKI-LAKI & WANITA/P→PEREMPUAN, usia/tb/bb digit-only, last
 *     education level, jft_text/ssw_text) — the old modal opened empty with a
 *     hard default.
 *   - pendidikan is the legacy fixed select (SMA/SMK/MA/D3/S1), not free text —
 *     free text never round-trips into pendidikan_1_tingkat, so the CV progress
 *     stayed stale. '-' (belum ada) is NOT sent, so existing data is preserved
 *     instead of being overwritten with '-'.
 *   - Session now goes through api.secure (raw fetch never sent a token → the
 *     master surface always answered sessionInvalid).
 *   - Photo uploads under `photoFile` (the key MASTER_FILE_COLUMNS maps to
 *     pas_photo). The old `photo` key was silently dropped by the shared
 *     handleSubmitMasterForm in BOTH legacy and Astro — deliberate upgrade:
 *     PAS FOTO from CV Mini now persists + syncs into the candidate row.
 *   - Success dispatches `candidates-changed` (CandidateDash reloads), matching
 *     legacy refreshDataDinamis().
 *   - All copy via t(); success toast = legacy ui.toast_cvmini_updated.
 */
import { useState } from 'preact/hooks';
import { useStore } from '@nanostores/preact';
import { authStore } from '../store/authReactive';
import { showToast } from './Toast';
import { t } from '../store/i18n';
import { uploadToCloudinary, buatPublicId } from '../lib/cloudinary';
import Icon from './ui/Icon';
import { useOverlay } from './ui/useOverlay';
import { api } from '../lib/apiClient';

/** Pendidikan level options — parity legacy #modal-cv-mini (um-pendidikan). */
export const PENDIDIKAN_OPTIONS = ['SMA', 'SMK', 'MA', 'D3', 'S1'] as const;

/** Raw mini-CV fields of the decorated candidate row (mapCandidate shape). */
export interface CvMiniPrefill {
  nama?: string | null;
  gender?: string | null;
  usia?: string | null;
  tb?: string | null;
  bb?: string | null;
  pendidikan?: string | null;
  jftText?: string | null;
  sswText?: string | null;
}

/** Legacy bukaModalCvMini: gender PRIA/L → LAKI-LAKI; WANITA/P → PEREMPUAN;
 *  anything else/'-'/empty → LAKI-LAKI (select default). */
export function normalizeGender(v?: string | null): 'LAKI-LAKI' | 'PEREMPUAN' {
  const s = String(v || '').trim().toUpperCase();
  if (s.includes('WANITA') || s === 'P') return 'PEREMPUAN';
  return 'LAKI-LAKI';
}

/** Strip semua non-digit (legacy safeSetVal `.replace(/\D/g,'')`). */
export function digitsOnly(v?: string | null): string {
  return String(v || '').replace(/\D/g, '');
}

/** Pilih tingkat pendidikan terakhir dari nilai mentah (row/pendidikan_1_tingkat). */
export function pendidikanLevel(v?: string | null): string {
  const s = String(v || '').toUpperCase();
  for (const lv of PENDIDIKAN_OPTIONS) {
    if (lv === 'MA') { if (s === 'MA' || /\bMA\b/.test(s)) return 'MA'; continue; }
    if (s.includes(lv)) return lv;
  }
  return '-';
}

interface Props {
  onClose: () => void;
  prefill?: CvMiniPrefill;
  /** Exit window (2026-09-28) — see `useOverlayPresence` + `motion.css` §5b. */
  closing?: boolean;
}

export default function CvMiniModal({ onClose, prefill, closing = false }: Props) {
  const user = useStore(authStore);
  const [gender, setGender] = useState<'LAKI-LAKI' | 'PEREMPUAN'>(() => normalizeGender(prefill?.gender));
  const [usia, setUsia] = useState(() => digitsOnly(prefill?.usia));
  const [tb, setTb] = useState(() => digitsOnly(prefill?.tb));
  const [bb, setBb] = useState(() => digitsOnly(prefill?.bb));
  const [pendidikan, setPendidikan] = useState(() => pendidikanLevel(prefill?.pendidikan));
  const [jftText, setJftText] = useState(() => String(prefill?.jftText || '').replace(/^-\s*$/, ''));
  const [sswText, setSswText] = useState(() => String(prefill?.sswText || '').replace(/^-\s*$/, ''));
  const [photo, setPhoto] = useState<File | null>(null);
  const [photoName, setPhotoName] = useState('');
  const [loading, setLoading] = useState(false);

  const handlePhoto = (e: Event) => {
    const file = (e.target as HTMLInputElement).files?.[0];
    if (file) { setPhoto(file); setPhotoName(file.name); }
  };

  const handleSubmit = async () => {
    if (!user.wa) { showToast(t('error.session_expired'), 'error'); return; }
    setLoading(true);
    try {
      const payload: Record<string, string | boolean> = {
        wa: user.wa,
        nama: prefill?.nama || user.name || '',
        gender,
        usia: digitsOnly(usia),
        tb: digitsOnly(tb),
        bb: digitsOnly(bb),
        jft_text: jftText.trim(),
        ssw_text: sswText.trim(),
        /* Form ini mengirim SEMUA field yang ia miliki, jadi yang kosong berarti
           dihapus kandidat. Tanpa flag ini server hanya menambah kolom, dan
           `buildMasterNested` membaca kolom lebih dulu ⇒ tinggi/berat yang
           dikosongkan di sini hidup lagi di CV dan saat form dibuka ulang
           (kelas bug yang sama dengan CV AI, 2026-10-30). Field yang TIDAK
           dikirim (alamat, agama, …) tetap tidak disentuh. */
        formLengkap: true,
      };
      // '-' = belum memilih: jangan kirim supaya nilai lama tidak ditimpa '-'.
      if (pendidikan && pendidikan !== '-') payload.pendidikan = pendidikan;
      // `publicId` WAJIB. Tanpa itu Cloudinary memakai NAMA BERKAS sebagai
      // public_id, dan unggahan kedua dengan nama sama (kamera/WhatsApp sering
      // memakai nama identik) dijawab 200 dengan aset LAMA — preset unsigned
      // tidak boleh menimpa. Gejalanya persis yang dilaporkan pemilik
      // 2026-11-05: "foto sudah diunggah, foto profil tidak berubah".
      // `buatPublicId` menambahkan akhiran waktu ⇒ setiap unggah = URL baru.
      if (photo) {
        try {
          payload.photoFile = await uploadToCloudinary(photo, {
            publicId: buatPublicId(prefill?.nama || user.name || 'kandidat', 'pasphoto'),
          });
        } catch {
          // Jangan lanjut tanpa foto. Sebelum ini galat unggah hanya masuk
          // console.warn, modal tetap terbuka tanpa pesan — kandidat melihat
          // nama berkas di bawah input dan menyimpulkan "sudah terunggah".
          showToast(t('toast.upload_failed'), 'error');
          return;
        }
      }
      const data = await api.secure('simpanUpdateMaster', [payload]);
      if (data.success) {
        // `queued` = perangkat sedang offline; `apiClient` menyimpan payload ke
        // antrean dan sudah memberi tahu pengguna. Dua hal di bawah SENGAJA
        // dilewati untuk kasus itu: mengumumkan "CV diperbarui" padahal server
        // belum menerima apa pun adalah kebohongan, dan `candidates-changed`
        // memicu CandidateDash membaca ulang dari server — hasilnya perubahan
        // yang baru disimpan tampak BALIK ke nilai lama.
        if (!data.queued) {
          showToast(t('ui.toast_cvmini_updated'), 'success');
          // Legacy refreshDataDinamis() — CandidateDash mendengar event ini (A05).
          window.dispatchEvent(new CustomEvent('candidates-changed'));
        }
        onClose();
      } else {
        showToast(data.message || data.error || t('toast.upload_failed'), 'error');
      }
    } catch (e: unknown) {
      // apiClient sudah toast + redirect untuk sesi/jaringan — jangan ganda.
      console.warn('[CvMiniModal]', (e as Error)?.message || e);
    } finally { setLoading(false); }
  };

  const { containerRef, onBackdropClick } = useOverlay({ open: true, onClose, closing });

  return (
    <div class="fixed inset-0 u-modal-shell bg-black/70 backdrop-blur-md z-[200] flex items-center justify-center p-4" ref={containerRef} role="none" onClick={onBackdropClick}>
      <div class="bg-slate-900 border border-slate-700 p-6 rounded-[2rem] w-full max-w-md max-h-[85vh] u-scroll-area custom-scrollbar">
        <div class="flex items-center justify-between mb-2">
          <h3 class="text-lg font-bold text-sky-400"><Icon name="user-edit" class="mr-2" />{t('ui.update_cv_mini')}</h3>
          <button type="button" onClick={onClose} aria-label={t('ui.close')} class="min-w-11 min-h-11 inline-flex items-center justify-center text-slate-400 hover:text-white"><Icon name="times" class="text-xl" /></button>
        </div>
        <p class="text-xs text-slate-400 mb-5 leading-relaxed">{t('ui.master_update_hint')}</p>
        <div class="space-y-3">
          <div class="grid grid-cols-2 gap-3">
            <div>
              <label class="block text-xs font-bold text-slate-400 mb-1 uppercase" for="cm-gender">{t('form.gender')}</label>
              <select id="cm-gender" value={gender} onChange={e => setGender((e.target as HTMLSelectElement).value as 'LAKI-LAKI' | 'PEREMPUAN')} class="w-full p-3 rounded-xl bg-black/60 border border-slate-600 text-sm text-white outline-none focus:border-sky-500">
                <option value="LAKI-LAKI">{t('form.gender_m')}</option>
                <option value="PEREMPUAN">{t('form.gender_f')}</option>
              </select>
            </div>
            <div>
              <label class="block text-xs font-bold text-slate-400 mb-1 uppercase" for="cm-usia">{t('cvmini.usia')}</label>
              <input id="cm-usia" type="number" inputmode="numeric" value={usia} onInput={e => setUsia((e.target as HTMLInputElement).value)} class="w-full p-3 rounded-xl bg-black/60 border border-slate-600 text-sm text-white outline-none focus:border-sky-500" placeholder="22" />
            </div>
          </div>
          <div class="grid grid-cols-2 gap-3">
            <div>
              <label class="block text-xs font-bold text-slate-400 mb-1 uppercase" for="cm-tb">{t('cvmini.tb')}</label>
              <input id="cm-tb" type="number" inputmode="numeric" value={tb} onInput={e => setTb((e.target as HTMLInputElement).value)} class="w-full p-3 rounded-xl bg-black/60 border border-slate-600 text-sm text-white outline-none focus:border-sky-500" placeholder="165" />
            </div>
            <div>
              <label class="block text-xs font-bold text-slate-400 mb-1 uppercase" for="cm-bb">{t('cvmini.bb')}</label>
              <input id="cm-bb" type="number" inputmode="numeric" value={bb} onInput={e => setBb((e.target as HTMLInputElement).value)} class="w-full p-3 rounded-xl bg-black/60 border border-slate-600 text-sm text-white outline-none focus:border-sky-500" placeholder="55" />
            </div>
          </div>
          <div>
            <label class="block text-xs font-bold text-slate-400 mb-1 uppercase" for="cm-pendidikan">{t('cvmini.pendidikan')}</label>
            <select id="cm-pendidikan" value={pendidikan} onChange={e => setPendidikan((e.target as HTMLSelectElement).value)} class="w-full p-3 rounded-xl bg-black/60 border border-slate-600 text-sm text-white outline-none focus:border-sky-500">
              <option value="-">{t('cvmini.pilih_pendidikan')}</option>
              {PENDIDIKAN_OPTIONS.map(lv => <option key={lv} value={lv}>{lv}</option>)}
            </select>
          </div>
          <div class="grid grid-cols-2 gap-3">
            <div>
              <label class="block text-xs font-bold text-slate-400 mb-1 uppercase" for="cm-jft">{t('cvmini.jft')}</label>
              <input id="cm-jft" type="text" value={jftText} onInput={e => setJftText((e.target as HTMLInputElement).value)} class="w-full p-3 rounded-xl bg-black/60 border border-slate-600 text-sm text-white outline-none focus:border-sky-500" placeholder={t("ui.ph_jft_level")} />
            </div>
            <div>
              <label class="block text-xs font-bold text-slate-400 mb-1 uppercase" for="cm-ssw">{t('cvmini.ssw')}</label>
              <input id="cm-ssw" type="text" value={sswText} onInput={e => setSswText((e.target as HTMLInputElement).value)} class="w-full p-3 rounded-xl bg-black/60 border border-slate-600 text-sm text-white outline-none focus:border-sky-500" placeholder={t("ui.ph_ssw_bidang")} />
            </div>
          </div>
          <div class="p-4 bg-sky-900/20 border border-dashed border-sky-500/50 rounded-xl">
            <label class="block text-[11px] font-bold text-sky-400 mb-1.5" for="cm-photo">{t('ui.latest_photo')}</label>
            <input id="cm-photo" type="file" accept="image/*" onChange={handlePhoto} class="w-full min-h-12 text-xs text-slate-400 file:mr-2 file:py-1.5 file:px-3 file:rounded-lg file:border-0 file:text-xs file:font-bold file:bg-slate-700 file:text-white" />
            {photoName && <p class="text-[11px] text-slate-500 mt-1">{photoName}</p>}
          </div>
        </div>
        <button type="button" onClick={handleSubmit} disabled={loading} class="w-full mt-4 py-3 bg-sky-600 hover:bg-sky-500 text-white rounded-xl font-bold text-sm disabled:opacity-50 transition">
          {loading ? t('ui.saving') : t('ui.save_cv_mini')}
        </button>
      </div>
    </div>
  );
}
