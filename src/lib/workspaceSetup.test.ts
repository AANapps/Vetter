import { describe, expect, it } from 'vitest';
import { specToProject, templateSpecs, tidySpec } from './workspaceSetup';

describe('workspace set-up', () => {
  it('always starts with Tasks and Clients', () => {
    expect(templateSpecs(['Inventory']).map((s) => s.name)).toEqual(['Tasks', 'Clients', 'Inventory']);
  });
  it('never gives clients an owner, even if the AI says so', () => {
    const s = tidySpec({ name: 'Clients', role: 'clients', showOwner: true, groups: ['Active'], columns: [] })!;
    const p = specToProject(s, 'biz');
    expect(p.hidden).toContain('owner');
    expect(p.kind).toBe('records');
  });
  it('makes a tasks board with status, owner and the Done automation', () => {
    const p = specToProject(templateSpecs([])[0], 'biz');
    expect(p.kind).toBe('project');
    expect(p.hidden).not.toContain('owner');
    expect(p.automations).toHaveLength(1);
  });
  it('drops columns of a type that does not exist', () => {
    const s = tidySpec({ name: 'Stock', role: 'records', groups: [], columns: [{ title: 'Bad', type: 'video' as never, options: [] }, { title: 'SKU', type: 'text', options: [] }] })!;
    expect(s.columns.map((c) => c.title)).toEqual(['SKU']);
    expect(s.groups).toEqual(['Items']);
  });
});
