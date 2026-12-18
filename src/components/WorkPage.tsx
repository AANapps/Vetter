import React, { useState } from 'react';
import {
  AlertCircle,
  Award,
  Building2,
  Check,
  GraduationCap,
  ListTodo,
  LogOut,
  Play,
  RotateCcw,
  Settings,
  ShieldCheck,
  SquareKanban,
  Users,
  X,
} from 'lucide-react';
import { Assignment, AssessmentTest, Business, TeamMember } from '../types';
import { KindChip } from './TeamPage';
import { Pic } from './Pic';
import { PageHeader } from './PageHeader';
import { DocsToSign } from './DocsToSign';
import { useMyDocSigns } from '../lib/companyDocs';
import { WorkBoard } from './WorkBoard';
import { CertificateDetails, CertificateDialog } from './Certificate';
import { byUrgency, dueLabel, isOverdue, shortDate } from '../lib/work';
import { COURSES } from '../data/courses';

/**
 * Someone's work from the companies whose teams they're on, like a task manager: the tasks (training, job simulations
 * and tests) on a board or as a list, their training and certificates, their teams and invitations, and settings, where
 * they can leave a team. Results here stay between them and the company.
 */

export type WorkSection = Section;
type Section = 'boards' | 'tasks' | 'training' | 'certificates' | 'teams' | 'settings';

interface WorkPageProps {
  invitations: TeamMember[];
  memberships: TeamMember[];
  assignments: Assignment[];
  tests: AssessmentTest[];
  businesses: Business[];
  personName: string;
  onRespond: (member: TeamMember, accept: boolean) => void;
  onLeave: (member: TeamMember) => void;
  onStart: (assignment: Assignment, test: AssessmentTest) => void;
  onFindTests: () => void;
  // A course their company sent them (its lessons), opened on its page
  onOpenCourse?: (courseId: string) => void;
  // The company's projects and CRM boards (monday-style), for one of the companies whose team they're on
  renderBoards?: (businessId: string, myWork: { extra?: React.ReactNode; extraCount?: number }, pick: { companies: [string, string][]; onPick: (id: string) => void }) => React.ReactNode;
  // Just this section, with no menu or header: Work mode's workspace shows training, certificates and teams this way
  only?: Section;
  // Their account: documents companies sent them to sign
  myUid?: string;
}

const Card: React.FC<{ children: React.ReactNode; className?: string }> = ({ children, className = '' }) => (
  <section className={`bg-white border border-slate-200 rounded-2xl shadow-xs ${className}`}>{children}</section>
);

export const WorkPage: React.FC<WorkPageProps> = ({ invitations, memberships, assignments, tests, businesses, personName, onRespond, onLeave, onStart, onFindTests, onOpenCourse, renderBoards, only, myUid }) => {
  const docSigns = useMyDocSigns(myUid);
  // On a team, Work opens on the company's boards, as the company sees them
  const [picked, setSection] = useState<Section>(invitations.length && !memberships.length ? 'teams' : memberships.length && renderBoards ? 'boards' : 'tasks');
  const section = only ?? picked;
  const [boardsOf, setBoardsOf] = useState<string | null>(memberships[0]?.businessId ?? null);
  const companies = [...new Map(memberships.map((m) => [m.businessId, m.companyName])).entries()];
  const boardCompany = companies.find(([id]) => id === boardsOf) ?? companies[0];
  // The boards take the whole width, with the menu as a row above them
  const wide = section === 'boards';
  const [cert, setCert] = useState<CertificateDetails | null>(null);
  const [leaving, setLeaving] = useState<string | null>(null);
  const [railOpen, setRailOpen] = useState(false);
  const railTimer = React.useRef<number | undefined>(undefined);
  const hoverRail = (open: boolean) => {
    window.clearTimeout(railTimer.current);
    railTimer.current = window.setTimeout(() => setRailOpen(open), open ? 120 : 200);
  };
  React.useEffect(() => () => window.clearTimeout(railTimer.current), []);

  const testOf = (a: Assignment) => tests.find((t) => t.id === a.testId);
  const logoOf = (businessId: string) => businesses.find((b) => b.id === businessId)?.logo;
  // A course sent from Corprax's library: its lessons first, then the test it ends in
  const courseOf = (a: Assignment) => (a.courseId ? COURSES.find((c) => c.id === a.courseId) : undefined);
  const isTraining = (a: Assignment) => !!courseOf(a) || testOf(a)?.purpose === 'training';
  const open = assignments.filter((a) => !a.completedAt);
  const late = assignments.filter(isOverdue);
  const certified = assignments.filter((a) => a.certifiedAt);
  const certificateOf = (a: Assignment, t: AssessmentTest): CertificateDetails => ({
    id: a.id,
    name: personName,
    trainingTitle: t.title,
    companyName: a.companyName,
    skills: t.skillsTested,
    score: a.certificateScore ?? a.score ?? 0,
    certifiedAt: a.certifiedAt!,
  });

  const menu: { id: Section; label: string; icon: React.ComponentType<{ className?: string }>; count?: number; alert?: boolean }[] = [
    ...(memberships.length && renderBoards ? [{ id: 'boards' as Section, label: 'Project manager', icon: SquareKanban }] : []),
    { id: 'tasks', label: 'My work', icon: ListTodo, count: open.length + docSigns.filter((x) => !x.signedAt).length, alert: late.length > 0 },
    { id: 'training', label: 'Training', icon: GraduationCap, count: assignments.filter((a) => isTraining(a) && !a.completedAt).length },
    { id: 'certificates', label: 'Certificates', icon: Award, count: certified.length },
    { id: 'teams', label: 'Teams', icon: Users, count: memberships.length, alert: invitations.length > 0 },
    { id: 'settings', label: 'Settings', icon: Settings },
  ];

  // The button on a task: start it, carry on, see the certificate or do training again
  const action = (a: Assignment, t: AssessmentTest, small = false) => {
    const size = small ? 'px-3 py-1.5 text-xs' : 'px-4 py-2 text-sm';
    if (a.completedAt) {
      return (
        <span className="flex items-center gap-2 flex-wrap">
          {a.certifiedAt && (
            <button onClick={() => setCert(certificateOf(a, t))} className={`${size} rounded-full font-semibold text-amber-800 bg-amber-50 border border-amber-200 hover:bg-amber-100 inline-flex items-center gap-1`}>
              <Award className="w-3.5 h-3.5" />
              Certificate
            </button>
          )}
          {t.purpose === 'training' && (
            <button onClick={() => onStart(a, t)} className={`${size} rounded-full font-semibold text-indigo-700 bg-indigo-50 hover:bg-indigo-100 inline-flex items-center gap-1`}>
              <RotateCcw className="w-3.5 h-3.5" />
              Again
            </button>
          )}
        </span>
      );
    }
    return (
      <button onClick={() => onStart(a, t)} className={`${size} rounded-full font-semibold text-white bg-indigo-600 hover:bg-indigo-700 inline-flex items-center gap-1.5`}>
        <Play className="w-3.5 h-3.5 fill-current" />
        {a.startedAt ? 'Continue' : t.purpose === 'training' ? 'Start training' : 'Start'}
      </button>
    );
  };

  const empty = (text: string, cta?: React.ReactNode) => (
    <div className="p-8 text-center rounded-2xl border border-dashed border-slate-300 bg-white space-y-2">
      <ListTodo className="w-8 h-8 text-slate-300 mx-auto" />
      <p className="text-sm text-slate-500 max-w-sm mx-auto">{text}</p>
      {cta}
    </div>
  );

  const body = (
    <>
          {/* ---------- The company's boards, as it sees them ---------- */}
          {section === 'boards' &&
            boardCompany &&
            (() => {
              // What the company sent them (training, job simulations, tests), in My work under their board items
              const sent = assignments.filter((a) => a.businessId === boardCompany[0] && !a.completedAt).sort(byUrgency);
              const unsigned = docSigns.filter((x) => x.businessId === boardCompany[0] && !x.signedAt);
              const extra = sent.length || unsigned.length ? (
                <div className="space-y-3">
                <DocsToSign signs={docSigns} personName={personName} businessId={boardCompany[0]} compact />
                {sent.length > 0 && <section className="bg-white border border-slate-200 rounded-2xl overflow-hidden">
                  <h3 className="px-4 py-2.5 text-sm font-bold text-slate-800 border-b border-slate-100">
                    Training and tests from {boardCompany[1]} <span className="font-normal text-slate-400 tabular-nums">{sent.length}</span>
                  </h3>
                  <ul className="divide-y divide-slate-100">
                    {sent.map((a) => {
                      const t = testOf(a);
                      if (!t) return null;
                      return (
                        <li key={a.id} className="px-4 py-2.5 flex flex-wrap items-center gap-3">
                          <span className="min-w-0 flex-1">
                            <span className="block text-sm font-semibold text-slate-900 truncate">{t.title}</span>
                            <span className={`block text-[11px] ${isOverdue(a) ? 'text-rose-700 font-semibold' : 'text-slate-500'}`}>
                              {isTraining(a) ? 'Training' : 'Test'}
                              {a.dueDate ? ` · ${dueLabel(a)}` : ''}
                            </span>
                          </span>
                          {action(a, t, true)}
                        </li>
                      );
                    })}
                  </ul>
                </section>}
                </div>
              ) : undefined;
              return renderBoards?.(boardCompany[0], { extra, extraCount: sent.length + unsigned.length }, { companies, onPick: setBoardsOf });
            })()}

          {/* ---------- My tasks ---------- */}
          {section === 'tasks' && (
            <>
              <PageHeader title="My work" sub="Training, job simulations and tests your teams sent you. Only you and that company see the results." />
              <DocsToSign signs={docSigns} personName={personName} />
              {memberships.length === 0 && assignments.length === 0 ? (
                empty('You’re not on a team yet. When a company invites you to its team, the work it sends you appears here.', (
                  <button onClick={onFindTests} className="px-4 py-2 rounded-full bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-semibold">
                    Take a Corprax test meanwhile
                  </button>
                ))
              ) : (
                <WorkBoard
                  side="person"
                  whoLabel="From"
                  defaultView="mine"
                  rows={assignments.filter((a) => testOf(a)).map((a) => ({ a, test: testOf(a)!, who: a.companyName, whoPic: logoOf(a.businessId), whoId: a.businessId }))}
                  onOpen={(r) => (r.a.completedAt ? undefined : onStart(r.a, r.test))}
                  renderAction={(r) => action(r.a, r.test, true)}
                />
              )}
            </>
          )}

          {/* ---------- Training ---------- */}
          {section === 'training' && (
            <>
              <PageHeader title="Training" sub="Courses your teams set you. Untimed; pass it to earn a certificate, and do it again any time." />
              {assignments.filter(isTraining).length === 0 ? (
                empty('No training yet. When your team sends you training, it appears here.')
              ) : (
                <ul className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  {assignments
                    .filter(isTraining)
                    .sort(byUrgency)
                    .map((a) => {
                      const t = testOf(a);
                      if (!t) return null;
                      const course = courseOf(a);
                      return (
                        <li key={a.id}>
                          <Card className="p-5 h-full flex flex-col gap-3">
                            <div className="flex items-start gap-3">
                              <span className="w-11 h-11 rounded-xl bg-emerald-50 text-emerald-700 flex items-center justify-center shrink-0">
                                <GraduationCap className="w-5 h-5" />
                              </span>
                              <div className="min-w-0">
                                <div className="text-sm font-bold text-slate-900">{course?.title ?? t.title}</div>
                                <div className="text-xs text-slate-500">
                                  {a.companyName} · {course ? `course, then ${t.title}` : `~${t.estimatedMinutes} min`}
                                  {dueLabel(a) && ` · ${dueLabel(a)}`}
                                </div>
                              </div>
                            </div>
                            {t.skillsTested.length > 0 && (
                              <div className="flex flex-wrap gap-1.5">
                                {t.skillsTested.slice(0, 4).map((s) => (
                                  <span key={s} className="px-2 py-0.5 rounded-full bg-slate-100 text-[11px] text-slate-600">
                                    {s}
                                  </span>
                                ))}
                              </div>
                            )}
                            <div className="mt-auto flex items-center justify-between gap-2">
                              <span className="text-xs text-slate-500">
                                {a.completedAt ? `Best ${a.score}/100${a.certifiedAt ? ' · certified' : ''}` : a.startedAt ? 'In progress' : 'Not started'}
                              </span>
                              <span className="flex items-center gap-2">
                                {course && onOpenCourse && (
                                  <button onClick={() => onOpenCourse(course.id)} className="px-3 py-1.5 text-xs rounded-full font-semibold text-slate-700 border border-slate-300 hover:bg-slate-50">
                                    Open course
                                  </button>
                                )}
                                {action(a, t, true)}
                              </span>
                            </div>
                          </Card>
                        </li>
                      );
                    })}
                </ul>
              )}
            </>
          )}

          {/* ---------- Certificates ---------- */}
          {section === 'certificates' && (
            <>
              <PageHeader title="Certificates" sub="Training you've passed. Open one to see, download or share it." />
              {certified.length === 0 ? (
                empty('No certificates yet. Pass a piece of training your team sends you to earn one.')
              ) : (
                <ul className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-4">
                  {certified.map((a) => {
                    const t = testOf(a);
                    if (!t) return null;
                    return (
                      <li key={a.id}>
                        <button onClick={() => setCert(certificateOf(a, t))} className="w-full text-left rounded-2xl overflow-hidden border border-amber-200 bg-white hover:shadow-md transition-shadow">
                          <div className="h-20 bg-gradient-to-br from-amber-200 via-amber-100 to-white flex items-center justify-center">
                            <Award className="w-9 h-9 text-amber-600" />
                          </div>
                          <div className="p-4 space-y-1">
                            <div className="text-sm font-bold text-slate-900">{t.title}</div>
                            <div className="text-xs text-slate-500">
                              {a.companyName} · {shortDate(a.certifiedAt)} · {a.certificateScore ?? a.score}/100
                            </div>
                          </div>
                        </button>
                      </li>
                    );
                  })}
                </ul>
              )}
            </>
          )}

          {/* ---------- Teams ---------- */}
          {section === 'teams' && (
            <>
              <PageHeader title="Teams" sub="Companies whose teams you're on, and invitations to join." />
              {invitations.map((m) => (
                <Card key={m.id} className="p-5 flex flex-col sm:flex-row sm:items-center gap-4 border-indigo-200">
                  <Pic src={logoOf(m.businessId) ?? ''} alt="" className="w-12 h-12 rounded-xl bg-slate-100 shrink-0" />
                  <div className="min-w-0 flex-1">
                    <div className="text-sm font-bold text-slate-900">{m.companyName} invited you to its team</div>
                    <p className="text-xs text-slate-600">
                      They'll be able to send you training, job simulations and tests, and see how you do on those. Nothing else on your profile changes, and those results
                      aren't public.
                    </p>
                  </div>
                  <div className="flex gap-2 shrink-0">
                    <button onClick={() => onRespond(m, false)} className="px-4 py-2 rounded-full text-sm font-semibold text-slate-700 border border-slate-300 hover:bg-slate-50">
                      Decline
                    </button>
                    <button onClick={() => onRespond(m, true)} className="px-4 py-2 rounded-full text-sm font-semibold text-white bg-indigo-600 hover:bg-indigo-700 inline-flex items-center gap-1">
                      <Check className="w-4 h-4" />
                      Join
                    </button>
                  </div>
                </Card>
              ))}
              {memberships.length === 0 && invitations.length === 0 && empty('You’re not on a team yet. A company can invite you from its Team page.')}
              <ul className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {memberships.map((m) => {
                  const theirs = assignments.filter((a) => a.memberId === m.id);
                  const done = theirs.filter((a) => a.completedAt);
                  const avg = done.length ? Math.round(done.reduce((s, a) => s + (a.score ?? 0), 0) / done.length) : undefined;
                  return (
                    <li key={m.id}>
                      <Card className="overflow-hidden">
                        <div className="h-14 bg-gradient-to-r from-slate-800 to-indigo-800" />
                        <div className="px-5 pb-5 -mt-7 space-y-3">
                          <Pic src={logoOf(m.businessId) ?? ''} alt="" className="w-14 h-14 rounded-xl border-4 border-white bg-slate-100" />
                          <div>
                            <div className="text-base font-bold text-slate-900">{m.companyName}</div>
                            <div className="text-xs text-slate-500">On the team since {shortDate(m.joinedAt ?? m.invitedAt)}</div>
                          </div>
                          <div className="grid grid-cols-3 gap-2 text-center pt-3 border-t border-slate-100">
                            {[
                              ['Open', theirs.length - done.length],
                              ['Done', done.length],
                              ['Average', avg ?? '–'],
                            ].map(([k, v]) => (
                              <div key={k}>
                                <div className="text-base font-bold font-mono tabular-nums text-slate-900">{v}</div>
                                <div className="text-[11px] text-slate-500">{k}</div>
                              </div>
                            ))}
                          </div>
                          <div className="flex gap-2">
                            <button
                              onClick={() => {
                                setSection('tasks');
                              }}
                              className="flex-1 px-3 py-2 rounded-full text-xs font-semibold text-indigo-700 border border-indigo-200 hover:bg-indigo-50"
                            >
                              See tasks
                            </button>
                            <button onClick={() => setSection('settings')} className="px-3 py-2 rounded-full text-xs font-semibold text-slate-600 border border-slate-200 hover:bg-slate-50 inline-flex items-center gap-1">
                              <Settings className="w-3.5 h-3.5" />
                              Settings
                            </button>
                          </div>
                        </div>
                      </Card>
                    </li>
                  );
                })}
              </ul>
            </>
          )}

          {/* ---------- Settings: what a team sees, and leaving it ---------- */}
          {section === 'settings' && (
            <>
              <PageHeader title="Settings" sub="What your teams can see, and leaving a team." />
              <Card className="p-5 flex gap-4">
                <ShieldCheck className="w-6 h-6 text-emerald-600 shrink-0" />
                <div className="text-sm text-slate-700 space-y-1">
                  <p className="font-semibold text-slate-900">What a team can see</p>
                  <p>The work it sends you and how you do on it, and your public Corprax profile. Not your other teams, not other companies' tests, and not where you've applied.</p>
                </div>
              </Card>
              {memberships.length === 0 ? (
                empty('You’re not on any team.')
              ) : (
                <Card className="divide-y divide-slate-100">
                  {memberships.map((m) => (
                    <div key={m.id} className="p-5 space-y-3">
                      <div className="flex items-center gap-3">
                        <Pic src={logoOf(m.businessId) ?? ''} alt="" className="w-10 h-10 rounded-xl bg-slate-100 shrink-0" />
                        <div className="min-w-0 flex-1">
                          <div className="text-sm font-bold text-slate-900">{m.companyName}</div>
                          <div className="text-xs text-slate-500">Joined {shortDate(m.joinedAt ?? m.invitedAt)}</div>
                        </div>
                        {leaving !== m.id && (
                          <button onClick={() => setLeaving(m.id)} className="px-4 py-2 rounded-full text-xs font-semibold text-rose-700 border border-rose-200 hover:bg-rose-50 inline-flex items-center gap-1.5">
                            <LogOut className="w-3.5 h-3.5" />
                            Leave team
                          </button>
                        )}
                      </div>
                      {leaving === m.id && (
                        <div className="p-4 rounded-xl bg-rose-50 border border-rose-200 flex flex-col sm:flex-row sm:items-center gap-3">
                          <AlertCircle className="w-5 h-5 text-rose-600 shrink-0" />
                          <p className="flex-1 text-xs text-rose-900">
                            Leave {m.companyName}'s team? They won't be able to send you work any more. What you've already done stays with them; they'd need to invite you again.
                          </p>
                          <div className="flex gap-2 shrink-0">
                            <button onClick={() => setLeaving(null)} className="px-3 py-1.5 rounded-full text-xs font-semibold text-slate-700 bg-white border border-slate-200">
                              Cancel
                            </button>
                            <button
                              onClick={() => {
                                onLeave(m);
                                setLeaving(null);
                              }}
                              className="px-3 py-1.5 rounded-full text-xs font-semibold text-white bg-rose-600 hover:bg-rose-700 inline-flex items-center gap-1"
                            >
                              <X className="w-3.5 h-3.5" />
                              Leave
                            </button>
                          </div>
                        </div>
                      )}
                    </div>
                  ))}
                </Card>
              )}
            </>
          )}
    </>
  );

  // One section on its own, inside the workspace's page (Work mode's sidebar opens it)
  if (only)
    return (
      <div className="space-y-5">
        {body}
        {cert && <CertificateDialog cert={cert} onClose={() => setCert(null)} />}
      </div>
    );

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 py-8">
      {/* Whose work this is: the company (or companies) whose team they're on */}
      {companies.length > 0 && (
        <div className="mb-5 flex flex-wrap items-center gap-3">
          {logoOf(boardCompany[0]) ? (
            <Pic src={logoOf(boardCompany[0])!} alt="" referrerPolicy="no-referrer" className="w-10 h-10 rounded-xl object-cover bg-slate-100 border border-slate-200" />
          ) : (
            <span className="w-10 h-10 rounded-xl bg-indigo-50 text-indigo-700 font-bold grid place-items-center">{boardCompany[1][0]}</span>
          )}
          <div className="min-w-0">
            <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">Work at</div>
            {companies.length > 1 ? (
              <select value={boardCompany[0]} onChange={(e) => setBoardsOf(e.target.value)} aria-label="Company" className="text-lg font-bold text-slate-900 bg-transparent pr-6 -ml-1 focus:outline-none">
                {companies.map(([id, name]) => (
                  <option key={id} value={id}>
                    {name}
                  </option>
                ))}
              </select>
            ) : (
              <div className="text-lg font-bold text-slate-900 leading-tight">{boardCompany[1]}</div>
            )}
          </div>
        </div>
      )}
      <div className={`grid grid-cols-1 gap-6 items-start ${wide ? '' : 'lg:grid-cols-[56px_minmax(0,1fr)]'}`}>
        {/* Side menu: a strip of pills on phones, and above the boards (which need the width). On wide screens a rail of
            icons that opens over the page while the pointer is on it, like the main menu (user, 2026-12-18) */}
        <aside className={wide ? '' : 'lg:sticky lg:top-20 lg:z-30'}>
        <div
          onMouseEnter={() => hoverRail(true)}
          onMouseLeave={() => hoverRail(false)}
          onFocus={(e) => e.target.matches(':focus-visible') && setRailOpen(true)}
          onBlur={(e) => !e.currentTarget.contains(e.relatedTarget as Node) && !e.currentTarget.matches(':hover') && hoverRail(false)}
          className={`space-y-3 ${
            wide
              ? ''
              : `lg:absolute lg:top-0 lg:left-0 lg:transition-[width] lg:duration-200 ${railOpen ? 'lg:w-[240px] lg:drop-shadow-2xl' : 'lg:w-14 lg:[&_.rail-hide]:hidden lg:[&_nav_button>span]:hidden lg:[&_nav_button]:justify-center lg:[&_nav_button]:px-0 lg:[&_nav]:p-1.5'}`
          }`}
        >
          <Card className={`rail-hide overflow-hidden hidden ${wide ? '' : 'lg:block'}`}>
            <div className="h-12" style={{ background: 'linear-gradient(120deg, #312e81 0%, #4f46e5 45%, #7c3aed 100%)' }} />
            <div className="px-4 pb-4 -mt-5 space-y-1">
              <span className="w-10 h-10 rounded-xl bg-white border border-slate-200 shadow-xs flex items-center justify-center text-indigo-600">
                <SquareKanban className="w-5 h-5" />
              </span>
              <div className="text-sm font-bold text-slate-900 pt-1">Work</div>
              <div className="text-xs text-slate-500">
                {open.length} open{late.length > 0 && <span className="text-rose-600 font-semibold"> · {late.length} late</span>} · {memberships.length}{' '}
                {memberships.length === 1 ? 'team' : 'teams'}
              </div>
            </div>
          </Card>
          <nav aria-label="Work" className={`flex gap-1 overflow-x-auto ${wide ? '' : 'lg:flex-col lg:overflow-visible lg:bg-white lg:border lg:border-slate-200 lg:rounded-2xl lg:p-2 lg:shadow-xs'}`}>
            {menu.map((m) => (
              <button
                key={m.id}
                title={m.label}
                onClick={() => (setSection(m.id), setRailOpen(false))}
                aria-current={section === m.id ? 'page' : undefined}
                className={`shrink-0 flex items-center gap-2.5 px-3 py-2 rounded-xl text-sm font-semibold transition-colors ${
                  section === m.id ? 'bg-indigo-50 text-indigo-700' : 'text-slate-600 hover:bg-slate-50 hover:text-slate-900'
                }`}
              >
                <m.icon className="w-4 h-4" />
                <span className="flex-1 text-left">{m.label}</span>
                {m.alert && <span className="w-2 h-2 rounded-full bg-rose-500" />}
                {!!m.count && <span className="text-[11px] font-mono tabular-nums text-slate-400">{m.count}</span>}
              </button>
            ))}
          </nav>
          {/* Invitations wait here, beside every section, so the page itself never moves */}
          {invitations.length > 0 && section !== 'teams' && (
            <button onClick={() => setSection('teams')} className="rail-hide w-full p-3 rounded-2xl border border-indigo-200 bg-gradient-to-r from-indigo-50 to-violet-50 text-left flex items-center gap-3">
              <Building2 className="w-5 h-5 text-indigo-600 shrink-0" />
              <span className="flex-1 min-w-0 text-xs text-slate-800">
                <span className="font-bold">{invitations.map((i) => i.companyName).join(', ')}</span> invited you
              </span>
              <span className="text-xs font-semibold text-indigo-700">Review</span>
            </button>
          )}
        </div>
        </aside>

        <main className="min-w-0 space-y-5">
          {body}
        </main>
      </div>
      {cert && <CertificateDialog cert={cert} onClose={() => setCert(null)} />}
    </div>
  );
};
