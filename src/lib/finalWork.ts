import type { DeskFocus } from '../components/Desktop';
import type { AnswerRecord } from './submissions';
import { DesktopConfig, emptyDesktop, parseDesktop } from './desktop';
import { Workbook, parseWorkbook } from './spreadsheet';

/**
 * What a candidate made, for the company reviewing it (user, 2026-12-30): their BI report, their workbook's dashboard
 * sheets, documents, pictures, apps and emails, each with where to open it in their desktop. Finished views come first.
 */
export interface FinalView {
  key: string;
  label: string;
  detail?: string;
  focus: Omit<DeskFocus, 'n'>;
}

const count = (n: number, one: string) => `${n} ${n === 1 ? one : `${one}s`}`;
const same = (a: unknown, b: unknown) => JSON.stringify(a ?? null) === JSON.stringify(b ?? null);

// Work that needs its own app to look at, kept as the app's saved state rather than words
export const HANDS_ON = ['desktop', 'sheet', 'database', 'app'];
const AI_MARKER = '\n\n--- Used the AI assistant (';

// The saved work, without the AI conversation older results kept on the end of it
export function workOf(a: Pick<AnswerRecord, 'answer' | 'type'>): string {
  const at = HANDS_ON.includes(a.type) ? a.answer.indexOf(AI_MARKER) : -1;
  return at < 0 ? a.answer : a.answer.slice(0, at);
}

export function opensWork(text: string): boolean {
  try {
    const v = JSON.parse(text);
    return !!v && typeof v === 'object';
  } catch {
    return false;
  }
}

// A workbook's sheets worth opening: those with charts first (the dashboards), then others they added or changed
export function sheetViews(now: Workbook, start: Workbook, app: string): FinalView[] {
  const views = now.sheets.flatMap((s): (FinalView & { charts: number })[] => {
    const before = start.sheets.find((x) => x.name === s.name);
    if (before && same(before, s)) return [];
    const charts = s.charts?.length ?? 0;
    return [{ key: `${app}:${s.name}`, label: s.name, detail: charts ? count(charts, 'chart') : before ? 'worksheet' : 'new sheet', focus: { app, cell: `'${s.name}'!A1` }, charts }];
  });
  return views.sort((a, b) => b.charts - a.charts).map(({ charts: _, ...v }) => v);
}

// labelOf names an app as the desktop does
export function finalViews(cfg: DesktopConfig, answer: string, labelOf: (app: string) => string): FinalView[] {
  const state = parseDesktop(answer, cfg);
  const start = emptyDesktop(cfg);
  const desk = state.desk ?? {};
  const views: FinalView[] = [];
  const bi = desk.bi?.charts;
  if (bi?.length && !same(bi, cfg.work?.bi?.charts)) views.push({ key: 'bi', label: cfg.work?.bi?.name ?? 'BI report', detail: count(bi.length, 'visual'), focus: { app: 'bi' } });
  if (cfg.apps.includes('sheet') && state.workbook !== start.workbook) views.push(...sheetViews(parseWorkbook(state.workbook), parseWorkbook(start.workbook), 'sheet'));
  for (const c of cfg.customApps ?? []) if (state.appStates[c.id]) views.push({ key: c.id, label: c.label, focus: { app: c.id } });
  for (const f of state.myFiles ?? []) views.push({ key: `file:${f.name}`, label: f.name, detail: 'saved file', focus: { app: 'files', file: f.name } });
  if (cfg.apps.includes('sql') && state.database !== start.database) views.push({ key: 'sql', label: labelOf('sql'), focus: { app: 'sql' } });
  if (cfg.apps.includes('code') && Object.keys(state.code).length) views.push({ key: 'code', label: labelOf('code'), focus: { app: 'code' } });
  if (state.sent.length) views.push({ key: 'mail', label: 'Emails sent', detail: `${state.sent.length}`, focus: { app: 'mail', mail: true } });
  for (const app of Object.keys(desk)) if (app !== 'bi' && app !== 'kb' && cfg.apps.includes(app)) views.push({ key: app, label: labelOf(app), focus: { app } });
  return views;
}
