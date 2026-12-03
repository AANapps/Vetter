import { describe, expect, it } from 'vitest';
import { AUTOMATION_LIBRARY } from '../data/automationLibrary';
import { flowToOps } from './workflowLanes';
import { addEdgeOp, addNodeOp, applyOps, createEdge, createNode, emptyModel, updateNodeOp } from './modelChanges';
import { brokenItems, connectedTools, notConnected } from './flowHealth';

describe('is it working', () => {
  const actor = { uid: 'u', name: 'Tester' };
  const lib = AUTOMATION_LIBRARY.find((f) => f.id === 'lib-report')!;
  const who = Object.fromEntries(lib.steps.map((s) => [s.id, s.who]));
  const { ops, workflowId } = flowToOps(emptyModel('c', 'Co'), lib, who, { when: 'weekly', days: 3, time: '9:00' }, actor);
  const m = applyOps(emptyModel('c', 'Co'), ops);
  const tool = (name: string) => m.nodes.find((n) => n.name === name)!.id;
  it('names the tools an automation and its agents use that aren’t connected', () => {
    expect(notConnected(m, workflowId, connectedTools(m, [])).sort()).toEqual(['Google Sheets', 'HubSpot', 'Slack']);
    const ok = connectedTools(m, [
      { nodeId: tool('HubSpot'), status: 'connected' },
      { nodeId: tool('Slack'), status: 'failed' },
    ]);
    expect(notConnected(m, workflowId, ok).sort()).toEqual(['Google Sheets', 'Slack']);
    expect(brokenItems(m, ok).has(workflowId)).toBe(true);
  });
  it('works once every tool is connected', () => {
    const ok = connectedTools(m, ['HubSpot', 'Slack', 'Google Sheets'].map((n) => ({ nodeId: tool(n), status: 'connected' as const })));
    expect(brokenItems(m, ok).size).toBe(0);
  });
  it('catches a tool only named in the wording, like WhatsApp, and one linked any way', () => {
    const ok = connectedTools(m, ['HubSpot', 'Slack', 'Google Sheets'].map((n) => ({ nodeId: tool(n), status: 'connected' as const })));
    const step = m.nodes.find((n) => n.workflowId === workflowId && n.kind === 'task')!;
    const named = applyOps(m, [updateNodeOp(m, step.id, { name: 'Send it on WhatsApp' })]);
    expect(brokenItems(named, ok).get(workflowId)).toEqual(['WhatsApp']);
    const wa = createNode({ kind: 'external', name: 'WhatsApp Business', description: '' }, actor);
    const agent = m.nodes.find((n) => n.kind === 'agent')!;
    const linked = applyOps(m, [addNodeOp(wa), addEdgeOp(createEdge({ source: agent.id, target: wa.id, kind: 'data' }, actor))]);
    expect(brokenItems(linked, ok).get(agent.id)).toEqual(['WhatsApp Business']);
    expect(brokenItems(linked, ok).get(workflowId)).toEqual(['WhatsApp Business']);
  });
});
