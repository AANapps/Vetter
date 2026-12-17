import React, { useEffect, useState } from 'react';
import { Crown } from 'lucide-react';
import { collection, onSnapshot } from 'firebase/firestore';
import { db, firebaseEnabled } from '../lib/firebase';
import type { TeamMember } from '../types';
import { GIVEN_ROLES, RoleEntry, WORK_ROLES, WorkRole, canManagePeople, setWorkRole, watchWorkRoles } from '../lib/workRoles';

/**
 * Everyone at the company and their Work role (user, 2026-12-17): the owner, business colleagues and job seekers on the
 * team, each marked with their role. The owner and admins change roles here; everyone else just sees them.
 */
export const RoleChip: React.FC<{ role: WorkRole; you?: boolean }> = ({ role, you }) => (
  <span title={WORK_ROLES[role].blurb} className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full border text-[11px] font-semibold ${WORK_ROLES[role].tone}`}>
    {role === 'owner' && <Crown className="w-3 h-3" />}
    {WORK_ROLES[role].label}
    {you && <span className="font-normal opacity-70">· you</span>}
  </span>
);

type Person = { uid: string; name: string; email?: string; kind: 'business' | 'team' };

export const WorkRoster: React.FC<{
  companyId: string;
  ownerUid: string;
  ownerName: string;
  myUid: string;
  myRole: WorkRole;
  team: TeamMember[];
}> = ({ companyId, ownerUid, ownerName, myUid, myRole, team }) => {
  const [roles, setRoles] = useState<RoleEntry[]>([]);
  const [colleagues, setColleagues] = useState<Person[]>([]);
  const [error, setError] = useState('');
  useEffect(() => watchWorkRoles(companyId, setRoles), [companyId]);
  useEffect(() => {
    if (!firebaseEnabled) return;
    return onSnapshot(
      collection(db(), 'companies', companyId, 'members'),
      (s) =>
        setColleagues(
          s.docs
            .filter((d) => d.data().status === 'active' && d.id !== ownerUid)
            .map((d) => ({ uid: d.id, name: String(d.data().name ?? 'Colleague'), email: d.data().email as string | undefined, kind: 'business' as const }))
        ),
      () => setColleagues([])
    );
  }, [companyId, ownerUid]);
  const people: Person[] = [
    ...colleagues,
    ...team.filter((m) => m.status === 'active' && m.uid && m.uid !== ownerUid && !colleagues.some((c) => c.uid === m.uid)).map((m) => ({ uid: m.uid!, name: m.name, email: m.email, kind: 'team' as const })),
  ];
  const roleOf = (uid: string): WorkRole => (uid === ownerUid ? 'owner' : roles.find((r) => r.uid === uid)?.role ?? 'employee');
  const canChange = canManagePeople(myRole);
  const change = (p: Person, role: WorkRole) => {
    setError('');
    setWorkRole(companyId, myUid, p, role).catch(() => setError('That role couldn’t be saved. Only the owner and admins can change roles.'));
  };
  return (
    <section className="bg-white border border-slate-200 rounded-2xl shadow-xs overflow-hidden">
      <div className="px-5 pt-4 pb-3 flex items-start justify-between gap-3">
        <div>
          <h2 className="text-sm font-bold text-slate-900">Everyone and their role</h2>
          <p className="text-xs text-slate-500">
            Everyone starts as a Member. {canChange ? 'Change a role to let someone do more.' : 'The owner and admins set roles.'}
          </p>
        </div>
        <RoleChip role={myRole} you />
      </div>
      <ul className="divide-y divide-slate-100 border-t border-slate-100">
        {[{ uid: ownerUid, name: ownerName, kind: 'business' as const } as Person, ...people].map((p) => {
          const role = roleOf(p.uid);
          const you = p.uid === myUid;
          return (
            <li key={p.uid} className="px-5 py-3 flex items-center gap-3">
              <span className="w-8 h-8 rounded-full bg-gradient-to-br from-indigo-500 to-violet-600 text-white text-[11px] font-bold grid place-items-center shrink-0">
                {p.name
                  .split(/\s+/)
                  .filter(Boolean)
                  .slice(0, 2)
                  .map((w) => w[0]!.toUpperCase())
                  .join('') || '?'}
              </span>
              <span className="min-w-0 flex-1">
                <span className="block text-sm font-semibold text-slate-900 truncate">
                  {p.name}
                  {you && <span className="font-normal text-slate-400"> (you)</span>}
                </span>
                <span className="block text-[11px] text-slate-500 truncate">{p.kind === 'business' ? 'Business account' : 'Job seeker on the team · no hiring'}</span>
              </span>
              {canChange && role !== 'owner' && !you ? (
                <select
                  value={role}
                  onChange={(e) => change(p, e.target.value as WorkRole)}
                  aria-label={`${p.name}'s role`}
                  className="h-8 px-2 rounded-lg border border-slate-200 text-xs font-semibold text-slate-700"
                >
                  {GIVEN_ROLES.filter((r) => p.kind === 'business' || r === 'employee' || r === 'manager').map((r) => (
                    <option key={r} value={r}>
                      {WORK_ROLES[r].label}
                    </option>
                  ))}
                </select>
              ) : (
                <RoleChip role={role} />
              )}
            </li>
          );
        })}
      </ul>
      {error && <p className="px-5 pb-3 text-xs text-rose-700">{error}</p>}
    </section>
  );
};
