// HASIL TERTIMBANG WAKTU SETOR (money-weighted / XIRR): setoran yang baru masuk tidak dianggap sudah bekerja sejak awal.
// Di bawah 12 bulan hasilnya TIDAK disetahunkan (1% dalam sebulan bukan berarti 12,7% setahun): yang dilaporkan hasil selama periodenya.

/** uang masuk ke investasi = minus, uang yang kembali (cair, dividen, nilai akhir) = plus */
export type CashFlow = { date: string; amount: number };
/** `rate` 0,062 = 6,2%. `annual` false = hasil selama `days` hari, bukan per tahun. */
export type Performance = { rate: number; annual: boolean; days: number; from: string };

const DAY = 86_400_000;
const YEAR = 365;

/** null = belum bisa dihitung (belum lewat sehari, tidak ada setoran, atau tidak ada jawaban yang masuk akal). */
export function moneyWeighted(flows: CashFlow[], value: number, end: string): Performance | null {
  // transaksi bertanggal sesudah `end` tetap termasuk di nilai, jadi dihitung per `end`
  const list = flows.filter((f) => f.amount).map((f) => ({ ...f, date: f.date > end ? end : f.date })).sort((a, b) => a.date.localeCompare(b.date));
  const from = list.find((f) => f.amount < 0)?.date;
  if (!from) return null;
  // sudah habis: periodenya berhenti di uang terakhir yang kembali
  const stop = (Math.abs(value) < 1 && list.findLast((f) => f.amount > 0)?.date) || end;
  const days = Math.round((Date.parse(stop) - Date.parse(from)) / DAY);
  if (days < 1) return null;
  const pts = [...list, { date: stop, amount: value }].map((f) => ({ t: Math.min(1, (Date.parse(stop) - Date.parse(f.date)) / DAY / days), a: f.amount }));
  const done = (growth: number): Performance => ({ rate: (days >= YEAR ? growth ** (YEAR / days) : growth) - 1, annual: days >= YEAR, days, from });
  if (!pts.some((p) => p.a > 0)) return done(0);
  // cari k = ln(pertumbuhan selama periode) yang membuat jumlahnya nol, mulai dari yang terdekat dengan 0
  const f = (k: number) => pts.reduce((s, p) => s + p.a * Math.exp(k * p.t), 0);
  if (Math.abs(f(0)) < 0.5) return done(1);
  const root = (a: number, b: number) => {
    for (let i = 0; i < 80; i++) { const mid = (a + b) / 2; if (f(a) * f(mid) <= 0) b = mid; else a = mid; }
    return (a + b) / 2;
  };
  const STEP = 0.02;
  for (let i = 0; i < 700; i++) {
    const near = i * STEP, far = near + STEP;
    if (f(near) * f(far) <= 0) return done(Math.exp(root(near, far)));
    if (f(-near) * f(-far) <= 0) return done(Math.exp(root(-near, -far)));
  }
  return null;
}
