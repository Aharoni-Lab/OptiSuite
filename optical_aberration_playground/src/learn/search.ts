/** Index and ranking of the site-wide search: chapters, sections, glossary, look-alikes, confusions, labs and games. */
import { CHAPTERS } from './chapters';
import { CONFUSIONS } from './Confusions';
import { GLOSSARY } from './glossary';
import { LOOKALIKES } from './lookalikes/data';
import { SECTIONS } from './sections';
import { LAB_GROUPS } from '../ui/TopNav';
import { GAMES } from './games/GamesPage';
import type { LearnPage } from './learnStore';
import type { ModuleId } from '../state/store';

export type HitKind = 'Chapter' | 'Section' | 'Glossary' | 'Easily confused' | 'Common confusion' | 'Lab' | 'Game';
export interface Hit { kind: HitKind; title: string; sub: string; extra: string; page?: LearnPage; module?: ModuleId }

let index: Hit[] | null = null;
export function searchIndex(): Hit[] {
  return index ??= [
    ...CHAPTERS.map((c): Hit => ({ kind: 'Chapter', title: c.title, sub: `Chapter ${c.num}`, extra: `${c.summary} ${c.goals.join(' ')}`, page: { kind: 'chapter', id: c.id } })),
    ...CHAPTERS.flatMap((c) => (SECTIONS[c.id] ?? []).map(([s, t]): Hit => ({ kind: 'Section', title: t, sub: `Chapter ${c.num}: ${c.title}`, extra: '', page: { kind: 'chapter', id: c.id, section: s } }))),
    ...GLOSSARY.map((g): Hit => ({ kind: 'Glossary', title: g.term, sub: g.simple, extra: (g.aliases ?? []).join(' | '), page: { kind: 'glossary', id: g.id } })),
    ...LOOKALIKES.map((l): Hit => ({ kind: 'Easily confused', title: l.title, sub: l.why, extra: l.items.map((i) => i.name).join(' | '), page: { kind: 'lookalikes', id: l.id } })),
    ...CONFUSIONS.map((c): Hit => ({ kind: 'Common confusion', title: c.q, sub: 'Answered with a live demonstration', extra: '', page: { kind: 'confusions', id: c.id } })),
    ...LAB_GROUPS.flatMap((g) => g.items.map((i): Hit => ({ kind: 'Lab', title: i.label, sub: i.what, extra: g.name, module: i.id }))),
    ...GAMES.map((g): Hit => ({ kind: 'Game', title: g.title, sub: g.teaches, extra: '', page: { kind: 'games', id: g.id } })),
  ];
}
const norm = (s: string) => s.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[’']/g, '').replace(/[–—-]/g, ' ');
const RANK: Record<HitKind, number> = { Chapter: 5, 'Easily confused': 4, Section: 3, Glossary: 4, Lab: 2, 'Common confusion': 1, Game: 0 };
/** Every word must appear somewhere; titles and aliases count more than descriptions. */
export function search(query: string, limit = 24): Hit[] {
  const q = norm(query).trim(), words = q.split(/\s+/).filter(Boolean);
  if (!words.length) return [];
  return searchIndex().map((h) => {
    const t = norm(h.title), e = norm(h.extra), s = norm(h.sub);
    let score = 0;
    for (const w of words) { const v = new RegExp(`(^|[^a-z0-9])${w.replace(/[^a-z0-9]/g, '\\$&')}`).test(t) ? 10 : t.includes(w) ? 6 : e.includes(w) ? 5 : s.includes(w) ? 2 : 0; if (!v) return { h, score: 0 }; score += v; }
    if (h.kind === 'Section' && !words.some((w) => t.includes(w))) return { h, score: 0 };
    if (t === q || e.split(' | ').includes(q)) score += 30; else if (t.startsWith(q)) score += 12;
    return { h, score: score + RANK[h.kind] };
  }).filter((r) => r.score > 0).sort((a, b) => b.score - a.score).slice(0, limit).map((r) => r.h);
}
