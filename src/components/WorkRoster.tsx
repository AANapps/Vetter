import React, { useEffect, useState } from 'react';
import { Crown } from 'lucide-react';
import { collection, onSnapshot } from 'firebase/firestore';
import { db, firebaseEnabled } from '../lib/firebase';
import type { TeamMember } from '../types';
import { GIVEN_ROLES, RoleEntry, WORK_ROLES, WorkRole, canManagePeople, setWorkAccess, watchWorkRoles } from '../lib/workRoles';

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
  const hireOf = (uid: string) => uid === ownerUid || !!roles.find((r) => r.uid === uid)?.hire;
  const canChange = canManagePeople(myRole);
  const change = (p: Person, role: WorkRole, hire: boolean) => {
    setError('');
    setWorkAccess(companyId, myUid, p, role, hire).catch(() => setError('That couldn’t be saved. Only the owner and admins can change roles and Hire access.'));
  };
  return (
    <section className="bg-white border border-slate-200 rounded-2xl shadow-xs overflow-hidden">
      <div className="px-5 pt-4 pb-3 flex items-start justify-between gap-3">
        <div>
          <h2 className="text-sm font-bold text-slate-900">Everyone and their role</h2>
          <p className="text-xs text-slate-500">
            Everyone starts as a Member, in Work only. {canChange ? 'Change a role to let someone do more, and turn on Hire for people who hire.' : 'The owner and admins set roles and Hire access.'}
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
                <span className="block text-[11px] text-slate-500 truncate">{p.kind === 'business' ? 'Business account' : 'Job seeker on the team'}</span>
              </span>
              {/* Hire access: the owner always has it; the owner and admins turn it on for others */}
              {canChange && role !== 'owner' && !you ? (
                <label className="flex items-center gap-1.5 text-[11px] font-semibold text-slate-600 cursor-pointer select-none" title="Lets them use Hire: jobs, tests and applicants">
                  <input type="checkbox" checked={hireOf(p.uid)} onChange={(e) => change(p, role, e.target.checked)} className="w-3.5 h-3.5 accent-indigo-600" />
                  Hire
                </label>
              ) : (
                hireOf(p.uid) && <span className="px-2 py-0.5 rounded-full border border-emerald-200 bg-emerald-50 text-emerald-700 text-[11px] font-semibold">Hire</span>
              )}
              {canChange && role !== 'owner' && !you ? (
                <select
                  value={role}
                  onChange={(e) => change(p, e.target.value as WorkRole, hireOf(p.uid))}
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
