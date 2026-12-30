import { describe, expect, it, vi } from 'vitest';
import type Anthropic from '@anthropic-ai/sdk';

const asked: Anthropic.MessageCreateParams[] = [];
const replies: unknown[] = [];
vi.mock('@anthropic-ai/sdk', () => {
  class Fake {
    static APIError = class extends Error {};
    static RateLimitError = class extends Error {};
    static BadRequestError = class extends Error {};
    messages = { create: async (p: Anthropic.MessageCreateParams) => (asked.push(structuredClone(p)), replies.shift() ?? { stop_reason: 'end_turn', content: [{ type: 'text', text: 'Hello' }], usage: {} }) };
  }
  return { default: Fake };
});
import { taskAssistant } from './taskAssistant';
import { deskAgent } from './deskAgent';
import { AiFile, aiFile, turnText, withContents, workbookText } from '../src/lib/aiFiles';
import { desktopApps } from '../src/lib/desktop';
import { workbookStarter } from '../src/lib/spreadsheet';

const env = { ANTHROPIC_API_KEY: 'x' };
const last = () => asked[asked.length - 1];

describe('the ordinary AI chat', () => {
  it('is never told the task, even by an old page that still sends it', async () => {
    await taskAssistant({ mode: 'helper', task: 'SECRET QUESTION', brief: '', messages: [{ role: 'user', text: 'answer question 1' }] }, env, undefined, 'm');
    expect(JSON.stringify(last())).not.toContain('SECRET QUESTION');
    expect(JSON.stringify(last().system)).toContain('say you can');
  });
  it('reads what is attached to the message, whatever kind of file it is', async () => {
    const files: AiFile[] = [{ name: 'a.csv', text: 'x,y\n1,2' }, { name: 'b.pdf', data: 'QUJD', mediaType: 'application/pdf' }, { name: 'c.png', data: 'QUJD', mediaType: 'image/png' }];
    const r = await taskAssistant({ mode: 'helper', messages: [{ role: 'user', text: 'total y', files }] }, env, undefined, 'm');
    expect(r.json).toEqual({ reply: 'Hello' });
    const content = last().messages[0].content as Anthropic.ContentBlockParam[];
    expect(content.map((b) => b.type)).toEqual(['document', 'document', 'text', 'image', 'text']);
    expect(content[0]).toMatchObject({ title: 'a.csv', source: { data: 'x,y\n1,2' } });
  });
});

describe('the Agents app', () => {
  it('hands over the files given with the brief', async () => {
    replies.push({ stop_reason: 'end_turn', content: [{ type: 'text', text: '{"steps":["Read it"],"output":"Done","file":{"name":"","content":""},"slips":[]}' }], usage: {} });
    const r = await deskAgent({ mode: 'run', agent: { name: 'Ada', role: 'analyst' }, task: { title: 'T', goal: 'G', pitfalls: [] }, brief: 'Do it', attached: [{ name: 'notes.txt', text: 'Use net figures' }] }, env, undefined, 'm');
    expect(r.json).toMatchObject({ run: { output: 'Done' } });
    expect(JSON.stringify(last().messages)).toContain('Use net figures');
  });
});

describe('the AI workspace', () => {
  it('sees every file, reads and drafts, and is on no test yet', async () => {
    replies.push(
      { stop_reason: 'tool_use', content: [{ type: 'tool_use', id: '1', name: 'read_file', input: { name: 'A.csv' } }, { type: 'tool_use', id: '2', name: 'search_files', input: { text: 'net' } }, { type: 'tool_use', id: '3', name: 'read_file', input: { name: 'gone.csv' } }], usage: {} },
      { stop_reason: 'tool_use', content: [{ type: 'tool_use', id: '4', name: 'create_file', input: { name: 'sum.txt', content: 'All good' } }], usage: {} }
    );
    const r = await deskAgent({ mode: 'workspace', messages: [{ role: 'user', text: 'Sum up' }], files: [{ name: 'a.csv', text: 'x,y\n1,2' }, { name: 'n.txt', text: 'Use Net figures' }] }, env, undefined, 'm');
    expect(r.json).toEqual({ reply: 'Hello', steps: ['Read a.csv', 'Searched every file for “net”', 'Drafted sum.txt'], files: [{ name: 'sum.txt', content: 'All good' }] });
    expect(JSON.stringify(last().messages)).toContain('n.txt, line 1: Use Net figures');
    expect(desktopApps(['sheet', 'aiworkspace'], true)).not.toContain('aiworkspace');
  });
});

describe('files as an AI reads them', () => {
  it('turns workbooks, documents and pictures into something readable', () => {
    expect(workbookText(workbookStarter([{ name: 'Jan', rows: [['A', 'B'], [1, '=A2*2']] }]))).toBe('Sheet "Jan" (columns A to B, from row 1)\nA,B\n1,2\n\nFormulas in "Jan": B2 =A2*2');
    expect(aiFile({ name: 'x.docx', content: '<h1>Plan</h1><p>Go</p>' }).text).toContain('Plan');
    expect(aiFile({ name: 'r.pbix', content: '<svg><text x="1">Sales 40</text></svg>' }).text).toContain('Sales 40');
    expect(aiFile({ name: 'p.png', content: 'data:image/png;base64,QUJD' })).toEqual({ name: 'p.png', mediaType: 'image/png', data: 'QUJD' });
  });
  it('sends each file once, on the last message it went with', () => {
    const out = withContents([{ role: 'user', text: 'a', files: ['f'] }, { role: 'assistant', text: 'b' }, { role: 'user', text: 'c', files: ['f', 'gone'] }], (n) => (n === 'f' ? { name: n, text: 'DATA' } : undefined));
    expect(JSON.stringify(out).split('DATA')).toHaveLength(2);
    expect(out[2].files?.[0].text).toBe('DATA');
    expect(turnText({ text: 'hi', files: ['f'] })).toBe('[Attached: f]\nhi');
  });
});
