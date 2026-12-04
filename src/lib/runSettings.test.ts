import { describe, expect, it } from 'vitest';
import type { Flow } from '../components/WorkflowExplorer';
import { flowToOps } from './workflowLanes';
import { applyOps, emptyModel, updateNodeOp } from './modelChanges';
import { readRunSettings, runChecks, runSettingsOps } from './runSettings';

describe('how an automation runs', () => {
  const actor = { uid: 'u', name: 'Tester' };
  const flow: Flow = {
    id: 'x',
    size: '',
    title: 'New Excel lead to a board item',
    blurb: '',
    lanes: ['Sales'],
    steps: [
      { id: 't', name: 'New row in the leads sheet', lane: 0, col: 0, tool: 'Excel', minutes: 0, who: 'trigger', next: ['a'] },
      { id: 'a', name: 'Create the item', lane: 0, col: 1, tool: 'Sales board', minutes: 2, who: 'agent' },
    ],
  };
  const { ops, workflowId } = flowToOps(emptyModel('c', 'Co'), flow, { t: 'trigger', a: 'agent' }, { when: 'event', days: 3, time: '9:00' }, actor);
  const m = applyOps(emptyModel('c', 'Co'), ops);

  it('starts from the trigger’s tool: Excel is checked on a timer, never instantly', () => {
    const s = readRunSettings(m, workflowId);
    expect(s.source).toBe('Excel');
    expect(s.frequency).toBe('15m');
    expect(s.target).toBe('Sales board');
    expect(s.newMeans).toBe('A new row is added');
    const labels = runChecks(m, workflowId).map((i) => `${i.key}:${i.state}`);
    expect(labels).toEqual(expect.arrayContaining(['run:freq:ok', 'run:watch:warning', 'run:match:warning', 'run:fields:warning']));
    expect(runChecks(m, workflowId, { ...s, frequency: 'instant' }).find((i) => i.key === 'run:freq')?.state).toBe('problem');
  });

  it('saves on the map and reads back the same', () => {
    const s = { ...readRunSettings(m, workflowId), frequency: '5m' as const, watches: 'Leads.xlsx › Sheet1 › table Leads', matchOn: 'Email', fields: [{ from: 'Company', to: 'Item name' }], onError: 'stop' as const };
    const saved = applyOps(m, runSettingsOps(m, workflowId, s));
    expect(readRunSettings(saved, workflowId)).toEqual(s);
    expect(runChecks(saved, workflowId).every((i) => i.state === 'ok')).toBe(true);
    // Nothing changed: no ops
    expect(runSettingsOps(saved, workflowId, s)).toEqual([]);
    // A schedule goes on the trigger too, and the timer setting comes off
    const daily = applyOps(saved, runSettingsOps(saved, workflowId, { ...s, frequency: 'daily', time: '7:30' }));
    expect(daily.nodes.find((n) => n.workflowId === workflowId && n.kind === 'event')?.metadata.Schedule).toBe('Every day at 7:30');
    expect(daily.nodes.find((n) => n.id === workflowId)?.metadata.Checks).toBeUndefined();
    expect(readRunSettings(daily, workflowId).frequency).toBe('daily');
  });
});

describe('when it runs, from the prompt and the trigger', () => {
  const actor = { uid: 'u', name: 'Tester' };
  const flow: Flow = {
    id: 'y',
    size: '',
    title: 'Weekly chase',
    blurb: '',
    lanes: ['Finance'],
    steps: [
      { id: 't', name: 'Every Monday and Tuesday at 9am', lane: 0, col: 0, tool: 'Schedule', minutes: 0, who: 'trigger', next: ['a'] },
      { id: 'a', name: 'Chase late invoices', lane: 0, col: 1, tool: 'Xero', minutes: 2, who: 'agent' },
    ],
  };
  const { ops, workflowId } = flowToOps(emptyModel('c', 'Co'), flow, { t: 'trigger', a: 'agent' }, { when: 'event', days: 3, time: '9:00' }, actor);
  const m = applyOps(emptyModel('c', 'Co'), ops);
  it('shows the days the trigger names, and keeps them once saved', () => {
    const s = readRunSettings(m, workflowId);
    expect(s).toMatchObject({ frequency: 'weekly', weekdays: [0, 1], time: '9:00' });
    const saved = applyOps(m, runSettingsOps(m, workflowId, s));
    expect(saved.nodes.find((n) => n.id === workflowId)?.metadata.Runs).toBe('Every Monday and Tuesday at 9:00');
    expect(readRunSettings(saved, workflowId)).toMatchObject({ frequency: 'weekly', weekdays: [0, 1] });
  });
  it('falls back to what was asked for', () => {
    const plain = applyOps(m, [updateNodeOp(m, m.nodes.find((n) => n.workflowId === workflowId && n.kind === 'event')!.id, { name: 'Start', description: 'Start' })]);
    expect(readRunSettings(plain, workflowId, 'chase late invoices every Thursday at 4pm')).toMatchObject({ frequency: 'weekly', weekdays: [3], time: '16:00' });
  });
});
