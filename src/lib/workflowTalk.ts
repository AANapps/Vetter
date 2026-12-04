/**
 * The public workflow demo's "just say it" bar (src/components/WorkflowExplorer.tsx): turns a plain sentence into a
 * change to the example workflow (who does which step, when it runs), asks one short question when something it needs
 * is missing, and always says the change back in plain words to confirm. No AI call: it's a public page, so this is a
 * small keyword reader over the three example workflows, enough to show the talk-first idea. The real app does the
 * same with the AI (docs/TODO.md, "Talk-first Work").
 */

export type Who = 'trigger' | 'person' | 'approve' | 'agent';
import { daysText, parseWhen } from './schedule';

export type When = 'event' | 'daily' | 'weekly' | 'every';

interface TalkStep {
  id: string;
  name: string;
  tool?: string;
  who: Who;
  suggest?: Who;
}
interface TalkFlow {
  id: string;
  title: string;
  steps: TalkStep[];
}

export interface Change {
  flowId: string;
  who: Record<string, Who>;
  when: When;
  days: number;
  time: string;
  // For 'weekly': the days it runs, 0 = Monday
  weekdays?: number[];
  lines: string[];
}
export type Reply =
  | { kind: 'plan'; change: Change }
  | { kind: 'ask'; text: string; options: { label: string; change: Change }[] }
  | { kind: 'help'; text: string };

export interface TalkState {
  flowId: string;
  who: Record<string, Who>;
  when: When;
  days: number;
  time: string;
  weekdays?: number[];
}

// The words that point at each step, by workflow and step id (step names alone are too loose: "check" is in two)
const KEYS: Record<string, Record<string, string[]>> = {
  small: {
    check: ['check order', 'policy', 'look up', 'order details'],
    decide: ['decide', 'decision', 'refund'],
    refund: ['issue', 'refund', 'stripe', 'pay back', 'money back'],
    reply: ['repl', 'customer', 'answer', 'respond'],
  },
  medium: {
    contract: ['contract', 'docusign', 'sign'],
    invoice: ['invoic', 'bill'],
    account: ['account', 'set up', 'setup', 'admin'],
    welcome: ['welcome', 'email'],
    chase: ['chase', 'payment', 'overdue', 'remind'],
    kickoff: ['kick', 'call', 'meeting'],
    handover: ['handover', 'hand over', 'monday', 'project'],
  },
  large: {
    fraud: ['fraud'],
    stock: ['stock', 'inventory'],
    invoice: ['invoic', 'bill', 'xero'],
    pick: ['pick', 'pack', 'warehouse'],
    ship: ['courier', 'ship', 'delivery', 'shipstation'],
    reconcile: ['reconcil', 'payment', 'stripe'],
    update: ['update', 'order email', 'tracking', 'outlook'],
    report: ['report', 'month-end', 'month end', 'power bi'],
    upsell: ['follow-up', 'follow up', 'offer', 'upsell', 'hubspot'],
    wismo: ['where', 'wismo', 'zendesk', 'question'],
    review: ['review', 'trustpilot'],
  },
};

const has = (t: string, ...words: (string | RegExp)[]) => words.some((w) => (typeof w === 'string' ? t.includes(w) : w.test(t)));

const DAYS = /every\s+(\d{1,2})\s+days?/;
const TIME = /\b(?:at\s+)?(\d{1,2})(?::(\d{2}))?\s*(am|pm)\b|\bat\s+(\d{1,2})(?::(\d{2}))?\b/;

const readTime = (t: string): string | null => {
  const m = t.match(TIME);
  if (!m) return null;
  let h = Number(m[1] ?? m[4]);
  const min = m[2] ?? m[5] ?? '00';
  if (m[3] === 'pm' && h < 12) h += 12;
  if (m[3] === 'am' && h === 12) h = 0;
  return h > 23 ? null : `${h}:${min}`;
};

const label = (w: Who) => (w === 'agent' ? 'an AI agent does it' : w === 'approve' ? 'an AI agent prepares it, you approve' : 'a person does it');
export const whenText = (when: When, days: number, time: string, weekdays: number[] = [0]) =>
  when === 'daily' ? `every day at ${time}` : when === 'weekly' ? `every ${daysText(weekdays.length ? weekdays : [0])} at ${time}` : when === 'every' ? `every ${days} days at ${time}` : 'as each one comes in';

// For a workflow without hand-written words (a company's own): the step's name and tool, trimmed to stems
const STOP = new Set(['first', 'every', 'with', 'from', 'into', 'over', 'their', 'them', 'they', 'this', 'that', 'then', 'team', 'step', 'steps', 'case', 'request', 'requests']);
const stems = (s: TalkStep) =>
  `${s.name} ${s.tool ?? ''}`
    .toLowerCase()
    .split(/[^a-z0-9£]+/)
    .filter((w) => w.length >= 4 && !STOP.has(w))
    .map((w) => (w.length > 5 ? w.replace(/(ies|es|s|e|y|ing|ed)$/, '') : w));
const matchSteps = (flow: TalkFlow, t: string) => flow.steps.filter((s) => s.who !== 'trigger' && (KEYS[flow.id]?.[s.id] ?? stems(s)).some((k) => t.includes(k)));

export function interpret(text: string, flows: TalkFlow[], state: TalkState): Reply {
  const t = ` ${text.toLowerCase().replace(/[’']/g, "'")} `;

  // Which workflow: the one shown, unless the sentence only names steps of another example
  let flow = flows.find((f) => f.id === state.flowId)!;
  let switched = false;
  if (!matchSteps(flow, t).length) {
    const other = flows.find((f) => f.id !== flow.id && matchSteps(f, t).length);
    if (other) {
      flow = other;
      switched = true;
    }
  }
  const base: Record<string, Who> = switched ? Object.fromEntries(flow.steps.map((s) => [s.id, s.who])) : { ...state.who };

  // When it runs
  let when = switched ? 'event' : state.when;
  let days = state.days;
  let weekdays = state.weekdays ?? [0];
  // Days of the week, all of them ("every Monday and Tuesday", "weekdays")
  const pw = parseWhen(t);
  let time = readTime(t) ?? state.time;
  const dm = t.match(DAYS);
  let schedule = false;
  if (dm) {
    days = Math.max(2, Math.min(30, Number(dm[1])));
    when = 'every';
    schedule = true;
  } else if (has(t, 'every day', 'daily', 'each day', 'every morning', 'every evening', 'every night', 'once a day')) {
    when = 'daily';
    schedule = true;
  } else if (pw?.frequency === 'weekly') {
    when = 'weekly';
    weekdays = pw.weekdays ?? [0];
    schedule = true;
  } else if (has(t, 'as soon as', 'straight away', 'right away', 'instantly', 'real time', 'realtime', 'when it comes in', 'when they come in')) {
    when = 'event';
    schedule = true;
  } else if (readTime(t)) {
    // A time on its own: daily at that time
    if (when === 'event') when = 'daily';
    schedule = true;
  }

  // Who does it
  const noApproval = has(t, 'no approval', 'without approval', 'fully automat', "don't need to approve", 'without me', 'on its own', 'by itself');
  // Approval first: "a person approves" is approval, not a person doing it
  const mode: Who | null = !noApproval && has(t, 'approv', 'sign off', 'sign-off', 'check first', 'check it first', 'review it', 'before it goes', 'before it sends', ' i ok', 'my ok', ' i check')
    ? 'approve'
    : has(t, 'by hand', 'manual', 'myself', 'human', 'a person', 'people do', 'keep it with', 'no ai', 'no agent')
      ? 'person'
      : has(t, 'automat', ' ai', 'agent', 'bot', 'handle', 'take over', 'do it for me', 'hands off', 'hands-off', 'let it') || noApproval
        ? 'agent'
        : null;
  const all = has(t, 'everything', 'every step', 'all of it', 'all steps', 'all the steps', 'whole thing', 'whole workflow', 'all of them', 'as much as', 'anything you can', 'everything you can');
  const targets = all ? flow.steps.filter((s) => s.who !== 'trigger') : matchSteps(flow, t);

  const finish = (who: Record<string, Who>, extra: string[] = []): Change => {
    const lines: string[] = [];
    if (switched) lines.push(`Switched to the ${flow.title.toLowerCase()} example`);
    if (schedule) lines.push(`Runs ${whenText(when, days, time, weekdays)}`);
    for (const s of flow.steps) if (who[s.id] !== base[s.id]) lines.push(`${s.name}: ${label(who[s.id])}`);
    lines.push(...extra);
    return { flowId: flow.id, who, when, days, time, weekdays, lines };
  };

  const assign = (steps: TalkStep[], m: Who, approveMoney: boolean | null) => {
    const who = { ...base };
    const kept: string[] = [];
    for (const s of steps) {
      if (m !== 'person' && !s.suggest) {
        kept.push(`${s.name} stays with a person: it's hands-on work or a judgement call`);
        continue;
      }
      who[s.id] = m === 'agent' && s.suggest === 'approve' && approveMoney !== false ? (approveMoney ? 'approve' : 'agent') : m;
    }
    return { who, kept };
  };

  if (mode && targets.length) {
    // "Automate everything" follows the suggestion: approval kept where money moves or it speaks for you
    if (all && mode === 'agent' && !noApproval) {
      const who = { ...base };
      const kept: string[] = [];
      for (const s of targets) {
        if (!s.suggest) kept.push(`${s.name} stays with a person: it's hands-on work`);
        else who[s.id] = s.suggest;
      }
      const n = targets.filter((s) => s.suggest === 'approve').length;
      return { kind: 'plan', change: finish(who, [...(n ? [`You approve the ${n} step${n > 1 ? 's' : ''} that move money or speak for you`] : []), ...kept]) };
    }
    // Automating a step that moves money or speaks for the company, without saying about approval: ask
    const risky = targets.filter((s) => s.suggest === 'approve');
    if (mode === 'agent' && risky.length && !noApproval) {
      const names = risky.map((s) => s.name.toLowerCase()).join(' and ');
      const yes = assign(targets, 'agent', true);
      const no = assign(targets, 'agent', false);
      return {
        kind: 'ask',
        text: `${names[0].toUpperCase()}${names.slice(1)} ${risky.length > 1 ? 'move money or speak for you' : 'moves money or speaks for you'}. Do you want to approve before it goes out?`,
        options: [
          { label: 'Yes, I approve first', change: finish(yes.who, yes.kept) },
          { label: 'No, fully automatic', change: finish(no.who, no.kept) },
        ],
      };
    }
    const r = assign(targets, mode, null);
    return { kind: 'plan', change: finish(r.who, r.kept) };
  }

  // Said what, not who: ask who
  if (targets.length && !mode) {
    const opt = (m: Who, l: string) => {
      const r = assign(targets, m, null);
      return { label: l, change: finish(r.who, r.kept) };
    };
    return {
      kind: 'ask',
      text: `Who should do ${targets.map((s) => s.name.toLowerCase()).join(' and ')}?`,
      options: [opt('agent', 'An AI agent'), opt('approve', 'AI agent, I approve'), opt('person', 'A person')],
    };
  }

  // Said who, not what: ask which steps
  if (mode && !targets.length) {
    const can = flow.steps.filter((s) => s.who !== 'trigger' && (mode === 'person' || s.suggest)).slice(0, 4);
    const options = can.map((s) => {
      const r = assign([s], mode === 'agent' && s.suggest === 'approve' ? 'approve' : mode, null);
      return { label: s.name, change: finish(r.who) };
    });
    const everything = flow.steps.filter((s) => s.who !== 'trigger');
    const allWho = { ...base };
    for (const s of everything) allWho[s.id] = mode === 'person' ? 'person' : (s.suggest ?? 'person');
    options.push({ label: 'All of them', change: finish(allWho) });
    return { kind: 'ask', text: mode === 'person' ? 'Which steps should a person do?' : 'Which steps should the AI take on?', options };
  }

  if (schedule) return { kind: 'plan', change: finish({ ...base }) };

  return {
    kind: 'help',
    text: 'I can change who does each step, when the workflow runs, or switch example. Try one of the ideas below, in your own words.',
  };
}
