import { useSyncExternalStore } from "react";

/** Jenis diagram pemasukan/pengeluaran di dashboard (dipilih di Pengaturan → Diagram). Preferensi tampilan per perangkat (localStorage). */
export type ChartStyle = "line" | "area" | "candle";
export const CHART_STYLES: ChartStyle[] = ["line", "area", "candle"];
const KEY = "finance-chart-style";
const DEFAULT: ChartStyle = "candle";

const read = (): ChartStyle => {
  try { const v = localStorage.getItem(KEY); return CHART_STYLES.includes(v as ChartStyle) ? (v as ChartStyle) : DEFAULT; } catch { return DEFAULT; }
};
let state = read();
const listeners = new Set<() => void>();
const subscribe = (cb: () => void) => { listeners.add(cb); return () => listeners.delete(cb); };

export function setChartStyle(v: ChartStyle) {
  state = v;
  try { localStorage.setItem(KEY, v); } catch { /* penyimpanan tidak tersedia */ }
  listeners.forEach((l) => l());
}

export function useChartStyle(): [ChartStyle, (v: ChartStyle) => void] {
  return [useSyncExternalStore(subscribe, () => state, () => DEFAULT), setChartStyle];
}
