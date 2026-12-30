import { describe, expect, it } from 'vitest';
import { STANDARD_ASSESSMENTS } from '../mockData';
import { Question } from '../../types';

// Candidates can go back to an earlier question, so no later one may show its answer. This catches the plain case: the
// exact answer to a short question (a figure or a phrase) written in another question's title, prompt or options

// The same figure or word used about something else, checked by hand
const COINCIDENCES = [
  'm-fin-rat-p1 q-fin-case',
  'm-mkt-ch-s1 m-mkt-met-s1',
  'm-xl2-m-b1 m-xl2-c-j',
  'm-sta-i-p1 m-sta-c-p',
  'm-sta-c-p2 m-sta-c-p3',
  'm-ch-x-b1 m-ch-x-j',
];
const EVERYDAY = ['one', 'two', 'three', 'read', 'get'];

const words = (q: Question) => [q.title, q.prompt, ...(q.options ?? []), ...(q.items ?? []), ...(q.pairs ?? []).flatMap((p) => [p.left, p.right])].join('\n').toLowerCase().replace(/,(?=\d{3})/g, '');
const shown = (answer: string, text: string) => new RegExp(`(^|[^\\w.])${answer.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}(?![\\w]|\\.\\d)`).test(text);

describe('questions don’t give away earlier answers', () => {
  it('no later question states a short answer', () => {
    const found: string[] = [];
    for (const t of STANDARD_ASSESSMENTS)
      t.questions.forEach((q, i) => {
        if (q.type !== 'text') return;
        for (const later of t.questions.slice(i + 1)) {
          const text = words(later);
          const own = words(q);
          const hit = (q.acceptedAnswers ?? []).map((a) => a.toLowerCase().replace(/,(?=\d{3})/g, '')).find((a) => a.length >= 3 && !EVERYDAY.includes(a) && !shown(a, own) && shown(a, text));
          if (hit && !COINCIDENCES.includes(`${q.id} ${later.id}`)) found.push(`${t.id}: ${q.id} (${hit}) in ${later.id}`);
        }
      });
    expect(found).toEqual([]);
  });
});
