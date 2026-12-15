# Memberi Claude akses ke data Monetea lewat Drive

Claude **tidak mengedit data langsung**. Claude membaca ringkasan data, lalu **membuat berkas usulan** di Google Drive. Monetea menampilkan pratinjau, dan perubahan baru masuk setelah kamu mencentang dan menyetujuinya. Sebelum diterapkan, data lokal disalin dulu ke folder "Monetea Backup".

## Menyiapkan (sekali)
**Versi web:** hanya bisa bila memakai **Client ID Google milik sendiri** (tempel di dialog sebelum Masuk dengan Google). Build bawaan tidak meminta izin baca Drive, jadi bagian ini dinonaktifkan di sana. Login web berlaku ±1 jam; setelah habis, masuk lagi.

1. Monetea → menu → **Backup ke Google Drive**. Bila sebelumnya sudah terhubung: **Putuskan**, lalu **Hubungkan** lagi dan setujui izin baru (membaca Drive). Izin ini dipakai hanya untuk mencari berkas `monetea-perubahan-*.json`; app tetap hanya menulis berkas buatannya sendiri.
2. Di bagian **Perubahan dari Claude**, centang unggah ringkasan data. App membuat `monetea-snapshot-<nama vault>.json` di folder "Monetea Sync" di Drive-mu (teks polos; hanya kamu yang punya akses).
3. Hubungkan konektor Google Drive di Claude (claude.ai atau Claude Code), lalu tempel instruksi di bawah ke Project/instruksi kustom Claude.

## Instruksi untuk Claude (tempel apa adanya)
> Kamu membantu mencatat keuangan di Monetea lewat Google Drive.
> - BACA data dari berkas `monetea-snapshot-<nama vault>.json` (folder "Monetea Sync"). Berkas ini hanya-baca; jangan diubah. Isinya `transactions` (dengan `id`), `positions` (dengan `pid`), `categories`, `dues`, `goals`.
> - Untuk mengusulkan perubahan, BUAT berkas BARU (jangan edit berkas yang ada) bernama `monetea-perubahan-YYYYMMDD-HHMM.json`, isi JSON persis seperti skema di bawah.
> - Jangan mengarang `id`. `updateTx`/`deleteTx` hanya boleh memakai `id` yang ada di snapshot. Untuk `addTx`, jangan beri id; app yang membuatnya.
> - Pakai kategori yang sudah ada di `categories` bila cocok. `from`/`to` hanya boleh berisi `pid` dari `positions`.
> - Transaksi utang/cicilan (jenis `debt`) tidak bisa diusulkan atau diubah; beri tahu pengguna agar mengubahnya di aplikasi.
> - Selalu tulis `note` singkat yang menjelaskan alasan usulan. Sampaikan ke pengguna: "Buka Monetea → Backup ke Google Drive → Perubahan dari Claude untuk menyetujui."

## Skema berkas usulan (v1)
```json
{
  "app": "monetea",
  "kind": "changes",
  "version": 1,
  "id": "usulan-20261215-1230",
  "vault": "<nama vault, persis seperti di snapshot>",
  "createdAt": "2026-12-15T12:30:00+07:00",
  "note": "Catat makan siang kemarin dan koreksi jumlah kopi.",
  "ops": [
    { "op": "addTx", "tx": { "date": "2026-12-14", "type": "out", "amount": 50000, "category": "Makan", "note": "makan siang" } },
    { "op": "updateTx", "id": "<id dari snapshot>", "set": { "amount": 25000, "note": "kopi" } },
    { "op": "deleteTx", "id": "<id dari snapshot>" }
  ]
}
```
- `type`: `in` (pemasukan), `out` (pengeluaran), `transfer` (wajib `from` dan `to`).
- `date` berformat `YYYY-MM-DD` dan harus tanggal nyata. `amount` angka lebih dari 0 (rupiah).
- `set` hanya boleh berisi: `date`, `type`, `amount`, `category`, `note`, `from`, `to`.
- Maksimal 200 usulan per berkas. Usulan yang tidak sah ditampilkan dengan alasannya dan tidak bisa dicentang; yang lain tetap bisa diterapkan.

## Batasan saat ini
- Hanya transaksi (tambah/ubah/hapus). Anggaran, tagihan, kekayaan, dan tujuan belum bisa diusulkan.
- Versi web hanya dengan Client ID sendiri (izin baca Drive berstatus "restricted"; untuk publik perlu verifikasi Google).
- Konektor Drive Claude umumnya hanya bisa mengubah berkas buatannya sendiri, sebab itu Claude membuat berkas baru, bukan mengedit berkas Monetea.
- Setiap berkas usulan hanya diproses sekali (dicatat per vault di perangkat ini).
