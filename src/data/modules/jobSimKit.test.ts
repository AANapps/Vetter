import { describe, expect, it } from 'vitest';
import { JobSimSpec, jobSimulation } from './jobSimKit';

const base: JobSimSpec = {
  testId: 't',
  questionId: 'q',
  role: 'Data Analyst',
  company: 'Acme',
  day: 'Monday at Acme',
  description: '',
  skillsTested: [],
  roles: [],
  category: 'Data Analysis' as JobSimSpec['category'],
  scenario: '',
  briefing: '',
  briefs: { core: 'Import the file.' },
  desktop: { user: { name: 'You', email: 'you@acme.test', role: 'Analyst' }, company: 'Acme', time: 'Mon 09:00', apps: ['mail', 'sheet'], contacts: [], inbox: [] },
  checks: [
    ['core', 'Imported', 'sheet:=A1', 'x'],
    ['core', 'Exported', 'sent:a@acme.test', 'true'],
  ],
};

describe('focused job simulation', () => {
  it('has only the parts asked for, timed to them', () => {
    const test = jobSimulation({ ...base, parts: [{ id: 'core', title: 'Import and export contacts', minutes: 15 }], title: 'Data Analyst Job Simulation: Import and export' });
    const q = test.questions[0];
    expect(q.desktop?.phases?.map((p) => p.title)).toEqual(['Import and export contacts']);
    expect(q.timeLimitMinutes).toBe(17);
    expect(q.testCases[0].description.startsWith('1.1')).toBe(true);
    expect(test.title).toBe('Data Analyst Job Simulation: Import and export');
  });

  it('rejects a check in a part the day lacks', () => {
    expect(() => jobSimulation({ ...base, parts: [{ id: 'core', title: 'Import', minutes: 10 }], checks: [...base.checks, ['report', 'Report', 'sent:a@acme.test', 'true']] })).toThrow(/isn't a part/);
  });

  it('still requires all five parts without a focus', () => {
    expect(() => jobSimulation(base)).toThrow(/nothing marked in curveball/);
  });
});
