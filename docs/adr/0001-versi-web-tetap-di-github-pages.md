# Versi web tetap di alamat GitHub Pages

Versi web tetap di `https://monetea-project.github.io/monetea-web-app/`, walau Landing sudah pindah ke Cloudflare Pages.
Di HP, vault disimpan di IndexedDB, dan browser mengikat penyimpanan itu ke alamat situs. Kalau alamatnya berganti,
pengguna membuka aplikasi yang kosong dan datanya tertinggal di alamat lama. Client ID Google juga terikat ke alamat ini.

## Diganti pada 25 Desember 2026

Versi web pindah ke `https://bdc-monetea-app.ayubigroup.asia/` (Cloudflare Pages, proyek `monetea-app`, terbit dengan `npm run deploy:cf`).
Alamat GitHub Pages tetap hidup, isinya pemberitahuan pindah dan tombol unduh backup untuk vault yang tertinggal
(`src/pages/MovedPage.tsx`, aktif lewat `VITE_PINDAH_KE`). Alamat baru harus terdaftar di Authorized JavaScript origins Client ID Google.

## Diganti lagi pada 26 Desember 2026

Versi web pindah ke `https://monetea-app.ayubigroup.asia/`, tetap di proyek Cloudflare Pages `monetea-app`. `bdc-monetea-app.ayubigroup.asia`
menerima hasil build yang sama, tetapi `src/main.tsx` menampilkan halaman pindah di sana. Domain itu jangan dilepas: vault pengguna masih tersimpan di alamatnya.
