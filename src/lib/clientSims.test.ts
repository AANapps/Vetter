import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { STANDARD_ASSESSMENTS } from '../data/mockData';
import { JOB_SIM_ANSWERS } from '../data/modules/jobSimAnswers';
import { brokenReferences, nodeExec } from '../data/modules/jobSimHarness';
import { isJobSim } from '../types';
import { CASTS, MADE_UP_FIRST, checkTyped, cleanName, madeUpManager, newClientSim, personaliseSim, readClientList, readPaste, seenStatus, simForClient, swapAll, swapper } from './clientSims';
import { checkDesktop } from './desktop';
import { deskTestsPassed } from './deskCode';
import { xlsxRows } from './documentText';

const SIMS = STANDARD_ASSESSMENTS.filter(isJobSim);
// A name with everything awkward in it: an apostrophe, an ampersand, an accent and quotes
const CLIENT = { company: `O'Brien & "Söns" Ltd`, managerName: 'Dr Zoë Quill-Hart', managerRole: 'Head of Talent' };

describe('client links', () => {
  it('every library job simulation can be sent to a client', () => {
    expect(SIMS.filter((t) => !CASTS[t.id]).map((t) => t.id)).toEqual([]);
  });

  for (const sim of SIMS) {
    describe(sim.title, () => {
      const cast = CASTS[sim.id];
      for (const [label, own] of [['with AI', personaliseSim(sim, CLIENT)], ['as sent', simForClient({ simId: sim.id, ...CLIENT })!]] as const) {
        const q = own.questions[0];
        it(`${label}: no made-up name is left, and the client's are there`, () => {
          const text = JSON.stringify(own);
          const [first, last] = cast.manager.split(' ');
          const old = [sim.scenario!.company, cast.manager, ...(cast.short ?? [])];
          expect(old.filter((n) => text.includes(n))).toEqual([]);
          expect(cast.hosts.filter((h) => text.includes(h))).toEqual([]);
          expect(text.includes(`${first}.${last}`.toLowerCase())).toBe(false);
          expect(text.match(new RegExp(`.{0,20}(?:\\\\n|[^A-Za-z])${first}(?![A-Za-z]).{0,20}`, 'g')) ?? []).toEqual([]);
          expect(own.title).toContain('O’Brien & Söns Ltd');
          expect(q.desktop!.contacts.find((c) => c.name === 'Zoë Quill-Hart')).toMatchObject({ email: expect.stringMatching(/^zoe\.quill\.hart@obrienandsons\./), role: expect.stringContaining('Head of Talent') });
          expect(q.desktop!.phases![0].brief).toMatch(/Your (manager|sponsor): Zoë Quill-Hart, Head of Talent\./);
        });

        it(`${label}: it still marks: the model answer earns every objective mark`, async () => {
          // (Without AI, the Data Analyst's checks still name the sheet its agent would have made, and allow for it missing)
          if (label === 'with AI') expect(brokenReferences(q)).toEqual([]);
          const answer = JSON.stringify(swapAll(JSON.parse(JSON.stringify(JOB_SIM_ANSWERS[sim.id](sim.questions[0].desktop!))), swapper(sim, CLIENT)));
          const passed = q.desktop?.project ? await deskTestsPassed(q.desktop.project, JSON.parse(answer).code ?? {}, nodeExec) : {};
          const results = await checkDesktop(q, answer, passed);
          const written = new Set(q.testCases.filter((tc) => tc.capability || tc.rubric?.length).map((tc) => tc.id));
          expect(results.filter((r) => !written.has(r.id) && !r.passed).map((r) => `${r.description}: got ${r.actual}, wanted ${r.expected}`)).toEqual([]);
        });
      }
    });
  }

  it('leaves the library simulation as it was, and the manager when none is given', () => {
    const da = SIMS.find((t) => t.id === 'test-da-sim')!;
    const own = JSON.stringify(personaliseSim(da, { company: "Hannah's Ridgeway Coffee Shop", managerName: '', managerRole: '' }));
    expect(own).toContain('Hannah’s Ridgeway Coffee Shop');
    expect(own).not.toContain('Hannah’s Hannah’s');
    expect(own).toContain('Hannah Okafor');
    expect(da.scenario!.company).toBe('Ridgeway Coffee');
  });

  it('cleans what is typed', () => {
    const long = 'The International Consolidated Partnership of Accountants Ltd';
    expect(cleanName(long)).toBe(long);
    expect(cleanName('  A\n<b>"x"</b> `$1` ')).toBe('A bx/b 1');
    expect(newClientSim('test-da-sim', { company: ' Acme ', managerName: '', managerRole: '' })).toMatchObject({ company: 'Acme', managerName: madeUpManager('Acme') });
  });

  it('makes up a hiring manager when none is given: the same one each time, and never someone already in a simulation', () => {
    const blank = { company: 'Acme', managerName: ' ', managerRole: '', sim: '' };
    expect(checkTyped(blank, 'test-da-sim').details.managerName).toBe(madeUpManager('acme'));
    expect(new Set(Array.from({ length: 200 }, (_, i) => madeUpManager(`Client ${i}`))).size).toBeGreaterThan(80);
    const text = JSON.stringify(SIMS);
    expect(MADE_UP_FIRST.filter((n) => new RegExp(`\\b${n}\\b`).test(text))).toEqual([]);
  });
});

describe('a list of clients', () => {
  it('reads headings by name, whatever their order, and says what is wrong with a row', () => {
    const list = readClientList(
      [
        ['Clients for January'],
        ['Email', 'First name', 'Last name', 'Company name', 'Job title', 'Job sim'],
        ['s@x.co', 'Sarah', 'Jones', 'Smith & Co', 'Head of Data', ''],
        ['', '', '', '', '', ''],
        ['t@x.co', 'Tom', 'Lee', '', 'CTO', ''],
        ['u@x.co', 'Uma', 'Rai', 'Rai Ltd', '', 'cloud engineer'],
        ['v@x.co', 'Vic', 'Low', 'Low Ltd', '', 'Astronaut'],
      ],
      'test-da-sim'
    );
    expect(list.rows).toHaveLength(4);
    expect(list.rows[0]).toMatchObject({ simId: 'test-da-sim', details: { company: 'Smith & Co', managerName: 'Sarah Jones', managerRole: 'Head of Data' } });
    expect(list.rows[1].problem).toBe('No company name');
    expect(list.rows[2]).toMatchObject({ simId: 'test-sim-cloud-01' });
    expect(list.rows[2].problem).toBeUndefined();
    expect(list.rows[3].problem).toContain('Astronaut');
    expect(() => readClientList([['Name'], ['x']], 'test-da-sim')).toThrow(/Company/);
  });

  it('reads what is pasted into the cells', () => {
    const smith = { company: 'Smith & Co', managerName: 'Sarah Jones', managerRole: 'Head of Data' };
    // Cells from a spreadsheet, from any column, and with headings in any order
    expect(readPaste('Smith & Co\tSarah Jones\tHead of Data\r\n"Rai, Low Ltd"\t\tCTO\r\n')).toEqual([smith, { company: 'Rai, Low Ltd', managerName: '', managerRole: 'CTO' }]);
    expect(readPaste('Sarah Jones\tHead of Data', 1)).toEqual([{ managerName: 'Sarah Jones', managerRole: 'Head of Data' }]);
    expect(readPaste('Job title\tEmail\tCompany\tName\nHead of Data\ts@x.co\tSmith & Co\tSarah Jones')).toEqual([{ ...smith, sim: '' }]);
    // Text
    expect(readPaste('Smith & Co, Sarah Jones, Head of Data')).toEqual([smith]);
    expect(readPaste('Company: Smith & Co\nHiring manager: Sarah Jones\nEmail: s@x.co\nJob title: Head of Data\n\nCompany: Rai Ltd')).toEqual([smith, { company: 'Rai Ltd' }]);
    expect(readPaste('Smith & Co\nRai Ltd')).toEqual([{ company: 'Smith & Co' }, { company: 'Rai Ltd' }]);
    // Ordinary text for one cell
    expect(readPaste('Smith & Co')).toBeNull();
    expect(readPaste('Smith, Jones LLP')).toBeNull();
  });

  it('reads an Excel file as a table', async () => {
    const b = readFileSync(new URL('./__fixtures__/systems.xlsx', import.meta.url));
    const rows = await xlsxRows(b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength) as ArrayBuffer);
    expect(rows).toEqual([['System', 'Owner', 'Users'], ['Helpdesk', 'Support team', '12']]);
  });
});

describe('seenStatus', () => {
  it('is the furthest the client got, whatever they did last', () => {
    expect(seenStatus({})).toBe('none');
    expect(seenStatus({ seen: { opens: 1, openedAt: '2026-12-24' } })).toBe('opened');
    expect(seenStatus({ seen: { opens: 3, openedAt: '2026-12-26', startedAt: '2026-12-24' } })).toBe('started');
    expect(seenStatus({ seen: { openedAt: '2026-12-26', startedAt: '2026-12-25', finishedAt: '2026-12-24' } })).toBe('finished');
  });
});
