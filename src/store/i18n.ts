/**
 * i18n.ts - Language toggle store (key count ukur dari i18n.keys.test.ts,
 * JANGAN dikunci di sini — angka lama 123 sudah basi sejak 2026-10)
 */
import { persistentAtom } from '@nanostores/persistent';
import { atom } from 'nanostores';
import { useStore } from '@nanostores/preact';

export type Lang = "id" | "jp";

export const langStore = persistentAtom<Lang>("asj_lang", "id", {
  encode: JSON.stringify,
  decode: (v: string): Lang => {
    try {
      const p = JSON.parse(v);
      return p === "id" || p === "jp" ? p : "id";
    } catch {
      return "id";
    }
  },
});

// P9 fix: jp translations lazy-loaded from separate chunk (~670 lines, ~20KB).
// Only loaded when user switches to Japanese, cutting initial bundle by ~50%.
// P9b: dict install is async while renders are sync — without a notify after the
// chunk arrives, the first JP switch renders Indonesian fallbacks and stays stuck
// until an unrelated re-render. jpReady bumps subscribers once the dict is in.
export const jpReady = atom(false);
let _jpTranslations: Record<string, string> | null = null;
async function loadJp(): Promise<Record<string, string>> {
  if (_jpTranslations) return _jpTranslations;
  const mod = await import('./i18n-jp');
  _jpTranslations = mod.jpTranslations;
  translations.jp = _jpTranslations;
  return _jpTranslations;
}

/** Ensure the JP dict is loaded AND installed before a JP render reads it. */
export async function ensureJpLoaded(): Promise<void> {
  if (Object.keys(translations.jp).length > 0) return;
  await loadJp();
}

export const translations: Record<Lang, Record<string, string>> = {
  id: {
    "header.login": "Login Pelamar",
    "header.register": "Daftar Akun",
    "header.logout": "Keluar",
    "header.dashboard": "Dashboard",
    "header.admin": "Panel Admin",
    "header.admin_login": "Admin Login",
    "header.public": "Publik",
    "header.tagline": "Tantangan ke Jepang",
    "header.company_name": "PT AMANAH SAKURA JAPAN",
    "header.ai_hr": "AI HR",
    "header.admin_greeting": "Admin: ",
    "ui.install_app": "Install App",
    "ui.install_started": "Instalasi dimulai — setujui di jendela browser.",
    "ui.install_how_ios": "Di iPhone/iPad: tombol Bagikan, lalu Tambahkan ke Layar Utama.",
    "ui.install_how_android": "Di Chrome: menu tiga titik, lalu Instal aplikasi.",
    "ui.install_ios_title": "Pasang di iPhone / iPad",
    "ui.install_ios_1": "Buka halaman ini di Safari.",
    "ui.install_ios_2": "Ketuk ikon Bagikan (kotak dengan panah ke atas) di bilah bawah.",
    "ui.install_ios_3": "Pilih “Tambahkan ke Layar Utama”, lalu ketuk Tambah.",
    "ui.install_android_title": "Pasang di Android",
    "ui.install_inapp": "Anda membuka halaman ini dari dalam aplikasi lain (Instagram/TikTok/LINE). Browser bawaan aplikasi itu tidak punya menu “Tambahkan ke Layar Utama” — buka dulu tautan ini di Safari.",
    "ui.install_close": "Tutup",
    "ui.menu": "Menu",
    "ui.close": "Tutup",
    "ui.select_all": "Pilih semua",
    // Nama untuk checkbox per-baris. Tanpa ini tiap baris mengekspos
    // "checkbox" tanpa keterangan apa pun di accessibility tree — terukur
    // 2026-10-08 di #mail. `{nama}` di-substitusi di pemanggil, sama seperti
    // `ui.list_preview_n` memakai `{n}`.
    "ui.select_row": "Pilih {nama}",
    "ui.language": "Bahasa",
    "ui.doc_count_suffix": " dokumen",
    "ui.ai_cv_assistant": "AI CV Master Assistant",
    "ui.age_years_suffix": " Tahun",
    "ui.cand_eval": "Evaluasi Kandidat (Admin)",
    "ui.cv_alamat": "Alamat Asal",
    "ui.cv_bio_header": "Biodata",
    "ui.cv_download_biodata": "Download Full Biodata",
    "ui.cv_download_biodata_word": "Download Word (.docx)",
    "ui.cv_eksternal": "Eksternal",
    "ui.cv_email": "Email",
    "ui.cv_fisik": "TB / BB (Fisik)",
    "ui.cv_gender": "Gender",
    "ui.cv_jobs_header": "Job / Bidang Yang Dilamar",
    "ui.cv_no_applications": "Belum ada lamaran.",
    "ui.cv_note_ext_ph": "Feedback untuk kandidat...",
    "ui.cv_note_int_ph": "Kelemahan/Catatan khusus admin...",
    "ui.cv_pendidikan": "Pendidikan",
    "ui.cv_save_eval": "Simpan Evaluasi Catatan",
    "ui.cv_save_failed": "Gagal menyimpan catatan.",
    "ui.cv_siswa_asj": "Siswa ASJ",
    "ui.cv_status_label": "Status",
    "ui.cv_ttl": "Tempat, Tgl Lahir",
    "ui.cv_usia": "Usia",
    "ui.pw_login_title": "Password Login Kandidat",
    "ui.pw_login_hint": "Dipakai kandidat untuk masuk ke /ai-cv. Default = 4 digit terakhir No. WA.",
    "ui.pw_label": "Password",
    "ui.pw_default_chip": "Default (4 digit terakhir WA)",
    "ui.pw_changed_chip": "Sudah diganti kandidat",
    "ui.pw_unreadable_chip": "Tidak terbaca (data lama)",
    "ui.pw_changed_hint": "Password ini diganti SEBELUM panel menyimpan salinan yang bisa dibaca, jadi nilainya tidak bisa ditampilkan. Tekan Reset untuk memberi password baru yang langsung terlihat.",
    "ui.pw_reset_btn": "Reset Password",
    "ui.pw_reset_ok": "Password baru",
    "ui.pw_copy": "Salin",
    "ui.pw_copied": "Password disalin",
    "ui.pw_reset_failed": "Gagal reset password.",
    "admin.manual_password": "Password Login (untuk kandidat)",
    "admin.manual_password_hint": "Default 4 digit terakhir No. WA. Hanya dipakai saat kandidat BARU dibuat.",
    "ui.cv_vip_off": "☐ Tandai VIP",
    "ui.cv_vip_on": "✅ VIP (Rencana Resmi)",
    "ui.cv_wa": "WhatsApp",
    "ui.jft_jlpt": "JFT / JLPT",
    "ui.loading_candidates": "Memuat data kandidat...",
    "ui.note_external": "Catatan External (Kandidat)",
    "ui.note_internal": "Catatan Internal (Private)",
    "ui.ssw_field": "SSW / Bidang",
    "ui.dark": "Dark",
    "ui.light": "Light",
    "ui.theme": "Tema",
    "ui.loader_title": "MEMUAT ASJ OS V7...",
    "ui.loader_msg": "Mempersiapkan UI Modern",
    "ui.force_close_loading": "Tutup Paksa Loading",
    "ui.skip_to_content": "Lewati ke konten utama",
    "public.tab_loker": "Lowongan Loker",
    "public.tab_layanan": "Program & Layanan ASJ",
    "public.filter": "Filter",
    "public.all": "Semua",
    "public.open": "Buka",
    "public.urgent": "Urgent",
    "public.close": "Tutup",
    "public.no_data": "Tidak ada lowongan ditemukan.",
    "public.loading": "Memuat data lowongan...",
    "public.noscript_jobs": "Daftar lowongan ini dimuat dengan JavaScript. Aktifkan JavaScript, atau hubungi kami di WhatsApp — kami kirimkan daftar lowongan terbaru.",
    "public.load_error": "Gagal memuat data lowongan. Coba lagi.",
    "public.empty": "Tidak ada lowongan ditemukan.",
    "public.lowongan_count": "lowongan",
    "public.badge_new": "Dibuka Kelas Baru",
    "public.portal_kandidat": "Portal Kandidat",
    "public.portal_desc": "CV, Lamaran, Status Tahapan",
    "public.panel_admin": "Panel Admin",
    "public.admin_desc": "Kelola Kandidat, Loker, Mail",
    "public.loker_publik": "Loker Publik",
    "public.loker_desc": "Lowongan, Pendaftaran Siswa, Visa",
    "button.lamar": "Lamar",
    "button.save": "Simpan",
    "button.submit": "Kirim",
    "button.cancel": "Batal",
    "button.back": "Kembali",
    "button.next": "Selanjutnya",
    "button.prev": "Sebelumnya",
    "button.search": "Cari",
    "button.refresh": "Muat Ulang",
    "button.close": "Tutup",
    "button.delete": "Hapus",
    "button.edit": "Edit",
    "button.add": "Tambah",
    "button.confirm": "Konfirmasi",
    "button.retry": "Coba Lagi",
    "button.draft": "Simpan Draft",
    "button.verify": "Verifikasi",
    "button.enter_portal": "Masuk Portal",
    "button.portal": "Portal",
    "form.name": "Nama Lengkap",
    "form.name_furigana": "Furigana (Kana)",
    "form.phone": "No WhatsApp",
    "form.email": "Email",
    "form.gender": "Jenis Kelamin",
    "form.gender_m": "Laki-laki",
    "form.gender_f": "Perempuan",
    "form.age": "Usia",
    "form.height": "Tinggi (cm)",
    "form.weight": "Berat (kg)",
    "form.address": "Alamat",
    "form.education": "Pendidikan",
    "form.search": "Cari...",
    "form.password": "Password",
    "form.pin": "PIN",
    "form.placeholder_name": "Masukkan nama lengkap",
    "form.placeholder_phone": "628xxxxxxxxxx atau 81xxxxxxxxxx",
    "form.placeholder_email": "email@contoh.com",
    "form.placeholder_search": "Cari nama / NIS...",
    "siswa.title": "Pendaftaran Siswa Baru",
    "siswa.tab_chat": "Chat Jeklin",
    "siswa.tab_form": "Form Siswa",
    "siswa.greeting": "Yatta! Halo kak! Kenalin aku Qween Jeklin \uD83D\uDC51. Mau daftar jadi siswa ASJ ya? Biar gampang, kita ngobrol aja yuk! Boleh sebutin **Nama Lengkap** kakak dulu?",
    "siswa.assistant": "Asisten Pendaftaran ASJ",
    "siswa.field_nama": "Nama Lengkap",
    "siswa.field_ttl": "Tempat & Tgl Lahir",
    "siswa.field_gender": "Gender (Laki-laki/Perempuan)",
    "siswa.field_agama": "Agama",
    "siswa.field_email": "Email Aktif",
    "siswa.field_alamat": "Alamat Lengkap",
    "siswa.field_pendidikan": "Pendidikan Terakhir",
    "siswa.field_wa_siswa": "Nomor WA Siswa",
    "siswa.field_wa_ortu": "Nomor WA Ortu/Wali",
    "siswa.field_ktp": "Upload Scan KTP",
    "siswa.field_kk": "Upload Scan KK",
    "siswa.field_ijazah": "Upload Scan Ijazah",
    "siswa.missing_header": "\u26A0\uFE0F Dede Jeklin lihat ada data yang belum lengkap nih kak:",
    "siswa.missing_footer": "Yuk dilengkapi dulu! Boleh diisi manual di kotak kanan, atau ngobrol lagi sama Jeklin.",
    "siswa.submit_btn": "SUBMIT DATA",
    "siswa.success": "\u2705 Pendaftaran berhasil masuk ke sistem ASJ! Harap tunggu info selanjutnya ya.",
    "siswa.failed": "Gagal:",
    "siswa.network_error": "Sinyal error nih kak. Pastikan internet lancar dan coba lagi!",
    "siswa.analyzing": "Qween Jeklin sedang memikirkan balasan\u2026",
    "siswa.data_pribadi": "Data Pribadi",
    "siswa.doc_scan": "Dokumen",
    "siswa.upload_failed": "Gagal mengunggah dokumen:",
    "siswa.chat_error": "Sinyal muter-muter kak. Coba kirim ulang ya!",
    "siswa.success_btn": "BERHASIL!",
    "siswa.upload_doc": "Mengunggah dokumen...",
    "siswa.saving": "Menyimpan data...",
    "siswa.form_title": "FORM SISWA BARU ASJ",
    "siswa.form_hint": "Jawab pertanyaan Jeklin untuk mengisi form otomatis.",
    "siswa.draft_stale": "Draf lebih dari 24 jam. Data mungkin sudah tidak relevan.",
    "siswa.send": "Kirim",
    "apply.title": "Form Lamaran",
    "apply.step_data": "Data Diri",
    "apply.step_education": "Pendidikan",
    "apply.step_upload": "Dokumen",
    "apply.step_docs": "Dokumen",
    "apply.step_kirim": "Kirim",
    "apply.job_label": "Lowongan",
    "apply.bidang_label": "Bidang",
    "apply.job_ph": "Pilih lowongan",
    "apply.bidang_ph": "Pilih bidang",
    "apply.agree_text": "Saya setuju data ini digunakan untuk proses rekrutmen",
    "apply.fast": "Cepat",
    "apply.safe": "Aman",
    "apply.asj": "ASJ Portal",
    "apply.loading": "Mengirim lamaran...",
    "apply.success_title": "Lamaran Terkirim!",
    "apply.success_desc": "Lamaran Anda berhasil dikirim.",
    "apply.btn_portal": "Kembali ke Portal",
    // Tombol di toolbar bawah. Sebelum ini keduanya hardcoded ("Draft" / "Lanjut")
    // sehingga tetap Indonesia di halaman JP — e2e/probe-untranslated.mjs menangkapnya.
    // "Draft" diterjemahkan sebagai kata biasa, bukan dibiarkan sebagai istilah
    // Inggris, karena halaman ini tidak pernah memakai istilah Inggris lain.
    "apply.btn_draft": "Draf",
    "apply.btn_next": "Lanjut",
    "apply.btn_pilih": "Pilih",
    "apply.wa_ph": "Contoh: 08123456789",
    "apply.wa_found": "Data Anda ditemukan di sistem ASJ. Nama & email terisi otomatis.",
    "apply.wa_not_found": "Nomor ini belum terdaftar di sistem ASJ.",
    "apply.wa_error": "Gagal memeriksa riwayat lamaran.",
    "apply.nama_label": "Nama Lengkap",
    "apply.nama_ph": "Sesuai KTP / Paspor",
    "apply.nama_tip": "Otomatis diubah ke huruf kapital",
    "apply.email_label": "Email Aktif",
    "apply.email_ph": "Contoh: nama@gmail.com",
    "apply.gender_label": "Jenis Kelamin",
    "apply.gender_pilih": "Pilih",
    "apply.usia_label": "Usia",
    /* "Contoh: 22" butuh 73px; MEASURED 2026-10-11 di kolom setengah lebar
       (grid-cols-2) hanya tersedia 65px @390px ⇒ angka "22" itu sendiri yang
       terpotong, bukan kata "Contoh". Label medan sudah berkata "Usia", jadi
       placeholder cukup angka — muat di kolom tersempit. */
    "apply.usia_ph": "22",
    "apply.tb_label": "Tinggi Badan",
    "apply.bb_label": "Berat Badan",
    "apply.photo_label": "Pas Foto",
    "apply.photo_sub": "JPG / PNG",
    "apply.cv_label": "CV / Resume",
    "apply.cv_sub": "PDF / Excel / Word",
    "apply.jft_label": "Sertifikat JFT",
    "apply.jft_sub": "PDF (1 file)",
    "apply.ssw_label": "Sertifikat SSW / Senmonkyu",
    "apply.ssw_sub": "PDF (1 file)",
    "apply.error_agree": "Anda harus menyetujui pernyataan terlebih dahulu.",
    "apply.error_submit": "Gagal mengirim lamaran.",
    "apply.error_magang_vip": "Lowongan Magang hanya untuk siswa resmi ASJ (VIP). Hubungi admin untuk pendaftaran kelas.",
    "apply.file_none": "Belum ada file",
    "apply.loading_hint": "Mohon tunggu, jangan tutup halaman ini.",
    "master.title": "Form CV Master",
    "master.step_identitas": "Identitas",
    "master.step_medis": "Medis & Wawancara",
    "master.step_riwayat": "Riwayat",
    "master.step_keluarga": "Keluarga",
    "master.step_dokumen": "Dokumen",
    "master.login_gate": "Verifikasi Password",
    "master.login_wa": "No WhatsApp",
    "master.login_pass": "Password",
    "form.mf_agama": "Agama",
    "form.mf_agama_jp": "Agama (JP)",
    "form.mf_alamat": "Alamat Lengkap",
    "form.mf_alasan_bidang": "Alasan Memilih Bidang Kerja Ini",
    "form.mf_alergi": "Riwayat Alergi",
    "form.mf_alert_besar": "File terlalu besar!",
    "form.mf_alert_draft": "Draft Anda berhasil tersimpan!",
    "form.mf_alert_final": "Berhasil! Profil Master Anda telah tersimpan.",
    "form.mf_alert_gagal": "Gagal: ",
    "form.mf_alert_koneksi": "Koneksi Error. Pastikan internet stabil. Pesan: ",
    "form.mf_alert_login_dulu": "Silakan masuk dengan akun kandidat Anda sebelum menyimpan.",
    "form.mf_alert_nama_wajib": "Nama lengkap wajib diisi!",
    "form.mf_alert_sistem": "Terjadi kesalahan sistem: ",
    "form.mf_alert_translate": "Peringatan: Terjemahan otomatis ke bahasa Jepang gagal. Versi Jepang akan tampil kosong di CV.",
    "form.mf_baju": "Ukuran Baju",
    "form.mf_bb": "Berat (KG)",
    "form.mf_belum_file": "Belum ada file",
    "form.mf_bhs_jepang": "Sertifikat Bahasa Jepang (\u65E5\u672C\u8A9E\u80FD\u529B)",
    "form.mf_bulan_masuk": "Cth: IPA / Teknik Mesin",
    "form.mf_buta_warna": "Buta Warna?",
    "form.mf_darurat": "Kontak Darurat (Wajib)",
    "form.mf_darurat_nama": "Nama Kontak Darurat",
    "form.mf_darurat_wa": "No. WA Darurat",
    "form.mf_draft": "Draft",
    "form.mf_eks_jepang": "Status Eks Jepang",
    "form.mf_email": "Email Aktif",
    "form.mf_exp": "Paspor berlaku sampai",
    "form.mf_file_saved": "File Tersimpan. Abaikan jika tak diganti.",
    "form.mf_file_tersimpan": "File Tersimpan. Abaikan jika tak diganti.",
    "form.mf_furigana": "Furigana (Katakana)",
    "form.mf_gagal_masuk": "Gagal masuk.",
    "form.mf_gaji": "Gaji (Yen/Rp)",
    "form.mf_gaji_terakhir": "Gaji Terakhir (Rp/Yen)",
    "form.mf_gaji_yen": "Harapan Gaji (Yen)",
    "form.mf_gate_desc": "Masukkan password akun kandidat Anda untuk mengisi / memperbarui data.",
    "form.mf_gate_pw_wajib": "Password wajib diisi.",
    "form.mf_gate_title": "Verifikasi Akun Kandidat",
    "form.mf_gender": "Gender",
    "form.mf_gender_jp": "Gender (JP)",
    "form.mf_goldar": "Gol. Darah",
    "form.mf_hobi": "Hobi & Minat",
    "form.mf_hubungan": "Hubungan",
    "form.mf_identitas": "Identitas Dasar",
    "form.mf_ijazah_sd_file": "IJAZAH SD (PDF)",
    "form.mf_ijazah_sma_file": "IJAZAH SMA (PDF)",
    "form.mf_ijazah_smp_file": "IJAZAH SMP (PDF)",
    "form.mf_ima_made": "Ima Made (Sekarang)",
    "form.mf_jabatan": "Jabatan / Posisi (\u8077\u7A2E)",
    "form.mf_jft_file": "SERTIFIKAT JFT (PDF)",
    "form.mf_jurusan": "Jurusan (\u5C02\u653B)",
    "form.mf_kacamata": "Berkacamata?",
    "form.mf_keahlian": "Keahlian Khusus / Lisensi",
    "form.mf_keinginan": "Keinginan Pribadi (Target)",
    "form.mf_kekurangan": "Kekurangan Sifat (Beserta Solusi)",
    "form.mf_kelebihan": "Kelebihan Sifat",
    "form.mf_keluar": "Bulan/Thn Keluar",
    "form.mf_keluarga_maks": "Anggota Keluarga (Maks 5)",
    "form.mf_keluarga_n": "Keluarga",
    "form.mf_kembali": "Kembali",
    "form.mf_kenalan": "Kenalan di Jepang",
    "form.mf_kenalan_alamat": "Alamat di Jepang",
    "form.mf_kenalan_hubungan": "Hubungan",
    "form.mf_kenalan_nama": "Nama Kenalan",
    "form.mf_kenalan_pekerjaan": "Pekerjaan",
    "form.mf_kenalan_usia": "Usia",
    "form.mf_kk_file": "KK (PDF)",
    "form.mf_kontak": "Kontak & Fisik",
    "form.mf_kota_paspor": "Kota penerbitan paspor",
    "form.mf_ktp": "KTP (NIK)",
    "form.mf_ktp_file": "KTP (PDF)",
    "form.mf_laka": "Riwayat Kecelakaan / Operasi",
    "form.mf_lama_jepang": "Rencana Lama di Jepang (Thn)",
    "form.mf_lanjut": "Lanjut",
    "form.mf_lisensi": "Sertifikat Lisensi / SSW 1 (\u7279\u5B9A\u6280\u80FD)",
    "form.mf_lulus": "Bulan/Thn Lulus (\u5352\u696D)",
    "form.mf_masuk": "Masuk",
    "form.mf_masuk_bulan": "Bulan/Thn Masuk (\u5165\u5B66)",
    "form.mf_mata_kanan": "Mata Kanan (Visus)",
    "form.mf_mata_kiri": "Mata Kiri (Visus)",
    "form.mf_medis_title": "Catatan Medis",
    "form.mf_memeriksa": "Memeriksa\u2026",
    "form.mf_merokok": "Merokok?",
    "form.mf_mode_preview": "Mode Preview: Nomor WA tidak ditemukan di URL, auto-fill dilewati.",
    "form.mf_motivasi": "Motivasi Ke Jepang",
    "form.mf_nama": "Nama Lengkap (KTP)",
    "form.mf_nama_keluarga": "Nama",
    "form.mf_nama_sekolah": "Nama Sekolah (\u5B66\u6821\u540D)",
    "form.mf_nilai": "Nilai / Skor Ujian (\u70B9\u6570)",
    "form.mf_no_coe": "No. COE (Bagi Eks Jepang)",
    "form.mf_no_paspor": "No. Paspor",
    "form.mf_panggilan": "Nama Panggilan",
    "form.mf_panggilan_ktk": "Panggilan (Katakana)",
    "form.mf_paspor_status": "Status Paspor",
    "form.mf_password": "Password kandidat",
    "form.mf_pekerjaan": "Pekerjaan (\u8077\u696D)",
    "form.mf_pekerjaan_n": "Pekerjaan",
    "form.mf_pendidikan_n": "Pendidikan",
    "form.mf_penyakit": "Riwayat Penyakit Berat (Jujur)",
    "form.mf_perusahaan": "Perusahaan",
    "form.mf_ph_alergi": "Deskripsikan alergi obat/makanan jika ada\u2026",
    /* MEASURED 2026-10-22 (390px): versi lama "Otomatis diterjemahkan ke Jepang
       saat disimpan" = 286px, sedangkan kotak `#mf-tempatLahir` hanya 261px ⇒
       terpotong 25px. Dipendekkan tanpa kehilangan makna ("otomatis" sudah
       tersirat oleh "diterjemahkan"). */
    "form.mf_ph_auto_jp": "Diterjemahkan ke Jepang saat disimpan",
    "form.mf_ph_baju": "S/M/L/XL",
    "form.mf_ph_belum_punya": "Kosongkan jika belum punya",
    "form.mf_ph_deskripsi": "Deskripsikan jika ada\u2026",
    "form.mf_ph_gate": "Password kandidat",
    "form.mf_ph_hobi": "Memancing, Olahraga, dll (Otomatis diterjemahkan ke Jepang)",
    "form.mf_ph_istri_ortu": "Istri / Orang Tua",
    "form.mf_ph_jabatan_lain": "Ketik jabatan lain / \u305D\u306E\u4ED6\u306E\u8077\u7A2E\u3092\u5165\u529B",
    "form.mf_ph_jurusan": "Cth: IPA / Teknik Mesin",
    "form.mf_ph_karyawan": "Karyawan / Mahasiswa",
    "form.mf_ph_keahlian": "Mengelas, Alat Berat, dll (Kosongkan jika tidak ada)",
    "form.mf_ph_kekurangan": "Pelupa (Tapi saya selalu mencatat), dll",
    "form.mf_ph_kelebihan": "Disiplin, Pekerja Keras, dll",
    "form.mf_ph_kenalan": "Kosongkan jika tidak ada (Otomatis ke katakana)",
    "form.mf_ph_kosongkan": "Kosongkan jika tidak ada",
    "form.mf_ph_kota": "Kota / Prefektur (Otomatis diterjemahkan)",
    "form.mf_ph_misal_gaji": "Misal: 200000",
    "form.mf_ph_misal_tabungan": "Misal: 300 Juta",
    "form.mf_ph_nilai": "Misal: 120/180",
    "form.mf_ph_no_paspor": "Nomor paspor\u2026",
    "form.mf_ph_no_sim": "Nomor SIM\u2026",
    "form.mf_ph_pekerjaan_lain": "Ketik pekerjaan lain / \u305D\u306E\u4ED6\u306E\u8077\u696D\u3092\u5165\u529B",
    "form.mf_ph_promosi": "Tuliskan kelebihan dan dedikasi Anda agar perusahaan Jepang tertarik.",
    "form.mf_ph_sal": "Cth: 5000000",
    /* Diringkas: MEASURED 2026-10-11, "A / C / A & C (Kosongkan jika tidak ada)"
       butuh 235px; di kolom setengah lebar hanya tersedia 221px @1280 (potong 14px)
       dan 109px @390 (potong 126px) ⇒ FORMAT nilai yang justru terpotong, padahal
       itulah satu-satunya petunjuk apa yang boleh diketik. Isi wajib (format)
       dipertahankan utuh; keterangan "kosongkan jika tidak ada" dibuang karena
       medan ini opsional (tanpa `required`) dan kekosongan itu jelas dengan
       sendirinya. */
    "form.mf_ph_sim": "A / C / A & C",
    "form.mf_ph_surabaya": "Misal: SURABAYA",
    "form.mf_ph_teks_jepang": "Teks Jepang",
    "form.mf_ph_teman": "Teman / Saudara",
    "form.mf_ph_visus": "Normal / Minus 1",
    "form.mf_photo": "PAS PHOTO (JPG/PNG)",
    "form.mf_pilih": "PILIH",
    "form.mf_pilih_tempat": "Pilih",
    "form.mf_ketik_manual": "Ketik di sini bila tidak ada di daftar",
    "form.mf_promosi": "Jiko PR (Promosi Diri)",
    "form.mf_rencana_pulang": "Rencana Setelah Pulang",
    "form.mf_riwayat_pekerjaan": "Riwayat Pekerjaan (Maks 3)",
    "form.mf_riwayat_pendidikan": "Riwayat Pendidikan (Maks 5)",
    "form.mf_save_draft": "Menyimpan Draft\u2026",
    "form.mf_save_final": "Menyimpan Final\u2026",
    "form.mf_selesai": "Selesai!",
    // Badge perubahan belum disimpan (legacy master-full.html:336
    // `#unsaved-badge`, teks hardcode Indonesia di sana). Diterjemahkan ke JP
    // karena di sini badge-nya ikut mode bahasa.
    "form.mf_unsaved": "Belum tersimpan",
    "form.mf_sepatu": "Ukuran Sepatu (CM)",
    "form.mf_sertifikasi": "Sertifikasi & Bahasa (\u8CC7\u683C\u30FB\u8A00\u8A9E)",
    "form.mf_sesi_berakhir": "Sesi berakhir atau tidak cocok dengan nomor WA ini. Silakan masuk ulang.",
    "form.mf_sesi_simpan": "Sesi berakhir atau tidak cocok. Silakan masuk ulang.",
    "form.mf_sim": "SIM",
    "form.mf_sim_status": "Status SIM",
    "form.mf_simpan_final": "Simpan Final",
    "form.mf_ssw_file": "SERTIFIKAT SSW (PDF)",
    "form.mf_status_ada": "ADA (\u6709)",
    "form.mf_status_nikah": "Status Nikah",
    "form.mf_status_paspor": "Status & Paspor",
    "form.mf_status_tidak_ada": "TIDAK ADA (\u7121)",
    "form.mf_sync": "Menyinkronkan Data\u2026",
    "form.mf_tabungan": "Target Tabungan (Rp/Yen)",
    "form.mf_kelompok_tinggal": "Pengalaman hidup berkelompok / asrama",
    "form.mf_bisa_memasak": "Bisa memasak sendiri",
    "form.mf_penghasilan": "Penghasilan sekarang (per bulan)",
    "form.mf_ph_penghasilan": "Misal: 3.000.000",
    "form.mf_restu_keluarga": "Keluarga setuju berangkat ke Jepang",
    "form.mf_tahan_ac": "Sanggup Bekerja di Cuaca Dingin?",
    "form.mf_tangan": "Tangan Dominan",
    "form.mf_tato": "Bertato?",
    "form.mf_tb": "Tinggi (CM)",
    "form.mf_tempat_lahir": "Tempat Lahir",
    "form.mf_tgl_lahir": "Tgl Lahir",
    "form.mf_tgl_terbit": "Tgl terbit paspor",
    "form.mf_tindik": "Bertindik?",
    "form.mf_tingkat": "Tingkat (\u30EC\u30D9\u30EB)",
    "form.mf_topi": "Ukuran Topi (S/M/L)",
    "form.mf_tujuan_jepang": "Tujuan Kerja di Jepang",
    "form.mf_univ_file": "IJAZAH UNIVERSITAS (PDF)",
    "form.mf_upload": "Upload Dokumen (MAX 2MB)",
    "form.mf_usia": "Usia",
    "form.mf_wa": "Form terhubung ke WA:",
    "form.mf_wawancara": "Wawancara & Jiko PR (CV)",
    "ai_cv.title": "AI CV Form",
    "ai_cv.chat_placeholder": "Ketik pesan ke AI...",
    "ai_cv.translate_all": "Terjemahkan semua kolom ID ke JP",
    // Dua mode bantuan Jeklin (2026-10-25). Label pendek karena dipakai sebagai
    // tombol selebar setengah panel, bukan kalimat.
    "ai_cv.mode_chat": "Chat",
    "ai_cv.mode_translate": "Terjemah",
    "share.title": "Share View",
    "share.no_data": "Tidak ada data kandidat",
    "admin.tab_pelamar": "Pelamar",
    "admin.tab_mail": "Mail",
    "admin.tab_db_job": "DB Job",
    "admin.tab_kelola": "Kelola",
    "admin.tab_tambah": "Tambah",
    "admin.tab_config": "Pengaturan",
    "admin.tab_jadwal": "Jadwal",
    "admin.tab_wa": "Template WA",
    "dash.title": "Dashboard Kandidat",
    "dash.welcome": "Selamat datang,",
    // Dua kunci ini menggantikan pemakaian ulang `ui.cv_type_hint`, yang adalah
    // petunjuk FORM CV ("Pilih data dasar…") tetapi dipakai sebagai subjudul
    // sapaan DAN sebagai deskripsi "Status Lamaran Terkini" — dua pekerjaan yang
    // tidak ada hubungannya dengan pilihan CV. Lihat review r2 §F7.
    "dash.greeting_subtitle_empty": "Belum ada lamaran aktif",
    "dash.app_status_desc": "Daftar loker yang Anda lamar beserta tahapan terkininya.",
    "admin.tab_public_job": "Lowongan Publik",
    "admin.search_placeholder": "Cari...",
    "admin.form_job_name": "Nama Pekerjaan",
    "admin.form_location_short": "Lokasi",
    "admin.form_note_short": "Catatan",
    "admin.form_quota_short": "Kuota",
    "admin.form_req_short": "Persyaratan",
    "admin.tab_internal_db": "DB Job Internal",
    "admin.tab_add_job": "Tambah Job",
    "admin.tab_schedule": "Jadwal Agenda",
    /* Sidebar labels for the two tabs that replaced the dashboard header tiles
       (2026-09-26). Short on purpose: the sidebar is w-64 and the longer
       existing strings ("Agenda & Jadwal Terdekat", "Papan Tugas Tim") wrap. */
    "admin.tab_agenda": "Agenda",
    "admin.tab_tugas": "Papan Tugas",
    "admin.tab_papan_skor": "Papan Skor Game",
    "admin.papan_skor_ket": "Skor tertinggi per siswa. Dikirim otomatis saat permainan selesai.",
    "admin.papan_skor_muat": "Memuat…",
    "admin.papan_skor_segarkan": "Segarkan",
    "admin.papan_skor_gagal": "Gagal memuat papan skor. Coba lagi.",
    "admin.papan_skor_kosong": "Belum ada yang bermain.",
    "admin.papan_skor_peserta": "pemain",
    "admin.game_kotoba": "Kosakata (Kotoba)",
    "admin.game_genba": "Genba Order Rush",
    "admin.game_combo": "Kotoba Combo Builder",
    "admin.game_matematika": "Matematika & Psikotes",
    "admin.new_schedule": "Buat Jadwal",
    "admin.save_schedule": "Simpan Jadwal",
    "admin.schedule_waktu": "WAKTU (TGL & JAM)",
    "admin.aksi": "Aksi",
    "admin.saving": "Menyimpan...",
    "admin.input_manual_title": "Input Kandidat Manual",
    "admin.list_kandidat": "List Kandidat",
    "admin.keep_existing_docs": "Jika dipilih, dokumen lama kandidat akan dipertahankan.",
    "admin.save_upload": "Simpan & Upload",
    "admin.privilege_tag": "Privilege Tag:",
    "admin.save_pdf": "Simpan PDF",
    "admin.print_rirekisho": "Cetak Rirekisho",
    "admin.foto": "FOTO",
    "admin.preview_mode_admin_only": "MODE PREVIEW — Hanya bisa dicetak oleh Admin",
    "admin.db_migrate_cli_only": "Pembaruan struktur database dijalankan dari CLI, bukan dari UI. Endpoint migrasi lewat HTTP sudah dihapus permanen: perubahan skema tidak boleh dapat dipicu dari body POST.",
    "admin.run_from_terminal": "Jalankan dari terminal:",
    "admin.marquee_hint": "Teks ini akan muncul berjalan (Marquee) di semua halaman.",
    "admin.tab_candidate": "Biodata",
    "admin.task_board": "Papan Tugas Tim",
    /* "Ketik tugas baru lalu tekan Tambah..." butuh 243px; MEASURED 2026-10-11
       di 390px hanya tersedia 225px (potong 18px) ⇒ justru nama tombolnya,
       "Tambah", yang hilang — padahal instruksi itu menunjuk tombol. Tombolnya
       adalah ikon "+" tepat di sebelah medan, jadi instruksi arah memang
       berlebihan; sisanya dipertahankan utuh. */
    "admin.task_placeholder": "Ketik tugas baru...",
    "admin.task_empty": "Belum ada tugas.",
    "admin.task_done": "Tandai selesai",
    "ui.agenda_recent": "Agenda & Jadwal Terdekat",
    "ui.schedule_empty": "Jadwal akan dimuat dari backend.",
    "ui.open_schedule": "Buka Kelola Jadwal ",
    "ui.wa_pintar": "WA Pintar",
    "ui.settings": "Pengaturan",
    "ui.marquee_default": "Selamat Datang di ASJ Portal — PT Amanah Sakura Japan",

    "form.ai_cv_chat": "Chat Jeklin",
    "form.preview_cv": "Preview CV",
    "form.ai_analyzing": "Jeklin sedang menganalisis...",
    "form.cv_edit_hint": "Edit manual aktif. Data tersimpan otomatis.",
    "form.placeholder_chat": "Ketik balasanmu di sini...",
    // Petunjuk di bawah label field Jiko-PR (legacy i18n id/form.js:242-260).
    // Disalin apa adanya: teks inilah yang benar-benar tampil di legacy
    // (atribut data-lang menimpa teks inline di HTML-nya).
    "form.ai_promosi_helper": "Tuliskan kepribadian, kebiasaan, dan hal yang ingin Anda tonjolkan ke perusahaan Jepang secara singkat. Kolom ini SATU dengan soal 自己PR di modul Wawancara — menjawab di sana langsung mengisi kolom ini, dan sebaliknya.",
    "form.ai_kelebihan_helper": "Tuliskan kelebihan Anda beserta contoh nyatanya — atau pilih contoh dari daftar lalu sunting.",
    "form.ai_kekurangan_helper": "Tuliskan kekurangan Anda beserta cara memperbaikinya — atau pilih contoh dari daftar lalu sunting.",
    "form.ai_keahlian_helper": "Pilih dari daftar keahlian (mengelas, SIM A, servis motor, memasak, dan lain-lain) atau tulis sendiri. Boleh lebih dari satu; kosongkan jika tidak ada.",
    "form.ai_hobi_helper": "Tuliskan hobi aktivitas maupun non-aktivitas beserta manfaatnya untuk Anda. Contoh: Memancing \u2014 melatih kesabaran & fokus.",
    "form.ai_alasan_helper": "Tuliskan alasan memilih bidang kerja ini dan apa yang membuat Anda tertarik.",
    "form.ai_motivasi_helper": "Alasan utama Anda ingin bekerja atau belajar di Jepang.",
    "form.ai_keinginan_helper": "Target atau impian pribadi selama di Jepang dan setelah pulang.",
    "form.ai_rencana_helper": "Apa yang ingin Anda lakukan setelah pulang dari Jepang? Contoh: buka usaha, bangun rumah.",
    "form.ai_tujuan_helper": "Apa tujuan utama Anda bekerja di Jepang? Contoh: menambah pengalaman yang lebih luas.",
    "form.txt_diproses": "Diproses",
    "form.txt_lamaran_gagal": "Lamaran Gagal",
    "form.txt_lamaran_lulus": "Lamaran Lulus",
    "form.txt_menunggu_review": "Menunggu Review",
    "form.txt_review_admin": "Review Admin",
    "form.txt_tahapan_saat_ini": "Tahapan Saat Ini:",
    "candidate.welcome": "Selamat Datang",
    "candidate.job_applied": "Job Dilamar:",
    "candidate.stage": "Tahapan:",
    "candidate.gender_l": "Laki-laki",
    "candidate.gender_p": "Perempuan",
    "candidate.doc_revise_title": "Dokumen Perlu Revisi",
    "candidate.doc_revise_desc": "Silakan perbaiki dan upload ulang.",
    "button.apply_now": "Lamar Sekarang",
    "button.chat_wa": "Chat WA",
    "button.closed": "Tutup",
    "button.format": "Format",
    "button.save_db": "SIMPAN DB",
    "button.upload_revise": "Upload Revisi",
    "button.view_cv": "Lihat CV",
    "button.view_public_jobs": "Lihat Loker",
    "option.LAKI-LAKI": "Laki-laki",
    "option.PEREMPUAN": "Perempuan",
    "option.PRIA": "Pria",
    "option.WANITA": "Wanita",
    "option.LAKI": "Laki-laki",
    "option.PEREM": "Perempuan",
    "status.open": "OPEN",
    "status.urgent": "URGENT",
    "status.close": "CLOSE",
    "jobcat.PERTANIAN": "Pertanian",
    "jobcat.PETERNAKAN": "Peternakan",
    "jobcat.PERIKANAN": "Perikanan",
    "jobcat.KONSTRUKSI": "Konstruksi",
    "jobcat.MANUFAKTUR": "Manufaktur",
    "jobcat.MAKANAN": "Makanan",
    "jobcat.PENGOLAHAN": "Pengolahan",
    "jobcat.PERAWATAN": "Perawatan",
    "jobcat.PERTAMBANGAN": "Pertambangan",
    "jobcat.TEKNIK": "Teknik",
    "job.loc_pfx": "Prefektur",
    "login.pass_label": "Password",
    "login.wa_ph": "0812xxxx",
    "login.pass_ph": "Masukkan password",
    "login.btn_masuk": "Masuk",
    "login.btn_masuk_loading": "Memeriksa...",
    "login.btn_daftar": "Daftar Sekarang",
    "login.btn_daftar_loading": "Mendaftar...",
    "admin.auth_title": "Otorisasi Sistem",
    "admin.select_account": "Pilih Akun Admin",
    "admin.enter_pin": "Masukkan PIN",
    "admin.pin_master": "PIN Master",
    "admin.pin_personal": "PIN Pribadi",
    "login.pin_salah": "PIN salah",
    "login.selamat_datang": "Selamat datang, ",
    "login.nama_label": "Nama Lengkap",
    "login.pass_hint_reg": "Password = 4 digit terakhir WA",
    "login.have_account": "Sudah punya akun?",
    "login.no_account": "Belum punya akun?",
    "login.back": "Kembali",
    "login.reg_ok": "Registrasi berhasil! Silakan login.",
    "login.reg_failed": "Registrasi gagal",
    "login.failed": "Login gagal",
    "login.api_error": "Kesalahan server (HTTP {s})",
    "login.wa_invalid": "Nomor WA tidak valid. Gunakan format 08xx/628xx (Indonesia) atau 090/070/080/81xx (Jepang).",
    "login.pass_min": "Password minimal 4 karakter",
    "login.pass_max": "Password maksimal 20 karakter",
    "login.pass_nospace": "Password tidak boleh mengandung spasi",
    "login.nama_min": "Nama minimal 2 karakter",
    "login.pin_required": "PIN harus diisi",
    "login.admin_name_required": "Nama admin harus diisi",
    "login.wa_label": "No WhatsApp",
    "ui.badge_bronze": "Terdaftar (Bronze)",
    "ui.badge_silver": "Profil Selesai (Silver)",
    "admin.tpl_title": "Template CV",
    "admin.tpl_hint": "Isi template .xlsx dengan data SATU kandidat yang ada di database, lalu unggah di sini. Sistem mencocokkan nilainya untuk memetakan sel ke field; setelah tersimpan, template yang sama dipakai ulang untuk kandidat lain.",
    "admin.tpl_name_ph": "Nama template (mis. Rirekisho Baku)",
    "admin.tpl_wa_ph": "WA kandidat contoh (628…)",
    "admin.tpl_file_aria": "Berkas template .xlsx",
    "admin.tpl_analyze": "Analisa",
    "admin.tpl_save": "Simpan template",
    "admin.tpl_ambiguous_hint": "Sel di bawah nilainya cocok dengan lebih dari satu field — pilih yang benar. Yang dibiarkan kosong tidak diisi.",
    "admin.tpl_empty_cell": "(kosongkan sel ini)",
    "admin.tpl_unmatched": "Belum tertampung di template:",
    "admin.tpl_saved_list": "Template tersimpan",
    "admin.tpl_none": "Belum ada.",
    "admin.tpl_broken": "record rusak",
    "admin.tpl_cells": "sel",
    "admin.tpl_riwayat": "riwayat",
    "admin.tpl_del_aria": "Hapus template",
    "admin.tpl_del_confirm": "Hapus template ini? Berkas di Storage tidak ikut terhapus.",
    "admin.tpl_err_file": "Pilih berkas template (.xlsx) dulu.",
    "admin.tpl_err_not_xlsx": "Template harus berkas .xlsx — berkas .docx/.pdf belum didukung di sini.",
    "admin.tpl_err_wa": "Isi nomor WA kandidat contoh dulu.",
    "admin.tpl_err_name": "Nama template wajib diisi.",
    "admin.tpl_err_nofile": "Berkas template belum dipilih.",
    "admin.tpl_err_empty": "Belum ada sel yang terpetakan — tekan Analisa dulu.",
    "admin.tpl_err_map": "Template ini tidak punya peta sel — perbaiki di tab Config.",
    "admin.tpl_err_legacy": "Template ini dibuat sebelum peta sel menyimpan cara penulisan (bahasa & format), sehingga sel yang tidak terpetakan masih berisi data kandidat contoh. Buka tab Config → Analisa ulang berkasnya → Simpan.",
    "ui.load_failed": "Gagal memuat data.",
    "ui.load_failed_hint": "Ini bukan berarti datanya kosong — koneksi atau sesi yang bermasalah. Coba lagi.",
    "ui.retry": "Coba lagi",
    "admin.tpl_toast_saved": "Template CV tersimpan.",
    "admin.tpl_toast_deleted": "Template dihapus.",
    "admin.tpl_btn": "Buat CV dari template",
    "admin.tpl_choose": "Pilih template",
    "admin.tpl_pick": "Pilih template dulu.",
    "ui.badge_gold": "Master Profile Selesai (Gold Crown)",
    "ui.badge_official": "Siswa Resmi ASJ",
    "ui.perfect_student": "PERFECT ASJ STUDENT",
    "ui.profile_100": "Profil 100% Selesai!",
    "ui.profile_incomplete": "Selesaikan Profil & Master Profile",
    "ui.change_password": "Ganti Password",
    "ui.student_id": "ID Siswa ASJ",
    "ui.student_name": "Nama Siswa",
    "ui.loading": "Memuat...",
    "ui.note": "Catatan",
    "ui.benefit": "Benefit",
    "ui.include": "Termasuk",
    "ui.exclude": "Tidak Termasuk",
    "ui.requirements": "Persyaratan",
    "ui.quota": "Kuota",
    "ui.reg_id": "ID Registrasi",
    "ui.share_modal_title": "Share Loker",
    "ui.share_link_view": "LINK SHARE VIEW (UNTUK TSK)",
    "ui.share_template_label": "PESAN COPAS KE WA (TEMPLATE)",
    "ui.share_copas_wa": "Copas ke WA",
    "ui.share_open_view": "Buka Share View",
    "ui.master_full_form": "Form Master Lengkap",
    "ui.edit_quick_cv": "Edit Cepat CV",
    "ui.update_cv_mini": "Update Profil",
    "ui.cv_mini_basic": "Profil (Data Dasar)",
    "ui.cv_master_detail": "Profil (Data Lengkap)",
    // "ui.cv_type_hint" DIHAPUS 2026-09-30 bersama dua pemakaian terakhirnya.
    // Nilainya ("Pilih data dasar untuk profil singkat, data lengkap untuk
    // rincian menyeluruh") adalah petunjuk pilihan FORM CV, tetapi ia dipakai
    // sebagai subjudul sapaan dan sebagai deskripsi "Status Lamaran Terkini".
    // `CvMiniModal` tidak punya pilihan dasar/lengkap sama sekali, jadi kuncinya
    // tidak punya pemilik yang sah — dibiarkan hidup, ia hanya akan dipakai ulang
    // untuk maksud yang tidak berhubungan lagi. Penggantinya:
    // `dash.greeting_subtitle_empty` dan `dash.app_status_desc`. (Review r2 §F7.)
    "ui.detail_total_title": "Total Biaya Ke Jepang",
    "ui.detail_total_sub": "Bisa dicicil sesuai tahapan",
    "ui.detail_syarat": "Persyaratan",
    "ui.detail_keterangan": "Keterangan",
    "ui.berkas_stage_hint": "Tahap Submit Berkas",
    "ui.complete_berkas_biodata": "Lengkapi Pemberkasan & Biodata",
    "ui.app_status_latest": "Status Lamaran Terkini",
    "ui.app_list_title": "Daftar Lamaran",
    "ui.status_approved_by_admin": "Telah disetujui admin",
    "ui.biodata_approved_by_admin": "Berkas telah disetujui admin",
    "ui.biodata_updated": "Biodata diperbarui",
    "ui.biodata_revisi": "Berkas perlu revisi",
    "ui.biodata_menunggu": "Berkas menunggu review admin",
    "ui.biodata_read_by_admin": "Sudah dilihat admin",
    "ui.biodata_belum": "Berkas belum dikirim",
    "ui.biodata_label": "Berkas",
    "ui.no_app_yet_general": "Anda belum pernah melamar lowongan. Lamaran muncul di sini setelah Anda mengirim form.",
    "ui.no_app_for_loker": "Tidak ada lamaran untuk loker ini.",
    "ui.asj_dossier": "Dokumen ASJ",
    "ui.vip_member": "VIP MEMBER",
    "ui.toast_ai_cv_locked": "Fitur AI CV Master eksklusif untuk Siswa ASJ (VIP / Kelas LPK). Hubungi Admin untuk akses.",
    "admin.ai_btn_model": "Model Doc",
    "admin.ai_btn_parse": "Parse & Update",
    "admin.ai_btn_update_bio": "Update Biodata",
    "admin.ai_candidate_label": "Kandidat: ",
    "admin.ai_field_biodata": "field biodata",
    "admin.ai_results_title": "Hasil Wawancara",
    "admin.ai_tab_chat": "Chat",
    "admin.ai_tab_parse": "Alat",
    "admin.ai_tab_isi": "Isi Biodata",
    "admin.ai_isi_bantuan": "Tempel data kandidat (dari WhatsApp, Excel, atau catatan), lalu Ekstrak. AI membaginya ke kolom biodata. Kolom yang sudah terisi dengan nilai berbeda TIDAK ditimpa — Anda memilih sendiri mana yang dipakai.",
    "admin.ai_btn_ekstrak": "Ekstrak ke kolom",
    "admin.ai_btn_simpan_biodata": "Simpan ke biodata",
    "ai.konflik_judul": "{n} kolom sudah terisi dengan nilai berbeda — pilih yang dipakai:",
    "ai.konflik_sekarang": "Sekarang",
    "ai.konflik_dari_chat": "Dari chat",
    "ai.konflik_terapkan": "Terapkan pilihan",
    "ai.konflik_paksa": "Paksa semua dari chat",
    "ai.konflik_batal": "Batal",
    "admin.ai_tab_results": "Hasil",
    "admin.ai_updated_label": "Diperbarui: ",
    "admin.ai_upload_label": "Upload CV/Excel/PDF — auto parse & update biodata",
    "admin.btn_ai_hr": "AI HR",
    "admin.btn_cv_ai": "CV AI",
    "admin.btn_wawancara": "Wawancara",
    "admin.btn_match": "Match",
    "admin.sort": "Urutkan:",
    "admin.sort_newest": "Terbaru",
    "admin.sort_oldest": "Terlama",
    "admin.sort_most": "Terbanyak",
    "admin.history_internal": "Histori Job Internal",
    "admin.doc_ijazah_sd": "Ijazah SD",
    "admin.doc_ijazah_sma": "Ijazah SMA",
    "admin.doc_ijazah_smp": "Ijazah SMP",
    "admin.doc_univ": "Ijazah Universitas",
    "admin.form_category": "KATEGORI BIDANG",
    "admin.form_gender": "GENDER",
    "admin.form_job_code_ro": "KODE JOB (READONLY)",
    "admin.form_tsk": "TSK PENGURUS",
    "admin.interview_ph": "Ketik jawabanmu dalam bahasa Jepang (Romaji/Kana)…",
    "admin.modal_edit_job_title": "Edit Loker Full",
    "admin.monthly_report": "Laporan Bulanan",
    "admin.report_by_stage": "Per Tahapan",
    "admin.report_by_status": "Per Status",
    "admin.report_empty": "Tidak ada data kandidat.",
    "admin.report_title": "Laporan Kandidat per Loker",
    "admin.report_total": "Total",
    "ai.bidang_label": "Bidang SSW: ",
    "ai.parse_ok_title": "Parse berhasil",
    "ai.status_fetching": "Mengambil hasil wawancara…",
    "ai.status_generating": "Membuat model wawancara…",
    "ai.status_parsing": "{name} sedang diparse — AI membaca biodata…",
    "ai.status_updating": "Memperbarui biodata…",
    "alert.failed": "Gagal!",
    "alert.network": "Koneksi error: ",
    "apply.btn_kembali": "Kembali",
    "apply.btn_kirim": "Kirim Lamaran",
    "apply.btn_lanjut": "Lanjut",
    "apply.file_too_big": "File terlalu besar (maks 2MB)",
    "apply.ijazah_label": "Ijazah",
    "apply.kk_label": "Kartu Keluarga (KK)",
    "apply.ktp_label": "KTP",
    "button.save_changes": "Simpan Perubahan",
    "candidate.form_gender": "Gender",
    "changepass.ok": "Password berhasil diganti! Gunakan password baru saat login berikutnya.",
    "cvmini.pilih_pendidikan": "Pilih pendidikan…",
    "ui.add_fav": "Simpan ke koleksi favorit",
    "ui.add_stage": "Tambah Tahapan",
    "ui.age_range": "RENTANG USIA",
    "ui.ai_copilot": "AI HR Copilot",
    "ui.ai_headhunter": "AI Headhunter (Match)",
    "ui.ai_interview_done_btn": "Selesai & Kirim Hasil ke Admin",
    "ui.ai_interview_done_text": "SELESAI",
    "ui.ai_interview_not_started": "Wawancara belum dimulai \u2014 jawab dulu beberapa pertanyaan ya",
    "ui.ai_interview_sent": "Hasil wawancara terkirim ke admin \u2705",
    "ui.ai_interview_summarizing": "\ud83d\udd0d Jeklin merangkum hasil wawancara\u2026",
    "ui.catatan_ph": "Catatan bebas: dicicil, refund bila kaisha batal, training wajib, dll",
    "ui.confirm_offer_n": "Kirim tawaran WA ke {n} kandidat ini?",
    "ui.custom_item_label": "Item custom",
    "ui.custom_item_ph": "Item custom…",
    "ui.delete_stage": "Hapus tahapan",
    "ui.edu_diploma": "Diploma (D3/D4)",
    "ui.edu_none": "Tanpa syarat pendidikan",
    "ui.edu_s1": "S1",
    "ui.edu_sma": "SMA/SMK",
    "ui.empty_rincian": "Belum ada rincian.",
    "ui.experience_skills": "PENGALAMAN / KEAHLIAN / SIM",
    "ui.found_n": "Kandidat ditemukan: {n}",
    "ui.gender_all": "Semua Gender",
    "ui.interview_sim": "Simulator 面接 (Mentsetsu)",
    "ui.iv_err_disconnect": "Koneksi terputus. Silakan kirim ulang jawabanmu.",
    "ui.iv_err_summarize": "⚠️ Gagal merangkum hasil: {e}",
    // Cadangan saat server tidak mengirim pesan galat sama sekali. Sebelumnya
    // literal `'AI sibuk'` di `InterviewSimulatorModal.tsx:243`, jadi pengguna JP
    // membaca bahasa Indonesia — dan `i18n.keys.test.ts` tidak bisa melihatnya
    // karena ia memang BUKAN kunci.
    "ui.iv_ai_busy": "AI sibuk",
    "ui.iv_greet_fallback": "Konnichiwa **{name}**-san! Saya Jeklin-sensei.\nKetik jawabanmu untuk memulai latihan wawancara ya!",
    "ui.iv_res_bio_fields": "🧬 Data biodata terekam: {n} field",
    "ui.iv_res_rekom": "💡 Rekomendasi: ",
    "ui.iv_res_sent_fail": "⚠️ Gagal kirim hasil ke admin.",
    "ui.iv_res_sent_ok": "✅ Hasil terkirim ke admin — siap di-update ke biodata.",
    "ui.iv_res_skor": "⭐ Skor: ",
    "ui.iv_res_title": "📊 Hasil Wawancara",
    "ui.iv_send": "Kirim",
    "ui.iv_typing": "Sensei sedang mengetik evaluasi…",
    "ui.kw_ph": "Cth: pengalaman Jepang, caregiver…",
    "ui.latest_photo": "PAS PHOTO TERBARU (JPG/PNG)",
    "ui.master_update_hint": "Perbarui data Anda di bawah ini agar perusahaan tertarik. Lebih cepat dan mudah!",
    "ui.match_hint": "Atur kriteria di atas lalu klik Mulai Pencarian Spesifik.",
    "ui.max_weight": "BERAT (MAKSIMAL)",
    "ui.min_education": "PENDIDIKAN MINIMAL",
    "ui.min_height": "TINGGI (MINIMAL)",
    "ui.no_match": "Tidak ada kandidat yang memenuhi kriteria spesifik ini. Coba longgarkan rentang usia / fisiknya.",
    "ui.offer_msg_template": "Halo {nama} 👋\n\nBerdasarkan pencocokan data di sistem ASJ, ada *loker baru* yang cocok untuk Anda!\n\nKode loker: *{job_code}*\n\nJika berminat, silakan login ke dashboard dan segera daftar:\n🔗 {link_grup}\n\nSemangat! 🇯🇵",
    "ui.open_rincian_editor": "Buka Editor Rincian",
    "ui.preview_detail": "PRATINJAU (yang akan tampil di popup Detail)",
    "ui.remove_fav": "Hapus dari koleksi favorit",
    "ui.require_jft": "Wajib JFT/JLPT",
    "ui.require_ssw": "Wajib SSW",
    "ui.rincian_biaya": "Rincian Biaya & Tahapan",
    "ui.rincian_builder_hint": "Klik pilihan yang mau dipakai, isi tahapan & catatan. Hasilnya otomatis tampil lengkap di popup Detail loker publik.",
    "ui.save_cv_mini": "Simpan Profil",
    "ui.save_rincian": "SIMPAN RINCIAN",
    "ui.save_share": "Simpan Dokumen",
    "ui.search_criteria": "KRITERIA PENCARIAN KANDIDAT",
    "ui.send_offer_all": "Kirim Tawaran ke Semua Kandidat",
    "ui.share_card_hint": "Pilih berkas yang tampil di share view — menyesuaikan permintaan TSK. Centang \"Semua file folder\" utk ikut menampilkan SIM/KTP/ijazah dll.",
    "ui.share_copy_link": "Copas Link",
    "ui.share_doc_akte": "AKTE",
    "ui.share_doc_all": "Semua file folder (SIM dll)",
    "ui.share_doc_cv": "CV",
    "ui.share_doc_ijazah": "IJAZAH",
    "ui.share_doc_jft": "Sertif JFT",
    "ui.share_doc_kk": "KK",
    "ui.share_doc_ktp": "KTP",
    "ui.share_doc_sim_a": "SIM A",
    "ui.share_doc_ssw": "Sertif SSW",
    "ui.share_preview_btn": "Preview Share View",
    "ui.share_preview_close": "Tutup",
    "ui.share_preview_hint": "Tampilan TSK (share view) loker ini — tanpa menutup modal.",
    "ui.sifting_db": "MENYISIR DATABASE…",
    "ui.stage_amount_label": "Nominal tahapan",
    "ui.stage_example": "Contoh: TTD KONTRAK : 6 JT — otomatis jadi langkah 1, 2, 3…",
    "ui.stage_name_label": "Nama tahapan",
    "ui.stage_name_ph": "Nama tahapan (mis. TTD KONTRAK)",
    "ui.star_hint": "Bintang ☆ = simpan item ke koleksi favorit (tersimpan di database, tinggal pakai di loker berikutnya). Bintang ★ = sudah tersimpan, klik untuk hapus dari koleksi.",
    "ui.start_specific_search": "Mulai Pencarian Spesifik",
    "ui.summary_empty": "Klik untuk isi rincian biaya",
    "ui.target_job": "Loker Tujuan:",
    "ui.toast_copy_text_failed": "Gagal menyalin teks",
    "ui.toast_cvmini_updated": "Profil Berhasil Diperbarui!",
    "ui.toast_fav_added": "Favorit ditambahkan!",
    "ui.toast_fav_remove_failed": "Gagal hapus favorit.",
    "ui.toast_fav_save_failed": "Gagal simpan favorit.",
    "ui.toast_feature_locked": "Fitur ini eksklusif untuk Siswa ASJ (VIP / Kelas LPK). Hubungi Admin untuk akses.",
    "ui.toast_job_created": "Loker berhasil ditambahkan!",
    "ui.toast_job_updated": "Loker berhasil diperbarui!",
    "ui.toast_session_invalid_relogin": "Sesi tidak valid, harap login ulang.",
    "ui.toast_share_saved": "Konfigurasi share tersimpan!",
    "ui.toast_config_saved": "Pengaturan tersimpan!",
    "ui.toast_announcement_saved": "Pengumuman tersimpan!",
    "ui.toast_schedule_saved": "Jadwal tersimpan!",
    "ui.toast_schedule_deleted": "Jadwal dihapus!",
    "ui.toast_template_deleted": "Template dihapus!",
    "ui.confirm_delete_schedule": "Hapus jadwal ini?",
    "ui.total_cost": "TOTAL BIAYA JOB",
    "ui.total_cost_ph": "Contoh: 25 JT",
    "ui.update_cv_template": "UPDATE TEMPLATE CV (Biarkan kosong jika tidak ganti)",
    "ui.update_pamflet": "UPDATE PAMFLET (Biarkan kosong jika tidak ganti)",
    "ui.upload_job": "UNGGAH DATA LOKER BARU",
    "ui.uploading_job": "MENGUNGGAH…",
    "ui.years_short": "th",
    "ui.your_schedule": "Jadwalmu",
    "ui.interview_practice": "Latihan Interview",
    "ui.esign_naitei": "E-Sign & Naitei",
    "ui.info_lain": "Info Lainnya",
    "ui.payment_stage": "Tahap Pembayaran",
    "ui.open_link": "Buka Link / Gabung Grup",
    "ui.not_applied_general": "Belum Lamar (Umum)",
    "ui.modal_edit_job_title": "Edit Detail Loker",
    "ui.pilih_loker": "Pilih Loker:",
    "ui.admin_eval_msg": "Pesan / Evaluasi Admin:",
    "ui.toast_data_not_found": "Data tidak ditemukan!",
    "ui.profile_silver_next": "Silver Crown! Selesaikan Master Profile",
    "ui.save_publish": "Simpan & Publish",
    "ui.wa": "WA",
    "ui.invite_class_title": "Undangan Grup WhatsApp Kelas",
    "ui.invite_class_desc": "Tempel daftar orang tua/wali (Nama|WA), isi link grup & jeda, lalu kirim. Pesan berisi link undangan dikirim satu per satu via Fonnte.",
    "ui.paste_list_label": "DAFTAR ORANG TUA/WALI (Nama|WA)",
    "ui.paste_list_placeholder": "Nama Orang Tua/Wali|628xxxxxxxxxx",
    "ui.paste_list_hint": "1 baris per orang tua. Format:",
    "ui.paste_list_hint2": "(bisa dari Excel/WA; 0xx/8xx otomatis jadi 62xx).",
    "ui.group_link_label": "LINK GRUP WHATSAPP",
    "ui.interval_label": "JEDA ANTAR PESAN (DETIK)",
    "ui.message_label": "TEMPLATE PESAN",
    "ui.message_hint": "Placeholder:",
    "ui.message_hint2": "= nama siswa,",
    "ui.message_hint3": "= link grup di atas.",
    "ui.message_preview": "PRATINJAU PESAN PERTAMA",
    "ui.list_preview_n": "{n} orang terbaca",
    "ui.variant_count_n": "{n} varian pesan (bergiliran)",
    "ui.start_send_invite": "Mulai Kirim Undangan",
    "ui.start_invite": "Mulai Kirim Undangan",
    "ui.sending": "Mengirim...",
    "ui.waiting_result": "Menunggu hasil pengiriman...",
    "ui.group_link_placeholder": "https://chat.whatsapp.com/...",
    "ui.toast_invites_queued": "Berhasil mengantrekan {n} undangan (job {id}). Pengiriman diproses bertahap dan hasil akan muncul otomatis.",
    "ui.toast_invalid_rows_n": "{n} baris tidak valid (format Nama|628xxx) — dikeluarkan.",
    "ui.toast_no_valid_wa": "Tidak ada nomor WA valid.",
    "ui.toast_confirm_send_n": "Kirim undangan ke {n} orang tua/wali?",
    "ui.toast_invite_send_failed": "Gagal mengirim undangan: ",
    "ui.toast_invites_done_n": "Selesai! Berhasil memproses {n} undangan.",
    "ui.toast_group_link_required": "Link Grup wajib diisi!",
    "ui.toast_msg_empty": "Pesan tidak boleh kosong!",
    "ui.toast_eval_note_saved": "Catatan evaluasi tersimpan!",
    "ui.toast_conn_failed": "Koneksi gagal: ",
    "ui.toast_network_error": "Jaringan Error",
    "ui.toast_cand_saved": "Kandidat tersimpan! ",
    "ui.toast_cand_removed_job": "Kandidat berhasil dikeluarkan dari Job",
    "ui.toast_offer_sent_n": "Berhasil menawarkan pekerjaan ke {n} Kandidat!",
    "ui.toast_offer_send_failed": "Gagal mengirim tawaran: ",
    "ui.toast_no_cand_in_job": "Tidak ada kandidat di Job ini.",
    "ui.toast_no_cand_offer": "Tidak ada kandidat untuk ditawari",
    "ui.toast_cand_not_found": "Data kandidat tidak ditemukan",
    "ui.toast_tsk_copied": "Teks TSK disalin ke clipboard!",
    "ui.toast_csv_downloaded": "{n} kandidat diunduh ke CSV.",
    "ui.toast_excel_downloaded": "{n} kandidat diunduh ke Excel.",
    // Hapus massal Mail Inbox (#15) — teks persis legacy (`cloudinary.js`).
    "ui.delete_mail": "Hapus lamaran",
    "ui.delete_selected_mail": "Hapus Terpilih",
    "ui.select_mail_first": "Pilih dulu baris yang mau dihapus.",
    "ui.confirm_delete_mail": "Hapus data lamaran ini secara permanen?",
    "ui.confirm_delete_mail_selected": "Hapus {n} lamaran terpilih? Data kandidat & master TIDAK ikut terhapus.",
    "ui.toast_mail_deleted_n": "{n} lamaran terpilih berhasil dihapus.",
    // Composer alasan penolakan (#12) — teks persis legacy (`i18n/locales/id/ui.js`).
    "ui.reject_app": "Reject Lamaran",
    "ui.reject_reason_hint": "Tulis alasan penolakan. Pesan ini akan muncul di Dashboard Kandidat.",
    "ui.reject_reason_ph": "Contoh: Dokumen KTP tidak terbaca. Mohon unggah ulang.",
    "ui.set_fail": "Set status GAGAL",
    "ui.toast_rejected_n": "Lamaran {n} ditolak. Alasan sudah dikirim ke kandidat.",
    "ui.toast_monthly_report": "Laporan Bulanan",
    "ui.toast_sync3_success": "Profil kandidat berhasil disimpan!",
    "ui.berkas_center": "Pusat Pemberkasan",
    "ui.berkas_progress": "Progres Pemberkasan",
    "ui.candidate_label": "Kandidat:",
    "ui.stage1_short": "Pemberkasan Tahap 1 (LoLos User)",
    "ui.stage1_desc": "Silakan unggah dokumen di bawah ini.",
    "ui.stage2_short": "Pemberkasan Tahap 2 (Visa & E-ID)",
    "ui.stage2_desc": "Mohon unggah dokumen hasil scan PDF asli.",
    "ui.cand_docs_supabase": "Dokumen Pelamar (Supabase)",
    "ui.doc_preview": "Pratinjau Dokumen",
    "ui.upload": "UPLOAD",
    "ui.done_save": "Selesai (Simpan)",
    "ui.doc_preview_title": "Preview Dokumen",
    "ui.preview_unavailable": "Tidak bisa dipratinjau",
    "ui.preview_loading": "Memuat pratinjau...",
    /* Tombol thumbnail di baris unggahan (/ai-cv): membuka pratinjau berkas
       yang sudah dipilih ATAU yang sudah tersimpan, di dalam app. */
    "ui.preview": "Lihat",
    "ui.download_qr": "DOWNLOAD GAMBAR QR",
    "ui.toast_pick_file_first": "Pilih file dulu sebelum upload.",
    "ui.toast_pick_min_one": "Silakan pilih minimal 1 file.",
    // Guard ekstensi pemberkasan (#10 parity legacy cekEkstensiFile) — teks
    // persis legacy (`i18n/locales/id/ui.js`).
    "ui.toast_file_ext_bad": "{nama} format tidak diizinkan. Gunakan PDF, gambar (JPG/PNG/WebP), Excel, Word, atau PPT.",
    "ui.toast_file_too_big": "{nama} terlalu besar (maks {mb} MB) — base64 +30% melewati limit server.",
    "ui.toast_uploaded_n": "Berhasil mengunggah {n} dokumen!",
    "ui.toast_docs_exclaim": " dokumen!",
    "ui.toast_upload_failed": "Gagal mengunggah file: ",
    "ui.toast_upload_storage_ok": "terupload ke Storage ✓",
    "ui.uploading_short": "Mengupload...",
    "ui.uploading_files": "Mengunggah {n} File...",
    "ui.uploading_server": "MENGUNGGAH KE SERVER...",
    "ui.berkas_tersimpan": "Berkas Sudah Tersimpan",
    "ui.upload_berkas_tahap_1": "Upload Berkas Tahap 1",
    "ui.upload_berkas_tahap_2": "Upload Berkas Tahap 2",
    "ui.form_other_docs": "UPLOAD DOKUMEN LAINNYA (Opsional)",
    "ui.form_other_docs_type": "JENIS DOKUMEN",
    "ui.form_other_docs_file": "FILE (PDF/Gambar)",
    "ui.add_doc": "Tambah Dokumen",
    "ui.remove_doc": "Hapus Baris",
    "candidate.biodata_title": "FORM BIODATA KTKLN & VISA",
    "candidate.biodata_desc": "Mohon isi sesuai KTP, JFT, SSW & Paspor.",
    "candidate.bio_personal": "DATA PRIBADI",
    "candidate.bio_email": "EMAIL AKTIF",
    "candidate.bio_pob": "TEMPAT LAHIR",
    "candidate.form_dob": "TANGGAL LAHIR",
    "candidate.bio_address": "ALAMAT LENGKAP KTP",
    "candidate.bio_father": "NAMA AYAH",
    "candidate.bio_father_dob": "TTL AYAH",
    "candidate.bio_mother": "NAMA IBU KANDUNG",
    "candidate.bio_mother_dob": "TTL IBU",
    "candidate.bio_passport": "PASPORT & COE",
    "candidate.bio_pass_num": "NO. PASPORT",
    "candidate.bio_coe_num": "NO. COE",
    "candidate.bio_pass_issue": "TGL TERBIT PASPORT",
    "candidate.bio_pass_exp": "TGL EXPIRED PASPORT",
    "candidate.bio_comp_name": "NAMA PERUSAHAAN",
    "candidate.bio_shacou": "NAMA SHACOU",
    "candidate.bio_comp_web": "WEBSITE",
    "candidate.bio_comp_address": "ALAMAT PERUSAHAAN",
    "ui.family_data": "DATA KELUARGA",
    "ui.company_data": "DATA PERUSAHAAN",
    "ui.company_phone": "TELP PERUSAHAAN",
    "ui.passport_city": "KOTA TERBIT PASPORT",
    "ui.saving": "Menyimpan...",
    "ui.uploading": "Mengunggah...",
    "ui.save_biodata": "Simpan Biodata",
    "ui.toast_biodata_saved": "Biodata berhasil disimpan!",
    "ui.toast_failed_prefix": "Gagal: ",
    "ui.toast_network_error_prefix": "Gagal terhubung: ",
    "ui.toast_target_invalid": "Target tidak valid.",
    "ui.uploaded_view": "\u2713 Lihat",
    "ui.not_yet": "Belum",
    "ui.upload_locked": "Upload berkas belum terbuka untuk tahapan Anda saat ini. Silakan hubungi admin.",
    "candidate.form_kk": "1. KK (Scan PDF)",
    "candidate.form_akte": "2. AKTE (Scan PDF)",
    "candidate.form_sd": "3. IJAZAH SD (Scan PDF)",
    "candidate.form_smp": "4. IJAZAH SMP (Scan PDF)",
    "candidate.form_sma": "5. IJAZAH SMA (Scan PDF)",
    "candidate.form_univ": "6. IJAZAH UNIVERSITAS (Scan PDF)",
    "candidate.form_passport": "7. PASPORT (Scan PDF)",
    "candidate.form_mcu": "8. MCU / KESEHATAN (Scan PDF)",
    "candidate.form_contract": "9. KONTRAK KERJA (Scan PDF)",
    "candidate.form_cert_japan": "10. CERTIFICATE JAPAN (Ex Japan)",
    "candidate.form_ktp": "11. KTP DEPAN BELAKANG (PDF)",
    "candidate.form_photo": "12. PAS FOTO STUDIO (JPG)",
    "candidate.form_parent_permit": "1. SURAT IJIN ORTU",
    "candidate.form_cpmi": "2. PERNYATAAN CPMI",
    "candidate.form_marital": "3. STATUS PERKAWINAN",
    "candidate.form_health_cert": "4. SURAT SEHAT PUSKESMAS",
    "candidate.form_bpjs": "5. BPJS KETENAGAKERJAAN",
    "candidate.form_psikotes": "6. HASIL PSIKOTES",
    "ui.doc4_health": "4. SEHAT PUSKESMAS",
    "ui.doc7_mcu": "7. MCU (Scan PDF)",
    "ui.doc8_contract": "8. KONTRAK KERJA (PDF)",
    "ui.doc9_cert_japan": "9. CERTIFICATE JAPAN",
    "ui.doc10_ktp": "10. KTP (PDF)",
    "ui.toast_save_failed": "Gagal simpan: ",
    "dash.status": "Status Tahapan",
    "toast.session_expired": "Sesi expired. Silakan login kembali.",
    "toast.session_invalid": "Sesi tidak valid. Silakan login kembali.",
    "toast.network_error": "Gagal terhubung ke server.",
    "toast.saved": "Data berhasil disimpan!",
    "ai_cv.translate_filled": "Terisi di form — tekan Simpan untuk menyimpan ke database.",
    "toast.submitted": "Data berhasil dikirim!",
    "toast.deleted": "Data berhasil dihapus.",
    "toast.login_success": "Login berhasil!",
    "toast.logout_success": "Logout berhasil.",
    "toast.validation_error": "Mohon lengkapi field yang benar.",
    "toast.upload_success": "File berhasil diupload!",
    "toast.upload_failed": "Gagal upload file. Coba lagi.",
    "toast.uploading": "Mengunggah...",
    "toast.upload_revise_success": "File revisi berhasil diupload!",
    "toast.upload_revise_failed": "Gagal upload revisi",
    "toast.db_unconfigured": "Supabase belum dikonfigurasi",
    "toast.feature_locked": "Fitur terkunci untuk akun ini.",
    "toast.copy_success": "Berhasil disalin!",
    "toast.fetch_failed": "Gagal memuat data. Tekan Muat Ulang.",
    "error.wa_invalid": "Nomor WA tidak valid",
    "error.email_invalid": "Format email tidak valid",
    "error.password_short": "Password minimal 4 karakter",
    "error.password_space": "Password tidak boleh spasi",
    "error.name_short": "Nama minimal 2 karakter",
    "error.gender_required": "Pilih jenis kelamin",
    "error.age_range": "Usia harus 16-50 tahun",
    "error.height_range": "Tinggi harus 130-220 cm",
    "error.weight_range": "Berat harus 35-150 kg",
    "error.address_short": "Alamat minimal 5 karakter",
    "error.required": "Field ini wajib diisi",
        "button.detail": "Detail",
    "button.more": "Muat Lebih Banyak",
    "button.apply": "Lamar Sekarang",
    "table.code": "Kode Job",
    "table.job": "Nama Pekerjaan",
    "table.status": "Status",
    "table.req": "Persyaratan & Ket.",
    "table.action": "Aksi Pelamar",
    "table.tsk": "TSK",
    "table.field_location": "Lokasi",
    "table.candidate_count": "Pelamar",
    "table.stage_status": "Tahapan",
    "table.action_db": "Aksi DB",
    "table.admin_action": "Aksi Admin",
    "table.delete": "Hapus",
    "table.job_code": "Kode Job",
    "table.candidate_id": "ID Kandidat",
    "table.upload_date": "Tanggal",
    "admin.view_full": "Tampilan Lengkap",
    "admin.view_simple": "Tampilan Sederhana",
    "admin.refresh_mail": "Refresh MAIL",
    "admin.mail_hint": "Lamaran = perlu keputusan (Setujui / Review / Tolak). Biodata = cukup ditandai terbaca. Keranjang yang angkanya 0 memang kosong.",
    "admin.mail_kind": "Jenis baris",
    "admin.mail_kind_lamaran": "Lamaran",
    "admin.mail_kind_biodata": "Biodata",
    "admin.input_manual": "Input Manual",
    "admin.export_csv": "Export CSV",
    "admin.export_excel": "Export Excel",
    "admin.filter": "Filter:",
    "admin.catatan_admin": "Catatan Admin",
    "admin.upload_format_cv": "UPLOAD FORMAT CV/EXCEL (Opsional)",
    "admin.upload_pamflet": "UPLOAD PAMFLET (Opsional)",
    "admin.syarat_dokumen": "SYARAT UPLOAD DOKUMEN",
    "admin.keterangan_publik": "KETERANGAN PUBLIK (Opsional)",
    "ui.jobs_suffix": "loker",
    "login.title_kandidat": "Login Pelamar",
    "ai_cv.verify_account": "Verifikasi Akun Kandidat",
    "ai_cv.login_required_desc": "Login diperlukan untuk chat & menyimpan CV — data CV yang sudah diisi tidak akan hilang.",
    "ai_cv.hrd_tagline": "HRD ASJ (Boss's Daughter)",
    "ai_cv.loading_draft": "Memuat CV kandidat\u2026",
    "siswa.session_admin_only": "Sesi tidak valid (khusus admin)",
    "siswa.login_admin_hint": "Login sebagai admin untuk melihat daftar siswa terdaftar.",
    "siswa.load_failed": "Gagal memuat data",
    "siswa.gender_unfilled": "Gender belum diisi",
    "siswa.title_registered": "Daftar Siswa Terdaftar",
    "table.full_name": "Nama Lengkap",
    "table.job_applied": "Job Dilamar",
    "table.stage_and_status": "Tahapan & Status",
    "table.admin_notes": "Catatan Admin",
    "table.doc_folder": "Folder Berkas",
    "table.action_review": "Aksi (Review)",
    "table.gender": "JK",
    "table.address": "Alamat",
    "admin.candidate_database": "Biodata Kandidat",
    "admin.loading_candidates": "Memuat biodata...",
    "admin.no_candidates": "Belum ada pelamar.",
    "admin.id_kandidat_kosong": "Nomor kandidat (ASJ) belum terisi — yang tampil adalah id baris. Jalankan migrasi 060.",
    "admin.of": "dari",
    "admin.candidates": "kandidat",
    "admin.title_input_loker": "Form Input Loker Baru",
    "admin.internal_db_info": "Info DB Internal",
    "admin.tsk_pengurus": "TSK PENGURUS",
    "admin.tahapan_internal": "TAHAPAN INTERNAL",
    "admin.kuota_dibutuhkan": "KUOTA DIBUTUHKAN (Cth: 3 Org)",
    "admin.kategori_bidang": "KATEGORI BIDANG",
    "admin.nama_pekerjaan": "NAMA PEKERJAAN (Judul Loker)",
    "admin.gender_label": "GENDER",
    "admin.penempatan_lokasi": "PENEMPATAN LOKASI (Pilih Checkbox)",
    "admin.syarat_kandidat": "SYARAT KANDIDAT (Pilih Checkbox)",
    "admin.cth_25_jt": "(Cth: 25 JT)",
    "admin.mail_inbox": "Form Mail Inbox",
    "admin.no_mail_found": "Tidak ada mail ditemukan.",
    /* Petunjuk di tabel kosong: baris hasil pembaruan biodata berstatus UPDATE,
       bukan MENUNGGU, jadi tidak muncul di tab default. */
    "admin.mail_update_hint": "Ada {n} pembaruan biodata/dokumen dari kandidat — buka tab Diperbarui untuk melihatnya.",
    "admin.confirm_reject_application": "Tolak lamaran ini?",
    "admin.tab_config_title": "Pengaturan Sistem (Dropdown)",
    "admin.sys_config_desc": "Kelola pilihan dropdown yang akan muncul di formulir (menggantikan Sheet SYS CONFIG).",
    "admin.db_migration_auto": "Migrasi Database (Otomatis)",
    "admin.run_migration": "Jalankan Migrasi",
    "admin.marquee_announcement": "Pengumuman Berjalan (Live)",
    "admin.save_and_publish": "Simpan & Tayangkan",
    "admin.options_suffix": "pilihan",
    "admin.more_suffix": "lainnya",
    "status.waiting": "Menunggu",
    /* Status baris mail yang SUDAH pernah diputuskan (LULUS/GAGAL) lalu
       kandidat memperbarui biodata/dokumennya — perlu ditinjau ulang. */
    "status.updated": "Diperbarui",
    "status.review": "Review",
    "status.pass": "Disetujui",
    "status.fail": "Gagal",
    "status.info": "Info",
    "status.all": "SEMUA",
    "button.view": "Lihat",
    "button.pass": "Setujui",
    "button.review": "Review",
    "button.reject": "Gagal",
    "button.mark_read": "Tandai dibaca",
    "button.back_to_portal": "Kembali ke Portal",
    "master.step_personal": "Data Diri",
    "master.step_medical": "Medis & Wawancara",
    "master.step_history": "Riwayat",
    "master.step_family": "Keluarga",
    "master.step_documents": "Dokumen",
    "form.connected_wa": "Form terhubung ke WA",
    "form.enter_password_desc": "Masukkan password akun kandidat Anda untuk mengisi / memperbarui data.",
    "ui.tab_loker": "Lowongan Loker",
    "ui.tab_layanan": "Program & Layanan ASJ",
    "landing.class_badge": "Dibuka Kelas Baru",
    "landing.class_title": "Penerimaan Siswa Angkatan L",
    "landing.class_subtitle": "Mulai Bulan Januari 2027",
    "landing.class_desc": "Wujudkan mimpimu berkarir di Jepang lewat jalur resmi. Tersedia program Tokutei Ginou (SSW) dan Magang (SO Swasta) dengan kuota eksklusif terbatas 25-30 anak per angkatan agar belajar lebih fokus.",
    "landing.class_dana_title": "Tersedia Dana Talang",
    "landing.class_dana_desc": "Biaya keberangkatan bisa ditalangi TANPA BUNGA / RIBA. Cukup jaminan sertifikat/dokumen yang aman & bisa dicek kapan saja di LPK. Uang kembali full jika ada pembatalan sepihak dari Kaisha Jepang (kecuali MCU).",
    "landing.class_fee_title": "Rincian Biaya",
    "landing.class_fac_title": "Fasilitas Asrama Gratis",
    "landing.class_btn_wa": "Grup WA",
    "landing.class_btn_cek": "Cek Data",
    "landing.class_btn_form": "Form Daftar Siswa",
    "landing.visa_title": "Pengurusan Visa",
    "landing.visa_subtitle": "Tokutei Ginou & Magang",
    "landing.visa_desc": "Menerima pembuatan dokumen dan Visa Jepang (TG & Magang). Melayani proses pemberkasan untuk kandidat di area/domisili Surabaya, Jakarta, dan Medan.",
    "landing.visa_btn": "Konsultasi Visa",
    "landing.exam_title": "Pendaftaran Ujian",
    "landing.exam_subtitle": "JFT Basic & SSW Prometric",
    "landing.exam_desc": "Solusi cepat dapat jadwal ujian! Kami bantu pendaftaran resmi akun Prometric Anda untuk seluruh titik lokasi di Indonesia (Bandung, Jakarta, Surabaya, Bali, dll).",
    "landing.exam_btn": "Booking Jadwal Ujian",
    "landing.maps_title": "Kunjungi LPK Amanah Sakura Japan",
    "landing.maps_btn": "Buka Google Maps",
  "landing.class_fac_kasur": "Kasur",
  "landing.class_fac_wifi": "WiFi",
  "landing.class_fac_dapur": "Dapur",
  "landing.class_fac_cuci": "Cuci",
  "landing.class_fac_motor": "Motor",
  "landing.class_fac_or": "OR",
  // Kartu ini berjudul "Fasilitas Asrama GRATIS", jadi catatan kakinya tidak
  // boleh berbunyi "Biaya Asrama Rp 50.000" — dua pernyataan itu saling
  // membatalkan, dan yang dibaca pengunjung adalah kamus ini, bukan teks di
  // LayananSection.astro. Nilai di bawah = iuran listrik, sama dengan teks
  // statis di komponennya (yang dilihat tanpa JS).
  "landing.class_fac_note": "Hanya iuran listrik Rp 30.000/Bln",
  "landing.visa_list_1": "Proses Cepat & Terpercaya",
  "landing.visa_list_2": "Legal & Resmi sesuai Prosedur",
  "landing.visa_list_3": "Pendampingan Penuh sampai Berangkat",
  "landing.exam_list_1": "Jadwal fleksibel",
  "landing.exam_list_2": "Lokasi seluruh Indonesia",
  "landing.exam_list_3": "Bimbingan persiapan ujian",
  
  // ── Profil perusahaan: hero + pita CTA (landing page L2) ──────────────
  // Namespace `profile` is declared in the NS list of i18n.keys.test.ts, so every
  // key below is validated against BOTH dictionaries. Values are either the
  // verbatim company-profile text or a proposed headline; the ones that are
  // proposals are the only strings on this page an editor may rewrite freely.
  "profile.hero_eyebrow": "PT AMANAH SAKURA JAPAN",
  // Verbatim from the company profile (cover and letterhead). Not a proposal.
  "profile.hero_tagline": "LET'S BUILD OUR FUTURE",
  "profile.hero_title": "Karier ke Jepang, dimulai dari sini.",
  "profile.hero_sub": "LPK pelatihan bahasa & budaya kerja Jepang di Ponorogo. Program, lowongan, dan pendampingan sampai siap berangkat — keberangkatan dijalankan bersama mitra LPK dan PT (SO).",
  "profile.hero_cta_secondary": "Daftar sebagai Pelamar",
  "profile.hero_cta_partner": "Ajukan Kerja Sama",
  "profile.hero_proof_reviews": "ulasan Google",
  "profile.hero_proof_check": "Periksa izin",
  "profile.nav_sections": "Daftar isi",
  "profile.nav_flow": "Alur pendaftaran",
  "profile.nav_services": "Layanan",
  "profile.nav_proof": "Bukti & legalitas",
  "profile.nav_team": "Tim & kredensial",
  "profile.nav_articles": "Artikel",
  "profile.nav_contact": "Kontak",
  "profile.hero_chip_ssw": "SSW",
  "profile.hero_chip_magang": "Magang",
  "profile.hero_chip_penempatan": "Penempatan",
  // The three hero stats. Founded 2023 is from the deed (15 Aug 2023). The other
  // two were "5 sectors" and "4 prefectures" until 2026-10-30, when the owner
  // corrected both: five was the FOUNDING footprint, and placement now covers
  // every field and all 47 prefectures through partner LPKs. `_value` holds the
  // sectors figure as a WORD, because the honest count is not a digit; the
  // prefecture figure is Japan's own count (1 都 + 1 道 + 2 府 + 43 県).
  //
  // BOTH `_value` ENTRIES ARE COPIES OF STRINGS PRINTED ELSEWHERE — the same
  // two figures appear in the Penempatan rows. `companyProfile.test.ts` asserts
  // the copies agree, so editing one to "43" turns the gate red instead of
  // leaving the hero and the table disagreeing.
  // The counts a mockup showed — 500+ candidates, 200+ departures, 50+ partners
  // — are NOT in the document and are deliberately absent;
  // see docs/COMPANY_PROFILE_DATA.md §13.
  "profile.stat_since": "Berdiri sejak",
  "profile.stat_sectors": "Bidang penempatan",
  "profile.stat_sectors_value": "Semua",
  "profile.stat_prefectures": "Prefektur di Jepang",
  "profile.stat_prefectures_value": "47",
  "profile.cta_title": "Siap memulai perjalanan ke Jepang?",
  "profile.cta_sub": "Lihat lowongan yang tersedia atau daftar sebagai pelamar hari ini.",
  "profile.cta_secondary": "Daftar Pelamar",

  // ── Profil perusahaan: section (landing page L3) ──────────────────────
  // Values MUST match the `text` fallback in src/lib/companyProfile.ts verbatim.
  // A mismatch is not a gate failure — it is a visible swap, because
  // translateDataLang() overwrites the server-rendered literal once the language
  // store is read. The two files are the same content in two shapes.
  //
  // `profile.layanan_title` belongs to the `#layanan` section (index.astro:156),
  // which no longer has a tab panel — it is a plain Section whose heading falls
  // back to "Program & Layanan ASJ". MISSING SINCE e9317cf: the key was written
  // at the call site and never added here. The fallback text is the source of the
  // value, so the translated string and the no-JS literal cannot drift apart.
  "profile.layanan_title": "Program & Layanan ASJ",
  "profile.why_title": "Kenapa Jepang?",
  "profile.why_desc": "Tiga alasan yang paling sering disebut kandidat.",
  "profile.why_wage_title": "Gaji",
  "profile.why_wage_body": "Upah minimum 15–25 juta per bulan, berbanding lurus dengan biaya hidup dibanding Indonesia.",
  "profile.why_exp_title": "Pengalaman dan tantangan baru",
  "profile.why_exp_body": "Gaya hidup, budaya, dan kedisiplinan yang berbeda dari Indonesia.",
  "profile.why_season_title": "Kehidupan empat musim",
  "profile.why_season_body": "Musim semi, panas, gugur, dan dingin — Indonesia hanya punya dua.",
  "profile.why_tip": "Tekanan kerja di Jepang lebih besar: pilih pekerjaan sesuai kemampuan yang paling dikuasai, dan galilah bahasa Jepang sedalam mungkin.",
  "profile.prog_title": "Program ASJ",
  "profile.prog_desc": "Dua jalur resmi ke Jepang, plus pelatihan bahasanya.",
  "profile.prog_magang_title": "Magang",
  "profile.prog_magang_body": "Pendampingan dari pendaftaran sampai keberangkatan.",
  "profile.prog_tg_title": "Tokutei Ginou",
  "profile.prog_tg_body": "Perawat Lansia (Kaigo), Pengolahan Makanan, Restoran, Pertanian, Peternakan.",
  "profile.prog_bahasa_title": "Bahasa Jepang",
  "profile.prog_bahasa_body": "Pelatihan bahasa, keterampilan, dan pengenalan budaya Jepang.",
  "profile.prog_price_label": "Biaya program",
  "profile.prog_payment": "Bisa dicicil, dan tersedia dana talang untuk biaya keberangkatan.",
  "profile.prog_includes_title": "Sudah termasuk",
  "profile.prog_inc_module": "Modul Pembelajaran & Kamus",
  "profile.prog_inc_uniform": "Seragam Lembaga",
  "profile.prog_inc_dorm": "Asrama",
  "profile.prog_inc_exam": "Ujian JFT & SSW masing-masing 1 kali",
  "profile.step_title": "Bagaimana Prosesnya?",
  "profile.step_desc": "Enam langkah dari pendaftaran sampai berangkat.",
  "profile.step_reg_title": "Registration",
  "profile.step_reg_body": "Pemeriksaan kesehatan, dokumen, dan mengisi form pendaftaran.",
  "profile.step_train_title": "Training & Education",
  "profile.step_train_body": "Pelatihan bahasa Jepang, keterampilan, dan pengenalan budaya Jepang.",
  "profile.step_interview_title": "Interview",
  "profile.step_interview_body": "Wawancara kerja dengan perusahaan Jepang.",
  "profile.step_doc_title": "Employment Document",
  "profile.step_doc_body": "Kepengurusan berkas di Indonesia.",
  "profile.step_prep_title": "Document Preparing",
  "profile.step_prep_body": "Pemeriksaan kesehatan (MCU) dan tanda tangan kontrak kerja, lalu kepengurusan berkas imigrasi Jepang (COE).",
  "profile.step_go_title": "GO TO JAPAN",
  "profile.step_go_body": "Pengurusan paspor, visa, dan EKTLN di Indonesia.",
  // Coda band "Satu Jalan" (StoryFilm.tsx). Bukan langkah ketujuh: ia menutup
  // film dengan mengembalikan frame pertama, seperti siklus di referensi.
  "profile.loop_title": "Dan peserta berikutnya mulai dari sini.",
  "profile.loop_body": "Enam langkah yang sama, untuk setiap orang: dari formulir di Ponorogo sampai tiba di Jepang, lalu kembali ke awal.",
  "profile.req_title": "Persyaratan & Dokumen",
  "profile.req_desc": "Pastikan semuanya siap sebelum mendaftar.",
  "profile.req_general_title": "Syarat umum",
  "profile.req_age": "Pria/wanita, umur 18–28 tahun",
  "profile.req_edu": "Pendidikan minimal SMA/SMK sederajat",
  "profile.req_marital": "Belum atau sudah menikah",
  "profile.req_body": "Tinggi badan minimal pria 160 cm, berat badan 50 kg",
  "profile.req_health": "Sehat jasmani dan rohani",
  "profile.req_tattoo": "Tidak bertato dan bertindik",
  "profile.req_vision": "Tidak buta warna dan bebas TBC",
  "profile.req_docs_title": "Berkas yang disiapkan",
  "profile.doc_form": "Mengisi form yang sudah disediakan",
  "profile.doc_consent": "Surat izin orang tua",
  "profile.doc_ktp": "Scan/foto copy KTP",
  "profile.doc_birth": "Scan/foto copy akta lahir",
  "profile.doc_kk": "Scan/foto copy Kartu Keluarga",
  "profile.doc_diploma": "Scan/foto copy ijazah (SD/MI, SMP/MTS, SMA/SMK)",
  "profile.doc_photo": "Pas foto 3×4 sebanyak 2 lembar",
  "profile.vision_title": "Visi & Misi",
  "profile.vision_heading": "Visi",
  "profile.vision_body": "Menjadikan PT AMANAH SAKURA JAPAN sebagai lembaga pendidikan yang profesional dan berkualitas yang dapat menghasilkan sumber daya manusia yang mampu berkompetisi di era global serta mampu menjawab tantangan sesuai dengan perkembangan ilmu pengetahuan dan teknologi melalui pengembangan pembelajaran Bahasa asing.",
  "profile.mission_heading": "Misi",
  "profile.mission_1": "Menyelenggarakan program pendidikan dan pelatihan bahasa Jepang secara profesional",
  "profile.mission_2": "Mencetak sumber daya manusia yang terampil dan profesional",
  "profile.mission_3": "Membangun kerja sama dengan dunia usaha dan industri di dalam dan luar negeri",
  "profile.mission_4": "Membuka peluang bekerja di luar negeri agar terciptanya lapangan pekerjaan",
  "profile.legal_title": "Legalitas & Izin Resmi",
  "profile.legal_desc": "Badan hukum dan nomor pendaftaran yang bisa diperiksa.",
  "profile.legal_form": "Badan hukum",
  "profile.legal_sk": "SK Kemenkumham",
  "profile.legal_deed": "Akta Notaris",
  "profile.legal_regno": "Nomor pendaftaran",
  "profile.legal_register": "Daftar Perseroan",
  "profile.legal_seat": "Kedudukan",
  // The LEGAL_FACTS values that are not identifiers — see the note on
  // LEGAL_FACTS in companyProfile.ts for why exactly these three and not the
  // other three. A legal description, a date with a month name, and a place.
  "profile.legal_form_value": "Perseroan Terbatas (PT), Swasta Nasional",
  "profile.legal_deed_value": "Nomor 09, 15 Agustus 2023 — Notaris Setya Budhi, S.H.",
  "profile.legal_seat_value": "Kabupaten Ponorogo, Jawa Timur",
  "profile.contact_located_value": "Kabupaten Ponorogo, Jawa Timur",

  // Alamat jalan. Nilai `id` di sini adalah ALAMAT RESMI (yang ditulis di amplop);
  // versi JP di kamus jp hanyalah bantuan baca. Lihat komentar CONTACT_ADDRESS
  // di companyProfile.ts — alamat adalah NAME, bukan identifier, jadi ia ikut
  // diterjemahkan; sedangkan email dan nomor telepon tidak.
  "profile.contact_address_value": "Jl. Kyai Ageng Musakaf, Rw 03 Rt 03, Dukuh Ngujung, Desa Gandu Kepuh, Kec. Sukorejo, Kab. Ponorogo, Jawa Timur",
  // Jam operasional — dijawab pemilik 2026-09-30 (COMPANY_PROFILE_DATA.md P-4).
  // Dua kunci terpisah: yang satu JAM BUKA, yang lain apa yang terjadi DI LUAR
  // jam itu. Digabung jadi satu kalimat akan mengubur "slow respon", padahal
  // itulah yang perlu dipahami penelepon SEBELUM ia menelepon.
  "profile.contact_hours": "Jam Operasional",
  "profile.contact_hours_value": "Senin – Sabtu, 08.00 – 16.00 WIB",
  "profile.contact_hours_note": "Tanggal merah / hari libur, dan di luar jam kerja: respons lebih lambat.",
  "profile.fac_title": "Fasilitas & Dukungan",
  "profile.fac_desc": "Yang kandidat dapatkan selama pelatihan.",
  "profile.fac_class_title": "Kelas Bahasa Jepang",
  "profile.fac_class_body": "Kelas tatap muka dengan pengajar bersertifikat JLPT N1.",
  "profile.fac_office_title": "Ruang Kantor",
  "profile.fac_office_body": "Kantor operasional di Ponorogo, Jawa Timur.",
  "profile.fac_guest_title": "Ruang Tamu",
  "profile.fac_guest_body": "Ruang penerimaan untuk wali dan calon peserta.",
  "profile.fac_dorm_title": "Asrama",
  "profile.fac_dorm_body": "Kasur, WiFi, dapur, tempat cuci, dan kendaraan operasional.",
  "profile.fac_uniform_title": "Seragam & Modul",
  "profile.fac_uniform_body": "Seragam lembaga serta modul pembelajaran dan kamus.",
  "profile.fac_exam_title": "Ujian JFT & SSW",
  "profile.fac_exam_body": "Masing-masing satu kali ujian, termasuk dalam biaya program.",
  "profile.place_sectors": "Bidang penempatan",
  "profile.place_sectors_all": "Seluruh bidang — Tokutei Ginou dan magang",
  "profile.place_prefectures": "Prefektur tujuan",
  // The numeral is a CHECKED COPY of `profile.stat_prefectures_value` (the hero
  // tile's entry) — a dictionary string cannot interpolate a constant, and
  // `companyProfile.test.ts` asserts both copies carry the same digits.
  "profile.place_prefectures_all": "Seluruh 47 prefektur di Jepang",
  "profile.place_food": "Pengolahan Makanan",
  "profile.place_farm": "Pertanian",
  "profile.place_livestock": "Peternakan",
  "profile.place_care": "Kaigo (perawatan lansia)",
  "profile.place_foodservice": "Restoran & jasa boga",
  "profile.place_construction": "Konstruksi & manufaktur (magang)",
  // The VALUES of the placement rows. These were hardcoded romanised strings
  // until 2026-09-27 — see the `Fact.value` note in companyProfile.ts. A
  // prefecture is a name, so it localises; the middle dot separates two
  // prefectures and is the same glyph in both languages.
  //
  // 2026-10-30: these rows are EVIDENCE, not the whole list — the section
  // opens with the coverage rows above. The comment that used to sit here said
  // the list was "what the profile contains", which was the framing the owner
  // corrected.
  //
  // 2026-11-10: refreshed from the placement register (`JOB MACHING.xlsx`),
  // which is why three rows became six and four prefectures became 26. The
  // order is north to south, NOT by volume — see the note in companyProfile.ts.
  // Every name here is also in `PLACEMENT_PREFECTURES`, and the test compares
  // the two.
  "profile.place_food_area": "Hokkaido · Ibaraki · Tochigi · Saitama · Chiba · Tokyo · Kanagawa · Niigata · Kyoto · Aichi · Ehime · Fukuoka · Nagasaki · Kumamoto · Oita · Miyazaki · Kagoshima",
  "profile.place_farm_area": "Ibaraki · Gunma · Nagano · Fukuoka · Nagasaki · Kumamoto · Kagoshima · Okinawa",
  "profile.place_livestock_area": "Hokkaido · Tochigi · Chiba · Niigata · Fukuoka · Oita · Kagoshima · Okinawa",
  "profile.place_care_area": "Hokkaido · Fukushima · Ibaraki · Saitama · Tokyo · Kanagawa · Shizuoka · Aichi · Osaka · Hyogo · Hiroshima · Nagasaki · Oita",
  "profile.place_foodservice_area": "Tokyo · Okayama · Hiroshima · Nagasaki · Oita · Miyazaki · Okinawa",
  "profile.place_construction_area": "Chiba · Nagasaki",
  // The price. `juta` is a word and the reader may not parse it, so only the
  // LABEL being translated (as it was) left the number unreadable.
  "profile.prog_price": "6 JUTA",

  // ── Penempatan Kami (R4, halaman 13 & 14) ─────────────────────────────
  // The mockup filled this slot with TESTIMONIALS. The company profile
  // contains none, so it shows what it DOES contain and can be checked:
  // the dated interview banners. Replacing invented quotes with provable
  // evidence is the trade the spec asks for (docs/LANDING_PAGE_SPEC.md §4).
  //
  // CORRECTED 2026-10-30: the desc used to say "bidang dan prefektur yang
  // tercatat pada dokumen perusahaan", which presented the DOCUMENT'S four
  // prefectures as the company's coverage. The owner corrected the coverage
  // (all fields, all 47 prefectures, through partner LPKs), so the desc now
  // states the coverage first and names the rows below as evidence.
  "profile.place_title": "Penempatan Kami",
  "profile.place_desc": "Melalui jejaring mitra LPK, kami menempatkan ke seluruh bidang dan seluruh 47 prefektur di Jepang.",
  // Heading between the coverage list and the evidence list. Load-bearing:
  // without it the two lists read as one contradicting table (see the note in
  // companyProfile.ts). "Jejak" is the owner's own framing — recorded placements,
  // not the boundary of what the company can do.
  "profile.place_evidence_title": "Jejak penempatan tercatat",
  "profile.place_note": "Nama prefektur ditulis dalam huruf Latin, sesuai dokumen resmi.",
  "profile.place_all_title": "26 prefektur tercatat",
  "profile.place_stat_pref": "Prefektur",
  "profile.place_stat_field": "Bidang",
  "profile.place_empty": "Belum ada catatan penempatan di wilayah ini; jangkauan mitra tetap mencakup seluruh prefektur.",

  // ── Mitra Kami (slot mitra MoU — model sponsor) ───────────────────────
  // Owner's request 2026-09-27. ASJ is a small LPK without SO status, so the
  // departure is executed by partner LPKs/PTs (SOs) under an MoU. This section
  // states WHERE that authority lives, which is the honest answer to "then who
  // sends me?".
  //
  // ⚠ THE PARTNER NAMES ARE NO LONGER IN THIS DICTIONARY (2026-10-19). The
  // owner's order: "mitra kami tolong hide saja soalnya rahasia perusahaan".
  // Six `profile.mitra_N_name` keys and `profile.mitra_slot_pending` were
  // deleted, not merely unrendered — this dictionary is bundled into the
  // browser, so a name left here stays readable in the JS no matter what the
  // markup does. `src/lib/partners.ts` keeps the roster as the e2e's
  // "must not be published" list. Restoring any of these keys needs a NEW owner
  // ruling; the old comment that argued for keeping `slot_pending` for a seventh
  // slot is superseded by that order, not by an oversight.
  "profile.mitra_title": "Mitra Kami",
  "profile.mitra_desc": "Keberangkatan ke Jepang dijalankan bersama mitra LPK dan PT (SO).",
  "profile.mitra_note": "Kami belum berstatus SO, sehingga keberangkatan peserta ke Jepang dilaksanakan oleh mitra LPK dan PT (SO) yang telah menandatangani MoU dengan kami.",
  "profile.mitra_cta_desc": "Ingin menjadi mitra penempatan (MoU) kami? Silakan hubungi kami melalui bagian Kontak di bawah.",
  // ── Nama mitra: DIHAPUS 2026-10-19, perintah pemilik ────────────────────
  // "mitra kami tolong hide saja soalnya rahasia perusahaan". Enam kunci
  // `profile.mitra_N_name` dan `profile.mitra_slot_pending` dibuang, BUKAN
  // sekadar tidak dirender: kamus ini ikut ter-bundle ke browser, jadi nama
  // yang tinggal di sini tetap bisa dibaca siapa pun lewat JS — "disembunyikan"
  // dari markup saja tidak menyembunyikan apa pun.
  //
  // Daftarnya masih ada di `src/lib/partners.ts` (dipakai `e2e:landing` sebagai
  // daftar "tidak boleh terbit"). Jangan kembalikan kunci-kunci ini tanpa
  // keputusan pemilik yang baru.

  // ── Kata Alumni (testimonial model, added 2026-09-29) ──────────────────
  // The review QUOTES are not here yet — they arrive with the owner's real
  // reviews (see src/lib/testimonials.ts). These are the section's own labels.
  "profile.review_title": "Kata Alumni",
  "profile.review_desc": "Cerita peserta yang telah belajar dan berangkat bersama kami.",
  "profile.review_count_from": "dari",
  "profile.review_count_of": "ulasan di Google Maps",
  "profile.review_open_maps": "Lihat di Google Maps",
  "profile.review_cta_desc": "Sudah pernah belajar atau berangkat bersama kami? Bagikan cerita Anda melalui kontak di bawah.",
  "profile.review_slot_pending": "Review belum tayang",
  "profile.review_pending_author": "Menunggu review",
  // Kutipan 2026-11-11 — empat ulasan Google Maps milik listing sendiri.
  // Teksnya SALINAN dari yang tampil di listing, yaitu terjemahan otomatis
  // Google dari ulasan berbahasa Indonesia; karena itu ada catatan di bawah
  // grid, dan teks yang sama dipakai di kamus jp (kutipan tidak ditulis ulang).
  "profile.review_1_quote": "Looking at the map review? Don't hesitate. I've been to Japan through this LPK. The LPK near my house rejected me outright because I had a broken bone. The Amanah Sakura LPK accepted me and thank God.. I'm now here.. in Japan..",
  "profile.review_1_name": "EL GASING",
  "profile.review_2_quote": "Alhamdulillah, this LPK carries out its function as its name suggests, I am the first batch to study at this LPK, far from Padang, God willing, nothing is impossible, my age when I entered this LPK was quite old, namely 27, God willing, through this LPK I finally flew and worked in the land of the rising sun,",
  "profile.review_2_name": "Feri Wahyudi",
  "profile.review_3_quote": "LPK GACOR Se PONOROGO, There are lots of jobs, guaranteed to leave quickly, just wait for COE 3-4 months. Standard fees. Admin and sensei are very nice if you don't know, they explain until you understand. Thank you sensei 🥰🥰🥰 ...",
  "profile.review_3_name": "Anggi ekadamayanti",
  "profile.review_4_quote": "Konnichiwa, Sensei, and all the administrators of LPK AMANAH SAKURA JAPAN. I would like to express my deepest gratitude for all the help, guidance, and valuable opportunities given to me. Through this LPK, thank God, I was able to pass the interview and get a job in Japan, finally reaching this point of departure. Thank you for the hard work of Sensei and the staff in accompanying me from the beginning of the process. I apologize for any mistakes, and please pray for my smooth work there.",
  "profile.review_4_name": "Angelina Julia Putri",
  "profile.review_translated_note": "Kutipan disalin apa adanya dari ulasan Google. Teks yang tampil adalah terjemahan otomatis Google; ulasan aslinya berbahasa Indonesia.",

  // ── FAQ (#faq) — ADDED 2026-09-29 ─────────────────────────────────────
  // Every ANSWER below is transcribed from docs/COMPANY_PROFILE_DATA.md, the
  // company's own printed profile. See src/lib/faq.ts for the per-entry source.
  // ⚠ Do NOT add a question whose answer is not in that document — and in
  // particular do not add the minimum-height figure, which is still contradictory
  // between printed pages (§12 K-3) and is a selection criterion.
  "profile.faq_title": "Pertanyaan Umum",
  "profile.faq_desc": "Pertanyaan yang paling sering ditanyakan calon peserta, dijawab dari dokumen resmi lembaga.",
  "profile.faq_q_cost": "Berapa biaya programnya?",
  "profile.faq_a_cost": "Biaya program adalah 6 juta rupiah.",
  "profile.faq_q_includes": "Biaya 6 juta itu untuk apa saja?",
  "profile.faq_a_includes": "Mencakup empat hal: modul pembelajaran dan kamus, seragam lembaga, asrama, serta ujian JFT dan SSW masing-masing satu kali.",
  "profile.faq_q_installment": "Apakah biayanya bisa dicicil?",
  "profile.faq_a_installment": "Bisa. Pembayaran dapat dilakukan secara bertahap (dicicil).",
  "profile.faq_q_bridge": "Bagaimana kalau belum ada biaya keberangkatan?",
  "profile.faq_a_bridge": "Tersedia dana talang untuk membantu biaya keberangkatan.",
  "profile.faq_q_requirements": "Apa syarat untuk ikut program?",
  "profile.faq_a_requirements": "Usia 18–28 tahun, pendidikan minimal SMA/SMK sederajat, sehat jasmani dan rohani, serta tidak bertato dan tidak bertindik. Untuk tinggi badan minimum dan syarat lain, silakan hubungi kami karena ada ketentuan yang berbeda antar jalur program.",
  "profile.faq_q_process": "Berapa lama prosesnya, dan tahapannya apa saja?",
  "profile.faq_a_process": "Enam tahap: pendaftaran dan pemeriksaan dokumen, pelatihan bahasa dan budaya Jepang, wawancara kerja dengan perusahaan Jepang, pengurusan berkas di Indonesia, pemeriksaan kesehatan (MCU) dan tanda tangan kontrak beserta pengurusan COE, lalu keberangkatan ke Jepang.",

  // ── Lowongan Ringkas (R2, rail) — REMOVED 2026-09-24 ───────────────────
  // The `profile.mini_*` keys (`mini_title`, `mini_desc`, `mini_all`,
  // `mini_cta`) were deleted together with the `#loker-ringkas` section and its
  // `JobMiniList` primitive. Owner ruling: `/` is a company profile for
  // MoU/business partners, not a job board. Do not restore the keys without
  // restoring the section.

  // ── Tentang Kami (S7, halaman 2) ──────────────────────────────────────
  // The welcome is reproduced VERBATIM, spelling included. An official
  // statement is not ours to tidy; correcting it needs the owner's approval
  // (docs/COMPANY_PROFILE_DATA.md §3).
  "profile.about_title": "Tentang Kami",
  "profile.about_desc": "Lembaga pelatihan bahasa & budaya kerja Jepang di Ponorogo.",
  "profile.about_welcome": "Kami berkomitmen meningkatkan kemampuan sumber daya manusia untuk memperdayakan diri sendiri dan mampu menghadapi dunia kerja dan untuk meningkatkan keahlian.",
  "profile.about_p1": "PT Amanah Sakura Japan adalah LPK — Lembaga Pelatihan Kerja — yang berkedudukan di Kabupaten Ponorogo, Jawa Timur. Kami menyiapkan calon pekerja migran Indonesia lewat pelatihan bahasa Jepang, keterampilan kerja, dan pengenalan budaya Jepang, untuk jalur magang maupun Tokutei Ginou.",
  "profile.about_p2": "Kami adalah LPK kecil dan belum berstatus SO (Sending Organization), sehingga belum berwenang memberangkatkan peserta ke Jepang secara langsung. Keberangkatan dan penempatan di Jepang dijalankan bersama jaringan mitra LPK dan PT (SO) yang telah kami ikat dengan perjanjian kerja sama (MoU). Peran kami adalah menyiapkan pesertanya sampai siap — mulai dari pendaftaran, pelatihan bahasa, ujian JFT dan SSW, hingga seluruh berkas — lalu menyerahkannya ke mitra SO yang memberangkatkan. Setiap tahap punya pengajarnya sendiri, dan struktur organisasi kami bisa diperiksa di bagian Tim.",
  "profile.about_image_alt": "Gedung kantor PT Amanah Sakura Japan di Ponorogo, Jawa Timur",
  "profile.about_caption": "Peserta dan staf di kantor LPK Amanah Sakura Japan — Ponorogo, Jawa Timur",
  "profile.about_cta": "Tentang Program Kami",
  // A short, unmissable statement of what ASJ is and is not. The owner's ruling
  // (2026-09-27): the page must not imply ASJ sends workers to Japan directly.
  // ASJ is a small LPK WITHOUT SO status; the departure is executed by the MoU
  // partner SOs. Stated as its own line rather than buried in a paragraph,
  // because it is the single fact a prospective partner or candidate most needs
  // to read correctly, and a misreading here is the one that misleads.
  "profile.about_so_note": "Kami belum berstatus SO. Keberangkatan ke Jepang dijalankan bersama mitra LPK dan PT (SO) yang bekerja sama dengan kami melalui MoU.",
  "profile.about_so_note_label": "Status SO (Sending Organization)",

  // ── Sejarah (S9, `#tentang`) ──────────────────────────────────────────
  // ADDED because the brief for "Tentang Kami" asks for visi, misi, sejarah and
  // tim, and the page had three of the four. Each entry carries its document
  // reference, so a reader can verify the date rather than take it on faith.
  "profile.history_1_title": "15 Agustus 2023 — Pendirian",
  "profile.history_1_body": "PT Amanah Sakura Japan didirikan di Kabupaten Ponorogo berdasarkan Akta Notaris Nomor 09 tanggal 15 Agustus 2023, dibuat di hadapan Notaris Setya Budhi, S.H.",
  "profile.history_2_title": "28 Agustus 2023 — Pengesahan Badan Hukum",
  "profile.history_2_body": "Kementerian Hukum dan Hak Asasi Manusia Republik Indonesia mengesahkan pendirian badan hukum perseroan melalui keputusan AHU-0063921.AH.01.01.TAHUN 2023, dengan nomor pendaftaran 4023082735107914.",
  "profile.history_3_title": "2023 — Pelatihan Berbasis Kompetensi",
  "profile.history_3_body": "Lembaga menyelenggarakan Program Pelatihan Berbasis Kompetensi dengan judul Pelatihan Bahasa Jepang, dan menyiapkan pengajar bersertifikat JLPT N1 untuk membimbing peserta hingga siap bekerja di Jepang.",

  // ── Galeri (R3) ───────────────────────────────────────────────────────
  // Captions only. The `alt` text for each photo lives in src/lib/gallery.ts,
  // because it describes one specific picture and cannot be a shared key — the
  // same reason a licence number is not translatable.
  "profile.gallery_title": "Galeri Kegiatan",
  "profile.gallery_desc": "Suasana pelatihan, kantor, dan keberangkatan peserta.",
  "profile.gal_gedung": "Kantor & peserta di Ponorogo",
  "profile.gal_staf": "Tim pengajar dan pengurus",
  "profile.gal_kelas": "Persiapan wawancara kerja",
  "profile.gal_tamu": "Penyerahan dokumen peserta",
  "profile.gal_siswa": "Angkatan peserta pelatihan",
  "profile.gal_berangkat": "Pelepasan keberangkatan",
  "profile.gal_n1": "Pengajar bersertifikat JLPT N1",
  "profile.gal_layanan": "Peserta dengan dokumen",

  // ── Tim & Kredensial (S10, halaman 8 dan 10) ─────────────────────────
  "profile.team_title": "Tim & Kredensial",
  "profile.team_desc": "Struktur organisasi dan kualifikasi pengajar kami.",
  "profile.team_komisaris": "Komisaris",
  "profile.team_direktur": "Direktur",
  "profile.team_edu_manager": "Education & Training Manager",
  "profile.team_admin": "Staf Administrasi",
  "profile.team_instructor": "Pengajar Bahasa Jepang",
  "profile.team_instructor_2": "Pengajar Bahasa Jepang",
  "profile.team_ops": "Staf Operasional & Penempatan",
  "profile.team_n1_note": "Pemegang JLPT N1, sertifikat N1A225127J",
  "profile.cred_title": "Kredensial pengajar",
  "profile.cred_jlpt_label": "Sertifikasi pengajar",
  "profile.team_name_pending": "Belum dipublikasikan",

  // ── Nama orang (dipakai sebagai KEY, bukan literal) ──────────────────
  // Aturan yang dipakai di repo ini: "an identifier is invariant; a NAME or a
  // QUANTITY is not." Nomor registrasi, alamat email dan nomor AHU WAJIB sama
  // di kedua bahasa karena itu kunci rujukan. NAMA ORANG justru sebaliknya:
  // perusahaan menerbitkan bentuk kana-nya sendiri, dan pembaca Jepang harus
  // mengenali nama itu di bagan struktur. Sebelum ini nama ditulis sebagai
  // literal di TEAM, sehingga halaman JP menampilkan enam ejaan Latin di
  // tengah seksi yang seluruhnya berbahasa Jepang.
  "profile.team_name_direktur": "Koirul Mustakim",
  "profile.team_name_komisaris": "Triya Sumaryati",
  "profile.team_name_edu_manager": "Hadi Prasojo",
  "profile.team_name_admin": "Ayok Wahyu Saputro",
  "profile.team_name_instructor": "Rian Hari Wijaya",
  "profile.team_name_instructor_2": "Wiwit T Syafitri",

  // Nama asisten AI. Body `siswa.*` dan `ai_cv.*` memakai カタカナ
  // (ジェクリン), jadi judul yang tetap Latin membuat satu halaman memuat
  // dua ejaan berbeda untuk orang yang sama.
  "ai.name_jeklin": "Qween Jeklin",

  // ── Judul section Lowongan (S3, `#loker`) ─────────────────────────────
  // ADDED BY THE L8 GATE, not by a human noticing. `#loker` was the one section
  // on the page with no heading at all: `LokerTable.tsx` renders a filter bar and
  // a <table> and nothing else, and because the section is a tab PANEL its tab
  // button ("Lowongan Loker") was carrying the name informally. So the region read
  // as an unnamed landmark to assistive tech, and the document outline went
  // h1 -> h2 (Kenapa Jepang?) -> straight to the table.
  // e2e/test-landing.mjs asserts one heading per visible section; this key is the
  // fix, and the gate is what found it.
  "profile.loker_title": "Lowongan Terbaru",
  "profile.loker_desc": "Daftar lowongan aktif dari mitra kami di Jepang.",

  // ── Kontak & Lokasi (R1/R5, halaman 5, 8, 9) ─────────────────────────
  "profile.contact_title": "Informasi Kontak",
  "profile.contact_desc": "Silakan hubungi kami melalui telepon, surel, atau formulir.",
  "profile.contact_address": "Alamat",
  "profile.contact_phone": "Telepon",
  "profile.contact_email": "Surel",
  "profile.contact_located": "Lokasi",
  "profile.loc_title": "Lokasi Kami",
  "profile.loc_desc": "Kantor kami di Kabupaten Ponorogo, Jawa Timur.",
  "profile.loc_open_maps": "Buka di Google Maps",

  // ── Kode QR kanal kontak (#kontak) ───────────────────────────────────
  // Three tile labels plus the three link names. The labels are brand names —
  // identical in both languages — but they are keyed anyway so the coverage
  // gate (i18n.keys.test.ts) validates them and a future rename is one edit.
  // The `_aria` keys are the anchors' accessible names (data-lang-aria); the
  // <img> `alt` is a description of the specific code and, like every gallery
  // alt in this repo, is not a shared key.
  "profile.qr_whatsapp": "WhatsApp",
  "profile.qr_instagram": "Instagram",
  "profile.qr_tiktok": "TikTok",
  "profile.qr_whatsapp_aria": "Buka WhatsApp PT Amanah Sakura Japan",
  "profile.qr_instagram_aria": "Buka Instagram PT Amanah Sakura Japan",
  "profile.qr_tiktok_aria": "Buka TikTok PT Amanah Sakura Japan",

  // ── Formulir kontak (public, unauthenticated) ────────────────────────
  // Copy for the ONE unauthenticated write in the deployment. The tone is
  // deliberately formal-Indonesian throughout, matching the rest of the page.
  // `contact.privacy` states what happens to the number rather than asserting a
  // policy the company has not published — it says the reply comes via WhatsApp,
  // which is true and useful, and makes no claim about storage or sharing.
  "contact.title": "Kirim Pesan",
  "contact.desc": "Sampaikan pertanyaan Anda melalui formulir di bawah ini.",
  "contact.field_nama": "Nama Lengkap",
  "contact.field_wa": "Nomor WhatsApp",
  "contact.field_subjek": "Subjek",
  "contact.field_pesan": "Pesan",
  "contact.send": "Kirim Pesan",
  "contact.sending": "Mengirim...",
  "contact.sent_title": "Pesan Anda sudah kami terima.",
  // Kept on ONE line deliberately: the coverage gate (i18n.keys.test.ts) reads
  // `"key": "value"` pairs textually, and a value split across lines reads as a
  // key with no value — which is how this key was reported missing while the
  // other eleven in the same block passed. Do not prettier-wrap it.
  "contact.sent_body": "Tim kami akan menindaklanjuti melalui WhatsApp pada hari kerja. Jika Anda memerlukan jawaban lebih cepat, silakan menghubungi nomor yang tertera di samping.",
  "contact.failed": "Pesan gagal dikirim. Silakan coba lagi atau hubungi kami melalui WhatsApp.",
  "contact.privacy": "Balasan dikirim melalui WhatsApp pada hari kerja.",

  // ── Navigasi section (landing page L4) ────────────────────────────────
  // The desktop nav lists only sections that EXIST. "Layanan" and "Tentang" are
  // deliberately absent: `#layanan` is still a hidden tab panel (it becomes a real
  // section with the tab→anchor conversion in L5) and `#tentang` has no section at
  // all yet (S7 waits on the owner's prose). A nav item pointing at a fragment that
  // does not resolve is a link that looks live and does nothing.
  "profile.nav_loker": "Lowongan",
  "dossier.brand": "ASJ DOSSIER",
  "dossier.status_stage": "Status & Tahapan",
  "dossier.verified": "VERIFIED CANDIDATE",
  "dossier.address_ktp": "Alamat Detail (KTP)",
  // `#layanan` resolves as of e9317cf, which turned the Layanan tab panel into a
  // plain Section (index.astro:156). NOTE 2026-09-25: the section bar that read
  // `data-nav-link="layanan"` is gone (owner deleted the whole band below the
  // hero), so nothing scroll-spies this target any more — the anchor still
  // resolves, there is simply no rail pointing at it. Left as the reason this key
  // exists; do not read it as a live contract.
  // The key went in at the call site only; the dictionaries never got it.
  "public.layanan_magang": "Program Magang",
  "public.layanan_magang_desc": "Magang di perusahaan Jepang",
  "public.layanan_tg_desc": "Tokutei Ginou SSW",
  "public.layanan_tg_ssw": "Program SSW",
  "error.fill_all": "Semua field wajib diisi!",
  "error.password_mismatch": "Password baru tidak cocok!",
  "error.session_expired": "Sesi expired. Silakan login kembali.",
  "error.wrong_password": "Password salah!",
  "error.password_changed": "Password berhasil diubah!",
  "cvmini.save": "Simpan CV",
  "cvmini.cancel": "Batal",
  "cvmini.photo_label": "Pas Photo",
  "esign.clear": "Hapus & Ulangi",
  "esign.save": "Simpan TTD",
  "esign.title": "Tanda Tangan Digital",
  "ui.esign_docs": "Dokumen E-Sign",
  "ui.esign_hint": "Klik kotak di bawah untuk mulai menggambar TTD / menulis nama di layar penuh.",
  "ui.party1": "Pihak 1 (Kandidat)",
  "ui.party2": "Pihak 2 (Wali)",
  "ui.sign1": "TANDA TANGAN 1",
  "ui.name1": "NAMA TERANG 1",
    "ui.sign2": "TANDA TANGAN 2",
    "ui.name2": "NAMA TERANG 2",
    // Judul layar gambar E-Sign. Sebelumnya literal `drawTitle` di
    // `EsignNaiteiModal.tsx:61-68` ("Tanda Tangan Kandidat", dst.) yang dirender
    // sebagai `<h3>` di layar penuh — jadi pengguna JP selalu melihat bahasa
    // Indonesia. `ui.sign1`/`ui.name1` TIDAK dipakai ulang: itu label chip
    // ("TANDA TANGAN 1"), bukan judul tugas ("Tanda Tangan Kandidat"), dan
    // menukarnya akan mengubah teks yang dilihat pengguna Indonesia juga.
    "ui.esign_draw_ttd1": "Tanda Tangan Kandidat",
    "ui.esign_draw_nama1": "Tulisan Nama Kandidat",
    "ui.esign_draw_ttd2": "Tanda Tangan Wali",
    "ui.esign_draw_nama2": "Tulisan Nama Wali",
  "ui.start_draw": "Mulai Gambar",
  "ui.start_drawing": "Mulai Menggambar",
  "ui.redo_sign": "Ulangi Gambar",
  "ui.draw_hint": "Gunakan jari di area putih.",
  "ui.rotate_phone": "Putar HP ke posisi landscape",
  "ui.rotate_phone_rest": "untuk menulis nama dengan leluasa.",
  "ui.save_all_docs": "SIMPAN SEMUA DOKUMEN",
  "ui.toast_area_empty": "Area gambar masih kosong.",
  "ui.toast_sign_area_required": "Isi minimal 1 area (TTD / Nama) sebelum menyimpan.",
  "ui.toast_naitei_locked": "E-Sign & Data Naitei terbuka setelah tahapan kandidat masuk Lolos/Pemberkasan.",
  "ui.toast_saved_server": "Data berhasil disimpan!",
  "changepass.title": "Ganti Password",
  "changepass.old": "Password Lama",
  "changepass.new": "Password Baru",
  "changepass.confirm": "Konfirmasi Password Baru",
  "changepass.hint": "Password baru 6-20 karakter, tanpa spasi, tidak boleh sama dengan 4 digit terakhir No. WA.",
  "changepass.btn": "Ganti Password",
  "changepass.loading": "Memproses...",
  "doc.preview_not_available": "Tidak bisa dipratinjau",
  "doc.preview_hint": "Tipe file ini tidak bisa ditampilkan di preview browser",
  "doc.preview_error": "Gagal memuat pratinjau",
  "doc.preview_loading": "Memuat pratinjau...",
    "toolbar.admin": "Panel Admin",
    "toolbar.candidate": "Dashboard Kandidat",
    /* ⚠ DIPERDEK SANGAJA — dan hanya di toolbar. MEASURED 2026-10-11 di 320px:
       "Pendaftaran Siswa Baru" (22 karakter) butuh 156px sementara bar
       menyisakan 141px, jadi `truncate` di FormToolbar.tsx:43 memotong 15px
       dan judulnya terbaca "Pendaftaran Siswa B…". Truncate-nya sendiri BENAR
       (lihat §11.1: batasi elemen teksnya, jangan tambal wadahnya) — yang
       salah adalah memaksakan judul yang memang tidak muat ke dalam bar 320px.
       "Pendaftaran Siswa" (17 karakter, ~66px) muat penuh di 320px DAN
       masih menjadi h1 yang bermakna.

       Identitas lengkap halaman tidak hilang: `siswa.title` (yang TIDAK
       diubah) tetap "Pendaftaran Siswa Baru" di judul tab browser dan di
       judul in-page, jadi ini pelabelan ulang pada SATU permukaan sempit,
       bukan penghapusan kata dari aplikasi. */
    "toolbar.siswa": "Pendaftaran Siswa",
    "toolbar.ai_cv": "AI CV Chat",
    "toolbar.mensetsu": "Latihan Wawancara",
    "wawancara.gate_title": "Verifikasi Akun Kandidat",
    "wawancara.loading_bank": "Memuat bank soal…",
    "wawancara.pilih_sifat": "Pilih sifat",
    "wawancara.cetak_tahap": "Cetak tahap ini",
    "wawancara.cetak_semua": "Cetak semua tahap",
    /* ── Suara (Web Speech API) & draft perangkat ───────────────────────────
       Tiga tombol dengar memakai kunci berbeda supaya labelnya bisa menjelaskan
       APA yang dibacakan, bukan sekadar "putar". */
    "wawancara.dengar": "Dengar soal",
    "wawancara.dengar_lambat": "Lambat",
    "wawancara.dengar_contoh": "Dengar contoh",
    "wawancara.dengar_jawaban": "Dengar jawaban saya",
    "wawancara.suara_tidak_ada": "Perangkat ini belum punya suara Jepang. Aktifkan paket suara Jepang di pengaturan Text-to-Speech HP Anda (Android: Setelan → Sistem → Bahasa & masukan → Output teks-ke-ucapan → pasang data suara Jepang).",
    "wawancara.draft_dipulihkan": "Ketikan terakhir dipulihkan dari perangkat ini.",
    /* ── Label & tombol yang dulu hardcoded Indonesia ────────────────────────
       Halaman ini punya kamus Jepang, tetapi 16 label di bawah ditulis langsung
       di JSX, jadi siswa Jepang melihat halaman setengah Indonesia: gerbang
       login, placeholder chat, judul kolom, dan tombol simpan/terjemah.
       Gate `i18n.keys.test.ts` TIDAK bisa menangkapnya — ia hanya memeriksa
       kunci yang benar-benar dipakai `t()`, dan string hardcoded tidak pernah
       menjadi kunci. Ditemukan 2026-11-01 saat audit modul wawancara. */
    "wawancara.gate_wa": "Nomor WhatsApp",
    "wawancara.gate_pass": "Password",
    "wawancara.gate_isi": "Masuk dengan nomor WhatsApp dan password akun Anda untuk membuka latihan wawancara.",
    "wawancara.chat_placeholder": "Jawab dalam Bahasa Indonesia… (Enter kirim, Shift+Enter baris baru)",
    "wawancara.kolom_baca": "Cara baca",
    "wawancara.kolom_indo": "Indonesia",
    "wawancara.link_siswa": "Link siswa",
    "wawancara.menerjemah_lama": "Menerjemahkan ke Jepang… (biasanya 2–5 detik)",
    "wawancara.menerjemahkan": "Menerjemahkan…",
    "wawancara.kirim_terjemahkan": "Kirim & terjemahkan",
    "wawancara.isi_jepang": "Isi Jepang otomatis",
    "wawancara.menyimpan": "Menyimpan…",
    "wawancara.simpan": "Simpan",
    "wawancara.sembunyikan_contoh": "Sembunyikan contoh",
    "wawancara.contoh_jawaban": "Contoh jawaban",
    "wawancara.tanya_chat": "Tanya ini di chat",
    "wawancara.tersimpan": "Tersimpan.",
    "wawancara.gagal_simpan": "Gagal menyimpan.",
    "wawancara.gagal_terjemah_saja": "Gagal menerjemahkan. Jawaban Bahasa Indonesianya sudah tersimpan — coba \"Isi Jepang otomatis\" lagi nanti.",
    /* Placeholder tiga kolom jawaban. Nilai `id`-nya SENGAJA sama persis dengan
       teks yang dulu hardcoded: tes memilih kolom lewat placeholder, dan
       mengubah teks Indonesia berarti memecahkan tes tanpa memperbaiki apa pun. */
    "wawancara.ph_jp": "tulis jawaban Jepang…",
    "wawancara.ph_romaji": "romaji…",
    "wawancara.ph_arti": "arti jawaban…",
    /* ── Mode Simulasi wawancara ────────────────────────────────────────────
       Tab di halaman /wawancara: Bank Soal (menyiapkan naskah) dan Simulasi
       (diacak + berwaktu + dinilai). */
    "simulasi.tab_bank": "Bank Soal",
    "simulasi.tab_simulasi": "Simulasi",
    "simulasi.judul": "Simulasi wawancara",
    "simulasi.ket": "Soal diacak, tiap jawaban dibatasi waktu. Jawab dengan suara (Chrome/Edge) atau ketik — keduanya dinilai sama. Nilainya dihitung dari seberapa banyak kalimat yang Anda siapkan benar-benar terucap, pengisi suara (えーと/あのー), ketepatan waktu, dan bentuk sopan です／ます.",
    "simulasi.belum_ada_jawaban": "Anda belum menulis jawaban Jepang di Bank Soal, jadi penilaian isi memakai contoh dari bank. Untuk penilaian yang adil, isi jawaban Anda dulu.",
    "simulasi.ke_bank": "Isi Bank Soal",
    "simulasi.semua": "Semua",
    "simulasi.jumlah_soal": "Jumlah soal",
    "simulasi.soal": "soal",
    "simulasi.cakupan": "Cakupan soal",
    "simulasi.semua_tahap": "Semua tahap",
    "simulasi.batas_waktu": "Batas waktu per jawaban",
    "simulasi.detik": "detik",
    "simulasi.suara_otomatis": "Bacakan soal otomatis",
    "simulasi.mode": "Cara latihan",
    "simulasi.mode_latihan": "Latihan",
    "simulasi.mode_mensetsu": "Mensetsu",
    "simulasi.mode_latihan_ket": "Soal terlihat: teks Jepang, romaji, dan artinya tampil. Cocok untuk menghafal naskah.",
    "simulasi.mode_mensetsu_ket": "Soal hanya diucapkan, teksnya disembunyikan — seperti wawancara sungguhan. Kalau tidak paham, Anda boleh membuka teksnya; jumlahnya dicatat di hasil.",
    "simulasi.mode_penuh": "Mensetsu penuh",
    "simulasi.mode_penuh_ket": "Wawancara lengkap: ritual masuk (失礼します → よろしくお願いいたします), pertanyaan yang hanya diucapkan, satu pertanyaan susulan (深掘り) setelah tiap jawaban, lalu ritual keluar. Paling dekat dengan wawancara sungguhan.",
    "simulasi.mode_penuh_rinci": "pertanyaan + susulan",
    "simulasi.suara_wajib": "Soal di mode ini hanya diucapkan, jadi suara wajib. Kalau perangkat tidak punya suara Jepang, teks soal terbuka otomatis.",
    "simulasi.ritual_judul": "Ritual wawancara",
    "simulasi.ritual_masuk": "Masuk ruangan (入室)",
    "simulasi.ritual_masuk_ket": "Ucapkan tiap kalimat dengan suara, lalu centang. Pewawancara menilai sikap sejak pintu dibuka, bukan sejak pertanyaan pertama.",
    "simulasi.ritual_keluar": "Keluar ruangan (退室)",
    "simulasi.ritual_keluar_ket": "Wawancara belum selesai saat pertanyaan terakhir dijawab. Ucapkan dua kalimat ini dengan suara, lalu centang.",
    "simulasi.ritual_centang": "Sudah saya ucapkan",
    "simulasi.ritual_mulai": "Mulai wawancara",
    "simulasi.ritual_ket": "Centang adalah penilaian diri — tidak masuk nilai.",
    "simulasi.susulan_badge": "Susulan",
    "simulasi.susulan_ket": "Pewawancara menanyakan ini karena jawaban pertama belum menjelaskan alasannya.",
    "simulasi.susulan_tanpa_acuan": "Susulan tidak punya naskah — hanya kelancaran, waktu, dan kesopanan yang dinilai.",
    "simulasi.hasil_susulan": "Pertanyaan susulan",
    "simulasi.hasil_susulan_rata": "Rata-rata susulan",
    "simulasi.hasil_ritual": "Ritual dicentang",
    "simulasi.lihat_hasil": "Lihat hasil",
    "simulasi.mendengarkan": "Pewawancara sedang berbicara…",
    "simulasi.mendengarkan_ket": "Dengarkan dulu. Kalau perlu, tekan tombol Dengarkan untuk memutar ulang.",
    "simulasi.lihat_teks": "Buka teks soal",
    "simulasi.hasil_terbuka": "Teks soal dibuka",
    "simulasi.mikrofon_tidak_ada": "Perangkat ini tidak bisa merekam suara. Anda tetap bisa mengetik jawaban — penilaiannya sama.",
    "simulasi.mikrofon_tidak_aman": "Mikrofon hanya bisa dipakai lewat koneksi aman (HTTPS). Buka situs ini lewat https:// lalu coba lagi.",
    "simulasi.mikrofon_tidak_ada_perangkat": "Mikrofon tidak terdeteksi di perangkat ini. Anda tetap bisa mengetik jawaban.",
    "simulasi.mikrofon_dipakai": "Mikrofon sedang dipakai aplikasi lain. Tutup aplikasi itu lalu coba lagi.",
    "simulasi.mikrofon_layanan": "Pengenalan suara peramban tidak tersedia di perangkat ini. Beralih ke mode rekam — tekan tombolnya lagi untuk mulai merekam.",
    "simulasi.rekam_proses": "Mengubah rekaman…",
    "simulasi.rekam_gagal": "Rekaman tidak bisa diproses. Coba rekam lagi atau ketik jawaban.",
    "simulasi.rekam_kosong": "Tidak ada ucapan Jepang yang terdengar. Coba rekam lagi.",
    /* Tanpa angka: batas rekaman mengikuti sisa waktu soal, jadi angka mati
       "45 detik" di sini PASTI salah pada sebagian soal. Komponen menambahkan
       batas sebenarnya di belakangnya. */
    "simulasi.rekam_batas": "Rekaman dihentikan otomatis karena batas waktu soal",
    "simulasi.mulai": "Mulai simulasi",
    "simulasi.tidak_ada_soal": "Tidak ada soal pada cakupan itu.",
    "simulasi.nomor": "Soal",
    "simulasi.sisa_waktu": "Sisa waktu",
    "simulasi.jawaban": "Jawaban Anda",
    "simulasi.mulai_dengar": "Rekam suara",
    "simulasi.berhenti_dengar": "Stop rekam",
    "simulasi.ketik_jawaban": "Ucapkan jawaban Jepang Anda, atau ketik di sini…",
    "simulasi.kirim": "Kirim jawaban",
    "simulasi.lewati": "Lewati",
    "simulasi.akhiri": "Akhiri simulasi",
    "simulasi.acuan_siswa": "Acuan: jawaban Anda sendiri",
    "simulasi.acuan_bank": "Acuan: contoh dari bank soal",
    "simulasi.acuan_tidak_ada": "Belum ada acuan — isi penilaian dilewati",
    "simulasi.hasil_judul": "Hasil simulasi",
    "simulasi.skor_total": "Nilai rata-rata",
    /* Dilewati = soal yang tidak dijawab DAN tidak dinilai (tombol "Lewati").
       Dibedakan dari jawaban kosong supaya rata-rata tidak mencampur keduanya. */
    "simulasi.dilewati": "Soal dilewati",
    "simulasi.aspek_kecocokan": "Kecocokan isi",
    "simulasi.aspek_kelancaran": "Kelancaran",
    "simulasi.aspek_waktu": "Ketepatan waktu",
    "simulasi.aspek_sopan": "Bentuk sopan",
    "simulasi.ulangi": "Ulangi soal baru",
    "simulasi.ganti_pengaturan": "Ganti pengaturan",
    "simulasi.mikrofon_ditolak": "Izin mikrofon ditolak. Aktifkan izin mikrofon untuk situs ini, atau ketik jawaban Anda.",
    "simulasi.mikrofon_galat": "Perekaman suara berhenti. Anda bisa mencoba lagi atau mengetik jawaban.",
    "simulasi.catatan_kosong": "Tidak ada jawaban yang tercatat.",
    "simulasi.catatan_tanpa_acuan": "Belum ada jawaban acuan, jadi isi tidak dinilai.",
    "simulasi.catatan_ada_filler": "Ada pengisi suara (えーと / あのー). Lebih baik diam sebentar daripada mengisi dengan suara.",
    "simulasi.catatan_terlalu_singkat": "Jawaban terlalu pendek — tambahkan satu kalimat penjelas.",
    "simulasi.catatan_lewat_waktu": "Melewati batas waktu.",
    "simulasi.catatan_kurang_sopan": "Bentuk sopan です／ます belum muncul.",
    "simulasi.catatan_bagus": "Sudah baik: isi lengkap, lancar, dan sopan.",
    "wawancara.semua_tahap": "Semua tahap",
    "wawancara.belum_vip": "Belum VIP",
    "wawancara.tutup_judul": "Latihan wawancara belum dibuka",
    "wawancara.tutup_isi": "Fitur ini sementara hanya dipakai internal ASJ. Kalau Anda perlu berlatih wawancara, hubungi admin.",
    "wawancara.khusus_vip_judul": "Latihan wawancara khusus siswa ASJ",
    "wawancara.khusus_vip_isi": "Fitur ini untuk siswa ASJ (VIP / Kelas LPK). Akun Anda belum terdaftar sebagai siswa — kalau menurut Anda ini keliru, hubungi admin.",
    /* ── Minigame kosakata (/kotoba) ─────────────────────────────────────
       Gerbang & salinan asalnya dari minigame mandiri pemilik (GAME.html).
       Semua teks tampil lewat kunci ini — tidak ada satu pun teks Indonesia
       yang ditulis langsung di KotobaGame.tsx, karena `i18n.keys.test.ts`
       memindai text node dan atribut mentah dan akan menolaknya. */
    "toolbar.kotoba": "Latihan Kosakata",
    "kotoba.judul": "Latihan Kosakata Jepang",
    "kotoba.kata_tersedia": "kosakata",
    "kotoba.kata_dikuasai": "dikuasai",
    "kotoba.rekor": "Rekor",
    "kotoba.suara_otomatis": "Suara otomatis",
    "kotoba.mode_kuis": "Kuis",
    "kotoba.mode_ketik": "Ketik",
    "kotoba.mode_flashcard": "Flashcard",
    "kotoba.mode_kamus": "Kamus",
    "kotoba.filter_bab": "Pilih bab",
    "kotoba.semua_bab": "Semua bab",
    /* Dua kotak rentang bab: "dari" dan "sampai". Dipakai sebagai bagian
       aria-label, supaya dua <select> bersebelahan bisa dibedakan pembaca layar. */
    "kotoba.fokus_label": "Fokus lingkup",
    "kotoba.fokus_semua": "Semua",
    "kotoba.fokus_lemah": "Lemah",
    "kotoba.fokus_tempo": "Jatuh tempo",
    "kotoba.streak_hari": "hari berturut-turut",
    "kotoba.misi_harian": "Misi hari ini · 20 kata benar",
    "kotoba.kilat": "Kilat",
    "kotoba.filter": "Filter",
    /* Panel admin di halaman /kotoba: halaman ini publik dan kandidat membawa
       WA dari sesi, sedangkan admin tidak. Tanpa pemilih ini admin membuka
       halaman tanpa target, bank tidak dimuat, dan dropdown bab/bidang kosong
       (keluhan pemilik 2026-11-13: "dropdown kosakata bab pilihan kok gak bisa
       di buka"). Kandidat tidak pernah melihat panel ini. */
    "kotoba.admin_target": "Lihat sebagai kandidat",
    "kotoba.admin_target_wa": "WA kandidat",
    "kotoba.admin_target_muat": "Muat",
    "kotoba.admin_target_aktif": "aktif",
    "kotoba.admin_target_pilih": "Masukkan WA kandidat, atau klik nama di Papan Skor.",
    "kotoba.admin_target_lihat": "Lihat kandidat ini",
    "kotoba.admin_bukan_siswa": "Kandidat ini belum terdaftar sebagai siswa ASJ — bank latihan kosong.",
    /* Opsi penjelas saat daftar filter belum punya data (admin tanpa target).
       Tanpa ini `<select>` tampil kosong dan tidak membuka apa pun. */
    "kotoba.filter_kosong": "— pilih kandidat dulu —",
    /* Tingkat kesulitan menggantikan sakelar "Kilat" (2026-11-10). Pemilik:
       "kotoba sih gak perlu cepat kan fungsinya melatih bener, ada game bikin
       saja di kesulitannya kan bisa milih sendiri". Satu kontrol, tiga keadaan:
       Santai = tanpa batas waktu, Normal = 9 detik, Ketat = 4 detik. */
    "kotoba.tingkat": "Kesulitan",
    "kotoba.tk_santai": "Santai",
    "kotoba.tk_normal": "Normal",
    "kotoba.tk_ketat": "Ketat",
    "kotoba.mode_bom": "Bom Sakura",
    "kotoba.detik": "d",
    "doc.title_arcade": "Arcade Latihan Jepang — ASJ",
    "toolbar.arcade": "Arcade Jepang",
    "arcade.tab_genba": "Genba Rush",
    "arcade.tab_combo": "Combo Kalimat",
    "arcade.choukai": "Mode Choukai (sembunyikan teks)",
    "arcade.perintah_senpai": "Perintah Senpai",
    "arcade.ulangi": "Ulangi",
    "arcade.mulai_hint": "Tekan Mulai Shift untuk bekerja.",
    "arcade.mulai": "Mulai Shift",
    "arcade.cobagi": "Coba Shift Baru",
    "arcade.level_hell": "Hell",
    "arcade.level_normal": "Normal",
    "arcade.level_sulit": "Sulit",
    "arcade.ketuk_rak": "② Ketuk rak tujuannya (tidak perlu digeser).",
    "arcade.pilih_barang": "① Ketuk barang di meja kerja.",
    "arcade.salah_harusnya": "Salah. Harusnya:",
    "arcade.waktu_habis": "Waktu habis!",
    "arcade.sempurna": "Sempurna! Kalimat selesai.",
    "arcade.butuh": "Urutan ini butuh",
    "arcade.susun": "Susun kalimatnya",
    "arcade.suara": "Efek suara",
    "arcade.ketuk_berurutan": "Ketuk kartu berurutan…",
    "arcade.evaluasi": "Catatan ulangan",
    "arcade.bersihkan": "Bersihkan",
    "arcade.nyawa": "Nyawa",
    "arcade.rekor": "Rekor",
    "arcade.pesanan": "Pesanan",
    "arcade.shift_selesai": "Shift Selesai!",
    "arcade.skor_akhir": "Skor Akhir",
    "arcade.kombo_terbaik": "Kombo Terbaik",
    "arcade.fever": "FEVER! Skor 2x",
    "arcade.bonus_cepat": "Cepat",
    "arcade.langkah": "Langkah",
    "arcade.batal_satu": "Batal 1",
    "arcade.soal_lain": "Soal Lain",
    "arcade.kalimat_selesai": "Kalimat",
    "arcade.papan_skor": "Papan Skor",
    "arcade.antrian": "Antrian pelanggan",
    "arcade.pelanggan_kabur": "Pelanggan pergi — pesanan hangus",
    "arcade.anda": "Anda",
    /* Struktur shift (2026-11-05). Kunci baru WAJIB ada di kedua kamus:
       `i18n.keys.test.ts` hanya memeriksa kunci yang dipakai lewat `t('…')`,
       dan tanpa entri JP siswa Jepang akan melihat teks Indonesia. */
    "arcade.tingkat": "Tingkat",
    "arcade.tk_magang": "Magang",
    "arcade.tk_reguler": "Reguler",
    "arcade.tk_veteran": "Veteran",
    "arcade.pendapatan": "Pendapatan",
    "arcade.gelombang": "Gelombang",
    "arcade.rak": "Rak",
    "arcade.meja": "Meja kerja",
    "arcade.nilai": "Nilai shift",
    "arcade.akurasi": "Akurasi",
    "arcade.bonus_shift": "Bonus shift",
    "arcade.sisa_waktu": "Sisa waktu",
    "arcade.latih_salah": "Latih yang salah",
    "arcade.tutor_judul": "Cara kerja",
    "arcade.tutor_1": "① Dengar perintah senpai — boleh diulang.",
    "arcade.tutor_2": "② Ketuk barangnya di meja kerja.",
    "arcade.tutor_3": "③ Ketuk rak tujuannya. Selesaikan semua pesanan = shift selesai.",
    "arcade.mengerti": "Mengerti",
    "arcade.rekor_baru": "Rekor baru!",
    "arcade.nyawa_habis": "Nyawa habis",
    "arcade.bonus_kalimat": "bonus kalimat",
    "arcade.kalimat_gagal": "Waktu habis. Kalimatnya:",
    "kotoba.akurasi": "Akurasi",
    "kotoba.kombo_maks": "Kombo Terbaik",
    "kotoba.papan_skor": "Papan Skor",
    "kotoba.fever": "FEVER",
    "admin.papan_skor_semua_kelas": "Semua Kelas",
    "admin.papan_skor_tertinggi": "Tertinggi",
    "kotoba.gelar_kohai": "Kohai Baru",
    "kotoba.gelar_senpai": "Senpai Rajin",
    "kotoba.gelar_master": "Master Kotoba",
    "kotoba.gelar_siap": "Siap Berangkat Jepang",
    "kotoba.sumber_n5": "N5",
    "kotoba.hanya_lemah": "Ulangi yang lemah",
    "kotoba.bab_dari": "dari bab",
    "kotoba.bab_sampai": "sampai bab",
    "kotoba.bab": "Bab",
    /* Sumber latihan: bank buku (Minna no Nihongo 1–50) atau 16 bidang kerja
       SSW. Dua tombol, bukan satu daftar gabungan — lihat catatan `Sumber` di
       KotobaGame. */
    "kotoba.sumber_label": "Pilih sumber latihan",
    "kotoba.sumber_minna": "Buku (Bab 1–50)",
    "kotoba.sumber_ssw": "Bidang Kerja (SSW)",
    "kotoba.filter_bidang": "Pilih bidang kerja",
    "kotoba.filter_kategori": "Pilih kategori kerja",
    "kotoba.semua_kategori": "Semua kategori",
    /* Lima kategori kerja SSW. Urutannya mengikuti alur belajar di lapangan:
       alat dulu, lalu tindakan, lalu keselamatan, mutu, dan dokumen. */
    "kotoba.cat_alat": "Alat & bahan",
    "kotoba.cat_kerja": "Tindakan kerja",
    "kotoba.cat_aman": "Keselamatan & higiene",
    "kotoba.cat_mutu": "Mutu & pengelolaan",
    "kotoba.cat_kantor": "Dokumen & komunikasi",
    "kotoba.ssw_memuat": "Memuat kosakata bidang…",
    "kotoba.ssw_kosong": "Kosakata bidang ini belum tersedia.",
    "kotoba.filter_jenis": "Pilih jenis kata",
    "kotoba.semua_jenis": "Semua jenis",
    "kotoba.pos_verb": "Kata kerja",
    "kotoba.pos_adj": "Kata sifat",
    "kotoba.pos_noun": "Kata benda",
    "kotoba.pos_other": "Lainnya",
    "kotoba.filter_arah": "Pilih arah soal",
    "kotoba.arah_jp_id": "Jepang → Indonesia",
    "kotoba.arah_id_jp": "Indonesia → Jepang",
    "kotoba.kosong": "Tidak ada kosakata untuk filter ini.",
    "kotoba.reset_filter": "Hapus semua filter",
    "kotoba.nyawa": "Nyawa",
    "kotoba.skor": "Skor",
    "kotoba.sisa_waktu": "Sisa waktu",
    "kotoba.pilih_kotoba": "Pilih kosakata yang tepat",
    "kotoba.dengarkan": "Dengarkan suara Jepang",
    "kotoba.ketik_label": "Tulis cara bacanya (romaji)",
    "kotoba.periksa": "Periksa",
    "kotoba.lihat_kunci": "Lihat kunci jawaban",
    "kotoba.benar": "Benar!",
    "kotoba.salah": "Belum tepat",
    "kotoba.waktu_habis": "Waktu habis",
    "kotoba.petunjuk_papan": "Tekan 1–4 untuk menjawab, atau klik pilihannya.",
    "kotoba.hasil_judul": "Ronde selesai",
    "kotoba.hasil_skor": "Skor",
    "kotoba.hasil_benar": "Benar",
    "kotoba.hasil_ulang": "Kosakata yang perlu diulang",
    "kotoba.ulang_salah": "Ulangi yang salah",
    "kotoba.ronde_baru": "Ronde baru",
    "kotoba.balik_petunjuk": "klik kartu atau tekan Spasi untuk melihat arti",
    "kotoba.sebelumnya": "Sebelumnya",
    "kotoba.berikutnya": "Berikutnya",
    "kotoba.cari_placeholder": "Cari kanji, romaji, atau arti…",
    "kotoba.cari_label": "Cari kosakata",
    "kotoba.cetak": "Cetak / PDF",
    "kotoba.tampil_semua": "Tampilkan semua",
    "kotoba.judul_cetak": "Daftar kosakata pilihan (Minna no Nihongo Bab 1–50)",
    "kotoba.judul_cetak_ssw": "Daftar kosakata bidang kerja (SSW)",
    "kotoba.memuat": "Memuat kosakata…",
    "kotoba.coba_lagi": "Coba lagi",
    "kotoba.galat_muat": "Gagal memuat kosakata. Periksa koneksi lalu coba lagi.",
    "kotoba.galat_sesi": "Sesi tidak valid. Silakan masuk lagi.",
    "kotoba.galat_sesi_admin": "Sesi admin tidak valid. Muat ulang halaman lalu masuk lagi.",
    "kotoba.galat_login": "Password salah atau akun tidak ditemukan.",
    "kotoba.galat_koneksi": "Error koneksi.",
    "kotoba.bank_kosong": "Bank kosakata kosong. Hubungi admin.",
    "kotoba.audio_tidak_ada": "Perangkat ini tidak menyediakan suara Bahasa Jepang.",
    "kotoba.gate_title": "Verifikasi Akun Kandidat",
    "kotoba.gate_desc": "Masuk dengan nomor WhatsApp dan password akun Anda untuk membuka latihan kosakata.",
    "kotoba.gate_wa": "Nomor WhatsApp",
    "kotoba.gate_pass": "Password",
    "kotoba.gate_submit": "Masuk",
    "kotoba.khusus_vip_judul": "Latihan kosakata khusus siswa ASJ",
    "kotoba.khusus_vip_isi": "Fitur ini untuk siswa ASJ (VIP / Kelas LPK). Akun Anda belum terdaftar sebagai siswa — kalau menurut Anda ini keliru, hubungi admin.",

    /* ── Dua tes mandiri (2026-11-06): MBTI & Tes Mata Pra-MCU ─────────── */
    "toolbar.tes_mbti": "Tes MBTI",
    "toolbar.tes_mata": "Tes Mata",
    "doc.title_tes_mbti": "Tes MBTI — ASJ",
    "doc.title_tes_mata": "Tes Mata Pra-MCU — ASJ",
    "ui.tes_mbti": "Tes MBTI",
    "ui.tes_mata": "Tes Mata (Pra-MCU)",
    "admin.tab_tes": "Tes & Uji",
    "tes.memuat": "Memuat status tes…",
    "tes.galat_muat": "Status tes gagal dimuat. Periksa koneksi lalu coba lagi.",
    "tes.coba_lagi": "Coba lagi",
    "tes.khusus_siswa_judul": "Tes ini khusus siswa ASJ",
    "tes.khusus_siswa_isi": "Fitur ini untuk siswa ASJ (VIP / Kelas LPK). Akun Anda belum terdaftar sebagai siswa — kalau menurut Anda ini keliru, hubungi admin.",
    "tes.tertutup_judul": "Tes belum dibuka",
    "tes.tertutup_isi_mbti": "Tes MBTI sedang ditutup. Admin akan membukanya saat jadwalnya tiba, dan semua siswa bisa mengerjakannya bersamaan.",
    "tes.tertutup_isi_mata": "Tes Mata Pra-MCU sedang ditutup. Admin akan membukanya saat jadwalnya tiba.",
    "tes.tertutup_hubungi": "Silakan hubungi admin LPK untuk jadwal pembukaan.",
    "tes.sudah_label": "Sudah dikerjakan",
    "tes.mbti_hasil_baru": "Hasil tes kamu",
    "tes.mbti_skala_0": "Sangat tidak setuju",
    "tes.mbti_skala_1": "Tidak setuju",
    "tes.mbti_skala_2": "Netral",
    "tes.mbti_skala_3": "Setuju",
    "tes.mbti_skala_4": "Sangat setuju",
    "tes.mbti_bidang": "Bidang kerja Jepang yang cocok",
    "tes.mbti_mensetsu": "Saran menghadapi mensetsu",
    "tes.mbti_catatan": "Hasil ini bahan pertimbangan, bukan vonis. Tipe MBTI bisa berubah seiring pengalaman, dan keputusan penempatan tetap mempertimbangkan hasil wawancara serta kemampuan bahasa Jepang.",
    "tes.mbti_selesai": "Lihat hasil",
    "tes.halaman": "Halaman",
    "tes.sebelumnya": "← Sebelumnya",
    "tes.selanjutnya": "Selanjutnya →",
    "tes.menyimpan": "Menyimpan…",
    "tes.galat_simpan": "Hasil gagal disimpan. Periksa koneksi lalu coba lagi.",
    "tes.cv_manual_mbti": "CV AI: kolom MBTI sudah terisi manual, jadi tidak ditimpa. Kamu bisa mengubahnya sendiri di form CV.",
    "tes.cv_manual_mata": "CV AI: kolom mata kanan/kiri sudah terisi manual, jadi tidak ditimpa. Kamu bisa mengubahnya sendiri di form CV.",
    "tes.mata_judul": "Tes Mata Pra-MCU",
    "tes.mata_hasil_baru": "Hasil pemeriksaan mata",
    "tes.mata_ishihara": "Buta warna (Ishihara)",
    "tes.mata_plate_benar": "plate benar",
    "tes.mata_visus": "Ketajaman mata (Landolt)",
    "tes.mata_kanan": "Mata kanan",
    "tes.mata_kiri": "Mata kiri",
    "tes.mata_catatan": "Ini saringan mandiri, bukan pengganti MCU. Hasil dipakai untuk mengarahkan pemeriksaan lebih lanjut, bukan untuk menyatakan diagnosis.",
    "tes.mata_intro_syarat_judul": "Sebelum mulai",
    "tes.mata_intro_syarat_1": "Matikan mode malam / eye comfort / filter cahaya biru.",
    "tes.mata_intro_syarat_2": "Atur kecerahan layar 80–100%.",
    "tes.mata_intro_syarat_3": "Siapkan KTP atau kartu ATM fisik untuk kalibrasi ukuran layar.",
    "tes.mata_intro_alur": "Urutan tes",
    "tes.mata_intro_alur_isi": "Tahap 1: 12 plate Ishihara, 5 detik per plate. Tahap 2: kalibrasi KTP, lalu ketajaman mata kanan dan kiri (Cincin Landolt). Tahap 3: kepekaan kontras. Tahap 4: saringan astigmatisme.",
    "tes.mata_tahap_kontras": "Kontras",
    "tes.mata_kontras": "Kepekaan kontras",
    "tes.mata_kontras_ket": "Cincin akan makin samar. Pilih arah celahnya walau harus menebak — jangan berhenti di tengah.",
    "tes.mata_tidak_yakin": "Tidak yakin / tidak terlihat",
    "tes.mata_tahap_astig": "Saringan astigmatisme",
    "tes.mata_astig": "Saringan astigmatisme",
    "tes.mata_astig_ket": "Tutup satu mata. Lihat kipas garis di bawah dari jarak nyaman — jangan mendekat. Bandingkan ketebalan garisnya.",
    "tes.mata_astig_alt": "Kipas 12 garis untuk saringan astigmatisme",
    "tes.mata_astig_tanya": "Apakah ada arah garis yang terlihat lebih tebal atau lebih gelap?",
    "tes.mata_astig_12": "Jam 12–6 (tegak)",
    "tes.mata_astig_1": "Jam 1–7",
    "tes.mata_astig_2": "Jam 2–8",
    "tes.mata_astig_3": "Jam 3–9 (mendatar)",
    "tes.mata_astig_4": "Jam 4–10",
    "tes.mata_astig_5": "Jam 5–11",
    "tes.mata_astig_sama": "Semua garis tampak sama",
    "tes.mata_astig_perlu": "Perlu diperiksa saat MCU",
    "tes.mata_astig_normal": "Tidak ada garis yang menonjol",
    "tes.mata_tahap": "Tahap",
    "tes.mata_tahap_selesai": "Tahap selesai",
    "tes.mata_tahap1_judul": "Tahap 1 selesai",
    "tes.mata_tahap1_isi": "12 plate buta warna sudah dijawab. Berikutnya: kalibrasi ukuran layar dengan KTP, lalu ketajaman mata.",
    "tes.mata_lanjut_kalibrasi": "Lanjut ke kalibrasi",
    "tes.mata_mengecil": "Cincin akan mengecil bertahap sampai batas pandang Anda — itu normal, bukan tanda tesnya rusak.",
    "tes.mata_atas_kiri": "Atas kiri",
    "tes.mata_atas_kanan": "Atas kanan",
    "tes.mata_bawah_kiri": "Bawah kiri",
    "tes.mata_bawah_kanan": "Bawah kanan",
    "tes.mata_mulai_ishihara": "Mulai Tahap 1 — Tes Buta Warna",
    "tes.mata_plate": "Plate",
    "tes.mata_sisa": "Sisa",
    "tes.mata_plate_alt": "Plate Ishihara",
    "tes.mata_ketik_angka": "Ketik angka yang terlihat",
    "tes.mata_pilih_angka": "Pilih angka yang terlihat",
    "tes.mata_ulang": "Tes Ulang",
    "tes.mata_ulang_ket": "Hasil baru akan MENGGANTI hasil yang tersimpan sekarang.",
    "tes.mata_ulang_server_lama": "Hasil ulang belum bisa disimpan — server masih memakai versi lama. Coba lagi setelah pembaruan.",
    "tes.mata_tidak_ada": "Tidak ada angka",
    "tes.mata_jawab": "Jawab & lanjut",
    "tes.mata_kalibrasi_judul": "Kalibrasi ukuran layar",
    "tes.mata_kalibrasi_isi": "Tempelkan KTP atau kartu ATM fisik di atas kotak biru, lalu geser slider sampai lebarnya persis sama dengan lebar kartu (85,6 mm).",
    "tes.mata_kalibrasi_kotak": "Lebar KTP (85,6 mm)",
    "tes.mata_kalibrasi_slider": "Lebar kotak kalibrasi",
    "tes.mata_jarak_hp": "HP — jarak 50 cm",
    "tes.mata_jarak_pc": "Laptop/PC — jarak 100 cm",
    "tes.mata_mulai_landolt": "Mulai Tahap 2 — Tes Ketajaman",
    "tes.mata_tutup_kiri": "Mata kanan diuji — tutup mata kiri",
    "tes.mata_tutup_kanan": "Mata kiri diuji — tutup mata kanan",
    "tes.mata_target": "Target visus",
    "tes.mata_cincin_alt": "Cincin Landolt",
    "tes.mata_terlalu_kecil": "Layar ini terlalu kecil untuk level ini — ukuran cincin di bawah 6 px. Hasil di level ini hanya indikatif.",
    "tes.mata_pilih_arah": "Pilih arah celah cincin",
    "tes.mata_atas": "Atas",
    "tes.mata_bawah": "Bawah",
    "tes.mata_kiri_arah": "Kiri",
    "tes.mata_kanan_arah": "Kanan",
    "tes.admin_judul": "Tes & Uji",
    "tes.uji_judul": "Mode uji — coba fitur siswa",
    "tes.uji_ket": "Buka halaman yang sama dengan yang dilihat siswa, tanpa keluar dari akun admin. Hasil percobaan tidak disimpan: skor game tidak dikirim dan hasil tes tidak ditulis ke data siswa.",
    "tes.uji_wa_label": "Nomor WA untuk percobaan",
    "tes.uji_wa_hint": "Dipakai sebagai identitas saat halaman dibuka. Isi nomor sendiri atau nomor uji khusus — bukan nomor siswa asli.",
    "tes.uji_tidak_disimpan": "Mode uji: hasil ini hanya ditampilkan, tidak disimpan ke data siswa.",
    "ui.tes_iq": "Asesmen Penalaran",
    "doc.title_tes_iq": "Asesmen Penalaran — ASJ",
    "toolbar.tes_iq": "Asesmen Penalaran",
    "tes.tertutup_isi_iq": "Asesmen Penalaran sedang ditutup. Admin akan membukanya saat jadwalnya tiba.",
    "tes.admin_iq_judul": "Asesmen Penalaran",
    "tes.admin_iq_ket": "40 soal, 25 menit, bank 80 soal. Dinilai di server; angka penuh hanya tampil di sini.",
    "tes.admin_kolom_aksi": "Aksi",
    "tes.admin_reset": "Buka ulang",
    "tes.admin_reset_judul": "Hapus hasil agar siswa ini bisa mengerjakan ulang",
    "tes.admin_konfirmasi_reset": "Buka ulang tes untuk {nama}? Hasil lamanya dihapus dan siswa bisa mengerjakan lagi.",
    "tes.admin_galat_reset": "Gagal membuka ulang tes siswa ini.",
    "tes.admin_cv": "CV",
    "tes.admin_tulis_cv": "Tulis ke CV",
    "tes.admin_tulis_cv_judul": "Timpa kolom mata di CV dengan hasil tes ini",
    "tes.admin_konfirmasi_cv": "Tulis hasil tes mata ke CV {nama}?\nCV sekarang: {cv}\nMenjadi: {tes}",
    "tes.admin_galat_cv": "Gagal menulis ke CV.",
    "tes.iq_hasil": "Hasil asesmen penalaran",
    "tes.hasil_baru": "HASIL BARU",
    "tes.iq_admin_angka": "Angka penuh — khusus admin (mode uji, tidak disimpan)",
    "tes.iq_subskor": "Subskor per bagian (1–5)",
    "tes.iq_kekuatan": "Kekuatan",
    "tes.iq_latihan": "Yang perlu dilatih",
    "tes.iq_sisa": "Sisa",
    "tes.iq_waktu_habis": "Waktu habis — jawaban dikirim otomatis.",
    "tes.iq_sebelumnya": "Sebelumnya",
    "tes.iq_berikutnya": "Berikutnya",
    "tes.iq_kirim": "Kirim jawaban",
    "tes.iq_verbal": "Verbal",
    "tes.iq_numerik": "Numerik",
    "tes.iq_spasial": "Spasial",
    "tes.iq_logika": "Logika",
    "tes.admin_mbti_judul": "Tes MBTI",
    "tes.admin_mbti_ket": "40 soal kepribadian. Saat dibuka, semua siswa ASJ bisa mengerjakannya.",
    "tes.admin_mata_judul": "Tes Mata",
    "tes.admin_mata_ket": "Ishihara + Cincin Landolt. Saringan mandiri sebelum MCU.",
    "tes.admin_aktif": "AKTIF",
    "tes.admin_nonaktif": "MATI",
    "tes.admin_status_buka": "Terbuka untuk semua siswa ASJ.",
    "tes.admin_status_tutup": "Tertutup — siswa melihat ajakan menghubungi admin.",
    "tes.admin_hasil": "Hasil tes",
    "tes.admin_baris": "baris",
    "tes.admin_kosong": "Belum ada siswa yang mengerjakan.",
    "tes.admin_memuat": "Memuat…",
    "tes.admin_segarkan": "Segarkan",
    "tes.admin_filter": "Saring jenis tes",
    "tes.admin_filter_semua": "Semua tes",
    "tes.admin_kolom_nama": "Nama",
    "tes.admin_kolom_jenis": "Jenis",
    "tes.admin_kolom_ringkasan": "Ringkasan",
    "tes.admin_kolom_tanggal": "Tanggal",
    "tes.admin_galat_muat": "Gagal memuat pengaturan & hasil tes.",
    "tes.admin_galat_simpan": "Gagal menyimpan pengaturan tes.",

    /* ── Kotak masuk kandidat (2026-11-06) ─────────────────────────────── */
    "notif.judul": "Kotak masuk",
    "notif.belum": "belum dibaca",
    "notif.tandai_semua": "Tandai semua dibaca",
    "notif.kosong": "Belum ada pemberitahuan. Kabar tentang berkas dan jadwal akan muncul di sini.",
    "notif.lihat_semua": "Lihat semua",
    "notif.ringkas": "Ringkas",
    "notif.memuat": "Memuat…",
    "notif.galat": "Gagal memuat pemberitahuan. Coba muat ulang halaman.",
    "notif.aktifkan": "Aktifkan notifikasi",
    "notif.aktif": "Notifikasi aktif di perangkat ini.",
    "notif.ditolak": "Notifikasi diblokir untuk situs ini. Buka pengaturan situs di browser untuk mengizinkannya lagi.",
    "notif.tidak_didukung": "Browser ini belum mendukung notifikasi. Kotak masuk tetap bisa dibaca di sini.",
    "notif.ios_install": "Di iPhone/iPad: buka menu Bagikan, pilih “Tambah ke Layar Utama”, lalu buka aplikasinya dari ikon tersebut untuk mengaktifkan notifikasi.",
    "notif.izin_ket": "Aktifkan notifikasi supaya kamu langsung tahu saat berkas direview atau jadwal mendekat.",
    "notif.hapus": "Hapus",
    "notif.bersihkan": "Bersihkan",
    "notif.galat_hapus": "Gagal menghapus pemberitahuan. Coba lagi.",
    "notif.ke": "Buka",
    "ui.alasan_tolak": "Alasan",

    /* ── Notifikasi perangkat admin (2026-11-06) ───────────────────────── */
    "notif.admin_judul": "Notifikasi perangkat ini",
    "notif.admin_ket": "Aktifkan agar panel ini menerima pemberitahuan saat ada lamaran baru, berkas diunggah, atau biodata diperbarui.",
    "notif.admin_perangkat": "perangkat terdaftar",
    "notif.admin_belum": "Belum ada perangkat admin yang terdaftar — pemberitahuan tidak akan sampai.",
    "notif.admin_aktifkan": "Aktifkan notifikasi",
    "notif.admin_daftarkan": "Daftarkan perangkat ini",
    "notif.admin_aktif": "Notifikasi aktif di perangkat ini.",
    "notif.admin_ditolak": "Notifikasi diblokir untuk situs ini. Buka pengaturan situs di browser untuk mengizinkannya lagi.",
    "notif.admin_tidak_didukung": "Browser ini tidak mendukung notifikasi.",
    "notif.admin_sw": "Service worker belum aktif. Muat ulang halaman lalu coba lagi.",
    "notif.admin_gagal": "Pendaftaran perangkat gagal. Coba lagi sebentar.",
    /* ── Simulasi tes matematika (/matematika) ──────────────────────────────
       Gerbang & keadaan sama dengan /kotoba: kuncinya sengaja dipisah supaya
       mengubah kalimat satu halaman tidak menggeser halaman lain. */
    "toolbar.matematika": "Tes Matematika",
    "matematika.gate_title": "Verifikasi Akun Kandidat",
    "matematika.gate_desc": "Masuk dengan nomor WhatsApp dan password akun kandidat Anda untuk membuka simulasi ini.",
    "matematika.gate_wa": "Nomor WhatsApp",
    "matematika.gate_pass": "Password",
    "matematika.gate_submit": "Masuk",
    "matematika.galat_sesi": "Sesi tidak valid. Silakan masuk ulang.",
    "matematika.galat_sesi_admin": "Sesi admin tidak valid. Muat ulang halaman lalu masuk lagi.",
    "matematika.khusus_vip_judul": "Simulasi matematika khusus siswa ASJ",
    "matematika.khusus_vip_isi": "Fitur ini untuk siswa ASJ (VIP / Kelas LPK). Akun Anda belum terdaftar sebagai siswa — kalau menurut Anda ini keliru, hubungi admin.",
    "matematika.memuat": "Memuat bank soal…",
    "matematika.galat_muat": "Bank soal gagal dimuat. Periksa koneksi lalu coba lagi.",
    "matematika.bank_kosong": "Bank soal kosong. Coba lagi sebentar.",
    "matematika.coba_lagi": "Coba lagi",
    "matematika.rekor": "Rekor terbaik",
    "matematika.papan_skor": "Papan Skor",
    "matematika.belum_ada": "Belum ada",
    "matematika.target": "Target pabrik: akurasi ≥ 85%",
    "matematika.pilih_modul": "Pilih modul tes",
    "matematika.pilih_kesulitan": "Tingkat kesulitan",
    "matematika.pilih_format": "Format pengujian",
    "matematika.diff_easy": "Mudah",
    "matematika.diff_medium": "Sedang",
    "matematika.diff_hard": "Sulit",
    "matematika.diff_mixed": "Campur",
    "matematika.format_ujian": "Simulasi ujian",
    "matematika.format_ujian_ket": "Berbatas waktu, tanpa pembahasan di tengah",
    "matematika.format_latihan": "Mode latihan",
    "matematika.format_latihan_ket": "Tanpa hitungan waktu, pembahasan tiap salah",
    "matematika.mulai": "Mulai tes",
    "matematika.kat_campur": "Simulasi Seleksi",
    "matematika.kat_campur_ket": "Campuran semua jenis soal, makin sulit di akhir.",
    "matematika.kat_campur_jp": "総合",
    "matematika.rekap_kategori": "Rekap per jenis",
    "matematika.kat_ketelitian": "Ketelitian (hitung beda)",
    "matematika.kat_ketelitian_ket": "Dua deret angka; hitung posisi yang berbeda.",
    "matematika.kat_verbal": "Verbal (analogi)",
    "matematika.kat_verbal_ket": "Hubungan kata; pilih pasangan yang setara.",
    "matematika.kat_silogisme": "Silogisme",
    "matematika.kat_silogisme_ket": "Dua premis; pilih kesimpulan yang pasti benar.",
    "matematika.kat_figural": "Figural (spasial)",
    "matematika.kat_figural_ket": "Rotasi, pencerminan, dan pola gambar.",
    "matematika.profil_psiko": "Profil psikotes",
    "matematika.profil_ket": "Benar / total per kemampuan",
    "matematika.dim_kecepatan": "Kecepatan hitung",
    "matematika.dim_ketelitian": "Ketelitian",
    "matematika.dim_penalaran": "Penalaran",
    "matematika.dim_verbal": "Verbal",
    "matematika.dim_spasial": "Spasial",
    "matematika.dim_aplikasi": "Aplikasi kerja",
    "matematika.kat_kraepelin": "Hitung cepat (kraepelin)",
    "matematika.kat_kraepelin_ket": "Penjumlahan 1 digit, tulis angka satuannya saja.",
    "matematika.kat_kabataku": "Urutan operasi",
    "matematika.kat_kabataku_ket": "Kali dan bagi didahulukan, termasuk kurung dan bilangan negatif.",
    "matematika.kat_deret": "Deret angka",
    "matematika.kat_deret_ket": "Pola bertingkat, geometri, selang-seling, dan Fibonacci.",
    "matematika.kat_satuan": "Konversi satuan",
    "matematika.kat_satuan_ket": "cm, m, kg, gram, jam, menit, liter, dan ton.",
    "matematika.kat_logika": "Penalaran & perbandingan",
    "matematika.kat_logika_ket": "Mana yang terbesar, rasio senilai, dan waktu kerja.",
    "matematika.kat_cerita": "Soal cerita pabrik",
    /* Empat modul bergaya SPI 非言語 — inti tes seleksi Jepang. */
    "matematika.kat_gyakusan": "Hitung balik (四則逆算)",
    "matematika.kat_gyakusan_ket": "8 × □ = 56. Cari angka yang hilang, seperti tes seleksi Jepang.",
    "matematika.kat_sansu": "Penalaran angka (数的推理)",
    "matematika.kat_sansu_ket": "Untung-rugi, kecepatan, dua jenis kaki, usia, kerja bersama, kadar larutan.",
    "matematika.kat_suiri": "Penalaran logis (判断推理)",
    "matematika.kat_suiri_ket": "Himpunan beririsan, urutan finis, dan uraian koin.",
    "matematika.kat_baai": "Kombinasi & peluang (場合の数)",
    "matematika.kat_baai_ket": "Aturan perkalian, susunan duduk, dan cara memilih tim.",
    "matematika.kat_cerita_ket": "Target produksi, lembur, QC, packing, dan stok gudang.",
    "matematika.soal": "soal",
    "matematika.detik": "detik",
    "matematika.nomor": "Nomor",
    "matematika.akurasi": "Akurasi",
    "matematika.sisa_waktu": "Sisa waktu",
    "matematika.mode": "Mode",
    "matematika.santai": "Santai",
    "matematika.jawaban_anda": "Jawaban Anda",
    "matematika.kirim": "Kirim jawaban",
    "matematika.min": "± Min",
    "matematika.hapus": "Hapus",
    "matematika.petunjuk_kraepelin": "Ambil angka satuannya saja (8+7=15 → 5)",
    "matematika.petunjuk_papan": "Numpad papan ketik bisa dipakai langsung",
    "matematika.benar": "Benar",
    "matematika.salah": "Salah",
    "matematika.pembahasan": "Pembahasan & cara cepat",
    "matematika.lanjut": "Lanjut ke soal berikutnya",
    "matematika.batalkan": "Batalkan tes",
    "matematika.hasil_s": "Sangat siap",
    "matematika.hasil_a": "Lolos standar",
    "matematika.hasil_b": "Perlu peningkatan",
    "matematika.hasil_c": "Ulangi latihan",
    "matematika.komentar_s": "Ketelitian dan kecepatan berhitung Anda sudah setara standar industri Jepang. Pertahankan.",
    "matematika.komentar_a": "Anda memenuhi batas aman seleksi matematika dasar. Tingkatkan kecepatan agar lebih unggul.",
    "matematika.komentar_b": "Masih ada kesalahan pada hitungan sederhana. Di pabrik Jepang satu angka salah bisa berarti barang cacat — latih fokus Anda.",
    "matematika.komentar_c": "Jangan menyerah. Pakai mode latihan untuk memahami urutan operasi dan aturan kraepelin, lalu ulangi ujiannya.",
    "matematika.skor": "Skor",
    "matematika.benar_total": "Benar / total",
    "matematika.kecepatan": "Kecepatan",
    "matematika.detik_soal": "detik/soal",
    "matematika.evaluasi": "Evaluasi soal & jawaban",
    "matematika.perlu_evaluasi": "soal perlu evaluasi",
    "matematika.sempurna": "Sempurna — semua soal dijawab benar.",
    "matematika.kunci": "Kunci",
    "matematika.ulangi": "Ulangi tes",
    "matematika.ganti_modul": "Ganti modul",
    "matematika.suara": "Suara",
    "ui.kotoba_practice": "Latihan Kosakata",
    "ui.arcade_practice": "Arcade Jepang (Genba & Combo)",
    "ui.matematika_practice": "Tes Matematika & Psikotes",
    "auth.belum_punya_akun": "Belum punya akun?",
    "toolbar.apply": "Form Lamaran",
    "toolbar.master": "CV Master",
    "toolbar.share": "Share Loker",
    "bottomnav.cari": "Cari",
    "bottomnav.loker": "Loker",
    "bottomnav.pelamar": "Pelamar",
    "bottomnav.mail": "Mail",
    "bottomnav.wa": "WA",
    "bottomnav.config": "Pengaturan",
    "bottomnav.dashboard": "Dashboard",
    "bottomnav.keluar": "Keluar",
    "bottomnav.menu": "Menu",
    "cv.field_nama": "Nama Lengkap",
    "cv.field_tmp_lahir": "Tempat Lahir",
    "cv.field_tgl_lahir": "Tgl Lahir",
    "cv.field_usia": "Usia",
    "cv.field_gender": "Gender",
    "cv.field_agama": "Agama",
    "cv.field_alamat": "Alamat Lengkap",
    "cv.field_alamat_jp": "Alamat (Kanji / 〒)",
    "cv.field_email": "Email Aktif",
    "cv.field_wa": "No WA",
    "cv.field_status_nikah": "Status Nikah",
    "cv.field_status_nikah_jp": "Status Nikah (JP)",
    "cv.field_pendidikan": "Pendidikan",
    "cv.field_tb_bb": "TB / BB",
    "cv.field_goldar": "Gol. Darah",
    "cv.field_tgn_dominan": "Tgn Dominan",
    "cv.field_tahan_ac": "Bekerja di Cuaca Dingin?",
    "cv.field_mata_kanan": "Mata Kanan",
    "cv.field_mata_kiri": "Mata Kiri",
    "cv.field_butawarna": "Buta Warna",
    "cv.field_bhs_jepang": "Bhs Jepang",
    "cv.field_promo_diri": "Promosi Diri",
    "cv.field_keahlian": "Keahlian Khusus",
    "cv.field_alasan_bidang": "Alasan Memilih Bidang",
    "cv.field_rencana_pulang": "Rencana Setelah Pulang",
    "cv.field_target_pribadi": "Target Pribadi",
    "cv.field_tujuan_jepang": "Tujuan Kerja di Jepang",
    "cv.upload_foto": "Pas Foto",
    "cv.upload_jft": "Sertifikat JFT",
    "cv.upload_ssw": "Sertifikat SSW",
    "cv.upload_sim": "SIM A",
    "cv.field_laka": "Kecelakaan",
    "cv.field_riwayat_jp": "Pernah ke Jepang?",
    "cv.field_kelebihan": "Kelebihan / 長所",
    "cv.field_kekurangan": "Kekurangan / 短所",
    "cv.field_lama_jp": "Lama di Jepang",
    "cv.field_target_gaji": "Gaji (Yen)",
    "cv.field_target_nabung": "Tabungan",
    "cv.field_nilai_jp": "Nilai",
    "cv.field_lisensi_ssw": "Lisensi/SSW",
    "cv.field_kenalan_nama_id": "Nama (ID)",
    "cv.field_kenalan_nama_jp": "Nama (JP)",
    "cv.field_kenalan_hub_id": "Hubungan (ID)",
    "cv.field_kenalan_hub_jp": "Hubungan (JP)",
    "cv.field_kenalan_kerja_id": "Pekerjaan (ID)",
    "cv.field_kenalan_kerja_jp": "Pekerjaan (JP)",
    "cv.field_kenalan_usia": "Usia",
    "cv.field_kenalan_alamat_id": "Alamat (ID)",
    "cv.field_kenalan_alamat_jp": "Alamat (JP)",
    "cv.upload_ktp": "KTP",
    "cv.upload_kk": "Kartu Keluarga (KK)",
    "cv.upload_ijazah_sd": "Ijazah SD",
    "cv.upload_ijazah_smp": "Ijazah SMP",
    "cv.upload_ijazah_sma": "Ijazah SMA",
    "cv.upload_ijazah_univ": "Ijazah Universitas",
    "cv.doc_exists": "Sudah ada",
    "ai_cv.sec_identitas": "1. Identitas & Kontak",
    "ai_cv.sec_fisik": "2. Fisik & Ukuran",
    "ai_cv.sec_medis": "3. Medis & Kebiasaan",
    "ai_cv.sec_jiko": "4. Jiko PR & Wawancara",
    "ai_cv.sec_pendidikan": "Pendidikan",
    "ai_cv.sec_pekerjaan": "Pekerjaan",
    "ai_cv.sec_keluarga": "Keluarga (KK)",
    "ai_cv.sec_kenalan": "Kenalan di Jepang",
    "ai_cv.dynamic_ai_data": "Data dinamis dari AI",
    "ai_cv.group_paspor": "Paspor (パスポート)",
    "ai_cv.group_sim": "SIM (運転免許)",
    "ai_cv.group_visa": "Visa & riwayat ke Jepang (ビザ・渡航歴)",
    "ai_cv.row_tambah": "Tambah baris",
    "ai_cv.row_tambah_ujian": "Tambah ujian",
    "ai_cv.row_pendidikan": "Pendidikan",
    "ai_cv.row_pekerjaan": "Pekerjaan",
    "ai_cv.row_keluarga": "Anggota keluarga",
    "ai_cv.row_tingkat": "Tingkat",
    "ai_cv.row_sekolah": "Nama Sekolah (ID)",
    "ai_cv.row_sekolah_jp": "Nama Sekolah (JP)",
    "ai_cv.row_kota": "Kota",
    "ai_cv.row_alasan": "Alasan berhenti (退職理由)",
    "ai_cv.row_status_sekolah": "Status Sekolah",
    "ai_cv.row_jurusan": "Jurusan (ID)",
    "ai_cv.row_jurusan_jp": "Jurusan (JP)",
    "ai_cv.row_perusahaan": "Perusahaan (ID)",
    "ai_cv.row_perusahaan_jp": "Perusahaan (JP)",
    "ai_cv.row_jabatan": "Profesi / jabatan (職種)",
    "ai_cv.row_jabatan_jp": "Jabatan (JP)",
    // Shown inside the suggestion list of ComboSelect when nothing matches, so
    // the candidate is told their text is being kept rather than ignored.
    "ai_cv.combo_hint": "Ketik atau pilih dari daftar…",
    "ai_cv.combo_manual": "Tidak ada di daftar — teks Anda tetap dipakai",
    "ai_cv.row_hubungan": "Hubungan",
    "ai_cv.row_nama": "Nama",
    "ai_cv.row_katakana": "Katakana",
    "ai_cv.row_pekerjaan_anggota": "Pekerjaan",
    // Legacy spelled these "Bulan/Thn Masuk (入学)" / "Bulan/Thn Lulus
    // (卒業)" — the unit is named because a period is now a month+year pair,
    // and a bare "Masuk" reads as a different field from the school name.
    "ai_cv.row_masuk": "Bulan/Thn Masuk",
    "ai_cv.row_lulus": "Bulan/Thn Lulus",
    "ai_cv.row_keluar": "Bulan/Thn Keluar",
    "ai_cv.row_masih_bekerja": "Masih bekerja (在職中)",
    // aria-labels for the two halves of MonthYearField: the visible group label
    // covers "when", these say which control holds which half, so a screen
    // reader does not announce two identically-named dropdowns.
    "cv.field_month": "Bulan",
    "cv.field_year": "Tahun",
    "ai_cv.row_gaji": "Gaji",
    "ai_cv.btn_saving": "Menyimpan…",
    "ai_cv.btn_uploading": "Mengunggah dokumen…",
    "ai_cv.btn_saving_db": "Menyimpan data…",
    "ai_cv.btn_saved": "Tersimpan",
    /* Tombol mode admin: menyalin /ai-cv?wa=<nomor> untuk SATU kandidat. */
    "ai_cv.share_link": "Salin link CV",
    "ai_cv.share_link_copied": "Link CV disalin. Kirim ke kandidat lewat WA — dia masuk dengan nomor + password-nya sendiri.",
    "ai_cv.share_link_no_wa": "Nomor WA kandidat belum ada, jadi link belum bisa dibuat.",
    "ai_cv.manual_hint": "Edit manual aktif — koreksi langsung jika ada yang salah.",
    "ai_cv.bot_greeting": "Halo! Saya Qween Jeklin, HRD ASJ. Saya akan membantu mengisi CV Jepangmu. Silakan ceritakan tentang dirimu!",
    "candidate.badge_gold_title": "Master Profil Lengkap (Gold Crown)",
    // Silver ada di sini karena DULU tidak ada: gold dan bronze sudah pakai
    // t() di CandidateDash.tsx, tapi badge perak-nya hardcode. Jadi hanya
    // silver yang selalu berbahasa Indonesia untuk user JP.
    "candidate.badge_silver_title": "Profil Lengkap (Silver)",
    "candidate.badge_bronze_title": "Pendaftar Terverifikasi (Bronze)",
    // ── LevelCard: kelengkapan berkas disajikan sebagai "level" ──────────
    // SENGAJA tidak memakai kata "skor"/"peringkat"/"XP". Angka ini mengukur
    // KELENGKAPAN BERKAS SENDIRI, bukan peluang diterima — dan kandidat tidak
    // boleh melihat angka yang bisa dibaca begitu. Lihat catatan di
    // src/components/candidate/LevelCard.tsx §ATURAN.
    "candidate.level_label": "Kelengkapan Profil",
    "candidate.level_empty": "Belum Dimulai",
    "candidate.level_bronze": "Terdaftar",
    "candidate.level_silver": "Setengah Jalan",
    "candidate.level_gold": "Profil Lengkap",
    "candidate.level_mini": "Profil",
    "candidate.level_master": "Master Profil",
    "candidate.level_next_before": "Kurang",
    "candidate.level_next_after": "lagi untuk naik tingkat.",
    // ── Pemandu langkah (StepGuide.tsx) ──
    // Satu kartu yang menjawab "apa satu hal berikutnya?". Tidak ada angka skor
    // di sini: kata-katanya menyebut FORMULIR, bukan penilaian. Jangan tambahkan
    // "skor", "peringkat", "peluang", atau "lolos" — lihat §6.2 di
    // docs/ILLUSTRATION_SPEC.md dan catatan di StepGuide.tsx.
    "candidate.step_label": "Langkah Berikutnya",
    "candidate.step_berkas_title": "Lengkapi berkas yang kurang",
    "candidate.step_berkas_body": "Ada berkas yang belum diunggah. Unggah sekarang supaya tidak menumpuk di akhir.",
    "candidate.step_mini_title": "Isi data dasar di Profil",
    "candidate.step_mini_body": "Mulai dari data dasar: jenis kelamin, usia, pendidikan, dan kemampuan bahasa.",
    "candidate.step_master_title": "Lengkapi Master Profil",
    "candidate.step_master_body": "Detail biodata, alamat, dan data paspor masih ada yang kosong.",
    "candidate.step_done_title": "Profil kamu sudah lengkap",
    "candidate.step_done_body": "Semua bagian sudah terisi. Periksa lowongan terbaru sambil menunggu kabar dari admin.",
    "candidate.btn_preview_cv": "Preview Desain CV",
    "candidate.btn_upload_revise": "Upload Revise",
    "candidate.btn_change_pass": "Ganti Password",
    "candidate.btn_cv_mini": "Profil",
    "candidate.btn_master": "Master Profil",
    "candidate.btn_esign": "E-Sign & Naitei",
    "candidate.btn_schedule": "Jadwal",
    "candidate.btn_practice": "Latihan Wawancara",
    "candidate.btn_public": "Lihat Loker Publik",
    "candidate.btn_chat_wa": "Chat WA Admin",
    "ai.placeholder_wa": "WA kandidat",
    "ai.placeholder_bidang": "Bidang SSW",
    "ai.model_ready": "Model Wawancara siap",
    "input.placeholder_auto": "Ketik Nama / WA untuk auto-fill...",
    "db.placeholder_search": "Cari ID, TSK, Pekerjaan...",
    "db.empty": "Tidak ada data.",
    "pelamar.placeholder_search": "Cari Nama, Code, Tahapan...",
    "wa.fallback_msg": "Halo Admin ASJ, saya tertarik lowongan ",
    "wa.fallback_msg2": "Ketik Nama Orang Tua/Wali|628xxxxxxxxxx",
    "wa.nama_siswa": "Nama Siswa",
    "wa.ortu_wali": "Orang Tua/Wali",
    "admin.model_wawancara": "Model Wawancara - ",
    "admin.close_sidebar": "Tutup sidebar",
    "admin.search_mail": "Cari nama / WA / job...",
    "admin.kategori": "Kategori",
    "admin.placeholder_kategori": "MANUFAKTUR",
    "admin.placeholder_syarat": "Usia 18-30, Minimal SMA...",
    "admin.placeholder_ket": "Keterangan publik...",
    "admin.placeholder_msg_tsk": "Pesan tambahan untuk TSK...",
    "admin.placeholder_08": "08...",
    "admin.placeholder_umum": "UMUM atau Ketik Kode",
    "admin.announce_ph": "Ketik pengumuman di sini...",
    /* Catatan hapus dipindah dari placeholder ke helper text yang terlihat:
       MEASURED 2026-10-11, placeholder 387px di ruang 191px @390px (potong 196px)
       — klausa "(Kosongkan untuk menghapus)" hilang total, padahal ia satu-satunya
       tempat perilaku hapus didokumentasikan. Helper text membungkus, jadi muat. */
    "admin.announce_clear_hint": "Kosongkan lalu Simpan untuk menghapus pengumuman.",
    "admin.custom_lokasi": "Ketik manual lokasi lainnya...",
    "admin.custom_syarat": "Ketik manual syarat lainnya...",
    "admin.custom_dokumen": "Ketik dokumen lain...",
    "admin.wa_undangan_title": "Undangan Grup WhatsApp Kelas",
    "admin.wa_undangan_desc": "Kirim undangan Grup WA ke Orang Tua/Wali",
    "admin.wa_template_name": "NAMA TEMPLATE (Kategori)",
    "admin.wa_template_ph": "Contoh: Jadwal Interview",
    "admin.ai_confused": "Jeklin bingung nih!",
    "admin.ai_conn_error": "Error koneksi.",
    "admin.ai_parse_failed": "Gagal parse.",
    "admin.ai_score": "Skor: ",
    "admin.ai_recommendation": "Rekomendasi: ",
    "toast.error_prefix": "Error: ",
    "toast.failed_prefix": "Gagal: ",
    "cvmini.usia": "Usia",
    "cvmini.tb": "TB (cm)",
    "cvmini.bb": "BB (kg)",
    "cvmini.pendidikan": "Pendidikan",
    "cvmini.jft": "JFT Score",
    "cvmini.ssw": "SSW Score",
    "cvmini.ph_usia": "25",
    "cvmini.ph_tb": "170",
    "cvmini.ph_bb": "65",
    "cvmini.ph_pendidikan": "SMA/SMK",
    "cvmini.ph_jft": "A2/B1",
    "cvmini.ph_ssw": "1/2 level",
    "ui.unduh_file": "Unduh File",
    "ui.unduh": "Unduh",
    "siswa.placeholder_chat": "Ketik balasanmu di sini\u2026",
    "wa.template_ph": "Ketik pesan atau pilih template di atas...",
    "wa.nama_orangtua": "Orang Tua/Wali",
    "wa.nama_siswa_ph": "Nama Siswa",
    "wa.paste_ph": "Nama Orang Tua/Wali|628xxxxxxxxxx",
    "cv.kelebihan": "Kelebihan",
    "cv.kekurangan": "Kekurangan",
    "cv.hobi": "Hobi",
    "cv.motivasi": "Motivasi ke Jepang",
    "master.tgl_lahir": "Tgl Lahir",
    "master.ketik_bidang": "Ketik bidang SSW lain",
    "ai.biodata_updated": "Biodata kandidat berhasil diperbarui!",
    "ai.fill_wa_first": "Isi nomor WA kandidat terlebih dahulu.",
    "ai.no_biodata": "Biodata kandidat tidak ditemukan.",
    "ai.no_results": "Tidak ada hasil ditemukan.",
    "ai.parse_success": "File CV berhasil diparsing!",
    "ai.pick_file_first": "Pilih file CV terlebih dahulu.",
    "ai.read_file_failed": "Gagal membaca file. Coba lagi.",
    "ai.placeholder_admin": "Ketik pesan untuk Jeklin...",
    "ai.sug_analyze": "Analisis CV",
    "ai.sug_check_stage": "Cek Tahapan Kandidat",
    "ai.sug_translate": "Terjemahkan Data",
    "ai.welcome_admin": "Halo Admin! Saya Jeklin, asisten AI. Saya bisa menganalisis CV kandidat, mengecek tahapan, dan menerjemahkan data.",
    "ai.unavailable_title": "Asisten AI sedang tidak tersedia",
    "ai.unavailable_body": "Fitur AI mati sementara — sisa aplikasi tetap berjalan normal. Coba lagi beberapa saat lagi ya!",
    "footer.copyright": "© 2026 PT AMANAH SAKURA JAPAN. ALL RIGHTS RESERVED.",
  // ── Versi build (VersionBadge.astro) ──────────────────────────────────
  // Menjawab "saya masih di build lama atau bukan?". Teks status dilukis JS,
  // jadi kunci ini TIDAK pernah muncul sebagai `data-lang` statis — tetapi
  // `i18n.keys.test.ts` hanya memeriksa kunci yang terpakai, sehingga kunci
  // yang hilang di sini baru terasa sebagai teks mentah di layar.
  "footer.version_label": "Versi",
  "footer.check_update": "Periksa pembaruan",
  "footer.checking": "Memeriksa…",
  "footer.up_to_date": "Terbaru",
  "footer.update_available": "Versi baru tersedia",
  "footer.reload": "Muat ulang",
  // ── Footer: navigasi cepat ────────────────────────────────────────────
  // Five links and three column headings that carried NO key at all — the footer
  // switch to Japanese left them in Indonesian. Only `Lowongan Kerja` was caught,
  // because `i18n.keys.test.ts`'s bare-text scan reports the odd one out and the
  // other seven read as "Indonesian copy that was never translated" rather than
  // as a defect. They are the same defect; all eight get keys.
  //
  // Values match the visible literals verbatim. `Alur Pendaftaran` is shortened
  // from the nav's `Alur` deliberately: the footer link is a wider column and the
  // longer label is what the footer shipped with.
  "footer.nav_heading": "Navigasi",
  "footer.nav_program": "Program",
  "footer.nav_alur": "Alur Pendaftaran",
  "footer.nav_fasilitas": "Fasilitas",
  "footer.nav_tentang": "Tentang Kami",
  "footer.social_heading": "Sosial Media",
  "footer.contact_heading": "Kontak",
  // The paragraph directly UNDER the tagline. It rendered on every page with
  // `showFooter` and carried no key, so it stayed Indonesian in Japanese mode
  // even though the tagline above it is Japanese-only by design — the two sit
  // six lines apart in Footer.astro. Found 2026-09-27 by the bilingual probe.
  "footer.blurb": "LPK pelatihan bahasa & budaya kerja Jepang di Ponorogo. Penempatan dijalankan bersama mitra LPK dan PT (SO) melalui MoU.",
    "footer.tagline": "夢を日本へ",
    "footer.title": "PT Amanah Sakura Japan",
    "form.mf_alkohol": "Minum Alkohol?",
    "form.mf_anak": "Jumlah Anak",
    "form.mf_ssw2": "Sertifikat Lisensi / SSW 2 (特定技能)",
    "login.nama_ph": "Nama lengkap (sesuai KTP)",
    "master.ketik_bidang2": "Ketik bidang SSW lain (2)",
    "toast.draft_saved": "Draft berhasil disimpan!",
    "toast.failed": "Gagal menyimpan data.",
    "toast.link_copied": "Link berhasil disalin!",
    "toast.wa_copied": "Pesan WA berhasil disalin!",
    "ui.checking": "Memeriksa...",
    "ui.click_zoom": "Klik untuk memperbesar",
    "ui.no_students": "Belum ada siswa yang mendaftar.",
    "ui.share_card_title": "DOKUMEN SHARE LOKER",
    "ui.toast_master_incomplete": "Profil Master belum lengkap.",
    "ui.toast_server_conn_failed": "Gagal terhubung ke server.",
    "ui.wa_open_send": "Buka WhatsApp & Kirim",
    "ui.manual_or_template": "-- Ketik Manual / Pilih Template --",
    "ui.toast_wa_invalid_cand2": "Nomor WA kandidat tidak valid!",
    "ui.send_wa_call": "Kirim WA Panggilan",
    "ui.toast_wa_template_saved": "Template WA tersimpan!",
    "ui.manage_wa_templates": "Kelola Template WA Pintar",
    "ui.new_template": "Buat Template Baru",
    "ui.template_name": "NAMA TEMPLATE (Kategori)",
    "ui.template_message": "ISI PESAN WA",
    "ui.template_code_hint": "<strong>Gunakan Kode Ini:</strong><br> &lt;&lt;NAMA&gt;&gt; = Nama Kandidat<br> &lt;&lt;JOB&gt;&gt; = Job yg dilamar<br>",
    "ui.template_saved": "Template Tersimpan",
    "ui.template_edit_title": "Edit Template",
    "ui.template_edit": "Edit",
    "ui.template_delete": "Hapus",
    "ui.template_empty": "Belum ada template. Silakan buat di form sebelah kiri.",
    "ui.save_template": "Simpan Template",
    "ui.toast_error_prefix": "Error: ",
    "ui.featured_badge": "Fitur Khusus",
    "ui.invite_class_wa_desc": "Kirim undangan Grup WA ke Orang Tua/Wali secara massal \u2014 tempel daftar <span class=\"font-mono text-emerald-400\">Nama|WA</span>, isi link grup + pesan (varian dipisah <span class=\"font-mono text-emerald-400\">---</span> bergilir anti-ban), lalu kirim.",
    "ui.kandidat_tujuan": "KANDIDAT TUJUAN",
    "ui.pilih_template_pesan": "PILIH TEMPLATE PESAN",
    "ui.isi_pesan_custom": "ISI PESAN (Bisa Diedit / Custom)",
    "ui.ketik_pesan_ph": "Ketik pesan atau pilih template di atas...",
    "ui.memuat_template": "Memuat template...",
    "ui.confirm_delete_template": "Yakin ingin menghapus template ini?",
    "ui.template_deleted": "Template dihapus",
    "admin.wa_template_name_wajib": "Nama template wajib diisi.",
    "admin.wa_template_ph_nama": "Contoh: Jadwal Interview",
    "admin.wa_template_ph_isi": "Konnichiwa <<NAMA>>,\nJadwal interview untuk posisi <<JOB>>...",
    "ui.preview_unavailable_hint": "Tipe file ini tidak bisa ditampilkan di preview browser — gunakan tombol Unduh.",
    "ui.download": "Unduh",
    "ui.preview_load_failed": "Gagal memuat pratinjau",
    "ui.preview_slow": "Jaringan lambat — berkas masih dimuat…",
    "ui.preview_admin_only_download": "Hanya admin yang bisa mengunduh file ini",
    "ui.open_cv": "BUKA CV",
    "ui.open_jft": "BUKA JFT",
    "ui.open_ssw": "BUKA SSW",
    "ui.open_photo": "BUKA FOTO",
    "share.age_all": "Semua Usia",
    "share.age_yr": "thn",
    "share.empty_msg": "Kandidat untuk job ini akan muncul di sini.",
    "share.empty_title": "Belum Ada Kandidat",
    "share.err_msg": "Silakan periksa kembali link yang diberikan.",
    "share.err_title": "Akses Ditolak",
    "share.filter": "Filter:",
    "share.gen_all": "Semua Gender",
    "share.gen_l": "Laki-laki (L)",
    "share.gen_p": "Perempuan (P)",
    "share.gender_f": "P",
    "share.gender_m": "L",
    "share.jft_all": "Semua Level JFT",
    "share.link_pending": "Menyiapkan link…",
    "share.secure_title": "Secure Candidate Viewer",
    "share.sel_btn": "Kirim Pilihan",
    "share.sel_count": "Kandidat Terpilih",
    "share.select": "Pilih",
    "share.wa_closing": "Mohon tindak lanjutnya. Terima kasih.",
    "share.wa_greet": "Halo Admin ASJ, kami tertarik dengan kandidat berikut untuk Job",
    "ui.select_cv_template": "PILIH TEMPLATE CV",
    "ui.preview_cv": "PRATINJAU CV",
    "ui.generating_cv": "Sedang generate CV...",
    "button.pilih_template_cv": "Pilih Template CV",

    // ─── MasterFullForm: previously hardcoded Indonesian ─────────────────────
    // These rendered in Indonesian even for JP users, because they were literal
    // text in the JSX rather than t() lookups. Grouped by section so the form's
    // screens read in order (identitas → medis → riwayat → keluarga → dokumen).
    "master.form_brand": "ASJ DOSSIER",
    "master.form_sub": "MASTER DATABASE SYSTEM",
    "master.section_identitas": "Identitas Dasar",
    "master.section_medis": "Catatan Medis",
    "master.edu_jenjang": "Jenjang",
    "master.edu_sma": "SMA",
    "master.edu_smk": "SMK",
    "master.edu_ma": "MA (Madrasah Aliyah)",
    "master.edu_sekolah": "Nama Sekolah",
    "master.edu_tahun_awal": "Tahun Awal",
    "master.edu_tahun_akhir": "Tahun Akhir",
    "master.edu_jurusan": "Jurusan",
    "master.edu_alamat": "Kota Sekolah (地域)",
    "master.edu_tambah": "Tambah Pendidikan",
    "master.kerja_perusahaan": "Perusahaan",
    "master.kerja_jabatan": "Jabatan",
    "master.kerja_tahun_awal": "Tahun Awal",
    "master.kerja_tahun_akhir": "Tahun Akhir",
    "master.kerja_masih_bekerja": "Masih bekerja (在職中)",
    "master.kerja_kota": "Kota Kerja (地域)",
    "master.kerja_alasan": "Alasan Berhenti",
    "master.kerja_tambah": "Tambah Pekerjaan",
    "master.fam_hubungan": "Hubungan",
    "master.fam_saudara": "Saudara",
    "master.fam_lainnya": "Lainnya",
    "master.fam_pekerjaan": "Pekerjaan",
    "master.fam_tambah": "Tambah Keluarga",
    "master.fam_title": "Anggota Keluarga (Maks 5)",
    "master.fam_member": "Keluarga",
    "master.status_passport": "Status & Paspor",
    "master.upload_doc_max": "Upload Dokumen (MAX 2MB)",
    "master.darurat_title": "Kontak Darurat (Wajib)",
    "master.darurat_nama": "Nama Kontak Darurat",
    "master.darurat_hubungan": "Hubungan",
    "master.darurat_wa": "No. WA Darurat",
    "master.kenalan_title": "Kenalan di Jepang",
    "master.kenalan_nama": "Nama Kenalan",
    "master.kenalan_hubungan": "Hubungan",
    "master.kenalan_pekerjaan": "Pekerjaan",
    "master.kenalan_alamat": "Alamat di Jepang",
    "master.next": "Lanjut",
    "master.ph_usia_sma": "Usia 18-30, Minimal SMA...",
    "master.ph_istri_ortu": "Istri / Orang Tua",
    "master.ph_kosongkan": "Kosongkan jika tidak ada",
    "master.ph_kosongkan_belum": "Kosongkan jika belum punya",
    "master.ph_misal_30": "Misal: 30",
    "master.ph_teman_saudara": "Teman / Saudara",
    "master.ph_karyawan_mahasiswa": "Karyawan / Mahasiswa",
    "master.ph_kota_prefektur": "Kota / Prefektur (Otomatis diterjemahkan)",

    // ─── Admin forms: previously hardcoded Indonesian ────────────────────────
    "admin.contoh_keterangan": "Keterangan publik...",
    "admin.ph_grup_wa": "Link Grup WA (https://chat…)",
    "admin.ph_jeda_pesan": "Jeda antar pesan (detik)",
    "admin.ph_umum_kode": "UMUM atau Ketik Kode",
    // Pengganti `ph_umum_kode` untuk kolom kode job di Input Manual: tidak ada
    // kategori "UMUM", jadi placeholder-nya menyebut format yang benar saja.
    "admin.ph_kode_job": "Contoh: TG591ASJ atau GJ12ASJ",
    "admin.ph_feedback": "Feedback/catatan untuk kandidat...",
    "admin.edit_data_kandidat": "Edit Data Kandidat",
    "admin.upload_dokumen": "Upload Dokumen",
    "admin.edit_gender": "Gender",
    "admin.edit_tb": "TB (cm)",
    "admin.edit_bb": "BB (kg)",
    "admin.edit_tempat_lahir": "Tempat Lahir",
    "admin.edit_tgl_lahir": "Tanggal Lahir",
    "admin.edit_pendidikan": "Pendidikan",
    "admin.edit_jft": "JFT / JFJ",
    "admin.edit_ssw": "SSW / Bidang",
    "admin.edit_tahapan": "Tahapan",
    "admin.edit_status": "Status",
    "admin.edit_catatan_ext": "Catatan External (untuk kandidat)",
    "admin.manual_cari_title": "CARI KANDIDAT TERDAFTAR (Opsional)",
    "admin.manual_nama": "NAMA LENGKAP",
    "admin.manual_wa": "NO WHATSAPP",
    "admin.manual_job": "JOB DILAMAR (KODE)",
    "admin.manual_perempuan": "PEREMPUAN",
    "admin.manual_tinggi": "Tinggi (CM)",
    "admin.manual_berat": "Berat (KG)",
    "admin.manual_pendidikan": "PENDIDIKAN",
    "admin.manual_pas": "PAS PHOTO (JPG/PNG)",
    "admin.manual_cv": "CV / RIREKISHO (PDF/Excel/Word)",
    "admin.manual_jft_pdf": "JFT (PDF)",
    "admin.manual_ssw_pdf": "SSW (PDF)",
    "admin.manual_jenis_doc": "JENIS DOKUMEN",
    "admin.manual_file": "FILE (PDF/Gambar)",
    "admin.manual_empty": "Tidak ada kandidat di job ini.",
    "admin.rirekisho_title": "DAFTAR RIWAYAT HIDUP",
    "admin.jadwal_loading": "Memuat jadwal...",
    "admin.jadwal_none": "Belum ada jadwal terdekat.",
    "admin.jadwal_nama": "NAMA AGENDA",
    "admin.jadwal_id_loker": "ID LOKER",
    "admin.jadwal_lokasi": "LOKASI / MEDIA ZOOM",
    "admin.jadwal_pengurus": "PENGURUS (TSK)",
    "admin.jadwal_link": "LINK TAUTAN ZOOM (Opsional)",
    "admin.jadwal_col_id": "ID Jadwal",
    "admin.jadwal_col_agenda": "Agenda",
    "admin.jadwal_col_job": "Job / Waktu",
    "admin.jadwal_col_lokasi": "Lokasi / Link",
    "admin.jadwal_empty": "Tidak ada jadwal",

    // ─── Password / CV mini / misc helpers ───────────────────────────────────
    "ui.ph_6_20_karakter": "6-20 karakter",
    "ui.ph_jft_level": "A2 / 120",
    "ui.ph_ssw_bidang": "Kaigo, Pertanian",
    "ui.ph_id": "ID...",
    "ui.ph_jp": "JP...",
    "ui.ph_misal_30": "Misal: 30",
    "admin.jadwal_link_zoom": "Link Zoom",
    "ui.redirecting_login": "Mengalihkan ke halaman login...",
    "ui.access_denied_redirect": "Akses ditolak. Mengalihkan...",
    "ui.upload_custom_template": "Upload Template Kustom",
    "ui.crash_title": "Terjadi Kesalahan (Crash)",
    "form.nomor_wa": "Nomor WhatsApp",

    // ─── Tooltip (title=) — dulu hardcode di atribut ─────────────────────────
    // Atribut mentah TIDAK terlihat oleh guard cakupan kamus (ia hanya memindai
    // t(), data-lang, dan literal berbentuk kunci), jadi teks ini selalu
    // berbahasa Indonesia tanpa pernah memerahkannya. Semuanya terlihat user.
    "admin.tt_lihat_profil": "Lihat profil/CV kandidat",
    "admin.tt_chat_wa": "Chat WA",
    "admin.tt_riwayat_kandidat": "Riwayat kandidat",
    "admin.tt_tandai_gagal": "Tandai gagal & lepas dari job",
    "admin.tt_segera_hadir": "Segera hadir",
    "landing.tt_grup_wa": "Join Grup WhatsApp",
    "landing.tt_cek_kandidat": "Cek List Kandidat Terdaftar",
    "ui.alt_pratinjau": "Pratinjau",
    "ui.alt_pamflet": "Pamflet",

    // ─── 404 (src/pages/404.astro) ───────────────────────────────────────────
    // Added with the page itself. Every data-lang key must exist in BOTH
    // dictionaries or i18n.keys.test.ts fails, which is the point: a key that
    // only exists in `id` renders the key string itself in Japanese.
    "notfound.title": "Halaman tidak ditemukan",
    "notfound.body": "Alamat yang Anda buka tidak ada atau sudah dipindahkan. Periksa kembali tautannya, atau mulai dari halaman lowongan.",
    "notfound.home": "Ke Beranda",
    "notfound.jobs": "Lihat Lowongan",

    // ─── Document titles / <title> ───────────────────────────────────────────
    // WHY THESE EXIST SEPARATELY FROM THE `title=` PROP ON BaseLayout.
    //
    // The <title> tag is SERVER-RENDERED on purpose (see BaseLayout.astro): a
    // crawler and a shared link preview need it in the HTML, and
    // translateDataLang() only runs in the browser. So the server-rendered
    // value stays Indonesian, and that part is correct and unchanged.
    //
    // But nothing ever updated it AFTER hydration, so a reader who chose
    // Japanese kept an Indonesian title in the tab, the bookmark and the
    // history entry — verified 2026-09-27 by loading all 7 routes twice and
    // comparing document.title: 7 of 7 were identical. That is why these keys
    // exist: BaseLayout reads `data-title-key` off <html> and assigns
    // document.title from this dictionary on boot and on every toggle.
    //
    // THE KEY LIVES ON <html>, NOT ON <title>. i18n.keys.test.ts does not parse
    // <title>, but another gate matches `/<title>([\s\S]*?)<\/title>/`, and
    // adding an attribute to that tag would break it. Same reasoning the skill
    // for this defect class records.
    "doc.title_home": "LPK Amanah Sakura Japan — Pelatihan & Penempatan ke Jepang",
    // Ditampilkan oleh `<noscript>` di BaseLayout untuk rute `client:only`
    // (lihat Props.requiresJs). Nilai JP-nya TIDAK TERJANGKAU saat runtime —
    // `<noscript>` hanya dirender ketika skrip mati, jadi `translateDataLang()`
    // tidak pernah bisa menimpanya. Kunci ini tetap ada di kedua kamus karena
    // §7.1 menuntutnya, bukan karena ada pembaca JP yang akan melihatnya.
    "doc.needs_js": "Halaman ini memerlukan JavaScript. Aktifkan JavaScript, lalu muat ulang halaman ini.",
    "doc.title_loker": "Lowongan Kerja — PT Amanah Sakura Japan",
    "doc.title_public": "Lowongan & Layanan — ASJ Portal",
    "doc.title_apply": "ASJ - Form Lamaran Kerja",
    "doc.title_ai_cv": "ASJ AI - Qween Jeklin",
    "doc.title_mensetsu": "Latihan Wawancara Jepang — ASJ",
    "doc.title_kotoba": "Latihan Kosakata Jepang — ASJ",
    "doc.title_matematika": "Simulasi Tes Matematika & Psikotes — ASJ",
    "doc.title_siswa_baru": "ASJ - Pendaftaran Siswa (AI Assistant)",
    "doc.title_admin": "Panel Admin — ASJ Portal",
    "doc.title_candidate": "Dashboard Kandidat — ASJ Portal",
    "doc.title_notfound": "Halaman tidak ditemukan — ASJ Portal",
    // Ditemukan oleh gate `every <BaseLayout title> carries a titleKey` di
    // i18n.keys.test.ts, bukan oleh mata. Dua halaman ini melewatkan titleKey
    // sepenuhnya, jadi judulnya tetap Indonesia di halaman JP — dan tidak ada
    // gate lain di repo yang bisa melihat kondisi itu.
    "doc.title_master": "ASJ Master Profil",
    "doc.title_share": "ASJ - Candidate Viewer",

    // ─── Theme + language toggles (src/components/forms/FormToolbar.tsx) ────
    // These were hardcoded English (`Dark` / `Light`) and hardcoded Indonesian
    // aria-labels on an island, so they never translated — measured 2026-09-27
    // on /apply, /ai-cv and /siswa-baru. The visible label is only shown at
    // `sm:` and up; the aria-label is the string assistive tech actually reads,
    // so an untranslated aria-label is the more serious of the two.
    "theme.dark": "Gelap",
    "theme.light": "Terang",
    "theme.to_light": "Aktifkan tema terang",
    "theme.to_dark": "Aktifkan tema gelap",
    "lang.to_jp": "Ganti ke bahasa Jepang",
    "lang.to_id": "Ganti ke bahasa Indonesia",

    // ─── Copy server-rendered untuk crawler (2026-10-23) ────────────────────
    // Halaman /apply, /ai-cv, /siswa-baru, CTA blog, seksi "Artikel" di
    // beranda, dan tabel lowongan statis diisi `aa8fa40` sebagai teks Indonesia
    // telanjang. Gate `i18n.keys.test.ts` menangkapnya: pembaca JP melihat
    // Indonesia dan tidak ada satu pun tombol yang bisa mengubahnya.
    //
    // Mekanismenya `data-lang` (bukan `t()`), karena HTML-nya dibekukan saat
    // build — `t()` akan membakar bahasa build dan toggle JP tidak akan pernah
    // sampai ke elemen itu.
    "apply.intro_h1": "Formulir Lamaran Kerja ke Jepang",
    // DIPANGKAS 2026-11-10 (keputusan pemilik): satu baris, bukan tiga. Paragraf
    // panjang di atas form memakan layar pertama — lihat catatan di apply.astro.
    "apply.intro_desc": "Tim kami menghubungi dalam 1–2 hari kerja.",
    // `apply.intro_step1..4` DIHAPUS 2026-11-10: daftarnya dibuang dari
    // apply.astro (keputusan pemilik). Kalau daftar itu kembali, terjemahannya
    // ada di riwayat git — jangan mengarang ulang.
    "siswa.intro_h1": "Pendaftaran Siswa Baru LPK ASJ",
    "siswa.intro_desc": "Kelas N5 sampai persiapan kerja, dengan asrama dan bimbingan visa.",
    // `siswa.intro_step1..4` juga dihapus 2026-11-10, alasan sama.
    "blog.cta_title": "Siap kerja ke Jepang?",
    "blog.cta_body": "Cek lowongan terbaru atau daftar langsung melalui form online ASJ.",
    "blog.cta_jobs": "Lihat Lowongan",
    "blog.cta_apply": "Daftar Online",
    "profile.artikel_title": "Artikel & Panduan",
    "profile.artikel_desc": "Baca panduan lengkap sebelum mendaftar, agar proses Anda lancar.",
    "profile.artikel_guide": "Panduan Lengkap",
    "profile.artikel_howto": "Cara Daftar",
    "loker_static.code": "Kode",
    "loker_static.job": "Pekerjaan",
    "loker_static.category": "Kategori",
    "loker_static.location": "Lokasi",
    "loker_static.gender": "Gender",
    "loker_static.quota": "Kuota",
    "loker_static.status": "Status",
    "loker_static.hint": "Daftar lowongan aktif (diperbarui saat build). Untuk filter dan detail lengkap, aktifkan JavaScript.",
  },
  jp: {} as Record<string, string>, // P9: lazy-loaded from i18n-jp.ts

};

// P9 fix: Preload jp translations when user switches to Japanese.
// On init, if lang is already jp, preload immediately so translations
// are available before first render.
// P9b: once the dict is installed, notify subscribers (jpReady -> App re-render)
// and re-patch static [data-lang] nodes so the UI actually switches to Japanese.
const RAW_STRING_TRANSLATIONS: Record<Lang, Record<string, string>> = {
  id: {},
  jp: {
    "File revisi berhasil diupload!": "修正ファイルが正常にアップロードされました！",
    "Gagal upload": "アップロードに失敗しました",
    "Sesi tidak valid. Silakan login kembali.": "セッションが無効です。再度ログインしてください。",
    "Sesi expired. Silakan login kembali.": "セッションの有効期限が切れました。再度ログインしてください。",
    "Berhasil! Silakan login.": "登録が完了しました！ログインしてください。",
    "Login gagal": "ログインに失敗しました",
    "Registrasi gagal": "登録に失敗しました",
    "Data berhasil disimpan!": "データが保存されました！",
    "Data berhasil dikirim!": "送信が完了しました！",
    "Data berhasil dihapus.": "データが削除されました。",
    "Link berhasil disalin!": "リンクをコピーしました！",
    "Pesan WA berhasil disalin!": "メッセージをコピーしました！",
    "Supabase belum dikonfigurasi": "データベースが設定されていません",
    "Network error": "ネットワークエラー",
    "Dokumen berhasil disimpan!": "書類が保存されました！",
    "Gagal menyimpan data.": "データの保存に失敗しました。",
    "Gagal memuat data. Tekan Muat Ulang.": "データの読み込みに失敗しました。再読み込みしてください。",
    "Mohon lengkapi field yang benar.": "必須項目を正しく入力してください。",
    "Fitur terkunci untuk akun ini.": "この機能はロックされています。",
    "Tutup notifikasi": "通知を閉じる",
    "Kembali ke Portal": "ポータルに戻る",
    "Lowongan Loker": "求人一覧",
    "Program & Layanan ASJ": "ASJプログラム・サービス",
    "AI CV Master Assistant": "AI履歴書作成アシスタント",
  },
};

function onJpReady() {
  jpReady.set(true);
  translateDataLang();
  // MUST re-apply the title here too, and the reason is a COLD-LOAD RACE that
  // makes the first attempt fail silently.
  //
  // Order of events on a cold load with lang=jp:
  //   1. langStore.subscribe fires. `translations.jp` is still EMPTY, so the
  //      branch calls loadJp() (async) and SKIPS translateDataLang().
  //   2. It dispatches `asj-lang-change` immediately, so BaseLayout's listener
  //      runs applyDocTitle() — while the JP dict is still in flight.
  //   3. t() therefore falls back to the INDONESIAN entry, which is the same
  //      string already in the DOM, so the assignment is a silent no-op.
  //   4. The chunk lands and onJpReady() runs. Before this line existed it
  //      refreshed only [data-lang] ELEMENTS; `document.title` is not an
  //      element, so nothing ever re-applied it.
  // Net effect: the title stayed Indonesian for every Japanese reader, while
  // every other string on the page translated correctly — which is exactly the
  // asymmetry the probe measured.
  applyDocTitle();
}

/**
 * Preload JP dictionary so language toggle is 0ms instant without network waiting.
 *
 * ONLY when the persisted language is already JP. It used to run unconditionally
 * on every boot (here and in `BaseLayout.astro`), which meant every anonymous
 * Indonesian reader downloaded the 110 KB / 35,6 KB-gzip JP dictionary to sit
 * unused next to the 34,5 KB-gzip Indonesian one. Measured on the build:
 * `i18n-jp.cO6Oc8Sc.js` = 110,3 KB raw / 35,6 KB gz.
 *
 * A JP reader still pays it — but only they, and still before the first render
 * that needs it: `langStore.subscribe` fires synchronously with the persisted
 * value, so `loadJp()` starts before React ever reads a string.
 */
export function preloadJpDict(): void {
  if (typeof window === 'undefined') return;
  if (langStore.get() !== 'jp') return;
  loadJp().then(onJpReady).catch(() => {});
}

if (typeof window !== 'undefined') {
  // Same guard as preloadJpDict(): nothing here should pay for a dictionary the
  // reader cannot use. `langStore.subscribe` below loads it the moment the
  // language actually becomes `jp`, which covers a switch after boot.
  if (langStore.get() === 'jp') loadJp().then(onJpReady).catch(() => {});

  langStore.subscribe((lang) => {
    if (lang === 'jp' && Object.keys(translations.jp).length === 0) {
      loadJp().then(onJpReady).catch(() => {});
    } else {
      translateDataLang();
    }
    if (typeof document !== 'undefined') {
      document.documentElement.lang = lang === 'jp' ? 'ja' : 'id';
      window.dispatchEvent(new CustomEvent('asj-lang-change', { detail: { lang } }));
    }
  });
}

/** Translate all [data-lang], [data-lang-placeholder], [data-lang-title], and [data-lang-aria] elements in the DOM */
export function translateDataLang() {
  if (typeof document === "undefined") return;
  const lang = langStore.get();
  const dict = translations[lang] || translations.id;
  const fallback = translations.id;

  document.querySelectorAll("[data-lang]").forEach((el) => {
    const key = el.getAttribute("data-lang");
    if (key) {
      const text = dict[key] || fallback[key] || RAW_STRING_TRANSLATIONS[lang]?.[key] || key;
      if (text !== key) el.textContent = text;
    }
  });

  document.querySelectorAll("[data-lang-placeholder]").forEach((el) => {
    const key = el.getAttribute("data-lang-placeholder");
    if (key) {
      const text = dict[key] || fallback[key] || RAW_STRING_TRANSLATIONS[lang]?.[key] || key;
      if (text !== key) el.setAttribute("placeholder", text);
    }
  });

  document.querySelectorAll("[data-lang-title]").forEach((el) => {
    const key = el.getAttribute("data-lang-title");
    if (key) {
      const text = dict[key] || fallback[key] || RAW_STRING_TRANSLATIONS[lang]?.[key] || key;
      if (text !== key) el.setAttribute("title", text);
    }
  });

  document.querySelectorAll("[data-lang-aria]").forEach((el) => {
    const key = el.getAttribute("data-lang-aria");
    if (key) {
      const text = dict[key] || fallback[key] || RAW_STRING_TRANSLATIONS[lang]?.[key] || key;
      if (text !== key) el.setAttribute("aria-label", text);
    }
  });

  /* ── KABARKAN BAHWA TEKS SUDAH DIGANTI (2026-11-13) ─────────────────────
     `el.textContent = text` di atas MENGHAPUS seluruh isi elemen, termasuk
     span kata yang dipasang pemecah `[data-motion-words]` (motion.css §10).
     Tanpa pemberitahuan, judul section kembali menjadi teks biasa setelah
     bahasa dibaca — terukur: 16 judul punya `data-words-split="true"` tapi
     0 anak, dan halaman tetap benar karena teksnya memang kembali utuh.

     Yang mendengarkan adalah skrip reveal di BaseLayout, dan ia memecah
     ulang. Event, bukan panggilan langsung: `i18n.ts` tidak boleh tahu
     bahwa ada pemecah kata di halaman. */
  document.dispatchEvent(new CustomEvent("asj:lang-applied"));
}

export function t(key: string): string {
  const lang = langStore.get();
  return translations[lang]?.[key] || translations.id[key] || RAW_STRING_TRANSLATIONS[lang]?.[key] || key;
}

/**
 * applyDocTitle() — keep `document.title` in step with the active language.
 *
 * THE DEFECT THIS FIXES, measured 2026-09-27. `BaseLayout.astro` renders
 * `<title>{title}</title>` on the server, deliberately: a crawler and a shared
 * link preview need the title in the HTML, and this function cannot run for
 * them. But NOTHING re-applied it after hydration, so the server-rendered
 * Indonesian string was also the only string a Japanese reader ever saw — in
 * the tab, the bookmark and the history entry. Loading all 7 public routes in
 * both languages and diffing `document.title` gave **7 of 7 identical**.
 *
 * `i18n.keys.test.ts` had this covered and explicitly exempted it, on the
 * reasoning that "translateDataLang() only runs in the browser, so it cannot
 * fix these — deliberately out of scope, not a false negative". The mechanism
 * was described correctly and the conclusion did not follow: the title is not
 * unfixable, it just needs its own writer. The exemption is what let this
 * survive every gate.
 *
 * WHY THE KEY IS READ FROM <html> AND NOT <title>. A separate gate matches
 * `/<title>([\s\S]*?)<\/title>/`; putting an attribute on that tag would break
 * it. `data-title-key` on the root element is invisible to that regex and is
 * already the idiom this layout uses for its other i18n attributes.
 *
 * THE SERVER-RENDERED VALUE IS NOT OVERWRITTEN UNTIL A TRANSLATION EXISTS. If
 * the JP dictionary chunk has not arrived yet, `t()` falls back to the
 * Indonesian entry — which is the same string already in the DOM, so assigning
 * it is a no-op rather than a flash of a raw key. A missing key is skipped for
 * the same reason: better an Indonesian title than the literal `doc.title_x`.
 */
export function applyDocTitle(): void {
  if (typeof document === "undefined") return;
  const el = document.documentElement;
  const key = el.getAttribute("data-title-key");
  if (!key) return;
  const text = t(key);
  // t() returns the key itself when it is in NO dictionary — never render that.
  if (text && text !== key) document.title = text;
}

/**
 * useLang() — the ONE way an island subscribes to the active language.
 *
 * WHY IT SUBSCRIBES TO TWO STORES. `langStore` already reads "jp" the instant
 * the page boots (it comes from localStorage), but `translations.jp` is a lazy
 * chunk that lands LATER. An island that subscribes only to `langStore`
 * therefore renders the Indonesian fallback on a COLD load with lang=jp, and
 * never re-renders when the chunk arrives — because nothing it listens to
 * changes. Toggling the language by hand hides this: the toggle mutates
 * `langStore`, which re-renders every island, so every interactive test passes
 * on a page that is wrong for a returning Japanese reader. `jpReady` bumps
 * exactly once, when the dictionary is installed, and is the missing signal.
 *
 * WHY A HOOK AND NOT A `jpReady.subscribe` IN EACH ROOT. An island root is the
 * component handed to `client:only`/`client:load`; its children re-render with
 * it, so only the root needs the subscription. But a raw subscribe line is
 * exactly what the next island forgets. This hook is exported from the same
 * module an island already imports `t` from, so following the existing pattern
 * (`const lang = useLang()`) gets the fix for free.
 *
 * Prefer this over `useStore(langStore)` anywhere a component renders `t()`.
 */
export function useLang(): Lang {
  const lang = useStore(langStore);
  useStore(jpReady); // re-render when the lazy JP dictionary finishes loading
  return lang;
}

/** Centralized instant language toggle helper */
export async function toggleLang(): Promise<Lang> {
  const current = langStore.get();
  const next: Lang = current === "id" ? "jp" : "id";
  if (next === "jp") {
    await ensureJpLoaded();
  }
  langStore.set(next);
  return next;
}