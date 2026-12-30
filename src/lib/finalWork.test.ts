import { expect, it } from 'vitest';
import { STANDARD_ASSESSMENTS } from '../data/mockData';
import { emptyDesktop } from './desktop';
import { finalViews, opensWork, sheetViews, workOf } from './finalWork';
import { parseWorkbook } from './spreadsheet';
import { answerRecords, fitted } from './submissions';

const sim = STANDARD_ASSESSMENTS.find((t) => t.questions.some((q) => q.desktop?.apps.includes('bi') && q.desktop.apps.includes('sheet')))!;
const cfg = sim.questions.find((q) => q.desktop)!.desktop!;
const chart = { id: 'c', kind: 'column' as const, ref: 'A1:B3', title: 'Sales' };

it('a desktop left untouched has nothing to show', () => expect(finalViews(cfg, JSON.stringify(emptyDesktop(cfg)), String)).toEqual([]));

it('shows the BI report, the dashboard sheet, saved files and emails, each with where to open it', () => {
  const s = emptyDesktop(cfg);
  const wb = parseWorkbook(s.workbook);
  s.workbook = JSON.stringify({ ...wb, sheets: [...wb.sheets, { name: 'My dashboard', cells: { A1: 'x' }, charts: [chart] }] });
  s.desk = { bi: { charts: [{ id: 'b', title: 'T', source: 'x.csv', kind: 'bar', agg: 'sum' }] } };
  s.myFiles = [{ name: 'Summary.doc', content: 'x' }];
  const views = finalViews(cfg, JSON.stringify(s), String);
  expect(views.map((v) => v.focus.app)).toEqual(['bi', 'sheet', 'files']);
  expect(views[1]).toMatchObject({ label: 'My dashboard', detail: '1 chart', focus: { cell: "'My dashboard'!A1" } });
  expect(views[2].focus.file).toBe('Summary.doc');
});

it('puts sheets with charts first', () => {
  const v = sheetViews({ sheets: [{ name: 'Calc', cells: { A1: '1' } }, { name: 'Dash', cells: {}, charts: [chart] }] }, { sheets: [] }, 'sheet');
  expect(v.map((x) => x.label)).toEqual(['Dash', 'Calc']);
});

it('keeps a big workbook whole, and older answers with an AI chat on the end still open', () => {
  const test = STANDARD_ASSESSMENTS.find((t) => t.questions.some((q) => q.type === 'sheet'))!;
  const q = test.questions.find((x) => x.type === 'sheet')!;
  const work = JSON.stringify({ sheets: [{ name: 'Dash', cells: { A1: 'y'.repeat(50_000) } }] });
  const a = answerRecords(test, { [q.id]: work }, {}, {}, {}, {}).find((x) => x.id === q.id)!;
  expect(a.answer).toBe(work);
  expect(opensWork(workOf({ type: 'sheet', answer: `${work}\n\n--- Used the AI assistant (2 messages) ---\nhi` }))).toBe(true);
});

it('drops only the biggest work when a submission is too large', () => {
  const a = (id: string, n: number) => ({ id, label: id, type: 'sheet' as const, title: '', prompt: '', weight: 1, score: 0, answer: 'x'.repeat(n), feedback: [] });
  const s = fitted({ id: 's', candidateId: 'c', candidateName: '', businessId: 'b', testId: 't', testTitle: '', score: 0, completedAt: '', answers: [a('1', 300_000), a('2', 590_000), a('3', 200_000)] });
  expect(s.answers.map((x) => x.answer.length > 100)).toEqual([true, false, true]);
});
