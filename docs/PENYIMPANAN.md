# Sistematika penyimpanan file Monetea

Dokumen ini menjelaskan di mana Monetea menyimpan data, apa isi tiap file, dan kapan file itu ditulis. Berlaku untuk versi 3.0.2.

## Ringkasnya

- Satu buku keuangan = satu **vault** = satu folder. Semua datanya ada di folder itu.
- Monetea tidak punya server penyimpanan. Data ada di perangkat pengguna dan, bila dihubungkan, di Google Drive milik pengguna sendiri.
- File terpenting adalah `finance.json`. Selama file ini ada, datanya bisa dipulihkan.
- Pengaturan aplikasi dan sambungan Google disimpan **di luar** vault, jadi tidak ikut terbawa saat vault dibackup atau dibagikan.

## 1. Isi vault

Susunannya sama di versi Windows dan versi web, jadi folder yang dibuat di satu versi bisa dibuka di versi lain.

```text
<nama vault>/
├── kasbook.json      penanda bahwa folder ini adalah vault
├── finance.json      semua data keuangan
├── settings.json     pengaturan milik vault ini
├── invoices/         struk dan nota yang diunggah
│   └── 20261224-053000-struk.jpg
└── backups/          salinan harian finance.json
    └── finance-2026-12-24.json
```

`settings.json`, `invoices/`, dan `backups/` baru dibuat saat pertama kali dibutuhkan.

| File | Isi | Kapan ditulis |
| --- | --- | --- |
| `kasbook.json` | `app`, `version`, `id`, `name`, `createdAt` | Saat vault dibuat atau dipulihkan, atau saat folder lama tanpa penanda dibuka |
| `finance.json` | Semua data keuangan (lihat bagian 2) | Setiap data keuangan disimpan |
| `settings.json` | Saran kategori (`catPrefs`), cara hitung utang (`debtMode`), nama panggilan (`nickname`) | Saat pengaturan itu diubah |
| `invoices/` | PDF, PNG, JPG, WEBP, atau GIF, maksimal 10 MB per file | Saat file invoice diunggah |
| `backups/` | Salinan `finance.json`, satu per hari, 14 terakhir | Sebelum penyimpanan pertama hari itu |

Nama `kasbook.json` berasal dari nama lama aplikasi dan sengaja dipertahankan. Kalau diganti, vault lama tidak dikenali lagi.

## 2. Isi `finance.json`

File teks JSON dengan enam daftar:

| Daftar | Isi |
| --- | --- |
| `transactions` | Pemasukan, pengeluaran, utang, dan transfer |
| `balances` | Pos aset dan kewajiban beserta nilainya per bulan |
| `budget` | Baris anggaran per bulan |
| `dues` | Jadwal jatuh tempo cicilan |
| `goals` | Tujuan keuangan |
| `spelling` | Kamus Ejaan |

Pos dikenali lewat `pid`, bukan lewat namanya. Itu sebabnya satu pos bisa punya beberapa baris nilai di bulan yang berbeda.

Invoice di transaksi berisi tautan `https://…` atau rujukan ke file di vault, misalnya `vault:invoices/20261224-053000-struk.jpg`.

## 3. Lokasi vault per versi

| Versi | Lokasi vault |
| --- | --- |
| Windows | Folder yang dipilih pengguna. Usulan awal: `Documents\Monetea\<nama vault>` |
| Web di komputer (Chrome, Edge) | Folder yang dipilih pengguna, diakses dengan izin browser |
| Web di HP, atau browser tanpa akses folder | Di dalam penyimpanan browser (IndexedDB), tampil sebagai `Perangkat ini/<nama vault>` |

> **Penting untuk HP:** menghapus data situs di browser ikut menghapus vault. Monetea meminta browser menjaga datanya, tetapi permintaan itu tidak selalu dikabulkan. Lakukan Push atau backup secara rutin.

## 4. File di luar vault

### Versi Windows: `%APPDATA%\Finance`

| File | Isi |
| --- | --- |
| `config.json` | Daftar vault terakhir (maksimal 12), pilihan buka otomatis, dan sambungan Google Drive |
| `market.json`, `market-watch.json` | Harga pasar terakhir, supaya tetap tampil tanpa internet |
| `logs\update.log` | Catatan pembaruan aplikasi |
| Folder lain | Dibuat Electron, termasuk preferensi tampilan |

> **Jangan bagikan `config.json`.** Bila Google Drive terhubung, isinya termasuk Client secret dan token login dalam bentuk teks biasa.

Nama folder `Finance` juga nama lama yang sengaja dipertahankan.

### Versi web: penyimpanan browser

| Tempat | Isi |
| --- | --- |
| IndexedDB `monetea-web` | Daftar vault terakhir, izin folder, dan info sambungan Google Drive |
| IndexedDB `monetea-vault-files` | Isi vault yang disimpan di perangkat |
| `localStorage` | Tema, bahasa, warna, pilihan diagram, dan harga pasar terakhir |
| `sessionStorage` | Token login Google, berlaku sekitar satu jam |
| Cache Storage | File aplikasi, supaya bisa dibuka tanpa internet |

Preferensi tampilan berlaku per perangkat dan tidak ikut pindah bersama vault.

## 5. Google Drive

```text
Drive pengguna/
└── Monetea/
    ├── Backup/
    │   └── <nama vault>-backup-20261224-0530.zip
    └── Sync/
        ├── <nama vault> Sync/
        │   ├── finance.json
        │   ├── settings.json
        │   └── invoices/
        └── monetea-snapshot-<nama vault>.json   (hanya bila diaktifkan)
```

- **Backup** menyimpan file `.zip`, 14 terakhir per vault. Backup otomatis berjalan paling banyak sekali sehari, setelah ada data yang disimpan.
- **Sync** menyimpan satu salinan terbaru yang ditimpa setiap Push.
- `finance.json` diunggah paling akhir, supaya Push yang terputus tidak dianggap selesai.
- `kasbook.json` dan `backups/` tidak dikirim ke folder Sync.
- Invoice hanya ditambahkan. Menghapusnya di satu perangkat tidak menghapusnya di Drive.

### Cara Sinkronisasi menentukan arah

Monetea membandingkan sidik jari `finance.json` di perangkat dan di Drive dengan catatan sinkron terakhir.

| Yang berubah sejak sinkron terakhir | Hasil |
| --- | --- |
| Belum ada data di Drive | Push |
| Hanya perangkat ini | Push |
| Hanya Drive | Pull |
| Keduanya | Pengguna memilih, datanya tidak digabung |
| Tidak ada | Tidak melakukan apa-apa |

Bila perangkat ini belum punya catatan sinkron tetapi datanya sudah ada di Drive, pengguna juga diminta memilih.

Catatan yang disimpan **selama** sinkronisasi berjalan tidak hilang:

- Saat Push, catatan itu tetap dihitung belum terkirim dan ikut di sinkronisasi berikutnya.
- Saat Pull atau pemulihan backup, prosesnya dibatalkan dengan pesan, tanpa menimpa apa pun. Ulangi sekali lagi.

Perubahan yang hanya terjadi di `settings.json` atau `invoices/` tidak terdeteksi oleh Sinkronisasi. Tekan Push untuk mengirimnya.

### Usulan dari Claude

Claude menulis file `monetea-perubahan-<waktu>.json`, dan Monetea baru mengubah `finance.json` setelah pengguna menyetujuinya. Formatnya ada di [CLAUDE-PERUBAHAN.md](CLAUDE-PERUBAHAN.md).

## 6. Alur saat menyimpan data keuangan

Penyimpanan otomatis berjalan 0,5 detik setelah perubahan terakhir. Kalau aplikasi ditutup, disembunyikan, atau vault diganti sebelum itu, perubahan langsung disimpan saat itu juga. Di versi web, browser bisa bertanya dulu bila penyimpanan belum selesai.

1. Monetea memeriksa apakah `finance.json` berubah sejak halaman dimuat. Kalau berubah, penyimpanan ditolak supaya data terbaru tidak tertimpa.
2. Kalau ini penyimpanan pertama hari itu, file yang lama disalin ke `backups/`.
3. Data dirapikan dan diperiksa, lalu `finance.json` ditulis ulang seluruhnya. Di versi Windows, data ditulis dulu ke `finance.json.tmp`, lalu berkas itu diganti namanya, supaya listrik mati di tengah penulisan tidak merusak data. Kalau `finance.json.tmp` tertinggal, berkas itu aman dihapus.
4. Kalau Google Drive terhubung dan belum ada backup hari itu, backup `.zip` diunggah di latar belakang. Di versi web, ini hanya berjalan selama login Google masih aktif.

Tanggal pada nama file dan batas "hari" memakai waktu UTC. Di WIB, hari baru dimulai pukul 07.00.

## 7. Backup dan pemulihan

| Jenis | Lokasi | Isi | Jumlah |
| --- | --- | --- | --- |
| Salinan harian | `<vault>/backups/` | `finance.json` saja | 14 terakhir |
| Backup `.zip` yang diunduh dari riwayat Google Drive | Tempat unduhan pengguna | Penanda, data, pengaturan, dan invoice | Tidak dibatasi |
| Backup Google Drive | `Monetea/Backup/` | Penanda, data, pengaturan, dan invoice | 14 terakhir per vault |

- Isi `backups/` tidak ikut masuk ke `.zip`.
- Memulihkan `.zip` dari halaman utama membuat **vault baru**. Vault lama tidak ditimpa.
- Memulihkan dari riwayat Google Drive, dan juga Pull, **menimpa vault yang sedang dibuka**. Data sebelumnya dibackup dulu ke `Monetea/Backup`.
- Untuk memakai salinan harian (hanya untuk vault berupa folder, bukan yang tersimpan di browser HP): tutup Monetea, salin file dari `backups/` ke folder vault, lalu beri nama `finance.json`. Simpan dulu `finance.json` yang lama di tempat lain.

## 8. Folder proyek (untuk pengembang)

| Folder | Isi | Masuk Git |
| --- | --- | --- |
| `src/` | Antarmuka dan logika hitungan. `src/web/` khusus versi web | Ya |
| `server/` | Penyimpanan versi Windows, Google Drive, dan ekspor | Ya |
| `electron/` | Jendela aplikasi Windows dan pembaruan otomatis | Ya, kecuali `electron/dist/` |
| `public/` | Gambar dan file statis | Ya |
| `scripts/` | Tes, gambar panduan, dan skrip rilis | Ya |
| `docs/` | Dokumentasi | Ya |
| `dist/`, `dist-web/` | Hasil build | Tidak |
| `release/<versi>/` | Installer Windows | Tidak |
| `data/*.json`, `.monetea/` | Data dan konfigurasi saat mode pengembangan | Tidak, karena bisa berisi data pribadi |

Kode utamanya: `server/vault.ts` (vault Windows), `src/web/api.ts` dan `src/web/idbfs.ts` (vault web), `server/gdrive.ts` dan `src/web/gdrive.ts` (Google Drive), `src/lib/sync.ts` (arah sinkronisasi), serta `server/finance-clean.ts` (pemeriksaan data sebelum ditulis).

## 9. Yang jangan diubah

- Nama `kasbook.json`, `finance.json`, dan folder `%APPDATA%\Finance`.
- `appId` `local.finance.app`, supaya pembaruan tidak terpasang ganda.
- Nama folder vault setelah dipakai sinkron. Versi Windows memakai nama folder untuk mencari `<nama vault> Sync`, jadi mengganti namanya bisa membuat folder baru di Drive.
- Isi `finance.json` secara manual saat Monetea terbuka.

Latar belakang nama lama ada di [REBRANDING.md](REBRANDING.md).
