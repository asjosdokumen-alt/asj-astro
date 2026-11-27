/**
 * db/schema.generated.ts — AUTO-GENERATED — DO NOT EDIT BY HAND.
 *
 * Source  : PostgREST OpenAPI document of the live database
 * Digest  : sha256:602681bca61194e89020513f298f8acc8e056a753951a743cfb85cacbf531275
 * Tables  : 35
 *
 * Regenerate : npm run db:schema
 * Verify     : npm run verify:schema   (pre-deploy; needs SUPABASE_URL +
 *                                        SUPABASE_SERVICE_ROLE_KEY)
 *
 * The column lists below are the ONLY column names this codebase may put in a
 * `select=` projection. Naming anything else makes PostgREST answer 400, and
 * the surrounding code falls back to a full-table read — silently undoing the
 * projection it was asked to use. That is why this file is generated rather
 * than curated, and why drift is a build failure.
 */

/** sha256 over `table:col,col,…` for every table, sorted by table name. */
export const SCHEMA_FINGERPRINT = 'sha256:602681bca61194e89020513f298f8acc8e056a753951a743cfb85cacbf531275' as const;

/**
 * The contract, one line per table: `<table>:<col>,<col>,…`.
 *
 * Stored as a string rather than an object literal on purpose: this module is
 * bundled into every one of the 19 entry points, and the literal form (quoted
 * key, quoted column, comma, indent — per column) cost ~4 KB more per bundle
 * for exactly the same information. Parsed once, at module load.
 */
const SCHEMA_LINES = `
_backup_alamat_20261029:id_kandidat,alamat_lengkap,alamat_jp,taken_at
_backup_hubungan_20261029:id_kandidat,keluarga_1_hubungan_jp,keluarga_2_hubungan_jp,keluarga_3_hubungan_jp,keluarga_4_hubungan_jp,keluarga_5_hubungan_jp,taken_at
ai_form_submissions:id,created_at,updated_at,wa,nama_lengkap,mode,job_code,bidang,status,ai_data_json,ai_updated_at,photo_url,jft_url,ssw_url,submitted_via,submitted_by
candidate_assessments:id,no_wa,nama,kelas,jenis,ringkasan,hasil,dibuat_pada
candidate_pekerjaan:id,id_kandidat,urutan,perusahaan,perusahaan_jp,jabatan,jabatan_jp,tahun_masuk,tahun_keluar,gaji,jenis,bidang,catatan,created_at,updated_at
data_archive:id,source_sheet,archived_at,row_data
database_asj_form:id,timestamp,code_job,kategory,nama_lengkap,no_wa,gender,usia,tb,bb,pas_photo,jft,ssw,file_cv,folder_name,folder_id,folder_url,status,email,tempat_lahir,tgl_lahir,alamat_lengkap,created_at,updated_at,keterangan,ai_data_json,feedback_berkas,alasan_tolak
database_asj_kontak:id,nama,no_wa,subjek,pesan,status,created_at
database_candidate:id,id_kandidat,nama_lengkap,nik,gender,usia,tb,bb,pendidikan,no_wa,id_loker_pilihan,tahapan_seleksi,status_kandidat,tanggal_daftar,catatan_admin,pas_photo,folder_url,jft,ssw,file_cv,password_kandidat,no_pasport,email,tempat_lahir,tgl_lahir,alamat_lengkap,catatan_internal,catatan_external,nilai_jft_text,bidang_ssw_text,created_at,updated_at,password_diubah,kelas,password_enc
database_schedule:id,id_jadwal,nama_agenda,id_loker_terkait,tanggal_waktu,lokasi_link,daftar_kandidat,tsk,status_jadwal,created_at,updated_at,reminder_sent,reminder_h7_sent,reminder_h1_sent
database_tugas:id,id_tugas,nama_tugas,dibuat_oleh,waktu_dibuat,dikerjakan_oleh,status,waktu_selesai,created_at,updated_at
dependency_calls:id,ts,dep,action,budget_ms,duration_ms,outcome,status_code,attempts,breaker_state
esignatures:id,created_at,updated_at,wa,nama_kandidat,ttd1_url,nama1_url,ttd2_url,nama2_url,submitted_via
fcm_tokens:id,wa,token,device_info,created_at,last_used_at
game_scores:id,no_wa,nama,kelas,game,skor,detail,dibuat_pada
idempotency_keys:key,result,created_at
job_database:code_job,tsk,kategori,pekerjaan,lokasi,gender,kuota,jumlah_kandidat,status,syarat,keterangan,tahapan,format_cv,link_pamflet,total_biaya,rincian_biaya,dokumen_share,updated_at
job_queue:id,type,payload,idempotency_key,status,attempts,max_attempts,run_after,locked_until,last_error,created_at
master_database_candidate:id,id_kandidat,nama_lengkap,furigana,namapanggilan,panggilan_katakana,gender,tgl_lahir,tempat_lahir,tempat_lahir_jp,usia,golongan_darah,agama,agama_jp,status_pernikahan,status_pernikahan_jp,pasangan,jumlah_anak,nik,no_paspor,driver_license,status_eks_jepang,alamat_lengkap,alamat_jp,no_wa,email,kontak_darurat_nama,kontak_darurat_wa,tb,bb,ukuranbaju,ukuransepatu,ukuran_topi,tangandominan,mata_kiri,mata_kanan,kacamata,buta_warna,tahan_ac,tato,tindik,merokok,minum_alkohol,alergi,alergi_jp,riwayat_penyakit,riwayat_medis_jp,riwayat_kecelakaan,riwayat_kecelakaan_jp,bahasa,jft,ssw,bidang,lamakerjadiharapkan,harapan_gaji_yen,harapan_tabungan,keluarga_1_nama,keluarga_1_usia,keluarga_1_hubungan,keluarga_1_hubungan_jp,keluarga_1_pekerjaan,keluarga_1_pekerjaan_jp,promosi_diri,promosi_diri_jp,kelebihan,kelebihan_jp,kekurangan,kekurangan_jp,hobi_dan_keterampilan,hobi_jp,keahlian_khusus,keahlian_khusus_jp,motivasi_ke_jepang,motivasi_ke_jepang_jp,alasan_memilih_bidang,alasan_memilih_bidang_jp,tujuan_ke_jepang,keinginan_pribadi,rencana_setelah_pulang,rencana_setelah_pulang_jp,riwayatpendidikan,pendidikan_1_tingkat,pendidikan_1_nama_sekolah,pendidikan_1_sekolah_jp,pendidikan_1_tahun_masuk,pendidikan_1_tahun_lulus,pendidikan_2_tingkat,pendidikan_2_nama_sekolah,pendidikan_2_sekolah_jp,pendidikan_2_tahun_masuk,pendidikan_2_tahun_lulus,pendidikan_3_tingkat,pendidikan_3_nama_sekolah,pendidikan_3_sekolah_jp,pendidikan_3_jurusan_id,pendidikan_3_jurusan_jp,pendidikan_3_tahun_masuk,pendidikan_3_tahun_lulus,pekerjaan_1_nama_perusahaan,pekerjaan_1_perusahaan_jp,pekerjaan_1_jabatan,pekerjaan_1_jabatan_jp,pekerjaan_1_tahun_masuk,pekerjaan_1_tahun_keluar,pekerjaan_1_gaji,pekerjaan_2_nama_perusahaan,pekerjaan_2_perusahaan_jp,pekerjaan_2_jabatan,pekerjaan_2_jabatan_jp,pekerjaan_2_tahun_masuk,pekerjaan_2_tahun_keluar,pekerjaan_3_nama_perusahaan,pekerjaan_3_jabatan,pekerjaan_3_tahun_masuk,pekerjaan_3_tahun_keluar,ai_data_json,ai_updated_at,pas_photo,file_cv,jft_url,ssw_url,folder_url,bidangssw,created_at,updated_at,keinginan_pribadi_jp,tujuan_ke_jepang_jp,kontak_darurat_hubungan,kenalan_di_jepang_nama,kenalan_di_jepang_hubungan,tgl_terbit_pasport,exp_pasport,kota_terbit_pasport,no_coe,riwayat_pekerjaan_json,riwayat_keluarga_json,pendidikan_4_tingkat,pendidikan_4_nama_sekolah,pendidikan_4_sekolah_jp,pendidikan_4_tahun_masuk,pendidikan_4_tahun_lulus,pendidikan_5_tingkat,pendidikan_5_nama_sekolah,pendidikan_5_sekolah_jp,pendidikan_5_tahun_masuk,pendidikan_5_tahun_lulus,ijazah_sd_url,ijazah_smp_url,ijazah_sma_url,univ_url,ktp_url,kk_url,pendidikan_1_jurusan_jp,pendidikan_2_jurusan_jp,pendidikan_4_jurusan_jp,pendidikan_5_jurusan_jp,pekerjaan_3_jabatan_jp,pekerjaan_3_perusahaan_jp,keluarga_2_hubungan_jp,keluarga_3_hubungan_jp,keluarga_4_hubungan_jp,keluarga_5_hubungan_jp,kenalan_di_jepang_nama_jp,kenalan_di_jepang_hubungan_jp,kenalan_di_jepang_pekerjaan_jp,kenalan_di_jepang_alamat_jp,keluarga_1_ttl,keluarga_2_nama,keluarga_2_ttl,perusahaan_1_nama_shacou,perusahaan_1_telp,perusahaan_1_web,perusahaan_1_alamat,pendidikan_1_jurusan_id,pendidikan_2_jurusan_id,pendidikan_4_jurusan_id,pendidikan_5_jurusan_id,pekerjaan_2_gaji,pekerjaan_3_gaji,keluarga_2_hubungan,keluarga_3_hubungan,keluarga_4_hubungan,keluarga_5_hubungan,keluarga_3_nama,keluarga_4_nama,keluarga_5_nama,keluarga_2_usia,keluarga_3_usia,keluarga_4_usia,keluarga_5_usia,keluarga_2_pekerjaan,keluarga_3_pekerjaan,keluarga_4_pekerjaan,keluarga_5_pekerjaan,keluarga_1_gaji,keluarga_2_gaji,keluarga_3_gaji,keluarga_4_gaji,keluarga_5_gaji,kenalan_di_jepang_pekerjaan,kenalan_di_jepang_usia,kenalan_di_jepang_alamat,bidangssw2,pekerjaan_1_jenis,pekerjaan_1_bidang,pekerjaan_1_catatan,pekerjaan_2_jenis,pekerjaan_2_bidang,pekerjaan_2_catatan,pekerjaan_3_jenis,pekerjaan_3_bidang,pekerjaan_3_catatan,keluarga_1_tinggal,keluarga_1_hp,keluarga_2_tinggal,keluarga_2_hp,keluarga_3_tinggal,keluarga_3_hp,keluarga_4_tinggal,keluarga_4_hp,keluarga_5_tinggal,keluarga_5_hp,kenalan_di_jepang_status_tinggal,visa_jepang,lama_di_jepang,negara_lain,jarak_jakarta_km,lama_penerbangan,rencana_sim_bulan,wilayah_sekolah,lama_belajar_jp,status_belajar_jp,bab_belajar_jp,level_bahasa_inggris,bahasa_lain,level_bahasa_jepang,sertifikat_lain,catatan_cv,tes_hitung,tes_pushup,tes_squat,tinggal_kursus_tahun,olahraga,mbti,pendidikan_1_status_sekolah,pendidikan_2_status_sekolah,pendidikan_3_status_sekolah,pendidikan_4_status_sekolah,pendidikan_5_status_sekolah,pendidikan_6_tingkat,pendidikan_6_nama_sekolah,pendidikan_6_sekolah_jp,pendidikan_6_jurusan_id,pendidikan_6_jurusan_jp,pendidikan_6_tahun_masuk,pendidikan_6_tahun_lulus,pendidikan_6_status_sekolah,kelas,kelompok_tinggal,bisa_memasak,penghasilan,restu_keluarga,keluarga_1_katakana,keluarga_2_katakana,keluarga_3_katakana,keluarga_4_katakana,keluarga_5_katakana,pekerjaan_1_jenis_jp,pekerjaan_1_bidang_jp,pekerjaan_1_catatan_jp,pekerjaan_2_jenis_jp,pekerjaan_2_bidang_jp,pekerjaan_2_catatan_jp,pekerjaan_3_jenis_jp,pekerjaan_3_bidang_jp,pekerjaan_3_catatan_jp,bahasa_lain_jp,level_bahasa_jepang_jp,level_bahasa_inggris_jp,sertifikat_lain_jp,catatan_cv_jp,kontak_darurat_nama_jp,pendidikan_1_kota,pendidikan_2_kota,pendidikan_3_kota,pendidikan_4_kota,pendidikan_5_kota,pendidikan_6_kota,pekerjaan_1_kota,pekerjaan_2_kota,pekerjaan_3_kota,pekerjaan_1_alasan,pekerjaan_2_alasan,pekerjaan_3_alasan,keluarga_2_pekerjaan_jp,keluarga_3_pekerjaan_jp,keluarga_4_pekerjaan_jp,keluarga_5_pekerjaan_jp
meta_rev:domain,rev,updated_at
netlify_logs:id,ts,source,payload
notifikasi_kandidat:id,no_wa,jenis,judul,isi,url,dibaca_pada,dibuat_pada
pemberkasan_checklist:id,created_at,updated_at,wa,nama_lengkap,tahap,kk_url,akte_url,sd_url,smp_url,sma_url,pasport_url,mcu_url,kontrak_url,cert_url,ktp_url,foto2_url,ijinortu_url,cpmi_url,kawin_url,sehat_url,bpjs_url,psikotes_url,univ_url
rate_counters:bucket,window_start,count,fails,locked_until
respon_siswa_baru:id,timestamp,nama_lengkap,alamat_email,jenis_kelamin,alamat_lengkap,tempat_tanggal_lahir,agama,nomor_wa_peserta,nomor_wa_orangtua,pendidikan_terakhir,file_ktp,file_kk,file_ijazah,created_at,updated_at
rincian_presets:id,kategori,item,created_at
schedule_reminders:id,created_at,schedule_id,nama_agenda,target_admin,sent_at,status
schema_migrations:version,name,checksum,applied_at,applied_by,execution_ms
session_revocations:subject,revoked_at
siswa_baru_docs:id,created_at,wa_siswa,nama_lengkap,ktp_url,kk_url,ijazah_url,submitted_via
sys_config:id,config_type,config_value,deskripsi,is_active,created_at
user_sessions:id,session_token,mode,identifier,created_at,expires_at,last_active,ip_address
wa_templates:id,nama,isi,created_at,updated_at
wawancara_jawaban:wa,soal_kode,jp,romaji,arti,sumber,updated_at
wawancara_soal:kode,tahap,urutan,jp,romaji,arti,jawaban_jp,jawaban_romaji,jawaban_arti,kolom_cv,kolom_cv_jp,aktif,created_at,updated_at
`;

/** Table name → column names, in PostgREST order. */
export const TABLE_COLUMNS: Record<string, readonly string[]> = Object.freeze(
  Object.fromEntries(
    SCHEMA_LINES.trim().split('\n').map((line) => {
      const i = line.indexOf(':');
      return [line.slice(0, i), Object.freeze(line.slice(i + 1).split(','))];
    }),
  ),
);

/** Every table this database exposes over PostgREST. */
export type TableName =
  | "_backup_alamat_20261029"
  | "_backup_hubungan_20261029"
  | "ai_form_submissions"
  | "candidate_assessments"
  | "candidate_pekerjaan"
  | "data_archive"
  | "database_asj_form"
  | "database_asj_kontak"
  | "database_candidate"
  | "database_schedule"
  | "database_tugas"
  | "dependency_calls"
  | "esignatures"
  | "fcm_tokens"
  | "game_scores"
  | "idempotency_keys"
  | "job_database"
  | "job_queue"
  | "master_database_candidate"
  | "meta_rev"
  | "netlify_logs"
  | "notifikasi_kandidat"
  | "pemberkasan_checklist"
  | "rate_counters"
  | "respon_siswa_baru"
  | "rincian_presets"
  | "schedule_reminders"
  | "schema_migrations"
  | "session_revocations"
  | "siswa_baru_docs"
  | "sys_config"
  | "user_sessions"
  | "wa_templates"
  | "wawancara_jawaban"
  | "wawancara_soal"
  ;

/** Named table constants, emitted only while the table is exposed. */
export const TABLE_CANDIDATE = "database_candidate" as const;
export const TABLE_MASTER = "master_database_candidate" as const;
export const TABLE_FORM = "database_asj_form" as const;
export const TABLE_JOB = "job_database" as const;
export const TABLE_FCM = "fcm_tokens" as const;
export const TABLE_SCHEDULE = "database_schedule" as const;
export const TABLE_TASK = "database_tugas" as const;
export const TABLE_CONFIG = "sys_config" as const;
export const TABLE_SESSION = "user_sessions" as const;
export const TABLE_RINCIAN = "rincian_presets" as const;
export const TABLE_AI_SUBMISSION = "ai_form_submissions" as const;

/**
 * The WA column per table. Derived from the live column list — the codebase
 * used to probe seven aliases per table, six of which do not exist, paying a
 * failed round-trip each time.
 */
export const CANDIDATE_WA_COL = "no_wa" as const;
export const MASTER_WA_COL = "no_wa" as const;
export const FORM_WA_COL = "no_wa" as const;
export const FCM_WA_COL = "wa" as const;

/** Column names for `table`, or undefined when the table is not exposed. */
export function columnsOf(table: string): readonly string[] | undefined {
  return TABLE_COLUMNS[table];
}

/** True when `table` is exposed and has a column named `column`. */
export function hasColumn(table: string, column: string): boolean {
  const cols = columnsOf(table);
  return !!cols && cols.includes(column);
}

/**
 * Build a PostgREST `select=` value from an explicit column list.
 *
 * Throws when a name is not in the live schema: a projection that names a
 * column PostgREST does not have is not a smaller read, it is a failed
 * request that the caller then retries unfiltered. Failing here is the point.
 */
export function project(table: string, columns: readonly string[]): string {
  const known = columnsOf(table);
  if (!known) throw new Error(`project(): unknown table ${table}`);
  for (const c of columns) {
    if (!known.includes(c)) {
      throw new Error(`project(): ${table} has no column ${c}`);
    }
  }
  return columns.join(',');
}

/** Every column of `table` — for reads that genuinely need the whole row.
 *  It is still an explicit list, so it stays checkable; list endpoints should
 *  prefer a named projection from ./projections.ts. */
export function allColumns(table: string): string {
  const known = columnsOf(table);
  if (!known) throw new Error(`allColumns(): unknown table ${table}`);
  return known.join(',');
}
