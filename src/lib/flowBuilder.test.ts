import { describe, expect, it } from 'vitest';
import { applyOps, emptyModel } from './modelChanges';
import { addAfter, blankFlow, flowFromModel, flowToOps, insertOn, newStep, nextOf, removeStep, setWhen, trigger, updateNode } from './flowBuilder';
import { agentFromModel, agentToOps } from './agentBuilder';

const actor = { uid: 'u', name: 'Tester' };

describe('simple automation builder', () => {
  // When a form is sent → If order value: over £500 → approval; otherwise → app sends email
  let f = blankFlow('Orders');
  const t = trigger(f);
  f = updateNode(f, t.id, { name: 'New form', tool: 'Typeform' });
  const check = { ...newStep('if'), name: 'Order value' };
  f = addAfter(f, t.id, check);
  const approve = newStep('approval');
  const mail = { ...newStep('app'), name: 'Send thanks', tool: 'Gmail' };
  f = addAfter(f, check.id, approve, 'Over £500');
  f = addAfter(f, check.id, mail, 'Otherwise');
  const agent = { ...newStep('agent'), name: 'Write summary' };
  f = insertOn(f, check.id, approve.id, agent);

  const { ops, workflowId } = flowToOps(emptyModel('c', 'Co'), f, actor);
  const m = applyOps(emptyModel('c', 'Co'), ops);

  it('saves steps, branches, conditions, apps and agents onto the map', () => {
    const back = flowFromModel(m, workflowId)!;
    expect(back.name).toBe('Orders');
    expect(back.nodes.map((n) => n.type).sort()).toEqual(['agent', 'app', 'approval', 'if', 'trigger']);
    const ifNode = back.nodes.find((n) => n.type === 'if')!;
    expect(nextOf(back, ifNode.id).map((l) => l.when).sort()).toEqual(['Otherwise', 'Over £500']);
    expect(back.nodes.find((n) => n.type === 'app')!.tool).toBe('Gmail');
    expect(trigger(back).tool).toBe('Typeform');
    expect(m.nodes.some((n) => n.kind === 'agent' && n.name === 'Write summary agent' && n.agent?.approval?.state === 'draft')).toBe(true);
  });

  it('changes a condition and removes a step without touching the rest', () => {
    let back = flowFromModel(m, workflowId)!;
    const ifNode = back.nodes.find((n) => n.type === 'if')!;
    const over = nextOf(back, ifNode.id).find((l) => l.when === 'Over £500')!;
    back = setWhen(back, ifNode.id, over.to, 'Over £1,000');
    const ag = back.nodes.find((n) => n.type === 'agent')!;
    back = removeStep(back, ag.id);
    const { ops: more } = flowToOps(m, back, actor);
    const m2 = applyOps(m, more);
    const again = flowFromModel(m2, workflowId)!;
    const conds = nextOf(again, ifNode.id);
    expect(conds.map((l) => l.when).sort()).toEqual(['Otherwise', 'Over £1,000']);
    expect(again.nodes.find((n) => n.id === conds.find((l) => l.when === 'Over £1,000')!.to)!.type).toBe('approval');
    expect(again.nodes.some((n) => n.type === 'agent')).toBe(false);
    // Saving again with nothing changed changes nothing
    expect(flowToOps(m2, again, actor).ops).toEqual([]);
  });

  it('deleting an If takes its paths with it', () => {
    const back = flowFromModel(m, workflowId)!;
    const ifNode = back.nodes.find((n) => n.type === 'if')!;
    expect(removeStep(back, ifNode.id).nodes.map((n) => n.type)).toEqual(['trigger']);
  });
});

describe('simple agent builder', () => {
  it('saves an agent with its apps and reads it back', () => {
    const { ops, agentId } = agentToOps(emptyModel('c', 'Co'), { name: 'Inbox helper', does: 'Tags emails. Hands unclear ones over.', trigger: 'New email', apps: [{ key: 'a', name: 'Gmail', access: 'read' }, { key: 'b', name: 'Zendesk', access: 'write' }] }, actor);
    const m = applyOps(emptyModel('c', 'Co'), ops);
    const d = agentFromModel(m, agentId)!;
    expect(d.name).toBe('Inbox helper');
    expect(d.trigger).toBe('New email');
    expect(d.apps.map((a) => `${a.name}:${a.access}`).sort()).toEqual(['Gmail:read', 'Zendesk:write']);
    const { ops: more } = agentToOps(m, { ...d, apps: d.apps.filter((a) => a.name === 'Gmail') }, actor);
    const m2 = applyOps(m, more);
    expect(m2.edges.filter((e) => e.kind === 'access' && e.source === agentId)).toHaveLength(1);
    expect(agentToOps(m2, agentFromModel(m2, agentId)!, actor).ops.filter((o) => o.target === 'edge')).toEqual([]);
  });
});
