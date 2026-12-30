/**
 * SAPAAN DASBOR — di bawah judul utama: salam sesuai jam + nama panggilan, pengingat istirahat (jam makan siang & larut malam),
 * satu kalimat GAMBARAN UMUM keuangan bulan berjalan, dan satu saran umum. Dihitung dari pemasukan − pengeluaran bulan ini
 * (tanpa AI/internet), bahasa santai & ramah. Rincian per item (tagihan, kategori, tujuan) ada di panel "Saran untukmu".
 *   kosong · belum ada pemasukan · kurang (defisit) · impas · aman tapi tipis (sisa < 20 % pemasukan) · bagus (≥ 20 %).
 */

export type GreetLang = "en" | "id";
export type GreetTone = "good" | "warn" | "bad" | "calm";

export type GreetData = {
  daysLeft: number;
  /** pemasukan & pengeluaran bulan berjalan */
  income: number;
  expense: number;
};

export type Greeting = {
  hello: string;
  /** pengingat istirahat (hanya di jam tertentu) */
  rest?: string;
  status: string;
  tip: string;
  tone: GreetTone;
};

type Fmt = { money: (n: number) => string };

/** bagian hari dari jam lokal 0–23 */
export const dayPart = (h: number) => (h >= 4 && h < 11 ? "morning" : h >= 11 && h < 15 ? "noon" : h >= 15 && h < 18 ? "afternoon" : "night");


export function greet(o: { hour: number; name: string; lang: GreetLang; data: GreetData | null } & Fmt): Greeting {
  const { hour, lang, data: d, money } = o;
  const id = lang === "id";
  const name = o.name.trim();
  const part = dayPart(hour);
  const salam = id
    ? { morning: "Selamat pagi", noon: "Selamat siang", afternoon: "Selamat sore", night: "Selamat malam" }[part]
    : { morning: "Good morning", noon: "Good afternoon", afternoon: "Good afternoon", night: "Good evening" }[part];
  const hello = name ? `${salam}, ${name}` : salam;

  let rest: string | undefined;
  if (hour === 12) {
    rest = id
      ? "Udah jam makan siang nih. Jangan lupa makan dan rehat sebentar ya. Angka-angkanya nggak bakal kabur kok."
      : "It's lunchtime. Grab something to eat and take a short break. The numbers will still be here.";
  } else if (hour >= 22 || hour < 4) {
    rest = id
      ? "Udah larut banget nih. Jangan begadang ya, catatan keuangannya bisa dilanjut besok pagi dengan kepala yang lebih segar."
      : "It's getting really late. Don't stay up too long, your records can wait until tomorrow morning.";
  }

  if (!d) {
    return {
      hello, rest, tone: "calm",
      status: id ? "Buka atau buat vault dulu, nanti aku ceritain kondisi keuanganmu di sini." : "Open or create a vault first, and I'll sum up your finances here.",
      tip: id ? "Semua data tersimpan di komputermu sendiri, jadi aman." : "All data stays on your own computer.",
    };
  }

  // GAMBARAN UMUM bulan berjalan — sengaja tidak per item (tagihan/kategori ada di panel "Saran untukmu")
  const net = d.income - d.expense;
  // daysLeft sudah termasuk hari ini
  const sisaHari = d.daysLeft > 1
    ? (id ? `Bulan ini tinggal ${d.daysLeft} hari, termasuk hari ini.` : `${d.daysLeft} days left this month, including today.`)
    : (id ? "Hari ini hari terakhir bulan ini." : "Today is the last day of the month.");

  // belum ada catatan
  if (d.income === 0 && d.expense === 0) {
    return {
      hello, rest, tone: "calm",
      status: id ? "Belum ada transaksi yang tercatat bulan ini, jadi aku belum bisa bilang keuanganmu lagi gimana." : "Nothing's been recorded this month yet, so I can't tell how things are going.",
      tip: id
        ? "Yuk catat pemasukan atau pengeluaran pertamamu di Jurnal Umum, biar gambarannya mulai kelihatan."
        : "Record your first income or expense in the General Journal to start seeing the picture.",
    };
  }

  // belum ada pemasukan, tapi sudah ada pengeluaran
  if (d.income === 0) {
    return {
      hello, rest, tone: "warn",
      status: id
        ? `Bulan ini belum ada pemasukan yang masuk, sementara pengeluaran udah ${money(d.expense)}. Kalau memang belum gajian, wajar kok.`
        : `No income has come in yet this month, while you've already spent ${money(d.expense)}. Totally normal if payday hasn't come yet.`,
      tip: id
        ? "Sambil nunggu pemasukan, pakai uangnya buat yang penting-penting dulu ya."
        : "Until money comes in, stick to the essentials.",
    };
  }

  // kurang: pengeluaran > pemasukan
  if (net < 0) {
    return {
      hello, rest, tone: "bad",
      status: id
        ? `Keuanganmu bulan ini lagi kurang. Pengeluaran ${money(-net)} lebih besar dari pemasukan.`
        : `Money's a bit tight this month. You've spent ${money(-net)} more than you've earned.`,
      tip: id
        ? `${sisaHari} Fokus ke kebutuhan pokok dulu dan tunda belanja yang bisa ditunda, biar bulan depan bisa mulai lebih lega.`
        : `${sisaHari} Stick to the essentials and put off what can wait, so next month starts on a better footing.`,
    };
  }

  // impas
  if (net === 0) {
    return {
      hello, rest, tone: "calm",
      status: id ? "Keuanganmu bulan ini pas-pasan, pemasukan dan pengeluaran sama persis." : "You're breaking exactly even this month.",
      tip: id ? "Coba sisihkan sedikit di awal bulan depan sebelum belanja, biar ada yang bisa ditabung." : "Try setting a little aside at the start of next month before spending, so something gets saved.",
    };
  }

  // surplus: bagus (sisa ≥ 20 % pemasukan) atau aman tapi tipis
  const rate = net / d.income;
  if (rate >= 0.2) {
    return {
      hello, rest, tone: "good",
      status: id
        ? `Keuanganmu bulan ini lagi bagus. Pemasukan masih jauh di atas pengeluaran, selisihnya ${money(net)}.`
        : `Your finances are looking good this month. Income is well above spending, with ${money(net)} left over.`,
      tip: id
        ? "Mumpung lagi longgar, langsung sisihkan sebagian sisanya ke tabungan atau tujuan keuanganmu sebelum kepakai yang lain."
        : "While things are comfortable, move part of what's left into savings or your goals before it gets spent.",
    };
  }
  return {
    hello, rest, tone: "warn",
    status: id
      ? `Keuanganmu bulan ini masih aman, tapi tipis. Pemasukan cuma ${money(net)} lebih besar dari pengeluaran.`
      : `You're still in the green this month, but only just. You've earned ${money(net)} more than you've spent.`,
    tip: id
      ? `${sisaHari} Tahan dulu belanja yang nggak penting, biar nggak jadi minus.`
      : `${sisaHari} Hold off on non-essentials so you don't end up in the red.`,
  };
}
