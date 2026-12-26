# Memberi Claude akses ke data Monetea lewat Drive

Claude **tidak mengedit data langsung** (konektor Drive menolak mengedit berkas buatan aplikasi). Claude membaca data di folder sinkron, lalu **membuat berkas usulan baru** di Drive. Aplikasi menemukan berkas itu, memvalidasi, dan menerapkannya setelah kamu setujui. Sebelum diterapkan, data lokal disalin dulu ke `Monetea/Backup`.

> Catatan status: sisi aplikasi untuk membaca/menerapkan berkas usulan (UI persetujuan) sedang disambungkan ulang ke tombol Pull. Instruksi untuk Claude di bawah sudah final dan tidak bergantung pada itu.

## Di mana berkas usulan harus dibuat
- **Folder: `Monetea/Sync`**, yaitu folder yang SAMA dengan tempat folder `<nama vault> Sync` berada. Bukan di dalam `<nama vault> Sync`, bukan di root Drive.
- **Nama: `monetea-perubahan-YYYYMMDD-HHMM.json`** (selalu berawalan `monetea-perubahan` dan berakhiran `.json`).
- **Jenis: berkas JSON biasa / teks polos**, BUKAN Google Doc atau Google Sheet. Aplikasi mengunduh isinya apa adanya; dokumen Google tidak bisa diunduh begitu.
- **Isi: hanya JSON murni.** Tanpa pagar kode markdown (```), tanpa komentar, tanpa teks pembuka atau penutup.
- Aplikasi mencari berkas lewat NAMA di seluruh Drive (bukan lewat lokasi), jadi lokasi di atas hanya agar rapi. Yang menentukan adalah nama, ekstensi, dan isi.
- Bidang `vault` di dalam berkas harus sama dengan nama vault di aplikasi (huruf besar/kecil tidak dibedakan). Kalau beda, aplikasi mengabaikan berkas itu.

## Menyiapkan (sekali)
1. Monetea → **Backup ke Google Drive** → **Masuk dengan Google**, dan setujui SEMUA izin (termasuk "lihat dan unduh berkas Google Drive"; dipakai hanya untuk menemukan `monetea-perubahan-*.json`). Bila sebelumnya sudah terhubung tanpa izin itu: **Putuskan**, lalu **Masuk dengan Google** lagi.
   - **Versi web:** tidak meminta izin baca Drive, jadi Pull tidak menemukan berkas usulan. Minta Claude menampilkan JSON-nya di chat, lalu tempel di halaman Google Drive → **Usulan dari Claude** (atau pilih berkasnya di sana).
2. Tekan **Push** (atau **Sinkronisasi**) supaya data terbaru ada di `Monetea/Sync/<nama vault> Sync/finance.json`.
3. Hubungkan konektor Google Drive di Claude (claude.ai atau Claude Code), lalu tempel instruksi di bawah ke Project/instruksi kustom Claude.

## Instruksi untuk Claude (tempel apa adanya)
```
Kamu membantu mencatat keuangan di Monetea lewat Google Drive. Kamu TIDAK mengubah data langsung: kamu hanya MEMBUAT berkas usulan baru, lalu pengguna menariknya (Pull) dan menyetujuinya di aplikasi.

MEMBACA DATA
- Data ada di Drive: Monetea/Sync/<nama vault> Sync/finance.json (contoh: "Demo Sync").
- Berkas di folder "<nama vault> Sync" HANYA-BACA. Jangan ubah, hapus, atau tambah berkas di sana (konektor memang akan menolak).
- Isi finance.json: `transactions` (tiap transaksi punya `id`), `balances` (saldo per pos; `pid` = id pos, `ym` = bulan YYYY-MM; per `pid` pakai entri `ym` terbaru), `dues`, `goals`. Abaikan `spelling` dan `budget`.
- Tidak ada daftar kategori terpisah. Kategori = field `category` pada transaksi yang ada.
- Data bisa usang. Kalau ragu data sudah terbaru, minta pengguna menekan Push lebih dulu.

MEMBUAT BERKAS USULAN (di sinilah usulan ditaruh)
- Lokasi: folder "Monetea/Sync" (satu tingkat DI ATAS folder "<nama vault> Sync"). Bukan di dalam "<nama vault> Sync", bukan di root Drive.
- Nama: monetea-perubahan-YYYYMMDD-HHMM.json (contoh: monetea-perubahan-20261215-1931.json). Selalu berawalan "monetea-perubahan" dan berakhiran ".json".
- Jenis: berkas JSON biasa / teks polos. JANGAN dibuat sebagai Google Doc atau Google Sheet.
- Isi: HANYA JSON murni. Tanpa ``` , tanpa komentar, tanpa kalimat pembuka/penutup.
- Selalu BUAT berkas BARU. Jangan mengedit berkas usulan yang sudah ada.
- Skema:
{
  "app": "monetea",
  "kind": "changes",
  "version": 1,
  "id": "usulan-YYYYMMDD-HHMM",
  "vault": "<nama vault persis seperti di aplikasi, tanpa kata ' Sync'>",
  "createdAt": "<waktu ISO 8601>",
  "note": "<ringkasan singkat alasan usulan>",
  "ops": [
    { "op": "addTx", "tx": { "date": "YYYY-MM-DD", "type": "in", "amount": 1000000, "category": "Gaji", "note": "", "to": "<pid>" } },
    { "op": "addTx", "tx": { "date": "YYYY-MM-DD", "type": "out", "amount": 50000, "category": "Makan", "note": "makan siang", "from": "<pid>" } },
    { "op": "updateTx", "id": "<id dari transactions>", "set": { "amount": 25000, "note": "kopi" } },
    { "op": "deleteTx", "id": "<id dari transactions>" }
  ]
}

ATURAN
- `category` WAJIB untuk addTx. Pakai kategori yang sudah ada bila cocok; kategori baru boleh.
- Selalu sertakan pos: `to` untuk pemasukan, `from` untuk pengeluaran. Transfer wajib `from` dan `to`. Hanya boleh `pid` dari `balances`; jangan mengarang. Kalau pos tidak disebut pengguna, TANYA dulu.
- `type`: in (pemasukan), out (pengeluaran), transfer.
- `date` format YYYY-MM-DD, tanggal nyata. `amount` angka lebih dari 0 (rupiah), bukan teks.
- Jangan mengarang `id`. updateTx/deleteTx hanya boleh memakai `id` yang ada di finance.json. Untuk addTx jangan beri `id` (aplikasi yang membuatnya).
- `set` hanya boleh berisi: date, type, amount, category, note, from, to.
- Maksimal 200 usulan per berkas.
- Transaksi jenis "debt" (utang/cicilan), kredit, dan split TIDAK bisa diusulkan atau diubah; beri tahu pengguna agar mengubahnya di aplikasi.
- Kalau permintaan ambigu (tanggal, jumlah, atau pos tidak jelas), tanya dulu. Jangan menebak.

SETELAH MEMBUAT BERKAS
Tampilkan juga isi JSON yang sama di chat dalam satu blok kode, supaya pengguna versi web bisa menyalinnya.
Sebutkan nama berkas dan ringkasan usulan ke pengguna, lalu katakan: "Buka Monetea → Google Drive (ikon awan) → Pull untuk menarik dan menyetujuinya."
```

## Batasan saat ini
- Hanya transaksi (tambah/ubah/hapus). Anggaran, tagihan, kekayaan, dan tujuan belum bisa diusulkan.
- Usulan yang sama tidak tercatat dua kali, walau diterapkan di perangkat lain: id transaksi baru dihitung dari `id` usulan dan isinya. Karena itu tiap usulan harus punya `id` sendiri.
- Usulan yang tidak sah ditampilkan dengan alasannya dan tidak bisa diterapkan; yang lain tetap bisa.
- Alternatif yang ditunda (Claude mengedit lewat Google Sheets): lihat RENCANA-CLAUDE-SHEETS.md.
