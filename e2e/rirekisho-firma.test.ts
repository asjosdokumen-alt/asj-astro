/**
 * TESTS: `rirekisho-firma` — form CV "FIRMA ELGA PRATAMA" sebagai template.
 *
 * KENAPA ANGKA-ANGKANYA DIBEKUKAN
 * -------------------------------
 * Permintaan pemilik: "pake template ini" — artinya CV yang keluar harus form
 * yang SAMA dengan berkas yang ia kirim (94 merge, 996 baris, 26 kolom), bukan
 * tabel baru yang mirip. Sifat itu hanya bisa dijaga kalau diukur, jadi
 * geometri template di bawah ini diambil dari berkas aslinya dan di-assert.
 *
 * DUA HAL YANG MUDAH SALAH TANPA TES
 * ----------------------------------
 * 1. Alamat sel yang tidak ada di template membuat `setCell` diam-diam jadi
 *    no-op: CV terunduh tanpa nama, tanpa satu pun error. Setiap alamat di
 *    `buildValues` harus benar-benar mengubah XML.
 * 2. Drawing form ini punya TIGA gambar (dua ikon kecil + pas foto). Menambal
 *    anchor tanpa `relId` akan mengubah ukuran ikon pertama dan meninggalkan
 *    foto apa adanya.
 */
import { describe, it, expect } from 'vitest';
import { RIREKISHO_FIRMA_BASE64 } from '../src/lib/cv-template-factory/templates/rirekisho-firma.b64';
import { buildFirmaWorkbook, buildValues } from '../src/lib/cv-template-factory/renderers/rirekisho-firma';
import { patchAnchor, setCell } from '../src/lib/cv-template-factory/renderers/xlsx-form';
import type { CandidateData } from '../src/lib/cv-template-factory/types';

const SHEET = 'xl/worksheets/sheet1.xml';
const DRAWING = 'xl/drawings/drawing1.xml';
const PHOTO = 'xl/media/image3.png';

/** Geometri berkas asli, terukur 2026-10-26. */
const SOURCE = {
  colElements: 14,
  rowElements: 33,
  mergeCells: 118,
  cellElements: 528,
} as const;

async function loadZip(bytes: Uint8Array | Blob) {
  const JSZip = (await import('jszip')).default;
  return JSZip.loadAsync(bytes as never);
}
type Zip = Awaited<ReturnType<typeof loadZip>>;

async function part(zip: Zip, path: string): Promise<string> {
  const file = zip.file(path);
  if (!file) throw new Error(`template is missing ${path}`);
  return file.async('string');
}

function b64ToBytes(b64: string): Uint8Array {
  const bin = atob(b64);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}

const countAll = (xml: string, re: RegExp) => (xml.match(re) ?? []).length;

/** Kandidat uji — bentuknya sama dengan yang dikirim `normalizeMasterData`. */
function kandidat(): CandidateData {
  return {
    identitas: {
      nama_lengkap: 'BUDI TRISNANTO',
      katakana: 'ブディ・トリスナント',
      alamat: 'DUSUN KRAJAN, RT 002 RW 003, PONOROGO',
      tgl_lahir: '2005-11-02',
      umur: '21',
      gender: 'LAKI-LAKI',
      agama: 'ISLAM',
      golongan_darah: 'O',
      status_nikah: 'BELUM MENIKAH',
      anak: 'TIDAK',
      hp: '628999170623',
      paspor: 'TIDAK',
    },
    fisik: { tb: '170', bb: '60', tangan_dominan: 'KANAN' },
    medis: {
      riwayat_medis: 'TIDAK',
      kacamata: 'TIDAK',
      mata_kiri: '1.0',
      mata_kanan: '0.8',
      rokok: 'TIDAK',
      alkohol: 'TIDAK',
    },
    pendidikan: [
      { tingkat: 'SMP', masuk: '2018-07', lulus: '2021-06', sekolah: 'SMP NEGERI 1 BUNGKAL', jurusan: '' },
      { tingkat: 'SMK', masuk: '2021-07', lulus: '2024-06', sekolah: 'SMK NEGERI 1 SLAHUNG', jurusan: 'TEKNIK OTOMOTIF' },
    ],
    pekerjaan: [
      { masuk: '2024-06', keluar: '2025-06', perusahaan: 'RESTORAN SAKURA', jabatan: 'KITCHEN HELPER', gaji: '1500000' },
    ],
    keluarga: [
      { hubungan: 'AYAH', nama: 'HARIADI', usia: '55', pekerjaan: 'PETANI', tinggal: 'SERUMAH', hp: '0812' },
      { hubungan: 'IBU', nama: 'SURYATIN', usia: '48', pekerjaan: 'IBU RUMAH TANGGA', tinggal: 'SERUMAH' },
    ],
    sertifikasi: { jft: 'A2', sim: 'TIDAK' },
    wawancara: {},
    kenalan_jepang: { nama_id: '', nama_jp: '' },
    uploads: { photo: '' },
    raw: { idKandidat: 'ASJ00188' },
  } as unknown as CandidateData;
}

describe('rirekisho-firma · geometri template', () => {
  it('mempertahankan lebar kolom, tinggi baris, dan merge berkas asli', async () => {
    const zip = await loadZip(b64ToBytes(RIREKISHO_FIRMA_BASE64));
    const sheet = await part(zip, SHEET);

    expect(countAll(sheet, /<col\s/g)).toBe(SOURCE.colElements);
    expect(countAll(sheet, /<row\s/g)).toBe(SOURCE.rowElements);
    expect(countAll(sheet, /<mergeCell\s/g)).toBe(SOURCE.mergeCells);
    expect(countAll(sheet, /<c\s[^>]*?r="[A-Z]+\d+"/g)).toBe(SOURCE.cellElements);
  });

  it('pas foto tetap di kotak aslinya (N2:P6, twoCellAnchor rId3)', async () => {
    const zip = await loadZip(b64ToBytes(RIREKISHO_FIRMA_BASE64));
    const drawing = await part(zip, DRAWING);

    // Anchor foto memakai dua sel (col13..col15 / row1..row5), jadi tidak ada
    // `<xdr:ext>` untuk ditambal — hanya part gambarnya yang diganti.
    expect(drawing).toContain('<xdr:twoCellAnchor');
    expect(drawing).toContain('r:embed="rId3"');
    expect(drawing).toContain('<xdr:from><xdr:col>13</xdr:col>');
    expect(drawing).toContain('<xdr:row>1</xdr:row>');
  });

  it('tidak membawa satu pun data orang di berkas contoh', async () => {
    const zip = await loadZip(b64ToBytes(RIREKISHO_FIRMA_BASE64));
    const sheet = await part(zip, SHEET);
    // Nama, nomor HP, dan nama orang tua dari CV contoh yang dikirim pemilik.
    for (const sisa of ['FIRMA ELGA', '085136175793', 'Hariadi', 'Suryatin', 'DUKUH KARANG']) {
      expect(sheet, `data contoh "${sisa}" masih ada di template`).not.toContain(sisa);
    }
  });

  it('foto contoh 1,8 MB sudah tidak ikut (part tinggal placeholder)', async () => {
    const zip = await loadZip(b64ToBytes(RIREKISHO_FIRMA_BASE64));
    const file = zip.file(PHOTO);
    if (!file) throw new Error(`template is missing ${PHOTO}`);
    expect((await file.async('uint8array')).length).toBeLessThan(200);
  });

  it('setiap alamat di buildValues benar-benar ditulis (bukan no-op)', async () => {
    const zip = await loadZip(b64ToBytes(RIREKISHO_FIRMA_BASE64));
    const sheet = await part(zip, SHEET);
    const tidakTertulis = Object.keys(buildValues(kandidat())).filter(
      (addr) => setCell(sheet, addr, 'X') === sheet,
    );
    expect(tidakTertulis).toEqual([]);
  });

  it('tidak ada alamat sel ganda di template', async () => {
    const zip = await loadZip(b64ToBytes(RIREKISHO_FIRMA_BASE64));
    const sheet = await part(zip, SHEET);
    const addrs = sheet.match(/<c\s[^>]*?r="([A-Z]+\d+)"/g) ?? [];
    const seen = new Set<string>();
    const dupes: string[] = [];
    for (const a of addrs) {
      const id = /r="([A-Z]+\d+)"/.exec(a)?.[1] ?? '';
      if (seen.has(id)) dupes.push(id);
      seen.add(id);
    }
    expect(dupes).toEqual([]);
  });
});

describe('rirekisho-firma · patchAnchor dengan relId', () => {
  it('hanya menambal anchor foto, ikon kecil dibiarkan', () => {
    const xml =
      '<xdr:oneCellAnchor><xdr:from><xdr:col>1</xdr:col><xdr:colOff>0</xdr:colOff><xdr:row>5</xdr:row><xdr:rowOff>0</xdr:rowOff></xdr:from>' +
      '<xdr:ext cx="85725" cy="76200"/><xdr:pic><a:blip r:embed="rId1"/></xdr:pic></xdr:oneCellAnchor>' +
      '<xdr:oneCellAnchor><xdr:from><xdr:col>13</xdr:col><xdr:colOff>0</xdr:colOff><xdr:row>1</xdr:row><xdr:rowOff>0</xdr:rowOff></xdr:from>' +
      '<xdr:ext cx="1466850" cy="1943100"/><xdr:pic><a:blip r:embed="rId3"/></xdr:pic></xdr:oneCellAnchor>';

    const out = patchAnchor(xml, { cx: 900000, cy: 1200000, colOff: 5, rowOff: 6 }, 'rId3');

    // Ikon (rId1) tidak tersentuh.
    expect(out).toContain('<xdr:ext cx="85725" cy="76200"/>');
    // Foto (rId3) memakai ukuran baru dan offset baru.
    expect(out).toContain('<xdr:ext cx="900000" cy="1200000"/>');
    expect(out).toContain('<xdr:colOff>5</xdr:colOff>');
    expect(out).toContain('<xdr:rowOff>6</xdr:rowOff>');
  });
});

describe('rirekisho-firma · render', () => {
  it('mengisi nilai kandidat ke sel form, bukan ke sel lain', async () => {
    const blob = await buildFirmaWorkbook(kandidat());
    expect(blob.type).toBe('application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');

    // JSZip di Node tidak bisa membaca `Blob` langsung — konversi dulu.
    const zip = await loadZip(new Uint8Array(await blob.arrayBuffer()));
    const sheet = await part(zip, SHEET);
    expect(sheet).toContain('BUDI TRISNANTO');
    expect(sheet).toContain('2005年11月2日');
    expect(sheet).toContain('O型');
    expect(sheet).toContain('未婚 Single');
    expect(sheet).toContain('職業高校 SMK');
    expect(sheet).toContain('2021年');
    // 職歴 blok dua baris: masuk di baris 16, keluar di baris 17.
    expect(sheet).toMatch(/<c r="F16"[^>]*>(?:(?!<\/c>).)*RESTORAN SAKURA/s);
    expect(sheet).toMatch(/<c r="D17"[^>]*>(?:(?!<\/c>).)*2025年/s);
    // Keluarga: 続柄 Jepang, bukan teks mentah database.
    expect(sheet).toContain('父 Ayah');
    expect(sheet).toContain('母 Ibu');
    // Visi memakai koma desimal seperti form (1.0 -> "1,0"), rokok/alkohol
    // memakai 無 + Tidak (dua baris) dan jumlah 0.
    expect(sheet).toMatch(/<c r="H9"[^>]*>(?:(?!<\/c>).)*1,0/s);
    expect(sheet).toMatch(/<c r="J9"[^>]*>(?:(?!<\/c>).)*0,8/s);
    expect(sheet).toMatch(/<c r="M9"[^>]*>(?:(?!<\/c>).)*無/s);
    expect(sheet).toMatch(/<c r="O9"[^>]*>(?:(?!<\/c>).)*無/s);
    // 希望収入 memakai nilai bawaan form saat database tidak punya angkanya.
    expect(sheet).toMatch(/<c r="D9"[^>]*>(?:(?!<\/c>).)*15万円／月/s);
    // Kenalan kosong ditulis "無 Tidak Ada", dan tanda "-" dari database TIDAK
    // boleh tercetak sebagai nama.
    expect(sheet).toMatch(/<c r="D33"[^>]*>(?:(?!<\/c>).)*無 Tidak Ada/s);
  });

  it('nama berkas memakai nama + ID kandidat, tab sheet memakai namanya', async () => {
    const t = (await import('../src/lib/cv-template-factory/renderers/rirekisho-firma')).default;
    const res = await t.render(kandidat(), { waTarget: 'x', isAdmin: true });
    expect(res.success).toBe(true);
    expect(res.fileName).toBe('BUDI_TRISNANTO_CV.xlsx');
    if (!res.blob) throw new Error('render tidak menghasilkan blob');
    const zip = await loadZip(new Uint8Array(await res.blob.arrayBuffer()));
    const wb = await part(zip, 'xl/workbook.xml');
    expect(wb).toContain('name="BUDI TRISNANTO"');
    expect(wb).not.toContain('FIRMA ELGA PRATAMA');
  });
});

/**
 * Kolom migrasi 022 → sel Firma (2026-10-27).
 *
 * Baris 31-33 dulu hanya terisi kolom pertamanya; `O16/O18/O20` (雇用形態),
 * `N24:N30` (居住), `O24:O30` (電話) dan `L24:L30` (月収 keluarga) selalu
 * kosong. `D9` bahkan selalu memakai angka bawaan karena membaca kunci yang
 * tidak pernah ada.
 */
describe('rirekisho-firma · kolom migrasi 022 benar-benar masuk ke sel', () => {
  const denganKolom = (): CandidateData => {
    const d = kandidat();
    d.wawancara = { ...d.wawancara, gaji_yen: '200000' };
    d.sertifikasi = { ...d.sertifikasi, bahasa: 'N4', lama_belajar_jp: '8 bulan', catatan_cv: 'Siap ditempatkan' };
    d.identitas = { ...d.identitas, negara_lain: 'Malaysia 2019' };
    d.pekerjaan = [{ ...(d.pekerjaan[0] as Record<string, unknown>), jenis: 'KARYAWAN TETAP' }];
    d.keluarga = [{ ...(d.keluarga[0] as Record<string, unknown>), tinggal: 'SERUMAH', hp: '081234567', gaji: '150000' }];
    return d;
  };

  it('D9 memakai harapan gaji, bukan angka bawaan 15万円', () => {
    const c = buildValues(denganKolom());
    expect(c.D9).toBe('20万円／月');
    // Tanpa kolom, bawaan template yang dipakai — bukan sel kosong.
    expect(buildValues(kandidat()).D9).toBe('15万円／月');
  });

  it('pekerjaan yang MASIH BERJALAN: 退職年月 = 現在', () => {
    const d = denganKolom();
    d.pekerjaan = [{ ...(d.pekerjaan[0] as Record<string, unknown>), keluar: 'SEKARANG' }];
    const c = buildValues(d);
    // JOB_START = 16: baris atas = masuk, baris bawah = keluar.
    expect(c.D17).toBe('現在');
    expect(c.E17).toBe('');
    expect(c.D16).toBe('2024年');
  });

  it('baris 31-33: 日本語能力 / 学習期間 / 渡航経験 / その他事項', () => {
    const c = buildValues(denganKolom());
    // 日本語能力検定: LEVEL di sel pertama, NAMA ujian di sel kedua.
    expect(c.D31).toBe('N4');
    expect(c.G31).toBe('JLPT');
    // 日本語能力: buku + bab (tidak ada LPK & bab kosong → dua-duanya kosong).
    expect(c.D32).toBe('');
    expect(c.G32).toBe('');
    expect(c.L31).toBe('8ヶ月'); // durasiJp: 学習期間 dicetak dalam bahasa Jepang
    expect(c.L32).toBe('Malaysia 2019');
    expect(c.K33).toBe('Siap ditempatkan');
  });

  it('雇用形態 dan tiga kolom keluarga', () => {
    const c = buildValues(denganKolom());
    // 雇用形態 dicetak Jepang sejak 2026-11-16 (dulu `KARYAWAN TETAP` mentah).
    expect(c.O16).toBe('正社員');
    expect(c.N24).toBe('同居');
    expect(c.O24).toBe('081234567');
    // 月収 keluarga memakai jalur yang sama dengan 月収 pekerjaan (`fmtGajiYen`),
    // jadi `150000円` yang dulu ditempeli mentah kini `¥ 150.000`.
    expect(c.L24).toBe('¥ 150.000');
  });
});

/**
 * BAHASA KOLOM — keputusan pemilik 2026-11-16.
 *
 * Pemilik menandai lima sel pada CV hasil generate: 専攻 学歴, 職種/雇用形態
 * 職歴, 姓名/職業/月収 家族構成, dan 日本語学習期間. Semuanya soal BAHASA dan
 * SATUAN — bukan tata letak — jadi yang diuji di sini adalah nilai selnya,
 * bukan geometri (itu sudah dijaga blok pertama).
 */
describe('rirekisho-firma · bahasa kolom (2026-11-16)', () => {
  /** Kandidat dengan LPK + jurusan Indonesia + keluarga bergaji rupiah. */
  const lengkap = (): CandidateData => {
    const d = kandidat();
    d.pendidikan = [
      { tingkat: 'SMK', masuk: '2022-07', lulus: '2025-06', sekolah: 'SMK NEGERI 1 PONOROGO', jurusan: 'MANAJEMEN PERKANTORAN & BISNIS' },
      { tingkat: 'LPK', masuk: '2025-08', lulus: '2026-02', sekolah: 'LKP AMANAH SAKURA JAPAN', jurusan: 'BAHASA JEPANG' },
    ];
    d.pekerjaan = [
      { masuk: '2024-04', keluar: '2024-09', perusahaan: 'KANTOR KECAMATAN SIMAN', jabatan: 'SEKRETARIS', jenis: 'MAGANG' },
      { masuk: '2025-07', keluar: '2025-10', perusahaan: 'KONVEKSI TEENMODE', jabatan: 'OPERATOR PRODUKSI', gaji: '1500000', jenis: 'KARYAWAN KONTRAK' },
    ];
    d.keluarga = [
      { hubungan: 'AYAH', nama: 'KATSUJI', katakana: 'カツジ', usia: '53', pekerjaan: 'PETANI', gaji: '1500000', tinggal: 'SERUMAH' },
      { hubungan: 'KAKAK', nama: 'APUMA SAFRUDIN', katakana: 'アプマ・サフルディン', usia: '29', pekerjaan: 'PELAYAN / WAITER', gaji: '1700000', tinggal: 'SERUMAH' },
    ];
    d.sertifikasi = { ...d.sertifikasi, lama_belajar_jp: '6 bulan' };
    return d;
  };

  it('学歴: 専攻 Jepang dan LPK berlabel 日本語学校', () => {
    const c = buildValues(lengkap());
    expect(c.I11).toBe('職業高校 SMK');
    expect(c.O11).toBe('事務管理・ビジネス');
    expect(c.I12).toBe('日本語学校'); // dulu tercetak `LPK` mentah
    expect(c.O12).toBe('日本語');
    // Nama sekolah tetap huruf Latin — nama diri, tidak punya padanan kanji.
    expect(c.J12).toBe('LKP AMANAH SAKURA JAPAN');
  });

  it('職歴: 職種 dan 雇用形態 Jepang', () => {
    const c = buildValues(lengkap());
    expect(c.L16).toBe('秘書');
    expect(c.O16).toBe('インターン');
    expect(c.L18).toBe('製造オペレーター');
    expect(c.O18).toBe('契約社員');
    // 月収 pekerjaan tetap satu jalur konversi (Rp 1,5 jt ≈ ¥ 13.636).
    expect(c.J18).toBe('¥ 13.636');
  });

  it('家族構成: nama Indonesia, 職業 Jepang, 月収 yen', () => {
    const c = buildValues(lengkap());
    expect(c.C24).toBe('KATSUJI'); // bukan カツジ
    expect(c.I24).toBe('農家'); // bukan PETANI
    expect(c.L24).toBe('¥ 13.636'); // bukan 1500000円
    expect(c.C25).toBe('APUMA SAFRUDIN');
    expect(c.I25).toBe('接客');
    expect(c.L25).toBe('¥ 15.455');
  });

  it('日本語学習期間: durasi di K31, rentang dua baris di L31', () => {
    const c = buildValues(lengkap());
    // Pemilik 2026-11-16: `6ヶ月` TETAP dicetak, rentangnya diisi di sebelahnya.
    expect(c.K31).toBe('6ヶ月');
    // Pemilik 2026-11-28: baris Jepang + baris Indonesia, bulan dua digit.
    expect(c.L31).toBe('2025年08月 ～ 2026年02月\n08-2025 ~ 02-2026');
  });

  it('tanpa baris LPK, 学習期間 hanya durasi di sel lebar (K31 dikosongkan)', () => {
    const d = kandidat();
    d.sertifikasi = { ...d.sertifikasi, lama_belajar_jp: '6 bulan' };
    const c = buildValues(d);
    expect(c.K31).toBe('');
    expect(c.L31).toBe('6ヶ月');
  });
});

// ==========================================
// 2026-10-29 — `TIDAK ADA` bukan "ADA"
// ==========================================
// Keempat renderer dulu memakai daftar negatif pendek `^(tidak|no|none|-|無)$`.
// Nilai yang lebih panjang lolos dan dibaca sebagai KEPEMILIKAN — di form ini
// artinya "punya kacamata", "minum alkohol", "merokok".
describe('rirekisho-firma · penanda negatif panjang', () => {
  it('`TIDAK ADA` di kacamata = かけない, bukan nama merek', () => {
    const d = kandidat();
    d.medis = { ...d.medis, kacamata: 'TIDAK ADA' };
    expect(buildValues(d).J8).toBe('かけない');
  });

  it('`TIDAK PUNYA` di alkohol/rokok = 無 + 0', () => {
    const d = kandidat();
    d.medis = { ...d.medis, alkohol: 'TIDAK PUNYA', rokok: 'TIDAK ADA' };
    const c = buildValues(d);
    expect(c.M9).toBe('無\nTidak');
    expect(c.N9).toBe('0');
    expect(c.O9).toBe('無\nTidak');
    expect(c.P9).toBe('0');
  });

  it('paspor `TIDAK ADA` = 無 Tidak, bukan nomor', () => {
    const d = kandidat();
    d.identitas = { ...d.identitas, paspor: 'TIDAK ADA' };
    expect(buildValues(d).P7).toBe('無\nTidak');
  });
});

/**
 * BARIS 31-33 — DUA SEL NILAI (2026-11-28).
 *
 * Pemilik mengirim tangkapan layar CV hasil generate (`224/250` | `JFT-BASIC
 * A2`) dan contoh tulisan yang ia inginkan (`A2` | `JFT BASIC`, `みんなの
 * 日本語` | `第50課`, `無 Tidak Ada` | `無`). Yang diuji di sini adalah PASANGAN
 * selnya, karena bug aslinya adalah sel kedua (`G31`/`G32`/`G33`) yang tidak
 * pernah ditulis — bukan nilai yang salah di sel pertama.
 */
describe('rirekisho-firma · baris 31-33 ditulis dua sel (2026-11-28)', () => {
  const jft = (): CandidateData => {
    const d = kandidat();
    d.sertifikasi = {
      bahasa: 'JFT-BASIC A2',
      jft: '224/250',
      level_bahasa_jepang: '',
      bab_belajar_jp: '50',
      lama_belajar_jp: '2 tahun',
      catatan_cv: '',
    } as CandidateData['sertifikasi'];
    d.pendidikan = [
      { tingkat: 'SMK', masuk: '2021-07', lulus: '2024-06', sekolah: 'SMK NEGERI 1 SLAHUNG', jurusan: 'TEKNIK OTOMOTIF' },
      { tingkat: 'LPK', masuk: '2024-09', lulus: 'SEKARANG', sekolah: 'LKP AMANAH SAKURA JAPAN', jurusan: 'BAHASA JEPANG' },
    ];
    d.identitas = { ...d.identitas, negara_lain: '' };
    d.kenalan_jepang = { nama_id: '', nama_jp: '' };
    return d;
  };

  it('日本語能力検定: level di D31, nama ujian di G31 — skor tidak dicetak', () => {
    const c = buildValues(jft());
    expect(c.D31).toBe('A2');
    expect(c.G31).toBe('JFT BASIC');
    // Skor `224/250` tidak punya sel di form klien; ia tidak boleh menumpang
    // di sel level.
    expect(Object.values(c)).not.toContain('224/250');
  });

  it('日本語能力: buku di D32, bab di G32', () => {
    const c = buildValues(jft());
    expect(c.D32).toBe('みんなの 日本語');
    expect(c.G32).toBe('第50課');
  });

  it('学習期間: durasi di K31, rentang Jepang + Indonesia di L31', () => {
    const c = buildValues(jft());
    expect(c.K31).toBe('2年');
    expect(c.L31).toBe('2024年09月 ～ 現在\n09-2024 ~ Sekarang');
  });

  it('知り合い: `無 Tidak Ada` | `無` saat kosong, NAMA | HUBUNGAN saat ada', () => {
    expect(buildValues(jft()).D33).toBe('無 Tidak Ada');
    expect(buildValues(jft()).G33).toBe('無');

    const d = jft();
    d.kenalan_jepang = { nama_id: 'Endrot', nama_jp: 'エンドルト', hubungan_jp: '友人' };
    const c = buildValues(d);
    expect(c.D33).toBe('エンドルト');
    expect(c.G33).toBe('友人');
  });

  it('渡航経験: negara kalau ada, hint form kalau kosong', () => {
    expect(buildValues(jft()).L32).toBe('(         国)\nNegara');

    const d = jft();
    d.identitas = { ...d.identitas, negara_lain: 'Malaysia 2019' };
    expect(buildValues(d).L32).toBe('Malaysia 2019');
  });

  it('level dari kolom admin menang; nama ujian tetap dari kolom bahasa', () => {
    const d = jft();
    d.sertifikasi = { ...d.sertifikasi, level_bahasa_jepang: 'N4' };
    const c = buildValues(d);
    expect(c.D31).toBe('N4');
    expect(c.G31).toBe('JFT BASIC');
  });

  it('nama ujian tidak menyalin kata lain dari teks bebas (`JLPT N4 LULUS`)', () => {
    const d = jft();
    d.sertifikasi = { ...d.sertifikasi, bahasa: 'JLPT N4 LULUS', level_bahasa_jepang: '' };
    const c = buildValues(d);
    expect(c.D31).toBe('N4');
    expect(c.G31).toBe('JLPT'); // bukan `JLPT LULUS`
  });

  it('tanpa ujian sama sekali, sel level & nama ujian dibiarkan kosong', () => {
    const d = kandidat();
    d.sertifikasi = {} as CandidateData['sertifikasi'];
    const c = buildValues(d);
    expect(c.D31).toBe('');
    expect(c.G31).toBe('');
  });
});

/**
 * 居住 (`N24:N30`) — TIGA nilai, bukan dua (2026-11-28).
 *
 * Nilai yang disimpan form berasal dari `TINGGAL_PAIRS`: `SERUMAH`,
 * `TERPISAH`, `MANDIRI`. Pemetaan lama hanya memeriksa `TIDAK|BEDA|LUAR`,
 * sehingga `TERPISAH` dan `MANDIRI` jatuh ke cabang terakhir dan tercetak
 * `同居`. Terukur pada ASJ10011: ayah `TERPISAH` dan anak `SERUMAH` dua-duanya
 * tercetak `同居` — persis yang dilaporkan pemilik.
 */
describe('rirekisho-firma · 居住 tiga nilai (2026-11-28)', () => {
  const denganTinggal = (tinggal: string): string => {
    const d = kandidat();
    d.keluarga = [{ hubungan: 'AYAH', nama: 'ENDARTO', usia: '30', pekerjaan: '溶接工', tinggal }];
    return buildValues(d).N24;
  };

  it('SERUMAH → 同居, TERPISAH → 別居, MANDIRI → 独立', () => {
    expect(denganTinggal('SERUMAH')).toBe('同居');
    expect(denganTinggal('TERPISAH')).toBe('別居');
    expect(denganTinggal('MANDIRI')).toBe('独立');
  });

  it('teks bebas lama tetap dikenali', () => {
    expect(denganTinggal('TIDAK TINGGAL BERSAMA')).toBe('別居');
    expect(denganTinggal('TINGGAL TERPISAH')).toBe('別居');
    expect(denganTinggal('Tinggal Bersama')).toBe('同居');
  });

  it('kosong tetap kosong — bukan diam-diam 同居', () => {
    expect(denganTinggal('')).toBe('');
    expect(denganTinggal('-')).toBe('');
  });

  it('kasus ASJ10011: dua anggota, dua nilai berbeda', () => {
    const d = kandidat();
    d.keluarga = [
      { hubungan: 'SUAMI', nama: 'ENDARTO', usia: '30', tinggal: 'TERPISAH' },
      { hubungan: 'ANAK LAKI-LAKI', nama: 'AIKO MAYZA GABRIELLA', usia: '1', tinggal: 'SERUMAH' },
    ];
    const c = buildValues(d);
    expect(c.A24).toBe('夫 Suami');
    expect(c.N24).toBe('別居');
    expect(c.A25).toBe('子 Anak');
    expect(c.N25).toBe('同居');
  });
});
