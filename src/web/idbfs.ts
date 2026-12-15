// Penyimpanan vault "di perangkat ini" untuk browser tanpa File System Access API (HP: Safari/iOS, Chrome Android).
// Menirukan bagian FileSystemDirectoryHandle yang dipakai src/web/api.ts, dengan isi disimpan di IndexedDB (cache browser).
// Drive tetap penyimpanan utama; ini hanya salinan kerja. Data dapat terhapus oleh browser bila penyimpanan penuh.

/* eslint-disable @typescript-eslint/no-explicit-any */

/** Wadah kunci→nilai. Implementasi IndexedDB di bawah; tes memakai Map. */
export interface Store {
  get(key: string): Promise<Blob | null>;
  put(key: string, value: Blob): Promise<void>;
  del(keys: string[]): Promise<void>;
  /** Semua kunci yang diawali `prefix`. */
  keys(prefix: string): Promise<string[]>;
}

export const DEVICE_ROOT = "Perangkat ini";

const notFound = (name: string) => Object.assign(new Error(`${name} tidak ditemukan.`), { name: "NotFoundError" });
const join = (path: string, name: string) => (path ? `${path}/${name}` : name);
const fk = (path: string) => `f:${path}`; // berkas
const dk = (path: string) => `d:${path}`; // folder (penanda, agar folder kosong tetap ada)

function idbStore(): Store {
  let dbp: Promise<IDBDatabase> | null = null;
  const open = () => (dbp ??= new Promise<IDBDatabase>((resolve, reject) => {
    const r = indexedDB.open("monetea-vault-files", 1);
    r.onupgradeneeded = () => r.result.createObjectStore("files");
    r.onsuccess = () => resolve(r.result);
    r.onerror = () => reject(r.error);
  }));
  const run = async <T>(mode: IDBTransactionMode, fn: (s: IDBObjectStore) => IDBRequest<T>): Promise<T> => {
    const db = await open();
    return new Promise<T>((resolve, reject) => {
      const req = fn(db.transaction("files", mode).objectStore("files"));
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error);
    });
  };
  return {
    get: async (key) => (await run<Blob | undefined>("readonly", (s) => s.get(key))) ?? null,
    put: async (key, value) => { await run("readwrite", (s) => s.put(value, key)); },
    del: async (keys) => {
      const db = await open();
      await new Promise<void>((resolve, reject) => {
        const t = db.transaction("files", "readwrite");
        for (const k of keys) t.objectStore("files").delete(k);
        t.oncomplete = () => resolve();
        t.onerror = () => reject(t.error);
      });
    },
    keys: async (prefix) => (await run<IDBValidKey[]>("readonly", (s) => s.getAllKeys(IDBKeyRange.bound(prefix, prefix + "￿")))).map(String),
  };
}

let defaultStore: Store | null = null;
export const deviceStoreAvailable = () => typeof indexedDB !== "undefined";

class FileH {
  readonly kind = "file";
  constructor(private store: Store, private path: string, readonly name: string) {}
  async getFile(): Promise<File> {
    const b = await this.store.get(fk(this.path));
    if (!b) throw notFound(this.name);
    return new File([b], this.name);
  }
  async createWritable() {
    const chunks: BlobPart[] = [];
    return {
      write: async (data: BlobPart) => { chunks.push(data); },
      close: async () => { await this.store.put(fk(this.path), new Blob(chunks)); },
    };
  }
}

export class IdbDir {
  readonly kind = "directory";
  constructor(private path: string, readonly name: string, private store: Store = (defaultStore ??= idbStore())) {}

  async getDirectoryHandle(name: string, opt?: { create?: boolean }): Promise<IdbDir> {
    const p = join(this.path, name);
    if (!(await this.store.get(dk(p)))) {
      if (!opt?.create) throw notFound(name);
      await this.store.put(dk(p), new Blob());
    }
    return new IdbDir(p, name, this.store);
  }

  async getFileHandle(name: string, opt?: { create?: boolean }): Promise<FileH> {
    const p = join(this.path, name);
    if (!(await this.store.get(fk(p)))) {
      if (!opt?.create) throw notFound(name);
      await this.store.put(fk(p), new Blob());
    }
    return new FileH(this.store, p, name);
  }

  async removeEntry(name: string, opt?: { recursive?: boolean }): Promise<void> {
    const p = join(this.path, name);
    if (await this.store.get(fk(p))) return this.store.del([fk(p)]);
    if (!(await this.store.get(dk(p)))) throw notFound(name);
    const inside = [...(await this.store.keys(`f:${p}/`)), ...(await this.store.keys(`d:${p}/`))];
    if (inside.length && !opt?.recursive) throw Object.assign(new Error("Folder tidak kosong."), { name: "InvalidModificationError" });
    await this.store.del([dk(p), ...inside]);
  }

  /** Anak langsung folder ini: [nama, handle]. */
  async *entries(): AsyncGenerator<[string, FileH | IdbDir]> {
    const direct = (prefix: string) => this.store.keys(prefix).then((ks) => ks.map((k) => k.slice(prefix.length)).filter((n) => n && !n.includes("/")));
    const base = this.path ? `${this.path}/` : "";
    for (const n of await direct(`d:${base}`)) yield [n, new IdbDir(join(this.path, n), n, this.store)];
    for (const n of await direct(`f:${base}`)) yield [n, new FileH(this.store, join(this.path, n), n)];
  }

  async *keys(): AsyncGenerator<string> {
    for await (const [n] of this.entries()) yield n;
  }

  async isSameEntry(o: any): Promise<boolean> { return o instanceof IdbDir && o.path === this.path; }
  async queryPermission(): Promise<"granted"> { return "granted"; }
  async requestPermission(): Promise<"granted"> { return "granted"; }
}

/** Akar penyimpanan perangkat (parent untuk vault baru). */
export const deviceRoot = (store?: Store) => new IdbDir("", DEVICE_ROOT, store);
/** Handle vault di perangkat dari kunci "Perangkat ini/<nama>". */
export function deviceHandle(key: string, store?: Store): IdbDir | null {
  if (key === DEVICE_ROOT) return deviceRoot(store);
  if (!key.startsWith(`${DEVICE_ROOT}/`)) return null;
  const path = key.slice(DEVICE_ROOT.length + 1);
  return path ? new IdbDir(path, path.split("/").pop()!, store) : null;
}
export const isDeviceKey = (key: string) => key === DEVICE_ROOT || key.startsWith(`${DEVICE_ROOT}/`);

/** Minta browser agar tidak menghapus cache otomatis (tidak selalu dikabulkan). */
export async function requestPersist(): Promise<boolean> {
  try { return (await navigator.storage?.persist?.()) ?? false; } catch { return false; }
}

/** Store di memori untuk tes. */
export function memoryStore(): Store {
  const m = new Map<string, Blob>();
  return {
    get: async (k) => m.get(k) ?? null,
    put: async (k, v) => { m.set(k, v); },
    del: async (ks) => { for (const k of ks) m.delete(k); },
    keys: async (p) => [...m.keys()].filter((k) => k.startsWith(p)).sort(),
  };
}
