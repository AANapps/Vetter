import { describe, expect, it } from 'vitest';
import { DEMO_COMPANY } from '../data/demoCompany';
import { nodeById, validateModel } from './companyModel';
import { applyOps } from './modelChanges';
import { actionOps, draftFromNode, fillTemplate, previewEmails, splitEmails, type ActionDraft } from './actions';

const me = { uid: 'u', name: 'Tester' };

describe('actions', () => {
  it('fills templates from a row and leaves unknown names visible', () => {
    expect(fillTemplate('Hi {{name}}, invoice {{ Invoice }} {{Missing}}', { Name: 'Ann', Invoice: 'INV-1' })).toBe('Hi Ann, invoice INV-1 {{Missing}}');
  });

  it('previews one email per person, or one to everyone, and flags bad addresses', () => {
    const typed = { 'To.mode': 'typed', 'To.list': 'a@x.com, b@y.co.uk; nope', Subject: 'Hello', Message: 'Hi', Sending: 'A separate email to each person' };
    expect(splitEmails(typed['To.list'])).toHaveLength(3);
    const p = previewEmails(typed);
    expect(p.emails).toHaveLength(2);
    expect(p.invalid).toEqual(['nope']);
    expect(previewEmails({ ...typed, Sending: 'One email to everyone' }).emails[0].to).toEqual(['a@x.com', 'b@y.co.uk']);
  });

  it('reads recipients from a sheet column and fills each email from its row', () => {
    const rows = [
      { Name: 'Ann', Email: 'ann@x.com', Invoice: 'INV-1' },
      { Name: 'Bob', Email: '', Invoice: 'INV-2' },
    ];
    const p = previewEmails({ 'To.mode': 'sheet', 'To.column': 'email', Subject: 'Invoice {{Invoice}}', Message: 'Hi {{Name}}' }, rows);
    expect(p.emails).toEqual([{ to: ['ann@x.com'], subject: 'Invoice INV-1', body: 'Hi Ann' }]);
    expect(p.invalid).toEqual(['(empty)']);
  });

  it('adds an action owned by a person, linked to its tool, and reopens it as the same form', () => {
    const d: ActionDraft = {
      type: 'send-email',
      name: 'Overdue reminders',
      ownerId: 'e-cfo',
      tool: 'outlook',
      values: { When: 'Every week', 'To.mode': 'sheet', 'To.sheet': 'https://docs.google.com/spreadsheets/d/abc', 'To.column': 'Email', Subject: 'Reminder', Message: 'Hi {{Name}}', Sending: 'A separate email to each person' },
    };
    const ops = actionOps(DEMO_COMPANY, d, me, 'Outlook');
    const next = applyOps(DEMO_COMPANY, ops);
    expect(validateModel(next)).toEqual([]);
    const node = next.nodes.find((n) => n.name === 'Overdue reminders')!;
    expect(node.kind).toBe('integration');
    expect(node.ownerId).toBe('e-cfo');
    expect(node.metadata.To).toMatch(/column "Email"/);
    expect(next.edges.some((e) => e.source === 'e-cfo' && e.target === node.id)).toBe(true);
    expect(next.edges.some((e) => e.source === node.id && nodeById(next, e.target)?.name === 'Outlook')).toBe(true);
    const back = draftFromNode(node)!;
    expect(back.type).toBe('send-email');
    expect(back.values['To.column']).toBe('Email');
    expect(back.values.Subject).toBe('Reminder');
  });
});
