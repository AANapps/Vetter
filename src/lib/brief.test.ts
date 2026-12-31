import { describe, expect, it } from 'vitest';
import { STANDARD_ASSESSMENTS } from '../data/mockData';
import { isJobSim } from '../types';
import { desktopApps, hasDirectory } from './desktop';
import { plainBrief, readBrief, sentences } from './brief';

const APPS = ['mail', 'sheet', 'bi', 'browser', 'files'];
const steps = (b: string, apps = APPS) => readBrief(b, apps).filter((p) => p.kind === 'step');

describe('briefs', () => {
  it('reads a step’s title, where it’s done and its bullets', () => {
    expect(readBrief('Read **Hannah’s email** first.\n1. Analysis [sheet › Summary sheet + bi]: fill it in.\n- **C**: sales\n- D', APPS)).toEqual([
      { kind: 'text', text: 'Read **Hannah’s email** first.', places: [{ app: 'mail' }] },
      { kind: 'step', n: 1, title: 'Analysis', text: 'Fill it in.', bullets: ['**C**: sales', 'D'], places: [{ app: 'sheet', at: 'Summary sheet' }, { app: 'bi' }] },
    ]);
  });
  it('splits a plain paragraph into steps and works out where', () => {
    const s = steps('Read Dan’s email. On the Results sheet, fill in B2, e.g. The uplift. Reply to Priya.');
    expect(s.map((p) => p.text)).toEqual(['Read Dan’s email.', 'On the Results sheet, fill in B2, e.g. The uplift.', 'Reply to Priya.']);
    expect(s.map((p) => p.places)).toEqual([[{ app: 'mail' }], [{ app: 'sheet', at: 'Results sheet' }], [{ app: 'mail' }]]);
  });
  it('never sends anyone to an app the desktop hasn’t got', () => expect(steps('1. Look [sql]: query it.\n2. Ask: email Jo.', ['sheet']).map((p) => p.places)).toEqual([[], []]));
  it('lists a step written as several sentences', () => expect(steps('1. Forecast: do this. Then that.')[0]).toMatchObject({ text: '', bullets: ['Do this.', 'Then that.'] }));
  it('reads the briefing’s facts', () => expect(readBrief('You’re Jo.\n\nYour manager: Al, Lead.', APPS, {}, true)[1]).toEqual({ kind: 'fact', label: 'Your manager', text: 'Al, Lead.' }));
  it('gives plain words', () => expect(plainBrief('1. Data [sheet › X]: **fix** it')).toBe('1. Data: fix it'));
  it('keeps every sentence', () => expect(sentences('A b. C d? E.').join(' ')).toBe('A b. C d? E.'));

  for (const sim of STANDARD_ASSESSMENTS.filter(isJobSim)) {
    it(`${sim.id}: no crowded step, and nothing left in brackets`, () => {
      const d = sim.questions[0].desktop!;
      const apps = desktopApps(d.apps, d.apps.includes('ai'), hasDirectory(d)).map(String);
      for (const p of d.phases!.filter((x) => x.scored)) {
        const parts = readBrief(p.brief, apps);
        expect(parts.some((x) => x.kind === 'step')).toBe(true);
        for (const x of parts) if (x.kind === 'step') expect(`${x.title}${x.text}${x.bullets}`).not.toMatch(/ › |\[\w+\]/);
      }
    });
  }
});
