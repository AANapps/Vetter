import React from 'react';

/**
 * An email's text laid out to be easy to read (user, 2026-12-12): the greeting on its own, paragraphs spaced apart
 * (long ones split every couple of sentences), real bullet and numbered lists, short "Label: value" lines with the
 * label in bold, the sign-off apart at the end, and anything quoted (a reply's "On … wrote:", a forward) greyed
 * under a line. Plain text in, React nodes out: nothing is injected as HTML.
 */

const BULLET = /^\s*(?:[•\-*–]|\d+[.)])\s+/;
const GREETING = /^(hi|hello|hey|dear|morning|good (morning|afternoon|evening)|afternoon|evening|all|team)\b[^.!?\n]{0,40}[,!:]?$/i;
const SIGNOFF = /^(thanks|thank you|many thanks|cheers|best|kind regards|regards|best regards|warm regards|speak soon|ta|thx)\b[^.?\n]{0,30}[,!.]?$/i;
const QUOTE = /^(---+|_{3,})\s*$|^On .{3,80} wrote:\s*$|^Forwarded from .+:\s*$|^-+ ?(Original|Forwarded) message ?-+$/i;

// Long paragraphs split into chunks of two sentences, so nothing is a wall of text
const splitLong = (p: string): string[] => {
  if (p.length < 320) return [p];
  const sentences = p.match(/[^.!?]+(?:[.!?]+["”’)]*\s*|$)/g)?.map((s) => s.trim()).filter(Boolean) ?? [p];
  const out: string[] = [];
  for (let i = 0; i < sentences.length; i += 2) out.push(sentences.slice(i, i + 2).join(' '));
  return out;
};

type Block = { kind: 'p' | 'greeting' | 'list' | 'ordered' | 'signoff'; lines: string[] };

const blocks = (text: string): Block[] => {
  const out: Block[] = [];
  const paras = text.replace(/\r/g, '').split(/\n\s*\n/).map((p) => p.trim()).filter(Boolean);
  paras.forEach((para, pi) => {
    const lines = para.split('\n').map((l) => l.trim()).filter(Boolean);
    let i = 0;
    // "Hi Jamie," at the top, even when the text runs straight on
    if (pi === 0 && GREETING.test(lines[0])) out.push({ kind: 'greeting', lines: [lines[i++]] });
    // The last paragraph's "Thanks,\nHannah"
    const last = pi === paras.length - 1;
    while (i < lines.length) {
      const line = lines[i];
      if (last && SIGNOFF.test(line) && lines.length - i <= 3) {
        out.push({ kind: 'signoff', lines: lines.slice(i) });
        return;
      }
      if (BULLET.test(line)) {
        const ordered = /^\s*\d/.test(line);
        const items: string[] = [];
        while (i < lines.length && BULLET.test(lines[i])) items.push(lines[i++].replace(BULLET, ''));
        out.push({ kind: ordered ? 'ordered' : 'list', lines: items });
        continue;
      }
      const run: string[] = [];
      while (i < lines.length && !BULLET.test(lines[i]) && !(last && SIGNOFF.test(lines[i]) && lines.length - i <= 3)) run.push(lines[i++]);
      // Lines of a paragraph that are each a short "Label: value" stay as lines; prose joins up
      const fields = run.length > 1 && run.every((l) => l.length < 90);
      if (fields) out.push({ kind: 'p', lines: run });
      else splitLong(run.join(' ')).forEach((p) => out.push({ kind: 'p', lines: [p] }));
      // A lone name after the last paragraph (no "Thanks"): the signature
      if (last && i >= lines.length && run.length === 1 && run[0].length < 30 && !/[.?!:]$/.test(run[0]) && out.length > 1) {
        out.pop();
        out.push({ kind: 'signoff', lines: run });
      }
    }
  });
  return out;
};

const Line: React.FC<{ text: string }> = ({ text }) => {
  const m = text.match(/^([A-Z][\w &/()'’-]{1,28}):\s+(.+)$/);
  return m ? (
    <>
      <span className="font-semibold text-slate-900">{m[1]}:</span> {m[2]}
    </>
  ) : (
    <>{text}</>
  );
};

const Blocks: React.FC<{ text: string }> = ({ text }) => (
  <>
    {blocks(text).map((b, i) =>
      b.kind === 'list' ? (
        <ul key={i} className="list-disc pl-5 space-y-1.5 marker:text-slate-400">
          {b.lines.map((l, j) => <li key={j}><Line text={l} /></li>)}
        </ul>
      ) : b.kind === 'ordered' ? (
        <ol key={i} className="list-decimal pl-5 space-y-1.5 marker:text-slate-400">
          {b.lines.map((l, j) => <li key={j}><Line text={l} /></li>)}
        </ol>
      ) : b.kind === 'signoff' ? (
        <p key={i} className="pt-1 text-slate-700">
          {b.lines.map((l, j) => <span key={j} className={`block ${j === b.lines.length - 1 && b.lines.length > 1 ? 'font-medium text-slate-900' : ''}`}>{l}</span>)}
        </p>
      ) : (
        <p key={i} className={b.kind === 'greeting' ? 'text-slate-900' : ''}>
          {b.lines.map((l, j) => <span key={j} className={b.lines.length > 1 ? 'block' : ''}><Line text={l} /></span>)}
        </p>
      )
    )}
  </>
);

export const MailBody: React.FC<{ text: string }> = ({ text }) => {
  // What's quoted below a reply or forward, kept apart and greyed
  const lines = text.split('\n');
  const at = lines.findIndex((l, i) => QUOTE.test(l.trim()) && i > 0);
  const own = at < 0 ? text : lines.slice(0, at).join('\n');
  const quoted = at < 0 ? '' : lines.slice(at).filter((l) => !/^(---+|_{3,})\s*$/.test(l.trim())).join('\n');
  return (
    <div className="max-w-[68ch] text-[14.5px] leading-[1.7] text-slate-800 space-y-3.5" data-ref="mail-text">
      <Blocks text={own} />
      {quoted.trim() && (
        <div className="mt-5 pl-3 border-l-2 border-slate-200 text-[13.5px] text-slate-500 space-y-2.5">
          <Blocks text={quoted} />
        </div>
      )}
    </div>
  );
};

export { blocks as mailBlocks };
