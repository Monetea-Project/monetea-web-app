// KONFIRMASI di dalam aplikasi, pengganti window.confirm/alert: kotak bawaan browser tidak muncul di sebagian browser tertanam
// (langsung dijawab Batal). Dipanggil dari mana saja; yang menggambarnya components/AskHost.tsx.
export type Question = { title: string; body?: string; /** label tombol setuju */ yes: string; /** merah: menghapus */ danger?: boolean; /** pemberitahuan saja, tanpa Batal */ notice?: boolean };

let open: { q: Question; reply: (ok: boolean) => void } | null = null;
let last = { ok: true, at: 0 };
const subs = new Set<() => void>();
const emit = () => subs.forEach((f) => f());

export const onAsk = (f: () => void) => { subs.add(f); return () => { subs.delete(f); }; };
export const openQuestion = () => open?.q ?? null;
/** jawaban terakhir dan waktunya (performance.now) */
export const lastAnswer = () => last;

export function answer(ok: boolean) {
  const o = open;
  if (!o) return;
  open = null;
  last = { ok, at: performance.now() };
  o.reply(ok);
  emit();
}

/** true = disetujui. Pertanyaan yang masih terbuka dianggap dibatalkan. */
export function ask(q: Question): Promise<boolean> {
  answer(false);
  return new Promise((reply) => { open = { q, reply }; emit(); });
}
