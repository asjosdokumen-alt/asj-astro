-- 062_password_enc_kolom_sendiri.sql
--
-- Memindahkan salinan password yang bisa dibaca admin dari "amplop di dalam
-- `password_kandidat`" ke kolomnya sendiri: `password_enc`.
--
-- KENAPA
--   Permintaan pemilik 2026-11-27: password kandidat harus bisa dibaca admin di
--   panel, termasuk setelah kandidat menggantinya sendiri. bcrypt tidak bisa
--   dibalik, jadi diperlukan salinan yang bisa dibuka (AES-256-GCM, lihat
--   `_lib/kernel/password-box.ts`).
--
--   Versi pertama menumpuk amplop dan hash dalam SATU kolom:
--
--       password_kandidat = 'v1|<iv>|<tag>|<cipher>|<bcrypt hash>'
--
--   Itu dipilih karena migrasi DDL belum bisa dijalankan (kredensial database
--   langsung belum tersedia). Sekarang bisa, dan menumpuk dua hal dalam satu
--   kolom punya biaya nyata:
--     · `password_kandidat` bukan lagi hash bcrypt — setiap alat, query, atau
--       pemeriksaan yang menganggapnya hash akan salah membaca;
--     · hak akses tidak bisa dipisah: siapa pun yang boleh membaca hash ikut
--       boleh membaca salinan yang bisa dibuka;
--     · membersihkan salinan (kalau suatu saat diputuskan begitu) berarti
--       menulis ulang kolom yang dipakai login.
--
--   Dengan kolom sendiri: `password_kandidat` tetap hash murni (login tidak
--   berubah sama sekali), dan `password_enc` bisa dihapus/dikunci sendiri tanpa
--   menyentuh autentikasi.
--
-- URUTAN DEPLOY
--   Migrasi DULU, kode kemudian (PROJECT_CONTEXT R7 / PGRST204). Kolom ini
--   nullable dan belum dibaca kode yang sedang berjalan, jadi menambahkannya
--   tidak mengubah perilaku apa pun sampai kode baru di-deploy.
--
-- BACKFILL
--   Tidak ada baris beramplop di produksi saat migrasi ini ditulis (terukur
--   2026-11-27: 235 bcrypt + 34 kosong). Blok UPDATE di bawah tetap disertakan
--   supaya kalau ternyata ada baris yang terlanjur ditulis dengan format lama
--   (deploy kode lama sempat jalan), isinya dipindahkan — bukan hilang.

ALTER TABLE public.database_candidate
  ADD COLUMN IF NOT EXISTS password_enc text;

COMMENT ON COLUMN public.database_candidate.password_enc IS
  'Salinan password kandidat yang bisa dibuka admin (AES-256-GCM, format iv|tag|cipher base64). Ditulis _lib/kernel/password-box.ts. NULL = tidak ada salinan (baris lama). password_kandidat TETAP hash bcrypt dan tetap satu-satunya yang dipakai login.';

-- Backfill defensif: pisahkan amplop dari baris berformat lama `v1|…|hash`.
-- `split_part` dipakai karena base64 tidak memuat '|' dan bcrypt juga tidak.
UPDATE public.database_candidate
SET password_enc = split_part(password_kandidat, '|', 2)
      || '|' || split_part(password_kandidat, '|', 3)
      || '|' || split_part(password_kandidat, '|', 4),
    password_kandidat = split_part(password_kandidat, '|', 5)
WHERE password_kandidat LIKE 'v1|%'
  AND (password_enc IS NULL OR password_enc = '');
