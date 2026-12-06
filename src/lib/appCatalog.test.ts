import { describe, expect, it } from 'vitest';
import { applyOps, emptyModel } from './modelChanges';
import { APPS, appForTool, filterText, guessModule, appById } from './appCatalog';
import { addAfter, blankFlow, flowFromModel, flowToOps, moduleStep, nextOf, setFilter, trigger } from './flowBuilder';
import { accessOf, agentFromModel, agentToOps } from './agentBuilder';

const actor = { uid: 'u', name: 'Tester' };

describe('app catalog', () => {
  it('has unique app and module ids, and every module a label', () => {
    expect(new Set(APPS.map((a) => a.id)).size).toBe(APPS.length);
    for (const a of APPS) {
      expect(new Set(a.modules.map((m) => m.id)).size).toBe(a.modules.length);
      for (const m of a.modules) expect(m.label).toBeTruthy();
    }
  });

  it('matches tool names on the map to apps', () => {
    expect(appForTool('Microsoft Outlook')?.id).toBe('outlook');
    expect(appForTool('O365')?.id).toBe('outlook');
    expect(appForTool('monday')?.id).toBe('monday');
    expect(appForTool('Nothing like it')).toBeUndefined();
  });

  it('guesses a module from a step name', () => {
    expect(guessModule(appById('outlook')!, 'Send the welcome email', false)?.id).toBe('send');
    expect(guessModule(appById('monday')!, 'Create item for delegate', false)?.id).toBe('create-item');
  });

  it('writes a filter in a few words', () => {
    expect(filterText({ label: '', groups: [[{ field: '{{1.Amount}}', op: 'greater than', value: '500' }, { field: '{{1.Status}}', op: 'exists', value: '' }]] })).toBe('Amount greater than 500 and Status exists');
    expect(filterText({ label: 'Big orders', groups: [] })).toBe('Big orders');
    expect(filterText({ label: '', groups: [], fallback: true })).toBe('Otherwise');
  });
});

describe('make.com-style automations on the map', () => {
  let f = blankFlow('Enquiries');
  const t0 = trigger(f);
  f = { ...f, nodes: f.nodes.map((n) => (n.id === t0.id ? moduleStep('forms', 'watch', n) : n)) };
  const router = moduleStep('flow', 'router');
  f = addAfter(f, t0.id, router);
  const mail = { ...moduleStep('outlook', 'send'), values: { To: '{{1.Email}}', Subject: 'Thanks' } };
  const item = moduleStep('monday', 'create-item');
  f = addAfter(f, router.id, mail);
  f = addAfter(f, router.id, item);
  f = setFilter(f, router.id, mail.id, { label: '', groups: [[{ field: '{{1.Answers}}', op: 'contains', value: 'corporate' }]] });
  f = setFilter(f, router.id, item.id, { label: '', groups: [], fallback: true });

  const { ops, workflowId } = flowToOps(emptyModel('c', 'Co'), f, actor);
  const m = applyOps(emptyModel('c', 'Co'), ops);

  it('keeps apps, modules, fields and filters through a save', () => {
    const back = flowFromModel(m, workflowId)!;
    const t = trigger(back);
    expect([t.app, t.module, t.type]).toEqual(['forms', 'watch', 'trigger']);
    const r = back.nodes.find((n) => n.type === 'if')!;
    expect(r.app).toBe('flow');
    const sent = back.nodes.find((n) => n.module === 'send')!;
    expect(sent.values).toEqual({ To: '{{1.Email}}', Subject: 'Thanks' });
    expect(sent.tool).toBe('Outlook');
    const whens = nextOf(back, r.id).map((l) => l.when).sort();
    expect(whens).toEqual(['Answers contains corporate', 'Otherwise']);
    expect(nextOf(back, r.id).find((l) => l.when === 'Otherwise')?.filter?.fallback).toBe(true);
  });

  it('saving again without changes changes nothing', () => {
    const back = flowFromModel(m, workflowId)!;
    expect(flowToOps(m, back, actor).ops).toEqual([]);
  });

  it('puts the apps on the map', () => {
    expect(m.nodes.filter((n) => n.kind === 'application').map((n) => n.name).sort()).toEqual(['Microsoft Forms', 'Outlook', 'monday.com']);
  });
});

describe('make.com-style agents', () => {
  it('ticked modules set read or change access, and come back after a save', () => {
    const draft = {
      name: 'Inbox agent',
      does: 'Sorts emails.',
      trigger: '',
      triggerApp: 'outlook',
      triggerModule: 'watch',
      apps: [
        { key: 'a', name: 'Outlook', app: 'outlook', actions: ['search'], access: 'read' as const },
        { key: 'b', name: 'monday.com', app: 'monday', actions: ['create-item'], access: 'read' as const },
      ],
    };
    expect(accessOf(draft.apps[0])).toBe('read');
    expect(accessOf(draft.apps[1])).toBe('write');
    const { ops, agentId } = agentToOps(emptyModel('c', 'Co'), draft, actor);
    const m = applyOps(emptyModel('c', 'Co'), ops);
    const back = agentFromModel(m, agentId)!;
    expect(back.trigger).toBe('Outlook: Watch emails');
    expect([back.triggerApp, back.triggerModule]).toEqual(['outlook', 'watch']);
    const monday = back.apps.find((a) => a.app === 'monday')!;
    expect(monday.actions).toEqual(['create-item']);
    expect(monday.access).toBe('write');
  });
});
