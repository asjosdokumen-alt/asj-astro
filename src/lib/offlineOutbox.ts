/**
 * offlineOutbox.ts — antrean tulis yang lahir saat perangkat offline.
 *
 * MASALAH YANG DISELESAIKAN
 * -------------------------
 * `apiClient` mengirim POST ke Netlify Functions. Tanpa jaringan `fetch` gagal
 * seketika, dan yang terjadi sekarang: kandidat membaca "Network error", lalu
 * seluruh isian yang baru diketik hilang bersama modalnya. Untuk aksi yang
 * IDEMPOTEN (upsert per nomor WA) kegagalan itu tidak perlu — perubahannya sah
 * untuk dikirim nanti, saat sinyal kembali.
 *
 * SATU PENULIS, SATU PENGURAS
 * ---------------------------
 * Halaman MENULIS entri ke IndexedDB; Service Worker MENGURASNYA — lewat event
 * `sync` (Background Sync) atau pesan `FLUSH_OUTBOX` dari halaman (jalur untuk
 * browser tanpa Background Sync, mis. Safari/iOS). Logika "kapan entri dibuang"
 * hanya ada di `public/sw.js`; kalau ia disalin ke sini juga, dua salinan itu
 * akan berbeda diam-diam dan antrean berhenti terkuras tanpa error.
 *
 * KARENA ITU nama database, object store, dan tag HARUS sama persis dengan
 * konstanta di `public/sw.js`. Paritasnya dipin dua tes: `offlineOutbox.test.ts`
 * (konstanta) dan `swOffline.test.ts` (handler di SW hasil build).
 *
 * KAPAN TIDAK DIPAKAI
 * -------------------
 * `enqueueOffline()` mengembalikan `false` — bukan melempar — kalau IndexedDB
 * tidak ada (SSR, mode privat ketat, jsdom). Pemanggil lalu jatuh ke jalur lama
 * (fetch biasa), sehingga tidak ada perilaku yang berubah di lingkungan yang
 * tidak mendukungnya.
 */

/** Harus sama dengan `OUTBOX_DB` di `public/sw.js`. */
export const OUTBOX_DB = 'asj-offline';
/** Harus sama dengan `OUTBOX_STORE` di `public/sw.js`. */
export const OUTBOX_STORE = 'outbox';
/** Harus sama dengan `OUTBOX_TAG` di `public/sw.js`. */
export const OUTBOX_TAG = 'asj-outbox';

/** Satu permintaan yang menunggu jaringan. Bentuknya dibaca `sw.js` apa adanya. */
export type OutboxEntry = {
  url: string;
  method: string;
  headers: Record<string, string>;
  body: string;
  /** Nama aksi, hanya untuk jejak di devtools dan pesan ke klien. */
  action: string;
  createdAt: number;
  attempts: number;
};

export type OutboxInput = {
  url: string;
  headers: Record<string, string>;
  body: string;
  action: string;
  method?: string;
};

/**
 * Bentuk entri dari masukan pemanggil.
 *
 * `attempts` dimulai dari 0 dan `createdAt` diisi di sini, bukan oleh pemanggil:
 * dua field itu milik penguras, dan pemanggil yang mengisinya sendiri hanya
 * menambah cara untuk salah.
 */
export function buildOutboxEntry(input: OutboxInput, now: number = Date.now()): OutboxEntry {
  return {
    url: input.url,
    method: input.method || 'POST',
    headers: input.headers,
    body: input.body,
    action: input.action,
    createdAt: now,
    attempts: 0,
  };
}

/** IndexedDB ada? Di SSR dan di jsdom jawabannya tidak. */
function hasIndexedDb(): boolean {
  return typeof indexedDB !== 'undefined' && indexedDB !== null;
}

let dbPromise: Promise<IDBDatabase> | null = null;

function openDb(): Promise<IDBDatabase> {
  if (dbPromise) return dbPromise;
  dbPromise = new Promise<IDBDatabase>((resolve, reject) => {
    const req = indexedDB.open(OUTBOX_DB, 1);
    // Skema dibuat di sini, bukan di sw.js: halaman hampir selalu lebih dulu
    // hidup daripada event `sync` pertama.
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(OUTBOX_STORE)) {
        db.createObjectStore(OUTBOX_STORE, { keyPath: 'id', autoIncrement: true });
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
    req.onblocked = () => reject(new Error('outbox: indexedDB blocked'));
  }).catch((err) => {
    // Jangan cache kegagalan: mode privat bisa berubah, dan promise yang sudah
    // rejected akan menolak setiap percobaan berikutnya di tab yang sama.
    dbPromise = null;
    throw err;
  });
  return dbPromise;
}

/**
 * Simpan satu permintaan ke antrean. `false` = tidak ada IndexedDB, pemanggil
 * harus memakai jalur lama.
 */
export async function enqueueOffline(
  input: OutboxInput,
  now: number = Date.now(),
): Promise<boolean> {
  if (!hasIndexedDb()) return false;
  try {
    const db = await openDb();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(OUTBOX_STORE, 'readwrite');
      tx.objectStore(OUTBOX_STORE).add(buildOutboxEntry(input, now));
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
      tx.onabort = () => reject(tx.error);
    });
    return true;
  } catch {
    return false;
  }
}

/** Berapa permintaan yang masih menunggu. `0` kalau tidak bisa dibaca. */
export async function pendingOutbox(): Promise<number> {
  if (!hasIndexedDb()) return 0;
  try {
    const db = await openDb();
    return await new Promise<number>((resolve) => {
      const tx = db.transaction(OUTBOX_STORE, 'readonly');
      const req = tx.objectStore(OUTBOX_STORE).count();
      req.onsuccess = () => resolve(req.result || 0);
      req.onerror = () => resolve(0);
    });
  } catch {
    return 0;
  }
}

/**
 * Minta Service Worker menguras antrean sekarang.
 *
 * Dipakai saat `online` dan saat aplikasi dibuka kembali: Background Sync tidak
 * ada di Safari, dan di sana inilah satu-satunya jalan agar antrean tidak
 * mengendap sampai tab ditutup.
 */
export function requestOutboxFlush(): void {
  try {
    const sw = typeof navigator !== 'undefined' ? navigator.serviceWorker : undefined;
    const controller = sw?.controller;
    if (controller) controller.postMessage({ type: 'FLUSH_OUTBOX' });
  } catch {
    /* tidak ada SW aktif — tidak ada yang bisa dikuras */
  }
}

/**
 * Bentuk MINIMAL registrasi yang kita butuhkan.
 *
 * Ditulis sebagai tipe lokal, bukan `ServiceWorkerRegistration & { sync?: … }`:
 * nama DOM global itu tidak ada di graf simbol indexer, dan satu rujukan yang
 * tidak bisa diselesaikan membuat `build.test.ts` merah ("unresolved refs di
 * berkas produksi"). Yang dipakai di sini hanya `.sync`, jadi tidak ada yang
 * hilang dengan menyebutkan bentuknya sendiri.
 */
type SyncCapableRegistration = { sync?: { register(tag: string): Promise<void> } };

/**
 * Daftarkan Background Sync satu-kali.
 *
 * `false` = browser tidak mendukung (Safari) atau pendaftaran ditolak; bukan
 * kesalahan, karena `requestOutboxFlush()` tetap menjadi jalur cadangan.
 */
export async function registerOutboxSync(): Promise<boolean> {
  try {
    if (typeof navigator === 'undefined' || !navigator.serviceWorker) return false;
    const reg = (await navigator.serviceWorker.ready) as unknown as SyncCapableRegistration;
    if (!reg.sync) return false;
    await reg.sync.register(OUTBOX_TAG);
    return true;
  } catch {
    return false;
  }
}
