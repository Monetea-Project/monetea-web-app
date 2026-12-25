import type { ReactNode } from "react";
import { LineIcon } from "@/components/LineIcon";
import type { Tip, TipLevel } from "@/lib/tips";
import { Count, PanelSection } from "@/components/finance/NowPanel";

// Sidebar kanan SARAN UNTUKMU (dibuka lewat tombol panel kanan di title bar). Tips sudah urut terpenting dulu (buildTips).
// × = sembunyikan tips itu (tersimpan di perangkat; muncul lagi bila bulan/objek/angka pentingnya berubah).

const TONE: Record<TipLevel, { dot: string; label: { en: string; id: string } }> = {
  urgent: { dot: "bg-red-800", label: { en: "Important", id: "Penting" } },
  warn: { dot: "bg-brass", label: { en: "Heads-up", id: "Perhatian" } },
  info: { dot: "bg-umber", label: { en: "Suggestion", id: "Saran" } },
  good: { dot: "bg-olive", label: { en: "Well done", id: "Apresiasi" } },
  general: { dot: "bg-umber", label: { en: "General tip", id: "Tips umum" } },
};

export function TipsPanel({ lang, tips, hiddenCount, onDismiss, onRestore, onAction, onClose, children }: {
  lang: "en" | "id";
  tips: Tip[];
  /** jumlah tips yang sedang disembunyikan (untuk tombol "tampilkan lagi") */
  hiddenCount: number;
  onDismiss: (id: string) => void;
  onRestore: () => void;
  onAction: (t: Tip) => void;
  onClose: () => void;
  /** bagian tambahan di bawah kartu saran (keadaan bulan ini: NowPanel) */
  children?: ReactNode;
}) {
  const L = (v: { en: string; id: string }) => (lang === "id" ? v.id : v.en);
  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <div className="flex min-h-0 flex-1 flex-col overflow-y-auto">
        {/* gaya sidebar kiri: bagian tanpa kotak, dipisah garis, judul bisa dilipat (PanelSection) */}
        <PanelSection
          id="tips"
          action={<button type="button" onClick={onClose} aria-label={L({ en: "Close", id: "Tutup" })} title={L({ en: "Close", id: "Tutup" })} className="-mr-2 grid h-7 w-7 shrink-0 place-items-center rounded-lg text-umber hover:bg-hover hover:text-ink max-md:hidden"><LineIcon name="close" size={14} /></button>}
          title={<><span className="max-md:hidden">{L({ en: "For you", id: "Saran untukmu" })}</span><span className="md:hidden">{L({ en: "Suggestions", id: "Saran" })}</span>{tips.length > 0 && <Count n={tips.length} />}</>}>
          {tips.map((tip) => {
            const tone = TONE[tip.level];
            return (
              <article key={tip.id} className="relative mb-3 pl-4 pr-8 last:mb-0">
                <span aria-hidden className={`absolute left-0 top-1.5 h-1.5 w-1.5 rounded-full ${tone.dot}`} />
                <p className={tip.level === "urgent" ? "text-xs font-semibold text-red-800" : "sr-only"}>{L(tone.label)}</p>
                <p className="leading-snug">{tip.text}</p>
                {tip.action && tip.actionLabel && (
                  <button type="button" onClick={() => onAction(tip)} className="mt-1 text-xs text-brass hover:underline">{tip.actionLabel} →</button>
                )}
                <button
                  type="button"
                  onClick={() => onDismiss(tip.id)}
                  aria-label={L({ en: "Hide this tip", id: "Sembunyikan tips ini" })}
                  title={L({ en: "Hide this tip", id: "Sembunyikan tips ini" })}
                  className="absolute -right-2 -top-1 grid h-7 w-7 place-items-center rounded-lg text-umber hover:bg-hover hover:text-ink"
                >
                  <LineIcon name="close" size={12} />
                </button>
              </article>
            );
          })}
          {tips.length === 0 && <p className="text-xs text-umber">{L({ en: "No suggestions right now.", id: "Belum ada saran saat ini." })}</p>}
          {hiddenCount > 0 && (
            <button type="button" onClick={onRestore} className="mt-1 text-xs text-umber hover:text-brass">
              {L({ en: `Show ${hiddenCount} hidden tip${hiddenCount > 1 ? "s" : ""} again`, id: `Tampilkan lagi ${hiddenCount} tips yang disembunyikan` })}
            </button>
          )}
        </PanelSection>
        {children}
      </div>
    </div>
  );
}
