// Uji Tujuan Keuangan: alokasi dari kas bebas & sumber dana pilihan (tanpa hitung ganda), simpan–muat.
// Jalankan: npm run test:goals   (data buatan; tidak menyentuh vault mana pun)
import { cleanFinance } from "../server/finance-clean.ts";
import { planGoals, type Goal, type GoalFunds } from "../src/lib/finance-goals.ts";

let pass = 0, fail = 0;
const eq = (name: string, got: unknown, want: unknown) => {
  const ok = JSON.stringify(got) === JSON.stringify(want);
  ok ? pass++ : fail++;
  console.log(`${ok ? "PASS" : "FAIL"}  ${name}${ok ? "" : `  → dapat ${JSON.stringify(got)}, harusnya ${JSON.stringify(want)}`}`);
};
const g = (id: string, amount: number, sources?: string[], extra: Partial<Goal> = {}): Goal => ({ id, name: id, amount, createdAt: "2026-12-01", ...(sources ? { sources } : {}), ...extra });
const funds = (o: { bca?: number; brk?: number; emas?: number; hp?: number; cashMax?: number; inv?: boolean } = {}): GoalFunds => {
  const bca = o.bca ?? 1000, brk = o.brk ?? 500;
  return { cashMax: o.cashMax ?? bca + brk, list: [
    { pid: "bca", name: "BCA", group: "current", amount: bca, cash: true, kas: true },
    { pid: "brk", name: "Brangkas", group: "current", amount: brk, cash: true, kas: true },
    { pid: "emas", name: "Emas", group: "investment", amount: o.emas ?? 2000, cash: false, kas: !!o.inv },
    { pid: "hp", name: "Ponsel", group: "personal", amount: o.hp ?? 4000, cash: false, kas: false },
  ] };
};
const alloc = (goals: Goal[], kas: number, f?: GoalFunds) => planGoals(goals, kas, 0, "2026-12", f).map((r) => r.alloc);

eq("tanpa sumber: sama seperti dulu", alloc([g("a", 300), g("b", 900)], 1000, funds()), [300, 700]);
eq("tanpa sumber & tanpa daftar pos", alloc([g("a", 300), g("b", 900)], 1000), [300, 700]);
eq("sumber pilihan terisi walau kas bebas minus", alloc([g("a", 800, ["bca"])], -400, funds()), [800]);
eq("beberapa sumber dijumlah", alloc([g("a", 5000, ["bca", "emas"])], 0, funds()), [3000]);
eq("uang yang sama tidak dihitung dua kali", alloc([g("a", 900), g("b", 700, ["bca"])], 1000, funds()), [300, 700]);
eq("investasi di luar kas bebas tidak mengurangi kas bebas", alloc([g("a", 900), g("b", 700, ["emas"])], 1000, funds()), [900, 700]);
eq("investasi yang diikutkan mengurangi kas bebas", alloc([g("a", 900), g("b", 700, ["emas"])], 1000, funds({ inv: true })), [300, 700]);
eq("barang pribadi terhitung penuh & tidak mengurangi kas bebas", alloc([g("a", 900), g("b", 9000, ["hp", "emas"])], 1000, funds({ inv: false })), [900, 6000]);
eq("batas uang titipan hanya berlaku untuk kas", alloc([g("a", 9000, ["bca", "hp"])], 0, funds({ cashMax: 100 })), [4100]);
eq("dua tujuan, satu sumber: menurut prioritas", alloc([g("a", 700, ["bca"]), g("b", 700, ["bca"])], 0, funds()), [700, 300]);
eq("uang titipan tidak ikut dipakai", alloc([g("a", 1500, ["bca", "brk"])], 0, funds({ cashMax: 1250 })), [1250]);
eq("pos sudah ditutup = nol", alloc([g("a", 700, ["hilang"])], 1000, funds()), [0]);
eq("tujuan tercapai tidak memakai sumber", alloc([g("x", 900, ["bca"], { doneAt: "2026-12-02" }), g("b", 700, ["bca"])], 0, funds()), [700, 900]);
eq("status tertutupi dari sumber pilihan", planGoals([g("a", 700, ["bca"])], 0, 0, "2026-12", funds())[0].status, "covered");
const clean = (x: unknown) => cleanFinance({ goals: [x] }).goals[0];
eq("simpan–muat: sumber dana utuh", clean(g("a", 700, ["bca", "emas"])).sources, ["bca", "emas"]);
eq("simpan: ganda & bukan teks dibuang", clean({ ...g("a", 700), sources: ["bca", "bca", 5, ""] }).sources, ["bca"]);
eq("simpan: tanpa pilihan = tanpa kolom", "sources" in clean(g("a", 700, [])), false);

console.log(`\n${pass} lulus, ${fail} gagal`);
if (fail) process.exit(1);
