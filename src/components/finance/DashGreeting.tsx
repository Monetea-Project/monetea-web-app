import { useEffect, useState } from "react";
import { dayPart, greet, type GreetData, type GreetLang } from "@/lib/greeting";
import { GreetScene } from "@/components/finance/GreetScene";
import { openSettings, useNickname } from "@/lib/profile";

// SAPAAN di bawah judul Dasbor: salam sesuai jam + nama panggilan (Pengaturan → Profil), pengingat istirahat,
// gambaran umum keuangan BULAN BERJALAN & satu saran. Isi kalimat: lib/greeting.ts. Jam dicek tiap menit (salam ganti sendiri).

export function DashGreeting({ lang, data, money }: { lang: GreetLang; data: GreetData | null; money: (n: number) => string }) {
  const [name] = useNickname();
  const [hour, setHour] = useState(() => new Date().getHours());
  useEffect(() => {
    const id = setInterval(() => setHour(new Date().getHours()), 60_000);
    return () => clearInterval(id);
  }, []);
  const g = greet({ hour, name, lang, data, money });
  const id = lang === "id";

  return (
    <section data-shot="greeting" aria-label={id ? "Sapaan" : "Greeting"} className="relative mb-10 grid overflow-hidden rounded-lg sm:grid-cols-[minmax(16rem,22rem)_1fr]">
      {/* ilustrasi sesuai waktu (pagi/siang/sore/malam) */}
      <GreetScene part={dayPart(hour)} className="block h-48 w-full sm:h-full sm:min-h-56" />
      <div className="relative flex flex-col justify-center py-6 pl-8 pr-6">
      <p className="font-display text-3xl font-semibold">
        {g.hello}
        {!name.trim() && (
          <button type="button" onClick={() => openSettings("profile")} className="ml-3 align-middle text-xs font-normal text-link underline-offset-2 hover:underline">
            {id ? "Atur nama panggilan" : "Set your nickname"}
          </button>
        )}
      </p>
      {g.rest && (
        <p className="mt-1.5 flex items-start gap-2 text-[13px] text-umber">
          <svg aria-hidden viewBox="0 0 24 24" width="16" height="16" className="mt-px shrink-0" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
            {hour === 12 ? <><path d="M5 10h12v4a6 6 0 0 1-12 0Z" /><path d="M17 11h1.5a2.5 2.5 0 0 1 0 5H16.5" /><path d="M8 3.5c-.6 1 .6 2 0 3M12 3.5c-.6 1 .6 2 0 3" /></> : <path d="M20 14.5A8 8 0 0 1 9.5 4a8 8 0 1 0 10.5 10.5Z" />}
          </svg>
          {g.rest}
        </p>
      )}
      <p className="mt-4 text-base leading-relaxed">{g.status}</p>
      <p className="mt-2.5 flex items-start gap-2 text-[14.5px] leading-relaxed text-umber">
        <svg aria-hidden viewBox="0 0 24 24" width="16" height="16" className="mt-[3px] shrink-0 text-brass" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
          <path d="M9 18h6M10 21h4" /><path d="M12 3a6 6 0 0 0-3.5 10.9c.6.5 1 1.2 1 2.1h5c0-.9.4-1.6 1-2.1A6 6 0 0 0 12 3Z" />
        </svg>
        <span><b className="font-semibold text-ink">{id ? "Saran: " : "Tip: "}</b>{g.tip}</span>
      </p>
      </div>
    </section>
  );
}
