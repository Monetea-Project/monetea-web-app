# Rencana Rebranding: Kasbook → Monetea

Dibuat: 3 Desember 2026 · Status: **aplikasi sudah di-rebrand di branch `rebrand/monetea` (4 Des 2026), belum dirilis.** Website dan GitHub belum.

## 1. Keputusan

- **Nama baru:** Monetea.
- **Konsep (dua lapis):**
  - **Untuk orang Indonesia, dibaca "Meniti":** meniti keuangan selangkah demi selangkah sampai mencapai level finansial yang lebih baik.
  - **Untuk bahasa Inggris, "Money + Tea":** atur uang dengan santai, seperti ngeteh. Bukan aplikasi yang bikin tegang.
- **Kenapa Kasbook ditinggalkan:** terlalu generik. kasbook.com sudah dipakai "KasBook AI" (produk Indonesia sejenis), dan BukuKas juga sudah ada.
- **Nama lain yang sudah dicoret:**
  - Cukupin: cukupin.com adalah aplikasi yang hampir identik (privat, lokal, tanpa akun).
  - Kata umum seperti Laci, Takar, Lajur, Tilik, Pundi, Sangu, Celengan, Rapiin: sudah dipakai.
- **Cadangan kalau Monetea gagal di PDKI:** Takir, lalu Tenangkas. Ketersediaannya sudah dicek 3 Des 2026.

### Ketersediaan Monetea (dicek 3 Des 2026)

| Item | Status |
|---|---|
| GitHub org `monetea` | bebas |
| monetea.id · monetea.app · monetea.co · monetea.io | bebas |
| monetea.com | terdaftar (isi tidak terlihat) |
| Nama yang sama | monetea.pl, platform portofolio investasi di Polandia. Beda pasar, tapi sama-sama keuangan, jadi identitas harus jelas berbeda: hangat dan santai, bukan investasi serius. |

### Identitas

- **Cara baca:** "Meniti" (menggantikan cara baca lama "mani-ti"). Di materi berbahasa Inggris, tampilkan "Money + Tea" di dekat logo atau tagline.
- **Tagline bawaan:** "Meniti keuangan, selangkah demi selangkah." (EN: "Money + Tea. Your finances, one calm step at a time.")
  Disimpan di satu konstanta, `TAGLINE` di `src/lib/brand.ts`, bersama nama `BRAND`.
- **Kandidat tagline lain (cadangan):**
  - "Catat uang sambil ngeteh."
  - "Money + Tea. Atur keuangan tanpa tegang."
  - "Seduh teh, cek sisa aman, beres."
- **Logo (dibuat 4 Des 2026):** cangkir teh cokelat tua (#412915) dengan tatakan di latar kuning (#F59E0B, sama seperti logo Kasbook), uapnya membentuk tanda dolar dengan garis tegak yang meliuk seperti asap, diapit dua gulungan asap kecil. Dirancang lewat editor logo (artifact "Editor Logo Monetea"). Sumber: `build/logo.svg`; PNG dan ICO dibuat ulang dengan `npm run icons`.
- **Warna:** latar hijau teh (#5E9466 → #3B6844), cangkir krem (#FFF6E6), teh susu (#B9773F), koin emas (#F5B014). Koin emas sejalan dengan warna aksen bawaan aplikasi (kuning).
- **Nada copy:** tenang, menyemangati, tidak menghakimi. Contoh di aplikasi: "Aman. Lanjut ngeteh ☕" saat semua tagihan beres.
- **Nanti (tugas terpisah):** fitur "tangga finansial", level Bertahan → Stabil → Aman → Bertumbuh → Merdeka, sejalan dengan konsep "Meniti".

## 2. Prasyarat (dikerjakan pemilik, sebelum mulai)

- [ ] Cek merek "monetea" di https://pdki-indonesia.dgip.go.id, kelas 9 (software) dan 36 (keuangan).
- [ ] Cek Play Store dan Google untuk aplikasi atau produk bernama sama.
- [ ] Buat organisasi GitHub **`monetea`** (paket Free).
- [ ] (Opsional) Beli **monetea.id**. Kalau belum, website pakai `monetea.github.io` dulu.
- [ ] Pilih tagline dan arah logo.
- [x] Putuskan nomor versi rilis pertama bernama Monetea: **v2.1.0**. Versi v1.0.0, v1.1.0, dan v2.0.0 sudah dipakai rilis Kasbook; versi yang lebih kecil dari v2.0.0 akan menjadi *downgrade* bagi pengguna yang sudah memasang v2.0.0.

## 3. Aplikasi (repo `app`, folder `Finance-App`)

Ada 83 penyebutan "kasbook" di 20 berkas (tanpa package-lock). **Dikerjakan 4 Des 2026** di branch `rebrand/monetea`; status per butir di bawah.

### Yang diganti (terlihat pengguna)
- `package.json`: `productName`, `description`, `author` → Monetea. Nama installer otomatis jadi `Monetea Setup x.y.z.exe`.
- `index.html`: judul jendela.
- Teks di UI: `HomePage.tsx`, `FinancePage.tsx`, `LearnView.tsx`, `GuideViews.tsx`, `Combo.tsx`, `Shell.tsx`, `meta.ts`.
- Ekspor: nama pembuat dan footer PDF/XLSX di `server/finance-export.ts`.
- Nama berkas backup `Kasbook-backup.zip` di `src/lib/vault-api.ts`.
- User-Agent widget pasar di `server/market.ts`.
- **Sudah:** ikon aplikasi `build/icon.ico` dan `build/icon.png`, logo `public/logo.svg`, `public/logo-512.png`, `public/favicon.ico`, dan `build/logo.svg`.
- **TODO:** screenshot panduan di `public/guide/` (ambil ulang dengan `npm run guide:shots`).
- Changelog: entri rilis v2.1.0 yang menjelaskan pergantian nama (`src/lib/changelog.ts`).
- Layar sambutan sekali setelah update: "Kasbook sekarang bernama Monetea, dibaca Meniti. Aplikasinya sama, datamu aman." (`src/components/RenameNotice.tsx`). Penanda `renameNoticeSeen` di `config.json` aplikasi; pemasangan baru tidak melihatnya.
- `README.md`.

### Yang boleh diganti (internal, tidak terlihat pengguna)
- Bridge `window.kasbook` dan kanal IPC `kasbook:*` (`electron/preload.ts`, `electron/main.ts`, `src/lib/theme.ts`, `src/lib/vault-api.ts`).
- Bridge, IPC, dan `window.__kasbookFlush` **sudah diganti** ke `window.monetea`, `monetea:*`, dan `window.__moneteaFlush`.
- Env **sudah diganti** ke `MONETEA_CONFIG_DIR`; `KASBOOK_CONFIG_DIR` tetap diterima sebagai cadangan (`configDir()` di `server/vault.ts`). Folder dev jadi `.monetea/`, tetapi `.kasbook/` lama masih dipakai bila `.monetea/` belum ada. Keduanya ada di `.gitignore`.
- ID elemen style **sudah diganti** ke `monetea-accent`, `monetea-dim`, dan `monetea-saturation`.

### ⚠️ Yang TIDAK boleh rusak (kompatibilitas data pengguna)
1. **Penanda vault `kasbook.json`** (`server/vault.ts`, `MARKER`). Vault pengguna yang sudah ada berisi berkas ini.
   - Aplikasi baru **harus tetap mengenali `kasbook.json`**.
   - Pilihan A, paling aman: nama berkas tetap `kasbook.json` dan hanya teksnya yang diganti.
   - Pilihan B: vault baru memakai `monetea.json`, sedangkan vault lama tetap dibaca dari `kasbook.json`, dan `monetea.json` ditambahkan tanpa menghapus yang lama.
   - Pesan error "bukan vault Kasbook" juga ikut diganti.
   - **Dipilih: Pilihan A.** Nama berkas tetap `kasbook.json`, dengan komentar alasannya di `server/vault.ts`. Kolom `app` di dalamnya untuk vault baru berisi "Monetea" (kolom itu tidak dibaca, jadi aman ke dua arah).
2. **Folder userData dikunci ke `%APPDATA%\Finance`** (`electron/main.ts`, `app.setPath`). Jangan diubah. Kalau diubah, daftar vault terakhir hilang.
3. **`appId` = `local.finance.app`** jangan diubah, supaya installer baru memperbarui instalasi lama dan tidak terpasang ganda. **Wajib dites:** pasang Kasbook v1.0.0, lalu pasang Monetea di atasnya. Cek bahwa hanya ada satu aplikasi di Apps & features, shortcut lama hilang atau terganti, dan vault serta pengaturan masih terbuka.
4. Backup `.zip` lama, yang berisi `kasbook.json`, harus tetap bisa dipulihkan.

### Verifikasi sebelum rilis
- [x] `npm run typecheck`, `npm run test:finance`
- [x] `git grep -i kasbook` hanya menyisakan bagian kompatibilitas yang disengaja.
- [ ] Hasil build (`app.asar`) tidak mengandung "Kasbook" yang terlihat pengguna.
- [ ] Uji upgrade dari Kasbook v1.0.0 (lihat poin 3 di atas).
- [ ] Ekspor PDF/XLSX menampilkan "Monetea".

## 4. Website (folder `WEB/kasbook-landing`)

Ada 86 penyebutan "kasbook" di 15 berkas.

- Teks: `src/i18n/id.ts` (29 penyebutan), `src/i18n/en.ts`, `src/config/site.ts`, komponen `Navbar`, `Footer`, `TrustStrip`, `ProductShowcase`, `WaitlistForm`.
- `src/layouts/BaseLayout.astro`: title, meta, Open Graph.
- Hero dan tagline: masukkan konsep "Money + Tea" dan nada santai.
- Logo `public/logo.svg`, favicon, dan warna di `src/styles/global.css` kalau palet berganti ke nuansa teh.
- `astro.config.mjs`: `SITE_URL` → `https://monetea.github.io`, atau monetea.id.
- `site.ts`: link download → `https://github.com/monetea/releases/releases/latest/download/Monetea-Setup.exe`.
- Screenshot `src/assets/tips.jpg` dan `learn.jpg` diambil ulang setelah aplikasi berganti nama.
- `package.json` (`name`), `docs/STATUS.md`, `.env.example`.
- Halaman `/kebijakan-privasi` dan `/kredit`: nama produk.
- (Opsional) Ganti nama folder lokal `kasbook-landing` → `monetea-web`.

## 5. GitHub

- Pindahkan repo dari org `kasbook` ke org `monetea`:
  - `app` → `monetea/app` (Private)
  - `kasbook.github.io` → **`monetea/monetea.github.io`** (Public). Website jadi https://monetea.github.io.
  - `releases` → `monetea/releases` (Public)
- **Jangan hapus org `kasbook`.** Biarkan kosong supaya link repo lama tetap dialihkan dan namanya tidak diambil orang lain.
- Alamat website lama `kasbook.github.io` akan mati, karena GitHub Pages tidak mengalihkan alamat lama. Ini sudah diterima.
- Nama aset Release berubah ke **`Monetea-Setup.exe`**. Agar link lama `…/latest/download/Kasbook-Setup.exe` tidak langsung 404, di rilis Monetea pertama upload berkas yang sama **dua kali**, dengan nama `Monetea-Setup.exe` dan `Kasbook-Setup.exe`. Nama lama dihapus di rilis berikutnya.
- Perbarui remote git lokal ke `monetea/app` dan `monetea/monetea.github.io`.

## 6. Urutan pengerjaan

1. Prasyarat di bagian 2 selesai.
2. Rebrand aplikasi di branch terpisah, lalu verifikasi dan uji upgrade.
3. Build installer Monetea dan siapkan `RELEASE-NOTES.md`.
4. Rebrand website, lalu build lokal dan cek.
5. Pindahkan ketiga repo ke org `monetea`, website **terakhir**.
6. Publish Release di `monetea/releases` (aset dengan dua nama, lihat bagian 5).
7. Push website, lalu cek monetea.github.io dan tes tombol download.
8. Perbarui memori Claude dan `docs/STATUS.md`.

## 7. Nanti, setelah rebranding

- Microsoft Store: reservasi nama "Monetea". Akun perorangan gratis, dan Store menandatangani aplikasinya, jadi peringatan SmartScreen hilang.
- Custom domain monetea.id untuk website.
- Rilis Android memakai nama Monetea sejak awal.
