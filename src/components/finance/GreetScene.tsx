import type { dayPart } from "@/lib/greeting";

// ILUSTRASI SAPAAN (orisinal): orang bekerja di depan komputer dekat jendela, suasana santai.
// Langit, cahaya ruangan & detail berganti sesuai bagian hari: pagi · siang · sore · malam.
// Gerakan kecil (uap kopi, kedip bintang, layar) ikut Pengaturan → Animasi (globals.css mematikannya saat "Kurangi").

type Part = ReturnType<typeof dayPart>;

const PAL: Record<Part, { skyTop: string; skyBot: string; wall: string; city: string; sun: string; desk: string; shade: number }> = {
  morning: { skyTop: "#9fd0ee", skyBot: "#ffe2bf", wall: "#f2e6d6", city: "#9db9cc", sun: "#ffc86b", desk: "#b98a5e", shade: 0 },
  noon: { skyTop: "#4fa8e6", skyBot: "#bfe5fa", wall: "#ecefe8", city: "#86abc6", sun: "#ffe066", desk: "#b98a5e", shade: 0 },
  afternoon: { skyTop: "#e7745d", skyBot: "#fbc67a", wall: "#efd0b8", city: "#a45f72", sun: "#ff9a4a", desk: "#a87650", shade: 0.12 },
  night: { skyTop: "#0d1633", skyBot: "#2a3a6b", wall: "#3a3f5c", city: "#161d3d", sun: "#f4efd2", desk: "#6f5440", shade: 0.42 },
};

/** posisi matahari/bulan di jendela (x 150–300, y 18–128) */
const ORB: Record<Part, [number, number, number]> = {
  morning: [256, 98, 12],
  noon: [258, 42, 12],
  afternoon: [246, 104, 15],
  night: [262, 46, 10],
};

export function GreetScene({ part, className = "" }: { part: Part; className?: string }) {
  const p = PAL[part];
  const [ox, oy, or] = ORB[part];
  const night = part === "night";
  const g = `gs-${part}`; // id gradien unik per bagian hari

  return (
    <svg aria-hidden viewBox="0 0 320 210" className={className} preserveAspectRatio="xMidYMid slice">
      <defs>
        <linearGradient id={`${g}-sky`} x1="0" x2="0" y1="0" y2="1">
          <stop offset="0" stopColor={p.skyTop} />
          <stop offset="1" stopColor={p.skyBot} />
        </linearGradient>
        <radialGradient id={`${g}-lamp`} cx="0.5" cy="0.2" r="0.8">
          <stop offset="0" stopColor="#ffd98a" stopOpacity="0.75" />
          <stop offset="1" stopColor="#ffd98a" stopOpacity="0" />
        </radialGradient>
        <radialGradient id={`${g}-screen`} cx="0.5" cy="0.5" r="0.6">
          <stop offset="0" stopColor="#9ff0ff" stopOpacity="0.55" />
          <stop offset="1" stopColor="#9ff0ff" stopOpacity="0" />
        </radialGradient>
        <clipPath id={`${g}-win`}><rect x="150" y="18" width="150" height="110" rx="3" /></clipPath>
      </defs>

      {/* dinding */}
      <rect width="320" height="210" fill={p.wall} />

      {/* jendela: langit, matahari/bulan, awan/bintang, kota */}
      <g clipPath={`url(#${g}-win)`}>
        <rect x="150" y="18" width="150" height="110" fill={`url(#${g}-sky)`} />
        {night ? (
          <>
            {[[166, 30], [198, 52], [228, 28], [286, 76], [176, 70], [246, 66], [292, 30]].map(([x, y], i) => (
              <circle key={i} cx={x} cy={y} r={i % 3 ? 1 : 1.4} fill="#fff" className="gs-twinkle" style={{ animationDelay: `${i * 0.45}s` }} />
            ))}
            <circle cx={ox} cy={oy} r={or} fill={p.sun} />
            <circle cx={ox + 5} cy={oy - 3} r={or} fill={p.skyTop} />
          </>
        ) : (
          <>
            <circle cx={ox} cy={oy} r={or + 7} fill={p.sun} opacity="0.25" />
            <circle cx={ox} cy={oy} r={or} fill={p.sun} />
            {part !== "afternoon" && (
              <g fill="#fff" opacity={part === "noon" ? 0.9 : 0.7}>
                <ellipse cx="196" cy="44" rx="16" ry="6" /><ellipse cx="206" cy="40" rx="10" ry="6" />
                <ellipse cx="276" cy="82" rx="13" ry="5" /><ellipse cx="284" cy="79" rx="8" ry="5" />
              </g>
            )}
          </>
        )}
        {/* siluet kota */}
        <path d="M150 128V104h12V96h10v12h8V88h14v20h10V98h12v-8h10v18h8V94h16v14h10v-6h10v26Z" fill={p.city} />
        {night && (
          <g fill="#ffd36b">
            {[[166, 100], [186, 94], [189, 102], [208, 104], [224, 96], [252, 100], [255, 108], [272, 112], [290, 110]].map(([x, y], i) => (
              <rect key={i} x={x} y={y} width="2.5" height="2.5" />
            ))}
          </g>
        )}
      </g>
      {/* bingkai jendela */}
      <rect x="150" y="18" width="150" height="110" rx="3" fill="none" stroke="#fff" strokeOpacity="0.9" strokeWidth="5" />
      <path d="M225 18v110M150 73h150" stroke="#fff" strokeOpacity="0.9" strokeWidth="3" />
      <rect x="144" y="126" width="162" height="6" rx="2" fill="#fff" opacity="0.9" />

      {/* lampu meja */}
      <path d="M22 148h22" stroke="#4a4a52" strokeWidth="4" strokeLinecap="round" />
      <path d="M33 147 24 112l16-14" fill="none" stroke="#4a4a52" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" />
      <path d="M32 92l18 4-6 14-17-6Z" fill={night ? "#ffcf6b" : "#d9a441"} />

      {/* monitor dengan grafik */}
      <rect x="54" y="84" width="74" height="52" rx="4" fill="#2b2f3a" />
      <rect x="58" y="88" width="66" height="44" rx="2" fill={night ? "#163447" : "#e8f6fb"} />
      <polyline points="62,122 72,114 80,118 90,104 100,108 110,96 120,100" fill="none" stroke={night ? "#6fe3c1" : "#2f9e7a"} strokeWidth="2" strokeLinejoin="round" className="gs-chart" />
      <g fill={night ? "#7ab8ff" : "#7aa7d6"} opacity="0.8">
        <rect x="64" y="126" width="5" height="4" /><rect x="72" y="124" width="5" height="6" /><rect x="80" y="125" width="5" height="5" /><rect x="88" y="122" width="5" height="8" />
      </g>
      <rect x="86" y="136" width="10" height="10" fill="#2b2f3a" />
      <rect x="76" y="145" width="30" height="4" rx="2" fill="#2b2f3a" />

      {/* kursi */}
      <rect x="198" y="98" width="9" height="60" rx="4" fill="#4b5563" />

      {/* orang (dilihat dari samping, menghadap monitor) */}
      <path d="M158 150c-2-22 3-38 18-41 14-2 22 10 22 41Z" fill={night ? "#7b6fb0" : part === "afternoon" ? "#d07a5a" : "#5b8db8"} />
      <rect x="171" y="100" width="9" height="11" rx="3" fill="#e2ad87" />
      {/* kepala dari samping: hidung & wajah di kiri (ke arah monitor), rambut + cepol di belakang */}
      <circle cx="193" cy="75" r="6.5" fill="#3b2a24" />
      <circle cx="177" cy="89" r="14" fill="#e8b48f" />
      <path d="M164 88c-4 1.5-4.5 4.5-.5 5.5" fill="#e8b48f" stroke="#d59c76" strokeWidth="1" />
      <path d="M163 83c2-13 20-17 28-6 4 7 3 18-4 25-1-6-3-10-8-12-5-2-11-4-16-7Z" fill="#3b2a24" />
      <circle cx="183" cy="92" r="2.8" fill="#dca57e" />
      <circle cx="168.5" cy="88.5" r="1.4" fill="#2b2f3a" />
      <path d="M166 96.5q2.5 1.6 5 0" fill="none" stroke="#a5654a" strokeWidth="1.2" strokeLinecap="round" />
      {/* lengan ke keyboard */}
      <path d="M180 120c-6 10-14 18-38 22" fill="none" stroke={night ? "#6a5f9e" : part === "afternoon" ? "#bf6c4e" : "#4d7ca6"} strokeWidth="9" strokeLinecap="round" />
      <circle cx="140" cy="142" r="4.5" fill="#e8b48f" />

      {/* meja + keyboard */}
      <rect x="0" y="148" width="320" height="8" fill={p.desk} />
      <rect x="0" y="156" width="320" height="54" fill={p.desk} opacity="0.75" />
      <rect x="108" y="144" width="36" height="5" rx="1.5" fill="#d7dbe2" />

      {/* gelas kopi + uap */}
      <rect x="234" y="132" width="15" height="16" rx="3" fill="#f5f5f4" />
      <path d="M249 136h3a4 4 0 0 1 0 8h-3" fill="none" stroke="#f5f5f4" strokeWidth="2.5" />
      {part !== "night" && (
        <g fill="none" stroke="#fff" strokeWidth="1.6" strokeLinecap="round" opacity="0.8">
          <path className="gs-steam" d="M239 128c-3-4 3-6 0-10" />
          <path className="gs-steam" style={{ animationDelay: "0.8s" }} d="M245 128c-3-4 3-6 0-10" />
        </g>
      )}

      {/* tanaman */}
      <path d="M272 148l3-16h18l3 16Z" fill="#c2703d" />
      <g fill="#4f9a62">
        <ellipse cx="276" cy="124" rx="6" ry="11" transform="rotate(-25 276 124)" />
        <ellipse cx="292" cy="122" rx="6" ry="12" transform="rotate(22 292 122)" />
        <ellipse cx="284" cy="116" rx="5.5" ry="13" />
      </g>

      {/* malam: ruangan lebih gelap, lalu cahaya lampu & layar di atasnya */}
      {p.shade > 0 && <rect width="320" height="210" fill="#0b1030" opacity={p.shade} />}
      {night && (
        <>
          <path d="M30 104 L48 110 L118 150 L6 150 Z" fill={`url(#${g}-lamp)`} />
          <ellipse cx="62" cy="150" rx="56" ry="6" fill="#ffd98a" opacity="0.35" />
          <ellipse cx="91" cy="110" rx="52" ry="34" fill={`url(#${g}-screen)`} />
          <rect x="58" y="88" width="66" height="44" rx="2" fill="#9ff0ff" opacity="0.12" />
        </>
      )}
    </svg>
  );
}
