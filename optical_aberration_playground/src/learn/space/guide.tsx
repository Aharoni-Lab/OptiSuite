/**
 * Reading aids for the telescope chapter: part banners, "builds on" links back to earlier chapters,
 * "try this" step lists placed before each demo, and a check-yourself list with hidden answers.
 */
import type { ReactNode } from 'react';
import { ChapterRef } from '../kit';
import { chapterById } from '../chapters';

/** Banner that opens one part of the chapter, with the question the part answers. */
export function PartHead({ n, title, question, children }: { n: number; title: string; question: string; children?: ReactNode }) {
  return (
    <header className="tp-part">
      <div className="tp-part-n">Part {n}</div>
      <h2>{title}</h2>
      <p className="tp-part-q">{question}</p>
      {children}
    </header>
  );
}

/** One line under a section title: which earlier chapters the section uses, and for what. */
export function BuildsOn({ items }: { items: [id: string, what: string][] }) {
  return (
    <div className="tp-builds">
      <span className="tp-builds-l">Builds on</span>
      {items.map(([id, what], i) => (
        <span key={id + what} className="tp-builds-i">{i > 0 && ' · '}{what} (<ChapterRef id={id}>Ch. {chapterById(id)?.num}</ChapterRef>)</span>
      ))}
    </div>
  );
}

/** Numbered steps to follow in the demo that comes next, and what to look for. */
export function TryThis({ steps, notice }: { steps: ReactNode[]; notice?: ReactNode }) {
  return (
    <div className="tp-try">
      <div className="tp-try-h">Try this</div>
      <ol>{steps.map((s, i) => <li key={i}>{s}</li>)}</ol>
      {notice && <p className="tp-try-n"><b>What to notice:</b> {notice}</p>}
    </div>
  );
}

/** Questions with answers hidden until opened. */
export function CheckYourself({ items }: { items: [q: ReactNode, a: ReactNode][] }) {
  return (
    <div className="tp-check">
      {items.map(([q, a], i) => (
        <details key={i}>
          <summary><span className="tp-check-n">{i + 1}</span>{q}</summary>
          <div className="tp-check-a">{a}</div>
        </details>
      ))}
    </div>
  );
}
