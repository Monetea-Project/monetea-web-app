import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import "@fontsource/google-sans/400.css";
import "@fontsource/google-sans/500.css";
import "@fontsource/google-sans/600.css";
import "@fontsource/google-sans/700.css";
import "./styles/globals.css";
import "./lib/accent"; // pasang warna aksen tersimpan sebelum render
import "./lib/signal-color"; // warna naik/turun (Lembut/Tegas) sebelum render
import "./lib/motion"; // setelan animasi (data-motion di <html>) sebelum render
import { App } from "./App";

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
