import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import "@fontsource/google-sans/400.css";
import "@fontsource/google-sans/500.css";
import "@fontsource/google-sans/600.css";
import "@fontsource/google-sans/700.css";
import "@fontsource/playfair-display/latin-600.css"; // judul utama (h1), sama dengan halaman landing
import "./styles/globals.css";
import "./lib/accent"; // pasang warna aksen tersimpan sebelum render
import "./lib/signal-color"; // warna naik/turun (Lembut/Tegas) sebelum render
import "./lib/motion"; // setelan animasi (data-motion di <html>) sebelum render
import "./lib/smoothScroll"; // guliran halus (Lenis)
import "./lib/autoLayout"; // bagian yang memanjang/memendek/bergeser setelah klik

// Saran bawaan browser tidak bisa ikut tema, jadi dimatikan di semua isian (lihat finance/NoteField)
document.addEventListener("focusin", (e) => { if (e.target instanceof HTMLInputElement) e.target.autocomplete = "off"; });

// Versi web (`vite --mode web`): pasang pengganti server lokal dulu, baru muat aplikasi (vault-api membaca window.monetea saat dimuat)
if (import.meta.env.MODE === "web") await import("./web/boot");
// Alamat lama: hanya pemberitahuan pindah + unduh data lama (lihat pages/MovedPage.tsx)
// GitHub Pages lewat VITE_PINDAH_KE; bdc-monetea-app memakai hasil build yang sama dengan alamat baru, jadi dikenali dari namanya
const movedTo = location.hostname === "bdc-monetea-app.ayubigroup.asia" ? "https://monetea-app.ayubigroup.asia/" : (import.meta.env.VITE_PINDAH_KE as string | undefined);
const App = movedTo ? await loadMoved(movedTo) : (await import("./App")).App;

async function loadMoved(to: string) {
  document.getElementById("splash")?.click(); // layar pembuka dilewati
  const [{ default: MovedPage }, { LangProvider }] = await Promise.all([import("./pages/MovedPage"), import("./components/i18n/LangProvider")]);
  return () => <LangProvider><MovedPage to={to} /></LangProvider>;
}

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
