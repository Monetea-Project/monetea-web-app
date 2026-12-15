// Penyimpanan kecil di IndexedDB untuk versi web: konfigurasi aplikasi + pegangan (handle) folder vault.
// Handle folder boleh disimpan di IndexedDB (structured clone), jadi vault terakhir tetap diingat antar sesi.
const open = () => new Promise<IDBDatabase>((resolve, reject) => {
  const r = indexedDB.open("monetea-web", 1);
  r.onupgradeneeded = () => r.result.createObjectStore("kv");
  r.onsuccess = () => resolve(r.result);
  r.onerror = () => reject(r.error);
});
let dbp: Promise<IDBDatabase> | null = null;
const tx = async <T>(mode: IDBTransactionMode, fn: (s: IDBObjectStore) => IDBRequest<T>): Promise<T> => {
  const db = await (dbp ??= open());
  return new Promise<T>((resolve, reject) => {
    const req = fn(db.transaction("kv", mode).objectStore("kv"));
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
};
export const kv = {
  get: <T>(k: string) => tx<T | undefined>("readonly", (s) => s.get(k)),
  set: (k: string, v: unknown) => tx("readwrite", (s) => s.put(v, k)),
  del: (k: string) => tx("readwrite", (s) => s.delete(k)),
};
