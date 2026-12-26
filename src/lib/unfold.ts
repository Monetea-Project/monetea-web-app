import { flushSync } from "react-dom";
import { claim, motionReduced, moveFrom, rise, SPRING, spotsOf } from "./stagger";

export { SPRING };

/** Gerak buka-tutup yang dipakai bersama: pop-up, grup baris, dan kartu yang membesar jadi layar penuh (HP). */
export const EASE = "cubic-bezier(0.2, 0, 0, 1)";
export const isPhone = () => window.matchMedia("(max-width: 767px)").matches;

const near = (r: DOMRect) => r.bottom > -200 && r.top < window.innerHeight + 200;

/** Semua elemen yang letaknya bisa berubah bila isi di sekitar `anchor` bertambah atau berkurang. */
function around(anchor: Element) {
  const els: Element[] = [];
  for (let p: Element | null = anchor; p && p.parentElement && !p.matches("main, aside, [role=dialog], body"); p = p.parentElement) {
    for (const s of p.parentElement.children) if (s !== p) els.push(s);
  }
  return els;
}

function shift(anchor: Element, update: () => void) {
  claim();
  const before = new Map(around(anchor).map((el) => [el, el.getBoundingClientRect()]));
  flushSync(update);
  if (!anchor.isConnected) return;
  let n = 0;
  // baca semua letak dulu, baru jalankan animasinya, supaya tata letak dihitung sekali saja
  const after = around(anchor).map((el) => [el, el.getBoundingClientRect()] as const);
  for (const [el, to] of after) {
    const from = before.get(el);
    if (!to.height || !near(to)) continue;
    if (!from?.height) {
      el.animate([{ opacity: 0, transform: "translateY(-14px)" }, { opacity: 1, transform: "none" }], { duration: 380, delay: Math.min(n++, 8) * 35, easing: SPRING, fill: "backwards" });
    } else if (Math.abs(from.top - to.top) > 0.5) {
      el.animate([{ transform: `translateY(${from.top - to.top}px)` }, { transform: "none" }], { duration: 380, easing: SPRING });
    }
  }
}

/** Buka/tutup isi di bawah `anchor`: yang baru muncul berurutan, yang di bawahnya bergeser. `leaving` = isi yang akan hilang. */
export function unfold(anchor: Element | null, update: () => void, leaving: Element[] = []) {
  if (!anchor || motionReduced()) return update();
  const out = leaving.filter((el) => near(el.getBoundingClientRect()));
  if (!out.length) return shift(anchor, update);
  const runs = out.map((el) => el.animate([{ opacity: 1, transform: "none" }, { opacity: 0, transform: "translateY(-8px)" }], { duration: 120, easing: "ease-out", fill: "forwards" }));
  void Promise.allSettled(runs.map((a) => a.finished)).then(() => {
    shift(anchor, update);
    runs.forEach((a) => a.cancel());
  });
}

/** Buka/tutup baris tabel di bawah baris tempat `el` berada; `rows` = penanda baris isinya. */
export function unfoldRows(el: Element, update: () => void, rows = "[data-child]") {
  const tr = el.closest("tr");
  const leaving: Element[] = [];
  for (let s = tr?.nextElementSibling; s?.matches(rows); s = s.nextElementSibling) leaving.push(s);
  unfold(tr, update, leaving);
}

type Offset = { x: number; y: number };
const homes = new WeakMap<Element, Offset[]>();
const shares = (card: Element) => [...card.querySelectorAll<HTMLElement>("[data-share]")];
/** Titik acuan elemen bersama: kiri atas, atau kanan atas untuk angka rata kanan. */
const spot = (el: HTMLElement): Offset => {
  const r = el.getBoundingClientRect();
  return { x: el.dataset.share === "end" ? r.right : r.left, y: r.top };
};
const inset = (r: DOMRect) => `inset(${r.top}px ${window.innerWidth - r.right}px ${window.innerHeight - r.bottom}px ${r.left}px round 12px)`;

/**
 * Shared animation (HP): kartu [data-card] membesar dari tempatnya sampai memenuhi layar, lalu mengecil kembali.
 * Elemen [data-share] (nama, jumlah) berpindah ke letak barunya; isi lain muncul berurutan. Tempat kartu dijaga [data-hold].
 */
export function toggleCard(el: Element, open: boolean, update: () => void) {
  const card = el.closest<HTMLElement>("[data-card]");
  if (!card || !isPhone()) return update();
  if (card.dataset.busy) return;
  claim();
  const rest = () => [...card.children].filter((c) => !c.matches("[data-share]") && (c as HTMLElement).offsetHeight > 0);
  const refocus = () => card.querySelector<HTMLElement>("[aria-expanded]")?.focus({ preventScroll: true });

  if (!open) {
    const from = card.getBoundingClientRect();
    const old = shares(card).map(spot);
    homes.set(card, old.map((s) => ({ x: s.x - from.left, y: s.y - from.top })));
    flushSync(update);
    const hold = card.nextElementSibling;
    if (hold instanceof HTMLElement && hold.matches("[data-hold]")) hold.style.height = `${from.height}px`;
    card.scrollTop = 0;
    card.querySelector<HTMLElement>("[data-back]")?.focus({ preventScroll: true });
    if (motionReduced()) return;
    const now = shares(card).map(spot);
    card.animate([{ clipPath: inset(from) }, { clipPath: "inset(0px 0px 0px 0px round 0px)" }], { duration: 380, easing: EASE });
    shares(card).forEach((s, i) => old[i] && s.animate([{ transform: `translate(${old[i].x - now[i].x}px, ${old[i].y - now[i].y}px)` }, { transform: "none" }], { duration: 460, easing: SPRING }));
    rest().forEach((c, i) => c.animate([{ opacity: 0, transform: "translateY(16px)" }, { opacity: 1, transform: "none" }], { duration: 380, delay: 90 + Math.min(i, 9) * 30, easing: SPRING, fill: "backwards" }));
    return;
  }

  const hold = card.nextElementSibling;
  if (motionReduced() || !hold?.matches("[data-hold]")) { flushSync(update); refocus(); return; }
  card.dataset.busy = "1";
  const to = hold.getBoundingClientRect();
  const home = homes.get(card) ?? [];
  const end = { duration: 300, easing: EASE, fill: "forwards" as const };
  const now = shares(card).map(spot);
  const runs = [
    card.animate([{ clipPath: "inset(0px 0px 0px 0px round 0px)" }, { clipPath: inset(to) }], end),
    ...shares(card).flatMap((s, i) => (home[i] ? [s.animate([{ transform: "none" }, { transform: `translate(${to.left + home[i].x - now[i].x}px, ${to.top + home[i].y - now[i].y}px)` }], end)] : [])),
    ...rest().map((c) => c.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 140, easing: "ease-out", fill: "forwards" })),
  ];
  void Promise.allSettled(runs.map((a) => a.finished)).then(() => {
    flushSync(update);
    runs.forEach((a) => a.cancel());
    delete card.dataset.busy;
    if (card.isConnected) refocus();
  });
}

/** Tambah/hapus baris tabel: baris baru muncul, baris yang dihapus memudar, sisanya (dan isi di bawah tabelnya) bergeser. */
export function changeRows<T>(update: () => T): T {
  if (motionReduced()) return update();
  claim();
  const tables = () => [...document.querySelectorAll<HTMLTableElement>("main table, [role=dialog] table")].filter((t) => t.offsetHeight);
  const rowsOf = (t: Element) => [...t.querySelectorAll<HTMLElement>("tbody > tr")].filter((r) => r.offsetHeight);
  const parents = (el: Element) => { const p: Element[] = []; for (let x = el.parentElement; x; x = x.parentElement) p.push(x); return p; };
  const spots = new Map<Element, DOMRect>();
  const note = (el: Element) => { if (!spots.has(el)) spots.set(el, el.getBoundingClientRect()); };
  const old = tables().map((t) => {
    const rows = rowsOf(t);
    [...around(t), ...rows].forEach(note);
    return { t, rows, up: parents(t), cells: rows.map((r) => [...r.children].map((c) => c.getBoundingClientRect().width)) };
  });
  let out!: T;
  flushSync(() => { out = update(); });

  const moving = new Set<Element>();
  for (const { t, rows, up, cells } of old) {
    const gone = rows.filter((r) => !r.isConnected);
    const now = t.isConnected ? rowsOf(t) : [];
    if (!gone.length && now.length === rows.length) continue;
    const anchor = t.isConnected ? t : up.find((p) => p.isConnected);
    if (anchor) [...now, ...around(anchor)].forEach((el) => moving.add(el));
    if (gone.length <= 12) gone.forEach((r) => ghost(r, t, spots.get(r)!, cells[rows.indexOf(r)], up));
  }
  // tabel yang baru ada (sebelumnya kosong)
  for (const t of tables()) if (!old.some((o) => o.t === t)) [...rowsOf(t), ...around(t)].forEach((el) => moving.add(el));

  const now = [...moving].map((el) => [el, el.getBoundingClientRect()] as const);
  let n = 0;
  for (const [el, to] of now) {
    const from = spots.get(el);
    if (!to.height || !near(to)) continue;
    if (!from?.height) el.animate([{ opacity: 0, transform: "translateY(-12px)" }, { opacity: 1, transform: "none" }], { duration: 320, delay: 60 + Math.min(n++, 8) * 35, easing: EASE, fill: "backwards" });
    else if (Math.abs(from.top - to.top) > 0.5) el.animate([{ transform: `translateY(${from.top - to.top}px)` }, { transform: "none" }], { duration: 420, easing: SPRING });
  }
  return out;
}

/** Baris yang baru dilepas React ditampilkan sebentar di tempat lamanya sambil memudar; dipotong sebatas wadah gulirnya. */
function ghost(row: HTMLElement, table: HTMLTableElement, at: DOMRect, widths: number[], up: Element[]) {
  const host = up.find((p) => p.isConnected && p.matches(".overflow-x-auto, main, [role=dialog]"));
  if (!host || !near(at)) return;
  const h = host.getBoundingClientRect(), m = (host.closest("main") ?? host).getBoundingClientRect();
  const left = Math.max(h.left, m.left), right = Math.min(h.right, m.right);
  const clip = document.createElement("div");
  clip.setAttribute("aria-hidden", "true");
  clip.inert = true;
  // di dalam dialog, bayangannya harus di atas dialog itu
  Object.assign(clip.style, { position: "fixed", left: `${left}px`, width: `${right - left}px`, top: `${m.top}px`, height: `${m.height}px`, overflow: "hidden", pointerEvents: "none", zIndex: host.closest("[role=dialog]") ? "91" : "4" });
  const t = table.cloneNode(false) as HTMLElement, body = document.createElement("tbody");
  Object.assign(t.style, { position: "absolute", left: `${at.left - left}px`, top: `${at.top - m.top}px`, width: `${at.width}px`, minWidth: "0", margin: "0" });
  [...row.children].forEach((c, i) => { if (widths[i]) Object.assign((c as HTMLElement).style, { width: `${widths[i]}px`, minWidth: `${widths[i]}px`, boxSizing: "border-box" }); });
  body.append(row);
  t.append(body);
  clip.append(t);
  document.body.append(clip);
  void row.animate([{ opacity: 1, transform: "none" }, { opacity: 0, transform: "translateX(-24px)" }], { duration: 220, easing: "ease-out", fill: "forwards" }).finished.catch(() => {}).then(() => clip.remove());
}

/** Isian form menurut namanya: isian yang sama bisa jadi elemen lain setelah jenis transaksi berganti. */
function fieldsOf(form: Element) {
  const fields = new Map<string, HTMLElement>();
  const add = (key: string, el: HTMLElement | null | undefined) => { if (el?.offsetHeight && !el.parentElement?.closest("details")) fields.set(key, el); };
  form.querySelectorAll<HTMLLabelElement>("label[for]").forEach((l) => add(l.htmlFor, l.parentElement));
  form.querySelectorAll<HTMLElement>("label:not([for])").forEach((l, i) => add(`check-${i}`, l));
  form.querySelectorAll<HTMLElement>("details").forEach((d) => add(`details-${d.querySelector("summary")?.textContent}`, d));
  add("choice", form.querySelector("[role=radiogroup]")?.parentElement);
  add("submit", form.querySelector<HTMLElement>("[type=submit]"));
  add("missing", form.querySelector<HTMLElement>("[data-missing]"));
  return fields;
}

/** Ganti susunan form: isian yang tetap ada meluncur ke letak barunya, yang baru memudar masuk. */
export function shiftFields(form: Element | null, update: () => void) {
  if (!form || motionReduced()) return update();
  claim(form);
  const spots = () => {
    const at = form.getBoundingClientRect();
    return new Map([...fieldsOf(form)].map(([key, el]) => { const r = el.getBoundingClientRect(); return [key, { el, x: r.left - at.left, y: r.top - at.top }] as const; }));
  };
  const before = spots();
  before.forEach(({ el }) => el.getAnimations().forEach((a) => a.cancel()));
  flushSync(update);
  for (const [key, to] of spots()) {
    const from = before.get(key);
    if (!from) to.el.animate([{ opacity: 0, transform: "translateY(8px)" }, { opacity: 1, transform: "none" }], { duration: 260, delay: 90, easing: EASE, fill: "backwards" });
    else if (from.x !== to.x || from.y !== to.y) to.el.animate([{ transform: `translate(${from.x - to.x}px, ${from.y - to.y}px)` }, { transform: "none" }], { duration: 420, easing: SPRING });
  }
}

/** Bagian terkecil halaman yang bergerak sendiri-sendiri: baris tabel, tulisan, tombol, grafik, atau blok pendek. Form isian dan judul halaman tetap diam. */
function pieces(el: Element): Element[] {
  if (!(el instanceof HTMLElement) || !el.offsetHeight || el.matches("h1, form, :has(> form)")) return [];
  const r = el.getBoundingClientRect();
  if (r.bottom <= 0 || r.top >= window.innerHeight) return [];
  if (el instanceof HTMLTableElement) return [...el.rows];
  const whole = !el.childElementCount || el.matches("p, h2, h3, li, button, summary, :has(> svg)") || (r.height <= 64 && !el.querySelector("h1"));
  return whole ? [el] : [...el.children].flatMap(pieces);
}
let waiting = false;
const monthIn = () => { const page = document.querySelector("main article"); if (page) rise(pieces(page), 24, 16); };
/** HP: kalendernya menutupi halaman, jadi gerakan ganti bulan baru diputar setelah kalender ditutup. */
export const calendarClosed = () => { if (waiting) monthIn(); waiting = false; };

/** Ganti tanggal/bulan di sidebar kiri: bagian di bawah kalender bergeser, tanggal (bila bulannya ganti) dan transaksinya muncul berurutan. `page` = isi halamannya ikut muncul berurutan. */
export function shiftDay(update: () => void, page = false) {
  const cal = document.querySelector<HTMLElement>("[data-calendar]");
  const side = cal?.closest("aside");
  if (!cal || !side || motionReduced()) return update();
  claim();
  const parts = () => spotsOf([...side.querySelectorAll<HTMLElement>("section")]);
  const before = parts(), { calendar: month, day } = cal.dataset;
  flushSync(update);
  moveFrom(before, parts());
  if (cal.dataset.calendar !== month) {
    rise([...cal.querySelectorAll("[data-days] button")], 9, 31);
    if (page && isPhone()) waiting = true;
    else if (page) monthIn();
  }
  if (cal.dataset.day !== day) rise([...side.querySelectorAll("[data-day-rows] > *")], 45);
}

let morphing = false;
export const isMorphing = () => morphing;

/** Kartu → bulatan → kartu, seperti penanda navigasi. Titik bulatannya = tengah bagian kartu yang terlihat; perjalanannya di globals.css (doc-orb). */
function orb(from: DOMRect, to: DOMRect) {
  const r = 22;
  const dot = (b: DOMRect) => {
    const y = ((Math.max(b.top, 0) + Math.min(b.bottom, window.innerHeight)) / 2 - b.top) / b.height * 100;
    return `inset(calc(${y}% - ${r}px) calc(50% - ${r}px) calc(${100 - y}% - ${r}px) round ${r}px)`;
  };
  const card = "inset(0% 0% 0% round 16px)", brass = "var(--color-brass)", chrome = "var(--color-chrome)";
  return document.documentElement.animate([
    { clipPath: card, backgroundColor: chrome, easing: EASE },
    { clipPath: dot(from), backgroundColor: brass, offset: 0.34 },
    { clipPath: dot(to), backgroundColor: brass, offset: 0.68, easing: EASE },
    { clipPath: card, backgroundColor: chrome },
  ], { duration: 900, fill: "both", pseudoElement: "::view-transition-image-pair(doc-orb)" });
}

/**
 * Morph antarhalaman (layar lebar): `from` berubah menjadi elemen yang dikembalikan `update` di halaman baru.
 * Browser tanpa View Transitions, HP, dan "kurangi animasi" langsung berpindah.
 */
export function morph(kind: "shot" | "title" | "orb", from: HTMLElement | null | undefined, update: () => Promise<HTMLElement | null | undefined>) {
  if (!from || isPhone() || motionReduced() || !document.startViewTransition) return void update();
  const name = `doc-${kind}`;
  const start = from.getBoundingClientRect();
  let to: HTMLElement | null | undefined, ball: Animation | undefined;
  claim();
  morphing = true;
  document.documentElement.dataset.morph = "";
  from.style.viewTransitionName = name;
  const vt = document.startViewTransition(async () => {
    to = await update();
    from.style.viewTransitionName = "";
    if (to) to.style.viewTransitionName = name;
  });
  vt.ready.then(() => { if (kind === "orb" && to) ball = orb(start, to.getBoundingClientRect()); }).catch(() => {}); // dilewati browser (mis. tab tersembunyi): halamannya tetap berpindah
  void vt.finished.catch(() => {}).then(() => {
    morphing = false;
    ball?.cancel(); // kalau tidak, ia ikut menempel di perpindahan berikutnya
    delete document.documentElement.dataset.morph;
    if (to) to.style.viewTransitionName = "";
  });
}
