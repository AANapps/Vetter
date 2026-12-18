import { imageFromFile } from '../lib/imageUpload';
import { openWorkOnMain } from '../lib/hireHost';
import React, { useEffect, useRef, useState } from 'react';
import { AiMark, BrandSparkle, BrandWordmark } from './Brand';
import { ThemeToggle } from './ThemeToggle';
import { Pic } from './Pic';
import { UserRole } from '../types';
import { ArrowLeftRight,
  BookOpen, Building2, LogOut, Menu, ShieldCheck, Trophy, X, Bell, Briefcase, ChevronDown, ClipboardCheck, GraduationCap, House, UsersRound, FolderKanban, Search, Users, ListTodo, UserRound, MoreHorizontal, ExternalLink, CreditCard, Network, Bot, Handshake, Settings, Zap, FlaskConical, Lock } from 'lucide-react';

export type AppTab =
  | 'home'
  | 'profile'
  | 'work'
  | 'jobs'
  | 'tests'
  | 'companies'
  | 'learn'
  | 'upskill'
  | 'business-home'
  | 'business-map'
  | 'business-work'
  | 'business-agents'
  | 'business-automations'
  | 'business-agent-tests'
  | 'business-jobs'
  | 'business-tests'
  | 'business-candidates'
  | 'business-team'
  | 'business-projects'
  | 'business-training'
  | 'business-mywork'
  | 'ranked'
  | 'guides';

type TabIcon = React.ComponentType<{ className?: string }>;

// Companies have jobs, tests and candidates: each job's tests go out to candidates, who take them
export const NAV_TABS: Record<'candidate' | 'recruiter', { id: AppTab; label: string; icon: TabIcon; group?: string }[]> = {
  // Kept to what a candidate does when looking for work: their home, tests, jobs, where they rank and their profile.
  // Work from their team is a
  // mode of its own, switched to from their name (Work mode). The rest is
  // under More (MORE_TABS)
  candidate: [
    // Ranked straight after Home (user, 2026-12-12)
    { id: 'home', label: 'Home', icon: House },
    { id: 'ranked', label: 'Ranked', icon: Trophy },
    { id: 'tests', label: 'Tests', icon: ClipboardCheck },
    { id: 'jobs', label: 'Jobs', icon: Briefcase },
    // Courses in the menu itself, no longer under More (user, 2026-12-12)
    { id: 'learn', label: 'Courses', icon: GraduationCap },
    { id: 'profile', label: 'Profile', icon: UserRound },
  ],
  // Companies have two products (user, 2026-12-02), never in one menu: Hire (this list) and Work (WORK_TABS). Each
  // has its own AI chat home with its own suggestions; the switcher by the logo moves between them
  recruiter: [
    { id: 'business-home', label: 'Home', icon: House },
    { id: 'business-jobs', label: 'Jobs', icon: Briefcase },
    { id: 'business-candidates', label: 'Candidates', icon: Users },
    { id: 'business-tests', label: 'Tests', icon: ClipboardCheck },
    { id: 'business-team', label: 'Team', icon: UsersRound, group: 'Your team' },
    { id: 'business-training', label: 'Training', icon: GraduationCap, group: 'Your team' },
  ],
};
const YOUR_TEAM_TABS = NAV_TABS.recruiter.filter((t) => t.group === 'Your team');

// Corprax Work: running the company. Its own chat home, the Project manager (projects and CRM), AI agents and the map
export const WORK_TABS: { id: AppTab; label: string; icon: TabIcon; group?: string }[] = [
  { id: 'business-work', label: 'Home', icon: House },
  // What the company sent you: training, tests, documents to sign, certificates (user, 2026-12-18)
  { id: 'business-mywork', label: 'My work', icon: ListTodo },
  { id: 'business-projects', label: 'Project manager', icon: FolderKanban },
  { id: 'business-automations', label: 'Automations', icon: Zap },
  { id: 'business-agents', label: 'Agents', icon: Bot },
  // Testing AI agents built elsewhere has its own button (user, 2026-12-14)
  { id: 'business-agent-tests', label: 'Agent tests', icon: FlaskConical },
  { id: 'business-map', label: 'Company Map', icon: Network },
  ...YOUR_TEAM_TABS,
];
// Team and Training are in both products (user, 2026-12-14): they don't switch the menu, it stays on the product you came from
export const SHARED_TABS: AppTab[] = YOUR_TEAM_TABS.map((t) => t.id);
export const isWorkTab = (t: AppTab) => !SHARED_TABS.includes(t) && WORK_TABS.some((w) => w.id === t);
// Which product's menu to show: a shared page keeps the product last used (App remembers it under this key)
export const PRODUCT_KEY = 'corprax-product';
const inWorkMenu = (t: AppTab) => {
  if (!SHARED_TABS.includes(t)) return isWorkTab(t);
  try {
    return localStorage.getItem(PRODUCT_KEY) === 'work';
  } catch {
    return false;
  }
};
// While the rest of Work is being built, companies get only its CRM (the Project manager page in CRM-only mode)
// The rest of Work shows too, each opening its coming-soon page with a demo to try (user, 2026-12-12)
const WORK_CRM_TABS: { id: AppTab; label: string; icon: TabIcon; group?: string }[] = [
  // Work's AI chat, for everyone in Work (user, 2026-12-18)
  { id: 'business-work', label: 'Home', icon: House },
  { id: 'business-mywork', label: 'My work', icon: ListTodo },
  // Called Project manager, as in the full Work menu (user, 2026-12-14); it holds the CRM
  { id: 'business-projects', label: 'Project manager', icon: FolderKanban },
  // Open to every company since 2026-12-14: drafted from its job descriptions, the way into the rest of Work
  { id: 'business-map', label: 'Company Map', icon: Network },
  ...YOUR_TEAM_TABS,
  { id: 'business-automations', label: 'Automations', icon: Zap, group: 'Coming soon' },
  { id: 'business-agents', label: 'Agents', icon: Bot, group: 'Coming soon' },
  { id: 'business-agent-tests', label: 'Agent tests', icon: FlaskConical, group: 'Coming soon' },
];

// A candidate's other pages, under More: still a click away, never in the way
// Empty since Courses moved into the menu (user, 2026-12-12): More shows only when it has something in it
export const MORE_TABS: { id: AppTab; label: string; icon: TabIcon; blurb: string }[] = [];

const VIEWS: { role: UserRole; label: string }[] = [
  { role: 'candidate', label: 'candidate view' },
  { role: 'recruiter', label: 'business view' },
  { role: 'admin', label: 'Corprax team view' },
];

export interface NavNotification {
  id: string;
  text: string;
  detail: string;
  when: string;
  read: boolean;
}

interface NavigationProps {
  currentTab: AppTab;
  onTabChange: (tab: AppTab) => void;
  activeRole: UserRole;
  // Who's looking isn't known yet: just the logo, so the wrong menu never flashes up
  pending?: boolean;
  onRoleChange: (role: UserRole) => void;
  // A company's plan, billing and cancelling (the plans dialog); absent for everyone else
  onPlans?: () => void;
  // Account settings: name, photo, email, password, deleting the account (user, 2026-12-12)
  onAccountSettings?: () => void;
  // With accounts: sign in and out, and the view switcher only for the Corprax team. Without, the demo's view switcher
  accounts?: {
    signedIn: boolean;
    email?: string;
    canSwitchViews: boolean;
    onSignIn: () => void;
    onJoin: () => void;
    onSignOut: () => void;
    // Delete account (or, for a company owner, ask to close the company)
    onDeleteAccount?: () => void;
  };
  userAvatar: string;
  userName: string;
  userTitle: string;
  // Company staff: upload their own photo from the account menu, or take it off (null); hasPhoto when they have one
  onPhoto?: (photo: string | null) => void;
  hasPhoto?: boolean;
  // Company staff: open the company profile (the owner edits it; everyone sets their own photo)
  onOpenProfile?: () => void;
  // Affiliates (src/lib/affiliates.ts): their affiliate portal's address
  affiliatePortal?: string;
  // The signed-in candidate's notifications, newest first
  notifications?: NavNotification[];
  // Companies: a count beside a page in the menu, e.g. requests to join waiting on Team
  alerts?: Partial<Record<AppTab, number>>;
  // No Hire access yet: Hire shows locked, and choosing it says how to get it
  onHireLocked?: () => void;
  onOpenNotification?: (id: string) => void;
  // Signed-out visitors get a plain website header instead of the app's
  visitor?: { onSignIn: (role?: 'candidate' | 'recruiter') => void; onJoin: (role?: 'candidate' | 'recruiter') => void; side?: 'candidates' | 'business'; onSide?: (side: 'candidates' | 'business') => void };
  // The search box, rendered in the bar (and full width on phones)
  renderSearch: (mobile: { onClose: () => void } | null) => React.ReactNode;
  // Companies: start a fresh chat with Corprax on the home page
  onNewChat?: () => void;
  // Candidates: what their teams have sent them, shown on the Work mode switch
  work?: { open: number; late: number; companies?: string[] };
  // Workspaces are in beta (src/lib/features.ts): without them there's no Work mode switch
  workspaces?: boolean;
  // Work is closed except its CRM: the Work menu is just CRM, and the switcher's Work opens it
  workCrmOnly?: boolean;
  // A job seeker on companies' teams (src/lib/companySide.ts): their own job-seeking side, and each company's Work | Hire
  // side; current is the company they're on (null: their own)
  sides?: { current: string | null; companies: { id: string; name: string }[]; onPick: (id: string | null) => void };
}

// The sparkle and the name in the brand's gradient: ✦ Corprax
const Wordmark: React.FC<{ onClick: () => void }> = ({ onClick }) => (
  <button onClick={onClick} aria-label="Corprax home" className="flex items-center shrink-0 hover:opacity-85 transition-opacity">
    <BrandWordmark />
  </button>
);

export const Navigation: React.FC<NavigationProps> = ({
  currentTab,
  onTabChange,
  activeRole,
  pending,
  onRoleChange,
  onPlans,
  onAccountSettings,
  alerts,
  onHireLocked,
  accounts,
  userAvatar,
  onPhoto,
  hasPhoto,
  onOpenProfile,
  affiliatePortal,
  userName,
  userTitle,
  notifications,
  onOpenNotification,
  visitor,
  renderSearch,
  onNewChat,
  work,
  workspaces = true,
  workCrmOnly = false,
  sides,
}) => {
  const [isBellOpen, setIsBellOpen] = useState(false);
  const bellRef = useRef<HTMLDivElement>(null);
  // Opening the bell clears its count: what was there is seen (kept on this device), though each stays listed and
  // marked until it's opened
  const [seen, setSeen] = useState<string[]>(() => {
    try {
      return JSON.parse(localStorage.getItem('corprax.seenNotifications') ?? '[]');
    } catch {
      return [];
    }
  });
  const unread = notifications?.filter((n) => !n.read && !seen.includes(n.id)).length ?? 0;
  const markSeen = () => {
    if (!notifications?.length) return;
    const next = [...new Set([...seen, ...notifications.map((n) => n.id)])].slice(-500);
    setSeen(next);
    try {
      localStorage.setItem('corprax.seenNotifications', JSON.stringify(next));
    } catch {
      // Private windows can refuse storage; the count then clears for this visit
    }
  };
  const tabs = NAV_TABS[activeRole === 'candidate' ? 'candidate' : 'recruiter'];
  // A candidate in Work mode: the bar shows the mode instead of the job-seeking tabs
  const inWork = workspaces && activeRole === 'candidate' && currentTab === 'work';
  const [isMeOpen, setIsMeOpen] = useState(false);
  const [isMoreOpen, setIsMoreOpen] = useState(false);
  const moreRef = useRef<HTMLDivElement>(null);
  const moreBottomRef = useRef<HTMLDivElement>(null);
  const [isMobileSearchOpen, setIsMobileSearchOpen] = useState(false);
  const meRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const onClick = (e: MouseEvent) => {
      if (!meRef.current?.contains(e.target as Node)) setIsMeOpen(false);
      if (!bellRef.current?.contains(e.target as Node)) setIsBellOpen(false);
      if (!moreRef.current?.contains(e.target as Node) && !moreBottomRef.current?.contains(e.target as Node)) setIsMoreOpen(false);
    };
    document.addEventListener('mousedown', onClick);
    return () => document.removeEventListener('mousedown', onClick);
  }, []);

  // The account menu: who's signed in, guides, the admin page and view switcher for the Corprax team, sign out
  const meMenu = () => (
    <>
      <div className="flex items-center gap-3">
                  <Pic src={userAvatar} alt="" referrerPolicy="no-referrer" className="w-12 h-12 rounded-full object-cover bg-slate-100 shrink-0" />
                  <div className="min-w-0">
                    <div className="text-sm font-semibold text-slate-900 truncate">{userName}</div>
                    <div className="text-xs text-slate-500 line-clamp-2">{userTitle}</div>
                    {onPhoto && !onOpenProfile && (
                      <div className="mt-1 flex items-center gap-2 text-[11px]">
                        <label className="font-semibold text-indigo-700 hover:text-indigo-900 cursor-pointer">
                          {hasPhoto ? 'Change photo' : 'Add photo'}
                          <input
                            type="file"
                            accept="image/png,image/jpeg,image/webp,image/gif"
                            className="sr-only"
                            onChange={async (e) => {
                              const file = e.target.files?.[0];
                              e.target.value = '';
                              if (!file) return;
                              try {
                                onPhoto(await imageFromFile(file, { size: 256, square: true }));
                              } catch (err) {
                                window.alert(err instanceof Error ? err.message : 'That photo couldn’t be added.');
                              }
                            }}
                          />
                        </label>
                        {hasPhoto && (
                          <button onClick={() => onPhoto(null)} className="text-slate-500 hover:text-rose-700">
                            Remove
                          </button>
                        )}
                      </div>
                    )}
                  </div>
                </div>
                {activeRole !== 'candidate' && onOpenProfile && (
                  <button
                    role="menuitem"
                    onClick={() => {
                      onOpenProfile();
                      setIsMeOpen(false);
                    }}
                    className="w-full py-1.5 text-xs font-semibold text-indigo-700 bg-white rounded-full"
                  >
                    Company profile
                  </button>
                )}
                {activeRole === 'candidate' && (
                  <button
                    role="menuitem"
                    onClick={() => {
                      onTabChange('profile');
                      setIsMeOpen(false);
                    }}
                    className="w-full py-1.5 text-xs font-semibold text-indigo-700 bg-white rounded-full"
                  >
                    View profile
                  </button>
                )}
                {/* A job seeker on companies' teams: their own side, or a company's Work | Hire side, as its people have it */}
                {sides && sides.companies.length > 0 && (
                  <div className="space-y-1">
                    <div className="px-1 text-[10px] font-semibold uppercase tracking-wider text-slate-400">Switch to</div>
                    {[
                      { id: null as string | null, name: 'Job seeking', blurb: 'Your profile, tests and jobs', icon: Briefcase },
                      ...sides.companies.map((c) => ({ id: c.id as string | null, name: c.name, blurb: 'Work and Hire, as the company has them', icon: Building2 })),
                    ].map((o) => {
                      const id = o.id;
                      const active = sides.current === id;
                      return (
                        <button
                          key={id ?? 'own'}
                          role="menuitemradio"
                          aria-checked={active}
                          onClick={() => {
                            setIsMeOpen(false);
                            if (!active) sides.onPick(id);
                          }}
                          className={`w-full flex items-center gap-3 px-3 py-2 rounded-xl text-left border ${active ? 'border-indigo-300 bg-indigo-50' : 'border-transparent hover:bg-slate-100'}`}
                        >
                          <o.icon className={`w-4 h-4 shrink-0 ${active ? 'text-indigo-600' : 'text-slate-400'}`} />
                          <span className="min-w-0 flex-1">
                            <span className="block text-sm font-semibold text-slate-900 truncate">{o.name}</span>
                            <span className="block text-[11px] text-slate-500">{o.blurb}</span>
                          </span>
                          {active && <span className="w-2 h-2 rounded-full bg-indigo-600" />}
                        </button>
                      );
                    })}
                  </div>
                )}
                {/* Two modes: looking for work, and Work (what their teams send them) */}
                {workspaces && activeRole === 'candidate' && (
                  <div className="space-y-1">
                    <div className="px-1 text-[10px] font-semibold uppercase tracking-wider text-slate-400">Mode</div>
                    {(
                      [
                        { id: 'seek', label: 'Job seeking', blurb: 'Tests, jobs and your profile', icon: Briefcase, active: !inWork, go: 'home' as AppTab },
                        {
                          id: 'work',
                          label: 'Work',
                          blurb: `${work?.companies?.length ? `${work.companies.join(', ')} · ` : ''}${work && work.open ? `${work.open} to do${work.late ? ` · ${work.late} late` : ''}` : 'Projects, tasks and training'}`,
                          icon: ListTodo,
                          active: inWork,
                          go: 'work' as AppTab,
                        },
                      ] as const
                    ).map((m) => (
                      <button
                        key={m.id}
                        role="menuitemradio"
                        aria-checked={m.active}
                        onClick={() => {
                          setIsMeOpen(false);
                          // Work opens in a tab of its own, as the company's workspace does; job seeking comes back here
                          if (m.id === 'work' && !m.active) { if (!openWorkOnMain()) window.open('/work/', '_blank', 'noopener'); }
                          else if (!m.active) onTabChange(m.go);
                        }}
                        className={`w-full flex items-center gap-3 px-3 py-2 rounded-xl text-left border ${m.active ? 'border-indigo-300 bg-indigo-50' : 'border-transparent hover:bg-slate-100'}`}
                      >
                        <m.icon className={`w-4 h-4 shrink-0 ${m.active ? 'text-indigo-600' : 'text-slate-400'}`} />
                        <span className="min-w-0 flex-1">
                          <span className="block text-sm font-semibold text-slate-900">{m.label}</span>
                          <span className={`block text-[11px] ${m.id === 'work' && work?.late ? 'text-rose-600' : 'text-slate-500'}`}>{m.blurb}</span>
                        </span>
                        {m.active ? <span className="w-2 h-2 rounded-full bg-indigo-600" /> : m.id === 'work' && <ExternalLink className="w-3.5 h-3.5 text-slate-400" />}
                      </button>
                    ))}
                  </div>
                )}
                <button
                  role="menuitem"
                  onClick={() => {
                    onTabChange('guides');
                    setIsMeOpen(false);
                  }}
                  className="w-full flex items-center justify-center gap-2 py-1.5 text-xs font-semibold text-slate-700 bg-white rounded-full"
                >
                  <BookOpen className="w-3.5 h-3.5 text-indigo-600" />
                  <span>How-to guides</span>
                </button>
                {onPlans && (
                  <button
                    role="menuitem"
                    onClick={() => {
                      setIsMeOpen(false);
                      onPlans();
                    }}
                    className="w-full flex items-center justify-center gap-2 py-1.5 text-xs font-semibold text-slate-700 bg-white rounded-full"
                  >
                    <CreditCard className="w-3.5 h-3.5 text-indigo-600" />
                    <span>Plan and billing</span>
                  </button>
                )}
                {onAccountSettings && (
                  <button
                    role="menuitem"
                    onClick={() => {
                      setIsMeOpen(false);
                      onAccountSettings();
                    }}
                    className="w-full flex items-center justify-center gap-2 py-1.5 text-xs font-semibold text-slate-700 bg-white rounded-full"
                    data-ref="account-settings"
                  >
                    <Settings className="w-3.5 h-3.5 text-indigo-600" />
                    <span>Account settings</span>
                  </button>
                )}
                <ThemeToggle />
                {accounts?.email && <div className="text-[11px] text-slate-500 truncate -mt-1">{accounts.email}</div>}
                {/* The Corprax team's admin page */}
                {accounts?.canSwitchViews && (
                  <a
                    role="menuitem"
                    href="/admin"
                    className="w-full flex items-center justify-center gap-2 py-1.5 text-xs font-semibold text-white bg-indigo-600 hover:bg-indigo-700 rounded-full"
                  >
                    <ShieldCheck className="w-3.5 h-3.5" />
                    <span>Admin panel</span>
                  </a>
                )}
                {/* The demo's views, and with accounts the Corprax team's */}
                {(!accounts || accounts.canSwitchViews) && VIEWS.filter((v) => v.role !== activeRole).map((v) => (
                  <button
                    key={v.role}
                    role="menuitem"
                    onClick={() => {
                      onRoleChange(v.role);
                      setIsMeOpen(false);
                    }}
                    className="w-full flex items-center justify-center gap-2 py-1.5 text-xs font-semibold text-slate-700 bg-white rounded-full"
                  >
                    <ArrowLeftRight className="w-3.5 h-3.5 text-indigo-600" />
                    <span>Switch to {v.label}</span>
                  </button>
                ))}
                {affiliatePortal && (
                  <a role="menuitem" href={affiliatePortal} className="w-full flex items-center justify-center gap-2 py-1.5 text-xs font-semibold text-indigo-700 bg-white rounded-full">
                    <Handshake className="w-3.5 h-3.5" />
                    Affiliate dashboard
                  </a>
                )}
                {accounts && (
                  <button
                    role="menuitem"
                    onClick={() => {
                      setIsMeOpen(false);
                      accounts.onSignOut();
                    }}
                    className="w-full flex items-center justify-center gap-2 py-1.5 text-xs font-semibold text-slate-600 hover:text-slate-900 border-t border-slate-100 pt-3"
                  >
                    <LogOut className="w-3.5 h-3.5" />
                    <span>Sign out</span>
                  </button>
                )}

    </>
  );

  // Companies and the Corprax team: laid out like a chat app, with the menu down the right
  if (!pending && !visitor && activeRole !== 'candidate')
    return (
      <StaffNav
        tabs={inWorkMenu(currentTab) ? (workCrmOnly ? WORK_CRM_TABS : WORK_TABS) : tabs}
        work={inWorkMenu(currentTab)}
        crmOnly={workCrmOnly}
        currentTab={currentTab}
        onTabChange={onTabChange}
        onNewChat={onNewChat}
        renderSearch={renderSearch}
        userAvatar={userAvatar}
        userName={userName}
        userTitle={userTitle}
        meMenu={meMenu}
        isMeOpen={isMeOpen}
        setIsMeOpen={setIsMeOpen}
        meRef={meRef}
        alerts={alerts}
        onHireLocked={onHireLocked}
      />
    );

  if (pending)
    return (
      <header className="sticky top-0 z-40 bg-white/95 backdrop-blur-md border-b border-slate-200" aria-busy="true">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 h-14 flex items-center gap-3">
          <Wordmark onClick={() => {}} />
        </div>
      </header>
    );
  if (visitor) return <VisitorHeader currentTab={currentTab} onTabChange={onTabChange} {...visitor} />;

  const tabButton = (tab: (typeof tabs)[number], placement: 'top' | 'bottom') => {
    const Icon = tab.icon;
    const isActive = currentTab === tab.id || (tab.id === 'learn' && currentTab === 'upskill');
    return (
      <button
        key={tab.id}
        onClick={() => onTabChange(tab.id)}
        aria-current={isActive ? 'page' : undefined}
        className={`relative flex flex-col items-center justify-center gap-0.5 transition-colors ${
          placement === 'top' ? 'h-14 min-w-[4.5rem] px-2' : 'flex-1 min-w-0 h-14 px-0.5'
        } ${isActive ? 'text-slate-900' : 'text-slate-500 hover:text-slate-900'}`}
      >
        <Icon className={`w-5 h-5 ${isActive ? 'text-indigo-600' : ''}`} />
        <span className={`${placement === 'top' ? 'text-[11px]' : 'text-[10px] max-w-full truncate'} ${isActive ? 'font-semibold' : 'font-medium'}`}>{tab.label}</span>
        {isActive && (
          <span
            className={`absolute left-1/2 -translate-x-1/2 h-0.5 rounded-full bg-slate-900 ${
              placement === 'top' ? 'bottom-0 w-full' : 'top-0 w-10'
            }`}
          />
        )}
      </button>
    );
  };

  // A candidate's other pages: a small menu opening down from the top bar. top: among the page links (tablets and up);
  // phone: an icon of its own in the phone's top bar, left of Notifications
  const moreButton = (placement: 'top' | 'phone') => {
    const isActive = MORE_TABS.some((t) => t.id === currentTab) || currentTab === 'upskill';
    return (
      <div ref={placement === 'top' ? moreRef : moreBottomRef} className={`relative ${placement === 'phone' ? 'md:hidden' : ''}`}>
        <button
          onClick={() => setIsMoreOpen((o) => !o)}
          aria-expanded={isMoreOpen}
          aria-haspopup="menu"
          aria-label={placement === 'phone' ? 'More pages' : undefined}
          className={`relative w-full flex flex-col items-center justify-center gap-0.5 transition-colors ${placement === 'top' ? 'h-14 min-w-[4.5rem] px-2' : 'h-14 min-w-[3rem] px-1'} ${
            isActive ? 'text-slate-900' : 'text-slate-500 hover:text-slate-900'
          }`}
        >
          <MoreHorizontal className={`w-5 h-5 ${isActive ? 'text-indigo-600' : ''}`} />
          {placement === 'top' && (
            <span className={`text-[11px] ${isActive ? 'font-semibold' : 'font-medium'} inline-flex items-center`}>
              More
              <ChevronDown className="w-3 h-3" />
            </span>
          )}
        </button>
        {isMoreOpen && (
          <div role="menu" className="absolute right-0 top-full mt-1 w-64 max-w-[calc(100vw-2rem)] menu-panel z-50 p-1.5">
            {MORE_TABS.map((t) => (
              <button
                key={t.id}
                role="menuitem"
                onClick={() => {
                  onTabChange(t.id);
                  setIsMoreOpen(false);
                }}
                className={`w-full flex items-start gap-3 px-3 py-2.5 rounded-lg text-left hover:bg-slate-100 ${currentTab === t.id || (t.id === 'learn' && currentTab === 'upskill') ? 'bg-slate-100' : ''}`}
              >
                <t.icon className="w-4 h-4 mt-0.5 text-indigo-600 shrink-0" />
                <span className="min-w-0">
                  <span className="block text-sm font-semibold text-slate-900">{t.label}</span>
                  <span className="block text-xs text-slate-500">{t.blurb}</span>
                </span>
              </button>
            ))}
          </div>
        )}
      </div>
    );
  };

  return (
    <>
      <header className="sticky top-0 z-40 bg-white/95 backdrop-blur-md border-b border-slate-200">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 h-14 flex items-center gap-3">
          <Wordmark onClick={() => onTabChange(tabs[0].id)} />

          {/* Search: inline from tablet up, an icon on phones */}
          <div className="hidden md:block w-72 lg:w-80">{renderSearch(null)}</div>
          <button
            onClick={() => setIsMobileSearchOpen(true)}
            className="md:hidden flex-1 h-9 flex items-center gap-2 px-3 bg-slate-100 rounded-md text-sm text-slate-500 text-left"
          >
            <Search className="w-4 h-4" />
            <span>Search</span>
          </button>

          <nav className="hidden md:flex items-center ml-auto">
            {inWork ? (
              <button
                onClick={() => setIsMeOpen(true)}
                className="h-9 px-4 mr-2 rounded-full bg-indigo-50 border border-indigo-200 text-indigo-700 text-sm font-semibold inline-flex items-center gap-2"
                title="Switch mode"
              >
                <ListTodo className="w-4 h-4" />
                {work?.companies?.length ? <span className="max-w-[16rem] truncate">Work · {work.companies.join(', ')}</span> : 'Work mode'}
                <ChevronDown className="w-3.5 h-3.5" />
              </button>
            ) : (
              <>
                {tabs.map((tab) => tabButton(tab, 'top'))}
                {activeRole === 'candidate' && MORE_TABS.length > 0 && moreButton('top')}
              </>
            )}
          </nav>

          {/* Phones: More sits up here, left of Notifications */}
          {activeRole === 'candidate' && !inWork && MORE_TABS.length > 0 && moreButton('phone')}

          {notifications && (
            <div ref={bellRef} className="relative">
              <button
                onClick={() => {
                  setIsBellOpen((o) => !o);
                  markSeen();
                }}
                aria-expanded={isBellOpen}
                aria-label={`Notifications${unread ? `, ${unread} unread` : ''}`}
                className="relative h-14 min-w-[3.5rem] flex flex-col items-center justify-center gap-0.5 text-slate-500 hover:text-slate-900 transition-colors"
              >
                <Bell className="w-5 h-5" />
                <span className="hidden md:block text-[11px] font-medium">Notifications</span>
                {unread > 0 && (
                  <span className="absolute top-2 left-1/2 ml-1 min-w-4 h-4 px-1 rounded-full bg-rose-600 text-white text-[10px] font-bold flex items-center justify-center tabular-nums">
                    {unread}
                  </span>
                )}
              </button>
              {isBellOpen && (
                <div className="absolute right-0 top-full mt-1 w-80 menu-panel z-50 overflow-hidden">
                  <div className="px-4 py-3 border-b border-slate-100 text-sm font-bold text-slate-900">Notifications</div>
                  {notifications.length === 0 ? (
                    <p className="px-4 py-6 text-xs text-slate-500 text-center">Nothing new.</p>
                  ) : (
                    <ul className="max-h-96 overflow-y-auto divide-y divide-slate-100">
                      {notifications.map((n) => (
                        <li key={n.id}>
                          <button
                            onClick={() => {
                              onOpenNotification?.(n.id);
                              setIsBellOpen(false);
                            }}
                            className={`w-full text-left px-4 py-3 flex gap-3 hover:bg-slate-100 ${n.read ? '' : 'bg-indigo-50/40'}`}
                          >
                            <span className={`mt-1.5 w-2 h-2 rounded-full shrink-0 ${n.read ? 'bg-transparent' : 'bg-indigo-600'}`} />
                            <span className="min-w-0">
                              <span className="block text-xs text-slate-900">{n.text}</span>
                              <span className="block text-[11px] text-slate-500 mt-0.5">{n.detail}</span>
                              <span className="block text-[11px] text-slate-400 mt-0.5">{n.when}</span>
                            </span>
                          </button>
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
              )}
            </div>
          )}

          {accounts && !accounts.signedIn && (
            <div className="flex items-center gap-2 pl-2 md:border-l md:border-slate-200 md:ml-1">
              <button onClick={accounts.onSignIn} className="px-3 py-1.5 text-sm font-semibold text-slate-700 hover:text-slate-900">
                Sign in
              </button>
              <button onClick={accounts.onJoin} className="px-3.5 py-1.5 text-sm font-semibold text-white bg-indigo-600 hover:bg-indigo-700 rounded-full">
                Join now
              </button>
            </div>
          )}

          {/* Me: account and view switcher */}
          {(!accounts || accounts.signedIn) && (
          <div ref={meRef} className="relative md:border-l md:border-slate-200 md:pl-2 md:ml-1">
            <button
              onClick={() => setIsMeOpen((o) => !o)}
              aria-expanded={isMeOpen}
              aria-haspopup="menu"
              className="h-14 min-w-[4rem] flex flex-col items-center justify-center gap-0.5 text-slate-500 hover:text-slate-900 transition-colors"
            >
              <span className="relative">
                <Pic src={userAvatar} alt="" referrerPolicy="no-referrer" className="w-6 h-6 rounded-full object-cover bg-slate-100" />
                {/* Work waiting from their team, while they're job seeking */}
                {!inWork && !!work?.open && (
                  <span className={`absolute -top-1 -right-1.5 min-w-4 h-4 px-1 rounded-full text-white text-[10px] font-bold flex items-center justify-center ring-2 ring-white ${work.late ? 'bg-rose-600' : 'bg-indigo-600'}`}>
                    {work.open}
                  </span>
                )}
              </span>
              <span className="hidden md:flex items-center text-[11px] font-medium">
                Me <ChevronDown className="w-3 h-3" />
              </span>
            </button>

            {isMeOpen && (
              <div role="menu" className="absolute right-0 top-full mt-1 w-64 menu-panel p-4 space-y-3 z-50">
                {meMenu()}
              </div>
            )}
          </div>
          )}
        </div>

        {isMobileSearchOpen && (
          <div className="md:hidden absolute inset-x-0 top-0 h-14 px-4 flex items-center bg-white border-b border-slate-200">
            {renderSearch({ onClose: () => setIsMobileSearchOpen(false) })}
          </div>
        )}
      </header>

      {/* Phones: tabs along the bottom, like the LinkedIn app */}
      <nav className="md:hidden fixed bottom-0 inset-x-0 z-40 flex bg-white border-t border-slate-200 pb-[env(safe-area-inset-bottom)]">
        {inWork ? (
          <button onClick={() => onTabChange('home')} className="flex-1 h-14 flex items-center justify-center gap-2 text-sm font-semibold text-slate-700">
            <Briefcase className="w-4 h-4 text-indigo-600" />
            Back to job seeking
          </button>
        ) : (
          <>
            {tabs.map((tab) => tabButton(tab, 'bottom'))}
          </>
        )}
      </nav>
    </>
  );
};

// Signed out, Corprax is a website: the name, what's on it, and signing in or joining
const VisitorHeader: React.FC<{
  currentTab: AppTab;
  onTabChange: (tab: AppTab) => void;
  onSignIn: (role?: 'candidate' | 'recruiter') => void;
  onJoin: (role?: 'candidate' | 'recruiter') => void;
  // Which side of the site this is, switched from a small menu beside Join (the sides move to their own subdomains)
  side?: 'candidates' | 'business';
  onSide?: (side: 'candidates' | 'business') => void;
}> = ({ currentTab, onTabChange, onSignIn, onJoin, side, onSide }) => {
  const [signInOpen, setSignInOpen] = useState(false);
  const signInRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!signInOpen) return;
    const close = (e: MouseEvent) => !signInRef.current?.contains(e.target as Node) && setSignInOpen(false);
    document.addEventListener('mousedown', close);
    return () => document.removeEventListener('mousedown', close);
  }, [signInOpen]);
  // Only what a newcomer needs; Leaderboards and Courses are in the footer. Signed out, there are no jobs to browse, and
  // Tests goes to the job seekers' landing (App)
  const links: { id: AppTab; label: string }[] = [
    { id: 'tests', label: 'Tests' },
    { id: 'guides', label: 'Guides' },
  ];
  // Clear glass over the hero, firming up with an edge once the page scrolls under it
  const [scrolled, setScrolled] = useState(false);
  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 8);
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);
  return (
    <header
      className={`sticky top-0 z-40 backdrop-blur-xl backdrop-saturate-150 border-b transition-colors duration-300 ${
        scrolled ? 'bg-white/80 border-slate-200/80' : 'bg-white/40 border-transparent'
      }`}
    >
      <div className="max-w-6xl mx-auto px-4 sm:px-6 h-14 flex items-center gap-2">
        <button onClick={() => onTabChange('home')} aria-label="Corprax home" className="flex items-center gap-2 mr-2 sm:mr-4 shrink-0">
          <BrandWordmark />
        </button>
        <nav className="hidden md:flex items-center gap-1">
          {links.map((l) => (
            <button
              key={l.id}
              onClick={() => onTabChange(l.id)}
              aria-current={currentTab === l.id ? 'page' : undefined}
              className={`px-3 py-1.5 rounded-full text-sm font-medium transition-colors ${
                currentTab === l.id ? 'text-slate-900 bg-slate-900/[0.06]' : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              {l.label}
            </button>
          ))}
        </nav>
        <div className="ml-auto flex items-center gap-1 sm:gap-2">
          <span className="hidden sm:inline-flex">
            <ThemeToggle compact />
          </span>
          {/* Sign in, always both ways (user, 2026-12-06): job seekers and companies */}
          {/* Sign in: one button, a menu for which kind of account */}
          <div ref={signInRef} className="relative">
            <button
              onClick={() => setSignInOpen((o) => !o)}
              aria-haspopup="menu"
              aria-expanded={signInOpen}
              className="inline-flex items-center gap-1 px-3.5 py-1.5 rounded-full btn-shine text-white text-sm font-medium whitespace-nowrap"
            >
              Join free / Sign in
              <ChevronDown className={`w-3.5 h-3.5 transition-transform ${signInOpen ? 'rotate-180' : ''}`} />
            </button>
            {signInOpen && (
              <div role="menu" className="absolute right-0 top-full mt-1.5 w-56 menu-panel z-50 p-1">
                {/* Just which kind of account (user, 2026-12-08): the pop-up then has Log in and Sign up */}
                {(
                  [
                    ['candidate', 'Job seeker', 'Tests, jobs and your profile'],
                    ['recruiter', 'Business', 'Hiring and your team'],
                  ] as const
                ).map(([r, label, hint]) => (
                  <button
                    key={r}
                    role="menuitem"
                    onClick={() => {
                      setSignInOpen(false);
                      onSignIn(r);
                    }}
                    className="w-full text-left px-3 py-2 rounded-lg hover:bg-slate-100"
                  >
                    <span className="block text-sm font-semibold text-slate-900">{label}</span>
                    <span className="block text-[11px] text-slate-500">{hint}</span>
                  </button>
                ))}
              </div>
            )}
          </div>
          {/* One button to the other side: candidates see For business, companies see For job seekers */}
          {side && onSide && (
            <button
              onClick={() => onSide(side === 'business' ? 'candidates' : 'business')}
              className="hidden md:inline-flex items-center px-3 py-1.5 text-xs font-medium text-slate-600 hover:text-slate-900 rounded-full border border-slate-200 bg-white/60 whitespace-nowrap"
            >
              {side === 'business' ? 'For job seekers' : 'For business'}
            </button>
          )}
        </div>
      </div>
      {/* Phones: the same links in a row under the bar */}
      <nav className="md:hidden flex items-center gap-1 px-4 pb-2 -mt-1 overflow-x-auto">
        {links.map((l) => (
          <button
            key={l.id}
            onClick={() => onTabChange(l.id)}
            className={`shrink-0 px-3 py-1 rounded-full text-xs font-semibold ${currentTab === l.id ? 'text-slate-900 bg-slate-100' : 'text-slate-600'}`}
          >
            {l.label}
          </button>
        ))}
        {side && onSide && (
          <button onClick={() => onSide(side === 'business' ? 'candidates' : 'business')} className="shrink-0 px-3 py-1 rounded-full text-xs font-semibold text-slate-600 border border-slate-200">
            {side === 'business' ? 'For job seekers' : 'For business'}
          </button>
        )}
      </nav>
    </header>
  );
};

// Companies' and the Corprax team's menu, like a chat app's: a panel down the left of the window with a new chat,
// search, the pages and the account. On phones and tablets it slides in from the left from a slim top bar
const StaffNav: React.FC<{
  tabs: { id: AppTab; label: string; icon: TabIcon; group?: string }[];
  currentTab: AppTab;
  onTabChange: (tab: AppTab) => void;
  onNewChat?: () => void;
  renderSearch: (mobile: { onClose: () => void } | null) => React.ReactNode;
  userAvatar: string;
  userName: string;
  userTitle: string;
  meMenu: () => React.ReactNode;
  isMeOpen: boolean;
  setIsMeOpen: (open: boolean | ((o: boolean) => boolean)) => void;
  meRef: React.RefObject<HTMLDivElement | null>;
  // In Corprax Work: its menu, and "Create with AI" opens Work's chat
  work?: boolean;
  // Work is only its CRM: no Work chat to create with
  crmOnly?: boolean;
  alerts?: Partial<Record<AppTab, number>>;
  onHireLocked?: () => void;
}> = ({ tabs, currentTab, onTabChange, onNewChat, renderSearch, userAvatar, userName, userTitle, meMenu, isMeOpen, setIsMeOpen, meRef, work, alerts, onHireLocked }) => {
  const anyAlert = Object.values(alerts ?? {}).some((n) => (n ?? 0) > 0);
  const [drawerOpen, setDrawerOpen] = useState(false);
  // Wide screens: a rail of icons that slides open over the page while the pointer (or keyboard focus) is on it
  const [railOpen, setRailOpen] = useState(false);
  const railTimer = useRef<number | undefined>(undefined);
  const openRail = () => {
    window.clearTimeout(railTimer.current);
    railTimer.current = window.setTimeout(() => setRailOpen(true), 120);
  };
  const closeRail = () => {
    window.clearTimeout(railTimer.current);
    railTimer.current = window.setTimeout(() => {
      setRailOpen(false);
      setIsMeOpen(false);
    }, 200);
  };
  useEffect(() => () => window.clearTimeout(railTimer.current), []);
  const go = (tab: AppTab) => {
    if (onHireLocked && tab === 'business-home') {
      onHireLocked();
      setDrawerOpen(false);
      return;
    }
    onTabChange(tab);
    setDrawerOpen(false);
    setRailOpen(false);
  };
  // Closes with Escape, and the page behind doesn't scroll while it's open
  useEffect(() => {
    if (!drawerOpen) return;
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && setDrawerOpen(false);
    window.addEventListener('keydown', onKey);
    const overflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      window.removeEventListener('keydown', onKey);
      document.body.style.overflow = overflow;
    };
  }, [drawerOpen]);

  // "Create with AI" starts a new chat on this product's home
  const chatTab: AppTab = work ? 'business-work' : 'business-home';
  const pages = tabs;
  const extra: { id: AppTab; label: string; icon: TabIcon }[] = [{ id: 'guides', label: 'How-to guides', icon: BookOpen }];
  // The two products as one clean switch under the logo (user, 2026-12-11): Work | Hire side by side, a white thumb
  // slides to the one you're in. Folded, the same 40px row shows the current product and a click switches
  const switcher = (collapsed: boolean) => {
    const products = [
      { id: 'work', label: 'Work', icon: Network, home: 'business-work' as AppTab, on: !!work },
      { id: 'hire', label: 'Hire', icon: Briefcase, home: 'business-home' as AppTab, on: !work },
    ];
    if (collapsed) {
      const cur = products.find((p) => p.on)!;
      const other = products.find((p) => !p.on)!;
      return (
        <button
          onClick={() => go(other.home)}
          title={`Corprax ${cur.label}: switch to ${other.label}`}
          aria-label={`Corprax ${cur.label}. Switch to Corprax ${other.label}`}
          className="w-10 h-10 flex items-center justify-center rounded-lg bg-slate-200/70 hover:bg-slate-200"
        >
          <span className="w-8 h-8 flex items-center justify-center rounded-md bg-white shadow-sm text-indigo-600">
            <cur.icon className="w-4 h-4" />
          </span>
        </button>
      );
    }
    return (
      <div role="radiogroup" aria-label="Product" className="relative h-10 p-1 grid grid-cols-2 rounded-lg bg-slate-200/70">
        <span
          aria-hidden="true"
          className={`absolute top-1 bottom-1 left-1 w-[calc(50%-4px)] rounded-md bg-white shadow-sm transition-transform duration-200 ease-out ${work ? '' : 'translate-x-full'}`}
        />
        {products.map((p) => (
          <button
            key={p.id}
            role="radio"
            aria-checked={p.on}
            aria-label={`Corprax ${p.label}`}
            onClick={() => !p.on && go(p.home)}
            className={`relative z-10 flex items-center justify-center gap-1.5 rounded-md text-[13px] font-semibold whitespace-nowrap transition-colors ${p.on ? 'text-slate-900' : 'text-slate-500 hover:text-slate-900'}`}
          >
            {p.id === 'hire' && onHireLocked ? <Lock className="w-3.5 h-3.5" /> : <p.icon className={`w-3.5 h-3.5 ${p.on ? 'text-indigo-600' : ''}`} />}
            {p.label}
          </button>
        ))}
      </div>
    );
  };
  const item = (t: { id: AppTab; label: string; icon: TabIcon }, collapsed = false) => {
    const Icon = t.icon;
    const active = currentTab === t.id;
    const alert = alerts?.[t.id] ?? 0;
    return (
      <button
        key={t.id}
        onClick={() => go(t.id)}
        aria-current={active ? 'page' : undefined}
        aria-label={collapsed ? `${t.label}${alert ? `, ${alert} waiting` : ''}` : undefined}
        title={collapsed ? t.label : undefined}
        className={`relative w-full h-9 flex items-center gap-3 px-3 rounded-lg text-sm transition-colors ${
          active ? 'bg-slate-200/70 text-slate-900 font-semibold' : 'text-slate-600 hover:bg-slate-200/50 hover:text-slate-900'
        }`}
      >
        <Icon className={`w-4 h-4 shrink-0 ${active ? 'text-indigo-600' : 'text-slate-400'}`} />
        {!collapsed && <span className="truncate whitespace-nowrap flex-1 text-left">{t.label}</span>}
        {alert > 0 &&
          (collapsed ? (
            <span className="absolute top-1.5 left-6 w-2 h-2 rounded-full bg-rose-500" aria-hidden="true" />
          ) : (
            <span className="shrink-0 min-w-[1.25rem] h-5 px-1.5 rounded-full bg-rose-500 text-white text-[11px] font-semibold grid place-items-center tabular-nums">{alert}</span>
          ))}
      </button>
    );
  };

  const panel = (collapsed: boolean) => (
    <div className="h-full flex flex-col bg-slate-50 border-r border-slate-200">
      <div className="h-14 flex items-center justify-between gap-2 shrink-0 px-3">
        {collapsed ? (
          <button onClick={() => go(tabs[0].id)} aria-label="Corprax home" className="w-10 h-10 flex items-center justify-center rounded-lg hover:bg-slate-200/60">
            <BrandSparkle className="w-6 h-6" />
          </button>
        ) : (
          <span className="pl-2">
            <Wordmark onClick={() => go(tabs[0].id)} />
          </span>
        )}
        <button onClick={() => setDrawerOpen(false)} className="lg:hidden p-2 -mr-2 rounded-lg text-slate-500 hover:text-slate-900 hover:bg-slate-200/60" aria-label="Close menu">
          <X className="w-5 h-5" />
        </button>
      </div>

      <div className="px-3 space-y-2 shrink-0">
        {switcher(collapsed)}
        {collapsed ? (
          <>
            {<button
              onClick={() => {
                if (!work) onNewChat?.();
                go(chatTab);
              }}
              aria-label="Create with AI"
              title="Create with AI"
              className="w-10 h-10 flex items-center justify-center rounded-lg bg-gradient-to-br from-indigo-600 via-violet-600 to-fuchsia-600 text-white shadow-sm"
            >
              <AiMark bare className="w-4 h-4" />
            </button>}
            <button onClick={() => setRailOpen(true)} aria-label="Search people and tests" title="Search" className="w-10 h-10 flex items-center justify-center rounded-lg text-slate-500 hover:bg-slate-200/60 hover:text-slate-900">
              <Search className="w-4 h-4" />
            </button>
          </>
        ) : (
          <>
            {<button
              onClick={() => {
                if (!work) onNewChat?.();
                go(chatTab);
              }}
              className="w-full h-10 flex items-center gap-3 px-3 rounded-lg text-sm font-semibold text-white bg-gradient-to-r from-indigo-600 via-violet-600 to-fuchsia-600 hover:from-indigo-500 hover:via-violet-500 hover:to-fuchsia-500 shadow-sm whitespace-nowrap"
            >
              <AiMark bare className="w-4 h-4" />
              Create with AI
            </button>}
            <div className="h-10 flex items-center [&>*]:w-full [&_input]:bg-white">{renderSearch(null)}</div>
          </>
        )}
      </div>

      <nav className="flex-1 overflow-y-auto overflow-x-hidden px-3 py-4 space-y-0.5" aria-label="Pages">
        {pages.map((t, i) => (
          <React.Fragment key={t.id}>
            {/* A heading over each group: Hiring, then Project Manager */}
            {t.group && t.group !== pages[i - 1]?.group &&
              (collapsed ? <div className="h-9 mx-2 flex items-center" aria-hidden="true"><span className="w-full border-t border-slate-200" /></div> : <div className="h-9 flex items-end pb-1 px-3 text-[11px] font-semibold uppercase tracking-wider text-slate-400 whitespace-nowrap">{t.group}</div>)}
            {item(t, collapsed)}
          </React.Fragment>
        ))}
        {collapsed ? <div className="h-9 mx-2 flex items-center" aria-hidden="true"><span className="w-full border-t border-slate-200" /></div> : <div className="h-9 flex items-end pb-1 px-3 text-[11px] font-semibold uppercase tracking-wider text-slate-400">More</div>}
        {extra.map((t) => item(t, collapsed))}
      </nav>

      {/* The account, its menu opening upwards */}
      <div ref={collapsed ? undefined : meRef} className="relative p-3 border-t border-slate-200 shrink-0">
        <button
          onClick={() => (collapsed ? setRailOpen(true) : setIsMeOpen((o) => !o))}
          aria-expanded={isMeOpen}
          aria-haspopup="menu"
          aria-label={collapsed ? userName : undefined}
          className="w-full flex items-center gap-3 py-2 px-1 rounded-lg hover:bg-slate-200/50 text-left"
        >
          <Pic src={userAvatar} alt="" referrerPolicy="no-referrer" className="w-8 h-8 rounded-full object-cover bg-slate-100 shrink-0" />
          {!collapsed && (
            <>
              <span className="min-w-0 flex-1">
                <span className="block text-sm font-semibold text-slate-900 truncate">{userName}</span>
                <span className="block text-[11px] text-slate-500 truncate">{userTitle}</span>
              </span>
              <ChevronDown className={`w-4 h-4 text-slate-400 transition-transform ${isMeOpen ? '' : 'rotate-180'}`} />
            </>
          )}
        </button>
        {isMeOpen && !collapsed && (
          <div role="menu" className="absolute bottom-full right-3 left-3 mb-1 menu-panel p-4 space-y-3 z-50">
            {meMenu()}
          </div>
        )}
      </div>
    </div>
  );

  return (
    <>
      {/* Wide screens: always there, down the left */}
      {/* Wide screens: a rail of icons down the left; it slides open to the full menu, over the page, on hover */}
      <aside
        // Opens only while the pointer is on it (user, 2026-12-18): a click leaves focus behind, which no longer holds it
        // open; moving the pointer away closes it, account menu and all. Keyboard users still open it by tabbing in
        onMouseEnter={openRail}
        onMouseLeave={closeRail}
        onFocus={(e) => e.target.matches(':focus-visible') && setRailOpen(true)}
        onBlur={(e) => !e.currentTarget.contains(e.relatedTarget as Node) && !e.currentTarget.matches(':hover') && closeRail()}
        className={`hidden lg:block fixed inset-y-0 left-0 z-40 overflow-hidden transition-[width,box-shadow] duration-200 ease-out ${
          railOpen ? 'w-64 shadow-2xl shadow-slate-900/15' : 'w-16'
        }`}
      >
        <div className={railOpen ? 'w-64 h-full' : 'w-16 h-full'}>{panel(!railOpen)}</div>
      </aside>

      {/* Phones and tablets: a slim bar, and the panel slides in from the left */}
      <header className="lg:hidden sticky top-0 z-40 h-14 px-4 flex items-center justify-between gap-3 bg-white/95 backdrop-blur-md border-b border-slate-200">
        <div className="flex items-center gap-2">
          <button onClick={() => setDrawerOpen(true)} className="relative p-2 -ml-2 rounded-lg text-slate-600 hover:text-slate-900 hover:bg-slate-100" aria-label="Open menu" aria-expanded={drawerOpen}>
            <Menu className="w-5 h-5" />
            {anyAlert && <span className="absolute top-1.5 right-1.5 w-2 h-2 rounded-full bg-rose-500" aria-hidden="true" />}
          </button>
          <span className="pl-2">
            <Wordmark onClick={() => go(tabs[0].id)} />
          </span>
        </div>
        <button
          onClick={() => {
            if (!work) onNewChat?.();
            go(chatTab);
          }}
          className="create-border px-3 py-1.5 rounded-lg text-sm font-semibold text-slate-700 hover:text-slate-900"
        >
          Create with AI
        </button>
      </header>
      {drawerOpen && (
        <div className="lg:hidden fixed inset-0 z-50">
          <div className="absolute inset-0 bg-slate-900/40 animate-[fade-in_150ms_ease-out]" onClick={() => setDrawerOpen(false)} />
          <div role="dialog" aria-modal="true" aria-label="Menu" className="absolute inset-y-0 left-0 w-72 max-w-[85vw] shadow-2xl animate-[slide-in-left_200ms_ease-out]">
            {panel(false)}
          </div>
        </div>
      )}
    </>
  );
};
