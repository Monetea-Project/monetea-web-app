import { BrowserRouter, Navigate, Route, Routes } from "react-router";
import { LangProvider } from "@/components/i18n/LangProvider";
import { AskHost } from "@/components/AskHost";
import { RenameNotice } from "@/components/RenameNotice";
import { UpdatePopup } from "@/components/UpdatePopup";
import FinancePage from "@/pages/FinancePage";
import HomePage from "@/pages/HomePage";

export function App() {
  return (
    <LangProvider>
      {/* garis miring di akhir BASE_URL dipertahankan: alamat halaman awal harus tetap di dalam cakupan sw.js & manifest */}
      <BrowserRouter basename={import.meta.env.BASE_URL}>
        <Routes>
          {/* halaman utama: pilih / buat / pulihkan vault (langsung ke Dasbor bila vault terakhir sudah terbuka otomatis) */}
          <Route path="/" element={<HomePage />} />
          <Route path="/finance" element={<FinancePage />} />
          {/* panduan lama → sekarang tab Guide di dalam /finance */}
          <Route path="/finance/guide" element={<Navigate to="/finance#guide" replace />} />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
        {/* sambutan sekali setelah update dari Kasbook */}
        <RenameNotice />
        {/* versi baru: desktop dari GitHub Releases, web dari version.json situs */}
        <UpdatePopup />
        {/* pop-up konfirmasi (lib/ask.ts) */}
        <AskHost />
      </BrowserRouter>
    </LangProvider>
  );
}
