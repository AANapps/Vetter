import type { DeskFocus } from '../components/Desktop';
import { Question, TestCase } from '../types';

/**
 * Results review (user, 2026-12-12): which app, and where in it, a job simulation's check is about, so a company can
 * click a check and see that spot in the candidate's desktop. Built from the check's own input; no AI.
 */
const APP_OF: Record<string, string> = {
  sent: 'mail', attached: 'mail', mail: 'mail', firstmail: 'mail', mailwith: 'mail', earned: 'mail', mailcount: 'mail', received: 'mail',
  visited: 'browser', downloaded: 'browser',
  filehas: 'code', test: 'code',
  file: 'files', filerows: 'files',
  chat: 'chat', chatcount: 'chat', chatreceived: 'chat', chatmentions: 'chat',
  ticket: 'helpdesk', tickets: 'helpdesk',
  record: 'crm', recordwhere: 'crm', records: 'crm', crmnote: 'crm', recordsjoin: 'crm',
  event: 'calendar', eventwith: 'calendar', eventat: 'calendar',
  response: 'forms', form: 'forms', formcount: 'forms',
  kbviewed: 'kb',
  item: 'board', itemwhere: 'board', items: 'board',
  chart: 'bi',
  agent: 'agents', agentflag: 'agents', agentcaught: 'agents', agentopened: 'agents',
  flow: 'automations', flowrun: 'automations',
  apirec: 'api', apicount: 'api', apicalls: 'api',
  mcptool: 'mcp',
};

export function focusOf(input: string, apps: string[]): Omit<DeskFocus, 'n'> | null {
  const at = input.indexOf(':');
  const kind = at < 0 ? input : input.slice(0, at);
  const rest = at < 0 ? '' : input.slice(at + 1);
  if (kind === 'sheet') {
    const cell = rest.match(/(?:'[^']+'|[A-Za-z0-9_]+)!\$?[A-Za-z]{1,3}\$?\d+|\$?[A-Za-z]{1,3}\$?\d+/)?.[0]?.replace(/\$/g, '');
    return { app: 'sheet', ...(cell && { cell }) };
  }
  if (kind === 'app') {
    const id = rest.split(':')[0];
    return apps.includes(id) ? { app: id } : null;
  }
  const app = APP_OF[kind];
  if (!app || (!apps.includes(app) && app !== 'mail' && app !== 'files')) return null;
  if (app === 'mail') {
    const to = kind === 'received' || kind === 'earned' ? undefined : rest.split(':')[0] || undefined;
    return { app, mail: kind !== 'received', ...(to && { mailTo: to }) };
  }
  return { app };
}

// The test case a saved check came from: by its description, else by its place
export function caseFor(q: Question, description: string, index: number): TestCase | undefined {
  return q.testCases?.find((tc) => tc.description === description) ?? q.testCases?.[index];
}
