import { describe, expect, it } from 'vitest';
import { sideToOpen } from './companySide';

const company = { uid: 'u1', member: 'acme__u1' };
describe('the side a job seeker on a team opens on', () => {
  it('stays on this tab’s side, whatever another tab picked last', () => {
    expect(sideToOpen('u1', { uid: 'u1', member: null }, company, '/')).toBeNull();
    expect(sideToOpen('u1', { uid: 'u1', member: null }, company, '/tests/da-sql/')).toBeNull();
    expect(sideToOpen('u1', company, null, '/business/work/')).toBe('acme__u1');
  });
  it('a new tab takes the last side, except on a page only a job seeker has', () => {
    expect(sideToOpen('u1', null, company, '/')).toBe('acme__u1');
    expect(sideToOpen('u1', null, company, '/profile/')).toBeNull();
    expect(sideToOpen('u1', null, company, '/tests/da-sql/')).toBe('acme__u1');
  });
  it('never uses another person’s side', () => expect(sideToOpen('u2', company, company, '/')).toBeNull());
});
