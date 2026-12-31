// ── KELOMPOK KATA (saran Kategori / Item & tab filter Kamus Ejaan) ──
// Kelompok TIDAK disimpan: dihitung dari tempat sebuah kata dipakai (transaksi, anggaran, pos Wealth). Hanya mengatur daftar
// saran dan filter tampilan — pencocokan anggaran dan laporan tidak memakainya. Kata disatukan lewat Kamus Ejaan.
import { cfType, makeSpeller, type BalanceItem, type BudgetLine, type FinanceTx, type SpellEntry } from "@/lib/finance";

/** in = pemasukan · out = pengeluaran (tunai / belanja utang) · move = transfer, bayar & pinjam utang · pos = nama pos · sub = Sub-item */
export type WordGroup = "in" | "out" | "move" | "pos" | "sub";

export const DEFAULT_IN_CATS = ["Gaji", "Usaha", "Lainnya"];
export const DEFAULT_OUT_CATS = ["Makan", "Transport", "Tagihan", "Belanja", "Sedekah", "Tabungan", "Lainnya"];
export const DEFAULT_CATS = [...new Set([...DEFAULT_IN_CATS, ...DEFAULT_OUT_CATS])];

export const txGroup = (t: FinanceTx): WordGroup => (t.type === "in" ? "in" : t.type === "out" || (t.type === "debt" && t.credit) ? "out" : "move");

/** Kelompok pemakaian tiap kata. `of(kata)` = himpunan kelompoknya (kosong = belum dipakai di mana pun). */
export function wordGroups(data: { txs: FinanceTx[]; budget: BudgetLine[]; balances: BalanceItem[]; dict: SpellEntry[] }) {
  const sp = makeSpeller(data.dict);
  const map = new Map<string, Set<WordGroup>>();
  const add = (word: string | undefined, g: WordGroup) => {
    const k = sp.key(word ?? "");
    if (!k) return;
    const s = map.get(k);
    if (s) s.add(g);
    else map.set(k, new Set([g]));
  };
  for (const t of data.txs) add(t.category, txGroup(t));
  for (const b of data.budget) {
    add(b.item, cfType(b.section));
    add(b.sub, "sub");
  }
  for (const b of data.balances) {
    add(b.name, "pos");
    add(b.sub, "pos");
  }
  const none: ReadonlySet<WordGroup> = new Set();
  return { of: (word: string): ReadonlySet<WordGroup> => map.get(sp.key(word)) ?? none };
}
