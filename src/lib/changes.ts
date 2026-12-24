// Perubahan data yang DIUSULKAN Claude lewat Drive (berkas "monetea-perubahan-*.json"). Logika murni (tanpa I/O):
// dipakai server desktop dan versi web. Prinsipnya: usulan tidak pernah menyentuh data sebelum pengguna menyetujui,
// dan usulan yang tidak sah DITOLAK DENGAN ALASAN (bukan dibuang diam-diam seperti cleanFinance).
//
// MVP: hanya transaksi pemasukan/pengeluaran/transfer (tambah, ubah, hapus). Transaksi utang (type "debt",
// atau yang punya credit/split) sengaja tidak bisa diubah dari sini karena punya efek ke jadwal cicilan.
import type { FinanceTx } from "./finance";

export type TxDraft = { date: string; type: "in" | "out" | "transfer"; amount: number; category: string; note: string; from?: string; to?: string };
export type TxPatch = Partial<TxDraft>;

export type ChangeOp =
  | { op: "addTx"; tx: TxDraft; /** id transaksi tetap (addId) bila berasal dari berkas usulan */ id?: string }
  | { op: "updateTx"; id: string; set: TxPatch }
  | { op: "deleteTx"; id: string };

export type ChangeFile = { id: string; vault: string; note: string; createdAt: string; ops: unknown[] };

/** Satu usulan setelah divalidasi: `op` terisi bila sah, `error` terisi bila ditolak. */
export type OpCheck = { index: number; op: ChangeOp | null; error?: string; raw: unknown };

export const CHANGE_FILE_PREFIX = "monetea-perubahan";
export const MAX_OPS = 200;

const DAY = /^\d{4}-\d{2}-\d{2}$/;
const TYPES = ["in", "out", "transfer"] as const;
const validDay = (s: unknown): s is string => typeof s === "string" && DAY.test(s) && !Number.isNaN(Date.parse(`${s}T00:00:00Z`)) && new Date(`${s}T00:00:00Z`).toISOString().slice(0, 10) === s; // bulan 13 → NaN, dan toISOString akan melempar galat
const validAmount = (n: unknown): n is number => typeof n === "number" && Number.isFinite(n) && n > 0 && n < 1e13;
const isObj = (v: unknown): v is Record<string, unknown> => !!v && typeof v === "object" && !Array.isArray(v);

/** Baca & periksa kerangka berkas. Mengembalikan teks error bila bukan berkas perubahan Monetea. */
export function parseChangeFile(raw: unknown): ChangeFile | string {
  if (!isObj(raw) || raw.app !== "monetea" || raw.kind !== "changes") return "Bukan berkas perubahan Monetea.";
  if (raw.version !== 1) return "Versi berkas perubahan tidak dikenal.";
  if (typeof raw.id !== "string" || !raw.id.trim() || raw.id.length > 80) return "Berkas perubahan tidak punya id.";
  if (typeof raw.vault !== "string" || !raw.vault.trim()) return "Berkas perubahan tidak menyebut nama vault.";
  if (!Array.isArray(raw.ops) || raw.ops.length === 0) return "Berkas perubahan tidak berisi usulan.";
  if (raw.ops.length > MAX_OPS) return `Terlalu banyak usulan (maks. ${MAX_OPS}).`;
  return {
    id: raw.id.trim(),
    vault: raw.vault.trim(),
    note: typeof raw.note === "string" ? raw.note.trim().slice(0, 300) : "",
    createdAt: typeof raw.createdAt === "string" ? raw.createdAt : "",
    ops: raw.ops,
  };
}

/**
 * Id transaksi baru dihitung dari usulannya sendiri, bukan acak: usulan yang sama yang diterapkan lagi (di perangkat lain, atau ditempel ulang)
 * menghasilkan id yang sama, jadi dikenali dan tidak tercatat dua kali.
 */
export function addId(changeId: string, index: number, tx: TxDraft): string {
  const s = JSON.stringify([changeId, index, tx.date, tx.type, tx.amount, tx.category, tx.note, tx.from ?? "", tx.to ?? ""]);
  const hash = (seed: number) => {
    let h = 0x811c9dc5 ^ seed;
    for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 0x01000193);
    h = Math.imul(h ^ (h >>> 16), 0x85ebca6b);
    return ((h ^ (h >>> 13)) >>> 0).toString(16).padStart(8, "0");
  };
  return `cl${hash(1)}${hash(0x5bd1e995)}`.slice(0, 12);
}

/** Teks usulan yang ditempel atau dari berkas → JSON. Pagar kode dan kalimat di sekelilingnya diabaikan. */
export function readChangeText(input: string): unknown {
  if (input.length > 500_000) throw new Error("Usulan terlalu besar.");
  const a = input.indexOf("{");
  const b = input.lastIndexOf("}");
  if (a < 0 || b < a) throw new Error("Teks ini bukan usulan Monetea: tidak ada JSON di dalamnya.");
  try { return JSON.parse(input.slice(a, b + 1)); } catch { throw new Error("Usulan tidak terbaca. Kemungkinan ada bagian yang terpotong saat disalin; salin ulang seluruhnya."); }
}

export type CheckCtx = {
  /** id berkas usulan; bila diberikan, addTx yang sudah pernah diterapkan ditolak */
  changeId?: string;
  /** pid pos Wealth yang ada; bila diberikan, from/to harus salah satunya */
  pids?: ReadonlySet<string>;
};

const text = (v: unknown, max: number) => (typeof v === "string" ? v.trim().slice(0, max) : undefined);

/** Periksa kolom satu transaksi (hasil gabungan). Mengembalikan teks error atau null. */
function txProblem(t: { date?: unknown; type?: unknown; amount?: unknown; category?: unknown; from?: unknown; to?: unknown }, ctx: CheckCtx): string | null {
  if (!validDay(t.date)) return "Tanggal harus berformat YYYY-MM-DD dan nyata.";
  if (!(TYPES as readonly unknown[]).includes(t.type)) return 'Jenis harus "in", "out", atau "transfer".';
  if (!validAmount(t.amount)) return "Jumlah harus angka lebih dari 0.";
  if (typeof t.category !== "string" || !t.category.trim()) return "Kategori wajib diisi.";
  for (const k of ["from", "to"] as const) {
    const v = t[k];
    if (v === undefined || v === "") continue;
    if (typeof v !== "string") return `Kolom ${k} harus teks.`;
    if (ctx.pids && !ctx.pids.has(v)) return `Pos "${v}" (${k}) tidak ada di data.`;
  }
  if (t.type === "transfer" && (!t.from || !t.to)) return "Transfer wajib punya from dan to.";
  return null;
}

const locked = (t: FinanceTx) => t.type === "debt" || !!t.credit || !!t.split || !!t.planTx;

/** Validasi berurutan terhadap salinan kerja, sehingga usulan yang bergantung pada usulan sebelumnya ikut diperiksa. */
export function checkOps(rawOps: unknown[], txs: readonly FinanceTx[], ctx: CheckCtx = {}): OpCheck[] {
  const byId = new Map(txs.map((t) => [t.id, t]));
  const gone = new Set<string>();
  return rawOps.map((raw, index): OpCheck => {
    const bad = (error: string): OpCheck => ({ index, op: null, error, raw });
    if (!isObj(raw)) return bad("Usulan bukan objek.");
    if (raw.op === "addTx") {
      if (!isObj(raw.tx)) return bad("addTx butuh objek tx.");
      const tx: TxDraft = {
        date: raw.tx.date as string,
        type: raw.tx.type as TxDraft["type"],
        amount: raw.tx.amount as number,
        category: text(raw.tx.category, 60) ?? "",
        note: text(raw.tx.note, 300) ?? "",
        ...(text(raw.tx.from, 40) ? { from: text(raw.tx.from, 40) } : {}),
        ...(text(raw.tx.to, 40) ? { to: text(raw.tx.to, 40) } : {}),
      };
      const p = txProblem(tx, ctx);
      if (p) return bad(p);
      tx.amount = Math.round(tx.amount);
      if (ctx.changeId === undefined) return { index, raw, op: { op: "addTx", tx } };
      const id = addId(ctx.changeId, index, tx);
      if (byId.has(id)) return bad(`Sudah pernah diterapkan: ${tx.category} ${tx.amount} (${tx.date}).`);
      return { index, raw, op: { op: "addTx", tx, id } };
    }
    if (raw.op === "updateTx" || raw.op === "deleteTx") {
      const id = typeof raw.id === "string" ? raw.id : "";
      const cur = byId.get(id);
      if (!cur || gone.has(id)) return bad(gone.has(id) ? "Transaksi ini sudah dihapus oleh usulan sebelumnya." : `Transaksi dengan id "${id}" tidak ada.`);
      if (locked(cur)) return bad("Transaksi utang/cicilan tidak bisa diubah lewat usulan Claude. Ubah langsung di aplikasi.");
      if (raw.op === "deleteTx") { gone.add(id); return { index, raw, op: { op: "deleteTx", id } }; }
      if (!isObj(raw.set) || Object.keys(raw.set).length === 0) return bad("updateTx butuh set yang tidak kosong.");
      const unknown = Object.keys(raw.set).filter((k) => !["date", "type", "amount", "category", "note", "from", "to"].includes(k));
      if (unknown.length) return bad(`Kolom tidak boleh diubah: ${unknown.join(", ")}.`);
      const s = raw.set;
      const patch: TxPatch = {
        ...(s.date !== undefined ? { date: s.date as string } : {}),
        ...(s.type !== undefined ? { type: s.type as TxDraft["type"] } : {}),
        ...(s.amount !== undefined ? { amount: s.amount as number } : {}),
        ...(s.category !== undefined ? { category: text(s.category, 60) ?? "" } : {}),
        ...(s.note !== undefined ? { note: text(s.note, 300) ?? "" } : {}),
        ...(s.from !== undefined ? { from: text(s.from, 40) ?? "" } : {}),
        ...(s.to !== undefined ? { to: text(s.to, 40) ?? "" } : {}),
      };
      const p = txProblem({ ...cur, ...patch }, ctx);
      if (p) return bad(p);
      if (patch.amount !== undefined) patch.amount = Math.round(patch.amount);
      return { index, raw, op: { op: "updateTx", id, set: patch } };
    }
    return bad(`Jenis usulan tidak dikenal: ${String(raw.op)}.`);
  });
}

export type ApplyCtx = { newId: () => string; now: () => string };

/** Terapkan usulan yang SUDAH LOLOS checkOps. Mengembalikan daftar transaksi baru (masukan tidak diubah). */
export function applyOps(txs: readonly FinanceTx[], ops: readonly ChangeOp[], ctx: ApplyCtx): FinanceTx[] {
  let out = txs.map((t) => ({ ...t }));
  for (const o of ops) {
    if (o.op === "addTx") {
      const { from, to, ...rest } = o.tx;
      if (o.id && out.some((t) => t.id === o.id)) continue; // usulan yang sama dari dua berkas
      out.push({ id: o.id ?? ctx.newId(), ts: ctx.now(), ...rest, ...(from ? { from } : {}), ...(to ? { to } : {}) });
    } else if (o.op === "deleteTx") {
      out = out.filter((t) => t.id !== o.id);
    } else {
      out = out.map((t) => {
        if (t.id !== o.id) return t;
        const next: FinanceTx = { ...t, ...o.set };
        if (!next.from) delete next.from;
        if (!next.to) delete next.to;
        return next;
      });
    }
  }
  return out;
}

const TYPE_ID = { in: "pemasukan", out: "pengeluaran", transfer: "transfer" } as const;
const TYPE_EN = { in: "income", out: "expense", transfer: "transfer" } as const;

/** pid → nama pos (dari `balances` finance.json), untuk menampilkan nama pos di pratinjau. */
export function posNames(balances: unknown): Map<string, string> {
  const m = new Map<string, string>();
  for (const b of (Array.isArray(balances) ? balances : []) as { pid?: unknown; id?: unknown; name?: unknown }[]) {
    const k = String(b?.pid ?? b?.id ?? "");
    if (k && typeof b.name === "string" && b.name) m.set(k, b.name);
  }
  return m;
}

/** Kalimat singkat untuk pratinjau. `pos` (opsional) menampilkan nama pos; transaksi masuk/keluar tanpa pos diberi tanda karena tidak masuk ke saldo pos mana pun. */
export function describeOp(op: ChangeOp, txs: readonly FinanceTx[], lang: "id" | "en", pos?: ReadonlyMap<string, string>): string {
  const id = lang === "id";
  const nm = (p: string) => pos?.get(p) ?? p;
  const where = (t: { type?: string; from?: string; to?: string }) => {
    const parts = [t.from ? `${id ? "dari" : "from"} ${nm(t.from)}` : "", t.to ? `${id ? "ke" : "to"} ${nm(t.to)}` : ""].filter(Boolean);
    return parts.length ? ` · ${parts.join(" ")}` : t.type === "in" || t.type === "out" ? ` · ${id ? "tanpa pos" : "no account"}` : "";
  };
  const money = (n: number) => new Intl.NumberFormat(id ? "id-ID" : "en-US", { style: "currency", currency: "IDR", maximumFractionDigits: 0 }).format(n);
  const name = (t: Pick<FinanceTx, "type">) => (id ? TYPE_ID : TYPE_EN)[t.type as "in" | "out" | "transfer"] ?? t.type;
  if (op.op === "addTx") return `${id ? "Tambah" : "Add"} ${name(op.tx)} ${money(op.tx.amount)} · ${op.tx.category}${where(op.tx)} · ${op.tx.date}${op.tx.note ? ` · “${op.tx.note}”` : ""}`;
  const cur = txs.find((t) => t.id === op.id);
  const label = cur ? `${name(cur)} ${money(cur.amount)} · ${cur.category}${where(cur)} · ${cur.date}` : op.id;
  if (op.op === "deleteTx") return `${id ? "Hapus" : "Delete"} ${label}`;
  const parts = Object.entries(op.set).map(([k, v]) => `${k} → ${k === "amount" ? money(v as number) : String(v)}`);
  return `${id ? "Ubah" : "Edit"} ${label}: ${parts.join(", ")}`;
}
