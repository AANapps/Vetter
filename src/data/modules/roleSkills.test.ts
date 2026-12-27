import { describe, expect, it } from 'vitest';
import { BiChart, BoardItem } from '../../lib/deskApps';
import { DesktopConfig, DesktopState, checkDesktop, emptyDesktop } from '../../lib/desktop';
import { AWAITING_APPROVAL } from '../../lib/libraryVisibility';
import { ROLE_SECTIONS } from '../../lib/testRoles';
import { testSector } from '../../lib/sectors';
import { STANDARD_ASSESSMENTS } from '../mockData';
import { brokenReferences, workDay } from './jobSimHarness';
import { BUSINESS_SKILL_TESTS } from './roleSkillsBusiness';
import { TECH_SKILL_TESTS } from './roleSkillsTech';

/** The role skills tests: solved work earns every objective mark, an untouched desktop earns none. */

const TESTS = [...TECH_SKILL_TESTS, ...BUSINESS_SKILL_TESTS];
type Day = ReturnType<typeof workDay>;

const charts = (day: Day, cs: Omit<BiChart, 'id' | 'source'>[], cfg: DesktopConfig) => day.desk({ bi: { charts: cs.map((c, i) => ({ ...c, id: `c${i}`, source: cfg.files![0].name })) } });
const board = (day: Day, cfg: DesktopConfig, change: Record<string, Partial<BoardItem>>, added: Partial<BoardItem>[]) => {
  const b = cfg.work!.board!.boards[0];
  return day.desk({ board: { items: { [b.id]: [...b.items.map((i) => ({ ...i, ...change[i.id] })), ...added.map((a, i) => ({ id: `N-${i}`, title: 'New', status: 'Backlog', ...a }))] } } });
};

// The objective half of each task, done as a strong candidate would. The library apps' states are what they save
const SOLVED: Record<string, (day: Day, cfg: DesktopConfig) => Day> = {
  'its-ac-t1': (d) => d.app('keystone', { users: { 'sam-okoro': { groups: ['all-staff', 'billing'], licences: ['office', 'billing-suite'] }, 'leah-moss': { licences: [], licenceCount: 0 }, 'eli-grant': { groups: ['all-staff', 'site-plans'] } } }),
  'its-ac-t2': (d) => d.app('keystone', { users: { 'priti-nair': { signedOut: true, resetVia: 'Phone call' } }, devices: { 'lap-208': { wiped: true }, 'lap-219': { owner: 'priti-nair' } } }),
  'net-sw-t1': (d) => d.app('patchbay', { devices: { 'floor-sw': { interfaces: { 'Gi1/0/8': { shutdown: false }, 'Gi1/0/12': { vlan: 10 } } }, core: { interfaces: { 'Te1/1/2': { trunk: [10, 20, 99] } } } }, allSaved: true }),
  'net-sw-t2': (d) => d.app('patchbay', { flows: { stock: 'permit' }, traffic: 'stock:permit payroll:deny web:deny', reach: { hull: true }, allSaved: true }),
  'sa-mp-t1': (d) =>
    d
      .cells('Check', { B2: '=COUNTBLANK(Members!C2:C41)', B3: '=40-COUNTIF(Members!D2:D41,"Adult")-COUNTIF(Members!D2:D41,"Child")-COUNTIF(Members!D2:D41,"Senior")', B4: '=40-SUMPRODUCT(1/COUNTIF(Members!A2:A41,Members!A2:A41))', B5: '=40-B2-B3-B4', B6: '=B5/40' })
      .cells('Mapping', { C2: 1013, C3: 'AD', C4: '2024-04-13' }),
  'sa-mp-t2': (d, c) => board(d, c, { 'FOL-1': { status: 'Passed' }, 'FOL-2': { status: 'Passed' }, 'FOL-3': { status: 'Failed' }, 'FOL-4': { status: 'Passed' } }, [{ type: 'Bug', priority: 'Highest' }]),
  'cl-op-t1': (d) => d.app('cirrus', { services: { 'player-api': { version: '2.8.4' } }, scaling: { player: { min: 4, desired: 6, max: 10 } } }),
  'cl-op-t2': (d) => d.app('cirrus', { buckets: { drafts: { public: false, logging: true } }, firewalls: { db: { open: { p5432: false }, from: { p5432: '10.0.0.0/16' } } }, identities: { 'old-encoder': { keyOff: true } }, instances: { 'encoder-old': { state: 'Stopped' } } }),
  'ux-in-t1': (d) => d.app('framekit', { audit: { until: { contrastPass: true }, 'pay-btn': { goodTarget: true, contrastPass: true } }, uses: { pay: { 'error-message': true } } }),
  'ux-in-t2': (d) => d.app('framekit', { uses: { sessions: { 'main-button': true } }, comments: { c1: { resolved: true, reply: 'In the notes' } } }),
  'ba-pr-t1': (d, c) =>
    charts(d, [
      { title: 'Average days by channel', kind: 'bar', x: 'Channel', y: 'Days', agg: 'avg', sort: 'value-desc' },
      { title: 'Average days by sent back', kind: 'column', x: 'Sent back', y: 'Days', agg: 'avg', sort: 'value-desc' },
      { title: 'Reasons sent back', kind: 'bar', x: 'Reason', y: 'Ref', agg: 'count', sort: 'value-desc', filters: [{ field: 'Sent back', values: ['Yes'] }] },
    ], c),
  'ba-pr-t2': (d, c) => board(d, c, { 'PER-1': { priority: 'High' }, 'PER-2': { priority: 'Low' }, 'PER-3': { priority: 'Highest' }, 'PER-4': { priority: 'Low' } }, [{ type: 'Story' }]),
  'pm-pl-t1': (d) =>
    d
      .cells('Plan', { D2: 1, D3: '=E2+1', D4: '=E2+1', D5: '=MAX(E3,E4)+1', D6: '=E4+1', D7: '=MAX(E5,E6)+1', ...Object.fromEntries([2, 3, 4, 5, 6, 7].map((r) => [`E${r}`, `=D${r}+C${r}-1`])), F2: '=MIN(D3,D4)-E2-1', F3: '=D5-E3-1', F4: '=MIN(D5,D6)-E4-1', F5: '=D7-E5-1', F6: '=D7-E6-1', F7: 0 })
      .cells('What if', { B2: '=Plan!D7+4', B3: '=Plan!D7+MAX(0,2-Plan!F3)' }),
  'pm-pl-t2': (d, c) => board(d, c, { 'W-1': { status: 'Done' }, 'W-2': { status: 'Blocked' } }, [{ type: 'Risk' }]),
  'fa-fc-t1': (d) =>
    d
      .cells('Forecast', Object.fromEntries((['BC', 'CD', 'DE'] as const).flatMap(([p, c]) => [[`${c}2`, `=${p}2*(1+Assumptions!$B$2)`], [`${c}3`, `=${c}2*Assumptions!$B$3`], [`${c}4`, `=Assumptions!$B$4${c === 'E' ? '+Assumptions!$B$5' : ''}`], [`${c}5`, `=${c}3-${c}4`]])))
      .cells('Answers', { B2: '=SUM(Forecast!C5:E5)', B3: '=SUM(Forecast!C2:E2)*0.37-SUM(Forecast!C4:E4)', B4: '=Assumptions!B4/Assumptions!B3' }),
  'fa-fc-t2': (d, c) =>
    charts(d, [
      { title: 'Spend by month', kind: 'line', x: 'Month', y: 'Actual', agg: 'sum', sort: 'label' },
      { title: 'Over budget by department', kind: 'bar', x: 'Department', y: 'Over', agg: 'sum', sort: 'value-desc', filters: [{ field: 'Month', values: ['2026-07', '2026-08', '2026-09'] }] },
    ], c),
  'ac-bk-t1': (d) => d.app('tallybook', { matched: { s1: ['b1', 'b2'] }, tb: { '6500': 14.5, '4900': -22 }, bank: { reconciled: true } }),
  'ac-bk-t2': (d) => d.app('tallybook', { tb: { '0500': 21800, '6400': 550, '6700': 400, '6600': 180, '2150': 1444, '2300': -420, '1300': 1100, '6300': 100 }, reversed: 1 }),
  'dm-ad-t1': (d) => d.app('beacon', { blocked: ['t2', 't4', 't6'], campaigns: { rugs: { budget: 50 }, display: { budget: 20 } }, totalBudget: 80, ads: { ad1: { status: 'In review' } } }),
  'dm-ad-t2': (d, c) =>
    charts(d, [
      { title: 'Visits by channel', kind: 'bar', x: 'Channel', y: 'Visits', agg: 'sum', sort: 'value-desc' },
      { title: 'Revenue by channel', kind: 'bar', x: 'Channel', y: 'Revenue', agg: 'sum', sort: 'value-desc' },
      { title: 'Social visits by week', kind: 'line', x: 'Week', y: 'Visits', agg: 'sum', sort: 'label', filters: [{ field: 'Channel', values: ['Social'] }] },
    ], c),
};

describe('role skills tests', () => {
  for (const t of TESTS) {
    it(`${t.title}: shape, sections and approval`, () => {
      expect(t.questions.filter((q) => q.type === 'case').length).toBe(2);
      expect(t.questions.filter((q) => q.type === 'desktop').length).toBe(2);
      expect(t.questions.slice(-2).every((q) => q.type === 'desktop')).toBe(true);
      expect(t.questions.reduce((n, q) => n + q.weight, 0)).toBe(100);
      expect(new Set(t.questions.map((q) => q.id)).size).toBe(t.questions.length);
      expect(STANDARD_ASSESSMENTS.find((x) => x.id === t.id)?.roles).toEqual(t.roles);
      expect(ROLE_SECTIONS[t.roles![0]]!.flatMap((s) => s.testIds)).toContain(t.id);
      expect(AWAITING_APPROVAL.has(t.id)).toBe(true);
      expect(['tech', 'all']).toContain(testSector(t));
    });
    for (const q of t.questions.filter((x) => x.type === 'desktop'))
      it(`${q.id} ${q.title}: solved earns every objective mark, untouched earns none`, () => {
        const cfg = q.desktop!;
        expect(brokenReferences(q)).toEqual([]);
        for (const n of [1, 2, 3, 4]) expect(q.testCases.some((c) => c.description.startsWith(`Q${n} `)), `Q${n} is marked`).toBe(true);
        const run = (s: DesktopState) => checkDesktop(q, JSON.stringify(s));
        expect(run(emptyDesktop(cfg)).filter((r) => r.passed || (r.credit ?? 0) > 0).map((r) => r.description)).toEqual([]);
        const objective = new Set(q.testCases.filter((c) => !c.rubric?.length).map((c) => c.id));
        expect(run(SOLVED[q.id](workDay(cfg), cfg).state).filter((r) => objective.has(r.id) && !r.passed).map((r) => `${r.description}: got ${r.actual}, wanted ${r.expected}`)).toEqual([]);
      });
  }
});
