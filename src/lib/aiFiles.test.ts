import { describe, expect, it } from 'vitest';
import { STANDARD_ASSESSMENTS } from '../data/mockData';
import { AGENT_QUESTIONS } from '../data/modules/aiAgentTasks';
import { JobPosting, isJobSim } from '../types';
import { AIE_JOB_SIM } from '../data/modules/aieJobSim';
import { simHasAi, withJobAi } from './jobTests';
import { aiFile, withContents } from './aiFiles';
import { displayValue } from './sheetFormat';

const AI_SIM = AIE_JOB_SIM.id;

describe('files given to the AI assistant', () => {
  it('reads a workbook, CSV, text and a document as words', () => {
    const wb = JSON.stringify({ sheets: [{ name: 'Sales', cells: { A1: 'Store', B1: 'Total', A2: 'Leeds', B2: '=2+3' } }] });
    const text = aiFile({ name: 'sales.xlsx', content: wb }).text!;
    expect(text).toContain('Leeds,5');
    expect(text).toContain('B2 =2+3');
    expect(aiFile({ name: 'a.csv', content: 'x,y\n1,2' }).text).toBe('x,y\n1,2');
    expect(aiFile({ name: 'notes.txt', content: 'Call Priya' }).text).toBe('Call Priya');
    expect(aiFile({ name: 'memo.docx', content: '<p>Hello there</p>' }).text).toContain('Hello there');
  });
  it('sends an attached file with its message', () => {
    const [m] = withContents([{ role: 'user', text: 'Check this', files: ['notes.txt'] }], (name) => ({ name, text: 'Call Priya' }));
    expect(m.files).toEqual([{ name: 'notes.txt', text: 'Call Priya' }]);
  });
});

describe('the AI assistant app', () => {
  it('is on every AI test and AI job simulation, and on no ordinary job simulation', () => {
    for (const t of STANDARD_ASSESSMENTS) {
      const ai = t.id === AI_SIM || t.category === 'AI at Work' || t.id === 'test-da-ai' || t.id === 'test-da-sim-ai' || ['AI Engineering', 'AI Strategy'].includes(t.category);
      if (!ai && isJobSim(t)) {
        const q = t.questions[0];
        expect([t.id, q.desktop?.apps.filter((a) => a === 'ai' || a === 'agents')]).toEqual([t.id, []]);
        expect([t.id, /\bAI (assistant|agents?)\b/.test(JSON.stringify([t.description, t.scenario, q.prompt, q.desktop?.phases?.map((p) => p.brief), q.desktop?.inbox]))]).toEqual([t.id, false]);
        expect([t.id, simHasAi(withJobAi(t, { aiMode: 'agents' } as JobPosting))]).toEqual([t.id, false]);
      }
      if (!ai) continue;
      for (const q of t.questions) {
        if (q.type === 'desktop') expect([t.id, q.id, q.desktop!.apps.includes('ai')]).toEqual([t.id, q.id, true]);
        else if (['app', 'code', 'sheet', 'database', 'sql'].includes(q.type)) expect([t.id, q.id, !!q.aiAllowed]).toEqual([t.id, q.id, true]);
      }
    }
    for (const [id, q] of Object.entries(AGENT_QUESTIONS)) expect([id, q.desktop!.apps.includes('ai')]).toEqual([id, true]);
  });
});

it('shows a date in either order, with or without the year', () => {
  const d = '2026-02-04';
  expect(['mmm d', 'd mmm', 'mm/dd', 'dd/mm', 'd mmm yyyy'].map((f) => displayValue(d, f))).toEqual(['Feb 4', '4 Feb', '02/04', '04/02', '4 Feb 2026']);
});
