import { TestRole } from '../types';

/**
 * The job a candidate said they're after when signing up. Their profile isn't loaded yet at that moment, so it waits
 * here (on this device) until it is, then goes on their profile as targetRole and is cleared.
 */
const KEY = 'praxa-signup-role';

export const rememberSignUpRole = (role: string) => {
  try {
    localStorage.setItem(KEY, role);
  } catch {
    /* private window: they can pick it on Home instead */
  }
};

export const takeSignUpRole = (): TestRole | null => {
  try {
    const role = localStorage.getItem(KEY);
    if (role) localStorage.removeItem(KEY);
    return (role as TestRole) || null;
  } catch {
    return null;
  }
};

/**
 * Which kind of account they chose (job seeker or business) before going to Google. If Google comes back without
 * enough to make the account, the finishing screen uses this instead of asking again.
 */
const TYPE_KEY = 'corprax-signup-type';
export type AccountType = 'candidate' | 'recruiter';

export const rememberAccountType = (type: AccountType) => {
  try {
    sessionStorage.setItem(TYPE_KEY, type);
  } catch {
    /* private window: they're asked on the next screen */
  }
};

export const chosenAccountType = (): AccountType | null => {
  try {
    const t = sessionStorage.getItem(TYPE_KEY);
    return t === 'candidate' || t === 'recruiter' ? t : null;
  } catch {
    return null;
  }
};

export const clearAccountType = () => {
  try {
    sessionStorage.removeItem(TYPE_KEY);
  } catch {
    /* nothing to clear */
  }
};
