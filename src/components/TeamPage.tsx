import React, { useEffect, useMemo, useState } from 'react';
import { Check, ChevronDown, ChevronRight, Mail, Plus, Search, Trash2, UserPlus, X } from 'lucide-react';
import { collection, onSnapshot } from 'firebase/firestore';
import { db, firebaseEnabled } from '../lib/firebase';
import { dueLabel, isOverdue, shortDate } from '../lib/work';
import { Assignment, AssessmentTest, Business, TeamMember, User, isPublic, levelName } from '../types';
import { testHidden, useLibraryVisibility } from '../lib/libraryVisibility';
import { Pic } from './Pic';
import { RoleChip } from './WorkRoster';
import { GIVEN_ROLES, RoleEntry, WORK_ROLES, WorkRole, canManagePeople, canSendWork, setWorkAccess, watchWorkRoles } from '../lib/workRoles';

/**
 * A company's team in Work (user, 2026-12-17): one clean table of everyone at the company (the owner, business colleagues
 * and job seekers on its team) with their role. A row opens to show the tests sent to them and their scores, and the
 * scores they've proven on Corprax. The owner and admins set roles and Hire access in the table and invite people;
 * managers send tests. Results stay between the company and the person: never on their profile or a leaderboard.
 */

interface TeamPageProps {
  // Your Work role here: what you can do on this page
  myRole?: WorkRole;
  // The company, for everyone's roles and its business colleagues (none in the demo)
  company?: { id: string; ownerUid: string; ownerName: string };
  myUid?: string;
  // People asking to join the company, shown above the table
  joinRequests?: React.ReactNode;
  business: Business;
  team: TeamMember[];
  assignments: Assignment[];
  tests: AssessmentTest[];
  candidates: User[];
  onInviteEmail: (email: string) => void;
  onInviteCandidate: (candidate: User) => void;
  onRemoveMember: (member: TeamMember) => void;
  onAssign: (members: TeamMember[], test: AssessmentTest, dueDate?: string, note?: string) => void;
  onUnassign: (assignment: Assignment) => void;
  onOpenTest: (testId: string) => void;
  onViewPerson: (personId: string) => void;
}

// What a piece of work is, as the team sees it
export const workKind = (test: AssessmentTest) => (test.purpose === 'training' ? 'Training' : test.scenario ? 'Job simulation' : 'Test');

const KIND_CHIP: Record<string, string> = {
  Training: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  'Job simulation': 'bg-indigo-50 text-indigo-700 border-indigo-200',
  Test: 'bg-slate-50 text-slate-600 border-slate-200',
};

export const KindChip: React.FC<{ test: AssessmentTest }> = ({ test }) => {
  const kind = workKind(test);
  return <span className={`px-1.5 py-px rounded border text-[10px] font-semibold ${KIND_CHIP[kind]}`}>{kind}</span>;
};

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

// A score's colour, as on profiles: green from 88, amber from 75, grey below
export const scoreTone = (score: number) =>
  score >= 88 ? 'bg-emerald-50 text-emerald-800 border-emerald-200' : score >= 75 ? 'bg-amber-50 text-amber-800 border-amber-200' : 'bg-slate-50 text-slate-600 border-slate-200';
const ScorePill: React.FC<{ score?: number }> = ({ score }) =>
  score === undefined ? (
    <span className="text-slate-300">–</span>
  ) : (
    <span className={`inline-block min-w-9 text-center px-1.5 py-0.5 rounded-md border text-xs font-bold font-mono tabular-nums ${scoreTone(score)}`}>{score}</span>
  );

// One row of the table: someone at the company, or someone invited
type Row = {
  key: string;
  uid?: string;
  name: string;
  sub: string;
  pic?: string;
  kind: 'owner' | 'business' | 'team' | 'invited';
  member?: TeamMember;
};

const initials = (name: string) =>
  name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w[0]!.toUpperCase())
    .join('') || '?';

export const TeamPage: React.FC<TeamPageProps> = ({
  joinRequests,
  myRole = 'owner',
  company,
  myUid,
  business,
  team,
  assignments,
  tests,
  candidates,
  onInviteEmail,
  onInviteCandidate,
  onRemoveMember,
  onAssign,
  onUnassign,
  onOpenTest,
  onViewPerson,
}) => {
  const sends = canSendWork(myRole);
  const manages = canManagePeople(myRole);
  const [open, setOpen] = useState<string | null>(null);
  const [inviting, setInviting] = useState(false);
  const [invite, setInvite] = useState('');
  const [assigning, setAssigning] = useState<string[] | null>(null);
  const [removing, setRemoving] = useState<string | null>(null);
  const [q, setQ] = useState('');
  const [error, setError] = useState('');

  // Everyone's Work role and Hire access, and the company's business colleagues
  const [roles, setRoles] = useState<RoleEntry[]>([]);
  const [colleagues, setColleagues] = useState<{ uid: string; name: string; email?: string }[]>([]);
  useEffect(() => (company ? watchWorkRoles(company.id, setRoles) : undefined), [company?.id]);
  useEffect(() => {
    if (!company || !firebaseEnabled) return;
    return onSnapshot(
      collection(db(), 'companies', company.id, 'members'),
      (s) =>
        setColleagues(
          s.docs
            .filter((d) => d.data().status === 'active' && d.id !== company.ownerUid)
            .map((d) => ({ uid: d.id, name: String(d.data().name ?? 'Colleague'), email: d.data().email as string | undefined }))
        ),
      () => setColleagues([])
    );
  }, [company?.id, company?.ownerUid]);

  const person = (uid?: string) => (uid ? candidates.find((c) => c.id === uid) : undefined);
  const testOf = (id: string) => tests.find((t) => t.id === id);
  const live = assignments.filter((a) => testOf(a.testId));
  const active = team.filter((m) => m.status === 'active');

  const rows: Row[] = useMemo(() => {
    const out: Row[] = [];
    if (company) out.push({ key: company.ownerUid, uid: company.ownerUid, name: company.ownerName, sub: 'Business account', kind: 'owner' });
    for (const c of colleagues) out.push({ key: c.uid, uid: c.uid, name: c.name, sub: c.email ?? 'Business account', kind: 'business' });
    for (const m of team) {
      if (m.status === 'declined' || m.status === 'requested') continue;
      if (m.uid && out.some((r) => r.uid === m.uid)) continue;
      const p = person(m.uid);
      out.push({
        key: m.id,
        uid: m.uid,
        name: p?.name ?? m.name,
        sub: m.status === 'invited' ? `Invited ${shortDate(m.invitedAt)}${m.email ? ` · ${m.email}` : ''}` : p?.title || m.email || 'Job seeker on the team',
        pic: p?.avatarUrl,
        kind: m.status === 'invited' ? 'invited' : 'team',
        member: m,
      });
    }
    return out;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [company?.ownerUid, company?.ownerName, colleagues, team, candidates]);

  const roleOf = (r: Row): WorkRole => (r.kind === 'owner' ? 'owner' : roles.find((x) => x.uid === r.uid)?.role ?? 'employee');
  const hireOf = (r: Row) => r.kind === 'owner' || !!roles.find((x) => x.uid === r.uid)?.hire;
  const workOf = (r: Row) => (r.member ? live.filter((a) => a.memberId === r.member!.id) : []);
  const statsOf = (r: Row) => {
    const theirs = workOf(r);
    const done = theirs.filter((a) => a.completedAt);
    const avg = done.length ? Math.round(done.reduce((sum, a) => sum + (a.score ?? 0), 0) / done.length) : undefined;
    return { theirs, done, avg, late: theirs.filter(isOverdue).length };
  };
  const change = (r: Row, role: WorkRole, hire: boolean) => {
    if (!company || !myUid || !r.uid) return;
    setError('');
    setWorkAccess(company.id, myUid, { uid: r.uid, name: r.name }, role, hire).catch(() => setError('That couldn’t be saved. Only the owner and admins can change roles and Hire access.'));
  };

  // Typing a name finds people on Corprax to ask; an address invites anyone
  const query = invite.trim().toLowerCase();
  const matches =
    query.length >= 2 && !query.includes('@')
      ? candidates.filter((c) => c.name.toLowerCase().includes(query) && !team.some((m) => m.uid === c.id && m.status !== 'declined')).slice(0, 5)
      : [];
  const sendEmail = () => {
    if (!EMAIL.test(invite.trim())) return;
    onInviteEmail(invite.trim().toLowerCase());
    setInvite('');
  };

  const shown = rows.filter((r) => !q.trim() || `${r.name} ${r.sub}`.toLowerCase().includes(q.trim().toLowerCase()));
  const nameOfMember = (m: TeamMember) => person(m.uid)?.name ?? m.name;

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold text-slate-900 tracking-tight">{business.name} team</h1>
          <p className="text-sm text-slate-500">
            {rows.filter((r) => r.kind !== 'invited').length} people · open someone to see their tests and scores
          </p>
        </div>
        <div className="flex items-center gap-2">
          <RoleChip role={myRole} you />
          {manages && (
            <button onClick={() => setInviting((v) => !v)} className="h-9 px-4 rounded-full border border-slate-300 text-sm font-semibold text-slate-700 hover:bg-slate-50 inline-flex items-center gap-1.5">
              <UserPlus className="w-4 h-4" />
              Invite
            </button>
          )}
          {sends && active.length > 0 && (
            <button onClick={() => setAssigning(active.map((m) => m.id))} className="h-9 px-4 rounded-full bg-slate-900 hover:bg-slate-800 text-white text-sm font-semibold inline-flex items-center gap-1.5">
              <Plus className="w-4 h-4" />
              Send a test
            </button>
          )}
        </div>
      </div>

      {joinRequests}

      {inviting && manages && (
        <div className="p-4 bg-white border border-slate-200 rounded-xl space-y-2">
          <div className="relative">
            <div className="flex gap-2">
              <div className="relative flex-1">
                <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  autoFocus
                  value={invite}
                  onChange={(e) => setInvite(e.target.value)}
                  onKeyDown={(e) => e.key === 'Enter' && sendEmail()}
                  placeholder="Their email, or the name of someone on Corprax"
                  className="w-full pl-9 pr-3 py-2 text-sm border border-slate-200 rounded-full focus:outline-none focus:ring-2 focus:ring-indigo-500"
                />
              </div>
              <button
                onClick={sendEmail}
                disabled={!EMAIL.test(invite.trim())}
                className="px-4 py-2 text-sm font-semibold text-white bg-indigo-600 hover:bg-indigo-700 disabled:bg-slate-300 rounded-full inline-flex items-center gap-1.5"
              >
                <Mail className="w-4 h-4" />
                Invite
              </button>
            </div>
            {matches.length > 0 && (
              <ul className="absolute z-10 left-0 right-0 mt-1 bg-white border border-slate-200 rounded-xl shadow-lg overflow-hidden">
                {matches.map((c) => (
                  <li key={c.id}>
                    <button
                      onClick={() => {
                        onInviteCandidate(c);
                        setInvite('');
                      }}
                      className="w-full flex items-center gap-3 px-3 py-2 text-left hover:bg-slate-50"
                    >
                      <Pic src={c.avatarUrl} alt="" className="w-8 h-8 rounded-full" />
                      <span className="min-w-0 flex-1">
                        <span className="block text-sm font-semibold text-slate-900 truncate">{c.name}</span>
                        <span className="block text-xs text-slate-500 truncate">{c.title || 'On Corprax'}</span>
                      </span>
                      <span className="text-xs font-semibold text-indigo-700">Invite to team</span>
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </div>
          <p className="text-xs text-slate-500">They see the invitation once they sign in with that address. Colleagues with a business account join from sign-up with your invite link.</p>
        </div>
      )}

      {rows.length > 6 && (
        <label className="flex items-center gap-2 h-9 px-3 max-w-xs bg-white border border-slate-200 rounded-lg focus-within:border-indigo-400">
          <Search className="w-4 h-4 text-slate-400" />
          <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Find someone" className="flex-1 min-w-0 text-sm outline-none bg-transparent" aria-label="Find someone" />
        </label>
      )}
      {error && <p className="text-xs text-rose-700">{error}</p>}

      <div className="bg-white border border-slate-200 rounded-xl overflow-x-auto">
        <table className="w-full text-sm">
          <thead>
            <tr className="text-left text-[11px] uppercase tracking-wider text-slate-500 border-b border-slate-200 bg-slate-50/60">
              <th className="w-8" />
              <th className="px-3 py-2.5 font-semibold">Name</th>
              <th className="px-3 py-2.5 font-semibold">Role</th>
              <th className="px-3 py-2.5 font-semibold">Hire</th>
              <th className="px-3 py-2.5 font-semibold text-right">Tests</th>
              <th className="px-3 py-2.5 font-semibold text-right">Avg score</th>
              <th className="w-10" />
            </tr>
          </thead>
          <tbody>
            {shown.length === 0 && (
              <tr>
                <td colSpan={7} className="px-4 py-8 text-center text-sm text-slate-500">
                  {rows.length ? 'No one matches.' : 'No one here yet. Invite your team.'}
                </td>
              </tr>
            )}
            {shown.map((r) => {
              const role = roleOf(r);
              const you = !!myUid && r.uid === myUid;
              const st = statsOf(r);
              const isOpen = open === r.key;
              const canEdit = manages && !you && r.kind !== 'owner' && r.kind !== 'invited' && !!r.uid && !!company;
              const p = person(r.uid);
              return (
                <React.Fragment key={r.key}>
                  <tr
                    onClick={() => r.kind !== 'invited' && setOpen(isOpen ? null : r.key)}
                    className={`border-b border-slate-100 ${r.kind !== 'invited' ? 'cursor-pointer hover:bg-slate-50' : ''} ${isOpen ? 'bg-slate-50' : ''}`}
                  >
                    <td className="pl-3 text-slate-400">{r.kind !== 'invited' && (isOpen ? <ChevronDown className="w-4 h-4" /> : <ChevronRight className="w-4 h-4" />)}</td>
                    <td className="px-3 py-2.5">
                      <div className="flex items-center gap-2.5 min-w-0">
                        {r.pic ? (
                          <Pic src={r.pic} alt="" className="w-8 h-8 rounded-full shrink-0" />
                        ) : (
                          <span className="w-8 h-8 rounded-full bg-gradient-to-br from-indigo-500 to-violet-600 text-white text-[11px] font-bold grid place-items-center shrink-0">
                            {r.kind === 'invited' ? <Mail className="w-3.5 h-3.5" /> : initials(r.name)}
                          </span>
                        )}
                        <span className="min-w-0">
                          <span className="block font-semibold text-slate-900 truncate">
                            {r.name}
                            {you && <span className="font-normal text-slate-400"> (you)</span>}
                          </span>
                          <span className="block text-[11px] text-slate-500 truncate">{r.sub}</span>
                        </span>
                      </div>
                    </td>
                    <td className="px-3 py-2.5" onClick={(e) => canEdit && e.stopPropagation()}>
                      {r.kind === 'invited' ? (
                        <span className="px-2 py-0.5 rounded-full border text-[11px] font-semibold bg-amber-50 text-amber-700 border-amber-200">Invited</span>
                      ) : canEdit ? (
                        <select
                          value={role}
                          onChange={(e) => change(r, e.target.value as WorkRole, hireOf(r))}
                          aria-label={`${r.name}'s role`}
                          className="h-8 px-2 rounded-lg border border-slate-200 bg-white text-xs font-semibold text-slate-700"
                        >
                          {GIVEN_ROLES.map((x) => (
                            <option key={x} value={x}>
                              {WORK_ROLES[x].label}
                            </option>
                          ))}
                        </select>
                      ) : (
                        <RoleChip role={role} />
                      )}
                    </td>
                    <td className="px-3 py-2.5" onClick={(e) => canEdit && e.stopPropagation()}>
                      {r.kind === 'invited' ? null : canEdit ? (
                        <input type="checkbox" checked={hireOf(r)} onChange={(e) => change(r, role, e.target.checked)} aria-label={`Hire access for ${r.name}`} className="w-4 h-4 accent-indigo-600" />
                      ) : hireOf(r) ? (
                        <Check className="w-4 h-4 text-emerald-600" aria-label="Has Hire" />
                      ) : (
                        <span className="text-slate-300">–</span>
                      )}
                    </td>
                    <td className="px-3 py-2.5 text-right font-mono tabular-nums text-slate-700">
                      {r.member ? (
                        <>
                          {st.done.length}/{st.theirs.length}
                          {st.late > 0 && <span className="ml-1 text-[11px] font-sans font-semibold text-rose-600">{st.late} late</span>}
                        </>
                      ) : (
                        <span className="text-slate-300">–</span>
                      )}
                    </td>
                    <td className="px-3 py-2.5 text-right">
                      <ScorePill score={st.avg} />
                    </td>
                    <td className="pr-3 text-right" onClick={(e) => e.stopPropagation()}>
                      {manages && r.member && !you && (
                        <button onClick={() => setRemoving(removing === r.key ? null : r.key)} aria-label={r.kind === 'invited' ? 'Cancel invite' : 'Remove'} title={r.kind === 'invited' ? 'Cancel invite' : 'Remove from the team'} className="p-1.5 rounded-lg text-slate-300 hover:text-rose-600 hover:bg-rose-50">
                          <Trash2 className="w-4 h-4" />
                        </button>
                      )}
                    </td>
                  </tr>
                  {removing === r.key && r.member && (
                    <tr className="border-b border-slate-100 bg-rose-50">
                      <td colSpan={7} className="px-4 py-3">
                        <div className="flex flex-col sm:flex-row sm:items-center gap-3">
                          <p className="flex-1 text-xs text-rose-900">{r.kind === 'invited' ? `Cancel ${r.name}'s invitation?` : `Remove ${r.name} from the team? Work you sent them is kept.`}</p>
                          <div className="flex gap-2">
                            <button onClick={() => setRemoving(null)} className="px-3 py-1.5 rounded-full text-xs font-semibold text-slate-700 bg-white border border-slate-200">
                              Keep
                            </button>
                            <button
                              onClick={() => {
                                onRemoveMember(r.member!);
                                setRemoving(null);
                              }}
                              className="px-3 py-1.5 rounded-full text-xs font-semibold text-white bg-rose-600 hover:bg-rose-700"
                            >
                              {r.kind === 'invited' ? 'Cancel invite' : 'Remove'}
                            </button>
                          </div>
                        </div>
                      </td>
                    </tr>
                  )}
                  {isOpen && (
                    <tr className="border-b border-slate-200 bg-slate-50">
                      <td />
                      <td colSpan={6} className="px-3 pb-4 pt-1">
                        <div className="grid md:grid-cols-[minmax(0,3fr)_minmax(0,2fr)] gap-4">
                          <div className="space-y-2">
                            <div className="flex items-center justify-between gap-2">
                              <h3 className="text-xs font-bold text-slate-900">Tests from {business.name}</h3>
                              {sends && r.member && r.kind === 'team' && (
                                <button onClick={() => setAssigning([r.member!.id])} className="text-xs font-semibold text-indigo-700 hover:text-indigo-900 inline-flex items-center gap-1">
                                  <Plus className="w-3.5 h-3.5" />
                                  Send a test
                                </button>
                              )}
                            </div>
                            {!r.member ? (
                              <p className="text-xs text-slate-500">Tests and training go to people on the team (job seekers who joined it).</p>
                            ) : st.theirs.length === 0 ? (
                              <p className="text-xs text-slate-500">Nothing sent yet.</p>
                            ) : (
                              <table className="w-full text-xs bg-white border border-slate-200 rounded-lg overflow-hidden">
                                <tbody className="divide-y divide-slate-100">
                                  {[...st.theirs]
                                    .sort((a, b) => b.assignedAt.localeCompare(a.assignedAt))
                                    .map((a) => {
                                      const t = testOf(a.testId)!;
                                      return (
                                        <tr key={a.id}>
                                          <td className="px-3 py-2">
                                            <button onClick={() => onOpenTest(t.id)} className="font-semibold text-slate-900 hover:text-indigo-700 text-left">
                                              {t.title}
                                            </button>
                                            <div className="mt-0.5 flex items-center gap-1.5">
                                              <KindChip test={t} />
                                              {a.certifiedAt && <span className="px-1.5 py-px rounded border text-[10px] font-semibold bg-amber-50 text-amber-700 border-amber-200">Certified</span>}
                                            </div>
                                          </td>
                                          <td className={`px-3 py-2 whitespace-nowrap ${isOverdue(a) ? 'text-rose-600 font-semibold' : 'text-slate-500'}`}>
                                            {a.completedAt ? `Done ${shortDate(a.completedAt)}` : a.startedAt ? 'In progress' : dueLabel(a) || 'Not started'}
                                          </td>
                                          <td className="px-3 py-2 text-right">
                                            <ScorePill score={a.completedAt ? a.score : undefined} />
                                          </td>
                                          <td className="pr-2 w-8 text-right">
                                            {sends && !a.completedAt && (
                                              <button onClick={() => onUnassign(a)} aria-label="Take back" title="Take back" className="p-1 text-slate-300 hover:text-rose-600">
                                                <X className="w-3.5 h-3.5" />
                                              </button>
                                            )}
                                          </td>
                                        </tr>
                                      );
                                    })}
                                </tbody>
                              </table>
                            )}
                          </div>
                          <div className="space-y-2">
                            <div className="flex items-center justify-between gap-2">
                              <h3 className="text-xs font-bold text-slate-900">Proven on Corprax</h3>
                              {p && (
                                <button onClick={() => onViewPerson(p.id)} className="text-xs font-semibold text-indigo-700 hover:text-indigo-900">
                                  Full profile
                                </button>
                              )}
                            </div>
                            {!p?.verifiedSkills.length ? (
                              <p className="text-xs text-slate-500">No Corprax test scores yet.</p>
                            ) : (
                              <ul className="bg-white border border-slate-200 rounded-lg divide-y divide-slate-100">
                                {[...p.verifiedSkills]
                                  .sort((a, b) => b.score - a.score)
                                  .slice(0, 8)
                                  .map((v) => (
                                    <li key={`${v.skillId}-${v.testId}`} className="px-3 py-2 flex items-center gap-2 text-xs">
                                      <button onClick={() => onOpenTest(v.testId)} className="flex-1 min-w-0 text-left font-semibold text-slate-900 hover:text-indigo-700 truncate">
                                        {v.skillName}
                                      </button>
                                      <ScorePill score={v.score} />
                                    </li>
                                  ))}
                              </ul>
                            )}
                          </div>
                        </div>
                      </td>
                    </tr>
                  )}
                </React.Fragment>
              );
            })}
          </tbody>
        </table>
      </div>
      <p className="text-[11px] text-slate-500">
        Everyone starts as a Member, in Work only. {manages ? 'Change a role to let someone do more, and tick Hire for people who hire.' : 'The owner and admins set roles and Hire access.'} Scores: green 88+, amber 75–87.
      </p>

      {assigning && (
        <AssignDialog
          members={active}
          initial={assigning}
          tests={tests}
          business={business}
          nameOf={nameOfMember}
          onClose={() => setAssigning(null)}
          onAssign={(members, test, due, note) => {
            onAssign(members, test, due, note);
            setAssigning(null);
          }}
        />
      )}
    </div>
  );
};

// Picking who gets what: the company's training, its own simulations and tests, then Corprax's library
export const AssignDialog: React.FC<{
  members: TeamMember[];
  initial: string[];
  initialTestId?: string;
  tests: AssessmentTest[];
  business: Business;
  nameOf: (m: TeamMember) => string;
  onClose: () => void;
  onAssign: (members: TeamMember[], test: AssessmentTest, dueDate?: string, note?: string) => void;
  // A heading in place of the default (e.g. a course being sent)
  title?: string;
}> = ({ members, initial, initialTestId, tests, business, nameOf, onClose, onAssign, title }) => {
  const [who, setWho] = useState<string[]>(initial);
  const [testId, setTestId] = useState<string | null>(initialTestId ?? null);
  const [q, setQ] = useState('');
  const [due, setDue] = useState('');
  const [note, setNote] = useState('');
  const visibility = useLibraryVisibility();
  const groups = useMemo(() => {
    const match = (t: AssessmentTest) => !q.trim() || `${t.title} ${t.category} ${t.skillsTested.join(' ')}`.toLowerCase().includes(q.trim().toLowerCase());
    const own = tests.filter((t) => t.businessId === business.id && match(t));
    return [
      { label: 'Your training', items: own.filter((t) => t.purpose === 'training') },
      { label: 'Your job simulations and tests', items: own.filter((t) => t.purpose !== 'training') },
      { label: "Corprax's library", items: tests.filter((t) => isPublic(t) && t.businessId !== business.id && !testHidden(visibility, t) && match(t)).slice(0, 30) },
    ].filter((g) => g.items.length);
  }, [tests, q, business.id, visibility]);
  const test = tests.find((t) => t.id === testId);
  const chosen = members.filter((m) => who.includes(m.id));

  return (
    <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center sm:p-4 bg-slate-900/60">
      <div role="dialog" aria-modal="true" aria-label="Send work to your team" className="bg-white sm:rounded-2xl rounded-t-2xl max-w-2xl w-full max-h-[90dvh] shadow-2xl flex flex-col">
        <div className="px-5 pt-4 pb-3 border-b border-slate-200 flex items-start justify-between gap-4">
          <div>
            <h2 className="text-lg font-bold text-slate-900">{title ?? 'Send work to your team'}</h2>
            <p className="text-sm text-slate-500">Training, a job simulation or a test. They'll find it on their Corprax home.</p>
          </div>
          <button onClick={onClose} aria-label="Close" className="p-1.5 text-slate-400 hover:text-slate-700 rounded-lg">
            <X className="w-5 h-5" />
          </button>
        </div>
        <div className="flex-1 overflow-y-auto px-5 py-4 space-y-5">
          <div className="space-y-2">
            <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">Who</div>
            <div className="flex flex-wrap gap-2">
              {members.map((m) => {
                const on = who.includes(m.id);
                return (
                  <button
                    key={m.id}
                    onClick={() => setWho((prev) => (on ? prev.filter((x) => x !== m.id) : [...prev, m.id]))}
                    className={`px-3 py-1.5 rounded-full border text-xs font-semibold inline-flex items-center gap-1 ${on ? 'bg-indigo-600 border-indigo-600 text-white' : 'bg-white border-slate-200 text-slate-700 hover:border-indigo-300'}`}
                  >
                    {on && <Check className="w-3.5 h-3.5" />}
                    {nameOf(m)}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="space-y-2">
            <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">What</div>
            <div className="relative">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                value={q}
                onChange={(e) => setQ(e.target.value)}
                placeholder="Search training, simulations and tests"
                className="w-full pl-9 pr-3 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-indigo-500"
              />
            </div>
            {groups.length === 0 && <p className="text-sm text-slate-500">Nothing matches.</p>}
            {groups.map((g) => (
              <div key={g.label} className="space-y-1">
                <div className="text-xs font-semibold text-slate-500 pt-2">{g.label}</div>
                {g.items.map((t) => (
                  <button
                    key={t.id}
                    onClick={() => setTestId(t.id)}
                    className={`w-full text-left px-3 py-2 rounded-lg border flex items-center gap-3 ${testId === t.id ? 'border-indigo-500 bg-indigo-50' : 'border-slate-200 hover:border-indigo-300'}`}
                  >
                    <span className="min-w-0 flex-1">
                      <span className="block text-sm font-semibold text-slate-900 truncate">{t.title}</span>
                      <span className="block text-xs text-slate-500">
                        {levelName(t.difficulty)} · ~{t.estimatedMinutes} min · {t.totalQuestions} questions
                      </span>
                    </span>
                    <KindChip test={t} />
                  </button>
                ))}
              </div>
            ))}
          </div>

          <div className="grid sm:grid-cols-2 gap-3">
            <label className="space-y-1 text-xs font-semibold text-slate-600">
              Due (optional)
              <input type="date" value={due} onChange={(e) => setDue(e.target.value)} className="w-full px-3 py-2 text-sm font-normal border border-slate-200 rounded-lg" />
            </label>
            <label className="space-y-1 text-xs font-semibold text-slate-600">
              Note (optional)
              <input
                value={note}
                onChange={(e) => setNote(e.target.value.slice(0, 300))}
                placeholder="e.g. Before your first week on the desk"
                className="w-full px-3 py-2 text-sm font-normal border border-slate-200 rounded-lg"
              />
            </label>
          </div>
        </div>
        <div className="px-5 py-3 border-t border-slate-200 flex justify-end gap-2">
          <button onClick={onClose} className="px-4 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-100 rounded-lg">
            Cancel
          </button>
          <button
            onClick={() => test && chosen.length && onAssign(chosen, test, due || undefined, note.trim() || undefined)}
            disabled={!test || !chosen.length}
            className="px-4 py-2 text-sm font-semibold text-white bg-indigo-600 hover:bg-indigo-700 disabled:bg-slate-300 rounded-lg"
          >
            Send to {chosen.length} {chosen.length === 1 ? 'person' : 'people'}
          </button>
        </div>
      </div>
    </div>
  );
};
