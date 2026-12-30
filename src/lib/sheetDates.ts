import { CellValue, dateText, parseNumber, toText } from './sheetValues';

/**
 * Dates and times in the spreadsheet. Cells hold them as text (2026-03-14, 14/03/2026, 14:30), and Excel's arithmetic
 * works on them through its day numbers: 1 is 1 January 1900 and a time is a fraction of a day.
 */

export const DAY_MS = 86400000;
const EPOCH = 25569; // 1970-01-01 as Excel counts days

const DATE = /^(?:(\d{4})[-/](\d{1,2})[-/](\d{1,2})|(\d{1,2})\/(\d{1,2})\/(\d{4}))(?:[ T](\d{1,2}):(\d{2})(?::(\d{2})(?:\.\d+)?)?Z?)?$/;
const TIME = /^(\d{1,2}):(\d{2})(?::(\d{2}))?(?:\s*([ap])\.?m\.?)?$/i;

// A date (or a date and time) Excel would hold as one when typed: not text that merely has a date in it
export function dateNumber(text: string): number | null {
  const c = text.charCodeAt(0);
  if (c < 48 || c > 57) return null;
  const m = DATE.exec(text);
  if (!m) return null;
  const [y, mo, d] = m[1] ? [+m[1], +m[2], +m[3]] : [+m[6], +m[5], +m[4]];
  const t = Date.UTC(y, mo - 1, d);
  const back = new Date(t);
  if (back.getUTCMonth() !== mo - 1 || back.getUTCDate() !== d) return null;
  const secs = (+(m[7] ?? 0)) * 3600 + (+(m[8] ?? 0)) * 60 + +(m[9] ?? 0);
  return t / DAY_MS + EPOCH + secs / 86400;
}
export function timeNumber(text: string): number | null {
  const m = TIME.exec(text.trim());
  if (!m) return null;
  let h = +m[1];
  if (m[4]) h = (h % 12) + (m[4].toLowerCase() === 'p' ? 12 : 0);
  return +m[2] > 59 || +(m[3] ?? 0) > 59 ? null : (h * 3600 + +m[2] * 60 + +(m[3] ?? 0)) / 86400;
}
export const holdsDate = (v: CellValue): v is string => typeof v === 'string' && dateNumber(v) !== null;

// Any value a date function takes, as a day number: a date or time, a date written another way ("14 Mar 2026"), or a number
export function dateSerial(v: CellValue): number | null {
  if (typeof v === 'number') return v;
  if (v === null) return 0;
  if (typeof v !== 'string') return null;
  const t = v.trim();
  const d = dateNumber(t) ?? timeNumber(t);
  if (d !== null) return d;
  const iso = dateText(t);
  return iso ? dateNumber(iso) : parseNumber(t);
}

export function serialParts(n: number): { y: number; m: number; d: number } {
  const t = new Date((Math.floor(n + 1e-9) - EPOCH) * DAY_MS);
  return { y: t.getUTCFullYear(), m: t.getUTCMonth() + 1, d: t.getUTCDate() };
}

const two = (n: number) => String(n).padStart(2, '0');
// A day number as cells hold it: a date, a date and time, or a time alone
export function serialText(n: number, dateOnly = false): string {
  let day = Math.floor(n);
  let secs = Math.round((n - day) * 86400);
  if (secs === 86400) {
    day++;
    secs = 0;
  }
  const time = `${two(Math.floor(secs / 3600))}:${two(Math.floor(secs / 60) % 60)}${secs % 60 ? `:${two(secs % 60)}` : ''}`;
  if (n >= 0 && n < 1 && !dateOnly) return time;
  const p = serialParts(day);
  const date = `${String(p.y).padStart(4, '0')}-${two(p.m)}-${two(p.d)}`;
  return secs && !dateOnly ? `${date} ${time}` : date;
}

// Adding to and taking from dates: a date less a date is days, a date and a number is a date. Null when neither is one
export function dateSum(op: '+' | '-', a: CellValue, b: CellValue): CellValue | undefined {
  const kind = (v: CellValue): ['date' | 'time' | 'number', number] | null => {
    if (typeof v === 'number') return ['number', v];
    if (v === null) return ['number', 0];
    if (typeof v === 'boolean') return ['number', Number(v)];
    if (typeof v !== 'string') return null;
    const n = parseNumber(v);
    if (n !== null) return ['number', n];
    const t = timeNumber(v);
    if (t !== null) return ['time', t];
    const d = dateSerial(v);
    return d === null ? null : ['date', d];
  };
  const x = kind(a);
  const y = kind(b);
  if (!x || !y || (x[0] === 'number' && y[0] === 'number')) return undefined;
  const n = op === '+' ? x[1] + y[1] : x[1] - y[1];
  const dates = [x, y].filter((k) => k[0] === 'date').length;
  if (dates === 1 && !(op === '-' && y[0] === 'date')) return n >= 1 ? serialText(n) : n;
  if (op === '+' && !dates && n >= 0 && n < 1) return serialText(n);
  return n;
}

// ---------- TEXT ----------

const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
const DAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
const PIECES = /"[^"]*"|\\.|_.|\*.|\[[^\]]*\]|am\/pm|a\/p|y+|m+|d+|h+|s+(?:\.0+)?|./gi;

function dateFormat(n: number, fmt: string): string {
  const bits = fmt.match(PIECES) ?? [];
  const p = serialParts(n);
  const secs = Math.round((n - Math.floor(n)) * 86400) % 86400;
  const twelve = bits.some((b) => /^(am\/pm|a\/p)$/i.test(b));
  const h24 = Math.floor(secs / 3600);
  const isUnit = (b: string, u: string) => new RegExp(`^\\[?${u}+`, 'i').test(b);
  return bits
    .map((b, i) => {
      if (b.startsWith('"')) return b.slice(1, -1);
      if (b.startsWith('\\')) return b.slice(1);
      if (/^[_*]./.test(b)) return '';
      const lower = b.toLowerCase();
      if (/^\[h+\]$/.test(lower)) return String(Math.floor(Math.round(n * 86400) / 3600));
      if (/^\[m+\]$/.test(lower)) return String(Math.floor(Math.round(n * 86400) / 60));
      if (/^\[s+\]$/.test(lower)) return String(Math.round(n * 86400));
      if (lower.startsWith('[')) return '';
      if (/^am\/pm$/.test(lower)) return h24 < 12 ? 'AM' : 'PM';
      if (/^a\/p$/.test(lower)) return h24 < 12 ? 'A' : 'P';
      if (/^y+$/.test(lower)) return b.length > 2 ? String(p.y) : String(p.y).slice(-2);
      if (/^d+$/.test(lower)) {
        const name = DAYS[(((Math.floor(n) - 1) % 7) + 7) % 7];
        return b.length === 1 ? String(p.d) : b.length === 2 ? two(p.d) : b.length === 3 ? name.slice(0, 3) : name;
      }
      if (/^h+$/.test(lower)) {
        const h = twelve ? h24 % 12 || 12 : h24;
        return b.length > 1 ? two(h) : String(h);
      }
      if (/^s/.test(lower)) return /^ss/.test(lower) ? two(secs % 60) : String(secs % 60);
      if (/^m+$/.test(lower)) {
        // Minutes when next to hours or seconds, months otherwise
        const units = bits.map((x, j) => ({ x, j })).filter((u) => isUnit(u.x, '[ymdhs]') && !u.x.startsWith('"'));
        const at = units.findIndex((u) => u.j === i);
        const minutes = b.length <= 2 && ((at > 0 && isUnit(units[at - 1].x, 'h')) || (at + 1 < units.length && isUnit(units[at + 1].x, 's')));
        if (minutes) return b.length > 1 ? two(Math.floor(secs / 60) % 60) : String(Math.floor(secs / 60) % 60);
        const name = MONTHS[p.m - 1];
        return b.length === 1 ? String(p.m) : b.length === 2 ? two(p.m) : b.length === 3 ? name.slice(0, 3) : b.length === 5 ? name[0] : name;
      }
      return b;
    })
    .join('');
}

function numberFormat(n: number, fmt: string): string {
  const bits = (fmt.match(/"[^"]*"|\\.|_.|\*.|\[[^\]]*\]|[0#?]|e[+-]|./gi) ?? []).flatMap((b): { lit?: string; b: string }[] => {
    if (b.startsWith('"')) return [{ lit: b.slice(1, -1), b: '' }];
    if (b.startsWith('\\')) return [{ lit: b.slice(1), b: '' }];
    if (/^\[\$/.test(b)) return [{ lit: b.slice(2, -1).replace(/-.*$/, ''), b: '' }];
    if (/^\[/.test(b) || /^\*./.test(b)) return [];
    if (/^_./.test(b)) return [{ lit: ' ', b: '' }];
    return [/^[0#?.,%/]$|^e[+-]$/i.test(b) ? { b } : { lit: b, b: '' }];
  });
  const digit = (x: { b: string }) => /^[0#?]$/.test(x.b);
  if (!bits.some(digit)) return bits.map((x) => x.lit ?? x.b).join('');
  let value = Math.abs(n) * 100 ** bits.filter((x) => x.b === '%').length;
  const exp = bits.findIndex((x) => /^e/i.test(x.b));
  if (exp >= 0) {
    const head = bits.slice(0, exp);
    const dot = head.findIndex((x) => x.b === '.');
    const places = dot < 0 ? 0 : head.slice(dot).filter(digit).length;
    const [mantissa, power] = value.toExponential(places).split('e');
    const zeros = bits.slice(exp).filter(digit).length;
    return `${mantissa}E${power.startsWith('-') ? '-' : bits[exp].b.endsWith('+') ? '+' : ''}${power.replace(/^[-+]/, '').padStart(zeros, '0')}`;
  }
  // A fraction: # ?/?
  const slash = bits.findIndex((x) => x.b === '/');
  if (slash > 0) {
    const most = 10 ** bits.slice(slash + 1).filter(digit).length - 1;
    const whole = bits.slice(0, slash).some((x) => x.lit === ' ') ? Math.floor(value) : 0;
    let best: [number, number] = [0, 1];
    for (let d = 1; d <= most; d++) {
      const top = Math.round((value - whole) * d);
      if (Math.abs(top / d - (value - whole)) < Math.abs(best[0] / best[1] - (value - whole)) - 1e-12) best = [top, d];
    }
    if (best[0] === best[1]) return String(whole + 1);
    return `${whole || !best[0] ? whole : ''}${best[0] ? `${whole ? ' ' : ''}${best[0]}/${best[1]}` : ''}`;
  }
  const dot = bits.findIndex((x) => x.b === '.');
  const intBits = dot < 0 ? bits : bits.slice(0, dot);
  const decBits = dot < 0 ? [] : bits.slice(dot + 1);
  const lastDigit = intBits.map(digit).lastIndexOf(true);
  // Commas between digits group thousands; commas after the last digit divide by a thousand each
  const scale = intBits.slice(lastDigit + 1).filter((x) => x.b === ',').length + (dot < 0 ? 0 : decBits.slice(decBits.map(digit).lastIndexOf(true) + 1).filter((x) => x.b === ',').length);
  const commas = intBits.slice(0, Math.max(lastDigit, 0)).some((x) => x.b === ',');
  value /= 1000 ** scale;
  const places = decBits.filter(digit).length;
  const f = 10 ** places;
  const [whole, frac = ''] = (Math.round(Number((value * f).toPrecision(15))) / f).toFixed(places).split('.');
  let digits = whole === '0' ? '' : whole;
  let shown = 0;
  let out = '';
  const slots = intBits.filter(digit).length;
  let slot = 0;
  const group = (d: string) => {
    const sep = commas && shown && shown % 3 === 0 ? ',' : '';
    shown++;
    out = d + sep + out;
  };
  for (const x of [...intBits].reverse()) {
    if (digit(x)) {
      slot++;
      if (digits) {
        group(digits.slice(-1));
        digits = digits.slice(0, -1);
      } else if (x.b === '0') group('0');
      else if (x.b === '?') out = ` ${out}`;
      if (slot === slots) while (digits) (group(digits.slice(-1)), (digits = digits.slice(0, -1)));
    } else if (x.b === '%') out = `%${out}`;
    else if (x.lit !== undefined) out = x.lit + out;
  }
  if (dot < 0) return out;
  // Decimals: a # drops its trailing zero
  let i = 0;
  const decs = decBits.filter(digit);
  let keep = decs.length;
  while (keep > 0 && decs[keep - 1].b !== '0' && frac[keep - 1] === '0') keep--;
  out += '.';
  for (const x of decBits) {
    if (digit(x)) {
      if (i < keep) out += frac[i];
      else if (x.b === '?') out += ' ';
      i++;
    } else if (x.b === '%') out += '%';
    else if (x.lit !== undefined) out += x.lit;
  }
  return out;
}

// TEXT(value, format) for Excel's number, date, time, percent, currency, fraction and scientific formats
export function textFormat(v: CellValue, fmt: string): string {
  const sections = fmt.match(/(?:"[^"]*"|\\.|[^;])+|(?<=;)(?=;|$)/g) ?? [''];
  if (typeof v === 'boolean') return toText(v);
  const text = typeof v === 'string' ? v : null;
  const n = typeof v === 'number' ? v : v === null ? 0 : (parseNumber(text!) ?? dateNumber(text!.trim()) ?? timeNumber(text!));
  if (n === null) {
    const at = sections[3] ?? (sections.length === 1 && fmt.includes('@') ? fmt : null);
    return at ? at.replace(/"([^"]*)"/g, '$1').replace(/@/g, text!) : text!;
  }
  if (!fmt) return '';
  if (/^general$/i.test(fmt.trim())) return toText(v);
  if (fmt.trim() === '@') return toText(v);
  const bare = fmt.replace(/"[^"]*"|\\.|\[[^\]hms]*\]/gi, '');
  if (/[ymdhs]/i.test(bare.replace(/e[+-]/gi, ''))) return n < 0 ? '#VALUE!' : dateFormat(n, sections[0]);
  // positive;negative;zero
  const own = n < 0 && sections.length > 1;
  const section = own ? sections[1] : n === 0 && sections.length > 2 ? sections[2] : sections[0];
  const out = numberFormat(n, section);
  return n < 0 && !own && /[1-9]/.test(out) ? `-${out}` : out;
}
