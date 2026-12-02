import type { Tip, TipLevel } from "@/lib/tips";

// Sidebar kanan SARAN UNTUKMU (dibuka lewat tombol panel kanan di title bar). Tips sudah urut terpenting dulu (buildTips).
// × = sembunyikan tips itu (tersimpan di perangkat; muncul lagi bila bulan/objek/angka pentingnya berubah).

const TONE: Record<TipLevel, { bar: string; dot: string; label: { en: string; id: string } }> = {
  urgent: { bar: "bg-red-800", dot: "text-red-800", label: { en: "Important", id: "Penting" } },
  warn: { bar: "bg-brass", dot: "text-brass", label: { en: "Heads-up", id: "Perhatian" } },
  info: { bar: "bg-sky-500", dot: "text-sky-500", label: { en: "Suggestion", id: "Saran" } },
  good: { bar: "bg-olive", dot: "text-olive", label: { en: "Well done", id: "Apresiasi" } },
  general: { bar: "bg-umber/50", dot: "text-umber", label: { en: "General tip", id: "Tips umum" } },
};

export function TipsPanel({ lang, tips, hiddenCount, onDismiss, onRestore, onAction, onClose }: {
  lang: "en" | "id";
  tips: Tip[];
  /** jumlah tips yang sedang disembunyikan (untuk tombol "tampilkan lagi") */
  hiddenCount: number;
  onDismiss: (id: string) => void;
  onRestore: () => void;
  onAction: (t: Tip) => void;
  onClose: () => void;
}) {
  const L = (v: { en: string; id: string }) => (lang === "id" ? v.id : v.en);
  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <div className="flex shrink-0 items-center justify-between border-b border-fog px-4 py-2">
        <h2
          className="text-[11px] font-semibold uppercase tracking-wider text-umber"
          title={L({ en: "Financial suggestions based on your current finances", id: "Saran keuangan berdasarkan keadaan keuanganmu" })}
        >
          {L({ en: "For you", id: "Saran untukmu" })}
        </h2>
        <button type="button" onClick={onClose} aria-label={L({ en: "Close", id: "Tutup" })} title={L({ en: "Close", id: "Tutup" })} className="grid h-6 w-6 place-items-center rounded text-umber hover:bg-hover hover:text-ink">×</button>
      </div>
      <div className="min-h-0 flex-1 space-y-2.5 overflow-y-auto p-3">
        {tips.map((tip) => {
          const tone = TONE[tip.level];
          return (
            <article key={tip.id} className="relative overflow-hidden rounded-md border border-fog bg-paper/60 py-2.5 pl-4 pr-8 text-[13px]">
              <span aria-hidden className={`absolute inset-y-0 left-0 w-1 ${tone.bar}`} />
              <p className={`mb-1 text-[10px] font-semibold uppercase tracking-wider ${tone.dot}`}>{L(tone.label)}</p>
              <p className="leading-snug">{tip.text}</p>
              {tip.action && tip.actionLabel && (
                <button type="button" onClick={() => onAction(tip)} className="mt-1.5 text-xs text-brass hover:underline">{tip.actionLabel} →</button>
              )}
              <button
                type="button"
                onClick={() => onDismiss(tip.id)}
                aria-label={L({ en: "Hide this tip", id: "Sembunyikan tips ini" })}
                title={L({ en: "Hide this tip", id: "Sembunyikan tips ini" })}
                className="absolute right-1.5 top-1.5 grid h-6 w-6 place-items-center rounded text-umber/70 hover:bg-hover hover:text-ink"
              >
                ×
              </button>
            </article>
          );
        })}
        {tips.length === 0 && (
          <p className="px-1 py-6 text-center text-sm text-umber">{L({ en: "No suggestions right now.", id: "Belum ada saran saat ini." })}</p>
        )}
        {hiddenCount > 0 && (
          <button type="button" onClick={onRestore} className="w-full px-1 pt-1 text-center text-xs text-umber hover:text-brass">
            {L({ en: `Show ${hiddenCount} hidden tip${hiddenCount > 1 ? "s" : ""} again`, id: `Tampilkan lagi ${hiddenCount} tips yang disembunyikan` })}
          </button>
        )}
      </div>
    </div>
  );
}
