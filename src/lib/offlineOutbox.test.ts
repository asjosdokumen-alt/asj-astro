// ==========================================
// TESTS: antrean offline (Background Sync) — sisi halaman
//
// Yang diuji di sini adalah bagian yang BISA diuji tanpa IndexedDB dan tanpa
// service worker sungguhan:
//
//   1. PARITAS konstanta dengan `public/sw.js`. Kalau nama DB/store/tag berbeda
//      satu huruf, halaman menulis ke satu database dan worker menguras database
//      lain — antrean berhenti terkuras tanpa satu pun error. Itu kegagalan
//      paling mahal di fitur ini, dan satu-satunya yang bisa dipin dari sini.
//   2. Bentuk entri (field yang diisi pemanggil vs yang diisi pustaka).
//   3. Semua jalur "tidak didukung" mengembalikan nilai yang aman, bukan
//      melempar: jsdom tidak punya IndexedDB, dan pemanggil (`apiClient`) harus
//      bisa jatuh ke jalur fetch lama tanpa try/catch tambahan.
// ==========================================
import { describe, it, expect, afterEach } from 'vitest';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import {
  OUTBOX_DB,
  OUTBOX_STORE,
  OUTBOX_TAG,
  buildOutboxEntry,
  enqueueOffline,
  pendingOutbox,
  registerOutboxSync,
  requestOutboxFlush,
} from './offlineOutbox';

const SW_SRC = readFileSync(join(process.cwd(), 'public', 'sw.js'), 'utf8');

/** Pasang/hapus `indexedDB` global tanpa `any`. */
function setIndexedDb(value: unknown): void {
  Object.defineProperty(globalThis, 'indexedDB', { value, configurable: true, writable: true });
}

afterEach(() => {
  setIndexedDb(undefined);
});

describe('konstanta outbox sepakat dengan service worker', () => {
  it('nama database, object store, dan tag sama persis di kedua berkas', () => {
    // Ditulis sebagai pencocokan teks, bukan impor: `public/sw.js` adalah berkas
    // statis yang disajikan apa adanya, bukan modul yang bisa di-import.
    expect(SW_SRC).toContain(`const OUTBOX_DB = '${OUTBOX_DB}';`);
    expect(SW_SRC).toContain(`const OUTBOX_STORE = '${OUTBOX_STORE}';`);
    expect(SW_SRC).toContain(`const OUTBOX_TAG = '${OUTBOX_TAG}';`);
  });

  it('worker mendengarkan event sync dengan tag yang sama', () => {
    expect(SW_SRC).toContain("addEventListener('sync'");
    expect(SW_SRC).toContain('e.tag !== OUTBOX_TAG');
  });

  it('worker punya batas percobaan — antrean tidak boleh tumbuh selamanya', () => {
    expect(SW_SRC).toMatch(/const OUTBOX_MAX_ATTEMPTS = \d+;/);
  });
});

describe('buildOutboxEntry', () => {
  it('mengisi method, attempts, dan createdAt sendiri', () => {
    const entry = buildOutboxEntry(
      { url: '/.netlify/functions/master-data', headers: { 'Content-Type': 'application/json' }, body: '{"a":1}', action: 'simpanUpdateMaster' },
      1_700_000_000_000,
    );
    expect(entry.method).toBe('POST');
    expect(entry.attempts).toBe(0);
    expect(entry.createdAt).toBe(1_700_000_000_000);
    expect(entry.action).toBe('simpanUpdateMaster');
  });

  it('menghormati method yang diberikan pemanggil', () => {
    const entry = buildOutboxEntry({
      url: '/x',
      headers: {},
      body: '',
      action: 'a',
      method: 'PUT',
    });
    expect(entry.method).toBe('PUT');
  });
});

describe('tanpa IndexedDB (jsdom, SSR, mode privat ketat)', () => {
  it('enqueueOffline menjawab false, bukan melempar', async () => {
    setIndexedDb(undefined);
    await expect(
      enqueueOffline({ url: '/x', headers: {}, body: '{}', action: 'a' }),
    ).resolves.toBe(false);
  });

  it('pendingOutbox menjawab 0', async () => {
    setIndexedDb(undefined);
    await expect(pendingOutbox()).resolves.toBe(0);
  });
});

describe('tanpa service worker', () => {
  it('registerOutboxSync menjawab false', async () => {
    // jsdom tidak punya `navigator.serviceWorker`; Safari pun tidak punya
    // Background Sync. Keduanya harus berarti "tidak apa-apa", bukan error.
    await expect(registerOutboxSync()).resolves.toBe(false);
  });

  it('requestOutboxFlush tidak melempar', () => {
    expect(() => requestOutboxFlush()).not.toThrow();
  });
});
