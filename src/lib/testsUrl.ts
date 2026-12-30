/**
 * The Tests page's address, so a link can open it on a job, a category or a search, and back or refresh keep the place
 * (user, 2026-12-30: links posted on job forums): /tests/?role=data-analyst, ?category=databases, ?q=excel
 */
import type { TestRole } from '../types';
import type { TestField } from './testRoles';

export const slugOf = (text: string) => text.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '');

const onTests = (pathname: string) => /^\/tests\/?$/.test(pathname);
type Address = { pathname: string; search: string };

// The job a link names: its whole name, or the start of it (?role=customer-support)
export function roleFromUrl(roles: readonly TestRole[], at: Address = window.location): TestField | null {
  if (!onTests(at.pathname)) return null;
  const slug = slugOf(new URLSearchParams(at.search).get('role') ?? '');
  if (!slug) return null;
  const role = roles.find((r) => slugOf(r) === slug) ?? roles.find((r) => slugOf(r).startsWith(`${slug}-`));
  return role ? { label: role, roles: [role] } : null;
}

// A test's own page
export const testPathOf = (testId: string) => `/tests/${encodeURIComponent(testId.replace(/^test-/, ''))}/`;

export const roleUrl = (role: string) => `/tests/?role=${slugOf(role)}`;

// What was searched or picked on the Tests page
export function browseFromUrl(at: Address = window.location): { q: string; category: string } {
  const p = onTests(at.pathname) ? new URLSearchParams(at.search) : new URLSearchParams();
  return { q: p.get('q') ?? '', category: p.get('category') ?? '' };
}

// The address with this search or category in it, keeping anything else a link carried; null when it's not the Tests page
export function browseUrl(q: string, category: string | null, at: Address = window.location): string | null {
  if (!onTests(at.pathname)) return null;
  const p = new URLSearchParams(at.search);
  p.delete('q');
  p.delete('category');
  if (q.trim()) p.set('q', q.trim());
  else if (category) p.set('category', category);
  const s = p.toString();
  return `/tests/${s ? `?${s}` : ''}`;
}
