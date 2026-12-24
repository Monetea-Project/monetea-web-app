# Versi web tetap di alamat GitHub Pages

Versi web tetap di `https://monetea-project.github.io/monetea-web-app/`, walau Landing sudah pindah ke Cloudflare Pages.
Di HP, vault disimpan di IndexedDB, dan browser mengikat penyimpanan itu ke alamat situs. Kalau alamatnya berganti,
pengguna membuka aplikasi yang kosong dan datanya tertinggal di alamat lama. Client ID Google juga terikat ke alamat ini.

Pindah alamat baru boleh dilakukan bila ada alur pemindahan vault dari alamat lama, dan alamat lama tetap hidup selama itu.
