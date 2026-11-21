#!/usr/bin/env python
# -*- coding: utf-8 -*-
"""
tambah-ssw.py — tambah kosakata ke `netlify/functions/_lib/kotoba/ssw.ts`.

KENAPA ADA SKRIP, BUKAN DISUNTING TANGAN
  Kolom `r` (romaji) HARUS sama dengan hasil konverter yang dipakai
  `e2e/kotoba-bank.test.ts`; menulis 700 baris romaji dengan tangan berarti 700
  peluang salah ketik. Skrip ini menurunkan `r` dari `h` memakai konverter yang
  SAMA (disalin dari tes itu), lalu menolak entri yang kuncinya `k|h` sudah ada
  di bidang yang sama — kunci itulah yang dipakai menyimpan progres hafalan.

Sumber entri: `deliverables/ssw-tambahan.json`
  { "<id-bidang>": { "alat": [[k, h, arti], ...], "kerja": [...], ... } }

Jalankan: python deliverables/tambah-ssw.py [--dry]
"""
import io
import json
import re
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
SRC = ROOT / "netlify/functions/_lib/kotoba/ssw.ts"
DATA = ROOT / "deliverables/ssw-tambahan.json"

KANA = {
    "あ": "a", "い": "i", "う": "u", "え": "e", "お": "o",
    "か": "ka", "き": "ki", "く": "ku", "け": "ke", "こ": "ko",
    "さ": "sa", "し": "shi", "す": "su", "せ": "se", "そ": "so",
    "た": "ta", "ち": "chi", "つ": "tsu", "て": "te", "と": "to",
    "な": "na", "に": "ni", "ぬ": "nu", "ね": "ne", "の": "no",
    "は": "ha", "ひ": "hi", "ふ": "fu", "へ": "he", "ほ": "ho",
    "ま": "ma", "み": "mi", "む": "mu", "め": "me", "も": "mo",
    "や": "ya", "ゆ": "yu", "よ": "yo",
    "ら": "ra", "り": "ri", "る": "ru", "れ": "re", "ろ": "ro",
    "わ": "wa", "を": "o", "ん": "n",
    "が": "ga", "ぎ": "gi", "ぐ": "gu", "げ": "ge", "ご": "go",
    "ざ": "za", "じ": "ji", "ず": "zu", "ぜ": "ze", "ぞ": "zo",
    "だ": "da", "ぢ": "ji", "づ": "zu", "で": "de", "ど": "do",
    "ば": "ba", "び": "bi", "ぶ": "bu", "べ": "be", "ぼ": "bo",
    "ぱ": "pa", "ぴ": "pi", "ぷ": "pu", "ぺ": "pe", "ぽ": "po",
    "ぁ": "a", "ぃ": "i", "ぅ": "u", "ぇ": "e", "ぉ": "o",
    "ゃ": "ya", "ゅ": "yu", "ょ": "yo", "ゎ": "wa", "ゔ": "vu",
}

DIGRAPH = {
    "きゃ": "kya", "きゅ": "kyu", "きょ": "kyo",
    "しゃ": "sha", "しゅ": "shu", "しょ": "sho",
    "ちゃ": "cha", "ちゅ": "chu", "ちょ": "cho",
    "にゃ": "nya", "にゅ": "nyu", "にょ": "nyo",
    "ひゃ": "hya", "ひゅ": "hyu", "ひょ": "hyo",
    "みゃ": "mya", "みゅ": "myu", "みょ": "myo",
    "りゃ": "rya", "りゅ": "ryu", "りょ": "ryo",
    "ぎゃ": "gya", "ぎゅ": "gyu", "ぎょ": "gyo",
    "じゃ": "ja", "じゅ": "ju", "じょ": "jo",
    "びゃ": "bya", "びゅ": "byu", "びょ": "byo",
    "ぴゃ": "pya", "ぴゅ": "pyu", "ぴょ": "pyo",
    "ふぁ": "fa", "ふぃ": "fi", "ふぇ": "fe", "ふぉ": "fo",
    "ちぇ": "che", "しぇ": "she", "じぇ": "je",
    "てぃ": "ti", "でぃ": "di",
}

VOKAL = set("aiueo")


def kana_ke_romaji(kana: str) -> str:
    out = ""
    i = 0
    while i < len(kana):
        c = kana[i]
        if c == "っ":
            sisa = kana[i + 1:]
            berikut = DIGRAPH.get(sisa[:2]) or KANA.get(sisa[0], "") if sisa else ""
            if berikut.startswith("ch"):
                out += "c"
            elif berikut:
                out += berikut[0]
            i += 1
            continue
        if c == "ー":
            if out and out[-1] in VOKAL:
                out += out[-1]
            i += 1
            continue
        dua = kana[i:i + 2]
        if dua in DIGRAPH:
            out += DIGRAPH[dua]
            i += 2
            continue
        if c in KANA:
            out += KANA[c]
        i += 1
    return out


def blok(src: str, nama: str):
    """Batas satu array: `const X = [` … `] as const satisfies readonly KolomSsw[];`."""
    a = src.index(f"const {nama} = [")
    b = src.index("\n] as const satisfies", a)
    return a, b


def main():
    dry = "--dry" in sys.argv
    tambahan = json.loads(DATA.read_text(encoding="utf-8"))
    src = SRC.read_text(encoding="utf-8")

    # id bidang -> nama const (dipasangkan per blok, bukan satu regex global)
    konst = {}
    for m in re.finditer(r"id: '([a-z]+)'", src):
        ekor = src[m.end():m.end() + 400]
        k = re.search(r"kata: ([A-Z_]+)\.map", ekor)
        if k:
            konst[m.group(1)] = k.group(1)

    total = 0
    for bidang, per_kat in tambahan.items():
        nama = konst.get(bidang)
        if not nama:
            print(f"!! bidang '{bidang}' tidak punya const — dilewati")
            continue
        a, b = blok(src, nama)
        isi = src[a:b]
        ada = set(re.findall(r"\['\w+', '\w+', '([^']*)', '([^']*)'", isi))
        baru = []
        for kat, baris in per_kat.items():
            for k, h, arti in baris:
                if (k, h) in ada:
                    print(f"   lewat (duplikat): {bidang} {k} / {h}")
                    continue
                ada.add((k, h))
                baru.append((kat, k, h, kana_ke_romaji(h), arti))

        # sisipkan per kategori, setelah entri terakhir kategori itu
        for kat in ("alat", "kerja", "aman", "mutu", "kantor"):
            masuk = [x for x in baru if x[0] == kat]
            if not masuk:
                continue
            pola = re.compile(rf"^  \['{kat}',[^\n]*\n", re.M)
            cocok = list(pola.finditer(isi))
            if not cocok:
                print(f"!! kategori {kat} tidak ditemukan di {nama}")
                continue
            akhir = cocok[-1].end()
            sisip = "".join(
                f"  ['{c}', '{pos}', '{k}', '{h}', '{r}', '{arti}'],\n"
                for c, k, h, r, arti in masuk
                for pos in [_pos(kat, k)]
            )
            isi = isi[:akhir] + sisip + isi[akhir:]

        src = src[:a] + isi + src[b:]
        print(f"   {bidang:12} +{len(baru):3} kata (total {len(ada)})")
        total += len(baru)

    if dry:
        print(f"[dry] {total} entri siap ditambahkan; berkas TIDAK ditulis")
        return
    SRC.write_text(src, encoding="utf-8", newline="\n")
    print(f"SELESAI: {total} entri ditambahkan")


def _pos(kat: str, k: str) -> str:
    """Kata kerja bentuk ます → verb; sisanya noun (kecuali sifat)."""
    if k.endswith("します") or k.endswith("ます"):
        return "verb"
    if k.endswith("い") and kat == "mutu":
        return "adj"
    return "noun"


if __name__ == "__main__":
    main()
