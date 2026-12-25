# Monetea

*Meniti keuangan, selangkah demi selangkah.*

Monetea dibaca **"Meniti"**: meniti keuangan selangkah demi selangkah sampai mencapai level finansial yang lebih baik.
Dalam bahasa Inggris: **Money + Tea**, atur uang dengan santai, seperti ngeteh. Sebelumnya bernama **Kasbook** (s.d. v2.0.0).

Keuangan pribadi (Dashboard · Cash Flow · Wealth System · Jurnal · Kamus · Buku Kas), tersimpan di folder vault milik pengguna.
Vite + React 19 + TypeScript + Tailwind v4, dibungkus Electron untuk Windows.

## Perintah
- `npm install`
- `npm run dev` — http://localhost:4110 (API + hot reload)
- `npm run build` lalu `npm start` — versi produksi, tetap lokal (API dilayani plugin Vite preview)
- `npm run app` — jalankan versi desktop (Electron); `npm run dist` — buat installer `Monetea Setup x.y.z.exe`
- `npm run typecheck`, `npm run test:finance`
- `npm run test:gdrive` — sinkronisasi dengan Drive palsu; `npm run test:api` — server lokal versi desktop
- `npm run e2e:web` — tes versi web di browser (buat vault, catat, tanpa internet, backup, pulihkan)

## Struktur
- `src/pages/HomePage.tsx` — halaman utama (pilih / buat / pulihkan vault); `FinancePage.tsx` — antarmuka utama
- `src/lib/brand.ts` — nama aplikasi dan tagline (satu tempat)
- `src/lib/finance*.ts` — logika murni (hitungan, utang/cicilan, ekspor); `src/lib/i18n.ts` — kamus `fin.*` 2 bahasa (Inggris, Indonesia)
- `server/vault.ts` — vault (folder data), backup .zip, konfigurasi aplikasi
- `server/api.ts` — GET/PUT `/api/finance` (dengan pengaman `baseRev`) + POST `/api/finance/export` (XLSX/PDF)
- `electron/` — jendela desktop, jembatan `window.monetea`
- `docs/PENYIMPANAN.md` — sistematika penyimpanan: isi vault, lokasi tiap versi, Google Drive, backup

## Kompatibilitas dengan Kasbook
Beberapa nama lama sengaja dipertahankan supaya data pengguna Kasbook tetap terbaca. Rinciannya di `docs/REBRANDING.md`.
- Penanda vault tetap bernama `kasbook.json`.
- Folder konfigurasi aplikasi tetap `%APPDATA%\Finance`; `appId` tetap `local.finance.app`.
- Env `MONETEA_CONFIG_DIR` (nama lama `KASBOOK_CONFIG_DIR` masih diterima).

## Catatan
- Server terkunci ke localhost, menolak Host dan Origin lain & request non-JSON. Belum ada login: jangan diekspos ke jaringan.
- Data pengguna tidak pernah di-commit (`data/*.json` di-gitignore).
