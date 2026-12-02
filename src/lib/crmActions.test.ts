import { describe, expect, it } from 'vitest';
import { applyActions } from './crmActions';
import { setupCrm } from './crm';
import type { Project, ProjectTask } from '../types';

const board: Project = { id: 'b1', businessId: 'biz', name: 'Website relaunch', groups: [{ id: 'g1', name: 'To do', colour: 0 }, { id: 'g2', name: 'Completed', colour: 1 }], createdAt: '' };
const task: ProjectTask = { id: 't1', businessId: 'biz', projectId: 'b1', groupId: 'g1', title: 'Write the website copy', status: 'working', ownerUids: [], createdAt: '' };

const run = (actions: Parameters<typeof applyActions>[0], boards: Project[], tasks: ProjectTask[]) => {
  const saved: ProjectTask[] = [];
  applyActions(actions, { boards, tasks, people: [], by: 'Sam', current: boards[0], saveProject: () => {}, saveTask: (t) => saved.push(t), deleteTask: () => {} });
  return saved;
};

describe('home chat actions', () => {
  it('marks a task done by its status', () => {
    const [t] = run([{ op: 'update_item', board: 'Website relaunch', item: 'website copy', status: 'Done', why: '' }], [board], [task]);
    expect(t.status).toBe('done');
  });
  it('adds a new client to Accounts', () => {
    const crm = setupCrm('biz');
    const saved = run([{ op: 'add_item', board: 'Accounts', title: 'Acme Ltd', why: '' }], crm, []);
    expect(saved[0].title).toBe('Acme Ltd');
    expect(saved[0].projectId).toBe(crm.find((b) => b.kind === 'accounts')!.id);
  });
});
