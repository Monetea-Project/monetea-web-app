// Catatan pembaruan yang tampil di halaman utama (pilih vault). Versi TERBARU di atas; versi pertama = versi aplikasi saat ini
// (samakan dengan "version" di package.json setiap rilis).

export type Bi = { en: string; id: string };
export type ChangeItem = { icon: string; title: Bi; text: Bi };
export type Release = { version: string; date: string; items: ChangeItem[] };

export const CHANGELOG: Release[] = [
  {
    version: "1.0.0",
    date: "2026-12-02",
    items: [
      {
        icon: "◧",
        title: { en: "Safe to spend & upcoming bills", id: "Sisa Aman Dibelanjakan & Tagihan Terdekat" },
        text: {
          en: "See what's left after bills and budget, per day, and which bills or instalments are due next.",
          id: "Lihat sisa uang setelah tagihan dan anggaran, per hari, serta tagihan atau cicilan yang jatuh tempo berikutnya.",
        },
      },
      {
        icon: "≡",
        title: { en: "Cash book, journal & budget", id: "Buku kas, jurnal & anggaran" },
        text: {
          en: "Record income, spending, transfers and debts; compare each month with your budget in Monthly Cash Flow.",
          id: "Catat pemasukan, pengeluaran, transfer, dan utang; bandingkan tiap bulan dengan anggaran di Arus Kas Bulanan.",
        },
      },
      {
        icon: "▮",
        title: { en: "Dashboard & balance chart", id: "Dasbor & grafik saldo" },
        text: {
          en: "Trends, surplus or deficit, and a balance chart (line or candlestick) on one screen.",
          id: "Tren, surplus atau defisit, dan grafik saldo (garis atau candlestick) dalam satu layar.",
        },
      },
      {
        icon: "✦",
        title: { en: "Tips & Learn", id: "Saran & Belajar" },
        text: {
          en: "Suggestions read from your own numbers, plus a guide, glossary and short tutorials.",
          id: "Saran dari angka keuanganmu sendiri, plus panduan, glosarium, dan tutorial singkat.",
        },
      },
      {
        icon: "⇩",
        title: { en: "Export to XLSX, PDF & CSV", id: "Ekspor ke XLSX, PDF & CSV" },
        text: {
          en: "Save a month, a range of months, or all your data as a spreadsheet or a printable report.",
          id: "Simpan satu bulan, rentang bulan, atau semua data sebagai spreadsheet atau laporan siap cetak.",
        },
      },
      {
        icon: "▣",
        title: { en: "Your data stays on this device", id: "Data tetap di perangkat ini" },
        text: {
          en: "No account, no ads. Only the market widget goes online, to read public prices.",
          id: "Tanpa akun, tanpa iklan. Hanya widget pasar yang online, untuk membaca harga publik.",
        },
      },
    ],
  },
];
