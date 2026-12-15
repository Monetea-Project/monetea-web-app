import type { CSSProperties, ReactNode } from "react";
import { useLang } from "@/components/i18n/lang-context";
import { InfoNote } from "@/components/finance/InfoNote";
import { shiftYm } from "@/lib/finance";
import { ymDiff, type GoalRow } from "@/lib/finance-goals";
import { LANG_HTML } from "@/lib/i18n";

// Grafik di tab TUJUAN KEUANGAN (di atas tabel), semuanya diturunkan dari planGoals + avgSurplus:
//  1. TIMELINE   — tiap tujuan aktif = satu baris; GARIS DETAK dari bulan mulai diisi (setelah tujuan di atasnya terpenuhi)
//                  sampai perkiraan tercapai; garis tegak = tenggat. Tempo: sedang diisi cepat, antre pelan;
//                  meleset = merah tak teratur, berhenti (surplus ≤ 0) = merah datar. Animasi ikut Pengaturan → Animasi.
//  2. PROYEKSI   — kas bebas sekarang + rata-rata surplus × bulan; garis putus-putus datar = total kumulatif tujuan #1, #1+#2, …
//                  titik potong = bulan tujuan itu tercapai.
//  3. SURPLUS    — riwayat pemasukan − pengeluaran per bulan (dasar perkiraan) + garis rata-rata.

type Props = {
  money: (n: number) => string;
  monthLabel: (ym: string) => string;
  thisMonth: string;
  /** tujuan AKTIF, urut prioritas */
  rows: GoalRow[];
  kas: number;
  surplus: { avg: number; months: string[]; values: number[] };
};

/** Batas cakrawala grafik (bulan dari sekarang); perkiraan yang lebih jauh digambar menembus tepi kanan. */
const MAX_H = 60;
const MIN_H = 6;

const TONE: Record<GoalRow["status"], string> = {
  covered: "text-olive",
  ontrack: "text-olive",
  off: "text-red-800",
  open: "text-umber",
  done: "text-ink",
};

function useL() {
  const { lang } = useLang();
  const loc = LANG_HTML[lang] === "en" ? "en-GB" : LANG_HTML[lang];
  return {
    L: (v: { en: string; id: string }) => (lang === "id" ? v.id : v.en),
    compact: new Intl.NumberFormat(loc, { notation: "compact", maximumFractionDigits: 1 }),
  };
}

function ChartCard({ title, sub, children, className = "" }: { title: string; sub: string; children: ReactNode; className?: string }) {
  return (
    <figure className={`border border-fog p-4 ${className}`}>
      <figcaption className="mb-3">
        <p className="text-sm font-semibold text-ink">{title}</p>
        <p className="mt-0.5 text-xs leading-relaxed text-umber">{sub}</p>
      </figcaption>
      {children}
    </figure>
  );
}

export function GoalsCharts({ money, monthLabel, thisMonth, rows, kas, surplus }: Props) {
  const { L } = useL();

  // cakrawala bersama grafik 1 & 2: sampai perkiraan/tenggat terjauh (+1 bulan ruang), min 6, maks 60 bulan
  const far = rows.reduce((m, r) => Math.max(m, r.eta ? ymDiff(thisMonth, r.eta) : 0, r.goal.target ? ymDiff(thisMonth, r.goal.target) : 0), 0);
  const horizon = Math.min(MAX_H, Math.max(MIN_H, far + 1));

  return (
    <div className="mb-6 grid gap-4 lg:grid-cols-2">
        <ChartCard
          className="lg:col-span-2"
          title={L({ en: "Goal Timeline Chart", id: "Grafik Timeline Tujuan" })}
          sub={L({
            en: "Each heartbeat line runs from when a goal starts being funded (after the goals above it are met) to its estimated completion. The goal being funded now beats fastest; a red line goes irregular when it misses its deadline and flat when savings stop. The vertical mark is the deadline.",
            id: "Garis detak = rentang waktu mengumpulkan dana, mulai setelah tujuan di atasnya terpenuhi sampai perkiraan tercapai. Tujuan yang sedang diisi berdetak paling cepat; merah tak teratur = meleset dari tenggat, merah datar = berhenti karena tidak ada surplus. Garis tegak = tenggat.",
          })}
        >
          <Timeline rows={rows} thisMonth={thisMonth} horizon={horizon} monthLabel={monthLabel} />
        </ChartCard>
        <ChartCard
          title={L({ en: "Savings Projection Chart", id: "Grafik Proyeksi Tabungan" })}
          sub={L({
            en: "Free cash today plus the average monthly surplus. Dashed lines = total needed up to that goal; where the line crosses one, that goal is reached.",
            id: "Kas bebas sekarang + rata-rata surplus tiap bulan. Garis putus-putus = total dana sampai tujuan itu; titik potong = bulan tujuan tercapai.",
          })}
        >
          <Projection rows={rows} kas={kas} avg={surplus.avg} thisMonth={thisMonth} horizon={horizon} money={money} monthLabel={monthLabel} />
        </ChartCard>
        <ChartCard
          title={L({ en: "Surplus History Chart", id: "Grafik Riwayat Surplus" })}
          sub={L({
            en: "Income − expenses per month. The dashed line is the average the estimates above are based on.",
            id: "Pemasukan − pengeluaran per bulan. Garis putus-putus = rata-rata yang dipakai untuk perkiraan di atas.",
          })}
        >
          <SurplusBars surplus={surplus} money={money} monthLabel={monthLabel} />
        </ChartCard>
    </div>
  );
}

/** Label sumbu bulan: ±6 label merata di sepanjang cakrawala. */
const axisTicks = (horizon: number) => {
  const step = Math.max(1, Math.ceil(horizon / 6));
  const out: number[] = [];
  for (let k = 0; k <= horizon; k += step) out.push(k);
  return out;
};

/* ── GARIS DETAK ──
   Satu ketukan EKG (48×24 px) diulang mendatar sebagai mask, warnanya currentColor; .ecg-live menggesernya ke kiri (globals.css).
   · normal    — tujuan yang sedang diisi (tempo cepat) / antre di belakangnya (tempo pelan)
   · irregular — meleset dari tenggat: detak tak teratur
   · flat      — berhenti: rata-rata surplus ≤ 0, tidak ada dana yang masuk */
type EcgKind = "normal" | "irregular" | "flat";
const ECG_PATH: Record<EcgKind, { w: number; d: string }> = {
  normal: { w: 48, d: "M0 12H14Q16.5 8.5 19 12H22L24 14L27 2L30 21L32 12H36Q39.5 7.5 43 12H48" },
  irregular: { w: 96, d: "M0 12H8L10 14L13 3L16 20L18 12H30Q32 10 34 12H56L58 13L60 7L62 16L64 12H70L72 14L75 1L78 22L80 12H96" },
  flat: { w: 48, d: "M0 12H48" },
};
const ecgMask = (k: EcgKind) =>
  `url("data:image/svg+xml,${encodeURIComponent(
    `<svg xmlns='http://www.w3.org/2000/svg' width='${ECG_PATH[k].w}' height='24' viewBox='0 0 ${ECG_PATH[k].w} 24' preserveAspectRatio='none'><path d='${ECG_PATH[k].d}' fill='none' stroke='black' stroke-width='1.8' stroke-linejoin='round' stroke-linecap='round'/></svg>`,
  )}")`;
/** detik per ketukan: tujuan yang sedang diisi vs yang antre */
const BEAT = { lead: 0.9, queued: 2.2 };

function Ecg({ kind, beat, className = "", style }: { kind: EcgKind; beat?: number; className?: string; style?: CSSProperties }) {
  const { w } = ECG_PATH[kind];
  const live = kind !== "flat" && beat != null;
  return (
    <span
      aria-hidden
      className={`ecg ${live ? "ecg-live" : ""} ${className}`}
      style={{
        ...style,
        WebkitMaskImage: ecgMask(kind),
        maskImage: ecgMask(kind),
        ["--ecg-w" as string]: `${w}px`,
        // satu ubin "irregular" = 2 ketukan → durasi ubin ×2 supaya tempo tetap sebanding
        ["--beat" as string]: live ? `${beat! * (w / 48)}s` : undefined,
      }}
    />
  );
}

function Timeline({ rows, thisMonth, horizon, monthLabel }: { rows: GoalRow[]; thisMonth: string; horizon: number; monthLabel: (ym: string) => string }) {
  const { L } = useL();
  const pct = (m: number) => `${(Math.max(0, Math.min(horizon, m)) / horizon) * 100}%`;
  const ticks = axisTicks(horizon);
  let prevEnd = 0; // bulan selesai tujuan sebelumnya (antrean prioritas)
  // tujuan yang SEDANG diisi = yang pertama belum tertutupi kas (detaknya paling cepat)
  const leadId = rows.find((r) => r.status !== "covered")?.goal.id;

  if (!rows.length) {
    return (
      <p className="bg-fog/30 px-4 py-6 text-center text-sm text-umber">
        {L({ en: "No active goals yet — add a goal to see its timeline.", id: "Belum ada tujuan berjalan — tambahkan tujuan untuk melihat timeline-nya." })}
      </p>
    );
  }

  return (
    <div className="text-xs">
      {/* sumbu bulan */}
      <div className="grid grid-cols-[minmax(7rem,11rem)_1fr] gap-3">
        <span />
        <div className="relative h-4 text-umber">
          {ticks.map((k) => (
            <span key={k} className={`absolute whitespace-nowrap ${k === 0 ? "" : k >= horizon ? "-translate-x-full" : "-translate-x-1/2"}`} style={{ left: pct(k) }}>
              {k === 0 ? L({ en: "Now", id: "Sekarang" }) : monthLabel(shiftYm(thisMonth, k))}
            </span>
          ))}
        </div>
      </div>
      <div className="mt-1 flex flex-col gap-2">
        {rows.map((r) => {
          const covered = r.status === "covered";
          const end = covered ? 0 : r.eta ? ymDiff(thisMonth, r.eta) : null;
          const start = covered ? 0 : prevEnd;
          if (end != null) prevEnd = Math.max(prevEnd, end);
          const dl = r.goal.target ? ymDiff(thisMonth, r.goal.target) : null;
          const lead = r.goal.id === leadId;
          const stopped = end == null;
          const kind: EcgKind = stopped ? "flat" : r.status === "off" ? "irregular" : "normal";
          const state = covered
            ? L({ en: "Covered by free cash now", id: "Sudah tertutupi kas bebas sekarang" })
            : stopped
              ? L({ en: "Stopped — average surplus is zero or negative, so it can't be estimated", id: "Berhenti — rata-rata surplus nol atau minus, belum bisa diperkirakan" })
              : lead
                ? L({ en: "Being funded now", id: "Sedang diisi" })
                : L({ en: "Queued after the goals above", id: "Antre setelah tujuan di atasnya" });
          const tip = covered || stopped
            ? state
            : `${state} · ${L({ en: "Estimated", id: "Perkiraan" })} ± ${monthLabel(r.eta!)}${r.goal.target ? ` · ${L({ en: "deadline", id: "tenggat" })} ${monthLabel(r.goal.target)}` : ""}${r.late ? ` · ${L({ en: `${r.late} mo late`, id: `telat ${r.late} bln` })}` : ""}`;
          return (
            <div key={r.goal.id} className="grid grid-cols-[minmax(7rem,11rem)_1fr] items-center gap-3">
              <p className="truncate text-[13px]" title={r.goal.name}>
                <b className="mr-1">#{r.rank}</b>
                {r.goal.name}
              </p>
              <div className="relative h-6 rounded bg-fog/40" title={tip}>
                {ticks.slice(1).map((k) => (
                  <span key={k} aria-hidden className="absolute inset-y-0 w-px bg-fog" style={{ left: pct(k) }} />
                ))}
                {covered ? (
                  <span className={`absolute left-0 top-1/2 flex size-5 -translate-y-1/2 items-center justify-center rounded-full bg-olive text-paper`}>
                    <svg aria-hidden width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round"><path d="m5 12 5 5 9-10" /></svg>
                  </span>
                ) : (
                  <Ecg
                    kind={kind}
                    beat={lead ? BEAT.lead : BEAT.queued}
                    className={`absolute inset-y-0 ${stopped ? "text-red-800" : TONE[r.status]}`}
                    style={{
                      left: pct(start),
                      width: `calc(${pct(end ?? horizon)} - ${pct(start)})`,
                      minWidth: 6,
                      opacity: lead || stopped ? 1 : 0.6,
                    }}
                  />
                )}
                {dl != null && dl <= horizon && (
                  <span aria-hidden className="absolute -inset-y-0.5 w-[3px] -translate-x-1/2 rounded bg-ink" style={{ left: pct(dl) }} />
                )}
                <span className="sr-only">{tip}</span>
              </div>
            </div>
          );
        })}
      </div>
      <InfoNote title={L({ en: "Legend", id: "Legenda" })} label={L({ en: "Legend", id: "Legenda" })} className="mt-3 flex flex-wrap gap-x-5 gap-y-1.5 text-umber">
        <span className="flex items-center gap-1.5"><Ecg kind="normal" beat={BEAT.lead} className="inline-block h-4 w-9 text-olive" />{L({ en: "Being funded (fast beat)", id: "Sedang diisi (detak cepat)" })}</span>
        <span className="flex items-center gap-1.5"><Ecg kind="normal" beat={BEAT.queued} className="inline-block h-4 w-9 text-olive opacity-60" />{L({ en: "Queued (slow beat)", id: "Antre (detak pelan)" })}</span>
        <span className="flex items-center gap-1.5"><Ecg kind="irregular" beat={BEAT.lead} className="inline-block h-4 w-9 text-red-800" />{L({ en: "Misses deadline (irregular)", id: "Meleset dari tenggat (tak teratur)" })}</span>
        <span className="flex items-center gap-1.5"><Ecg kind="flat" className="inline-block h-4 w-9 text-red-800" />{L({ en: "Stopped — no surplus", id: "Berhenti — tidak ada surplus" })}</span>
        <span className="flex items-center gap-1.5"><Ecg kind="normal" className="inline-block h-4 w-9 text-umber" />{L({ en: "No deadline", id: "Tanpa tenggat" })}</span>
        <span className="flex items-center gap-1.5"><i className="inline-block h-3 w-[3px] rounded bg-ink" />{L({ en: "Deadline", id: "Tenggat" })}</span>
      </InfoNote>
    </div>
  );
}

function Projection({ rows, kas, avg, thisMonth, horizon, money, monthLabel }: { rows: GoalRow[]; kas: number; avg: number; thisMonth: string; horizon: number; money: (n: number) => string; monthLabel: (ym: string) => string }) {
  const { L, compact } = useL();
  const W = 560, H = 260, PAD_L = 56, PAD_R = 12, PAD_T = 14, PAD_B = 28;
  const start = Math.max(0, kas);
  const save = (k: number) => start + Math.max(0, avg) * k;
  // garis target kumulatif: #1, #1+#2, …
  let cum = 0;
  const levels = rows.map((r) => ({ r, v: (cum += r.goal.amount) }));
  // skala minimum 1 jt supaya sumbu tetap rapi saat kas & tujuan masih nol
  const top = Math.max(save(horizon), cum, 1_000_000) * 1.08;
  const xOf = (k: number) => PAD_L + ((W - PAD_L - PAD_R) * k) / horizon;
  const yOf = (v: number) => PAD_T + (H - PAD_T - PAD_B) * (1 - v / top);
  const ticks = axisTicks(horizon);
  const yTicks = [0, 0.25, 0.5, 0.75, 1].map((f) => top * f);

  return (
    <svg viewBox={`0 0 ${W} ${H}`} className="block h-auto w-full" role="img" aria-label={L({ en: "Savings projection", id: "Proyeksi tabungan" })}>
      {yTicks.map((v, i) => (
        <g key={i}>
          <line x1={PAD_L} x2={W - PAD_R} y1={yOf(v)} y2={yOf(v)} stroke="currentColor" strokeOpacity={0.1} />
          <text x={PAD_L - 6} y={yOf(v) + 4} textAnchor="end" fontSize={11} fill="currentColor" opacity={0.6}>{compact.format(v)}</text>
        </g>
      ))}
      {ticks.map((k) => (
        <text key={k} x={xOf(k)} y={H - 8} textAnchor={k === 0 ? "start" : k >= horizon ? "end" : "middle"} fontSize={11} fill="currentColor" opacity={0.6}>
          {k === 0 ? L({ en: "Now", id: "Sekarang" }) : monthLabel(shiftYm(thisMonth, k))}
        </text>
      ))}
      {levels.map(({ r, v }) => {
        const tone = TONE[r.status];
        // bulan tercapai: tertutupi → 0, lainnya dari ETA
        const k = r.status === "covered" ? 0 : r.eta ? ymDiff(thisMonth, r.eta) : null;
        return (
          <g key={r.goal.id} className={tone}>
            <line x1={PAD_L} x2={W - PAD_R} y1={yOf(v)} y2={yOf(v)} stroke="currentColor" strokeOpacity={0.7} strokeDasharray="5 5" />
            <text x={W - PAD_R} y={yOf(v) - 4} textAnchor="end" fontSize={11} fontWeight={600} fill="currentColor">#{r.rank} {r.goal.name.length > 18 ? `${r.goal.name.slice(0, 17)}…` : r.goal.name}</text>
            {k != null && k <= horizon && (
              <circle cx={xOf(k)} cy={yOf(Math.min(v, save(k)))} r={4.5} className="fill-paper" stroke="currentColor" strokeWidth={2.5}>
                <title>{`#${r.rank} ${r.goal.name}: ${money(v)} · ${k === 0 ? L({ en: "now", id: "sekarang" }) : `± ${monthLabel(r.eta!)}`}`}</title>
              </circle>
            )}
          </g>
        );
      })}
      <line x1={xOf(0)} x2={xOf(horizon)} y1={yOf(save(0))} y2={yOf(save(horizon))} className="text-ink" stroke="currentColor" strokeWidth={2.5} strokeLinecap="round" />
      <circle cx={xOf(0)} cy={yOf(save(0))} r={3.5} className="fill-ink" />
      {avg <= 0 && (
        <text x={(PAD_L + W) / 2} y={PAD_T + 14} textAnchor="middle" fontSize={12} className="fill-red-800">
          {L({ en: "Average surplus ≤ 0 — savings don't grow", id: "Rata-rata surplus ≤ 0 — tabungan tidak bertambah" })}
        </text>
      )}
      {!rows.length && (
        <text x={(PAD_L + W) / 2} y={PAD_T + (avg <= 0 ? 34 : 14)} textAnchor="middle" fontSize={12} fill="currentColor" opacity={0.6}>
          {L({ en: "No goals yet — add one to see when it's reached", id: "Belum ada tujuan — tambahkan untuk melihat kapan tercapai" })}
        </text>
      )}
    </svg>
  );
}

function SurplusBars({ surplus, money, monthLabel }: { surplus: { avg: number; months: string[]; values: number[] }; money: (n: number) => string; monthLabel: (ym: string) => string }) {
  const { L, compact } = useL();
  const W = 560, H = 260, PAD_L = 56, PAD_R = 12, PAD_T = 14, PAD_B = 28;
  const vals = surplus.values;
  const hi = Math.max(0, ...vals, surplus.avg) * 1.1 || 1;
  const lo = Math.min(0, ...vals, surplus.avg) * 1.1;
  const yOf = (v: number) => PAD_T + (H - PAD_T - PAD_B) * ((hi - v) / (hi - lo));
  const slot = (W - PAD_L - PAD_R) / vals.length;
  const bw = Math.min(slot * 0.6, 48);
  const yTicks = [lo, lo + (hi - lo) / 2, hi].filter((v, i, a) => a.indexOf(v) === i);

  if (!vals.length) {
    return (
      <p className="flex aspect-[560/260] items-center justify-center bg-fog/30 px-4 text-center text-sm text-umber">
        {L({ en: "No full month of transactions yet.", id: "Belum ada bulan penuh yang tercatat." })}
      </p>
    );
  }

  return (
    <svg viewBox={`0 0 ${W} ${H}`} className="block h-auto w-full" role="img" aria-label={L({ en: "Monthly surplus history", id: "Riwayat surplus bulanan" })}>
      {yTicks.map((v, i) => (
        <g key={i}>
          <line x1={PAD_L} x2={W - PAD_R} y1={yOf(v)} y2={yOf(v)} stroke="currentColor" strokeOpacity={0.1} />
          <text x={PAD_L - 6} y={yOf(v) + 4} textAnchor="end" fontSize={11} fill="currentColor" opacity={0.6}>{compact.format(v)}</text>
        </g>
      ))}
      <line x1={PAD_L} x2={W - PAD_R} y1={yOf(0)} y2={yOf(0)} stroke="currentColor" strokeOpacity={0.4} />
      {vals.map((v, i) => {
        const x = PAD_L + slot * i + slot / 2;
        const y = Math.min(yOf(v), yOf(0));
        const h = Math.max(1, Math.abs(yOf(v) - yOf(0)));
        return (
          <g key={surplus.months[i]}>
            <rect x={x - bw / 2} y={y} width={bw} height={h} rx={2} className={v >= 0 ? "fill-olive" : "fill-red-800"} opacity={0.8}>
              <title>{`${monthLabel(surplus.months[i])}: ${v < 0 ? "−" : ""}${money(Math.abs(v))}`}</title>
            </rect>
            <text x={x} y={H - 8} textAnchor="middle" fontSize={11} fill="currentColor" opacity={0.7}>{monthLabel(surplus.months[i])}</text>
          </g>
        );
      })}
      <line x1={PAD_L} x2={W - PAD_R} y1={yOf(surplus.avg)} y2={yOf(surplus.avg)} className="text-ink" stroke="currentColor" strokeWidth={1.5} strokeDasharray="6 5" />
      <text x={W - PAD_R} y={yOf(surplus.avg) - 5} textAnchor="end" fontSize={11} fontWeight={600} fill="currentColor">
        {L({ en: "Avg", id: "Rata-rata" })} {surplus.avg < 0 ? "−" : ""}{compact.format(Math.abs(surplus.avg))}
      </text>
    </svg>
  );
}
