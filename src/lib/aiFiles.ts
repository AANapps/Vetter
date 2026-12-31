import { CaseFile } from '../types';
import { fileKind, fileText } from './deskData';
import { Calc, colName, parseWorkbook, toText, usedSize } from './spreadsheet';

/**
 * Files handed to an AI in a test: the assistant, an agent or the AI workspace (user, 2026-12-30: any file can be
 * attached). Whatever the file is, the AI gets something it can read: a table's rows, a document's words, a workbook's
 * sheets and formulas, or the PDF or picture itself.
 */
export interface AiFile {
  name: string;
  text?: string;
  // A PDF or a picture, as it is (base64)
  data?: string;
  mediaType?: string;
}

// The most one request can carry (the site's own limit is a little higher)
export const MAX_REQUEST = 4_000_000;

const csvCell = (s: string) => (/[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s);

// Every sheet of a workbook as its values, then its formulas
export function workbookText(json: string): string {
  const wb = parseWorkbook(json);
  const calc = new Calc(wb);
  return wb.sheets
    .map((s, i) => {
      const size = usedSize(s);
      const rows = Array.from({ length: size.rows }, (_, r) => Array.from({ length: size.cols }, (_x, c) => csvCell(toText(calc.value(i, r, c)))).join(','));
      const formulas = Object.entries(s.cells).filter(([, v]) => v.startsWith('='));
      return [
        `Sheet "${s.name}" (columns A to ${colName(Math.max(0, size.cols - 1))}, from row 1)`,
        ...rows,
        ...(formulas.length ? ['', `Formulas in "${s.name}": ${formulas.slice(0, 300).map(([a, v]) => `${a} ${v}`).join('; ')}${formulas.length > 300 ? `; and ${formulas.length - 300} more` : ''}`] : []),
      ].join('\n');
    })
    .join('\n\n');
}

export function aiFile(f: CaseFile): AiFile {
  const picture = /^data:(image\/(?:png|jpeg|gif|webp));base64,(.+)$/s.exec(f.content);
  if (picture) return { name: f.name, mediaType: picture[1], data: picture[2] };
  // A drawn picture (a saved chart or BI report): its labels and figures
  if (/^\s*<svg/i.test(f.content)) {
    const words = [...f.content.matchAll(/<(?:text|title|tspan)[^>]*>([^<]*)</g)].map((m) => m[1].trim()).filter(Boolean);
    return { name: f.name, text: `A picture. The words and figures on it: ${words.join(' | ') || '(none)'}` };
  }
  if (/\.xls[xm]?$/i.test(f.name) && /^\s*\{\s*"sheets"/.test(f.content)) return { name: f.name, text: workbookText(f.content) };
  return { name: f.name, text: fileKind(f.name) === 'image' ? f.content : fileText(f) };
}

// What a message says, with the names of the files that went with it, for the company and the marking
export const turnText = (t: { text: string; files?: string[] }) => `${t.files?.length ? `[Attached: ${t.files.join(', ')}]\n` : ''}${t.text}`;

// The messages as sent: each file's content once, on the last message it was attached to
export function withContents<T extends { role: string; text: string; files?: string[] }>(chat: T[], contentOf: (name: string) => AiFile | undefined): { role: T['role']; text: string; files?: AiFile[] }[] {
  const lastOn = new Map<string, number>();
  chat.forEach((t, i) => t.files?.forEach((n) => lastOn.set(n, i)));
  return chat.map(({ role, text, files }, i) => ({
    role,
    text,
    ...(files?.length && { files: files.map((name) => (lastOn.get(name) === i ? contentOf(name) ?? { name, text: '(This file is no longer on the computer. Ask for it again if you need it.)' } : { name, text: '(Attached again later in the conversation: use that copy.)' })) }),
  }));
}
