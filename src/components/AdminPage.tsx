import React, { useEffect, useState } from "react";
import { AppWindow, ArrowRight, CreditCard, FlaskConical, Globe, GraduationCap, Handshake, Library, Link2, LogOut, Phone, RefreshCw, ShieldCheck, UserX, X } from 'lucide-react';
import { DoneMark, DoneMarkPlain } from './icons';
import {
  collection,
  deleteField,
  doc,
  getDocs,
  query,
  updateDoc,
  where,
} from "firebase/firestore";
import { db, firebaseEnabled } from "../lib/firebase";
import { AssessmentTest, levelName } from "../types";
import { useAccount } from "../lib/useAccount";
import {
  AdminCompany,
  accountError,
  allCompanies,
  continueWithGoogle,
  decideCompany,
  signIn,
  signOut,
} from "../lib/accounts";
import { CourseSignup, listCourseSignups } from "../lib/courseSignups";
import { GoogleMark } from "./AuthDialog";
import { TrainingRequestsAdmin } from "./TrainingRequestsAdmin";
import { LoadingScreen } from "./Pulse";
import { SimulationLibraryAdmin } from "./SimulationLibraryAdmin";
import { LibraryVisibilityAdmin } from "./LibraryVisibilityAdmin";
import { NewTestsAdmin } from "./NewTestsAdmin";
import { AdminTestLab } from "./AdminTestLab";
import { AdminAppEditor } from "./AdminAppEditor";
import { CompanyPlansAdmin, PlanTiersAdmin } from "./PlansAdmin";
import { AffiliatesAdmin } from "./AffiliatesAdmin";
import { AFFILIATES_OPEN } from "../lib/features";
import { ClientLinksAdmin } from "./ClientLinksAdmin";
import { SignUpsAdmin } from "./SignUpsAdmin";
import { PostLinksAdmin } from "./PostLinksAdmin";
import { AccountDeletionAdmin } from "./AccountDeletionAdmin";

/**
 * /admin: the Corprax team's own page. Signed out, it's a sign-in screen; the panel only shows for an account whose
 * users/{uid} record has role "admin" and status "active" (firestore.rules enforces the same on every read and write).
 * Anyone else is told they're not an admin, and nothing more.
 */

const Shell: React.FC<{
  children: React.ReactNode;
  onSignOut?: () => void;
  email?: string | null;
}> = ({ children, onSignOut, email }) => (
  <div className="min-h-screen bg-slate-50 text-slate-900 font-sans">
    <header className="bg-white border-b border-slate-200">
      <div className="max-w-6xl mx-auto px-4 sm:px-6 h-14 flex items-center justify-between gap-3">
        <a
          href="/"
          className="font-bold text-slate-900 flex items-center gap-2"
        >
          <ShieldCheck className="w-5 h-5 text-indigo-600" />
          Corprax admin
        </a>
        {onSignOut && (
          <div className="flex items-center gap-3 min-w-0">
            {email && (
              <span className="text-xs text-slate-500 truncate hidden sm:inline">
                {email}
              </span>
            )}
            <button
              onClick={onSignOut}
              className="text-xs font-semibold text-slate-600 hover:text-slate-900 flex items-center gap-1"
            >
              <LogOut className="w-3.5 h-3.5" />
              Sign out
            </button>
          </div>
        )}
      </div>
    </header>
    <main className="max-w-6xl mx-auto px-4 sm:px-6 py-8">{children}</main>
  </div>
);

const SignInForm: React.FC = () => {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const run = async (action: () => Promise<unknown>) => {
    setBusy(true);
    setError(null);
    try {
      await action();
    } catch (err) {
      setError(accountError(err));
    } finally {
      setBusy(false);
    }
  };
  return (
    <div className="max-w-sm mx-auto bg-white border border-slate-200 rounded-2xl p-6 space-y-4">
      <div>
        <h1 className="text-lg font-bold">Sign in to the admin panel</h1>
        <p className="text-sm text-slate-600 mt-1">For the Corprax team only.</p>
      </div>
      <button
        type="button"
        disabled={busy}
        onClick={() => run(continueWithGoogle)}
        className="w-full py-2.5 text-sm font-semibold text-slate-800 bg-white border border-slate-300 hover:bg-slate-50 disabled:opacity-50 rounded-lg flex items-center justify-center gap-2"
      >
        <GoogleMark />
        Continue with Google
      </button>
      <div className="flex items-center gap-3 text-[11px] text-slate-400">
        <span className="flex-1 h-px bg-slate-200" />
        or
        <span className="flex-1 h-px bg-slate-200" />
      </div>
      <form
        className="space-y-3"
        onSubmit={(e) => {
          e.preventDefault();
          run(() => signIn(email, password));
        }}
      >
        <input
          type="email"
          required
          autoComplete="email"
          placeholder="Email"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
        />
        <input
          type="password"
          required
          autoComplete="current-password"
          placeholder="Password"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
        />
        <button
          type="submit"
          disabled={busy}
          className="w-full py-2.5 text-sm font-semibold text-white bg-indigo-600 hover:bg-indigo-700 disabled:opacity-50 rounded-lg"
        >
          Sign in
        </button>
      </form>
      {error && <p className="text-sm text-red-700">{error}</p>}
    </div>
  );
};

// Shown to a signed-in account that isn't an admin. Says nothing about how admin access works
const NotAdmin: React.FC = () => (
  <div className="max-w-sm mx-auto bg-white border border-slate-200 rounded-2xl p-6 space-y-3 text-center">
    <h1 className="text-lg font-bold">Not an admin</h1>
    <p className="text-sm text-slate-600">
      This account doesn't have the admin role.
    </p>
    <button
      onClick={() => signOut()}
      className="w-full py-2.5 text-sm font-semibold text-white bg-indigo-600 hover:bg-indigo-700 rounded-lg"
    >
      Sign in with another account
    </button>
  </div>
);

// Every company on Corprax (no sign-up check since 2026-12-18): search, see its owner and plan, suspend or reopen it
const CompaniesQueue: React.FC = () => {
  const [list, setList] = useState<AdminCompany[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [q, setQ] = useState("");
  const load = () => {
    setError(null);
    allCompanies()
      .then(setList)
      .catch((err) => setError(accountError(err)));
  };
  useEffect(load, []);
  const toggle = (c: AdminCompany) => {
    const open = c.status !== "active";
    if (!open && !window.confirm(`Suspend ${c.name}? Its owner is signed out of hiring until you reopen it.`)) return;
    setBusyId(c.id);
    decideCompany(c, open, () => window.prompt(`What is the company called?`))
      .then(load)
      .catch((err) => setError(accountError(err)))
      .finally(() => setBusyId(null));
  };
  const text = q.trim().toLowerCase();
  const shown = (list ?? []).filter((c) => !text || [c.name, c.website, c.domain, c.ownerName, c.ownerEmail, c.id].some((v) => v?.toLowerCase().includes(text)));
  const when = (c: AdminCompany) => c.createdAt?.toDate?.()?.toLocaleDateString(undefined, { day: "numeric", month: "short", year: "numeric" });
  return (
    <section className="bg-white border border-slate-200 rounded-2xl p-5 space-y-3">
      <div className="flex items-center justify-between gap-2">
        <h3 className="font-bold flex items-center gap-2">
          <ShieldCheck className="w-4 h-4 text-indigo-600" />
          Companies{list ? ` (${list.length})` : ""}
        </h3>
        <button onClick={load} className="text-xs font-semibold text-slate-600 hover:text-slate-900 flex items-center gap-1">
          <RefreshCw className="w-3.5 h-3.5" />
          Refresh
        </button>
      </div>
      <p className="text-xs text-slate-500">Every company on Corprax, newest first. Companies open as soon as they sign up; suspend one here if needed.</p>
      <input
        value={q}
        onChange={(e) => setQ(e.target.value)}
        placeholder="Search name, website, owner or email"
        aria-label="Search companies"
        className="w-full h-9 px-3 rounded-lg border border-slate-200 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500"
      />
      {error && <p className="text-sm text-red-700">{error}</p>}
      {!list && !error && <p className="text-sm text-slate-500">Loading…</p>}
      {list && shown.length === 0 && <p className="text-sm text-slate-600">{list.length ? "No company matches." : "No companies yet."}</p>}
      {shown.length > 0 && (
        <ul className="divide-y divide-slate-100 max-h-[32rem] overflow-y-auto">
          {shown.map((c) => (
            <li key={c.id} className="py-3 flex flex-wrap items-center justify-between gap-3 text-sm">
              <span className="min-w-0">
                <span className="font-semibold">{c.name || "Name not given"}</span>
                {c.website && (
                  <a href={/^https?:/.test(c.website) ? c.website : `https://${c.website}`} target="_blank" rel="noreferrer noopener" className="ml-2 text-indigo-700 hover:underline break-all">
                    {c.website}
                  </a>
                )}
                <span className="block text-xs text-slate-600">
                  {c.ownerName} · {c.ownerEmail ?? "no email on record"}
                  {c.domain ? ` · ${c.domain}` : " · no work email"}
                </span>
                <span className="block text-[11px] text-slate-400">
                  {c.plan ?? "free"} plan{when(c) ? ` · joined ${when(c)}` : ""}
                </span>
              </span>
              <span className="flex items-center gap-2">
                <span className={`px-2 py-0.5 rounded-full text-[11px] font-semibold ${c.status === "active" ? "bg-emerald-50 text-emerald-700" : "bg-rose-50 text-rose-700"}`}>
                  {c.status === "active" ? "Active" : c.status === "rejected" ? "Suspended" : "Waiting"}
                </span>
                <button
                  disabled={busyId === c.id}
                  onClick={() => toggle(c)}
                  className="px-3 py-1.5 text-xs font-semibold text-slate-700 bg-white border border-slate-300 hover:bg-slate-50 disabled:opacity-50 rounded-lg flex items-center gap-1"
                >
                  {c.status === "active" ? <X className="w-3.5 h-3.5" /> : <DoneMark className="w-3.5 h-3.5" />}
                  {c.status === "active" ? "Suspend" : "Open"}
                </button>
              </span>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
};

// Company tests asking to join the public library: approved, every company can use it and every candidate take it
const TestsQueue: React.FC = () => {
  const [queue, setQueue] = useState<AssessmentTest[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [declining, setDeclining] = useState<string | null>(null);
  const [note, setNote] = useState("");
  const load = () => {
    setError(null);
    getDocs(
      query(collection(db(), "tests"), where("publicStatus", "==", "pending")),
    )
      .then((snap) =>
        setQueue(
          snap.docs
            .map((d) => ({ ...(d.data() as AssessmentTest), id: d.id }))
            .filter((t) => t.type === "custom")
            .sort((a, b) =>
              (a.publicAskedAt ?? "").localeCompare(b.publicAskedAt ?? ""),
            ),
        ),
      )
      .catch((err) => setError(accountError(err)));
  };
  useEffect(load, []);
  const decide = (t: AssessmentTest, approve: boolean) => {
    setBusyId(t.id);
    const reason = note.trim();
    updateDoc(doc(db(), "tests", t.id), {
      publicStatus: approve ? "approved" : "rejected",
      publicNote: approve || !reason ? deleteField() : reason,
    })
      .then(() => {
        setDeclining(null);
        setNote("");
        load();
      })
      .catch((err) => setError(accountError(err)))
      .finally(() => setBusyId(null));
  };
  return (
    <section className="bg-white border border-slate-200 rounded-2xl p-5 space-y-3">
      <div className="flex items-center justify-between gap-2">
        <h3 className="font-bold flex items-center gap-2">
          <Globe className="w-4 h-4 text-indigo-600" />
          Tests for the public library
          {queue && queue.length > 0 ? ` (${queue.length})` : ""}
        </h3>
        <button
          onClick={load}
          className="text-xs font-semibold text-slate-600 hover:text-slate-900 flex items-center gap-1"
        >
          <RefreshCw className="w-3.5 h-3.5" />
          Refresh
        </button>
      </div>
      <p className="text-xs text-slate-500">
        Open each to read and try it. Approved, every company can add it to a
        job and every candidate can take it.
      </p>
      {error && <p className="text-sm text-red-700">{error}</p>}
      {!queue && !error && <p className="text-sm text-slate-500">Loading…</p>}
      {queue && queue.length === 0 && (
        <p className="text-sm text-slate-600">Nothing to check right now.</p>
      )}
      {queue && queue.length > 0 && (
        <ul className="divide-y divide-slate-100">
          {queue.map((t) => (
            <li key={t.id} className="py-3 space-y-2">
              <div className="flex flex-wrap items-center justify-between gap-3 text-sm">
                <a
                  href={`/tests/${encodeURIComponent(t.id.replace(/^test-/, ''))}/`}
                  target="_blank"
                  rel="noreferrer"
                  className="min-w-0 group"
                >
                  <span className="font-semibold group-hover:text-indigo-700 group-hover:underline">
                    {t.title}
                  </span>
                  <span className="block text-xs text-slate-600">
                    {t.companyName} · {t.category} · {levelName(t.difficulty)} ·{" "}
                    {t.totalQuestions}{" "}
                    {t.totalQuestions === 1 ? "question" : "questions"}
                    {t.publicAskedAt && (
                      <>
                        {" "}
                        · asked{" "}
                        {new Date(t.publicAskedAt).toLocaleDateString(
                          undefined,
                          { day: "numeric", month: "short" },
                        )}
                      </>
                    )}
                  </span>
                </a>
                <span className="flex gap-2">
                  <button
                    disabled={busyId === t.id}
                    onClick={() => decide(t, true)}
                    className="px-3 py-1.5 text-xs font-semibold text-white bg-slate-900 hover:bg-slate-700 disabled:opacity-50 rounded-lg flex items-center gap-1"
                  >
                    <DoneMark className="w-3.5 h-3.5" />
                    Approve
                  </button>
                  <button
                    disabled={busyId === t.id}
                    onClick={() => (
                      setDeclining(declining === t.id ? null : t.id),
                      setNote("")
                    )}
                    aria-expanded={declining === t.id}
                    className="px-3 py-1.5 text-xs font-semibold text-slate-700 bg-white border border-slate-300 disabled:opacity-50 rounded-lg flex items-center gap-1"
                  >
                    <X className="w-3.5 h-3.5" />
                    Turn down
                  </button>
                </span>
              </div>
              {declining === t.id && (
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    decide(t, false);
                  }}
                  className="flex flex-col sm:flex-row gap-2"
                >
                  <input
                    autoFocus
                    value={note}
                    onChange={(e) => setNote(e.target.value)}
                    placeholder="Why, for the company: e.g. two questions have the wrong answer marked"
                    aria-label="Why it was turned down"
                    className="flex-1 px-3 py-1.5 text-xs border border-slate-300 rounded-lg"
                  />
                  <button
                    type="submit"
                    disabled={busyId === t.id}
                    className="px-3 py-1.5 text-xs font-semibold text-white bg-rose-600 hover:bg-rose-700 disabled:opacity-50 rounded-lg"
                  >
                    Turn it down
                  </button>
                </form>
              )}
            </li>
          ))}
        </ul>
      )}
    </section>
  );
};

const CourseSignups: React.FC = () => {
  const [rows, setRows] = useState<
    (CourseSignup & { id: string; createdAt?: Date })[] | null
  >(null);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    listCourseSignups()
      .then(setRows)
      .catch((err) => setError(accountError(err)));
  }, []);
  return (
    <section className="bg-white border border-slate-200 rounded-2xl p-5 space-y-3">
      <h2 className="font-bold flex items-center gap-2">
        <GraduationCap className="w-4 h-4 text-indigo-600" />
        Career switch sign-ups
      </h2>
      {error && <p className="text-sm text-red-700">{error}</p>}
      {!rows && !error && <p className="text-sm text-slate-500">Loading…</p>}
      {rows && rows.length === 0 && (
        <p className="text-sm text-slate-600">No sign-ups yet.</p>
      )}
      {rows && rows.length > 0 && (
        <ul className="divide-y divide-slate-100">
          {rows.map((r) => (
            <li key={r.id} className="py-3 text-sm space-y-0.5">
              <div className="flex flex-wrap justify-between gap-2">
                <span className="font-semibold">{r.name}</span>
                <span className="text-xs text-slate-500">
                  {r.createdAt?.toLocaleDateString() ?? ""}
                </span>
              </div>
              <div className="text-slate-700">{r.courseTitle}</div>
              <div className="text-xs text-slate-600 break-all">
                <a
                  href={`mailto:${r.email}`}
                  className="text-indigo-700 hover:underline"
                >
                  {r.email}
                </a>{" "}
                ·{" "}
                <a
                  href={`tel:${r.phone}`}
                  className="text-indigo-700 hover:underline"
                >
                  {r.phone}
                </a>
              </div>
              {r.note && <div className="text-xs text-slate-500">{r.note}</div>}
            </li>
          ))}
        </ul>
      )}
    </section>
  );
};

// The panel's sections, one tab each. Every tab stays mounted (just hidden) so switching never loses unsaved work;
// the open tab is kept in the address (/admin#plans) so a refresh or shared link lands on it
const TABS = [
  { id: "approvals", label: "Approvals", icon: DoneMarkPlain },
  { id: "clients", label: "Client links", icon: Link2 },
  { id: "postlinks", label: "Links to post", icon: Globe },
  { id: "testlab", label: "Test lab", icon: FlaskConical },
  { id: "apps", label: "App editor", icon: AppWindow },
  { id: "plans", label: "Plans and billing", icon: CreditCard },
  { id: "library", label: "Library", icon: Library },
  { id: "training", label: "Training requests", icon: Phone },
  { id: "signups", label: "Sign-ups", icon: GraduationCap },
  { id: "affiliates", label: "Affiliates", icon: Handshake },
  { id: "accounts", label: "Accounts", icon: UserX },
] as const;
type AdminTab = (typeof TABS)[number]["id"];
// Affiliates tab hidden while AFFILIATES_OPEN is false
const SHOWN_TABS = TABS.filter((t) => AFFILIATES_OPEN || t.id !== "affiliates");
const tabFromHash = (): AdminTab => {
  const h = window.location.hash.replace("#", "");
  return (SHOWN_TABS.find((t) => t.id === h)?.id ?? "approvals") as AdminTab;
};

const AdminTabs: React.FC<{ tab: AdminTab; onTab: (t: AdminTab) => void }> = ({
  tab,
  onTab,
}) => (
  <nav
    role="tablist"
    aria-label="Admin sections"
    aria-orientation="vertical"
    className="flex md:flex-col gap-1 overflow-x-auto md:overflow-visible border-b md:border-b-0 border-slate-200 -mx-4 px-4 md:mx-0 md:px-0 md:w-52 md:shrink-0 md:sticky md:top-6 md:self-start"
  >
    {SHOWN_TABS.map(({ id, label, icon: Icon }) => (
      <button
        key={id}
        role="tab"
        aria-selected={tab === id}
        onClick={() => onTab(id)}
        className={`shrink-0 px-3 py-2 text-sm font-semibold flex items-center gap-2 text-left border-b-2 -mb-px md:mb-0 md:border-b-0 md:rounded-lg ${
          tab === id
            ? "border-indigo-600 text-indigo-700 md:bg-indigo-50"
            : "border-transparent text-slate-600 hover:text-slate-900 md:hover:bg-slate-100"
        }`}
      >
        <Icon className="w-4 h-4" />
        {label}
      </button>
    ))}
  </nav>
);

export const AdminPage: React.FC = () => {
  const { loading, user, account } = useAccount();
  const [tab, setTabState] = useState<AdminTab>(tabFromHash);
  const setTab = (t: AdminTab) => {
    setTabState(t);
    history.replaceState(null, "", `#${t}`);
  };
  useEffect(() => {
    const onHash = () => setTabState(tabFromHash());
    window.addEventListener("hashchange", onHash);
    return () => window.removeEventListener("hashchange", onHash);
  }, []);

  useEffect(() => {
    document.title = "Corprax admin";
    const meta = document.createElement("meta");
    meta.name = "robots";
    meta.content = "noindex";
    document.head.appendChild(meta);
    return () => meta.remove();
  }, []);

  if (!firebaseEnabled)
    return (
      <Shell>
        <p className="text-sm text-slate-600 text-center">
          Accounts aren't set up on this site (demo mode), so there's no admin
          panel.
        </p>
      </Shell>
    );
  if (loading)
    return (
      <LoadingScreen />
    );
  if (!user)
    return (
      <Shell>
        <SignInForm />
      </Shell>
    );

  const isAdmin = account?.role === "admin" && account.status === "active";
  return (
    <Shell onSignOut={() => signOut()} email={user.email}>
      {!isAdmin ? (
        <NotAdmin />
      ) : (
        <div className="space-y-6">
          <div className="flex flex-wrap items-end justify-between gap-3">
            <div>
              <h1 className="text-xl font-bold">Admin panel</h1>
              <p className="text-sm text-slate-600">
                Signed in as {account.name || user.email}.
              </p>
            </div>
            <a
              href="/"
              className="text-sm font-semibold text-indigo-700 hover:underline flex items-center gap-1"
            >
              Open the Corprax team view
              <ArrowRight className="w-4 h-4" />
            </a>
          </div>
          <div className="flex flex-col md:flex-row gap-6">
            <AdminTabs tab={tab} onTab={setTab} />
            <div className="flex-1 min-w-0">
              <div hidden={tab !== "approvals"} className="space-y-3">
                <NewTestsAdmin />
                <CompaniesQueue />
                <TestsQueue />
                <SimulationLibraryAdmin />
              </div>
              <div hidden={tab !== "clients"}>
                <ClientLinksAdmin />
              </div>
              <div hidden={tab !== "postlinks"}>
                <PostLinksAdmin />
              </div>
              <div hidden={tab !== "testlab"}>
                <AdminTestLab />
              </div>
              <div hidden={tab !== "apps"}>
                <AdminAppEditor />
              </div>
              <div hidden={tab !== "plans"} className="space-y-3">
                <PlanTiersAdmin />
                <CompanyPlansAdmin />
                <p className="text-xs text-slate-500">
                  To see the company side as any plan, open the Corprax team view
                  as a company and use Preview a plan (bottom left).
                </p>
              </div>
              <div hidden={tab !== "library"}>
                <LibraryVisibilityAdmin />
              </div>
              <div hidden={tab !== "training"}>
                <TrainingRequestsAdmin />
              </div>
              <div hidden={tab !== "signups"} className="space-y-3">
                <SignUpsAdmin />
                <CourseSignups />
              </div>
              <div hidden={tab !== "accounts"}>
                <AccountDeletionAdmin />
              </div>
              {AFFILIATES_OPEN && (
                <div hidden={tab !== "affiliates"}>
                  <AffiliatesAdmin />
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </Shell>
  );
};
