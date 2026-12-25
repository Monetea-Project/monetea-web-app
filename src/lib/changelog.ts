// Catatan pembaruan yang tampil di halaman utama (pilih vault). Versi TERBARU di atas; versi pertama = versi aplikasi saat ini
// (samakan dengan "version" di package.json setiap rilis).

export type Bi = { en: string; id: string };
export type ChangeItem = { icon: string; title: Bi; text: Bi };
export type Release = { version: string; date: string; items: ChangeItem[] };

export const CHANGELOG: Release[] = [
  {
    version: "2.12.0",
    date: "2026-12-25",
    items: [
      {
        icon: "▭",
        title: { en: "Settings now hold Storage", id: "Penyimpanan pindah ke Pengaturan" },
        text: {
          en: "The File, View, Go and Help menus are gone. Save, export, backup and switching vaults are now in Settings → Storage. Ctrl+S still works.",
          id: "Menu File, View, Go, dan Help dihapus. Simpan, ekspor, backup, dan ganti vault sekarang ada di Pengaturan → Penyimpanan. Ctrl+S tetap jalan.",
        },
      },
      {
        icon: "≡",
        title: { en: "Tidier pages", id: "Halaman lebih rapi" },
        text: {
          en: "The main pages, sidebars and Settings have been tidied up, on computers and phones. In Investments, the chart shows gains in green and losses in red.",
          id: "Halaman utama, sidebar, dan Pengaturan dirapikan, di komputer dan HP. Di Investasi, grafik menandai untung dengan hijau dan rugi dengan merah.",
        },
      },
      {
        icon: "✦",
        title: { en: "Smoother motion", id: "Gerakan lebih halus" },
        text: {
          en: "Pages, pop-ups and lists now move smoothly, and the logo greets you when the app opens. You can reduce this in Settings → Appearance → Animation.",
          id: "Halaman, pop-up, dan daftar kini bergerak halus, dan logo menyambut saat aplikasi dibuka. Bisa dikurangi di Pengaturan → Tampilan → Animasi.",
        },
      },
      {
        icon: "✓",
        title: { en: "Easier to fill in", id: "Mengisi lebih mudah" },
        text: {
          en: "Dates, categories and other choices open as a sheet from the bottom of the screen, with Monetea's own calendar. Wide tables have their own scroll bar.",
          id: "Tanggal, kategori, dan pilihan lain terbuka sebagai lembar dari bawah layar, dengan kalender Monetea sendiri. Tabel lebar punya bilah geser sendiri.",
        },
      },
    ],
  },
  {
    version: "2.11.1",
    date: "2026-12-24",
    items: [
      {
        icon: "▭",
        title: { en: "Save stays at the bottom", id: "Simpan menempel di dasar layar" },
        text: {
          en: "On phones, the Save bar in the entry form no longer floats above the fields; it now sits at the very bottom of the screen.",
          id: "Di HP, bilah Simpan di form catat tidak lagi mengambang di atas isian; sekarang menempel di dasar layar.",
        },
      },
    ],
  },
  {
    version: "2.11.0",
    date: "2026-12-24",
    items: [
      {
        icon: "✦",
        title: { en: "Claude's suggestions on the web", id: "Usulan Claude di versi web" },
        text: {
          en: "Paste Claude's suggested transactions, or choose the file, on the Google Drive page. You review the list first, and the same suggestion is never recorded twice.",
          id: "Tempel usulan transaksi dari Claude, atau pilih berkasnya, di halaman Google Drive. Kamu periksa daftarnya dulu, dan usulan yang sama tidak tercatat dua kali.",
        },
      },
      {
        icon: "≡",
        title: { en: "Guide brought up to date", id: "Panduan diperbarui" },
        text: {
          en: "New chapters on Google Drive, Claude's suggestions, investments, and using Monetea on a phone, with fresh screenshots. Pictures in the guide now also load on the web version.",
          id: "Ada bab baru tentang Google Drive, usulan Claude, investasi, dan pemakaian di HP, dengan gambar terbaru. Gambar di Panduan kini juga tampil di versi web.",
        },
      },
    ],
  },
  {
    version: "2.10.2",
    date: "2026-12-24",
    items: [
      {
        icon: "✓",
        title: { en: "Confirmations inside Monetea", id: "Konfirmasi di dalam Monetea" },
        text: {
          en: "Push, Pull, restoring, and deleting now ask in Monetea's own pop-up, so you can answer in any browser.",
          id: "Push, Pull, memulihkan, dan menghapus kini bertanya lewat pop-up Monetea sendiri, jadi bisa dijawab di browser mana pun.",
        },
      },
    ],
  },
  {
    version: "2.10.1",
    date: "2026-12-24",
    items: [
      {
        icon: "▤",
        title: { en: "Compact backup history", id: "Riwayat backup lebih ringkas" },
        text: {
          en: "On phones, each backup now takes a short two-line row with text buttons, so more of them fit on the screen.",
          id: "Di HP, tiap backup kini cukup dua baris dengan tombol teks, jadi lebih banyak yang terlihat sekaligus.",
        },
      },
    ],
  },
  {
    version: "2.10.0",
    date: "2026-12-24",
    items: [
      {
        icon: "✦",
        title: { en: "One minimalist icon set", id: "Semua ikon jadi minimalis" },
        text: {
          en: "Menus, navigation, and buttons now use the same thin line icons, and they look the same on Android, iPhone, and desktop.",
          id: "Menu, navigasi, dan tombol memakai ikon garis tipis yang seragam, dan tampilannya sama di Android, iPhone, maupun komputer.",
        },
      },
    ],
  },
  {
    version: "2.9.2",
    date: "2026-12-24",
    items: [
      {
        icon: "🧹",
        title: { en: "Tidier Google Drive messages", id: "Pesan Google Drive lebih rapi" },
        text: {
          en: "Result pop-ups no longer run off the edge of a phone screen, and Pull on the web no longer asks you to reconnect for a permission it doesn't use.",
          id: "Pop-up hasil tidak lagi terpotong di layar HP, dan Pull di versi web tidak lagi menyuruh menyambungkan ulang demi izin yang memang tidak dipakai.",
        },
      },
    ],
  },
  {
    version: "2.9.1",
    date: "2026-12-24",
    items: [
      {
        icon: "⏳",
        title: { en: "Buttons that show they're working", id: "Tombol yang memperlihatkan prosesnya" },
        text: {
          en: "On the Google Drive page, buttons such as Sync, Pull, Push, and Test connection shrink into a loading circle while they work, then grow back when done.",
          id: "Di halaman Google Drive, tombol seperti Sinkronisasi, Pull, Push, dan Tes koneksi menyusut jadi lingkaran loading saat bekerja, lalu melebar lagi setelah selesai.",
        },
      },
    ],
  },
  {
    version: "2.9.0",
    date: "2026-12-24",
    items: [
      {
        icon: "📱",
        title: { en: "Details that fit your phone", id: "Rincian yang pas di HP" },
        text: {
          en: "Tap a figure and its breakdown slides up from the bottom, so it is never cut off. Tap an asset, a debt, a budget line, or a journal entry and it grows to fill the screen.",
          id: "Ketuk sebuah angka dan rinciannya naik dari bawah layar, jadi tidak terpotong lagi. Ketuk pos aset, utang, baris anggaran, atau catatan jurnal dan ia membesar memenuhi layar.",
        },
      },
      {
        icon: "🎈",
        title: { en: "Springier motion", id: "Gerakan lebih luwes" },
        text: {
          en: "Pop-ups now animate in and out, grouped rows unfold smoothly, and the Assets, Liabilities, and Equity tabs slide.",
          id: "Pop-up kini punya animasi masuk dan keluar, grup baris terbuka dengan halus, dan tab Aset, Kewajiban, serta Ekuitas bergeser.",
        },
      },
    ],
  },
  {
    version: "2.8.1",
    date: "2026-12-24",
    items: [
      {
        icon: "✏️",
        title: { en: "Smoother transaction form", id: "Form catat transaksi lebih halus" },
        text: {
          en: "On phones the form now appears step by step. When you switch between expense, income, debt, and transfer, the marker and fields slide into place.",
          id: "Di HP, form kini muncul berurutan. Saat berganti antara pengeluaran, pemasukan, utang, dan transfer, penanda dan kolom isiannya bergeser ke tempatnya.",
        },
      },
    ],
  },
  {
    version: "2.8.0",
    date: "2026-12-24",
    items: [
      {
        icon: "🫧",
        title: { en: "Floating navigation on phones", id: "Navigasi mengambang di HP" },
        text: {
          en: "The bottom bar now floats like glass over the page. It tucks in and shrinks as you scroll down, and opens again when you scroll up or change pages.",
          id: "Bilah bawah kini mengambang seperti kaca di atas halaman. Saat digulir ke bawah ia merapat dan mengecil, lalu melebar lagi saat digulir ke atas atau pindah halaman.",
        },
      },
      {
        icon: "🔢",
        title: { en: "Livelier numbers and tabs", id: "Angka dan tab lebih hidup" },
        text: {
          en: "Headline figures roll to their new value, tab markers slide between tabs, and pages on phones appear step by step. Turn it off in Settings → Animations.",
          id: "Angka utama bergulir ke nilai barunya, penanda tab bergeser antar tab, dan isi halaman di HP muncul berurutan. Bisa dikurangi di Pengaturan → Animasi.",
        },
      },
    ],
  },
  {
    version: "2.7.1",
    date: "2026-12-24",
    items: [
      {
        icon: "🔐",
        title: { en: "Google sign-in asks for less", id: "Login Google meminta izin lebih sedikit" },
        text: {
          en: "The web version now asks only for the files you use with Monetea and your email address. It no longer brings along permissions you once gave the Windows version.",
          id: "Versi web kini hanya meminta izin untuk berkas yang dipakai dengan Monetea dan alamat email. Izin yang pernah kamu berikan ke versi Windows tidak lagi ikut terbawa.",
        },
      },
    ],
  },
  {
    version: "2.7.0",
    date: "2026-12-24",
    items: [
      {
        icon: "📱",
        title: { en: "Install it, use it offline", id: "Bisa dipasang dan dipakai tanpa internet" },
        text: {
          en: "The web version can now be added to your home screen. After the first visit it opens and records transactions without internet; Google Drive and market prices still need a connection.",
          id: "Versi web kini bisa ditambahkan ke layar utama. Setelah kunjungan pertama, aplikasi bisa dibuka dan dipakai mencatat tanpa internet; Google Drive dan harga pasar tetap perlu koneksi.",
        },
      },
      {
        icon: "🌐",
        title: { en: "Starts in your language", id: "Langsung dalam bahasamu" },
        text: {
          en: "The first time you open Monetea it follows your browser or Windows language. A language you already chose stays as it is.",
          id: "Saat pertama dibuka, Monetea mengikuti bahasa browser atau Windows. Bahasa yang sudah kamu pilih tidak berubah.",
        },
      },
      {
        icon: "🛠",
        title: { en: "Reloading keeps your place", id: "Muat ulang tidak lagi terlempar" },
        text: {
          en: "Reloading the web version no longer sends you back to the home screen before your vault has opened. Storage hints on phones now match how phones store data.",
          id: "Memuat ulang versi web tidak lagi mengembalikanmu ke halaman awal sebelum vault terbuka. Petunjuk penyimpanan di HP juga sudah sesuai dengan cara HP menyimpan data.",
        },
      },
    ],
  },
  {
    version: "2.6.2",
    date: "2026-12-22",
    items: [
      {
        icon: "⬆",
        title: { en: "Check for updates", id: "Cek pembaruan" },
        text: {
          en: "Settings → About & updates shows your version and a Check for updates button. On desktop, updates now install quietly and the app reopens by itself — no installer window to click through.",
          id: "Pengaturan → Tentang & pembaruan menampilkan versi aplikasi dan tombol Cek pembaruan. Di desktop, pembaruan kini terpasang diam-diam lalu aplikasi terbuka lagi sendiri — tanpa jendela installer yang harus diklik.",
        },
      },
      {
        icon: "🛠",
        title: { en: "Fairer “missing spending” tip", id: "Saran “pengeluaran belum dicatat” lebih tepat" },
        text: {
          en: "The tip now only appears when a balance you corrected in Wealth is lower than your transactions say. Opening balances, transfers to non-cash assets, loans and money held for others no longer trigger it.",
          id: "Saran ini kini hanya muncul bila saldo yang kamu koreksi di Kekayaan lebih kecil dari hitungan transaksi. Saldo awal, transfer ke aset non-kas, pinjaman, dan Dana titipan tidak lagi memicunya.",
        },
      },
    ],
  },
  {
    version: "2.6.1",
    date: "2026-12-22",
    items: [
      {
        icon: "☁",
        title: { en: "Get a vault from Google Drive on desktop", id: "Ambil vault dari Google Drive di desktop" },
        text: {
          en: "The home screen on desktop now has Get from Google Drive: pick a synced vault, choose its name and folder, and it opens already linked and in sync. An existing, non-empty folder is never overwritten.",
          id: "Halaman awal versi desktop kini punya Ambil dari Google Drive: pilih vault yang tersinkron, atur nama dan foldernya, lalu vault langsung terbuka dalam keadaan tertaut dan sinkron. Folder yang sudah berisi tidak pernah ditimpa.",
        },
      },
    ],
  },
  {
    version: "2.6.0",
    date: "2026-12-22",
    items: [
      {
        icon: "⬆",
        title: { en: "Automatic updates", id: "Pembaruan otomatis" },
        text: {
          en: "When a new version is out, a pop-up tells you what's new. On desktop, choose Download & install, then Restart now (your data is saved first) — or let it install when you close the app. On the web, choose Reload now.",
          id: "Saat ada versi baru, pop-up memberi tahu apa yang baru. Di desktop, pilih Unduh & pasang lalu Mulai ulang sekarang (data disimpan dulu) — atau biarkan terpasang saat aplikasi ditutup. Di web, pilih Muat ulang sekarang.",
        },
      },
    ],
  },
  {
    version: "2.5.5",
    date: "2026-12-22",
    items: [
      {
        icon: "🛠",
        title: { en: "Held-for-others fixes", id: "Perbaikan Dana titipan" },
        text: {
          en: "Held-for-others accounts no longer turn into ordinary debt after saving (accounts affected in 2.5.2–2.5.4 are restored automatically when they have held-money transactions). They can no longer be given bills under Debt payments, and the “records vs. accounts” tip is no longer fooled by money held for others.",
          id: "Pos Dana titipan tidak lagi berubah menjadi utang biasa setelah disimpan (pos yang terdampak di 2.5.2–2.5.4 dipulihkan otomatis bila punya transaksi titipan). Pos titipan tidak bisa lagi diberi tagihan di Pembayaran Utang, dan saran “catatan vs uang di rekening” tidak lagi tertutupi uang titipan.",
        },
      },
    ],
  },
  {
    version: "2.5.4",
    date: "2026-12-22",
    items: [
      {
        icon: "📱",
        title: { en: "Backup history on phones", id: "Riwayat backup di HP" },
        text: {
          en: "On phones, the backup history is now a list of cards with large Download, Restore and Delete buttons, and the Google Drive page no longer scrolls sideways.",
          id: "Di HP, riwayat backup kini berupa daftar kartu dengan tombol Unduh, Pulihkan, dan Hapus yang besar, dan halaman Google Drive tidak lagi bisa tergeser ke samping.",
        },
      },
    ],
  },
  {
    version: "2.5.3",
    date: "2026-12-22",
    items: [
      {
        icon: "⏳",
        title: { en: "Sync progress", id: "Progres sinkronisasi" },
        text: {
          en: "The Google Drive page now shows a progress bar while Sync, Pull, Push or Backup runs, with the current step and elapsed time, and the result of the last action when idle.",
          id: "Halaman Google Drive kini menampilkan loading bar saat Sinkronisasi, Pull, Push, atau Backup berjalan, lengkap dengan langkah yang sedang dikerjakan dan lama berjalan, serta hasil proses terakhir saat diam.",
        },
      },
    ],
  },
  {
    version: "2.5.2",
    date: "2026-12-22",
    items: [
      {
        icon: "🤝",
        title: { en: "Money held for others", id: "Dana titipan" },
        text: {
          en: "Keep school, class or organisation money that sits in your own account apart from your money: Transfer → Receive held money / Use / return held money. It is never income or expense, not counted as debt, and Safe to spend leaves it out. Already in your account? Tick “The money is already in this account”.",
          id: "Pisahkan uang sekolah, kas kelas, atau organisasi yang ada di rekening sendiri dari uang pribadi: Transfer → Terima titipan / Pakai / kembalikan titipan. Tidak pernah jadi pemasukan atau pengeluaran, tidak dihitung utang, dan tidak ikut Sisa aman. Uangnya sudah ada di rekening? Centang “Uangnya sudah ada di rekening”.",
        },
      },
      {
        icon: "🛠",
        title: { en: "How to fix Drive errors", id: "Cara memperbaiki galat Drive" },
        text: {
          en: "Every Google Drive error now has a “How to fix” button with step-by-step instructions. On the web version, the read-only permission note is shown as information, not a warning.",
          id: "Setiap galat Google Drive kini punya tombol “Cara memperbaiki” berisi langkah-langkah penyelesaian. Di versi web, catatan izin baca kini tampil sebagai info, bukan peringatan.",
        },
      },
    ],
  },
  {
    version: "2.5.1",
    date: "2026-12-22",
    items: [
      {
        icon: "☁",
        title: { en: "Google Drive page", id: "Halaman Google Drive" },
        text: {
          en: "Backup, Sync, Pull and Push now live on their own page (cloud icon), with backup history (download, restore, delete) and a side-by-side check of what differs between this device and Drive.",
          id: "Backup, Sinkronisasi, Pull, dan Push kini punya halaman sendiri (ikon awan), lengkap dengan riwayat backup (unduh, pulihkan, hapus) dan perbandingan apa saja yang berbeda antara perangkat ini dan Drive.",
        },
      },
      {
        icon: "✓",
        title: { en: "Connection test & clear results", id: "Tes koneksi & hasil yang jelas" },
        text: {
          en: "Test your Google connection (session, permissions, storage, folders, write access) before syncing. Every Backup, Sync, Pull and Push now ends with a pop-up that says what happened, or exactly what went wrong and how to fix it.",
          id: "Uji koneksi Google (sesi, izin, ruang, folder, hak tulis) sebelum sinkron. Setiap Backup, Sinkronisasi, Pull, dan Push kini diakhiri pop-up yang menjelaskan hasilnya, atau apa yang salah dan cara memperbaikinya.",
        },
      },
    ],
  },
  {
    version: "2.5.0",
    date: "2026-12-18",
    items: [
      {
        icon: "▭",
        title: { en: "Phone-friendly layout", id: "Tampilan ramah HP" },
        text: {
          en: "On small screens the app gets a bottom tab bar, full-page panels, compact tables (Assets, Liabilities, budgets), pop-up transaction forms and notes shown as pop-ups. The desktop layout is unchanged.",
          id: "Di layar kecil, app punya bar tab di bawah, panel halaman penuh, tabel ringkas (Aset, Kewajiban, anggaran), form transaksi pop-up, dan keterangan tampil sebagai pop-up. Tampilan desktop tidak berubah.",
        },
      },
      {
        icon: "☺",
        title: { en: "Profile screen", id: "Layar Profil" },
        text: {
          en: "Storage, Settings and help in one place, showing your Google name and photo when connected. The vault name now lives here.",
          id: "Penyimpanan, Pengaturan, dan bantuan dalam satu tempat, menampilkan nama dan foto Google saat terhubung. Nama vault kini ada di sini.",
        },
      },
      {
        icon: "☁",
        title: { en: "Drive folder sync (Push/Pull)", id: "Sinkron folder Drive (Push/Pull)" },
        text: {
          en: "Sync your vault with a Google Drive folder using Push and Pull, with a cloud icon that shows 6 sync states at a glance. The Drive dialog is now full-screen on phones.",
          id: "Sinkronkan vault dengan folder Google Drive lewat Push dan Pull, dengan ikon awan yang menunjukkan 6 keadaan sinkron sekilas. Dialog Drive kini layar penuh di HP.",
        },
      },
      {
        icon: "↗",
        title: { en: "Market watch on the web", id: "Pantau Pasar di versi web" },
        text: {
          en: "The web version now has Market watch and the Market widget too, and the Claude-suggested changes flow works with Drive.",
          id: "Versi web kini juga punya Pantau Pasar dan widget Pasar, dan alur usulan perubahan dari Claude berjalan bersama Drive.",
        },
      },
    ],
  },
  {
    version: "2.4.0",
    date: "2026-12-05",
    items: [
      {
        icon: "◔",
        title: { en: "Investments (beta)", id: "Investasi (beta)" },
        text: {
          en: "A new Investments tab: portfolio value, capital, gain/loss and allocation from your Investment Assets, a line per holding, and a sortable table you can open for month-by-month history and deposits.",
          id: "Tab Investasi baru: nilai portofolio, modal, untung/rugi, dan alokasi dari Aset Investasi, grafik garis per pos, serta tabel yang bisa diurutkan dan dibuka untuk melihat riwayat per bulan dan setoran.",
        },
      },
      {
        icon: "↗",
        title: { en: "Market watch", id: "Pantau Pasar" },
        text: {
          en: "Prices for stocks, bonds, money market, commodities and crypto. Click any row for its trend chart from 1 month up to 10 years.",
          id: "Harga saham, obligasi, pasar uang, komoditas, dan kripto. Klik satu baris untuk melihat grafik trennya, dari 1 bulan sampai 10 tahun.",
        },
      },
      {
        icon: "◕",
        title: { en: "Asset mix as a donut", id: "Komposisi aset jadi diagram donat" },
        text: {
          en: "Wealth → Assets shows a donut per asset group with a short explanation of each group, its holdings count, value and share beside it.",
          id: "Kekayaan → Aset menampilkan diagram donat per golongan aset, dengan penjelasan singkat tiap golongan, jumlah pos, nilai, dan porsinya di sampingnya.",
        },
      },
      {
        icon: "∿",
        title: { en: "Charts by the day", id: "Grafik per hari" },
        text: {
          en: "A 1M range on every chart. In Settings you can switch the Dashboard chart to daily/weekly points and turn on a colour gradient under the lines; the axis now fits your highest income.",
          id: "Rentang 1B di semua grafik. Di Pengaturan, grafik Dasbor bisa dihitung per hari/minggu dan diberi gradasi warna di bawah garis; sumbunya kini menyesuaikan puncak pemasukanmu.",
        },
      },
    ],
  },
  {
    version: "2.3.0",
    date: "2026-12-04",
    items: [
      {
        icon: "⏱",
        title: { en: "Plan your debt payoff", id: "Rencanakan pelunasan utang" },
        text: {
          en: "In Wealth → Liabilities, set your own deadlines and amounts per debt, build equal monthly payments in one click, or put in all that remains. Deadlines become bills in Debt payments and appear in the debt chart and the Paid off by column.",
          id: "Di Kekayaan → Kewajiban, atur sendiri tanggal tenggat dan nominal per utang, buat cicilan bulanan rata sekali klik, atau masukkan semua sisanya. Tenggat jadi tagihan di Pembayaran Utang dan tampil di grafik utang serta kolom Lunas.",
        },
      },
      {
        icon: "▤",
        title: { en: "Tidier debt tables", id: "Tabel utang lebih ringkas" },
        text: {
          en: "The Instalment column is gone (its job moved into the payoff plan), the instalment plan fits on one line, and group arrows sit in the No column so every name lines up.",
          id: "Kolom Cicilan dihapus (fungsinya pindah ke rencana pelunasan), rincian cicilan muat satu baris, dan panah grup ada di kolom No sehingga semua nama sejajar.",
        },
      },
    ],
  },
  {
    version: "2.2.0",
    date: "2026-12-04",
    items: [
      {
        icon: "☀",
        title: { en: "A greeting on the Dashboard", id: "Sapaan di Dasbor" },
        text: {
          en: "A greeting for the time of day with your nickname (Settings → Profile), an overview of this month and one tip. Late at night it reminds you to rest.",
          id: "Salam sesuai jam dengan nama panggilanmu (Pengaturan → Profil), gambaran keuangan bulan ini, dan satu saran. Kalau sudah larut, kamu diingatkan istirahat.",
        },
      },
      {
        icon: "♥",
        title: { en: "Heartbeat timeline for goals", id: "Timeline Tujuan bergaya detak jantung" },
        text: {
          en: "The goal being funded now beats fast, queued goals beat slowly, a missed deadline turns irregular and red. Settings → Appearance → Animation can keep it still.",
          id: "Tujuan yang sedang diisi berdetak cepat, yang antre pelan, yang meleset dari tenggat jadi merah tak teratur. Pengaturan → Tampilan → Animasi bisa membuatnya diam.",
        },
      },
      {
        icon: "▤",
        title: { en: "Tidier General Journal", id: "Jurnal Umum lebih rapi" },
        text: {
          en: "This month's summary and the entry form sit side by side at a fixed height. Categories show as many as fit, the rest on hover. Tips moved behind a ? icon.",
          id: "Ringkasan bulan ini dan form catat berdampingan dengan tinggi tetap. Kategori tampil sebanyak yang muat, sisanya saat di-hover. Penjelasan pindah ke ikon ?.",
        },
      },
      {
        icon: "⤓",
        title: { en: "PDF export as a formal report", id: "Ekspor PDF bergaya laporan formal" },
        text: {
          en: "A4 portrait with a cover header and table of contents, each chapter on a new page, numbered tables. Now also includes monthly summary, account ledgers, net worth changes and the goal plan.",
          id: "A4 tegak dengan kepala dokumen dan Daftar Isi, tiap bab di halaman baru, tabel bernomor. Kini juga berisi ringkasan bulanan, buku besar per pos, perubahan kekayaan bersih, dan rencana Tujuan Keuangan.",
        },
      },
      {
        icon: "✎",
        title: { en: "Smarter suggestions & word list", id: "Saran kategori & Kamus Ejaan lebih pintar" },
        text: {
          en: "Category suggestions follow the entry type (income, expense, transfer); others appear when you type. The word list gets group tabs and Undo after deleting.",
          id: "Saran kategori mengikuti jenis transaksi (pemasukan, pengeluaran, transfer); kelompok lain muncul saat mengetik. Kamus Ejaan punya tab per kelompok dan Urungkan setelah menghapus.",
        },
      },
    ],
  },
  {
    version: "2.1.0",
    date: "2026-12-04",
    items: [
      {
        icon: "☕",
        title: { en: "Kasbook is now Monetea", id: "Kasbook sekarang Monetea" },
        text: {
          en: "Same app, new name: Money + Tea, for handling money calmly. In Indonesian it reads \"Meniti\": stepping through your finances, one step at a time.",
          id: "Aplikasi yang sama, nama baru. Monetea dibaca \"Meniti\": meniti keuangan selangkah demi selangkah, sampai ke level finansial yang lebih baik.",
        },
      },
      {
        icon: "✓",
        title: { en: "Your data stays put", id: "Datamu tetap di tempatnya" },
        text: {
          en: "Vaults, settings and the recent-vault list open just as before. Backups made with Kasbook (.zip) can still be restored from the home page.",
          id: "Vault, pengaturan, dan daftar vault terakhir terbuka seperti biasa. Backup .zip buatan Kasbook tetap bisa dipulihkan dari halaman utama.",
        },
      },
      {
        icon: "⤓",
        title: { en: "New name in exports", id: "Nama baru di ekspor" },
        text: {
          en: "PDF and Excel exports, backup files and the window title now say Monetea.",
          id: "Ekspor PDF dan Excel, nama berkas backup, dan judul jendela kini memakai nama Monetea.",
        },
      },
    ],
  },
  {
    version: "2.0.0",
    date: "2026-12-04",
    items: [
      {
        icon: "⚖",
        title: { en: "Wealth system", id: "Sistem Kekayaan" },
        text: {
          en: "Assets, Liabilities and Equity in one place. Net worth = assets − liabilities, with a monthly breakdown of what changed it.",
          id: "Aset, Kewajiban, dan Ekuitas dalam satu tempat. Kekayaan bersih = aset − kewajiban, lengkap dengan rincian apa yang mengubahnya tiap bulan.",
        },
      },
      {
        icon: "▤",
        title: { en: "Account ledger & general journal", id: "Buku besar & Jurnal Umum" },
        text: {
          en: "Click any asset or debt to see its ledger for the month: opening balance, every transaction and the closing balance. The General Journal lists all entries, newest first.",
          id: "Klik nama aset atau utang untuk melihat buku besarnya bulan itu: saldo awal, tiap transaksi, dan saldo akhir. Jurnal Umum menampilkan semua catatan, terbaru di atas.",
        },
      },
      {
        icon: "📎",
        title: { en: "Invoice as link or file", id: "Invoice: tautan atau file" },
        text: {
          en: "Attach a receipt link or upload a PDF/image. Files are stored inside your vault and included in backups.",
          id: "Lampirkan tautan nota atau unggah PDF/gambar. File disimpan di dalam vault dan ikut dicadangkan.",
        },
      },
      {
        icon: "✎",
        title: { en: "Quick entry = full form", id: "Catat cepat = form lengkap" },
        text: {
          en: "Quick entry in the right panel now works exactly like the main form, just more compact. How debts count as spending moved to Settings → Calculation.",
          id: "Catat cepat di panel kanan kini sama persis dengan form utama, hanya lebih ringkas. Cara hitung utang pindah ke Pengaturan → Perhitungan.",
        },
      },
    ],
  },
  {
    version: "1.1.0",
    date: "2026-12-03",
    items: [
      {
        icon: "◎",
        title: { en: "Financial goals", id: "Tujuan keuangan" },
        text: {
          en: "List what you're saving for, in priority order. Free cash fills goal #1 first, then the next; see when each is reached and how much to save per month.",
          id: "Catat yang sedang kamu tabung, urut prioritas. Kas bebas mengisi tujuan #1 dulu, lalu berikutnya; lihat kapan tiap tujuan tercapai dan berapa yang perlu ditabung per bulan.",
        },
      },
      {
        icon: "◧",
        title: { en: "This month at a glance", id: "Keadaan bulan ini" },
        text: {
          en: "The right panel now shows spending pace, bills in the next 7 days, budgets running low, your top goal and a quick entry box.",
          id: "Panel kanan kini menampilkan laju belanja, tagihan 7 hari ke depan, anggaran yang hampir habis, tujuan utama, dan kotak catat cepat.",
        },
      },
      {
        icon: "▤",
        title: { en: "Income & expenses by category", id: "Pemasukan & pengeluaran per kategori" },
        text: {
          en: "The dashboard compares each category with your 3-month average and shows which spending rose or fell most.",
          id: "Dasbor membandingkan tiap kategori dengan rata-rata 3 bulan dan menunjukkan pengeluaran yang paling naik atau turun.",
        },
      },
      {
        icon: "▮",
        title: { en: "Area chart & colour choice", id: "Grafik area & pilihan warna" },
        text: {
          en: "A new area chart style with hover details, and Soft or Vivid colours for up and down in Settings → Appearance.",
          id: "Gaya grafik area baru dengan rincian saat kursor diarahkan, serta warna naik/turun Lembut atau Tegas di Pengaturan → Tampilan.",
        },
      },
    ],
  },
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
