/**
 * kotoba-ssw.js — bank kosakata 16 bidang kerja (特定技能), entry SENDIRI.
 *
 * 2026-11-21: dipisah dari `kotoba.js`. Bank SSW dilengkapi 2.024 -> 3.005 kata
 * dan entry lama terukur 626,9 KB — melewati plafon keras 600 KB yang justru
 * ada untuk menangkap entry sempit yang tidak sengaja menarik seluruh router.
 * Menaikkan plafon akan memaafkan regresi itu; memisahkan datanya tidak.
 *
 * Gerbangnya sama dengan `kotoba.js`: `tolakKecualiSiswa` di `surfaces/ssw.ts`,
 * dan daftar action di bawah adalah gerbang entry — action yang tidak disebut
 * dijawab 404 oleh fungsi ini.
 */
import { adapt } from './_lib/netlify-adapter.js';
import { makeSurfaceHandler } from './_lib/netlify-wrapper-surface.js';
import { SSW_ACTIONS } from './surfaces/ssw.js';
export default adapt(makeSurfaceHandler([SSW_ACTIONS], ['getBankSsw']));
