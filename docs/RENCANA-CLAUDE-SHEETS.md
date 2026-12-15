# Rencana (ditunda): Claude mengubah data lewat Google Sheets

Status: **disimpan untuk nanti**. Sekarang dipakai dulu cara berkas usulan (`monetea-perubahan-*.json`, lihat CLAUDE-PERUBAHAN.md).

## Masalah yang mau diselesaikan
Konektor Drive Claude tidak boleh mengedit berkas buatan aplikasi (`finance.json` di `Monetea/Sync/<vault> Sync/` terbukti `canEdit: false`). Format (JSON/CSV) tidak mengubah itu; yang menentukan adalah siapa pembuat berkasnya.
Claude hanya bisa: membaca, membuat berkas baru, dan mengedit berkas buatannya sendiri.

## Gagasan
Aplikasi mengunggah data sebagai **Google Sheet** (satu tab per bagian: transaksi, saldo, anggaran, tagihan, tujuan; dikonversi Drive dari CSV).
Claude mengedit lewat konektor **Sheets** (alat Sheets tidak terikat aturan "hanya berkas buatan konektor" milik konektor Drive, menurut catatan konektor Drive sendiri, tetapi BELUM terbukti).
Pull mengekspor sheet menjadi CSV → aplikasi membaca, memvalidasi (aturan `cleanFinance`), menampilkan popup perubahan → pengguna konfirmasi.

## Alur yang diinginkan
1. Klien (PC) Push → data tersimpan di Drive sebagai sheet.
2. Claude membaca sheet dan mengubah sel langsung.
3. Pengguna Pull → aplikasi mengekspor + membaca → popup "terdapat perubahan data, yakin diterapkan?" → backup lokal → terapkan.

## Keuntungan yang diharapkan
- Tidak perlu izin `drive.readonly` (aplikasi mengekspor berkas buatannya sendiri) → izin Google ringan, versi web Client ID bawaan bisa dipakai umum.
- Satu berkas, tanpa daftar usulan terpisah.

## Risiko / pertanyaan terbuka
- **Belum terbukti** konektor Sheets boleh mengedit sheet buatan aplikasi. Uji murah: pengguna membuat sheet kosong `uji-claude` di Drive, Claude mencoba menulis satu sel. Bila ditolak → rencana batal (cadangan: Claude membuat CSV/JSON sendiri lalu mengeditnya, atau berkas usulan).
- Data bersarang (`credit`, `split`, `planTx`) sulit dipetakan ke sel; perlu aturan pemetaan atau kolom JSON per baris.
- Claude bisa mengisi format sel keliru (tanggal/angka jadi teks, locale) → impor harus ketat dan menolak baris tak sah dengan alasan.
- Salinan Claude bisa usang terhadap data lokal → popup Pull harus menampilkan transaksi yang "hilang" dengan jelas; deteksi perubahan di Drive harus memakai isi/revisi sheet, bukan properti buatan aplikasi.
- Data keuangan jadi terbaca di Google Sheets pengguna sendiri (privasi sama seperti JSON polos di Drive).

## Langkah kalau dilanjutkan
1. Uji izin edit Sheets (di atas).
2. Rancang pemetaan tab/kolom ↔ `finance.json` + tes bolak-balik (round-trip) tanpa kehilangan data.
3. Push mengunggah/memperbarui sheet (konversi CSV → Sheet), Pull mengekspor per tab.
4. Deteksi perubahan berbasis revisi/isi.
5. Hapus jalur berkas usulan + izin `drive.readonly` bila Sheets terbukti memadai.
