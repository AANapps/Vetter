import { Calc, Workbook, cellAddr, parseAddr, setCells } from './spreadsheet';
import { displayValue } from './sheetFormat';

/** Find and Replace in the spreadsheet, as Excel does it: one at a time or all at once, with * ? and ~ wildcards. */

export interface FindOptions {
  find: string;
  matchCase: boolean;
  whole: boolean;
  // What's searched: the typed contents (formulas) or what the cells show
  lookIn: 'formulas' | 'values';
  within: 'sheet' | 'workbook' | 'selection';
  by: 'rows' | 'columns';
  area?: { sheet: number; r1: number; c1: number; r2: number; c2: number } | null;
}
export interface Hit {
  sheet: number;
  r: number;
  c: number;
}

export function pattern(o: Pick<FindOptions, 'find' | 'matchCase' | 'whole'>, all = false): RegExp {
  const body = o.find.replace(/~([*?~])|([*?])|[.+^${}()|[\]\\]/g, (m, escaped, wild) => (escaped ? `\\${escaped}` : wild === '*' ? '[\\s\\S]*' : wild === '?' ? '[\\s\\S]' : `\\${m}`));
  return new RegExp(o.whole ? `^(?:${body})$` : body, `${all ? 'g' : ''}${o.matchCase ? '' : 'i'}`);
}

// Every matching cell in search order. Rows a filter hides are left alone
export function findCells(wb: Workbook, calc: Calc, sheet: number, o: FindOptions): Hit[] {
  if (!o.find) return [];
  const re = pattern(o);
  const area = o.within === 'selection' ? o.area : null;
  const sheets = o.within === 'workbook' ? wb.sheets.map((_, i) => i) : [area?.sheet ?? sheet];
  return sheets.flatMap((s) => {
    const hidden = calc.hiddenRows(s);
    return Object.entries(wb.sheets[s]?.cells ?? {})
      .flatMap(([a, raw]): Hit[] => {
        const p = parseAddr(a)!;
        if (raw === '' || hidden.has(p.r)) return [];
        if (area && (p.r < area.r1 || p.r > area.r2 || p.c < area.c1 || p.c > area.c2)) return [];
        return re.test(o.lookIn === 'values' ? displayValue(calc.value(s, p.r, p.c), wb.sheets[s].formats?.[a]) : raw) ? [{ sheet: s, ...p }] : [];
      })
      .sort((x, y) => (o.by === 'rows' ? x.r - y.r || x.c - y.c : x.c - y.c || x.r - y.r));
  });
}

// The match after (or before) a cell, going round to the start again
export function nextHit(hits: Hit[], from: Hit, by: FindOptions['by'], back = false): Hit | undefined {
  const order = (a: Hit, b: Hit) => a.sheet - b.sheet || (by === 'rows' ? a.r - b.r || a.c - b.c : a.c - b.c || a.r - b.r);
  if (back) return hits.filter((h) => order(h, from) < 0).pop() ?? hits[hits.length - 1];
  return hits.find((h) => order(h, from) > 0) ?? hits[0];
}

export const replaceIn = (raw: string, o: FindOptions, replacement: string) => raw.replace(pattern(o, true), (m) => (m === '' ? '' : replacement));

// The workbook with these cells' matches replaced, and how many cells changed
export function replaceHits(wb: Workbook, hits: Hit[], o: FindOptions, replacement: string): { wb: Workbook; count: number } {
  let next = wb;
  let count = 0;
  for (const s of new Set(hits.map((h) => h.sheet))) {
    const updates: Record<string, string> = {};
    for (const h of hits) {
      if (h.sheet !== s) continue;
      const a = cellAddr(h.r, h.c);
      const raw = wb.sheets[s].cells[a] ?? '';
      const to = replaceIn(raw, o, replacement);
      if (to !== raw) updates[a] = to;
    }
    count += Object.keys(updates).length;
    next = setCells(next, s, updates);
  }
  return { wb: next, count };
}
