import React from 'react';

/**
 * A job description laid out to read (user, 2026-12-19): headings, paragraphs and bullet lists from the text as pasted.
 * Text pasted without its line breaks (one long blob) is split at its bullets, its usual section headings and every
 * few sentences, so it never shows as one block.
 */

type Block = { kind: 'h'; text: string } | { kind: 'p'; text: string } | { kind: 'ul'; items: string[] };

const BULLET = /^\s*(?:[-*•·▪◦‣●○–—✓✔➢►]|\d{1,2}[.)])\s+/;
const HEADINGS = [
  'About the role',
  'About the job',
  'About the position',
  'About us',
  'About the company',
  'About the team',
  'About you',
  'Who we are',
  'The role',
  'The opportunity',
  'Role overview',
  'Job summary',
  'Overview',
  'Key responsibilities',
  'Responsibilities',
  'Your responsibilities',
  'Duties',
  'Main duties',
  "What you'll do",
  'What you will do',
  "What you'll be doing",
  'What you will be doing',
  'Day to day',
  'Requirements',
  'Key requirements',
  "What you'll need",
  'What you will need',
  "What we're looking for",
  'What we are looking for',
  'Who you are',
  'Skills and experience',
  'Experience',
  'Key skills',
  'Skills',
  'Qualifications',
  'Essential',
  'Essential criteria',
  'Desirable',
  'Desirable criteria',
  'Nice to have',
  'Bonus points',
  'Benefits',
  'What we offer',
  "What's in it for you",
  'Perks',
  'Why join us',
  'Why work with us',
  'Salary',
  'Location',
  'How to apply',
  'Next steps',
];
const escape = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(/'/g, "['’]");
const BULLET_CHARS = '•▪◦‣●✓✔➢►';
const HEADING_RE = new RegExp(`(^|[.!?]["')]?\\s+|\\n|\\s+)(${HEADINGS.map(escape).join('|')})(\\s*:\\s*|\\s*[-–—]\\s+|\\s+(?=[A-Z${BULLET_CHARS}]))`, 'gi');
const isKnownHeading = (line: string) => HEADINGS.some((h) => new RegExp(`^${escape(h)}:?$`, 'i').test(line));

// Pasted from a page that lost its line breaks: put them back before reading the lines
const unblob = (text: string) => {
  if (text.split('\n').filter((l) => l.trim()).length > 3 || text.length < 280) return text;
  return text
    .replace(HEADING_RE, (all: string, before: string, heading: string, after: string, at: number, whole: string) => {
      const nextChar = whole[at + all.length] ?? '';
      const sentenceStart = !before.trim() ? before === '' || before.includes('\n') : true;
      // Mid-sentence words ("experience in…") stay put: a heading has a colon or a list after it, or starts a sentence with a capital
      const ok = after.includes(':') || BULLET_CHARS.includes(nextChar) || (/^[A-Z]/.test(heading) && sentenceStart);
      return ok ? `${before.trimEnd()}\n\n${heading}\n` : all;
    })
    .replace(new RegExp(`\\s*[${BULLET_CHARS}]\\s*`, 'g'), '\n• ');
};

// A long paragraph in chunks of about three sentences
const chunk = (text: string): string[] => {
  if (text.length < 420) return [text];
  const sentences = text.match(/[^.!?]+(?:[.!?]+["')\]]*|$)\s*/g)?.map((s) => s.trim()).filter(Boolean) ?? [text];
  const out: string[] = [];
  let cur = '';
  sentences.forEach((s) => {
    cur = cur ? `${cur} ${s}` : s;
    if (cur.length > 320) {
      out.push(cur);
      cur = '';
    }
  });
  if (cur) out.push(cur);
  return out;
};

export const formatJobText = (raw: string): Block[] => {
  const text = unblob(
    raw
      .replace(/\r\n?/g, '\n')
      .replace(/\*\*(.+?)\*\*/g, '$1')
      .replace(/^#{1,6}\s*/gm, '')
  );
  const lines = text.split('\n').map((l) => l.trim());
  const blocks: Block[] = [];
  const push = (b: Block) => {
    const last = blocks.at(-1);
    if (b.kind === 'ul' && last?.kind === 'ul') last.items.push(...b.items);
    else blocks.push(b);
  };
  lines.forEach((line, i) => {
    if (!line) return;
    if (BULLET.test(line)) return push({ kind: 'ul', items: [line.replace(BULLET, '').trim()] });
    const next = lines.slice(i + 1).find(Boolean);
    const short = line.length <= 60 && !/[.!?,;]$/.test(line);
    const heading =
      isKnownHeading(line) ||
      (short && line.endsWith(':')) ||
      (short && line.split(/\s+/).length <= 6 && /^[A-Z]/.test(line) && !!next && (BULLET.test(next) || next.length > line.length * 2));
    if (heading) return push({ kind: 'h', text: line.replace(/:$/, '') });
    chunk(line).forEach((p) => push({ kind: 'p', text: p }));
  });
  return blocks;
};

export const JobDescription: React.FC<{ text: string; className?: string }> = ({ text, className = '' }) => (
  <div className={`space-y-3 text-sm text-slate-700 leading-relaxed ${className}`}>
    {formatJobText(text).map((b, i) =>
      b.kind === 'h' ? (
        <h5 key={i} className={`text-sm font-bold text-slate-900 ${i ? 'pt-2' : ''}`}>
          {b.text}
        </h5>
      ) : b.kind === 'ul' ? (
        <ul key={i} className="list-disc pl-5 space-y-1.5 marker:text-slate-400">
          {b.items.map((it, k) => (
            <li key={k}>{it}</li>
          ))}
        </ul>
      ) : (
        <p key={i}>{b.text}</p>
      )
    )}
  </div>
);

// The first sentence or so, as plain text, for a job card
export const jobTeaser = (text: string, max = 170) => {
  const first = formatJobText(text).find((b) => b.kind === 'p') as { text: string } | undefined;
  const s = (first?.text ?? text).replace(/\s+/g, ' ').trim();
  return s.length > max ? `${s.slice(0, max).replace(/\s+\S*$/, '')}…` : s;
};
