import { dateNumber, holdsDate, serialText, textFormat, timeNumber } from './sheetDates';
import { CellValue, dateText, formatGeneral, isErr, parseNumber, toText } from './sheetValues';

/**
 * How a cell's value is shown: Excel's number formats. A format is one of four short names (as first saved in answers)
 * or an Excel format code, such as dd/mm/yyyy or £#,##0.000. It never changes the value, only how it reads.
 */

export type CellFormat = 'general' | 'number' | 'currency' | 'percent' | (string & {});

const NAMED: Record<string, string> = { general: 'General', number: '#,##0.00', currency: '£#,##0.00', percent: '0.0%' };
export const formatCode = (f: CellFormat = 'general') => NAMED[f] ?? f;

export type FormatKind = 'general' | 'number' | 'currency' | 'accounting' | 'date' | 'time' | 'percent' | 'fraction' | 'scientific' | 'text';

// The code without the parts that are only text: "quoted", \x, [Red], and the _x and *x spacing
const bare = (code: string) => code.replace(/"[^"]*"|\\.|\[[^\]hms]*\]|_.|\*./gi, '');

export function formatKind(f: CellFormat = 'general'): FormatKind {
  const code = formatCode(f);
  const b = bare(code);
  if (!code || /^general$/i.test(code.trim())) return 'general';
  if (code.trim() === '@') return 'text';
  if (/e[+-]/i.test(b)) return 'scientific';
  if (/[yd]/i.test(b)) return 'date';
  if (/[hs]/i.test(b)) return 'time';
  if (/m/i.test(b)) return 'date';
  if (b.includes('%')) return 'percent';
  if (/[#0?]\s*\/\s*[#0?\d]/.test(b)) return 'fraction';
  if (/[£$€¥]/.test(code)) return code.includes('* ') ? 'accounting' : 'currency';
  return 'number';
}

export const FORMATS = {
  shortDate: 'dd/mm/yyyy',
  longDate: 'dd mmmm yyyy',
  time: 'hh:mm:ss',
  accounting: '_-£* #,##0.00_-;-£* #,##0.00_-;_-£* "-"??_-;_-@_-',
  comma: '#,##0.00',
  fraction: '# ?/?',
  scientific: '0.00E+00',
  text: '@',
};

export function displayValue(v: CellValue, format: CellFormat = 'general'): string {
  if (isErr(v)) return v.code;
  const kind = formatKind(format);
  if (v === null || typeof v === 'boolean' || kind === 'general' || kind === 'text') return toText(v);
  // Dates are held as text; other text (a heading, a number typed after ') is shown as it is
  if (typeof v === 'string' && dateNumber(v) === null && timeNumber(v) === null) return v;
  if (typeof v === 'number') {
    if (!Number.isFinite(v)) return formatGeneral(v);
    if (format === 'percent') return `${(v * 100).toLocaleString('en-GB', { minimumFractionDigits: 1, maximumFractionDigits: 1 })}%`;
    if ((kind === 'date' || kind === 'time') && v < 0) return '########';
  }
  return textFormat(v, formatCode(format));
}

// Numbers sit on the right, and so does a date once it's been given a date format
export const alignsRight = (v: CellValue, format: CellFormat = 'general') => typeof v === 'number' || (typeof v === 'string' && !['general', 'text'].includes(formatKind(format)) && (holdsDate(v) || timeNumber(v) !== null));

// [Red] in the part of the code that applies to this value
export const formatColour = (v: CellValue, format: CellFormat = 'general'): string | undefined => {
  if (typeof v !== 'number' || !format.includes('[')) return undefined;
  const parts = format.split(';');
  const own = v < 0 && parts.length > 1 ? parts[1] : v === 0 && parts.length > 2 ? parts[2] : parts[0];
  return /\[red\]/i.test(own) ? '#ff0000' : undefined;
};

// ---------- Decimal places ----------

const MOST = 15;
// The digits of one part of a code, past anything that's only text
const DIGITS = /("[^"]*"|\\.|\[[^\]]*\]|_.|\*.)|([#0?,]*0)(?:\.([#0?]+))?/g;

export const decimalsIn = (format: CellFormat): number => {
  for (const m of formatCode(format).split(';')[0].matchAll(DIGITS)) if (m[2] !== undefined) return m[3]?.length ?? 0;
  return 0;
};

export function withDecimals(format: CellFormat, places: number): CellFormat {
  const n = Math.max(0, Math.min(MOST, places));
  return formatCode(format)
    .split(';')
    .map((part) => {
      let done = false;
      return part.replace(DIGITS, (all, text, whole) => {
        if (text !== undefined || done) return all;
        done = true;
        return whole + (n ? `.${'0'.repeat(n)}` : '');
      });
    })
    .join(';');
}

// Increase or Decrease Decimal on one cell. General starts from the decimals it's showing; dates, text and fractions
// have none to move
export function stepDecimals(format: CellFormat, by: 1 | -1, v: CellValue): CellFormat {
  const kind = formatKind(format);
  if (['date', 'time', 'text', 'fraction'].includes(kind)) return format;
  if (kind !== 'general') return withDecimals(format, decimalsIn(format) + by);
  if (typeof v === 'string' || typeof v === 'boolean' || isErr(v)) return format;
  const shown = /^-?\d+(?:\.(\d+))?$/.exec(typeof v === 'number' ? formatGeneral(v) : '0');
  if (!shown) return withDecimals(FORMATS.scientific, 2 + by);
  return withDecimals('0', (shown[1]?.length ?? 0) + by);
}

// ---------- Typing ----------

// What Excel makes of a typed entry in a cell with no format: 14 Mar 2026 becomes a date, £5.50 currency, 12% a percentage
export function typedEntry(raw: string, format: CellFormat = 'general'): { raw: string; format?: CellFormat } {
  const kind = formatKind(format);
  const t = raw.trim();
  // A Text cell keeps 007 as it was typed
  if (kind === 'text') return parseNumber(t) !== null && !raw.startsWith("'") ? { raw: `'${raw}` } : { raw };
  if (/^\d{1,2}[\s-]+[a-z]{3,9}[\s-,]+\d{2,4}$/i.test(t) || /^[a-z]{3,9}\s+\d{1,2},?\s+\d{4}$/i.test(t) || /^\d{1,2}-\d{1,2}-\d{4}$/.test(t) || /^\d{1,2}\/\d{1,2}\/\d{2}$/.test(t)) {
    const iso = dateText(t);
    if (iso) return { raw: iso, ...(kind === 'general' && { format: /[a-z]/i.test(t) ? 'dd-mmm-yy' : FORMATS.shortDate }) };
  }
  if (kind !== 'general' || parseNumber(t) === null) return { raw };
  const places = /\.(\d+)/.exec(t)?.[1].length ?? 0;
  const money = /^[-+]?([£$€])/.exec(t)?.[1];
  if (money) return { raw, format: `${money}#,##0${places ? '.00' : ''}` };
  if (t.endsWith('%')) return { raw, format: places ? '0.00%' : '0%' };
  if (t.includes(',')) return { raw, format: places ? '#,##0.00' : '#,##0' };
  return { raw };
}

// Today or now as a cell holds it (Ctrl+; and Ctrl+Shift+;)
export const stamp = (what: 'date' | 'time', now = new Date()) => {
  const day = Date.UTC(now.getFullYear(), now.getMonth(), now.getDate()) / 86400000 + 25569;
  return what === 'date' ? serialText(day) : serialText((now.getHours() * 60 + now.getMinutes()) / 1440);
};
