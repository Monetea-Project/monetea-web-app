import { ScrollX } from "@/components/ScrollX";
import { Pop } from "../Pop";
import { useEffect, useMemo, useState, type ReactNode } from "react";
import type { Lang } from "@/lib/i18n";
import { useTheme } from "@/lib/theme";

// Tab GUIDE (alur uang + cara mencatat tiap fitur) dan GLOSSARY (daftar istilah). Dua bahasa: en · id
// (bahasa lain yang tersembunyi jatuh ke en). Isi mengikuti perilaku kode di src/lib/finance*.ts & FinancePage.tsx —
// bila perilaku fitur berubah, perbarui teks di sini juga.

type Bi = { en: string; id: string };
const pickBi = (v: Bi, lang: Lang) => (lang === "id" ? v.id : v.en);

/* ───────────────────────────── GUIDE ───────────────────────────── */

const FLOW: { title: Bi; body: Bi; where: Bi }[] = [
  {
    title: { en: "Money comes in", id: "Uang masuk" },
    body: { en: "Salary, business income, a gift, a refund — any money you receive.", id: "Gaji, hasil usaha, hadiah, pengembalian dana — uang apa pun yang Anda terima." },
    where: { en: "Real life", id: "Kehidupan nyata" },
  },
  {
    title: { en: "Record it as Income", id: "Catat sebagai Pemasukan" },
    body: { en: "General Journal → Record a transaction → type Income. Fill the date, Category (e.g. Gaji), amount, and To = the account it landed in (e.g. Mandiri).", id: "Jurnal Umum → Catat transaksi → jenis Pemasukan. Isi tanggal, Kategori (mis. Gaji), jumlah, dan Ke = pos tempat uang masuk (mis. Mandiri)." },
    where: { en: "General Journal", id: "Jurnal Umum" },
  },
  {
    title: { en: "The account balance rises", id: "Saldo pos bertambah" },
    body: { en: "The To account in Wealth System gets the amount as Movement, so its Closing balance goes up automatically.", id: "Pos Ke di Sistem Kekayaan menerima jumlah itu sebagai Mutasi, sehingga Saldo akhirnya naik otomatis." },
    where: { en: "Wealth System", id: "Sistem Kekayaan" },
  },
  {
    title: { en: "Actual fills the budget", id: "Aktual mengisi anggaran" },
    body: { en: "In Monthly Cash Flow, the income row whose Item equals the Category gets the amount in Actual; Variance shows how far it is from the budget.", id: "Di Arus Kas Bulanan, baris pemasukan yang Item-nya sama dengan Kategori mendapat jumlah itu di Aktual; Selisih menunjukkan jaraknya dari anggaran." },
    where: { en: "Monthly Cash Flow", id: "Arus Kas Bulanan" },
  },
  {
    title: { en: "Reports update", id: "Laporan ikut berubah" },
    body: { en: "Dashboard (trend, surplus/deficit, balance sheet), the Transaction Journal and the sidebar summary all count the new income.", id: "Dasbor (tren, surplus/defisit, neraca saldo), Jurnal Transaksi, dan ringkasan di sidebar langsung menghitung pemasukan baru." },
    where: { en: "Dashboard · Journal", id: "Dasbor · Jurnal" },
  },
  {
    title: { en: "Money moves on", id: "Uang dipakai / dipindah" },
    body: { en: "From there the money is spent (Expense), saved or moved (Wealth transfer), or used to pay a debt (Debt → Pay debt) — each recorded in the General Journal with a From account.", id: "Selanjutnya uang dibelanjakan (Pengeluaran), ditabung atau dipindah (Transfer Kekayaan), atau dipakai membayar utang (Utang → Bayar utang) — masing-masing dicatat di Jurnal Umum dengan pos Dari." },
    where: { en: "General Journal", id: "Jurnal Umum" },
  },
];

type Section = { id: string; title: Bi; intro?: Bi; steps?: Bi[]; points?: Bi[]; example?: Bi };

const SECTIONS: { group: Bi; items: Section[] }[] = [
  {
    group: { en: "Recording transactions (General Journal)", id: "Mencatat transaksi (Jurnal Umum)" },
    items: [
      {
        id: "ledger-page",
        title: { en: "The General Journal page", id: "Halaman Jurnal Umum" },
        intro: { en: "This month's summary on the left, the Record a transaction form on the right, and the Transaction Journal below.", id: "Ringkasan Bulan Ini di kiri, form Catat Transaksi di kanan, dan Jurnal Transaksi di bawahnya." },
        points: [
          { en: "This month's summary: cash balance, income and expenses this month, debt/transfers, then income and expenses per category with a bar showing each category's share of the total.", id: "Ringkasan Bulan Ini: saldo kas, pemasukan dan pengeluaran bulan ini, utang/transfer, lalu pemasukan dan pengeluaran per kategori dengan garis porsi tiap kategori dari totalnya." },
          { en: "The category lists show as many categories as fit in the box (largest first). The rest are combined into “+N more categories” — click it to see them.", id: "Daftar kategori menampilkan sebanyak yang muat di kotaknya (terbesar dulu). Sisanya digabung jadi “+N kategori lain” — klik untuk melihat rinciannya." },
          { en: "The form keeps the same height for every type, so switching tabs does not move the page. When the box is narrow (e.g. the right panel is open), the type tabs become icons.", id: "Tinggi form sama untuk semua jenis, jadi pindah tab tidak menggeser halaman. Bila kotaknya sempit (mis. panel kanan terbuka), tab jenis berubah jadi ikon." },
          { en: "? at the end of the type tabs explains what the chosen type does — click it.", id: "? di ujung tab jenis menjelaskan apa yang dilakukan jenis yang dipilih — klik untuk membukanya." },
          { en: "Amounts can be calculated like in Excel: type =5600+59500 and press Enter, and the field becomes 65100. You can use + − × ÷, brackets and percent. On phones, tap the buttons below the field.", id: "Jumlah bisa dihitung seperti di Excel: ketik =5600+59500 lalu Enter, isiannya menjadi 65100. Bisa pakai + − × ÷, tanda kurung, dan persen. Di HP, pakai tombol di bawah isian." },
          { en: "Save sits at the bottom of the form; “Still needed” next to it lists what is missing. The red “Pick the account (From/To)” warning appears only after you start filling the form.", id: "Simpan ada di dasar form; “Lengkapi dulu” di sebelahnya menyebut yang belum diisi. Peringatan merah “Pilih pos (Dari/Ke)” baru muncul setelah form mulai diisi." },
          { en: "The same form is in the right panel as Quick entry (on other tabs): icon tabs with the active type written below, and Invoice folded under “More details”.", id: "Form yang sama ada di panel kanan sebagai Catat cepat (di tab lain): tab berupa ikon dengan nama jenis aktif di bawahnya, serta Invoice dilipat di “Detail lainnya”." },
        ],
      },
      {
        id: "tx-in",
        title: { en: "Income", id: "Pemasukan" },
        intro: { en: "Money you receive. Counted as income in every report.", id: "Uang yang Anda terima. Dihitung sebagai pemasukan di semua laporan." },
        steps: [
          { en: "Open General Journal and pick type Income.", id: "Buka Jurnal Umum, pilih jenis Pemasukan." },
          { en: "Pick the date (clicking a day in the sidebar calendar also sets it).", id: "Pilih tanggal (klik tanggal di kalender sidebar juga mengisinya)." },
          { en: "To: the account the money lands in (e.g. a bank account).", id: "Ke: pos tempat uang masuk (mis. rekening bank)." },
          { en: "Category: the source, written the same as the budget Item (e.g. Gaji) so Actual is matched.", id: "Kategori: sumbernya, ditulis sama dengan Item anggaran (mis. Gaji) agar Aktual tercocokkan." },
          { en: "Amount, then optional Quantity, Notes and Invoice (a link, or a PDF/image up to 10 MB) → Save.", id: "Jumlah, lalu opsional Kuantitas, Keterangan, dan Invoice (tautan, atau PDF/gambar maks. 10 MB) → Simpan." },
        ],
        example: { en: "Salary Rp5,000,000 into Mandiri: Income · To = Mandiri · Category = Gaji · 5000000.", id: "Gaji Rp5.000.000 masuk Mandiri: Pemasukan · Ke = Mandiri · Kategori = Gaji · 5000000." },
      },
      {
        id: "tx-out",
        title: { en: "Expense", id: "Pengeluaran" },
        intro: { en: "Spending paid with your own money. Bought it on paylater or credit? Use Debt/Lent → Paylater purchase.", id: "Belanja yang dibayar dengan uang sendiri. Belanja pakai paylater atau utang? Catat di Utang/Piutang → Belanja paylater." },
        steps: [
          { en: "From = the Current Assets account that paid (accounts are grouped by their Wealth table).", id: "Dari = pos Aset Lancar yang membayar (pos dikelompokkan sesuai tabelnya di Wealth)." },
          { en: "Category = the expense Item in the budget (e.g. Makan, Transport); write the sub-item in Notes if the budget row has one.", id: "Kategori = Item pengeluaran di anggaran (mis. Makan, Transport); tulis sub-item di Keterangan bila baris anggaran memilikinya." },
        ],
        points: [
          { en: "The account balance falls and it is an expense on this date.", id: "Saldo pos berkurang dan jadi pengeluaran di tanggal ini." },
          { en: "If the amount is larger than the balance of that account, a red warning appears — check the Wealth balance.", id: "Bila jumlah melebihi saldo pos itu, muncul peringatan merah — periksa saldo di Sistem Kekayaan." },
        ],
        example: { en: "Lunch Rp25,000 from cash: Expense · From = Tunai · Category = Makan · 25000.", id: "Makan siang Rp25.000 dari dompet: Pengeluaran · Dari = Tunai · Kategori = Makan · 25000." },
      },
      {
        id: "tx-pay",
        title: { en: "Debt", id: "Utang" },
        intro: { en: "Everything about debt: Pay debt, Paylater purchase, or Borrow money. The choices are icons in one row; the name of the active one is written above them.", id: "Semua urusan utang: Bayar utang, Belanja paylater, atau Pinjam uang. Pilihannya berupa ikon satu baris; nama yang sedang aktif tertulis di atasnya." },
        steps: [
          { en: "Paylater purchase: Debt account = an existing one (Kredivo, a bank, a person…), or + New debt account… with its name and Wealth table. Optional: tick “This item becomes an asset” for work tools or business capital, and open Instalment schedule.", id: "Belanja paylater: Pos utang = yang sudah ada (Kredivo, bank, orang…), atau + Pos utang baru… dengan nama dan tabelnya di Wealth. Opsional: centang “Barang ini jadi aset” untuk alat kerja atau modal usaha, dan buka Jadwal cicilan." },
          { en: "Pay debt: From = the cash account, To = the debt being paid. If the debt has an instalment schedule, pick the purchase or loan — the next principal and interest are filled in (editable). Add a penalty/admin fee if any.", id: "Bayar utang: Dari = pos kas, Ke = utang yang dibayar. Bila utang punya jadwal cicilan, pilih belanja atau pinjamannya — pokok dan bunga berikutnya terisi (bisa diubah). Tambahkan denda/biaya admin bila ada." },
          { en: "Borrow money: Creditor = an existing one or + New creditor…, Money goes to = where it lands, Money received = the amount that reached you. For an instalment loan, fill in the instalment, tenor and first date: the total and interest are worked out for you.", id: "Pinjam uang: Kreditur = yang sudah ada atau + Kreditur baru…, Masuk ke = pos tempat uang masuk, Uang diterima = jumlah yang benar-benar cair. Untuk pinjaman bercicilan, isi cicilan, tenor, dan tanggal cicilan pertama: total bayar dan bunganya terhitung sendiri." },
        ],
        points: [
          { en: "Paylater purchase: the debt grows and cash is untouched. With “Count debt as expense: When paid” (default) it becomes an expense only when you pay the instalments; with “When bought” it is an expense on this date (unless the item becomes an asset). The switch is in Settings → Calculation.", id: "Belanja paylater: utangnya bertambah, kas tidak berubah. Dengan “Utang dihitung pengeluaran: Saat bayar” (bawaan) baru jadi pengeluaran saat cicilannya dibayar; dengan “Saat belanja” jadi pengeluaran di tanggal ini (kecuali barangnya jadi aset). Pilihannya ada di Pengaturan → Perhitungan." },
          { en: "Instalment schedule: fill all three or leave all empty. Instalment × tenor must not be less than the amount.", id: "Jadwal cicilan: isi ketiganya atau kosongkan semua. Cicilan × tenor tidak boleh kurang dari jumlah." },
          { en: "Instalments not equal (e.g. 450,000 then 150,000)? Fill Tenor, tick “Instalments differ…”, then set each instalment's date and amount. The total interest (all instalments − amount) is spread in proportion to each instalment.", id: "Cicilan tidak sama (mis. 450.000 lalu 150.000)? Isi Tenor, centang “Jumlah atau tanggal tiap cicilan berbeda…”, lalu atur tanggal dan jumlah tiap cicilan. Total bunga (semua cicilan − jumlah) dibagi sebanding besar tiap cicilan." },
          { en: "Pay debt: cash falls by the total. Only the principal lowers the debt; interest + penalty are an expense under “Biaya utang”. “When paid” (default): the principal is also an expense, under the Category (default: the debt account's name) — except returning a cash loan or an instalment of a productive purchase. “When bought”: the principal is not an expense (it was counted at purchase). Never counted twice.", id: "Bayar utang: kas berkurang sebesar total. Hanya pokok yang mengurangi utang; bunga + denda menjadi pengeluaran “Biaya utang”. “Saat bayar” (bawaan): pokok juga jadi pengeluaran, dengan Kategori (bawaan: nama pos utang) — kecuali pengembalian pinjaman tunai atau cicilan belanja produktif. “Saat belanja”: pokok bukan pengeluaran (sudah dihitung saat belanja). Tidak pernah dihitung dua kali." },
          { en: "Borrow money: cash and debt both rise — not income. It shows in the Fund transfers card under Debts & Arrears or Paylater, depending on the lender.", id: "Pinjam uang: kas dan utang sama-sama naik — bukan pemasukan. Tampil di kartu Pemindahan Dana pada Utang & Tunggakan atau Paylater, sesuai krediturnya." },
          { en: "One account used for both paylater purchases and a cash loan? When paying, pick which one it is for, so the loan principal is not counted as an expense twice.", id: "Satu pos dipakai untuk belanja paylater dan pinjaman tunai? Saat membayar, pilih yang mana, supaya pokok pinjamannya tidak terhitung pengeluaran dua kali." },
          { en: "You can also pay from Monthly Cash Flow → Debt payments → Pay.", id: "Bisa juga membayar dari Arus Kas Bulanan → Pembayaran Utang → Bayar." },
        ],
        example: { en: "Shoes Rp200,000 with Kredivo: Debt/Lent · Paylater purchase · Debt account = Kredivo · Category = Belanja · 200000. Borrow Rp1,000,000 from Budi into BCA, then return it with Rp50,000 interest: Debt/Lent · Borrow money · Creditor = Budi · Money goes to = BCA · 1000000; later Debt/Lent · Pay debt · From = BCA · To = Budi · principal 1000000 · interest 50000.", id: "Sepatu Rp200.000 pakai Kredivo: Utang/Piutang · Belanja paylater · Pos utang = Kredivo · Kategori = Belanja · 200000. Pinjam Rp1.000.000 dari Budi ke BCA, lalu dikembalikan dengan bunga Rp50.000: Utang/Piutang · Pinjam uang · Kreditur = Budi · Masuk ke = BCA · 1000000; nanti Utang/Piutang · Bayar utang · Dari = BCA · Ke = Budi · pokok 1000000 · bunga 50000." },
      },
      {
        id: "tx-lend",
        title: { en: "Money you lent or paid for someone", id: "Piutang (meminjamkan atau menalangi)" },
        intro: { en: "Money that is still yours but is with someone else. Lending it is not an expense, and getting it back is not income.", id: "Uang yang masih milik Anda, tetapi sedang di tangan orang lain. Meminjamkannya bukan pengeluaran, dan menerimanya kembali bukan pemasukan." },
        steps: [
          { en: "Lend: Debt/Lent → Lend / pay for someone. From = your cash account, Lent to = the person or + New person…. The promised date is optional.", id: "Pinjamkan: Utang/Piutang → Pinjamkan / talangi. Dari = pos kas, Dipinjamkan ke = orangnya atau + Orang baru…. Tanggal janji bayar boleh kosong." },
          { en: "Paid back, in full or in part: Debt/Lent → Get paid back. Paid back by = the person, To = the account the money lands in.", id: "Dibayar, lunas atau sebagian: Utang/Piutang → Piutang dibayar. Dibayar oleh = orangnya, Ke = rekening tempat uang masuk." },
          { en: "Shared bill you paid first: record your own share as Expense, and their share with Lend / pay for someone.", id: "Menalangi tagihan patungan: catat bagian Anda sebagai Pengeluaran, dan bagian mereka lewat Pinjamkan / talangi." },
          { en: "They will never pay: Debt/Lent → Never paid back, then pick the person. What they owe falls and becomes your expense.", id: "Tidak akan dibayar: Utang/Piutang → Tidak dibayar, lalu pilih orangnya. Piutangnya berkurang dan menjadi pengeluaran Anda." },
        ],
        points: [
          { en: "Wealth System → Money Owed to You shows what each person still owes. Money you lent before using the app can be added there with + Add row.", id: "Sistem Kekayaan → Piutang menampilkan sisa tiap orang. Piutang lama dari sebelum memakai aplikasi bisa ditambahkan di sana lewat + Tambah baris." },
          { en: "Counted in net worth, but not in Safe to spend.", id: "Dihitung dalam kekayaan bersih, tetapi tidak dalam Sisa aman." },
          { en: "Once the promised date arrives and it is not settled, “For you” reminds you.", id: "Bila tanggal janji sudah tiba dan belum lunas, “Saran untukmu” mengingatkan." },
        ],
        example: { en: "Dinner Rp300,000, half is Budi's: Expense 150000 · Category = Makan, then Debt/Lent · Lend / pay for someone · From = BCA · Lent to = Budi · 150000.", id: "Makan Rp300.000, separuhnya bagian Budi: Pengeluaran 150000 · Kategori = Makan, lalu Utang/Piutang · Pinjamkan / talangi · Dari = BCA · Dipinjamkan ke = Budi · 150000." },
      },
      {
        id: "tx-transfer",
        title: { en: "Wealth transfer", id: "Transfer Kekayaan" },
        intro: { en: "Moving money between your own assets. Not income, not expense.", id: "Memindah uang antar-aset milik sendiri. Bukan pemasukan, bukan pengeluaran." },
        steps: [
          { en: "Pick Wealth transfer, then Between accounts.", id: "Pilih Transfer Kekayaan, lalu Antar pos." },
          { en: "From = where the money leaves, To = where it goes (e.g. BCA → E-mas, bank → wallet for a cash withdrawal, bank → e-wallet top-up).", id: "Dari = asal uang, Ke = tujuannya (mis. BCA → E-mas, bank → dompet untuk tarik tunai, bank → e-wallet untuk top up)." },
        ],
        points: [{ en: "Both balances move in Wealth System; income and expense reports stay the same.", id: "Kedua saldo bergeser di Sistem Kekayaan; laporan pemasukan dan pengeluaran tidak berubah." },
          { en: "Saving up for a budget row? Pick it under For a budget row. The row then shows Set aside, and Funds ready once it covers the budget. Actual only rises when you spend from that account with the same Category (and the Sub-item in the note), so nothing is counted twice.", id: "Menyimpan uang untuk satu baris anggaran? Pilih barisnya di Untuk anggaran. Baris itu menampilkan Disisihkan, dan Dana siap bila sudah menutup anggarannya. Aktual baru naik saat Anda belanja dari pos itu dengan Kategori yang sama (dan Sub-item di catatan), jadi tidak terhitung dua kali." },
          { en: "Money set aside stays reserved in Safe to spend and carries over to the next month. To cancel, transfer it out of that account and pick Take back from savings.", id: "Uang yang disisihkan tetap dicadangkan di Sisa Aman dan terbawa ke bulan berikutnya. Untuk membatalkan, transfer keluar dari pos itu lalu pilih Ambil kembali dari simpanan." }],
      },
      {
        id: "tx-trust",
        title: { en: "Money held for others (e.g. school funds)", id: "Uang titipan (mis. uang sekolah)" },
        intro: { en: "Money that sits in your account but belongs to someone else — a school, a class, an organisation, family. It is not your asset, not income and not a dividend: it is held in trust (recorded under Liabilities → Held for others).", id: "Uang yang ada di rekening Anda tetapi milik orang lain — sekolah, kelas, organisasi, keluarga. Bukan aset Anda, bukan pemasukan, bukan dividen: itu titipan (dicatat di Kewajiban → Dana Titipan)." },
        steps: [
          { en: "Receive: Transfer → Receive held money. Held for = an existing held-for account or + New held-for account…, To = the account where the money landed.", id: "Terima: Transfer → Terima titipan. Titipan dari = pos titipan yang ada atau + Pos titipan baru…, Ke = rekening tempat uang masuk." },
          { en: "Spend it for them or hand it back: Transfer → Use / return held money. From = your cash account, To = the held-funds account.", id: "Dipakai untuk keperluan mereka atau diserahkan kembali: Transfer → Pakai / kembalikan titipan. Dari = rekening kas, Ke = pos titipan." },
          { en: "Money already in your account but never recorded: Transfer → Receive held money, tick “The money is already in this account”. Only the held-funds account is created; your cash balance stays.", id: "Uangnya sudah lama ada di rekening tapi belum pernah dicatat: Transfer → Terima titipan, centang “Uangnya sudah ada di rekening”. Yang dibuat hanya pos titipan; saldo kas tidak berubah." },
          { en: "Recorded it earlier as Income? Edit that transaction and change it to Transfer → Receive held money — the false income disappears from your reports.", id: "Dulu tercatat sebagai Pemasukan? Ubah transaksi itu menjadi Transfer → Terima titipan — pemasukan palsunya hilang dari laporan." },
        ],
        points: [
          { en: "Never income or expense; net worth does not change when you receive or use it.", id: "Tidak pernah menjadi pemasukan atau pengeluaran; kekayaan bersih tidak berubah saat diterima atau dipakai." },
          { en: "Not counted as debt (debt summary, forecast and tips), and Safe to spend leaves it out, so you never plan to spend money that is not yours.", id: "Tidak dihitung sebagai utang (ringkasan, ramalan, saran), dan Sisa aman tidak menghitungnya, jadi uang yang bukan milik Anda tidak ikut direncanakan untuk dibelanjakan." },
          { en: "Wealth shows “Held for others in your cash · Your own money”. If held funds exceed your cash, “For you” warns that some of it was spent.", id: "Kekayaan menampilkan “Uang titipan di kas · Uang pribadi”. Bila titipan lebih besar dari kas, “Saran untukmu” memberi tahu bahwa sebagian sudah terpakai." },
        ],
        example: { en: "You hold the class fund: receive Rp1,000,000 into BCA (Transfer · Receive held money · Held for = Class 7A · To = BCA), then buy Rp400,000 of supplies for the class (Transfer · Use / return held money · From = BCA · To = Class 7A). Held funds left: Rp600,000; your expenses stay Rp0.", id: "Anda memegang uang kas kelas: terima Rp1.000.000 ke BCA (Transfer · Terima titipan · Titipan dari = Kas Kelas 7A · Ke = BCA), lalu belanja perlengkapan kelas Rp400.000 (Transfer · Pakai / kembalikan titipan · Dari = BCA · Ke = Kas Kelas 7A). Sisa titipan: Rp600.000; pengeluaran Anda tetap Rp0." },
      },
    ],
  },
  {
    group: { en: "Planning (Monthly Cash Flow)", id: "Perencanaan (Arus Kas Bulanan)" },
    items: [
      {
        id: "cf-budget",
        title: { en: "Budget (Projected)", id: "Anggaran (Projected)" },
        intro: { en: "Plan each income and expense line per month, in five sections: Active Incomes, Other Incomes, Fixed, Variable and Discretionary Expenses.", id: "Rencanakan tiap baris pemasukan dan pengeluaran per bulan, dalam lima bagian: Pemasukan Aktif, Pemasukan Lainnya, Pengeluaran Tetap, Variabel, dan Diskresioner." },
        steps: [
          { en: "Pick the month in the sidebar calendar.", id: "Pilih bulan di kalender sidebar." },
          { en: "Press + Add row in a section, fill in the form, then Save. Total = Qty × Price. The pencil and bin at the end of a row edit or delete it.", id: "Tekan + Tambah baris di sebuah bagian, isi formulirnya, lalu Simpan. Total = Jumlah × Harga. Ikon pensil dan tong sampah di ujung baris untuk mengubah atau menghapusnya." },
        ],
        points: [
          { en: "The budget carries forward: a month without its own change uses the last filled month. Carried rows are marked ↻ (hover to see the source).", id: "Anggaran berantai: bulan tanpa perubahan sendiri memakai bulan terakhir yang diisi. Baris turunan ditandai ↻ (arahkan kursor untuk melihat asalnya)." },
          { en: "Changing Item, Sub-item, date, Qty or Price applies to that month and the months after it; earlier months stay the same.", id: "Mengubah Item, Sub-item, tanggal, Jumlah, atau Harga berlaku untuk bulan itu dan sesudahnya; bulan sebelumnya tetap." },
          { en: "Due dates keep the same day in other months (31 is trimmed to 30/28 in shorter months).", id: "Tanggal tetap di hari yang sama di bulan lain (31 dipotong ke 30/28 di bulan yang lebih pendek)." },
          { en: "Carried rows wait for your check: confirm one row with ✓, or all at once with Confirm all below the summary (also in Storage & Backup → Confirm derived data).", id: "Baris turunan menunggu dicek: konfirmasi satu baris dengan ✓, atau semuanya lewat Konfirmasi semua di bawah ringkasan (juga ada di Penyimpanan & Pencadangan → Konfirmasi Turunan Data)." },
        ],
        example: { en: "Change Gaji from Rp1,534,500 to Rp2,000,000 in January: January onward uses Rp2,000,000; December and earlier stay as they were.", id: "Ubah Gaji dari Rp1.534.500 ke Rp2.000.000 di Januari: Januari dan seterusnya memakai Rp2.000.000; Desember dan sebelumnya tetap." },
      },
      {
        id: "cf-actual",
        title: { en: "Actual and Variance", id: "Aktual dan Selisih" },
        points: [
          { en: "Paid from (optional): choose the account that pays for an expense row in its Edit form, or Set account for a whole group. It is only a plan, so Actual does not change. It fills in From when you record the expense, suggests the row when you transfer into that account, and Needed per account shows how much each one is short.", id: "Dibiayai dari (opsional): pilih pos yang membayar satu baris pengeluaran di form Edit, atau Atur pos untuk satu grup sekaligus. Ini hanya rencana, jadi Aktual tidak berubah. Dari terisi sendiri saat Anda mencatat belanjanya, barisnya ditawarkan saat Anda transfer ke pos itu, dan Kebutuhan per Pos menunjukkan kekurangan tiap pos." },
          { en: "Actual is never typed. It is computed from that month's General Journal transactions: Category = Item, and the Sub-item is searched in the note.", id: "Aktual tidak diketik. Dihitung dari transaksi Jurnal Umum bulan itu: Kategori = Item, dan Sub-item dicari di catatan." },
          { en: "Variance = Actual − Projected. Expense with positive Variance = over budget (red). Income with positive Variance = above target (good).", id: "Selisih = Aktual − Anggaran. Pengeluaran dengan Selisih positif = melebihi anggaran (merah). Pemasukan dengan Selisih positif = melampaui target (baik)." },
          { en: "Transactions whose Category matches no budget Item appear as Unbudgeted, itemised per Category in the summary (largest first) — handy for adding budget rows.", id: "Transaksi yang Kategorinya tidak cocok dengan Item anggaran mana pun tampil sebagai Tidak teranggarkan, dirinci per Kategori di ringkasan (terbesar dulu) — bahan untuk menambah baris anggaran." },
          { en: "Next to the Cash Flow Summary: Safe to spend (this month only) = usable money in Current Assets − unpaid debt bills − unspent expense budget, also shown per remaining day. Red = not enough for this month.", id: "Di samping Ringkasan Arus Kas: Sisa Aman Dibelanjakan (hanya bulan berjalan) = uang yang bisa dipakai di Aset Lancar − tagihan utang belum dibayar − anggaran pengeluaran belum terpakai, juga per sisa hari. Merah = tidak cukup untuk bulan ini." },
          { en: "Four ratios below the summary: Savings rate (net ÷ income, aim for 20% or more), Debt payments (÷ income, keep below 30–35%), Spending pace (variable + discretionary budget used, compared with how much of the month has gone; rows without a budget are not counted), and Spent vs budget (all money out ÷ total budget, including spending without a budget). Click a number for the calculation.", id: "Empat rasio di bawah ringkasan: Tingkat tabungan (bersih ÷ pemasukan, idealnya 20% ke atas), Cicilan utang (÷ pemasukan, jaga di bawah 30–35%), Kecepatan belanja (anggaran variabel + diskresioner terpakai, dibanding bulan yang sudah berjalan; baris tanpa anggaran tidak dihitung), dan Uang keluar vs anggaran (semua uang keluar ÷ total anggaran, termasuk belanja tanpa anggaran). Klik angkanya untuk melihat hitungannya." },
          { en: "Due this month: unpaid debt bills and unspent expense budget in one list. Cash covers debt bills first, then dated budget rows; each row shows whether cash covers it, and past ones are marked in red.", id: "Kewajiban Bulan Ini: tagihan utang yang belum lunas dan sisa anggaran pengeluaran dalam satu daftar. Kas menutup tagihan utang dulu, lalu anggaran yang bertanggal; tiap baris menunjukkan apakah sudah tertutup kas, dan yang lewat tanggal ditandai merah." },
          { en: "“When paid” (default): every debt payment of the month (principal + interest + penalty, any Category) goes to the “Debt payments” row of the summary; its budget = that month's bills. Payments to a debt with no bill that month are listed separately. No “Kredivo” or “Biaya utang” budget Item is needed (in this mode such Items stay at 0).", id: "“Saat bayar” (bawaan): semua pembayaran utang bulan itu (pokok + bunga + denda, apa pun Kategorinya) masuk ke baris “Pembayaran Utang” di ringkasan; anggarannya = tagihan bulan itu. Pembayaran ke utang yang tidak punya tagihan bulan itu dirinci terpisah. Tidak perlu Item anggaran “Kredivo” atau “Biaya utang” (di mode ini Item seperti itu tetap 0)." },
  { en: "Cash-loan repayments and instalments of productive purchases are not expenses in this mode (the principal is not spending), so their bills are left out of that budget.", id: "Pengembalian pinjaman tunai dan cicilan belanja produktif bukan pengeluaran di mode ini (pokoknya bukan belanja), jadi tagihannya tidak dihitung ke anggaran itu." },
  { en: "“When bought”: consumptive purchases on credit count under their category in the purchase month; debt payments are not expenses, and interest and penalties count under “Biaya utang”.", id: "“Saat belanja”: belanja konsumtif dengan utang masuk ke kategorinya di bulan belanja; pembayaran utang bukan pengeluaran, sedangkan bunga dan denda masuk ke “Biaya utang”." },
        ],
      },
      {
        id: "cf-delete",
        title: { en: "Deleting a budget row", id: "Menghapus baris anggaran" },
        points: [
          { en: "× asks for confirmation. The row disappears from that month onward; earlier months are unchanged.", id: "× meminta konfirmasi. Baris hilang mulai bulan itu; bulan sebelumnya tidak berubah." },
          { en: "Next month shows a dashed reminder: Put back (the row returns) or Drop too (it stays deleted).", id: "Bulan berikutnya menampilkan pengingat putus-putus: Masukkan lagi (baris kembali) atau Hapus juga (tetap terhapus)." },
        ],
      },
      {
        id: "cf-debt",
        title: { en: "Debt payments", id: "Pembayaran Utang" },
        points: [
          { en: "Scheduled bills falling in the month appear automatically with a status: Paid, Partly paid, Upcoming or Overdue.", id: "Tagihan terjadwal yang jatuh di bulan itu muncul otomatis dengan status: Lunas, Terbayar sebagian, Akan datang, atau Terlambat." },
          { en: "Instalments of a purchase on debt with a schedule appear here automatically (↻ Instalment x of n). Pay fills the instalment amount and splits it: that instalment's interest first, the rest principal.", id: "Cicilan belanja dengan utang yang berjadwal otomatis muncul di sini (↻ Cicilan x dari n). Bayar terisi sebesar cicilan dan dipecah: bunga cicilan itu dulu, sisanya pokok." },
          { en: "Deadlines from Wealth → Liabilities → Plan payoff show up here as bills too (same as + Bill); edit them in either place.", id: "Tenggat dari Kekayaan → Kewajiban → Rencanakan pelunasan juga muncul di sini sebagai tagihan (sama dengan + Tagihan); ubah di salah satu tempat." },
          { en: "Your own bills (+ Bill): Actual = principal paid through Pay debt that is not linked to an instalment schedule, matched to the earliest bills first.", id: "Tagihan sendiri (+ Tagihan): Aktual = pokok yang dibayar lewat Bayar utang yang tidak tertaut ke jadwal cicilan, dicocokkan ke tagihan paling awal dulu." },
          { en: "Pick Pay from (a Current Assets account) above the table — every Pay here is taken from that account.", id: "Pilih Bayar dari (pos Aset Lancar) di atas tabel — setiap Bayar di sini diambil dari pos itu." },
        ],
      },
    ],
  },
  {
    group: { en: "Goals (Financial Goals)", id: "Tujuan (Tujuan Keuangan)" },
    items: [
      {
        id: "goals",
        title: { en: "Financial Goals", id: "Tujuan Keuangan" },
        intro: { en: "What you are saving for, how much, by when — and whether your current assets already cover it.", id: "Mau beli apa, berapa, kapan — dan apakah Aset Lancar sudah cukup." },
        steps: [
          { en: "Press Add goal: what to buy, amount, optional note and optional deadline (month).", id: "Tekan Tambah tujuan: untuk beli apa, nominal, keterangan (opsional), dan tenggat (opsional, bulan)." },
          { en: "Set the order with the arrows in the Priority column — #1 is filled first.", id: "Atur urutan dengan panah di kolom Prioritas — #1 diisi lebih dulu." },
          { en: "When a goal is bought, open its menu → Mark achieved; it leaves the allocation.", id: "Bila sudah terbeli, buka menunya → Tandai tercapai; tujuan itu keluar dari alokasi." },
        ],
        points: [
          { en: "Free cash for goals = usable cash in Current Assets − this month's bills − unspent expense budget (+ Investments if ticked). It fills goal #1 completely, the rest goes to #2, and so on.", id: "Kas bebas untuk tujuan = kas dapat dipakai di Aset Lancar − tagihan bulan ini − sisa anggaran pengeluaran (+ Investasi bila dicentang). Kas ini mengisi tujuan #1 sampai penuh, sisanya turun ke #2, dan seterusnya." },
          { en: "Each goal can also have its own funding source: edit the goal, pick Choose assets, and tick one or more of any type. Their value counts right away, the same money is never counted for two goals, and nothing is moved or sold.", id: "Tiap tujuan juga bisa punya sumber dana sendiri: ubah tujuannya, pilih Pilih aset, lalu centang satu atau beberapa aset dari golongan apa pun. Nilainya langsung dihitung, uang yang sama tidak dihitung untuk dua tujuan, dan tidak ada yang dipindah atau dijual." },
          { en: "Expected date = the shortfall up to that goal ÷ average monthly surplus (income − expenses) of the last 6 full months. Goals without a deadline get an estimate too. The note under the table shows the basis; no estimate appears while the average surplus is zero or below.", id: "Estimasi tercapai = kekurangan kumulatif sampai tujuan itu ÷ rata-rata surplus bulanan (pemasukan − pengeluaran) 6 bulan penuh terakhir. Tujuan tanpa tenggat juga dapat estimasi. Catatan di bawah tabel menyebut dasarnya; estimasi belum muncul selama rata-rata surplus nol atau minus." },
          { en: "Status: Covered = enough cash now · On track = estimate on or before the deadline · Behind = estimate after the deadline · No deadline · Achieved.", id: "Status: Tertutupi = kas cukup sekarang · Sesuai jalur = estimasi ≤ tenggat · Meleset = estimasi lewat tenggat · Tanpa tenggat · Tercapai." },
          { en: "Goal timeline: each goal is a heartbeat line. Only the goal being filled now moves, queued goals stay still, a goal that is behind turns red and irregular, and a goal with no estimate is a flat line. Hover a row for details.", id: "Timeline tujuan: tiap tujuan berupa garis detak jantung. Hanya tujuan yang sedang diisi yang bergerak, yang antre diam, yang meleset merah dan tidak beraturan, dan yang belum punya estimasi berupa garis datar. Arahkan kursor ke baris untuk rinciannya." },
          { en: "The heartbeat stops moving when Settings → Appearance → Animation is set to Reduce.", id: "Detaknya berhenti bergerak bila Pengaturan → Tampilan → Animasi diatur ke Kurangi." },
        ],
        example: { en: "Free cash Rp3,000,000, goals Emergency fund Rp2,000,000 (#1) and Laptop Rp10,000,000 (#2), average surplus Rp1,000,000: #1 is Covered, #2 gets Rp1,000,000 now and needs Rp9,000,000 more → about 9 months.", id: "Kas bebas Rp3.000.000, tujuan Dana Darurat Rp2.000.000 (#1) dan Laptop Rp10.000.000 (#2), rata-rata surplus Rp1.000.000: #1 Tertutupi, #2 dapat Rp1.000.000 sekarang dan kurang Rp9.000.000 → kira-kira 9 bulan lagi." },
      },
    ],
  },
  {
    group: { en: "Wealth (Wealth System)", id: "Kekayaan (Sistem Kekayaan)" },
    items: [
      {
        id: "w-items",
        title: { en: "Assets and liabilities", id: "Aset dan kewajiban" },
        intro: { en: "Every account and possession (asset) and every debt (liability), grouped. These are the From/To accounts in the General Journal.", id: "Setiap rekening dan harta (aset) serta setiap utang (kewajiban), dikelompokkan. Inilah pos Dari/Ke di Jurnal Umum." },
        steps: [
          { en: "Add an item in the right group: Current, Investment, Non-current, Productive or Personal Assets; Debts & Arrears or Paylater & Online Loans. Held for Others accounts are created from the transfer form, and Money Owed to You from the Debt/Lent form.", id: "Tambahkan pos di golongan yang tepat: Aset Lancar, Investasi, Tidak Lancar, Produktif, atau Pribadi; Utang & Tunggakan atau Paylater & Pinjaman Daring. Pos Dana Titipan dibuat dari form transfer, dan Piutang dari form Utang/Piutang." },
          { en: "Cash-type groups (Current, Investment) use Balance and Minimum balance. Others use Purchase, Current and Selling value. Debts use Creditor, Total owed, Paid and Remaining, plus Progress, Paid off by and Instalment plan.", id: "Golongan berformat kas (Lancar, Investasi) memakai Saldo dan Saldo minimum. Lainnya memakai Nilai beli, Nilai kini, dan Nilai jual. Utang memakai Kreditur, Total utang, Terbayar, dan Sisa, ditambah Progres, Lunas, dan Rincian cicilan." },
        ],
        points: [
          { en: "Wealth System has three tabs: Assets, Liabilities, and Equity. Assets opens with a donut that shows the share of each group.", id: "Sistem Kekayaan punya tiga tab: Aset, Kewajiban, dan Ekuitas. Aset dibuka dengan diagram donat yang menunjukkan porsi tiap golongan." },
        ],
      },
      {
        id: "w-balance",
        title: { en: "Balances and reconciliation", id: "Saldo dan rekonsiliasi" },
        points: [
          { en: "Opening balance + Movement (from General Journal transactions with From/To) = Closing balance. Each closing balance carries over to the next month automatically.", id: "Saldo awal + Mutasi (dari transaksi Jurnal Umum yang memilih Dari/Ke) = Saldo akhir. Saldo akhir terbawa otomatis ke bulan berikutnya." },
          { en: "Reconcile: type the real closing balance from your bank app. The difference appears as Adjustment.", id: "Rekonsiliasi: ketik saldo akhir yang sebenarnya dari aplikasi bank. Bedanya tampil sebagai Penyesuaian." },
          { en: "Net worth = assets at selling value − debts still to pay. Usable cash = current assets above their minimum balance.", id: "Kekayaan bersih = aset pada nilai jual − utang yang belum dibayar. Kas dapat dipakai = aset lancar di atas saldo minimumnya." },
        ],
      },
      {
        id: "w-ledger",
        title: { en: "Account ledger", id: "Buku besar per pos" },
        intro: { en: "Everything that moved one account in the month.", id: "Semua yang menggerakkan satu pos di bulan itu." },
        steps: [
          { en: "On a computer, click the name of an asset or debt in Wealth System. On a phone, tap its row first, and it opens to fill the screen.", id: "Di komputer, klik nama aset atau utang di Sistem Kekayaan. Di HP, ketuk barisnya dulu, lalu ia membesar memenuhi layar." },
          { en: "Read it from top to bottom: opening balance, each transaction, closing balance.", id: "Baca dari atas ke bawah: saldo awal, tiap transaksi, saldo akhir." },
        ],
      },
      {
        id: "w-payoff",
        title: { en: "Payoff plan", id: "Rencana Pelunasan" },
        intro: { en: "Decide yourself when you will pay a debt and how much, for debts that have no instalment schedule from a purchase (arrears, personal loans, paylater balances).", id: "Tentukan sendiri kapan membayar utang dan berapa nominalnya, untuk utang yang tidak punya jadwal cicilan dari belanja (tunggakan, pinjaman pribadi, saldo paylater)." },
        steps: [
          { en: "Wealth → Liabilities: in the Instalment plan column press Plan payoff (or Edit when the debt already has deadlines).", id: "Kekayaan → Kewajiban: di kolom Rincian cicilan tekan Rencanakan pelunasan (atau Ubah bila utang itu sudah punya tenggat)." },
          { en: "Fill Deadline and Payment amount per row; + Add deadline adds a row one month after the last one.", id: "Isi Tanggal tenggat dan Jumlah pelunasan per baris; + Tambah tenggat menambah baris sebulan setelah tenggat terakhir." },
          { en: "Equal monthly payments? Fill Per month and Starting, then Build schedule: monthly deadlines are added until the unscheduled rest is covered (the last one takes what is left).", id: "Cicilan rata tiap bulan? Isi Per bulan dan Mulai tanggal, lalu Buat jadwal: tenggat bulanan ditambahkan sampai sisa yang belum terjadwal tertutup (tenggat terakhir berisi sisanya)." },
          { en: "Fill in all remaining puts the whole unscheduled rest into the last empty row, or into a new deadline. Then Save.", id: "Masukkan semua sisa memasukkan seluruh sisa yang belum terjadwal ke baris terakhir yang masih kosong, atau ke tenggat baru. Lalu Simpan." },
        ],
        points: [
          { en: "Below the list: Remaining debt, Scheduled (unpaid part of the deadlines) and Not yet scheduled. A plan above the remaining debt is flagged.", id: "Di bawah daftar: Sisa utang, Terjadwal (bagian tenggat yang belum terbayar), dan Belum terjadwal. Rencana yang melebihi sisa utang ditandai." },
          { en: "Each deadline is a bill in Monthly Cash Flow → Debt payments in its month, where you can Pay it. Payments go to the earliest deadline first; paid deadlines show Paid or Partly paid.", id: "Tiap tenggat menjadi tagihan di Arus Kas Bulanan → Pembayaran Utang pada bulannya, dan bisa dibayar dari sana. Pembayaran dialokasikan ke tenggat paling awal dulu; tenggat yang sudah dibayar bertanda Lunas atau Terbayar sebagian." },
          { en: "The deadlines appear as bars in the 12-month debt chart. Once they cover the whole remaining debt, Paid off by shows the month of the last one; until then it shows —.", id: "Tenggat tampil sebagai batang di grafik beban cicilan 12 bulan. Begitu seluruh sisa utang terjadwal, kolom Lunas menampilkan bulan tenggat terakhir; sebelum itu tampil —." },
          { en: "Debts from a purchase with an instalment schedule keep that schedule (change it via Journal → Edit), so they have no Plan payoff button.", id: "Utang dari belanja yang punya jadwal cicilan tetap memakai jadwal itu (ubah lewat Jurnal → Ubah), jadi tidak punya tombol Rencanakan pelunasan." },
        ],
        example: { en: "Arrears “School” remaining Rp15,000,000: Per month Rp1,000,000, Starting 15 Dec 2026 → Build schedule makes 15 deadlines up to Feb 2028, and Paid off by shows Feb 2028.", id: "Tunggakan “Sekolah” sisa Rp15.000.000: Per bulan Rp1.000.000, Mulai tanggal 15 Des 2026 → Buat jadwal membuat 15 tenggat sampai Feb 2028, dan kolom Lunas menampilkan Feb 2028." },
      },
      {
        id: "w-equity",
        title: { en: "Equity", id: "Ekuitas" },
        intro: { en: "The third tab of Wealth System: net worth over time and four health figures.", id: "Tab ketiga di Sistem Kekayaan: kekayaan bersih dari waktu ke waktu dan empat angka kesehatan." },
        points: [
          { en: "Solvency = net worth ÷ assets. Aim above 50%.", id: "Solvabilitas = kekayaan bersih ÷ aset. Idealnya di atas 50%." },
          { en: "Emergency fund = usable cash ÷ average monthly spending. Aim for 3–6 months.", id: "Dana darurat = kas dapat dipakai ÷ rata-rata pengeluaran bulanan. Idealnya 3–6 bulan." },
          { en: "Liquid assets = cash + investments ÷ net worth. Aim for 15% or more.", id: "Aset likuid = kas + investasi ÷ kekayaan bersih. Idealnya 15% ke atas." },
          { en: "12-month change = net worth now compared with a year ago.", id: "Perubahan 12 bulan = kekayaan bersih sekarang dibanding setahun lalu." },
        ],
      },
    ],
  },
  {
    group: { en: "Investments (beta)", id: "Investasi (beta)" },
    items: [
      {
        id: "invest",
        title: { en: "Investments", id: "Investasi" },
        intro: { en: "How your Investment Assets are doing: value, capital, and gain or loss.", id: "Perkembangan Aset Investasi Anda: nilai, modal, dan untung atau rugi." },
        steps: [
          { en: "Investments → Add to portfolio, choose mutual fund, gold, shares, or other, then record a new purchase or what you already own.", id: "Investasi → Tambah portofolio, pilih reksadana, emas, saham, atau lainnya, lalu catat pembelian baru atau yang sudah Anda punya." },
          { en: "Fund units not in yet? Leave them empty. The cash goes down at once and the order waits under Waiting for units until you copy the units from your fund app.", id: "Unit reksadananya belum masuk? Kosongkan saja. Kas langsung berkurang dan pembeliannya menunggu di Menunggu unit sampai Anda menyalin unitnya dari aplikasi reksadana." },
          { en: "Dividend, coupon, or profit share: open the holding → Record a return. Deposit or sukuk matured: Redeem, or Maturity to extend it.", id: "Dividen, kupon, atau bagi hasil: buka posnya → Catat hasil. Deposito atau sukuk jatuh tempo: Cairkan, atau Jatuh tempo untuk memperpanjang." },
          { en: "Return per year appears after 12 months of records; before that you see the return for the days recorded. For units, prices, and capital in a file: Storage & Backup → Export → Investments.", id: "Hasil per tahun muncul setelah ada catatan 12 bulan; sebelum itu yang tampil hasil selama hari yang tercatat. Untuk unit, harga, dan modal dalam berkas: Penyimpanan & Pencadangan → Ekspor → Investasi." },
          { en: "Now and then, open the holding → Match units and type the units shown in your fund app.", id: "Sesekali buka posnya → Cocokkan unit, lalu ketik unit yang tampil di aplikasi reksadana." },
          { en: "Other holdings: add them in Wealth System → Assets → Investment Assets, e.g. gold or a stock account.", id: "Pos lain: tambahkan di Sistem Kekayaan → Aset → Aset Investasi, mis. emas atau rekening saham." },
          { en: "Buy more: General Journal → Wealth transfer → Between accounts, To = that holding. Cash out: From = that holding.", id: "Menambah: Jurnal Umum → Transfer Kekayaan → Antar pos, Ke = pos investasi itu. Mencairkan: Dari = pos investasi itu." },
          { en: "At month end, type the latest value as the closing balance in Wealth System. The difference is counted as gain or loss, not as a deposit.", id: "Di akhir bulan, ketik nilai terbarunya sebagai saldo akhir di Sistem Kekayaan. Selisihnya dihitung untung atau rugi, bukan setoran." },
        ],
        points: [
          { en: "Overview: portfolio value against the capital you put in. The gap between the two lines is your return: green for a gain, red for a loss. Allocation by type and top holdings appear once you have more than one.", id: "Ikhtisar: nilai portofolio dibanding modal yang Anda setor. Jarak kedua garisnya adalah hasil: hijau untung, merah rugi. Alokasi per jenis dan pos teratas muncul bila jumlahnya lebih dari satu." },
          { en: "Holdings: a table you can search and sort. Open a row for its month-by-month history and deposits.", id: "Portofolio: tabel yang bisa dicari dan diurutkan. Buka satu baris untuk melihat riwayat per bulan dan setorannya." },
          { en: "The value chart appears after two months of records.", id: "Grafik nilai muncul setelah ada catatan dua bulan." },
        ],
      },
      {
        id: "market",
        title: { en: "Market watch", id: "Pantau Pasar" },
        intro: { en: "Public prices for stocks, bonds, money market, commodities, and crypto. For information only: it never changes your data.", id: "Harga publik saham, obligasi, pasar uang, komoditas, dan kripto. Hanya informasi: tidak mengubah data Anda." },
        steps: [
          { en: "Open Investments → Market watch, pick a category or search for an instrument.", id: "Buka Investasi → Pantau Pasar, pilih kategori atau cari instrumennya." },
          { en: "Click a row for its trend chart, from 1 month up to 10 years.", id: "Klik satu baris untuk melihat grafik trennya, dari 1 bulan sampai 10 tahun." },
        ],
        points: [
          { en: "Prices need an internet connection. Each one is labelled real-time, delayed, or daily.", id: "Harga perlu koneksi internet. Tiap harga diberi label real-time, tertunda, atau harian." },
          { en: "The web version can't read stock, index, oil, and BI-Rate prices, because their sources block browsers. Use the Windows app for those.", id: "Versi web tidak bisa membaca harga saham, indeks, minyak, dan BI-Rate karena sumbernya memblokir browser. Pakai aplikasi Windows untuk itu." },
          { en: "The Market box in the left panel shows exchange rates, gold, and silver at a glance.", id: "Kotak Pasar di panel kiri menampilkan kurs, emas, dan perak secara ringkas." },
        ],
      },
    ],
  },
  {
    group: { en: "Storage & Backup", id: "Penyimpanan & Pencadangan" },
    items: [
      {
        id: "drive",
        title: { en: "Connect, sync, and back up", id: "Hubungkan, sinkronkan, dan backup" },
        intro: { en: "Keep a copy in your own Google Drive and use the same vault on several devices. Open it with the cloud icon.", id: "Simpan salinan di Google Drive Anda sendiri dan pakai vault yang sama di beberapa perangkat. Buka lewat ikon awan." },
        steps: [
          { en: "Sign in with Google in Google Drive account. The web version asks you to sign in again after about an hour.", id: "Masuk dengan Google di Akun Google Drive. Versi web meminta masuk lagi setelah kira-kira satu jam." },
          { en: "On the device that has the data, press Push.", id: "Di perangkat yang punya datanya, tekan Push." },
          { en: "On another device, choose Get from Google Drive on the home page, sign in with the same account, and pick the vault.", id: "Di perangkat lain, pilih Ambil dari Google Drive di halaman utama, masuk dengan akun yang sama, lalu pilih vaultnya." },
          { en: "After that, press Sync before and after you work. It sends or fetches as needed.", id: "Setelah itu, tekan Sinkronisasi sebelum dan sesudah mencatat. Arahnya (kirim atau ambil) dipilih otomatis." },
        ],
        points: [
          { en: "Push replaces Drive's data with this device's. Pull replaces this device's data with Drive's, after making a backup. Both ask you first.", id: "Push menimpa data di Drive dengan data perangkat ini. Pull menimpa data perangkat ini dengan data Drive, setelah membuat backup. Keduanya bertanya dulu." },
          { en: "If both sides changed, nothing is merged: pick Push or Pull. Drive vs this device shows what differs before you choose.", id: "Bila keduanya berubah, datanya tidak digabung: pilih Push atau Pull. Perbandingan Drive vs perangkat ini menunjukkan bedanya sebelum Anda memilih." },
          { en: "The cloud icon shows the state: not signed in, not pushed yet, in sync, Drive is newer, or conflict.", id: "Ikon awan menunjukkan keadaannya: belum masuk Google, belum di-Push, tersinkron, Drive lebih baru, atau konflik." },
          { en: "Back up now saves a .zip in Monetea/Backup, and it also runs once a day. The last 14 per vault are kept. Backup history lets you download, restore, or delete them.", id: "Backup sekarang menyimpan berkas .zip di Monetea/Backup, dan ini juga berjalan sekali sehari. 14 terakhir per vault disimpan. Di Riwayat backup, Anda bisa mengunduh, memulihkan, atau menghapusnya." },
          { en: "Restoring from Backup history replaces the data in the open vault. The current data is backed up first.", id: "Memulihkan dari Riwayat backup menimpa data di vault yang sedang dibuka. Data sekarang dibackup dulu." },
          { en: "Something failed? Press Test connection, or How to fix in the message, for step-by-step help.", id: "Ada yang gagal? Tekan Tes koneksi, atau Cara memperbaiki di pesannya, untuk langkah penyelesaiannya." },
        ],
      },
      {
        id: "claude",
        title: { en: "Suggestions from Claude", id: "Usulan dari Claude" },
        intro: { en: "Let Claude prepare transactions from your chat. Nothing is recorded until you approve it.", id: "Minta Claude menyiapkan transaksi dari obrolan. Tidak ada yang tercatat sebelum Anda setujui." },
        steps: [
          { en: "Ask Claude to write the transactions as a Monetea suggestion file and to show the same JSON in the chat.", id: "Minta Claude menulis transaksinya sebagai berkas usulan Monetea dan menampilkan JSON yang sama di chat." },
          { en: "Web version: Storage & Backup → Suggestions from Claude. Paste the JSON or choose the file, then press Check suggestions.", id: "Versi web: Penyimpanan & Pencadangan → Usulan dari Claude. Tempel JSON-nya atau pilih berkasnya, lalu tekan Periksa usulan." },
          { en: "Windows app: when Claude saved the file to your Drive, press Pull. The suggestions are listed with the changes.", id: "Aplikasi Windows: bila Claude menyimpan berkasnya di Drive Anda, tekan Pull. Usulannya tampil bersama daftar perubahan." },
          { en: "Read the list, then press Apply. Your data is backed up first and the result is sent to Drive.", id: "Baca daftarnya, lalu tekan Terapkan. Data dibackup dulu dan hasilnya dikirim ke Drive." },
        ],
        points: [
          { en: "Claude can suggest adding, changing, or deleting income, expenses, and transfers. Debt, instalments, budget, and goals are still entered by you.", id: "Claude bisa mengusulkan tambah, ubah, atau hapus pemasukan, pengeluaran, dan transfer. Utang, cicilan, anggaran, dan tujuan tetap Anda isi sendiri." },
          { en: "The vault name in the suggestion must match the open vault. If Drive is newer, Pull first.", id: "Nama vault di usulan harus sama dengan vault yang dibuka. Bila Drive lebih baru, Pull dulu." },
          { en: "Lines that can't be applied are listed with the reason; the others still work. A suggestion you already applied is refused, so it isn't recorded twice.", id: "Baris yang tidak bisa diterapkan tampil beserta alasannya; yang lain tetap jalan. Usulan yang sudah diterapkan ditolak, jadi tidak tercatat dua kali." },
        ],
      },
    ],
  },
  {
    group: { en: "Checking and tidying", id: "Memeriksa dan merapikan" },
    items: [
      {
        id: "journal",
        title: { en: "Transaction Journal", id: "Jurnal Transaksi" },
        points: [
          { en: "At the bottom of General Journal: every transaction of the month, newest first, with timestamp, date, quantity, amount, category, notes, type, account, invoice and platform. On a phone each one is a card; tap it for the details and buttons.", id: "Di bagian bawah Jurnal Umum: semua transaksi bulan itu, terbaru di atas, lengkap dengan timestamp, tanggal, kuantitas, jumlah, kategori, catatan, jenis, pos, invoice, dan platform. Di HP tiap transaksi berupa kartu; ketuk untuk melihat rincian dan tombolnya." },
          { en: "Edit (in the Transaction Journal list) works on every transaction: it is loaded into the General Journal form — change it, then Save replaces it (same timestamp). Cancel leaves it as it was.", id: "Ubah (di daftar Jurnal Transaksi) berlaku untuk semua transaksi: transaksi dimuat ke form Jurnal Umum — ubah, lalu Simpan menggantinya (timestamp tetap). Batal membiarkannya seperti semula." },
          { en: "Edit on a purchase on credit changes classification, source, category and description. After an instalment is paid, principal, instalment, tenor and first date are locked.", id: "Ubah pada belanja dengan utang mengganti klasifikasi, sumber, kategori, dan keterangan. Setelah ada cicilan dibayar, pokok, cicilan, tenor, dan tanggal pertama dikunci." },
          { en: "A purchase with paid instalments cannot be deleted — delete its payments first. Deleting a payment recomputes the remaining debt and next due date.", id: "Pembelian yang sudah dicicil tidak bisa dihapus — hapus pembayarannya dulu. Menghapus pembayaran menghitung ulang sisa utang dan jatuh tempo berikutnya." },
          { en: "“Unclassified only” lists old purchases on credit that still need Consumptive/Productive.", id: "“Hanya belum diklasifikasikan” menampilkan belanja dengan utang lama yang belum dipilih Konsumtif/Produktif." },
        ],
      },
      {
        id: "dict",
        title: { en: "Spelling Dictionary", id: "Kamus Ejaan" },
        points: [
          { en: "One standard spelling for every Item, Sub-item, Category and account name, so “Gaji”, “gaji ” and “GAJI” count as the same word.", id: "Satu ejaan baku untuk setiap Item, Sub-item, Kategori, dan nama pos, sehingga “Gaji”, “gaji ” dan “GAJI” dihitung kata yang sama." },
          { en: "Add the Standard spelling and its Variants (comma-separated). Typing a variant is standardised automatically.", id: "Tambahkan Ejaan baku dan Varian-nya (pisahkan koma). Varian yang diketik otomatis diseragamkan." },
          { en: "“Needs standardising” → Standardise all fixes old data. “Not yet in the dictionary” → Register adds new words.", id: "“Perlu diseragamkan” → Seragamkan semua merapikan data lama. “Belum terdaftar” → Daftarkan menambah kata baru." },
        ],
      },
      {
        id: "dash",
        title: { en: "Dashboard", id: "Dasbor" },
        points: [
          { en: "At the top, a greeting that follows the time of day (morning, afternoon, evening, night) with your nickname from Settings → Profile, an illustration that changes with the time, a break reminder at lunchtime and late at night, a one-line overview of this month (good, still safe but thin, short, break-even, no income yet, or nothing recorded) and one tip. Details per bill or category are in “For you” in the right panel.", id: "Paling atas, sapaan sesuai waktu (pagi, siang, sore, malam) dengan nama panggilan dari Pengaturan → Profil, ilustrasi yang berganti mengikuti waktu, pengingat istirahat saat jam makan siang dan larut malam, satu kalimat gambaran bulan ini (bagus, masih aman tapi tipis, kurang, pas-pasan, belum ada pemasukan, atau belum ada catatan), dan satu saran. Rincian per tagihan atau kategori ada di “Saran untukmu” di panel kanan." },
          { en: "Read-only. Income vs expense chart, Income and Outcome Trend per month, Summary (surplus/deficit, in-out ratio), Balance Sheet, assets & liabilities per month with their change, and income & expenses per category compared with your average of the previous months.", id: "Hanya dibaca. Diagram pemasukan vs pengeluaran, Tren Pemasukan dan Pengeluaran per bulan, Ringkasan (surplus/defisit, rasio masuk-keluar), Neraca Saldo, aset & kewajiban per bulan beserta perubahannya, serta pemasukan & pengeluaran per kategori dibanding rata-rata bulan sebelumnya." },
          { en: "Chart range above the chart: 1M (this month, per day), 3M / 6M / 1Y (one point per month), 3Y / 5Y / 10Y (one per year) or Custom (pick start and end month). It counts back from the month chosen in the calendar.", id: "Rentang di atas diagram: 1B (bulan ini, per hari), 3B / 6B / 12B (satu per bulan), 3T / 5T / 10T (satu per tahun), atau Rentang sendiri (pilih bulan awal dan akhir). Dihitung mundur dari bulan terpilih di kalender." },
          { en: "Chart type is chosen in Settings → Charts: Line, Area (smooth curves) or Candlestick (trading style). There you can also switch to points per day/week and add a gradient fill.", id: "Jenis diagram dipilih di Pengaturan → Diagram: Garis, Area (kurva halus), atau Candlestick (gaya trading). Di sana hitungannya juga bisa diubah jadi per hari/minggu dan garisnya diberi gradasi warna." },
          { en: "Candlestick: each candle = the balance (income − expenses) in one period. Bottom/top of the body = opening and closing balance, the thin wick = highest and lowest balance during the period. Green = balance went up, red = went down. Bars below = income and expenses. Hover a candle for the exact figures.", id: "Candlestick: tiap lilin = saldo (pemasukan − pengeluaran) dalam satu periode. Ujung badan = saldo awal dan akhir, sumbu tipis = saldo tertinggi dan terendah selama periode. Hijau = saldo naik, merah = turun. Batang di bawahnya = pemasukan dan pengeluaran. Arahkan kursor ke lilin untuk angka pastinya." },
        ],
      },
    ],
  },
  {
    group: { en: "The workspace", id: "Ruang kerja" },
    items: [
      {
        id: "vault",
        title: { en: "Vaults and backup", id: "Vault dan backup" },
        intro: { en: "A vault is one folder that holds all the data of one finance book. Copying that folder is a complete backup.", id: "Vault adalah satu folder berisi semua data satu buku keuangan. Menyalin folder itu = backup lengkap." },
        steps: [
          { en: "On the home page, choose Create new vault (name + location), Open vault (an existing folder), Restore from backup (.zip) or Get from Google Drive.", id: "Di halaman utama, pilih Buat vault baru (nama + lokasi), Buka vault (folder yang sudah ada), Pulihkan dari backup (.zip), atau Ambil dari Google Drive." },
          { en: "Work as usual — everything is saved into that folder automatically.", id: "Bekerja seperti biasa — semuanya tersimpan otomatis ke folder itu." },
          { en: "Storage & Backup → Back up now saves a backup to Google Drive; Rename vault… and Move vault folder… are there too. Switch vault… lists your vaults. Click the Monetea logo to return to the Main Menu.", id: "Penyimpanan & Pencadangan → Backup sekarang menyimpan backup ke Google Drive. Di situ juga ada Ganti nama vault… dan Pindahkan folder vault…. Ganti vault… menampilkan daftar vault. Klik logo Monetea untuk kembali ke Menu Utama." },
        ],
        points: [
          { en: "On phones and in browsers without folder access, the vault is stored inside the browser. Clearing browser data deletes it, so back it up regularly or connect Google Drive.", id: "Di HP dan di browser yang tidak bisa membuka folder, vault disimpan di dalam browser. Menghapus data browser ikut menghapusnya, jadi backup berkala atau hubungkan Google Drive." },
          { en: "Inside the folder: finance.json (all data), kasbook.json (vault marker; the name is kept from Kasbook so older vaults keep working), settings.json (category suggestions, debt counting and nickname) invoices/ (attached files) and backups/ — an automatic copy each day, the last 14 kept.", id: "Isi folder: finance.json (semua data), kasbook.json (penanda vault; namanya tetap dari Kasbook supaya vault lama tetap terbaca), settings.json (saran kategori, cara hitung utang, dan nama panggilan), invoices/ (berkas lampiran), dan backups/ — salinan otomatis tiap hari, 14 terakhir disimpan." },
          { en: "Use separate vaults for separate books, e.g. Personal and Business.", id: "Pakai vault terpisah untuk buku terpisah, mis. Pribadi dan Usaha." },
          { en: "A vault inside Google Drive / OneDrive is backed up automatically. Do not open the same vault on two computers at once.", id: "Vault di dalam Google Drive / OneDrive ikut ter-backup otomatis. Jangan buka vault yang sama di dua komputer sekaligus." },
          { en: "“Open the last vault automatically” on the home page skips the home page next time.", id: "“Buka vault terakhir otomatis” di halaman utama melewati halaman utama di pembukaan berikutnya." },
          { en: "Restoring from the home page always creates a NEW vault — your current vault is never overwritten.", id: "Memulihkan dari halaman utama selalu membuat vault BARU — vault yang ada tidak pernah ditimpa." },
        ],
      },
      {
        id: "ws",
        title: { en: "Calendar, saving and suggestions", id: "Kalender, simpan, dan saran" },
        points: [
          { en: "Sidebar calendar: ‹ › change month, « » change year. Every tab follows the chosen month. A dot = the day has transactions. Click a day to see its summary below and set it as the General Journal date.", id: "Kalender sidebar: ‹ › ganti bulan, « » ganti tahun. Semua tab mengikuti bulan terpilih. Titik = hari itu ada transaksi. Klik tanggal untuk melihat ringkasannya di bawah dan menjadikannya tanggal Jurnal Umum." },
          { en: "Settings (bottom-left, or the theme and EN/ID buttons at the top right) — see Settings below.", id: "Pengaturan (kiri bawah, atau tombol tema dan EN/ID di kanan atas) — lihat Pengaturan di bawah." },
          { en: "Category suggestions follow what you are filling in (income, expense, transfer/debt), based on where each word has been used. While typing, matches from other groups appear under “Other groups”. The Spelling Dictionary has matching filter tabs.", id: "Saran Kategori mengikuti yang sedang diisi (pemasukan, pengeluaran, transfer/utang), berdasarkan tempat tiap kata pernah dipakai. Saat mengetik, yang cocok dari kelompok lain muncul di bawah “Kelompok lain”. Kamus Ejaan punya tab filter yang sama." },
          { en: "Category dropdown: type to filter, ↑ ↓ Enter to pick. × on a row hides that suggestion; “Hide default categories…” at the bottom removes the 9 built-in ones. Only suggestions change — transactions, budget and the dictionary stay as they are. Undo in Settings.", id: "Dropdown Kategori: ketik untuk menyaring, ↑ ↓ Enter untuk memilih. × di sebuah baris menyembunyikan saran itu; “Sembunyikan kategori bawaan…” di bagian bawah menghilangkan 9 kategori bawaan. Yang berubah hanya saran — transaksi, anggaran, dan kamus tetap. Kembalikan lewat Pengaturan." },
          { en: "Data is saved automatically into the open vault; a ✓ at the top right means it is saved (hover to see the vault name). Storage & Backup → Save (Ctrl+S) saves right away.", id: "Data tersimpan otomatis ke vault yang dibuka; tanda ✓ di kanan atas berarti sudah tersimpan (arahkan kursor untuk melihat nama vault). Penyimpanan & Pencadangan → Simpan (Ctrl+S) menyimpan saat itu juga." },
          { en: "The right-panel button (top-right, next to the left-panel button) opens “For you”: suggestions read from this month’s finances — overdue or upcoming bills, a tight or negative safe-to-spend, unbudgeted spending, new paylater purchases, unrecorded spending. Most important first; a red dot on that button means something important. × hides a tip (it returns when the month or figure changes).", id: "Tombol panel kanan (kanan atas, di samping tombol panel kiri) membuka “Saran untukmu”: saran yang dibaca dari keuangan bulan berjalan — tagihan terlambat atau segera jatuh tempo, sisa aman mepet atau minus, pengeluaran tak teranggarkan, belanja paylater baru, pengeluaran yang belum dicatat. Yang terpenting di atas; titik merah di tombol itu = ada yang penting. × menyembunyikan saran (muncul lagi bila bulan atau angkanya berubah)." },
          { en: "Below the suggestions, the same panel shows this month's pace, bills in the next 7 days, budgets running low, your top-priority goal, and Quick entry.", id: "Di bawah saran, panel yang sama menampilkan laju bulan ini, tagihan 7 hari, anggaran hampir habis, tujuan prioritas #1, dan Catat cepat." },
        ],
      },
      {
        id: "export",
        title: { en: "Export to Excel, PDF, CSV or MD", id: "Ekspor ke Excel, PDF, CSV, atau MD" },
        intro: { en: "Turn your records into a file to print, send, or process further. You see the result before downloading it.", id: "Jadikan catatan Anda berkas untuk dicetak, dikirim, atau diolah lagi. Hasilnya terlihat sebelum diunduh." },
        steps: [
          { en: "Open Storage & Backup (cloud icon) → Export. It opens on its own page.", id: "Buka Penyimpanan & Pencadangan (ikon awan) → Ekspor. Halamannya terbuka sendiri." },
          { en: "Tick the tabs you want, or All tabs.", id: "Centang tab yang diperlukan, atau Semua tab." },
          { en: "Choose the period: the selected month, a range of months, or all data.", id: "Pilih periode: bulan terpilih, rentang bulan, atau semua data." },
          { en: "Choose the format and check the preview. On a phone, tap Preview at the top.", id: "Pilih format lalu periksa preview-nya. Di HP, ketuk Preview di bagian atas." },
          { en: "Press Download. The page stays open, so you can download another format.", id: "Tekan Unduh. Halamannya tetap terbuka, jadi Anda bisa mengunduh format lain." },
        ],
        points: [
          { en: "PDF is a finished report with a table of contents. XLSX has one sheet per table. CSV and MD are plain text.", id: "PDF berupa laporan jadi dengan daftar isi. XLSX punya satu sheet per tabel. CSV dan MD berupa teks biasa." },
          { en: "Long tables are shortened in the preview only; the file is complete. PDF page breaks can differ from the preview.", id: "Tabel panjang hanya dipotong di preview; berkasnya tetap lengkap. Pergantian halaman PDF bisa berbeda dari preview." },
          { en: "On the web, the first Excel or PDF file needs internet. Your data is not sent anywhere.", id: "Di versi web, berkas Excel atau PDF yang pertama butuh internet. Data Anda tidak dikirim ke mana pun." },
          { en: "Go back with the arrow, Esc, or your browser's Back button.", id: "Kembali lewat panah, Esc, atau tombol Kembali di browser." },
        ],
      },
      {
        id: "phone",
        title: { en: "On a phone", id: "Di HP" },
        intro: { en: "The same features, arranged for a small screen.", id: "Fitur yang sama, ditata untuk layar kecil." },
        steps: [
          { en: "Move between pages with the floating bar at the bottom. It shrinks as you scroll down and opens again as you scroll up.", id: "Pindah halaman lewat bilah mengambang di bawah. Bilah ini mengecil saat digulir ke bawah dan melebar lagi saat digulir ke atas." },
          { en: "To record, open General Journal and tap Expense, Income, Debt, or Transfer at the top. The form opens full screen.", id: "Untuk mencatat, buka Jurnal Umum lalu ketuk Pengeluaran, Pemasukan, Utang, atau Transfer di bagian atas. Form terbuka satu layar penuh." },
          { en: "Tap the person icon for Profile: Settings, Spelling Dictionary, and Learn. Save, export, backup and switch vault are in Storage & Backup (cloud icon).", id: "Ketuk ikon orang untuk membuka Profil: Pengaturan, Kamus Ejaan, dan Belajar. Simpan, ekspor, backup, dan ganti vault ada di Penyimpanan & Pencadangan (ikon awan)." },
        ],
        points: [
          { en: "Where this guide says to hover, tap instead: the details slide up from the bottom.", id: "Bila panduan ini menyebut arahkan kursor, di HP cukup ketuk: rinciannya naik dari bawah layar." },
          { en: "Tap an asset, a debt, a budget line, or a journal entry and it grows to fill the screen, with its buttons inside.", id: "Ketuk pos aset, utang, baris anggaran, atau catatan jurnal dan ia membesar memenuhi layar, lengkap dengan tombolnya." },
          { en: "The two buttons at the top open Calendar & summary and For you.", id: "Dua tombol di atas membuka Kalender & ringkasan dan Saran untukmu." },
        ],
      },
      {
        id: "install",
        title: { en: "Install, offline use, and updates", id: "Pasang, pakai tanpa internet, dan pembaruan" },
        steps: [
          { en: "iPhone (Safari): open the web version, tap Share → Add to Home Screen.", id: "iPhone (Safari): buka versi web, ketuk Bagikan → Tambahkan ke Layar Utama." },
          { en: "Android (Chrome): open the web version, then menu ⋮ → Add to Home screen or Install app.", id: "Android (Chrome): buka versi web, lalu menu ⋮ → Tambahkan ke layar utama atau Instal aplikasi." },
        ],
        points: [
          { en: "After the first visit, the web version opens and records without internet. Google Drive and market prices still need a connection.", id: "Setelah kunjungan pertama, versi web bisa dibuka dan dipakai mencatat tanpa internet. Google Drive dan harga pasar tetap perlu koneksi." },
          { en: "When a new version is out, a pop-up tells you what's new. On the web choose Reload now; on Windows choose Download & install.", id: "Saat ada versi baru, pop-up memberi tahu apa yang baru. Di web pilih Muat ulang sekarang; di Windows pilih Unduh & pasang." },
          { en: "To check yourself: Settings → About & updates → Check for updates.", id: "Untuk mengecek sendiri: Pengaturan → Tentang & pembaruan → Cek pembaruan." },
        ],
      },
      {
        id: "settings",
        title: { en: "Settings", id: "Pengaturan" },
        intro: { en: "The gear button (bottom-left) opens Settings as a pop-up: sections on the left, each setting on the right. On a phone: Profile → Settings.", id: "Tombol roda gigi (kiri bawah) membuka Pengaturan sebagai pop-up: bagian di kiri, tiap pengaturan di kanan. Di HP: Profil → Pengaturan." },
        points: [
          { en: "Search (top-left) filters settings from every section at once, e.g. “dark” or “candle”.", id: "Cari (kiri atas) menyaring pengaturan dari semua bagian sekaligus, mis. “gelap” atau “candle”." },
          { en: "Profile: your nickname for the Dashboard greeting. It is saved in the vault, so it moves with the vault. Empty = a greeting without a name.", id: "Profil: nama panggilan untuk sapaan di Dasbor. Tersimpan di vault, jadi ikut pindah bersama vault. Kosong = sapaan tanpa nama." },
          { en: "Appearance → Theme: Light, Dark, or Auto. Auto follows the device's clock: light from 6 am to 6 pm, dark at night. If it changed while Monetea was closed, the transition plays after the logo. Picking Light or Dark, or using the theme button, turns Auto off.", id: "Tampilan → Tema: Terang, Gelap, atau Otomatis. Otomatis mengikuti jam perangkat: terang jam 06.00–18.00, gelap di malam hari. Kalau waktunya berganti saat Monetea ditutup, transisinya tampil setelah logo. Memilih Terang atau Gelap, atau memakai tombol tema, mematikan Otomatis." },
          { en: "Appearance → Theme transition: Smooth brings up a sky where the sun turns into the moon; Radial spreads from the middle of the screen.", id: "Tampilan → Animasi ganti tema: Halus memunculkan langit tempat matahari berubah jadi bulan; Radial menyebar dari tengah layar." },
          { en: "Appearance → Interface style: Flat, Flat + Aurora, Glassmorphism, or Glassmorphism + Aurora. Aurora strength sets how strong the moving colours are; they follow your accent colour.", id: "Tampilan → Gaya tampilan: Flat, Flat + Aurora, Glassmorphism, atau Glassmorphism + Aurora. Kepekatan aurora mengatur kuatnya warna yang bergerak; warnanya mengikuti warna aksen." },
          { en: "Appearance also has darkness (saved separately per theme), accent colour, and Soft or Vivid colours for up and down.", id: "Tampilan juga berisi kegelapan (tersimpan terpisah per tema), warna aksen, serta warna naik/turun Lembut atau Tegas." },
          { en: "Appearance → Animation: Follow device (default, uses the device's reduce-motion setting), Full, or Reduce — stops the heartbeat lines, chart growth and other transitions. Saved per computer.", id: "Tampilan → Animasi: Ikuti perangkat (bawaan, mengikuti setelan kurangi gerakan di perangkat), Penuh, atau Kurangi — menghentikan garis detak, animasi grafik, dan transisi lain. Tersimpan per komputer." },
          { en: "Charts: the Dashboard chart type (Line, Area, or Candlestick), gradient fill, and points on the chart (per month/year or per day/week).", id: "Diagram: jenis diagram Dasbor (Garis, Area, atau Candlestick), gradasi warna, dan titik di diagram (per bulan/tahun atau per hari/minggu)." },
          { en: "Calculation: when debt counts as an expense, When paid (default) or When bought.", id: "Perhitungan: kapan utang dihitung pengeluaran, Saat bayar (bawaan) atau Saat belanja." },
          { en: "About & updates: your app version and Check for updates.", id: "Tentang & pembaruan: versi aplikasi dan Cek pembaruan." },
          { en: "Language: interface language and number format. Categories: show default categories, and show hidden suggestions again.", id: "Bahasa: bahasa antarmuka dan format angka. Kategori: tampilkan kategori bawaan, dan tampilkan lagi saran yang disembunyikan." },
          { en: "Close with ×, Esc, or a click outside the box.", id: "Tutup dengan ×, Esc, atau klik di luar kotak." },
        ],
      },
    ],
  },
];

const H2 = "text-lg font-semibold";
const Card = ({ children }: { children: ReactNode }) => <div className="rounded-2xl border border-fog p-4">{children}</div>;

// Bagian yang punya screenshot: public/guide/<id>-<en|id>-<dark|light>.webp (dibuat ulang dengan `npm run guide:shots`)
const SHOTS = new Set(["tx-in", "tx-out", "tx-transfer", "tx-pay", "cf-budget", "cf-actual", "cf-debt", "w-items", "goals", "invest", "journal", "dict", "dash", "ws", "settings"]);

/** tautan kecil kembali ke halaman Belajar (di atas judul Panduan & Glosarium) */
const BackToLearn = ({ lang, onBack }: { lang: Lang; onBack?: () => void }) =>
  onBack ? (
    <button type="button" onClick={onBack} className="mb-2 text-sm text-umber hover:text-brass">← {lang === "id" ? "Belajar" : "Learn"}</button>
  ) : null;

export function GuideView({ lang, onBack }: { lang: Lang; /** kembali ke halaman Belajar */ onBack?: () => void }) {
  const L = (v: Bi) => pickBi(v, lang);
  const [theme] = useTheme();
  const [zoom, setZoom] = useState<{ src: string; from: HTMLElement } | null>(null);
  const shotSrc = (id: string) => `${import.meta.env.BASE_URL}guide/${id}-${lang === "id" ? "id" : "en"}-${theme}.webp`;
  useEffect(() => {
    if (!zoom) return;
    const key = (e: KeyboardEvent) => { if (e.key === "Escape") setZoom(null); };
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  }, [zoom]);
  return (
    <div className="mx-auto max-w-4xl pb-10">
      {zoom && (
        <Pop from={zoom.from} role="dialog" aria-modal="true" className="fixed inset-0 z-[70] grid cursor-zoom-out place-items-center p-6" onClick={() => setZoom(null)}>
          <img src={zoom.src} alt="" className="max-h-full max-w-full rounded border border-fog shadow-2xl" />
        </Pop>
      )}
      <BackToLearn lang={lang} onBack={onBack} />
      <h1 className="w-fit text-3xl font-semibold">{L({ en: "Guide", id: "Panduan" })}</h1>
      <p className="mt-1 text-sm text-umber">{L({ en: "How money flows through the app, and how to record with every feature.", id: "Alur uang di dalam aplikasi, dan cara mencatat dengan setiap fitur." })}</p>

      {/* alur uang masuk */}
      <section className="mt-6">
        <h2 className={H2}>{L({ en: "Flow of incoming money", id: "Alur tahapan uang masuk" })}</h2>
        <ol className="mt-3 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {FLOW.map((s, i) => (
            <li key={i} className="rounded-xl relative border border-fog p-3">
              <div className="flex items-center gap-2">
                <span className="grid h-6 w-6 shrink-0 place-items-center rounded-full bg-brass text-xs font-semibold text-on-brass">{i + 1}</span>
                <span className="font-semibold">{L(s.title)}</span>
              </div>
              <p className="mt-2 text-sm">{L(s.body)}</p>
              <p className="mt-2 text-xs text-umber">↳ {L(s.where)}</p>
            </li>
          ))}
        </ol>
      </section>

      {/* daftar isi */}
      <nav className="rounded-2xl mt-8 border border-fog p-4 text-sm">
        <p className="mb-2 text-xs font-semibold uppercase tracking-wider text-umber">{L({ en: "Contents", id: "Daftar isi" })}</p>
        <div className="grid gap-x-6 gap-y-3 sm:grid-cols-2">
          {SECTIONS.map((g) => (
            <div key={g.group.en}>
              <p className="font-semibold">{L(g.group)}</p>
              <ul className="mt-1 space-y-0.5">
                {g.items.map((s) => (
                  <li key={s.id}><a href={`#guide-${s.id}`} onClick={(e) => { e.preventDefault(); document.getElementById(`guide-${s.id}`)?.scrollIntoView({ behavior: "smooth" }); }} className="text-brass hover:underline">{L(s.title)}</a></li>
                ))}
              </ul>
            </div>
          ))}
        </div>
      </nav>

      {SECTIONS.map((g) => (
        <section key={g.group.en} className="mt-10">
          <h2 className={`${H2} border-b border-fog pb-2`}>{L(g.group)}</h2>
          <div className="mt-4 space-y-4">
            {g.items.map((s) => (
              <div key={s.id} id={`guide-${s.id}`} className="scroll-mt-4">
                <Card>
                  <h3 className="w-fit font-semibold">{L(s.title)}</h3>
                  {s.intro && <p className="mt-1 text-sm text-umber">{L(s.intro)}</p>}
                  {SHOTS.has(s.id) && (
                    <button type="button" data-doc-shot className="mt-3 block w-full cursor-zoom-in overflow-hidden rounded border border-fog" onClick={(e) => setZoom({ src: shotSrc(s.id), from: e.currentTarget })} title={L({ en: "Click to enlarge", id: "Klik untuk memperbesar" })}>
                      <img src={shotSrc(s.id)} alt={L({ en: `Screenshot: ${s.title.en}`, id: `Tangkapan layar: ${s.title.id}` })} loading="lazy" className="block w-full" />
                    </button>
                  )}
                  {s.steps && (
                    <ol className="mt-3 list-decimal space-y-1 pl-5 text-sm marker:text-umber">
                      {s.steps.map((p, i) => <li key={i}>{L(p)}</li>)}
                    </ol>
                  )}
                  {s.points && (
                    <ul className="mt-3 list-disc space-y-1 pl-5 text-sm marker:text-umber">
                      {s.points.map((p, i) => <li key={i}>{L(p)}</li>)}
                    </ul>
                  )}
                  {s.example && (
                    <p className="mt-3 rounded border-l-2 border-brass bg-hover px-3 py-2 text-sm">
                      <span className="font-semibold">{L({ en: "Example: ", id: "Contoh: " })}</span>{L(s.example)}
                    </p>
                  )}
                </Card>
              </div>
            ))}
          </div>
        </section>
      ))}
    </div>
  );
}

/* ──────────────────────────── GLOSSARY ──────────────────────────── */

type Term = { term: Bi; meaning: Bi; use: Bi };

const GLOSSARY: { group: Bi; terms: Term[] }[] = [
  {
    group: { en: "Transactions", id: "Transaksi" },
    terms: [
      { term: { en: "Income", id: "Pemasukan" }, meaning: { en: "Money received.", id: "Uang yang diterima." }, use: { en: "General Journal type; raises the To account; counted in income reports.", id: "Jenis di Jurnal Umum; menambah pos Ke; dihitung di laporan pemasukan." } },
      { term: { en: "Expense", id: "Pengeluaran" }, meaning: { en: "Money spent from your own funds.", id: "Uang yang dibelanjakan dari dana sendiri." }, use: { en: "General Journal type; lowers the From account; counted in expense reports.", id: "Jenis di Jurnal Umum; mengurangi pos Dari; dihitung di laporan pengeluaran." } },
      { term: { en: "Wealth transfer", id: "Transfer Kekayaan" }, meaning: { en: "Moving money between your own accounts.", id: "Memindah uang antar-pos milik sendiri." }, use: { en: "Moves two balances; not income or expense.", id: "Menggeser dua saldo; bukan pemasukan atau pengeluaran." } },
      { term: { en: "Paylater purchase", id: "Belanja paylater" }, meaning: { en: "A purchase paid with a debt account (Debt/Lent → Paylater purchase).", id: "Belanja yang dibayar memakai pos utang (Utang/Piutang → Belanja paylater)." }, use: { en: "The debt account grows; cash untouched.", id: "Utang di pos itu bertambah; kas tidak berubah." } },
      { term: { en: "Borrow money", id: "Pinjam uang" }, meaning: { en: "Cash lent to you by a person, bank or online lender (Debt → Borrow money).", id: "Uang yang dipinjamkan orang, bank, atau pinjol kepada Anda (Utang → Pinjam uang)." }, use: { en: "Cash and debt both rise; not income.", id: "Kas dan utang sama-sama naik; bukan pemasukan." } },
      { term: { en: "Pay debt", id: "Bayar utang" }, meaning: { en: "Paying an instalment or a debt.", id: "Membayar cicilan atau utang." }, use: { en: "Cash falls by the total; principal lowers the debt.", id: "Kas berkurang sebesar total; pokok mengurangi utang." } },
      { term: { en: "Account (From / To)", id: "Pos (Dari / Ke)" }, meaning: { en: "An asset or liability item in Wealth System.", id: "Pos aset atau kewajiban di Sistem Kekayaan." }, use: { en: "Where money leaves (From) or lands (To); its balance moves.", id: "Asal uang (Dari) atau tujuan uang (Ke); saldonya ikut bergeser." } },
      { term: { en: "Category", id: "Kategori" }, meaning: { en: "The kind of income or expense (Gaji, Makan…).", id: "Jenis pemasukan atau pengeluaran (Gaji, Makan…)." }, use: { en: "Matched to the budget Item to fill Actual; grouping in reports.", id: "Dicocokkan ke Item anggaran untuk mengisi Aktual; pengelompokan di laporan." } },
      { term: { en: "Quantity", id: "Kuantitas" }, meaning: { en: "How many units were bought or received.", id: "Berapa unit yang dibeli atau diterima." }, use: { en: "Extra detail on a transaction.", id: "Detail tambahan pada transaksi." } },
      { term: { en: "Transaction platform", id: "Platform Transaksi" }, meaning: { en: "Where the transaction happened (Tokopedia, GoPay…).", id: "Tempat transaksi terjadi (Tokopedia, GoPay…)." }, use: { en: "Shown on older entries only; the entry form no longer asks for it.", id: "Hanya tampil di transaksi lama; formulir tidak lagi menanyakannya." } },
      { term: { en: "Invoice", id: "Invoice" }, meaning: { en: "A link to the receipt, or an attached PDF/image.", id: "Tautan ke struk, atau PDF/gambar yang dilampirkan." }, use: { en: "Proof of a transaction.", id: "Bukti transaksi." } },
      { term: { en: "Recorded at", id: "Waktu catat" }, meaning: { en: "When the transaction was recorded.", id: "Waktu transaksi dicatat." }, use: { en: "Shown in the Transaction Journal.", id: "Tampil di Jurnal Transaksi." } },
    ],
  },
  {
    group: { en: "Debt", id: "Utang" },
    terms: [
      { term: { en: "Held for others", id: "Dana titipan" }, meaning: { en: "Someone else's money kept in your account (school, class, organisation funds).", id: "Uang milik orang lain yang Anda pegang di rekening sendiri (uang sekolah, kas kelas, organisasi)." }, use: { en: "A liability, not debt and not income; Transfer → Receive / Use / return held money. Left out of Safe to spend.", id: "Kewajiban, bukan utang dan bukan pemasukan; Transfer → Terima / Pakai titipan. Tidak ikut Sisa aman." } },
      { term: { en: "Debt source", id: "Sumber utang" }, meaning: { en: "Who lends the money (Bank, Kredivo, SPayLater…).", id: "Siapa yang meminjamkan uang (Bank, Kredivo, SPayLater…)." }, use: { en: "Decides the debt group: Bank → Debts & Arrears, others → Paylater.", id: "Menentukan golongan utang: Bank → Utang & Tunggakan, lainnya → Paylater." } },
      { term: { en: "Principal", id: "Pokok" }, meaning: { en: "The borrowed amount (the item price).", id: "Jumlah yang dipinjam (harga barang)." }, use: { en: "Becomes debt; only principal payments lower it.", id: "Menjadi utang; hanya pembayaran pokok yang menguranginya." } },
      { term: { en: "Interest", id: "Bunga" }, meaning: { en: "Extra paid on top of the principal.", id: "Tambahan yang dibayar di atas pokok." }, use: { en: "Recorded as an expense (“Biaya utang”) when each instalment is paid.", id: "Dicatat sebagai pengeluaran (“Biaya utang”) saat tiap cicilan dibayar." } },
      { term: { en: "Penalty / admin fee", id: "Denda / biaya admin" }, meaning: { en: "Late fee or admin charge on a payment.", id: "Denda telat atau biaya admin pada pembayaran." }, use: { en: "Expense under “Biaya utang”; does not lower the debt.", id: "Pengeluaran di “Biaya utang”; tidak mengurangi utang." } },
      { term: { en: "Biaya utang", id: "Biaya utang" }, meaning: { en: "The expense Item for interest and penalties.", id: "Item pengeluaran untuk bunga dan denda." }, use: { en: "Add a budget row with this Item to plan for it.", id: "Tambahkan baris anggaran dengan Item ini untuk merencanakannya." } },
      { term: { en: "Instalment", id: "Cicilan" }, meaning: { en: "The fixed amount paid each month.", id: "Jumlah tetap yang dibayar tiap bulan." }, use: { en: "With tenor, builds the payment schedule.", id: "Bersama tenor, membentuk jadwal pembayaran." } },
      { term: { en: "Tenor", id: "Tenor" }, meaning: { en: "How many months the debt is paid over.", id: "Berapa bulan utang dicicil." }, use: { en: "Number of instalments in the schedule.", id: "Jumlah cicilan di jadwal." } },
      { term: { en: "Payoff plan", id: "Rencana Pelunasan" }, meaning: { en: "Your own list of deadlines and amounts for paying off one debt.", id: "Daftar tenggat dan nominal yang kamu atur sendiri untuk melunasi satu utang." }, use: { en: "Wealth → Liabilities → Plan payoff; feeds Debt payments, the debt chart and Paid off by.", id: "Kekayaan → Kewajiban → Rencanakan pelunasan; mengisi Pembayaran Utang, grafik utang, dan kolom Lunas." } },
      { term: { en: "Deadline", id: "Tenggat" }, meaning: { en: "One date + amount in a payoff plan.", id: "Satu tanggal + nominal dalam rencana pelunasan." }, use: { en: "Becomes a bill in that month's Debt payments.", id: "Menjadi tagihan di Pembayaran Utang bulan itu." } },
      { term: { en: "Not yet scheduled", id: "Belum terjadwal" }, meaning: { en: "Remaining debt not covered by unpaid deadlines.", id: "Sisa utang yang belum tertutup tenggat yang belum dibayar." }, use: { en: "Zero → Paid off by shows the payoff month.", id: "Nol → kolom Lunas menampilkan bulan pelunasan." } },
      { term: { en: "Paid off by", id: "Lunas (kolom)" }, meaning: { en: "Month the debt is expected to be fully paid.", id: "Bulan utang diperkirakan lunas." }, use: { en: "From the schedule or payoff plan; “≈” = estimate from an old monthly instalment.", id: "Dari jadwal cicilan atau rencana pelunasan; “≈” = perkiraan dari cicilan bulanan lama." } },
      { term: { en: "Due date", id: "Jatuh tempo" }, meaning: { en: "The day an instalment must be paid.", id: "Hari cicilan harus dibayar." }, use: { en: "Shown in Debt payments with a status.", id: "Tampil di Pembayaran Utang beserta statusnya." } },
      { term: { en: "Consumptive", id: "Konsumtif" }, meaning: { en: "A purchase on debt that is used up (the box “becomes an asset” is not ticked).", id: "Belanja dengan utang yang habis dipakai (kotak “jadi aset” tidak dicentang)." }, use: { en: "“When paid”: the instalments you pay are expenses. “When bought”: the principal is an expense on the purchase date. Needs a Category.", id: "“Saat bayar”: cicilan yang dibayar jadi pengeluaran. “Saat belanja”: pokok jadi pengeluaran di tanggal belanja. Wajib Kategori." } },
      { term: { en: "Productive", id: "Produktif" }, meaning: { en: "A purchase on debt that keeps value or earns (the box “becomes an asset” is ticked).", id: "Belanja dengan utang yang bernilai atau menghasilkan (kotak “jadi aset” dicentang)." }, use: { en: "Principal becomes a linked asset, not an expense.", id: "Pokok menjadi aset tertaut, bukan pengeluaran." } },
      { term: { en: "Unclassified", id: "Belum diklasifikasikan" }, meaning: { en: "An old purchase on credit with no class yet.", id: "Belanja dengan utang lama yang belum punya klasifikasi." }, use: { en: "Filter in the Journal to fix them.", id: "Filter di Jurnal untuk merapikannya." } },
      { term: { en: "Paid / Partly paid / Upcoming / Overdue", id: "Lunas / Terbayar sebagian / Akan datang / Terlambat" }, meaning: { en: "Status of a scheduled bill.", id: "Status tagihan terjadwal." }, use: { en: "Shown in Monthly Cash Flow → Debt payments.", id: "Tampil di Arus Kas Bulanan → Pembayaran Utang." } },
    ],
  },
  {
    group: { en: "Wealth", id: "Kekayaan" },
    terms: [
      { term: { en: "Asset", id: "Aset" }, meaning: { en: "Something you own that has value.", id: "Sesuatu milik Anda yang bernilai." }, use: { en: "Counted in net worth.", id: "Dihitung dalam kekayaan bersih." } },
      { term: { en: "Current Assets", id: "Aset Lancar" }, meaning: { en: "Cashable or usable within ≤ 1 year (bank, cash, e-wallet).", id: "Bisa dicairkan atau dipakai dalam ≤ 1 tahun (bank, tunai, dompet digital)." }, use: { en: "Cash-type: Balance + Minimum balance; source of usable cash.", id: "Berformat kas: Saldo + Saldo minimum; sumber kas dapat dipakai." } },
      { term: { en: "Investment Assets", id: "Aset Investasi" }, meaning: { en: "Held to earn a return or keep value (gold, funds).", id: "Disimpan untuk imbal hasil atau menjaga nilai (emas, reksa dana)." }, use: { en: "Cash-type format.", id: "Berformat kas." } },
      { term: { en: "Non-Current Assets", id: "Aset Tidak Lancar" }, meaning: { en: "Not cashed or used up within a year.", id: "Tidak dicairkan atau habis dalam setahun." }, use: { en: "Purchase / current / selling value.", id: "Nilai beli / kini / jual." } },
      { term: { en: "Productive Assets", id: "Aset Produktif" }, meaning: { en: "Assets that generate income.", id: "Aset yang menghasilkan pendapatan." }, use: { en: "Also where productive purchases on credit land.", id: "Juga tempat belanja produktif dengan utang tercatat." } },
      { term: { en: "Personal Assets", id: "Aset Pribadi" }, meaning: { en: "Assets for personal use (phone, vehicle).", id: "Aset untuk keperluan pribadi (ponsel, kendaraan)." }, use: { en: "Purchase / current / selling value.", id: "Nilai beli / kini / jual." } },
      { term: { en: "Money Owed to You", id: "Piutang" }, meaning: { en: "Money you lent or paid for someone else.", id: "Uang yang Anda pinjamkan atau talangi." }, use: { en: "Counted in net worth, not in Safe to spend.", id: "Dihitung dalam kekayaan bersih, tidak dalam Sisa aman." } },
      { term: { en: "Liability", id: "Kewajiban" }, meaning: { en: "Money you owe.", id: "Uang yang harus Anda bayar." }, use: { en: "Subtracted in net worth.", id: "Dikurangkan dalam kekayaan bersih." } },
      { term: { en: "Debts & Arrears", id: "Utang & Tunggakan" }, meaning: { en: "Personal and bank debts paid in instalments.", id: "Utang pribadi dan bank yang dicicil." }, use: { en: "Debt group; Bank purchases on credit go here.", id: "Golongan utang; belanja dengan utang dari Bank masuk ke sini." } },
      { term: { en: "Paylater & Online Loans", id: "Paylater & Pinjaman Daring" }, meaning: { en: "Buy-now-pay-later and online loan balances.", id: "Saldo beli-sekarang-bayar-nanti dan pinjaman daring." }, use: { en: "Debt group for non-bank sources.", id: "Golongan utang untuk sumber selain bank." } },
      { term: { en: "Balance", id: "Saldo" }, meaning: { en: "Money currently on a cash-type account.", id: "Uang yang ada di pos berformat kas." }, use: { en: "Shown per month in Wealth.", id: "Tampil per bulan di Kekayaan." } },
      { term: { en: "Minimum balance", id: "Saldo minimum" }, meaning: { en: "Amount that must stay in the account.", id: "Jumlah yang harus mengendap di rekening." }, use: { en: "Still wealth, but excluded from usable cash.", id: "Tetap kekayaan, tetapi tidak dihitung kas dapat dipakai." } },
      { term: { en: "Usable cash", id: "Kas dapat dipakai" }, meaning: { en: "Current assets above their minimum balances.", id: "Aset lancar di atas saldo minimumnya." }, use: { en: "What you can actually spend.", id: "Uang yang benar-benar bisa dibelanjakan." } },
      { term: { en: "Purchase / Current / Selling value", id: "Nilai beli / kini / jual" }, meaning: { en: "Price paid / worth now / price if sold.", id: "Harga saat beli / nilai sekarang / harga bila dijual." }, use: { en: "Net worth uses the selling value.", id: "Kekayaan bersih memakai nilai jual." } },
      { term: { en: "Opening balance", id: "Saldo awal" }, meaning: { en: "Balance at the start of the month.", id: "Saldo di awal bulan." }, use: { en: "= last month's closing balance.", id: "= saldo akhir bulan lalu." } },
      { term: { en: "Movement", id: "Mutasi" }, meaning: { en: "Net change from General Journal transactions this month.", id: "Perubahan bersih dari transaksi Jurnal Umum bulan ini." }, use: { en: "Opening + Movement = Closing.", id: "Saldo awal + Mutasi = Saldo akhir." } },
      { term: { en: "Closing balance", id: "Saldo akhir" }, meaning: { en: "Balance at the end of the month.", id: "Saldo di akhir bulan." }, use: { en: "Carries to next month; type the real figure to reconcile.", id: "Terbawa ke bulan depan; ketik angka sebenarnya untuk rekonsiliasi." } },
      { term: { en: "Reconciliation", id: "Rekonsiliasi" }, meaning: { en: "Matching the app's balance to your real balance.", id: "Menyamakan saldo aplikasi dengan saldo sebenarnya." }, use: { en: "Done by typing the closing balance.", id: "Dilakukan dengan mengetik saldo akhir." } },
      { term: { en: "Adjustment", id: "Penyesuaian" }, meaning: { en: "Difference created by reconciliation.", id: "Selisih yang muncul dari rekonsiliasi." }, use: { en: "Explains why opening ≠ last closing.", id: "Menjelaskan mengapa saldo awal ≠ saldo akhir lalu." } },
      { term: { en: "Net worth", id: "Kekayaan bersih" }, meaning: { en: "Assets (selling value) − debts still owed.", id: "Aset (nilai jual) − utang yang belum dibayar." }, use: { en: "Headline figure in Wealth System.", id: "Angka utama di Sistem Kekayaan." } },
      { term: { en: "Debt ratio", id: "Rasio utang" }, meaning: { en: "Liabilities ÷ assets.", id: "Kewajiban ÷ aset." }, use: { en: "Lower is healthier.", id: "Makin kecil makin sehat." } },
      { term: { en: "Equity", id: "Ekuitas" }, meaning: { en: "Assets − liabilities: another name for net worth.", id: "Aset − kewajiban: nama lain kekayaan bersih." }, use: { en: "Third tab of Wealth System, with its history and health figures.", id: "Tab ketiga di Sistem Kekayaan, berisi riwayat dan angka kesehatannya." } },
      { term: { en: "Solvency", id: "Solvabilitas" }, meaning: { en: "Net worth ÷ assets.", id: "Kekayaan bersih ÷ aset." }, use: { en: "Equity tab; aim above 50%.", id: "Tab Ekuitas; idealnya di atas 50%." } },
      { term: { en: "Emergency fund", id: "Dana darurat" }, meaning: { en: "How many months your usable cash can cover.", id: "Berapa bulan kas dapat dipakai bisa menutup pengeluaran." }, use: { en: "Usable cash ÷ average monthly spending; aim for 3–6 months.", id: "Kas dapat dipakai ÷ rata-rata pengeluaran bulanan; idealnya 3–6 bulan." } },
      { term: { en: "Account ledger", id: "Buku besar" }, meaning: { en: "One account's opening balance, transactions, and closing balance.", id: "Saldo awal, transaksi, dan saldo akhir satu pos." }, use: { en: "Click the account's name in Wealth System.", id: "Klik nama pos di Sistem Kekayaan." } },
    ],
  },
  {
    group: { en: "Budget (Monthly Cash Flow)", id: "Anggaran (Arus Kas Bulanan)" },
    terms: [
      { term: { en: "Projected", id: "Anggaran" }, meaning: { en: "The planned amount for a line.", id: "Jumlah yang direncanakan untuk satu baris." }, use: { en: "Typed by you; carries forward month to month.", id: "Diketik sendiri; berantai dari bulan ke bulan." } },
      { term: { en: "Actual", id: "Aktual" }, meaning: { en: "What really happened.", id: "Yang benar-benar terjadi." }, use: { en: "Computed from the General Journal; never typed.", id: "Dihitung dari Jurnal Umum; tidak diketik." } },
      { term: { en: "Variance", id: "Selisih" }, meaning: { en: "Actual − Projected.", id: "Aktual − Anggaran." }, use: { en: "Shows over / under budget.", id: "Menunjukkan lebih / kurang dari anggaran." } },
      { term: { en: "Item / Sub-item", id: "Item / Sub-item" }, meaning: { en: "The name of a budget line and its detail.", id: "Nama baris anggaran dan rinciannya." }, use: { en: "Item = Category; Sub-item is searched in the note.", id: "Item = Kategori; Sub-item dicari di catatan." } },
      { term: { en: "Qty · Price · Total", id: "Jumlah · Harga · Total" }, meaning: { en: "Quantity · Price per unit · Total (Qty × Price).", id: "Banyaknya · Harga per unit · Total (Jumlah × Harga)." }, use: { en: "Columns of a budget row.", id: "Kolom baris anggaran." } },
      { term: { en: "Active Incomes", id: "Pemasukan Aktif" }, meaning: { en: "Income from working (salary, business).", id: "Pemasukan dari bekerja (gaji, usaha)." }, use: { en: "Budget section.", id: "Bagian anggaran." } },
      { term: { en: "Other Incomes", id: "Pemasukan Lainnya" }, meaning: { en: "Any other income (gifts, returns).", id: "Pemasukan lain (hadiah, imbal hasil)." }, use: { en: "Budget section.", id: "Bagian anggaran." } },
      { term: { en: "Fixed Expenses", id: "Pengeluaran Tetap" }, meaning: { en: "Same amount every month (rent, subscription).", id: "Jumlahnya sama tiap bulan (sewa, langganan)." }, use: { en: "Budget section.", id: "Bagian anggaran." } },
      { term: { en: "Variable Expenses", id: "Pengeluaran Variabel" }, meaning: { en: "Needed but the amount changes (food, transport).", id: "Perlu, tetapi jumlahnya berubah (makan, transport)." }, use: { en: "Budget section.", id: "Bagian anggaran." } },
      { term: { en: "Discretionary Expenses", id: "Pengeluaran Diskresioner" }, meaning: { en: "Wants, not needs (hobbies, entertainment).", id: "Keinginan, bukan kebutuhan (hobi, hiburan)." }, use: { en: "Budget section; first to cut.", id: "Bagian anggaran; yang pertama dipangkas." } },
      { term: { en: "Unbudgeted", id: "Tidak teranggarkan" }, meaning: { en: "Actual with no matching budget Item.", id: "Aktual tanpa Item anggaran yang cocok." }, use: { en: "Itemised per Category in the summary — a hint to add a budget row or fix the Category.", id: "Dirinci per Kategori di ringkasan — tanda untuk menambah baris anggaran atau membetulkan Kategori." } },
      { term: { en: "Debt payments (summary row)", id: "Pembayaran Utang (baris ringkasan)" }, meaning: { en: "“When paid” mode: this month's bills vs every debt payment made.", id: "Mode “Saat bayar”: tagihan bulan ini vs semua pembayaran utang." }, use: { en: "Counted in Expenses; payments with no bill that month are listed separately.", id: "Dihitung ke Pengeluaran; pembayaran tanpa tagihan bulan itu dirinci terpisah." } },
      { term: { en: "Over / Within budget", id: "Melebihi / Dalam anggaran" }, meaning: { en: "Expense Actual above / not above Projected.", id: "Aktual pengeluaran di atas / tidak di atas Anggaran." }, use: { en: "Label on the expense totals.", id: "Label pada total pengeluaran." } },
      { term: { en: "Carried-over row ↻", id: "Baris turunan ↻" }, meaning: { en: "A budget row inherited from an earlier month.", id: "Baris anggaran yang diwarisi dari bulan sebelumnya." }, use: { en: "Confirm with ✓ or Confirm derived data.", id: "Konfirmasi dengan ✓ atau Konfirmasi Turunan Data." } },
      { term: { en: "Safe to spend", id: "Sisa Aman Dibelanjakan" }, meaning: { en: "What you can still spend this month without touching bills or budget.", id: "Yang masih bisa dibelanjakan bulan ini tanpa mengganggu tagihan dan anggaran." }, use: { en: "Usable cash − unpaid bills − unspent expense budget; also shown per day.", id: "Kas dapat dipakai − tagihan belum dibayar − sisa anggaran pengeluaran; juga tampil per hari." } },
      { term: { en: "Savings rate", id: "Tingkat tabungan" }, meaning: { en: "Net ÷ income.", id: "Bersih ÷ pemasukan." }, use: { en: "Monthly Cash Flow; aim for 20% or more.", id: "Arus Kas Bulanan; idealnya 20% ke atas." } },
      { term: { en: "Spending pace", id: "Kecepatan belanja" }, meaning: { en: "Budget used compared with how much of the month has gone.", id: "Anggaran terpakai dibanding bulan yang sudah berjalan." }, use: { en: "Variable + discretionary budget; above the month's share = too fast.", id: "Anggaran variabel + diskresioner; di atas porsi bulan = terlalu cepat." } },
    ],
  },
  {
    group: { en: "Financial Goals", id: "Tujuan Keuangan" },
    terms: [
      { term: { en: "Goal", id: "Tujuan" }, meaning: { en: "Something you are saving for: a name, an amount and an optional deadline.", id: "Sesuatu yang sedang ditabung: nama, nominal, dan tenggat opsional." }, use: { en: "Financial Goals tab → Add goal.", id: "Tab Tujuan Keuangan → Tambah Tujuan." } },
      { term: { en: "Priority", id: "Prioritas" }, meaning: { en: "The order goals are filled in.", id: "Urutan pengisian tujuan." }, use: { en: "#1 is filled completely before #2 gets anything. Change it with the arrows.", id: "#1 diisi penuh dulu sebelum #2 kebagian. Ubah dengan panah." } },
      { term: { en: "Free cash for goals", id: "Kas bebas untuk tujuan" }, meaning: { en: "Usable cash − this month's bills − unspent expense budget (+ Investments if ticked).", id: "Kas dapat dipakai − tagihan bulan ini − sisa anggaran pengeluaran (+ Investasi bila dicentang)." }, use: { en: "The money divided among goals by priority.", id: "Uang yang dibagi ke tujuan menurut prioritas." } },
      { term: { en: "Average surplus / month", id: "Rata-rata surplus / bulan" }, meaning: { en: "Income − expenses, averaged over the last 6 full months.", id: "Pemasukan − pengeluaran, dirata-rata dari 6 bulan penuh terakhir." }, use: { en: "Covers the shortfall to estimate when a goal is reached. The current month counts once it ends.", id: "Menutup kekurangan untuk memperkirakan kapan tujuan tercapai. Bulan berjalan ikut dihitung setelah selesai." } },
      { term: { en: "Expected", id: "Estimasi tercapai" }, meaning: { en: "The month a goal is expected to be fully funded.", id: "Bulan tujuan diperkirakan terkumpul penuh." }, use: { en: "Shortfall up to that goal ÷ average surplus. Empty while the average surplus is zero or below.", id: "Kekurangan kumulatif ÷ rata-rata surplus. Kosong selama rata-rata surplus nol atau minus." } },
      { term: { en: "Save / month", id: "Perlu nabung / bln" }, meaning: { en: "What to save each month to make the deadline, including the goals queued above it.", id: "Yang perlu ditabung tiap bulan agar tepat tenggat, termasuk antrean tujuan di atasnya." }, use: { en: "Goals with a deadline only.", id: "Hanya tujuan yang punya tenggat." } },
      { term: { en: "Covered / On track / Behind", id: "Tertutupi / Sesuai jalur / Meleset" }, meaning: { en: "Enough cash now / estimate on or before the deadline / estimate after the deadline.", id: "Kas cukup sekarang / estimasi ≤ tenggat / estimasi lewat tenggat." }, use: { en: "Status column and the heartbeat lines in the Goal Timeline Chart.", id: "Kolom Status dan garis detak di Grafik Timeline Tujuan." } },
    ],
  },
  {
    group: { en: "Investments", id: "Investasi" },
    terms: [
      { term: { en: "Portfolio value", id: "Nilai Portofolio" }, meaning: { en: "What all your Investment Assets are worth now.", id: "Nilai semua Aset Investasi sekarang." }, use: { en: "Follows the closing balances in Wealth System.", id: "Mengikuti saldo akhir di Sistem Kekayaan." } },
      { term: { en: "Capital invested", id: "Modal Disetor" }, meaning: { en: "Money you put in, minus what you took out.", id: "Uang yang Anda setor, dikurangi yang dicairkan." }, use: { en: "From transfers into and out of the holding.", id: "Dari transfer masuk dan keluar pos itu." } },
      { term: { en: "Total return", id: "Total Hasil" }, meaning: { en: "Value − capital.", id: "Nilai − modal." }, use: { en: "Changes when you type a new closing balance.", id: "Berubah saat Anda mengetik saldo akhir baru." } },
      { term: { en: "Market watch", id: "Pantau Pasar" }, meaning: { en: "Public market prices with trend charts.", id: "Harga pasar publik beserta grafik trennya." }, use: { en: "Investments → Market watch. Never changes your data.", id: "Investasi → Pantau Pasar. Tidak mengubah data Anda." } },
    ],
  },
  {
    group: { en: "Reports", id: "Laporan" },
    terms: [
      { term: { en: "Surplus / Deficit / Break-even", id: "Surplus / Defisit / Impas" }, meaning: { en: "Income above / below / equal to expenses.", id: "Pemasukan di atas / di bawah / sama dengan pengeluaran." }, use: { en: "Status in the Dashboard summary.", id: "Status di ringkasan Dasbor." } },
      { term: { en: "Net", id: "Bersih" }, meaning: { en: "Income − expenses.", id: "Pemasukan − pengeluaran." }, use: { en: "General Journal month, sidebar summary.", id: "Bulan di Jurnal Umum, ringkasan sidebar." } },
      { term: { en: "In-out ratio", id: "Rasio masuk-keluar" }, meaning: { en: "Income ÷ expenses.", id: "Pemasukan ÷ pengeluaran." }, use: { en: "Above 1 : 1 means you earn more than you spend.", id: "Di atas 1 : 1 berarti pemasukan lebih besar dari pengeluaran." } },
      { term: { en: "Income / Outcome Trend", id: "Tren Pemasukan / Pengeluaran" }, meaning: { en: "Month-by-month totals and change.", id: "Total per bulan dan perubahannya." }, use: { en: "Dashboard tables; ≈ marks an estimate for the running month.", id: "Tabel Dasbor; ≈ menandai perkiraan bulan berjalan." } },
      { term: { en: "Candlestick", id: "Candlestick" }, meaning: { en: "Trading-style chart: one candle per period showing opening, highest, lowest and closing balance.", id: "Diagram gaya trading: satu lilin per periode berisi saldo awal, tertinggi, terendah, dan akhir." }, use: { en: "Dashboard chart; choose it in Settings → Charts.", id: "Diagram Dasbor; pilih di Pengaturan → Diagram." } },
      { term: { en: "Balance Sheet", id: "Neraca Saldo" }, meaning: { en: "Accumulated income − expenses from zero.", id: "Akumulasi pemasukan − pengeluaran dari nol." }, use: { en: "Not your bank balance — that is in Wealth System.", id: "Bukan saldo bank — itu ada di Sistem Kekayaan." } },
      { term: { en: "Export", id: "Ekspor" }, meaning: { en: "Download data as a file.", id: "Mengunduh data sebagai berkas." }, use: { en: "Storage & Backup → Export: CSV, MD, XLSX or PDF.", id: "Penyimpanan & Pencadangan → Ekspor: CSV, MD, XLSX, atau PDF." } },
    ],
  },
  {
    group: { en: "Vault, backup & Google Drive", id: "Vault, backup & Google Drive" },
    terms: [
      { term: { en: "Vault", id: "Vault" }, meaning: { en: "One folder holding all data of one finance book.", id: "Satu folder berisi semua data satu buku keuangan." }, use: { en: "Chosen on the home page; copy the folder to back it up.", id: "Dipilih di halaman utama; salin foldernya untuk backup." } },
      { term: { en: "Main Menu", id: "Menu Utama" }, meaning: { en: "The first screen: create, open or restore a vault.", id: "Layar pertama: buat, buka, atau pulihkan vault." }, use: { en: "Reached again by clicking the Monetea logo.", id: "Dibuka lagi dengan mengklik logo Monetea." } },
      { term: { en: "Backup (.zip)", id: "Backup (.zip)" }, meaning: { en: "A single file containing the vault's data.", id: "Satu berkas berisi data vault." }, use: { en: "Storage & Backup → Back up now, then Download in the backup list; restore it from the home page.", id: "Penyimpanan & Pencadangan → Backup sekarang, lalu Unduh di daftar backup; pulihkan dari halaman utama." } },
      { term: { en: "Daily backup", id: "Backup harian" }, meaning: { en: "Automatic copy of finance.json, once a day.", id: "Salinan otomatis finance.json, sekali sehari." }, use: { en: "In <vault>/backups, the last 14 days kept.", id: "Di <vault>/backups, 14 hari terakhir disimpan." } },
      { term: { en: "Restore", id: "Pulihkan" }, meaning: { en: "Bring back data from a backup.", id: "Mengembalikan data dari backup." }, use: { en: "From the home page: always a new vault. From Storage & Backup → Backup history: replaces the open vault, after a backup.", id: "Dari halaman utama: selalu jadi vault baru. Dari Penyimpanan & Pencadangan → Riwayat backup: menimpa vault yang dibuka, setelah dibackup." } },
      { term: { en: "Sync", id: "Sinkronisasi" }, meaning: { en: "Match this device with Google Drive.", id: "Menyamakan perangkat ini dengan Google Drive." }, use: { en: "Chooses to send or fetch by itself.", id: "Memilih sendiri kirim atau ambil." } },
      { term: { en: "Push", id: "Push" }, meaning: { en: "Send this device's data to Drive.", id: "Mengirim data perangkat ini ke Drive." }, use: { en: "Replaces the vault's data in Drive.", id: "Menimpa data vault itu di Drive." } },
      { term: { en: "Pull", id: "Pull" }, meaning: { en: "Fetch Drive's data to this device.", id: "Mengambil data Drive ke perangkat ini." }, use: { en: "Replaces this device's data, after a backup.", id: "Menimpa data perangkat ini, setelah dibackup." } },
      { term: { en: "Conflict", id: "Konflik" }, meaning: { en: "This device and Drive both changed since the last sync.", id: "Perangkat ini dan Drive sama-sama berubah sejak sinkron terakhir." }, use: { en: "Pick Push or Pull; the two are not merged.", id: "Pilih Push atau Pull; keduanya tidak digabung." } },
      { term: { en: "Suggestions from Claude", id: "Usulan dari Claude" }, meaning: { en: "Transaction changes prepared by Claude, waiting for your approval.", id: "Perubahan transaksi yang disiapkan Claude dan menunggu persetujuan Anda." }, use: { en: "Storage & Backup page on the web; Pull on Windows.", id: "Halaman Penyimpanan & Pencadangan di web; Pull di Windows." } },
    ],
  },
  {
    group: { en: "Spelling Dictionary", id: "Kamus Ejaan" },
    terms: [
      { term: { en: "Standard spelling", id: "Ejaan baku" }, meaning: { en: "The one correct way to write a name.", id: "Satu cara penulisan nama yang benar." }, use: { en: "Applied to Items, Categories and accounts.", id: "Diterapkan ke Item, Kategori, dan pos." } },
      { term: { en: "Variants", id: "Varian" }, meaning: { en: "Other ways the same word gets written.", id: "Cara lain kata yang sama ditulis." }, use: { en: "Turned into the standard spelling as you type.", id: "Diubah ke ejaan baku saat diketik." } },
      { term: { en: "Standardise", id: "Seragamkan" }, meaning: { en: "Rewrite old data to the standard spelling.", id: "Menulis ulang data lama ke ejaan baku." }, use: { en: "Standardise all in the dictionary tab. Notes are never changed.", id: "Seragamkan semua di tab kamus. Catatan tidak pernah diubah." } },
    ],
  },
];

export function GlossaryView({ lang, onBack }: { lang: Lang; /** kembali ke halaman Belajar */ onBack?: () => void }) {
  const L = (v: Bi) => pickBi(v, lang);
  const [q, setQ] = useState("");
  const groups = useMemo(() => {
    const s = q.trim().toLowerCase();
    if (!s) return GLOSSARY;
    return GLOSSARY.map((g) => ({
      ...g,
      terms: g.terms.filter((t) => [t.term.en, t.term.id, t.meaning.en, t.meaning.id, t.use.en, t.use.id].some((x) => x.toLowerCase().includes(s))),
    })).filter((g) => g.terms.length > 0);
  }, [q]);
  const count = GLOSSARY.reduce((n, g) => n + g.terms.length, 0);

  return (
    <div className="mx-auto max-w-5xl pb-10">
      <BackToLearn lang={lang} onBack={onBack} />
      <h1 className="w-fit text-3xl font-semibold">{L({ en: "Glossary", id: "Glosarium" })}</h1>
      <p className="mt-1 text-sm text-umber">{L({ en: `${count} terms used in the app — what each means and what it does.`, id: `${count} istilah di aplikasi — artinya dan fungsinya.` })}</p>
      <input
        type="search"
        className="field mt-4 max-w-sm"
        placeholder={L({ en: "Search a term…", id: "Cari istilah…" })}
        value={q}
        onChange={(e) => setQ(e.target.value)}
      />
      {groups.length === 0 && <p className="mt-6 text-umber">{L({ en: "No matching term.", id: "Tidak ada istilah yang cocok." })}</p>}
      {groups.map((g) => (
        <section key={g.group.en} className="mt-8">
          <h2 className="mb-3 text-lg font-semibold">{L(g.group)}</h2>
          <ScrollX>
            <table className="w-full min-w-[40rem] text-sm">
              <thead>
                <tr className="text-left">
                  <th className="w-1/5 px-3">{L({ en: "Term", id: "Istilah" })}</th>
                  <th className="w-2/5 px-3">{L({ en: "Meaning", id: "Arti" })}</th>
                  <th className="px-3">{L({ en: "Function / where used", id: "Fungsi / dipakai di" })}</th>
                </tr>
              </thead>
              <tbody>
                {g.terms.map((t) => (
                  <tr key={t.term.en} className="align-top">
                    <td className="px-3 font-semibold">
                      {L(t.term)}
                      {t.term.en !== t.term.id && <span className="block text-xs font-normal text-umber">{lang === "id" ? t.term.en : t.term.id}</span>}
                    </td>
                    <td className="px-3">{L(t.meaning)}</td>
                    <td className="px-3 text-umber">{L(t.use)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </ScrollX>
        </section>
      ))}
    </div>
  );
}
