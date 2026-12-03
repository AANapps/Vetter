import { describe, expect, it } from 'vitest';
import { DEMO_COMPANY } from '../data/demoCompany';
import { flowsFromModel } from './workflowLanes';
import { interpret } from './workflowTalk';

describe('workflow lanes from the company model', () => {
  const flows = flowsFromModel(DEMO_COMPANY);
  it('turns each demo workflow into a lane diagram, small to large', () => {
    expect(flows.length).toBeGreaterThan(2);
    const sizes = flows.map((f) => f.steps.length);
    expect([...sizes].sort((a, b) => a - b)).toEqual(sizes);
    for (const f of flows) {
      // Every step is right of the steps before it, and no two share a spot
      const spot = new Set(f.steps.map((s) => `${s.lane}:${s.col}:${s.row ?? 0}`));
      expect(spot.size).toBe(f.steps.length);
      for (const s of f.steps) for (const n of s.next ?? []) expect(f.steps.find((x) => x.id === n)!.col).toBeGreaterThan(s.col);
    }
  });
  it('reads the refund workflow: lanes, the agent, the branch labels', () => {
    const r = flows.find((f) => f.id === 'wf-refund')!;
    expect(r.lanes).toEqual(['Customer Support', 'Finance']);
    expect(r.steps.find((s) => s.id === 'ev-refund')!.who).toBe('trigger');
    expect(r.steps.find((s) => s.id === 'ap-refund')!.who).toBe('person');
    expect(Object.values(r.steps.find((s) => s.id === 'dc-amount')!.labels ?? {})).toContain('No');
  });
  it('lets the talk bar change a company workflow by step name', () => {
    const r = flows.find((f) => f.id === 'wf-refund')!;
    const reply = interpret('automate triage, I approve', flows, { flowId: r.id, who: Object.fromEntries(r.steps.map((s) => [s.id, s.who])), when: 'event', days: 3, time: '9:00' });
    expect(reply.kind === 'plan' && reply.change.who['tk-triage']).toBe('approve');
  });
});

import { AUTOMATION_LIBRARY } from '../data/automationLibrary';
import { flowToOps, whoChangeOps, automationsOf } from './workflowLanes';
import { applyOps, emptyModel } from './modelChanges';

describe('automations onto the map', () => {
  const actor = { uid: 'u', name: 'Tester' };
  const lib = AUTOMATION_LIBRARY.find((f) => f.id === 'lib-chase')!;
  const who = Object.fromEntries(lib.steps.map((s) => [s.id, s.who]));
  it('adds a library automation with its departments, systems and draft agents, and reads it back the same', () => {
    const { ops, workflowId } = flowToOps(emptyModel('c', 'Co'), lib, who, { when: 'every', days: 3, time: '9:00' }, actor);
    const m = applyOps(emptyModel('c', 'Co'), ops);
    expect(m.nodes.filter((n) => n.kind === 'agent').length).toBe(3);
    expect(m.nodes.filter((n) => n.kind === 'department').map((n) => n.name)).toEqual(['Finance', 'Sales']);
    const back = automationsOf(m).find((f) => f.id === workflowId)!;
    expect(back.steps.length).toBe(lib.steps.length);
    expect(back.when).toBe('every');
    expect(back.steps.filter((s) => s.who === 'approve').length).toBe(1);
  });
  it('reuses what the map already has', () => {
    const first = applyOps(emptyModel('c', 'Co'), flowToOps(emptyModel('c', 'Co'), lib, who, { when: 'event', days: 3, time: '9:00' }, actor).ops);
    const again = flowToOps(first, lib, who, { when: 'event', days: 3, time: '9:00' }, actor).ops;
    expect(again.filter((o) => o.after && 'kind' in o.after && (o.after.kind === 'department' || o.after.kind === 'application')).length).toBe(0);
  });
  it('saves who-does-what changes back to the map', () => {
    const { ops, workflowId } = flowToOps(emptyModel('c', 'Co'), lib, who, { when: 'event', days: 3, time: '9:00' }, actor);
    const m = applyOps(emptyModel('c', 'Co'), ops);
    const flow = automationsOf(m).find((f) => f.id === workflowId)!;
    const escalate = flow.steps.find((s) => s.name.startsWith('Call'))!;
    const reminder = flow.steps.find((s) => s.name === 'Send a reminder')!;
    const next = { ...Object.fromEntries(flow.steps.map((s) => [s.id, s.who])), [escalate.id]: 'agent' as const, [reminder.id]: 'person' as const };
    const m2 = applyOps(m, whoChangeOps(m, flow, next, { when: 'daily', days: 3, time: '8:00' }, actor));
    const f2 = automationsOf(m2).find((f) => f.id === workflowId)!;
    expect(f2.steps.find((s) => s.id === escalate.id)!.who).toBe('agent');
    expect(f2.steps.find((s) => s.id === reminder.id)!.who).toBe('person');
    expect(f2.when).toBe('daily');
  });
});

import { agentToOps, withAgentProfiles } from './workflowLanes';
import { AGENT_LIBRARY } from '../data/agentLibrary';
import { addEdgeOp, addNodeOp, createEdge, createNode } from './modelChanges';

describe('example agents onto the map', () => {
  const actor = { uid: 'u', name: 'Tester' };
  const ex = AGENT_LIBRARY.find((a) => a.id === 'ag-invoices')!;
  it('adds a draft agent with its systems, scopes and hand-over, reusing what the map has', () => {
    const base = applyOps(emptyModel('c', 'Co'), [addNodeOp(createNode({ kind: 'application', name: 'xero', description: '' }, actor))]);
    const { ops, agentId } = agentToOps(base, ex, { write: { Outlook: false }, approves: true }, actor);
    const m = applyOps(base, ops);
    const agent = m.nodes.find((n) => n.id === agentId)!;
    expect(agent.agent?.approval?.state).toBe('draft');
    expect(m.nodes.filter((n) => n.name.toLowerCase() === 'xero')).toHaveLength(1);
    expect(agent.agent!.scopes.map((s) => s.access)).toEqual(['read', 'read']);
    expect(m.nodes.find((n) => n.id === agent.agent!.escalatesTo)?.name).toBe('Finance manager');
    expect(agent.agent!.instructions).toContain('approves before');
  });
  it('gives agents the map AI adds a profile, so they are listed', () => {
    const a = createNode({ kind: 'agent', name: 'Triage bot', description: 'Sorts tickets' }, actor);
    const sys = createNode({ kind: 'application', name: 'Zendesk', description: '' }, actor);
    const ops = withAgentProfiles([addNodeOp(a), addNodeOp(sys), addEdgeOp(createEdge({ source: a.id, target: sys.id, kind: 'access', access: 'read' }, actor))]);
    const m = applyOps(emptyModel('c', 'Co'), ops);
    expect(m.nodes.find((n) => n.id === a.id)!.agent?.scopes).toEqual([{ systemId: sys.id, access: 'read', detail: '' }]);
  });
});

import { deleteAutomationOps, agentsOnlyIn } from './workflowLanes';

describe('deleting an automation', () => {
  const actor = { uid: 'u', name: 'Tester' };
  it('removes the workflow, its steps and links, and its own agents when asked; departments and tools stay', () => {
    const lib = AUTOMATION_LIBRARY.find((f) => f.id === 'lib-chase')!;
    const who = Object.fromEntries(lib.steps.map((s) => [s.id, s.who]));
    const { ops, workflowId } = flowToOps(emptyModel('c', 'Co'), lib, who, { when: 'event', days: 3, time: '9:00' }, actor);
    const m = applyOps(emptyModel('c', 'Co'), ops);
    const agents = agentsOnlyIn(m, workflowId).length;
    expect(agents).toBeGreaterThan(0);
    const kept = applyOps(m, deleteAutomationOps(m, workflowId, false));
    expect(kept.nodes.some((n) => n.id === workflowId || n.workflowId === workflowId)).toBe(false);
    expect(kept.nodes.filter((n) => n.kind === 'agent')).toHaveLength(agents);
    const gone = applyOps(m, deleteAutomationOps(m, workflowId, true));
    expect(gone.nodes.some((n) => n.kind === 'agent')).toBe(false);
    expect(gone.nodes.some((n) => n.kind === 'department')).toBe(true);
    const ids = new Set(gone.nodes.map((n) => n.id));
    expect(gone.edges.every((e) => ids.has(e.source) && ids.has(e.target))).toBe(true);
  });
});
