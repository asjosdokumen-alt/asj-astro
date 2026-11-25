/**
 * tambah-n5.mjs — tambah entri ke `netlify/functions/_lib/kotoba/n5.ts`.
 *
 * KENAPA ADA SKRIP, BUKAN DISUNTING TANGAN
 * ----------------------------------------
 * Kolom `r` (romaji) HARUS sama dengan hasil konverter di
 * `e2e/kotoba-bank.test.ts`. Skrip ini menurunkan `r` dari `h` memakai
 * konverter yang SAMA (disalin dari tes itu), lalu menolak entri yang
 * kuncinya `k|h` sudah ada — kunci itulah yang dipakai menyimpan progres
 * hafalan siswa.
 *
 * Sumber entri: `deliverables/n5-tambahan.json`
 *   [kanji, hiragana, arti, jenis kata]
 *
 * Jalankan: node deliverables/tambah-n5.mjs [--dry]
 */
import { readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = dirname(dirname(fileURLToPath(import.meta.url)));
const SRC = join(ROOT, 'netlify/functions/_lib/kotoba/n5.ts');
const DATA = join(ROOT, 'deliverables/n5-tambahan.json');

const KANA = {
  あ: 'a', い: 'i', う: 'u', え: 'e', お: 'o',
  か: 'ka', き: 'ki', く: 'ku', け: 'ke', こ: 'ko',
  さ: 'sa', し: 'shi', す: 'su', せ: 'se', そ: 'so',
  た: 'ta', ち: 'chi', つ: 'tsu', て: 'te', と: 'to',
  な: 'na', に: 'ni', ぬ: 'nu', ね: 'ne', の: 'no',
  は: 'ha', ひ: 'hi', ふ: 'fu', へ: 'he', ほ: 'ho',
  ま: 'ma', み: 'mi', む: 'mu', め: 'me', も: 'mo',
  や: 'ya', ゆ: 'yu', よ: 'yo',
  ら: 'ra', り: 'ri', る: 'ru', れ: 're', ろ: 'ro',
  わ: 'wa', を: 'o', ん: 'n',
  が: 'ga', ぎ: 'gi', ぐ: 'gu', げ: 'ge', ご: 'go',
  ざ: 'za', じ: 'ji', ず: 'zu', ぜ: 'ze', ぞ: 'zo',
  だ: 'da', ぢ: 'ji', づ: 'zu', で: 'de', ど: 'do',
  ば: 'ba', び: 'bi', ぶ: 'bu', べ: 'be', ぼ: 'bo',
  ぱ: 'pa', ぴ: 'pi', ぷ: 'pu', ぺ: 'pe', ぽ: 'po',
  ぁ: 'a', ぃ: 'i', ぅ: 'u', ぇ: 'e', ぉ: 'o',
  ゃ: 'ya', ゅ: 'yu', ょ: 'yo', ゎ: 'wa', ゔ: 'vu',
};
const DIGRAPH = {
  きゃ: 'kya', きゅ: 'kyu', きょ: 'kyo',
  しゃ: 'sha', しゅ: 'shu', しょ: 'sho',
  ちゃ: 'cha', ちゅ: 'chu', ちょ: 'cho',
  にゃ: 'nya', にゅ: 'nyu', にょ: 'nyo',
  ひゃ: 'hya', ひゅ: 'hyu', ひょ: 'hyo',
  みゃ: 'mya', みゅ: 'myu', みょ: 'myo',
  りゃ: 'rya', りゅ: 'ryu', りょ: 'ryo',
  ぎゃ: 'gya', ぎゅ: 'gyu', ぎょ: 'gyo',
  じゃ: 'ja', じゅ: 'ju', じょ: 'jo',
  びゃ: 'bya', びゅ: 'byu', びょ: 'byo',
  ぴゃ: 'pya', ぴゅ: 'pyu', ぴょ: 'pyo',
  ふぁ: 'fa', ふぃ: 'fi', ふぇ: 'fe', ふぉ: 'fo',
  ちぇ: 'che', しぇ: 'she', じぇ: 'je',
  てぃ: 'ti', でぃ: 'di',
};
const VOKAL = new Set(['a', 'i', 'u', 'e', 'o']);

function kanaKeRomaji(kana) {
  let out = '';
  for (let i = 0; i < kana.length; i++) {
    const c = kana[i];
    if (c === 'っ') {
      const sisa = kana.slice(i + 1);
      const berikut = DIGRAPH[sisa.slice(0, 2)] ?? KANA[sisa[0]] ?? '';
      if (berikut.startsWith('ch')) out += 'c';
      else if (berikut[0]) out += berikut[0];
      continue;
    }
    if (c === 'ー') {
      const akhir = out[out.length - 1];
      if (VOKAL.has(akhir)) out += akhir;
      continue;
    }
    const dua = kana.slice(i, i + 2);
    if (DIGRAPH[dua]) {
      out += DIGRAPH[dua];
      i++;
      continue;
    }
    if (KANA[c]) out += KANA[c];
  }
  return out;
}

const dry = process.argv.includes('--dry');
const entri = JSON.parse(readFileSync(DATA, 'utf8'));
let src = readFileSync(SRC, 'utf8');

const ada = new Set(
  [...src.matchAll(/\['([^']+)', '([^']+)'/g)].map((m) => `${m[1]}|${m[2]}`),
);
const baru = [];
for (const [k, h, id, pos] of entri) {
  const kunci = `${k}|${h}`;
  if (ada.has(kunci)) {
    console.log(`   lewat (duplikat): ${k} / ${h}`);
    continue;
  }
  ada.add(kunci);
  baru.push([k, h, kanaKeRomaji(h), id, pos]);
}

if (baru.length) {
  const sisip = baru
    .map(([k, h, r, id, pos]) => `  ['${k}', '${h}', '${r}', '${id}', '${pos}'],\n`)
    .join('');
  const penanda = '\n];\n\nexport const N5_KATA';
  if (!src.includes(penanda)) throw new Error('penanda akhir KOLOM tidak ditemukan');
  src = src.replace(penanda, `\n${sisip}];\n\nexport const N5_KATA`);
}

console.log(`${dry ? '[dry] ' : ''}${baru.length} entri ${dry ? 'siap' : 'ditambahkan'} (total ${ada.size})`);
if (!dry && baru.length) writeFileSync(SRC, src, 'utf8');
