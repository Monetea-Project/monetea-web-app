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

/** HITUNGAN diagram dashboard (Pengaturan → Diagram):
 *  · "period" — seperti semula: 3/6/12 bulan → satu titik per BULAN, 3/5/10 tahun → per TAHUN.
 *  · "daily"  — rinci: 3/6/12 bulan → satu titik per HARI, 3/5/10 tahun → per MINGGU; sumbu tegak menempel ke puncak data. */
export type ChartGrain = "period" | "daily";
export const CHART_GRAINS: ChartGrain[] = ["period", "daily"];
const GRAIN_KEY = "finance-chart-grain";
const GRAIN_DEFAULT: ChartGrain = "period";
const readGrain = (): ChartGrain => {
  try { const v = localStorage.getItem(GRAIN_KEY); return CHART_GRAINS.includes(v as ChartGrain) ? (v as ChartGrain) : GRAIN_DEFAULT; } catch { return GRAIN_DEFAULT; }
};
let grain = readGrain();
const grainListeners = new Set<() => void>();
const subscribeGrain = (cb: () => void) => { grainListeners.add(cb); return () => grainListeners.delete(cb); };

export function setChartGrain(v: ChartGrain) {
  grain = v;
  try { localStorage.setItem(GRAIN_KEY, v); } catch { /* penyimpanan tidak tersedia */ }
  grainListeners.forEach((l) => l());
}

export function useChartGrain(): [ChartGrain, (v: ChartGrain) => void] {
  return [useSyncExternalStore(subscribeGrain, () => grain, () => GRAIN_DEFAULT), setChartGrain];
}

/** GRADASI di bawah garis pada diagram GARIS dashboard (Pengaturan → Diagram). Diagram Area selalu bergradasi. */
const SHADE_KEY = "finance-chart-shade";
const readShade = (): boolean => {
  try { return localStorage.getItem(SHADE_KEY) !== "0"; } catch { return true; }
};
let shade = readShade();
const shadeListeners = new Set<() => void>();
const subscribeShade = (cb: () => void) => { shadeListeners.add(cb); return () => shadeListeners.delete(cb); };

export function setChartShade(v: boolean) {
  shade = v;
  try { localStorage.setItem(SHADE_KEY, v ? "1" : "0"); } catch { /* penyimpanan tidak tersedia */ }
  shadeListeners.forEach((l) => l());
}

export function useChartShade(): [boolean, (v: boolean) => void] {
  return [useSyncExternalStore(subscribeShade, () => shade, () => true), setChartShade];
}
