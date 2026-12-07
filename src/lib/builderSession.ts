import type { AssessmentTest, TestDraft, TestKind } from '../types';
import type { ChatState } from './testChat';
import { compactDraft, compactTest } from './appRefs';

/**
 * The AI test builder as it stands, kept on this device per company, so a refresh (or a crash) mid-build doesn't lose it:
 * the builder opens again where it was, and a build or change that was under way starts again (the AI's work in flight
 * when the page went is lost, so that step runs once more).
 */

// What was running when the page went: the agreed plan's first build, or a message (or a change being built)
export type BuilderPending = { type: 'plan' } | { type: 'send'; text: string; build: boolean };

// The builder's chat as kept: its messages, the draft and the research; library picks by id
export interface BuilderSaved {
  messages: ChatState['messages'];
  draft?: AssessmentTest;
  existing: { testId: string; reason: string }[];
  research?: string;
  researchedFor?: string;
}
export interface BuilderRestore {
  chat: BuilderSaved;
  pending: BuilderPending | null;
}
// How the builder was opened (App's GeneratorOpen, without what can't be kept)
export interface BuilderOpen {
  jobId?: string;
  resume?: TestDraft;
  seed?: string;
  editTestId?: string;
  kind?: TestKind;
  fromHome?: boolean;
  background?: string;
  plan?: unknown;
  planChat?: ChatState;
  returnToJob?: string;
}
interface Session {
  open: BuilderOpen;
  state?: BuilderRestore;
  at: number;
}

const key = (companyId: string) => `vetter.builder.${companyId}`;
// A session older than this isn't reopened: the company has moved on
const MAX_AGE = 24 * 60 * 60 * 1000;

const write = (companyId: string, s: Session) => {
  try {
    localStorage.setItem(key(companyId), JSON.stringify(s));
  } catch {
    // Too big for storage, or storage refused: try without the draft's bulk, else give up quietly
    try {
      localStorage.setItem(key(companyId), JSON.stringify({ ...s, state: s.state && { ...s.state, chat: { ...s.state.chat, draft: undefined } } }));
    } catch {
      /* not kept */
    }
  }
};
const read = (companyId: string): Session | null => {
  try {
    const s = JSON.parse(localStorage.getItem(key(companyId)) ?? 'null') as Session | null;
    return s?.open && Date.now() - (s.at ?? 0) < MAX_AGE ? s : null;
  } catch {
    return null;
  }
};

export function saveBuilderOpen(companyId: string, open: BuilderOpen) {
  // A brand-new open replaces any earlier session; the same one keeps its state
  write(companyId, { open: { ...open, ...(open.resume && { resume: compactDraft(open.resume) }) }, at: Date.now() });
}

export function saveBuilderState(companyId: string, state: BuilderRestore) {
  const s = read(companyId);
  if (!s) return;
  write(companyId, { ...s, state: { ...state, chat: { ...state.chat, ...(state.chat.draft && { draft: compactTest(state.chat.draft) }) } }, at: Date.now() });
}

export const loadBuilder = (companyId: string): { open: BuilderOpen; state?: BuilderRestore } | null => read(companyId);

export function clearBuilder(companyId: string) {
  try {
    localStorage.removeItem(key(companyId));
  } catch {
    /* nothing to clear */
  }
}

// The draft a plan from the home chat is built into: the same plan always autosaves to the same draft, so the chat's
// button can open it again
export function planDraftId(plan: { title?: string; items?: { ref?: string; title?: string; brief?: string }[] }): string {
  const text = `${plan.title ?? ''}|${(plan.items ?? []).map((i) => `${i.ref}:${i.title}:${i.brief}`).join('|')}`;
  let h = 5381;
  for (let i = 0; i < text.length; i++) h = ((h << 5) + h + text.charCodeAt(i)) | 0;
  return `draft-plan-${(h >>> 0).toString(36)}`;
}
