import { describe, it, expect } from 'vitest';
import { normalizeMasterData } from './data';

describe('normalizeMasterData', () => {
  it('converts flat row to CandidateData', () => {
    const row = {
      nama_lengkap: 'Tanaka',
      gender: 'PEREMPUAN',
      tgl_lahir: '1990-01-15',
      usia: '33',
      tb: '175',
      bb: '70',
    };
    const data = normalizeMasterData(row);
    expect(data.identitas.nama_lengkap).toBe('Tanaka');
    expect(data.identitas.gender).toBe('PEREMPUAN');
    expect(data.identitas.tgl_lahir).toBe('1990-01-15');
    /* Usia DIHITUNG dari tanggal lahir (2026-12-05), bukan disalin dari kolom
       `usia`. Kolom itu disimpan sekali dan tidak bertambah saat tahun
       berganti; baris di atas masih menulis 33 untuk orang kelahiran 1990.
       Angka harapan dihitung di tes supaya tidak basi setiap Januari. */
    const kini = new Date();
    let harap = kini.getFullYear() - 1990;
    if (kini.getMonth() < 0 || (kini.getMonth() === 0 && kini.getDate() < 15)) harap -= 1;
    expect(data.identitas.umur).toBe(String(harap));
    expect(data.identitas.umur).not.toBe('33');
    expect(data.fisik.tb).toBe('175');
    expect(data.fisik.bb).toBe('70');
  });

  it('usia memakai kolom tersimpan hanya kalau tanggal lahirnya tidak ada', () => {
    const data = normalizeMasterData({ nama_lengkap: 'Sato', usia: '33' });
    expect(data.identitas.umur).toBe('33');
  });

  it('resolves nested AIDATAJSON fields', () => {
    const row = {
      nama_lengkap: 'Sato',
      AIDATAJSON: JSON.stringify({
        wawancara: { motivasi_ke_jepang: 'Saya ingin' },
        sertifikasi: { bahasa_jepang: 'JLPT N2' },
      }),
    };
    const data = normalizeMasterData(row);
    expect(data.wawancara.motivasi_ke_jepang).toBe('Saya ingin');
    expect(data.sertifikasi.jft).toBe('JLPT N2');
  });

  it('master row field takes priority over AI data', () => {
    const row = {
      nama_lengkap: 'Sato',
      AIDATAJSON: JSON.stringify({ nama_lengkap: 'Suzuki' }),
    };
    const data = normalizeMasterData(row);
    expect(data.identitas.nama_lengkap).toBe('Sato');
  });

  it('handles empty AIDATAJSON gracefully', () => {
    const row = { nama_lengkap: 'Kimura' };
    const data = normalizeMasterData(row);
    expect(data.identitas.nama_lengkap).toBe('Kimura');
  });

  it('merges pendidikan arrays from master + AI with dedupe', () => {
    const row = {
      pendidikan_1_tingkat: 'SMA',
      pendidikan_1_nama_sekolah: 'SMAN 1',
      AIDATAJSON: JSON.stringify({
        pendidikan: [{ tingkat: 'SMA', sekolah: 'SMAN 1' }],
      }),
    };
    const data = normalizeMasterData(row);
    expect(data.pendidikan.length).toBe(1);
  });

  it('resolves uploads from row.uploads.photo', () => {
    const row = {
      uploads: { photo: 'https://cdn/photo.jpg' },
    };
    const data = normalizeMasterData(row);
    expect(data.uploads.photo).toBe('https://cdn/photo.jpg');
  });

  it('falls back to row.pas_photo when uploads.photo is empty', () => {
    const row: Record<string, unknown> = { pas_photo: 'https://cdn/pas.jpg' };
    const data = normalizeMasterData(row);
    expect(data.uploads.photo).toBe('https://cdn/pas.jpg');
  });

  it('keeps raw reference', () => {
    const row = { nama_lengkap: 'Watanabe' };
    const data = normalizeMasterData(row);
    expect(data.raw).toBe(row);
  });

  it('returns empty arrays for missing array data', () => {
    const row = {};
    const data = normalizeMasterData(row);
    expect(data.pendidikan).toEqual([]);
    expect(data.pekerjaan).toEqual([]);
    expect(data.keluarga).toEqual([]);
  });

  // ------------------------------------------------------------------
  // ORDERING + KEY SHAPE — the two things the port dropped from legacy.
  // Excel/PDF/DOCX all read `data.pendidikan`, so enforcing here is what
  // makes every renderer inherit the baku SD → SMP → SMA order.
  // ------------------------------------------------------------------
  it('pendidikan diurutkan baku SD → SMP → SMA (masukan terbalik)', () => {
    // NB: data.ts reads the pendidikan ARRAY (`row.pendidikan` / AIDATAJSON),
    // not the flat `pendidikan_1_tingkat` slots — those are read by
    // RirekishoBuilder's v() path, which is tested separately.
    const row = {
      pendidikan: [
        { tingkat: 'SMA', sekolah: 'SMAN 1', masuk: '2008-07' },
        { tingkat: 'SD', sekolah: 'SDN 5', masuk: '1999-07' },
        { tingkat: 'SMP', sekolah: 'SMPN 3', masuk: '2005-07' },
      ],
    };
    const data = normalizeMasterData(row);
    expect(data.pendidikan.map((p) => p.tingkat)).toEqual(['SD', 'SMP', 'SMA']);
  });

  it('level determinan atas tahun: S1 2015 tetap SETELAH SMA 2008', () => {
    const row = {
      pendidikan: [
        { tingkat: 'S1', sekolah: 'UNIV A', masuk: '2015-09' },
        { tingkat: 'SMA', sekolah: 'SMAN 2', masuk: '2008-07' },
      ],
    };
    const data = normalizeMasterData(row);
    expect(data.pendidikan.map((p) => p.tingkat)).toEqual(['SMA', 'S1']);
  });

  it('pendidikan terurut juga saat entri datang dari AIDATAJSON', () => {
    const row = {
      AIDATAJSON: JSON.stringify({
        pendidikan: [
          { tingkat: 'S1', sekolah: 'UNIV A', tahunMasuk: '2015' },
          { tingkat: 'SMA', sekolah: 'SMAN 2', tahunMasuk: '2008' },
          { tingkat: 'SMP', sekolah: 'SMPN 1', tahunMasuk: '2005' },
        ],
      }),
    };
    const data = normalizeMasterData(row);
    expect(data.pendidikan.map((p) => p.tingkat)).toEqual(['SMP', 'SMA', 'S1']);
  });

  it('entri AI berbentuk sekolah_id keluar sebagai "sekolah" (bentuk kanonikal)', () => {
    const row = {
      AIDATAJSON: JSON.stringify({
        pendidikan: [{ tingkat: 'SMA', sekolah_id: 'SMAN 7', tahun_masuk: '2010' }],
      }),
    };
    const data = normalizeMasterData(row);
    expect(data.pendidikan[0].sekolah).toBe('SMAN 7');
    expect(data.pendidikan[0].masuk).toBe('2010');
  });

  it('info sekolah TIDAK hilang saat master & AI memakai bentuk kunci berbeda', () => {
    // Bentuk paling berbahaya: dedupe gagal → dua baris, satu di antaranya
    // tanpa nama sekolah sama sekali.
    const row = {
      pendidikan_1_tingkat: 'SMA',
      pendidikan_1_nama_sekolah: 'SMAN 1',
      AIDATAJSON: JSON.stringify({
        pendidikan: [{ tingkat: 'SMA', sekolah_id: 'SMAN 1' }],
      }),
    };
    const data = normalizeMasterData(row);
    expect(data.pendidikan.length).toBe(1);
    expect(data.pendidikan[0].sekolah).toBe('SMAN 1');
  });

  // 2026-10-29 — PERILAKU BERUBAH atas permintaan pemilik: "riwayat kerja gak
  // auto urut sesuai tahun dan bulan kerjanya". Rirekisho Jepang membaca TAHUN,
  // bukan urutan isi formulir. `keluarga` tetap apa adanya: susunan keluarga
  // bukan riwayat.
  it('pekerjaan diurutkan kronologis (tahun + bulan), keluarga tidak', () => {
    const row = {
      AIDATAJSON: JSON.stringify({
        pekerjaan: [
          { perusahaan: 'PT C', masuk: '2018-07' },
          { perusahaan: 'PT A', masuk: '2010-04' },
          { perusahaan: 'PT B', masuk: '2014-11' },
        ],
        keluarga: [{ nama: 'B', hubungan_id: 'IBU' }, { nama: 'A', hubungan_id: 'AYAH' }],
      }),
    };
    const data = normalizeMasterData(row);
    expect(data.pekerjaan.map((p) => p.perusahaan)).toEqual(['PT A', 'PT B', 'PT C']);
    expect(data.keluarga.map((k) => k.nama)).toEqual(['B', 'A']);
  });

  // ------------------------------------------------------------------
  // Normalisasi juga berlaku untuk pekerjaan & keluarga, bukan hanya
  // pendidikan — ketiganya lewat getArr yang sama.
  // ------------------------------------------------------------------
  it('pekerjaan dari CV AI (perusahaan_id/jabatan_id) → bentuk kanonikal', () => {
    const row = {
      AIDATAJSON: JSON.stringify({
        pekerjaan: [
          { perusahaan_id: 'PT SEJAHTERA', jabatan_id: 'OPERATOR', tahun_masuk: '2015-03', tahun_keluar: '2018-09' },
        ],
      }),
    };
    const data = normalizeMasterData(row);
    expect(data.pekerjaan[0].perusahaan).toBe('PT SEJAHTERA');
    expect(data.pekerjaan[0].jabatan).toBe('OPERATOR');
    expect(data.pekerjaan[0].masuk).toBe('2015-03');
    expect(data.pekerjaan[0].keluar).toBe('2018-09');
  });

  it('keluarga dari CV AI (hubungan_id/pekerjaan_id/usia) → bentuk kanonikal', () => {
    const row = {
      AIDATAJSON: JSON.stringify({
        keluarga: [{ nama: 'BUDI', hubungan_id: 'AYAH', pekerjaan_id: 'PETANI', usia: '55' }],
      }),
    };
    const data = normalizeMasterData(row);
    expect(data.keluarga[0].hubungan).toBe('AYAH');
    expect(data.keluarga[0].pekerjaan).toBe('PETANI');
    expect(data.keluarga[0].umur).toBe('55');
  });

  it('pekerjaan: master & AI bentuk kunci beda → satu baris, nama perusahaan tetap ada', () => {
    const row = {
      pekerjaan: [{ perusahaan: 'PT MAJU', jabatan: 'STAFF' }],
      AIDATAJSON: JSON.stringify({
        pekerjaan: [{ perusahaan_id: 'PT MAJU', jabatan_id: 'STAFF' }],
      }),
    };
    const data = normalizeMasterData(row);
    expect(data.pekerjaan.length).toBe(1);
    expect(data.pekerjaan[0].perusahaan).toBe('PT MAJU');
  });
});

  it('bentuk NESTED dari getDrafCvMaster: nama + panggilan katakana terbaca (2026-10-12)', () => {
    // `getDrafCvMaster` mengembalikan `buildMasterNested(row)` — bentuk
    // BERSARANG, bukan baris datar. `makeV` hanya mencari kunci di TOP-LEVEL,
    // jadi setiap field WAJIB punya fallback `identitas.*`. `nama_lengkap`
    // tidak punya, sehingga sel NAMA di CV Excel/PDF/DOCX KOSONG, sementara
    // pratinjau HTML (RirekishoBuilder) benar karena di sana fallback-nya ADA.
    // Terukur pada ASJ00181: pratinjau menampilkan nama, `CV_Rirekisho_*.xlsx` tidak.
    const row = {
      identitas: { nama_lengkap: 'ADELLIA SALMA AGHISNA PUTRI', katakana: '', panggilan_katakana: 'アテル' },
      AIDATAJSON: JSON.stringify({ identitas: { katakana: 'アデッリア サルマ アギスナ プトリ' } }),
    };
    const data = normalizeMasterData(row);
    expect(data.identitas.nama_lengkap).toBe('ADELLIA SALMA AGHISNA PUTRI');
    expect(data.identitas.panggilan_katakana).toBe('アテル');
    // Kontrol positif: `katakana` memang SUDAH punya fallback `identitas.*`.
    expect(data.identitas.katakana).toBe('アデッリア サルマ アギスナ プトリ');
  });

/* ── Regresi 2026-11-12: alergi dari bentuk BERSARANG ────────────────────────
   `getDrafCvMaster` mengembalikan `buildMasterNested(row)`, dan blok medis di
   sana memakai akhiran `_id` untuk tiga field (alergi_id, riwayat_medis_id,
   riwayat_kecelakaan_id). `data.ts` meminta `medis.alergi` — kunci yang tidak
   pernah ada — sehingga `v()` mengembalikan `'-'`, `negatif('-')` bernilai
   true, dan JIPA mencetak `無い(TIDAK)` untuk SEMUA kandidat. Terukur pada
   ASJ00101: DB berisi "Alergi makanan laut", form tercetak "tidak ada". */
describe('normalizeMasterData — alergi dari bentuk bersarang', () => {
  it('membaca medis.alergi_id, bukan hanya medis.alergi', () => {
    const row = { medis: { alergi_id: 'Alergi makanan laut', alergi_jp: '魚介食アレルギー' } };
    const data = normalizeMasterData(row);
    expect(data.medis.alergi).toBe('Alergi makanan laut');
    expect(data.medis.alergi_jp).toBe('魚介食アレルギー');
  });

  it('tetap mendukung bentuk datar ALERGI', () => {
    const data = normalizeMasterData({ ALERGI: 'Debu' });
    expect(data.medis.alergi).toBe('Debu');
  });
});
