# Kasbook

Keuangan pribadi (Dashboard · Cash Flow · Wealth System · Jurnal · Kamus · Buku Kas).
Vite + React 19 + TypeScript + Tailwind v4; data tersimpan di `data/finance.json` (gitignored).

## Perintah
- `npm install`
- `npm run dev` — http://localhost:4110 (API + hot reload)
- `npm run build` lalu `npm start` — versi produksi, tetap lokal (API dilayani plugin Vite preview)
- `npm run typecheck`, `npm run test:finance`

## Struktur
- `src/pages/FinancePage.tsx` — antarmuka utama; `FinanceGuidePage.tsx` — panduan
- `src/lib/finance*.ts` — logika murni (hitungan, utang/cicilan, ekspor); `src/lib/i18n.ts` — kamus `fin.*` 5 bahasa
- `server/api.ts` — GET/PUT `/api/finance` (dengan pengaman `baseRev`) + POST `/api/finance/export` (XLSX/PDF)
- `data/` — berkas data. Ubah lokasi dengan env `FINANCE_DATA_DIR`.

## Catatan
- Server terkunci ke localhost, menolak Origin lain & request non-JSON. Belum ada login: jangan diekspos ke jaringan.
