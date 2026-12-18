import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  Activity,
  Award,
  Building2,
  Check,
  ChevronDown,
  ChevronRight,
  GraduationCap,
  Mail,
  Network,
  Plus,
  Search,
  ShieldCheck,
  Sparkles,
  Trash2,
  TrendingUp,
  FileSignature,
  FileText,
  ClipboardCheck,
  Pencil,
  Link2,
  UserPlus,
  Users,
  X,
} from "lucide-react";
import {
  CompanyDoc,
  DOC_KINDS,
  DocKind,
  DocSign,
  deleteCompanyDoc,
  saveCompanyDoc,
  sendDoc,
  signId,
  takeBackDoc,
  useCompanyDocs,
  useDocSigns,
} from "../lib/companyDocs";
import {
  CompanyModel,
  EDITING_ROLES,
  departmentsOf,
  isMembership,
} from "../lib/companyModel";
import {
  addNodeOp,
  createNode,
  deleteEdgeOp,
  makeChangeSet,
  updateNodeOp,
  type ChangeOp,
} from "../lib/modelChanges";
import { memberNodeId } from "../lib/boardsOnMap";
import { MapSource, MapStore, storeFor, useMapStore } from "../lib/modelStore";
import { collection, onSnapshot } from "firebase/firestore";
import { db, firebaseEnabled } from "../lib/firebase";
import { dueLabel, isOverdue, shortDate } from "../lib/work";
import {
  Assignment,
  AssessmentTest,
  Business,
  TeamMember,
  User,
  isPublic,
  levelName,
} from "../types";
import { testHidden, useLibraryVisibility } from "../lib/libraryVisibility";
import { Pic } from "./Pic";
import { InviteToCorprax } from "./InviteToCorprax";
import { COURSES, Course } from "../data/courses";
import { RoleChip } from "./WorkRoster";
import {
  GIVEN_ROLES,
  RoleEntry,
  WORK_ROLES,
  WorkRole,
  canManagePeople,
  canSendWork,
  setWorkAccess,
  watchWorkRoles,
} from "../lib/workRoles";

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
  myName?: string;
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
  onAssign: (
    members: TeamMember[],
    test: AssessmentTest,
    dueDate?: string,
    note?: string,
    courseId?: string,
  ) => void;
  onUnassign: (assignment: Assignment) => void;
  onOpenTest: (testId: string) => void;
  onViewPerson: (personId: string) => void;
  // The Company Map, for departments (people are linked to the map by their account)
  mapSource?: MapSource;
  onOpenMap?: () => void;
  // Training, to close a skills gap
  // Training, with the people to send it to picked already
  onOpenTraining?: (memberIds?: string[]) => void;
}

// What a piece of work is, as the team sees it
export const workKind = (test: AssessmentTest) =>
  test.purpose === "training"
    ? "Training"
    : test.scenario
      ? "Job simulation"
      : "Test";

const KIND_CHIP: Record<string, string> = {
  Training: "bg-emerald-50 text-emerald-700 border-emerald-200",
  "Job simulation": "bg-indigo-50 text-indigo-700 border-indigo-200",
  Test: "bg-slate-50 text-slate-600 border-slate-200",
};

export const KindChip: React.FC<{ test: AssessmentTest }> = ({ test }) => {
  const kind = workKind(test);
  return (
    <span
      className={`px-1.5 py-px rounded border text-[10px] font-semibold ${KIND_CHIP[kind]}`}
    >
      {kind}
    </span>
  );
};

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

// A score's colour, as on profiles: green from 88, amber from 75, grey below
export const scoreTone = (score: number) =>
  score >= 88
    ? "bg-emerald-50 text-emerald-800 border-emerald-200"
    : score >= 75
      ? "bg-amber-50 text-amber-800 border-amber-200"
      : "bg-slate-50 text-slate-600 border-slate-200";
const ScorePill: React.FC<{ score?: number }> = ({ score }) =>
  score === undefined ? (
    <span className="text-slate-300">–</span>
  ) : (
    <span
      className={`inline-block min-w-9 text-center px-1.5 py-0.5 rounded-md border text-xs font-bold font-mono tabular-nums ${scoreTone(score)}`}
    >
      {score}
    </span>
  );

// One row of the table: someone at the company, or someone invited
type Row = {
  key: string;
  uid?: string;
  name: string;
  sub: string;
  pic?: string;
  kind: "owner" | "business" | "team" | "invited";
  member?: TeamMember;
};

const initials = (name: string) =>
  name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w[0]!.toUpperCase())
    .join("") || "?";

export const TeamPage: React.FC<TeamPageProps> = ({
  joinRequests,
  myRole = "owner",
  company,
  myUid,
  myName: meName,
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
  mapSource,
  onOpenMap,
  onOpenTraining,
}) => {
  const sends = canSendWork(myRole);
  const manages = canManagePeople(myRole);
  const [open, setOpen] = useState<string | null>(null);
  const [inviting, setInviting] = useState(false);
  const [tab, setTab] = useState<TeamTab>("people");
  // The Company Map's model, for departments; and the department the People table is filtered to
  const [model, setModel] = useState<CompanyModel | null>(null);
  // The map's store, when you can change the map (to set someone's department, or note who was invited)
  const mapStore = useRef<MapStore | null>(null);
  const [mapError, setMapError] = useState("");
  const [inviteNode, setInviteNode] = useState<string | null>(null);
  const [inviteAddress, setInviteAddress] = useState("");
  const [dept, setDept] = useState("");
  const [invite, setInvite] = useState("");
  const [assigning, setAssigning] = useState<string[] | null>(null);
  const [removing, setRemoving] = useState<string | null>(null);
  const [q, setQ] = useState("");
  const [error, setError] = useState("");
  // Onboarding documents, and who has been sent and signed each
  const docs = useCompanyDocs(business.id);
  const signs = useDocSigns(business.id);
  const [sendingDoc, setSendingDoc] = useState<{
    docIds: string[];
    memberIds: string[];
  } | null>(null);
  const [upskilling, setUpskilling] = useState<Row | null>(null);
  const [editingDoc, setEditingDoc] = useState<CompanyDoc | "new" | null>(null);

  // Everyone's Work role and Hire access, and the company's business colleagues
  const [roles, setRoles] = useState<RoleEntry[]>([]);
  const [colleagues, setColleagues] = useState<
    { uid: string; name: string; email?: string }[]
  >([]);
  useEffect(
    () => (company ? watchWorkRoles(company.id, setRoles) : undefined),
    [company?.id],
  );
  useEffect(() => {
    if (!company || !firebaseEnabled) return;
    return onSnapshot(
      collection(db(), "companies", company.id, "members"),
      (s) =>
        setColleagues(
          s.docs
            .filter(
              (d) => d.data().status === "active" && d.id !== company.ownerUid,
            )
            .map((d) => ({
              uid: d.id,
              name: String(d.data().name ?? "Colleague"),
              email: d.data().email as string | undefined,
            })),
        ),
      () => setColleagues([]),
    );
  }, [company?.id, company?.ownerUid]);

  const person = (uid?: string) =>
    uid ? candidates.find((c) => c.id === uid) : undefined;
  const testOf = (id: string) => tests.find((t) => t.id === id);
  const live = assignments.filter((a) => testOf(a.testId));
  const active = team.filter((m) => m.status === "active");

  const rows: Row[] = useMemo(() => {
    const out: Row[] = [];
    if (company)
      out.push({
        key: company.ownerUid,
        uid: company.ownerUid,
        name: company.ownerName,
        sub: "Business account",
        kind: "owner",
      });
    // Without accounts (the demo): you, as the owner
    else
      out.push({
        key: "me",
        uid: myUid,
        name: meName ?? "You",
        sub: "Business account",
        kind: "owner",
      });
    for (const c of colleagues)
      out.push({
        key: c.uid,
        uid: c.uid,
        name: c.name,
        sub: c.email ?? "Business account",
        kind: "business",
      });
    for (const m of team) {
      if (m.status === "declined" || m.status === "requested") continue;
      if (m.uid && out.some((r) => r.uid === m.uid)) continue;
      const p = person(m.uid);
      out.push({
        key: m.id,
        uid: m.uid,
        name: p?.name ?? m.name,
        sub:
          m.status === "invited"
            ? `Invited ${shortDate(m.invitedAt)}${m.email ? ` · ${m.email}` : ""}`
            : p?.title || m.email || "Job seeker on the team",
        pic: p?.avatarUrl,
        kind: m.status === "invited" ? "invited" : "team",
        member: m,
      });
    }
    return out;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [
    company?.ownerUid,
    company?.ownerName,
    colleagues,
    team,
    candidates,
    myUid,
    meName,
  ]);

  const roleOf = (r: Row): WorkRole =>
    r.kind === "owner"
      ? "owner"
      : (roles.find((x) => x.uid === r.uid)?.role ?? "employee");
  const hireOf = (r: Row) =>
    r.kind === "owner" || !!roles.find((x) => x.uid === r.uid)?.hire;
  const workOf = (r: Row) =>
    r.member ? live.filter((a) => a.memberId === r.member!.id) : [];
  const isTrainingA = (a: Assignment) =>
    !!a.courseId || testOf(a.testId)?.purpose === "training";
  const signsOf = (r: Row) =>
    r.member ? signs.filter((x) => x.memberId === r.member!.id) : [];
  const today = new Date().toISOString().slice(0, 10);
  const docLate = (x: DocSign) =>
    !x.signedAt && !!x.dueDate && x.dueDate < today;
  const statsOf = (r: Row) => {
    const theirs = workOf(r);
    const done = theirs.filter((a) => a.completedAt);
    const avg = done.length
      ? Math.round(
          done.reduce((sum, a) => sum + (a.score ?? 0), 0) / done.length,
        )
      : undefined;
    const tests = theirs.filter((a) => !isTrainingA(a));
    const training = theirs.filter(isTrainingA);
    const docsSent = signsOf(r);
    const signed = docsSent.filter((x) => x.signedAt);
    return {
      theirs,
      done,
      avg,
      late: theirs.filter(isOverdue).length + docsSent.filter(docLate).length,
      tests,
      training,
      docsSent,
      signed,
      total: theirs.length + docsSent.length,
      finished: done.length + signed.length,
    };
  };
  const change = (r: Row, role: WorkRole, hire: boolean) => {
    if (!company || !myUid || !r.uid) return;
    setError("");
    setWorkAccess(
      company.id,
      myUid,
      { uid: r.uid, name: r.name },
      role,
      hire,
    ).catch(() =>
      setError(
        "That couldn’t be saved. Only the owner and admins can change roles and Hire access.",
      ),
    );
  };

  // Typing a name finds people on Corprax to ask; an address invites anyone
  const query = invite.trim().toLowerCase();
  const matches =
    query.length >= 2 && !query.includes("@")
      ? candidates
          .filter(
            (c) =>
              c.name.toLowerCase().includes(query) &&
              !team.some((m) => m.uid === c.id && m.status !== "declined"),
          )
          .slice(0, 5)
      : [];
  // The address just invited: the invitation to Corprax shows, ready to email or copy
  const [justInvited, setJustInvited] = useState<string | null>(null);
  const sendEmail = () => {
    if (!EMAIL.test(invite.trim())) return;
    onInviteEmail(invite.trim().toLowerCase());
    setJustInvited(invite.trim().toLowerCase());
    setInvite("");
  };

  const nameOfMember = (m: TeamMember) => person(m.uid)?.name ?? m.name;
  const people = rows.filter((r) => r.kind !== "invited");
  // Departments from the Company Map: each person's department through their map entry (linked by account)
  const departments = useMemo(
    () =>
      model
        ? model.nodes
            .filter((n) => n.kind === "department")
            .sort((a, b) => a.name.localeCompare(b.name))
        : [],
    [model],
  );
  const deptOf = (r: Row): string[] => {
    if (!model || !r.uid) return [];
    const n = model.nodes.find(
      (x) => x.kind === "employee" && x.metadata.AccountUid === r.uid,
    );
    return n ? departmentsOf(model, n.id) : [];
  };
  const deptName = (id: string) =>
    departments.find((d) => d.id === id)?.name ?? "";
  const cols = 8 + (departments.length ? 1 : 0);
  const mapEdit = (ops: ChangeOp[], summary: string) => {
    const st = mapStore.current;
    if (!st || !model || !ops.length) return;
    st.commit(makeChangeSet(model, ops, summary, st.actor)).catch((e) =>
      setError(String((e as Error).message ?? "Couldn’t change the map.")),
    );
  };
  // Moving someone to a department: their person on the map (added, linked to their account, if not there yet)
  const moveTo = (r: Row, deptId: string) => {
    if (!model || !r.uid || !mapStore.current) return;
    const n = model.nodes.find(
      (x) => x.kind === "employee" && x.metadata.AccountUid === r.uid,
    );
    const ops: ChangeOp[] = [];
    if (!n)
      ops.push(
        addNodeOp(
          createNode(
            {
              kind: "employee",
              name: r.name,
              description: `${r.name}, on the team in Corprax.`,
              status: "active",
              ...(deptId && { departmentId: deptId }),
              metadata: { AccountUid: r.uid, Source: "Team" },
            },
            mapStore.current.actor,
            undefined,
            memberNodeId(r.uid),
          ),
        ),
      );
    else {
      ops.push(
        updateNodeOp(model, n.id, { departmentId: deptId || undefined }),
      );
      for (const e of model.edges)
        if (e.source === n.id && isMembership(model, e))
          ops.push(deleteEdgeOp(model, e.id));
    }
    mapEdit(
      ops,
      deptId
        ? `${r.name} moved to ${deptName(deptId)}`
        : `${r.name} taken out of their department`,
    );
  };
  // Inviting someone who's on the map but not on Corprax: they join by address and are linked to that person
  const inviteFromMap = (nodeId: string, email: string) => {
    const n = model?.nodes.find((x) => x.id === nodeId);
    onInviteEmail(email.trim().toLowerCase());
    if (n && model)
      mapEdit(
        [
          updateNodeOp(model, n.id, {
            metadata: {
              ...n.metadata,
              InviteEmail: email.trim().toLowerCase(),
            },
          }),
        ],
        `${n.name} invited to Corprax`,
      );
    setInviteNode(null);
    setInviteAddress("");
  };
  const invited = rows.filter((r) => r.kind === "invited");
  const shown = people.filter(
    (r) =>
      (!q.trim() ||
        `${r.name} ${r.sub}`.toLowerCase().includes(q.trim().toLowerCase())) &&
      (!dept ||
        (dept === "none" ? !deptOf(r).length : deptOf(r).includes(dept))),
  );

  // Skills: what each person has proven (Corprax scores) and passed in the company's own tests, as a grid
  const skillsOf = (r: Row) => {
    const out = new Map<string, number>();
    for (const v of person(r.uid)?.verifiedSkills ?? [])
      out.set(v.skillName, Math.max(out.get(v.skillName) ?? 0, v.score));
    for (const a of workOf(r).filter(
      (x) =>
        x.completedAt &&
        (x.score ?? 0) >= (testOf(x.testId)?.passingScore ?? 75),
    )) {
      const name = testOf(a.testId)!.title.replace(/:.*$/, "");
      out.set(name, Math.max(out.get(name) ?? 0, a.score ?? 0));
    }
    return out;
  };
  const skillGrid = (() => {
    const byPerson = people.map((r) => ({ r, skills: skillsOf(r) }));
    const counts = new Map<string, number>();
    byPerson.forEach(({ skills }) =>
      skills.forEach((_, k) => counts.set(k, (counts.get(k) ?? 0) + 1)),
    );
    const columns = [...counts.entries()]
      .sort((a, b) => b[1] - a[1])
      .slice(0, 10)
      .map(([k]) => k);
    // Gaps: skills fewer than half the team has proven
    const gaps = [...counts.entries()]
      .filter(([, n]) => people.length > 1 && n < people.length / 2)
      .sort((a, b) => a[1] - b[1])
      .slice(0, 6);
    return { byPerson, columns, counts, gaps };
  })();

  // Activity: what happened on the team, newest first, from what's recorded
  const activity = (() => {
    type Ev = {
      at: string;
      who: string;
      what: string;
      icon: React.ComponentType<{ className?: string }>;
      tone: string;
      score?: number;
    };
    const ev: Ev[] = [];
    const nameOfId = (memberId: string) => {
      const m = team.find((x) => x.id === memberId);
      return m ? nameOfMember(m) : "Someone who left";
    };
    for (const m of team) {
      if (m.status === "active" && m.joinedAt)
        ev.push({
          at: m.joinedAt,
          who: nameOfMember(m),
          what: "joined the team",
          icon: UserPlus,
          tone: "bg-emerald-50 text-emerald-600",
        });
      if (m.status === "invited")
        ev.push({
          at: m.invitedAt,
          who: nameOfMember(m),
          what: "was invited",
          icon: Mail,
          tone: "bg-amber-50 text-amber-600",
        });
    }
    for (const a of live) {
      const t = testOf(a.testId)!;
      ev.push({
        at: a.assignedAt,
        who: nameOfId(a.memberId),
        what: `was sent ${t.title}`,
        icon: Plus,
        tone: "bg-slate-100 text-slate-500",
      });
      if (a.startedAt)
        ev.push({
          at: a.startedAt,
          who: nameOfId(a.memberId),
          what: `started ${t.title}`,
          icon: Activity,
          tone: "bg-sky-50 text-sky-600",
        });
      if (a.completedAt)
        ev.push({
          at: a.completedAt,
          who: nameOfId(a.memberId),
          what: `finished ${t.title}`,
          icon: Check,
          tone: "bg-indigo-50 text-indigo-600",
          score: a.score,
        });
      if (a.certifiedAt)
        ev.push({
          at: a.certifiedAt,
          who: nameOfId(a.memberId),
          what: `earned a certificate in ${t.title}`,
          icon: Award,
          tone: "bg-amber-50 text-amber-600",
        });
    }
    for (const x of roles)
      if (x.at) {
        const r = rows.find((y) => y.uid === x.uid);
        ev.push({
          at: x.at,
          who: r?.name ?? x.name ?? "Someone",
          what: `is now ${WORK_ROLES[x.role].label}${x.hire ? " with Hire" : ""}`,
          icon: ShieldCheck,
          tone: "bg-violet-50 text-violet-600",
        });
      }
    return ev
      .filter((e) => e.at)
      .sort((a, b) => b.at.localeCompare(a.at))
      .slice(0, 60);
  })();
  const doneAll = live.filter((a) => a.completedAt);
  const teamAvg = doneAll.length
    ? Math.round(
        doneAll.reduce((sum, a) => sum + (a.score ?? 0), 0) / doneAll.length,
      )
    : undefined;
  const leads = people.filter((r) =>
    ["owner", "admin", "manager", "developer"].includes(roleOf(r)),
  ).length;
  const hirers = people.filter(hireOf).length;

  const avatar = (r: Row, size = "w-9 h-9") =>
    r.pic ? (
      <Pic
        src={r.pic}
        alt=""
        className={`${size} rounded-full shrink-0 ring-2 ring-white`}
      />
    ) : (
      <span
        className={`${size} rounded-full text-white text-[11px] font-bold grid place-items-center shrink-0 ring-2 ring-white bg-gradient-to-br ${AVATAR_TONES[hashOf(r.name) % AVATAR_TONES.length]}`}
      >
        {r.kind === "invited" ? (
          <Mail className="w-3.5 h-3.5" />
        ) : (
          initials(r.name)
        )}
      </span>
    );

  const removeBar = (r: Row) =>
    removing === r.key &&
    r.member && (
      <div className="flex flex-col sm:flex-row sm:items-center gap-3 p-3 rounded-xl bg-rose-50 border border-rose-200">
        <p className="flex-1 text-xs text-rose-900">
          {r.kind === "invited"
            ? `Cancel ${r.name}'s invitation?`
            : `Remove ${r.name} from the team? Work you sent them is kept.`}
        </p>
        <div className="flex gap-2">
          <button
            onClick={() => setRemoving(null)}
            className="px-3 py-1.5 rounded-full text-xs font-semibold text-slate-700 bg-white border border-slate-200"
          >
            Keep
          </button>
          <button
            onClick={() => {
              onRemoveMember(r.member!);
              setRemoving(null);
            }}
            className="px-3 py-1.5 rounded-full text-xs font-semibold text-white bg-rose-600 hover:bg-rose-700"
          >
            {r.kind === "invited" ? "Cancel invite" : "Remove"}
          </button>
        </div>
      </div>
    );

  const tabs: {
    id: TeamTab;
    label: string;
    icon: React.ComponentType<{ className?: string }>;
    count?: number;
    alert?: boolean;
  }[] = [
    { id: "people", label: "People", icon: Users, count: people.length },
    {
      id: "invites",
      label: "Invites & requests",
      icon: UserPlus,
      count: invited.length || undefined,
      alert: !!joinRequests,
    },
    {
      id: "onboarding",
      label: "Onboarding",
      icon: FileSignature,
      count: docs.length || undefined,
    },
    {
      id: "departments",
      label: "Departments",
      icon: Building2,
      count: departments.length || undefined,
    },
    { id: "skills", label: "Skills", icon: Sparkles },
    { id: "activity", label: "Activity", icon: Activity },
    { id: "roles", label: "Roles", icon: ShieldCheck },
  ];

  return (
    <div className="space-y-5">
      {mapSource && (
        <MapWatcher
          source={mapSource}
          onModel={(m, st, edit, err) => {
            setModel(m);
            setMapError(err ?? "");
            mapStore.current = edit ? st : null;
          }}
        />
      )}
      {/* Header: the company, its people at a glance, and what you can do here */}
      <section className="relative overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xs">
        <div className="relative px-5 py-5 flex flex-wrap items-center gap-4 bg-gradient-to-r from-indigo-50 via-violet-50 to-sky-50">
          <Pic
            src={business.logo}
            alt=""
            className="w-14 h-14 rounded-2xl border-2 border-white bg-white shadow-sm"
          />
          <div className="min-w-0 flex-1">
            <h1 className="text-xl font-bold text-slate-900 tracking-tight">
              {business.name} team
            </h1>
            <div className="mt-1 flex items-center gap-2 text-xs text-slate-500">
              <RoleChip role={myRole} you />
              <span>· open someone to see their tests and scores</span>
            </div>
          </div>
          <div className="flex items-center gap-2">
            {manages && (
              <button
                onClick={() => {
                  setTab("invites");
                  setInviting(true);
                }}
                className="h-9 px-4 rounded-full border border-slate-300 bg-white text-sm font-semibold text-slate-700 hover:bg-slate-50 inline-flex items-center gap-1.5"
              >
                <UserPlus className="w-4 h-4" />
                Invite
              </button>
            )}
            {sends && active.length > 0 && (
              <button
                onClick={() => setAssigning([])}
                className="h-9 px-4 rounded-full bg-slate-900 hover:bg-slate-800 text-white text-sm font-semibold inline-flex items-center gap-1.5"
              >
                <Plus className="w-4 h-4" />
                Send a test
              </button>
            )}
          </div>
        </div>
        <dl className="grid grid-cols-2 sm:grid-cols-4 border-t border-slate-100 divide-x divide-slate-100">
          {[
            { label: "People", value: people.length, tone: "text-slate-900" },
            {
              label: "Admins & managers",
              value: leads,
              tone: "text-indigo-600",
            },
            { label: "With Hire", value: hirers, tone: "text-emerald-600" },
            {
              label: "Average score",
              value: teamAvg ?? "–",
              tone: teamAvg === undefined ? "text-slate-300" : "text-amber-600",
            },
          ].map((x) => (
            <div key={x.label} className="px-5 py-3">
              <dd
                className={`text-xl font-bold font-mono tabular-nums ${x.tone}`}
              >
                {x.value}
              </dd>
              <dt className="text-[11px] font-medium text-slate-500">
                {x.label}
              </dt>
            </div>
          ))}
        </dl>
      </section>

      <div className="flex flex-wrap items-center justify-between gap-3">
        <div
          role="tablist"
          className="flex gap-1 p-1 bg-slate-100 rounded-xl max-w-full overflow-x-auto"
        >
          {tabs.map((t) => (
            <button
              key={t.id}
              role="tab"
              aria-selected={tab === t.id}
              onClick={() => setTab(t.id)}
              className={`relative shrink-0 px-3.5 py-1.5 rounded-lg text-sm font-semibold inline-flex items-center gap-1.5 transition-colors ${tab === t.id ? "bg-white text-slate-900 shadow-xs" : "text-slate-600 hover:text-slate-900"}`}
            >
              <t.icon className="w-4 h-4" />
              {t.label}
              {!!t.count && (
                <span className="text-[11px] font-mono tabular-nums text-slate-400">
                  {t.count}
                </span>
              )}
              {t.alert && (
                <span className="w-1.5 h-1.5 rounded-full bg-rose-500" />
              )}
            </button>
          ))}
        </div>
        {tab === "people" && departments.length > 0 && (
          <select
            value={dept}
            onChange={(e) => setDept(e.target.value)}
            aria-label="Department"
            className="h-9 px-2 bg-white border border-slate-200 rounded-xl text-sm text-slate-700"
          >
            <option value="">Every department</option>
            {departments.map((d) => (
              <option key={d.id} value={d.id}>
                {d.name}
              </option>
            ))}
            <option value="none">No department</option>
          </select>
        )}
        {tab === "people" && people.length > 5 && (
          <label className="flex items-center gap-2 h-9 px-3 w-60 bg-white border border-slate-200 rounded-xl focus-within:border-indigo-400">
            <Search className="w-4 h-4 text-slate-400" />
            <input
              value={q}
              onChange={(e) => setQ(e.target.value)}
              placeholder="Find someone"
              className="flex-1 min-w-0 text-sm outline-none bg-transparent"
              aria-label="Find someone"
            />
          </label>
        )}
      </div>
      {error && <p className="text-xs text-rose-700">{error}</p>}

      {/* ---------- People: one row each, opening to their tests and scores ---------- */}
      {tab === "people" && (
        <div className="bg-white border border-slate-200 rounded-2xl shadow-xs overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="text-left text-[11px] uppercase tracking-wider text-slate-400 border-b border-slate-100">
                <th className="w-10" />
                <th className="px-3 py-3 font-semibold">Name</th>
                <th className="px-3 py-3 font-semibold">Role</th>
                {departments.length > 0 && (
                  <th className="px-3 py-3 font-semibold">Department</th>
                )}
                <th className="px-3 py-3 font-semibold text-center">Hire</th>
                <th className="px-3 py-3 font-semibold">Assigned</th>
                <th className="px-3 py-3 font-semibold text-right">
                  Avg score
                </th>
                <th className="w-24" />
                <th className="px-4 py-3 font-semibold text-center">Done</th>
              </tr>
            </thead>
            <tbody>
              {shown.length === 0 && (
                <tr>
                  <td
                    colSpan={cols}
                    className="px-4 py-10 text-center text-sm text-slate-500"
                  >
                    {people.length
                      ? "No one matches."
                      : "No one here yet. Invite your team."}
                  </td>
                </tr>
              )}
              {shown.map((r) => {
                const role = roleOf(r);
                const you = !!myUid && r.uid === myUid;
                const st = statsOf(r);
                const isOpen = open === r.key;
                const canEdit =
                  manages && !you && r.kind !== "owner" && !!r.uid && !!company;
                const p = person(r.uid);
                return (
                  <React.Fragment key={r.key}>
                    <tr
                      onClick={() => setOpen(isOpen ? null : r.key)}
                      className={`group border-b border-slate-100 cursor-pointer transition-colors ${isOpen ? "bg-indigo-50/40" : "hover:bg-slate-50/80"}`}
                    >
                      <td className="pl-4 text-slate-300 group-hover:text-slate-500">
                        {isOpen ? (
                          <ChevronDown className="w-4 h-4 text-indigo-500" />
                        ) : (
                          <ChevronRight className="w-4 h-4" />
                        )}
                      </td>
                      <td className="px-3 py-3">
                        <div className="flex items-center gap-3 min-w-0">
                          {avatar(r)}
                          <span className="min-w-0">
                            <span className="block font-semibold text-slate-900 truncate">
                              {r.name}
                              {you && (
                                <span className="font-normal text-slate-400">
                                  {" "}
                                  (you)
                                </span>
                              )}
                            </span>
                            <span className="block text-[11px] text-slate-500 truncate">
                              {r.kind === "team"
                                ? `Job seeker on the team · ${r.sub}`
                                : r.sub}
                            </span>
                          </span>
                        </div>
                      </td>
                      <td
                        className="px-3 py-3"
                        onClick={(e) => canEdit && e.stopPropagation()}
                      >
                        {canEdit ? (
                          <span
                            className={`relative inline-flex items-center rounded-full border ${WORK_ROLES[role].tone}`}
                          >
                            <select
                              value={role}
                              onChange={(e) =>
                                change(r, e.target.value as WorkRole, hireOf(r))
                              }
                              aria-label={`${r.name}'s role`}
                              title={WORK_ROLES[role].blurb}
                              className="appearance-none bg-transparent pl-2.5 pr-6 py-0.5 text-[11px] font-semibold cursor-pointer focus:outline-none"
                            >
                              {GIVEN_ROLES.map((x) => (
                                <option key={x} value={x}>
                                  {WORK_ROLES[x].label}
                                </option>
                              ))}
                            </select>
                            <ChevronDown className="w-3 h-3 absolute right-2 pointer-events-none" />
                          </span>
                        ) : (
                          <RoleChip role={role} />
                        )}
                      </td>
                      {departments.length > 0 && (
                        <td
                          className="px-3 py-3"
                          onClick={(e) =>
                            mapStore.current && r.uid && e.stopPropagation()
                          }
                        >
                          {mapStore.current && r.uid ? (
                            <span className="relative inline-flex items-center">
                              <select
                                value={deptOf(r)[0] ?? ""}
                                onChange={(e) => moveTo(r, e.target.value)}
                                aria-label={`${r.name}'s department`}
                                className={`appearance-none max-w-40 truncate pl-2.5 pr-6 py-0.5 rounded-full border text-[11px] font-semibold cursor-pointer focus:outline-none ${deptOf(r).length ? "bg-white border-slate-200 text-slate-700" : "bg-slate-50 border-dashed border-slate-300 text-slate-400"}`}
                              >
                                <option value="">No department</option>
                                {departments.map((d) => (
                                  <option key={d.id} value={d.id}>
                                    {d.name}
                                  </option>
                                ))}
                              </select>
                              <ChevronDown className="w-3 h-3 absolute right-2 pointer-events-none text-slate-400" />
                            </span>
                          ) : (
                            <span className="text-[11px] text-slate-600">
                              {deptOf(r).map(deptName).join(", ") || (
                                <span className="text-slate-300">–</span>
                              )}
                            </span>
                          )}
                        </td>
                      )}
                      <td
                        className="px-3 py-3 text-center"
                        onClick={(e) => canEdit && e.stopPropagation()}
                      >
                        {canEdit ? (
                          <button
                            role="switch"
                            aria-checked={hireOf(r)}
                            aria-label={`Hire access for ${r.name}`}
                            onClick={() => change(r, role, !hireOf(r))}
                            className={`relative inline-flex w-9 h-5 rounded-full transition-colors ${hireOf(r) ? "bg-emerald-500" : "bg-slate-200"}`}
                          >
                            <span
                              className={`absolute top-0.5 w-4 h-4 rounded-full bg-white shadow transition-all ${hireOf(r) ? "left-[18px]" : "left-0.5"}`}
                            />
                          </button>
                        ) : hireOf(r) ? (
                          <Check
                            className="w-4 h-4 text-emerald-600 inline"
                            aria-label="Has Hire"
                          />
                        ) : (
                          <span className="text-slate-300">–</span>
                        )}
                      </td>
                      <td className="px-3 py-3">
                        {!r.member ? (
                          <span className="text-[11px] text-slate-400">
                            Business account
                          </span>
                        ) : st.total === 0 ? (
                          <span className="text-[11px] text-slate-400">
                            Nothing yet
                          </span>
                        ) : (
                          <span className="flex flex-wrap items-center gap-1">
                            {st.tests.length > 0 && (
                              <CountChip
                                icon={ClipboardCheck}
                                n={st.tests.length}
                                one="test"
                                tone="bg-slate-50 text-slate-700 border-slate-200"
                              />
                            )}
                            {st.training.length > 0 && (
                              <CountChip
                                icon={GraduationCap}
                                n={st.training.length}
                                one="training"
                                many="training"
                                tone="bg-emerald-50 text-emerald-700 border-emerald-200"
                              />
                            )}
                            {st.docsSent.length > 0 && (
                              <CountChip
                                icon={FileSignature}
                                n={st.docsSent.length}
                                one="doc"
                                tone="bg-amber-50 text-amber-700 border-amber-200"
                              />
                            )}
                            {st.late > 0 && (
                              <span className="px-1.5 py-px rounded-full bg-rose-50 text-[10px] font-semibold text-rose-600">
                                {st.late} late
                              </span>
                            )}
                          </span>
                        )}
                      </td>
                      <td className="px-3 py-3 text-right">
                        <ScorePill score={st.avg} />
                      </td>
                      <td
                        className="px-2 py-2 text-right"
                        onClick={(e) => e.stopPropagation()}
                      >
                        {sends && r.member && (
                          <button
                            onClick={() => setUpskilling(r)}
                            className="px-2.5 py-1 rounded-full border border-indigo-200 bg-indigo-50 hover:bg-indigo-100 text-[11px] font-semibold text-indigo-700 inline-flex items-center gap-1 whitespace-nowrap"
                          >
                            <TrendingUp className="w-3.5 h-3.5" />
                            Upskill
                          </button>
                        )}
                      </td>
                      <td className="px-4 py-2 text-center">
                        {r.member && st.total > 0 ? (
                          <ProgressRing done={st.finished} total={st.total} />
                        ) : (
                          <span className="text-slate-300">–</span>
                        )}
                      </td>
                    </tr>
                    {removing === r.key && (
                      <tr className="border-b border-slate-100">
                        <td colSpan={cols} className="px-4 py-3">
                          {removeBar(r)}
                        </td>
                      </tr>
                    )}
                    {isOpen && (
                      <tr className="border-b border-slate-200 bg-indigo-50/40">
                        <td />
                        <td colSpan={cols - 1} className="px-3 pb-5 pt-1">
                          <div className="grid md:grid-cols-[minmax(0,3fr)_minmax(0,2fr)] gap-4">
                            <div className="p-4 rounded-xl bg-white border border-slate-200 space-y-4">
                              <div className="flex items-center gap-3">
                                {r.member && st.total > 0 && (
                                  <ProgressRing
                                    done={st.finished}
                                    total={st.total}
                                    size={44}
                                  />
                                )}
                                <div className="min-w-0 flex-1">
                                  <h3 className="text-xs font-bold uppercase tracking-wider text-slate-500">
                                    Assigned by {business.name}
                                  </h3>
                                  {r.member && (
                                    <p className="text-[11px] text-slate-500">
                                      {st.total
                                        ? `${st.finished} of ${st.total} done`
                                        : "Nothing sent yet"}
                                    </p>
                                  )}
                                </div>
                                {manages && r.member && !you && (
                                  <button
                                    onClick={() =>
                                      setRemoving(
                                        removing === r.key ? null : r.key,
                                      )
                                    }
                                    className="text-[11px] font-semibold text-slate-400 hover:text-rose-600 inline-flex items-center gap-1"
                                  >
                                    <Trash2 className="w-3.5 h-3.5" />
                                    Remove from team
                                  </button>
                                )}
                              </div>
                              {!r.member ? (
                                <p className="text-xs text-slate-500">
                                  Tests, training and documents go to people who
                                  joined the team as job seekers.
                                </p>
                              ) : (
                                <>
                                  {[
                                    {
                                      label: "Tests",
                                      Icon: ClipboardCheck,
                                      list: st.tests,
                                      act: sends
                                        ? {
                                            label: "Send a test",
                                            go: () =>
                                              setAssigning([r.member!.id]),
                                          }
                                        : undefined,
                                    },
                                    {
                                      label: "Training",
                                      Icon: GraduationCap,
                                      list: st.training,
                                      act:
                                        sends && onOpenTraining
                                          ? {
                                              label: "Send training",
                                              go: () =>
                                                onOpenTraining([r.member!.id]),
                                            }
                                          : undefined,
                                    },
                                  ].map(({ label, Icon, list, act }) => (
                                    <div key={label}>
                                      <div className="flex items-center gap-1.5 mb-1">
                                        <Icon className="w-3.5 h-3.5 text-slate-400" />
                                        <span className="text-[11px] font-bold text-slate-700">
                                          {label}
                                        </span>
                                        <span className="text-[11px] text-slate-400 tabular-nums">
                                          {
                                            list.filter((a) => a.completedAt)
                                              .length
                                          }
                                          /{list.length}
                                        </span>
                                        <span className="flex-1" />
                                        {act && (
                                          <button
                                            onClick={act.go}
                                            className="text-[11px] font-semibold text-indigo-700 hover:text-indigo-900 inline-flex items-center gap-0.5"
                                          >
                                            <Plus className="w-3 h-3" />
                                            {act.label}
                                          </button>
                                        )}
                                      </div>
                                      {list.length === 0 ? (
                                        <p className="pl-5 text-[11px] text-slate-400">
                                          None sent
                                        </p>
                                      ) : (
                                        <ul className="divide-y divide-slate-100">
                                          {[...list]
                                            .sort((x, y) =>
                                              y.assignedAt.localeCompare(
                                                x.assignedAt,
                                              ),
                                            )
                                            .map((a) => {
                                              const t = testOf(a.testId)!;
                                              return (
                                                <li
                                                  key={a.id}
                                                  className="py-1.5 pl-5 flex items-center gap-3"
                                                >
                                                  <StatusDot
                                                    state={
                                                      a.completedAt
                                                        ? "done"
                                                        : isOverdue(a)
                                                          ? "late"
                                                          : a.startedAt
                                                            ? "doing"
                                                            : "todo"
                                                    }
                                                  />
                                                  <span className="min-w-0 flex-1">
                                                    <button
                                                      onClick={() =>
                                                        onOpenTest(t.id)
                                                      }
                                                      className="block text-sm font-semibold text-slate-900 hover:text-indigo-700 text-left truncate max-w-full"
                                                    >
                                                      {t.title}
                                                    </button>
                                                    <span className="flex items-center gap-1.5 text-[11px]">
                                                      <span
                                                        className={
                                                          isOverdue(a)
                                                            ? "text-rose-600 font-semibold"
                                                            : "text-slate-500"
                                                        }
                                                      >
                                                        {a.completedAt
                                                          ? `Done ${shortDate(a.completedAt)}`
                                                          : a.startedAt
                                                            ? "In progress"
                                                            : dueLabel(a) ||
                                                              "Not started"}
                                                      </span>
                                                      {a.certifiedAt && (
                                                        <span className="px-1.5 py-px rounded border text-[10px] font-semibold bg-amber-50 text-amber-700 border-amber-200">
                                                          Certified
                                                        </span>
                                                      )}
                                                    </span>
                                                  </span>
                                                  <ScorePill
                                                    score={
                                                      a.completedAt
                                                        ? a.score
                                                        : undefined
                                                    }
                                                  />
                                                  {sends && !a.completedAt ? (
                                                    <button
                                                      onClick={() =>
                                                        onUnassign(a)
                                                      }
                                                      aria-label="Take back"
                                                      title="Take back"
                                                      className="p-1 text-slate-300 hover:text-rose-600"
                                                    >
                                                      <X className="w-3.5 h-3.5" />
                                                    </button>
                                                  ) : (
                                                    <span className="w-5" />
                                                  )}
                                                </li>
                                              );
                                            })}
                                        </ul>
                                      )}
                                    </div>
                                  ))}
                                  <div>
                                    <div className="flex items-center gap-1.5 mb-1">
                                      <FileSignature className="w-3.5 h-3.5 text-slate-400" />
                                      <span className="text-[11px] font-bold text-slate-700">
                                        Documents to sign
                                      </span>
                                      <span className="text-[11px] text-slate-400 tabular-nums">
                                        {st.signed.length}/{st.docsSent.length}
                                      </span>
                                      <span className="flex-1" />
                                      {sends && docs.length > 0 && (
                                        <button
                                          onClick={() =>
                                            setSendingDoc({
                                              docIds: [],
                                              memberIds: [r.member!.id],
                                            })
                                          }
                                          className="text-[11px] font-semibold text-indigo-700 hover:text-indigo-900 inline-flex items-center gap-0.5"
                                        >
                                          <Plus className="w-3 h-3" />
                                          Send documents
                                        </button>
                                      )}
                                    </div>
                                    {st.docsSent.length === 0 ? (
                                      <p className="pl-5 text-[11px] text-slate-400">
                                        {docs.length
                                          ? "None sent"
                                          : "Add your documents in the Onboarding tab"}
                                      </p>
                                    ) : (
                                      <ul className="divide-y divide-slate-100">
                                        {st.docsSent.map((x) => (
                                          <li
                                            key={x.id}
                                            className="py-1.5 pl-5 flex items-center gap-3"
                                          >
                                            <StatusDot
                                              state={
                                                x.signedAt
                                                  ? "done"
                                                  : docLate(x)
                                                    ? "late"
                                                    : "todo"
                                              }
                                            />
                                            <span className="min-w-0 flex-1">
                                              <span className="block text-sm font-semibold text-slate-900 truncate">
                                                {x.title}
                                              </span>
                                              <span
                                                className={`block text-[11px] ${docLate(x) ? "text-rose-600 font-semibold" : "text-slate-500"}`}
                                              >
                                                {x.signedAt
                                                  ? `Signed ${shortDate(x.signedAt)} as “${x.signedName}”`
                                                  : x.dueDate
                                                    ? `Due ${shortDate(x.dueDate)}`
                                                    : `Sent ${shortDate(x.sentAt)}`}
                                              </span>
                                            </span>
                                            {sends && !x.signedAt ? (
                                              <button
                                                onClick={() =>
                                                  takeBackDoc(x.id).catch(() =>
                                                    setError(
                                                      "Couldn’t take that back.",
                                                    ),
                                                  )
                                                }
                                                aria-label="Take back"
                                                title="Take back"
                                                className="p-1 text-slate-300 hover:text-rose-600"
                                              >
                                                <X className="w-3.5 h-3.5" />
                                              </button>
                                            ) : (
                                              <span className="w-5" />
                                            )}
                                          </li>
                                        ))}
                                      </ul>
                                    )}
                                  </div>
                                </>
                              )}
                            </div>
                            <div className="p-4 rounded-xl bg-white border border-slate-200 space-y-3">
                              <div className="flex items-center justify-between gap-2">
                                <h3 className="text-xs font-bold uppercase tracking-wider text-slate-500">
                                  Proven on Corprax
                                </h3>
                                {p && (
                                  <button
                                    onClick={() => onViewPerson(p.id)}
                                    className="text-xs font-semibold text-indigo-700 hover:text-indigo-900"
                                  >
                                    Full profile
                                  </button>
                                )}
                              </div>
                              {!p?.verifiedSkills.length ? (
                                <p className="text-xs text-slate-500">
                                  No Corprax test scores yet.
                                </p>
                              ) : (
                                <ul className="space-y-2">
                                  {[...p.verifiedSkills]
                                    .sort((x, y) => y.score - x.score)
                                    .slice(0, 8)
                                    .map((v) => (
                                      <li key={`${v.skillId}-${v.testId}`}>
                                        <button
                                          onClick={() => onOpenTest(v.testId)}
                                          className="w-full flex items-center gap-3 text-left group/skill"
                                        >
                                          <span className="min-w-0 flex-1">
                                            <span className="block text-xs font-semibold text-slate-900 group-hover/skill:text-indigo-700 truncate">
                                              {v.skillName}
                                            </span>
                                            <span className="block h-1.5 mt-1 rounded-full bg-slate-100 overflow-hidden">
                                              <span
                                                className={`block h-full rounded-full ${v.score >= 88 ? "bg-emerald-500" : v.score >= 75 ? "bg-amber-400" : "bg-slate-300"}`}
                                                style={{ width: `${v.score}%` }}
                                              />
                                            </span>
                                          </span>
                                          <span className="font-mono text-sm font-bold tabular-nums text-slate-900 w-8 text-right">
                                            {v.score}
                                          </span>
                                        </button>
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
      )}

      {/* ---------- Invites & requests ---------- */}
      {tab === "invites" && (
        <div className="space-y-4">
          {joinRequests}
          {manages && (
            <section className="p-5 bg-white border border-slate-200 rounded-2xl shadow-xs space-y-3">
              <h2 className="text-sm font-bold text-slate-900">
                Invite someone
              </h2>
              <div className="relative">
                <div className="flex gap-2">
                  <div className="relative flex-1">
                    <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                    <input
                      autoFocus={inviting}
                      value={invite}
                      onChange={(e) => setInvite(e.target.value)}
                      onKeyDown={(e) => e.key === "Enter" && sendEmail()}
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
                            setInvite("");
                          }}
                          className="w-full flex items-center gap-3 px-3 py-2 text-left hover:bg-slate-50"
                        >
                          <Pic
                            src={c.avatarUrl}
                            alt=""
                            className="w-8 h-8 rounded-full"
                          />
                          <span className="min-w-0 flex-1">
                            <span className="block text-sm font-semibold text-slate-900 truncate">
                              {c.name}
                            </span>
                            <span className="block text-xs text-slate-500 truncate">
                              {c.title || "On Corprax"}
                            </span>
                          </span>
                          <span className="text-xs font-semibold text-indigo-700">
                            Invite to team
                          </span>
                        </button>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
              <p className="text-xs text-slate-500">
                Not on Corprax yet? Send them the invitation below: they sign up
                with that address and the invitation is waiting. Colleagues with
                a business account join at sign-up with your company's invite
                link.
              </p>
              {justInvited && (
                <InviteToCorprax
                  email={justInvited}
                  company={business.name}
                  onClose={() => setJustInvited(null)}
                />
              )}
            </section>
          )}
          <section className="bg-white border border-slate-200 rounded-2xl shadow-xs overflow-hidden">
            <h2 className="px-5 py-3 text-sm font-bold text-slate-900 border-b border-slate-100">
              Waiting to accept{" "}
              {invited.length > 0 && (
                <span className="font-normal text-slate-400">
                  {invited.length}
                </span>
              )}
            </h2>
            {invited.length === 0 ? (
              <p className="px-5 py-6 text-sm text-slate-500">
                No invitations out.
              </p>
            ) : (
              <ul className="divide-y divide-slate-100">
                {invited.map((r) => (
                  <li key={r.key} className="px-5 py-3 space-y-2">
                    <div className="flex items-center gap-3">
                      {avatar(r)}
                      <span className="min-w-0 flex-1">
                        <span className="block text-sm font-semibold text-slate-900 truncate">
                          {r.name}
                        </span>
                        <span className="block text-[11px] text-slate-500 truncate">
                          {r.sub}
                        </span>
                      </span>
                      <span className="px-2 py-0.5 rounded-full border text-[11px] font-semibold bg-amber-50 text-amber-700 border-amber-200">
                        Invited
                      </span>
                      {manages && r.member?.email && !r.member.uid && (
                        <button
                          onClick={() => setJustInvited(r.member!.email!)}
                          className="text-xs font-semibold text-indigo-700 hover:text-indigo-900"
                        >
                          Send invitation
                        </button>
                      )}
                      {manages && (
                        <button
                          onClick={() =>
                            setRemoving(removing === r.key ? null : r.key)
                          }
                          className="text-xs font-semibold text-slate-500 hover:text-rose-700"
                        >
                          Cancel
                        </button>
                      )}
                    </div>
                    {removeBar(r)}
                  </li>
                ))}
              </ul>
            )}
          </section>
        </div>
      )}

      {/* ---------- Onboarding: company documents to read and sign ---------- */}
      {tab === "onboarding" && (
        <OnboardingTab
          docs={docs}
          signs={signs}
          members={active.filter((m) => m.uid)}
          nameOf={nameOfMember}
          canEdit={sends}
          onAdd={() => setEditingDoc("new")}
          onEdit={setEditingDoc}
          onSend={(docIds, memberIds) => setSendingDoc({ docIds, memberIds })}
          onDelete={(d) =>
            deleteCompanyDoc(d, signs).catch(() =>
              setError("Couldn’t delete that document."),
            )
          }
        />
      )}

      {/* ---------- Departments: the Company Map's departments and who's in each ---------- */}
      {tab === "departments" && (
        <div className="space-y-4">
          {!mapSource ? (
            <p className="p-8 text-center text-sm text-slate-500 bg-white border border-dashed border-slate-300 rounded-2xl">
              Departments come from your Company Map.
            </p>
          ) : mapError ? (
            <p
              role="alert"
              className="p-8 text-center text-sm text-rose-700 bg-white border border-rose-200 rounded-2xl"
            >
              {mapError}
            </p>
          ) : !model ? (
            <p className="p-8 text-center text-sm text-slate-500">
              Loading your Company Map…
            </p>
          ) : (
            <>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="text-sm text-slate-600">
                  Departments from your Company Map. People join one there, or
                  the map's Team view.
                </p>
                {onOpenMap && (
                  <button
                    onClick={onOpenMap}
                    className="h-9 px-4 rounded-full border border-slate-300 bg-white text-sm font-semibold text-slate-700 hover:bg-slate-50 inline-flex items-center gap-1.5"
                  >
                    <Network className="w-4 h-4" />
                    Edit on the Company Map
                  </button>
                )}
              </div>
              {departments.length === 0 ? (
                <div className="p-10 text-center bg-white border border-dashed border-slate-300 rounded-2xl space-y-1">
                  <Building2 className="w-6 h-6 mx-auto text-slate-300" />
                  <p className="text-sm font-semibold text-slate-800">
                    No departments yet
                  </p>
                  <p className="text-xs text-slate-500">
                    Add departments on the Company Map and they show here with
                    the people in each.
                  </p>
                </div>
              ) : (
                <div className="grid sm:grid-cols-2 xl:grid-cols-3 gap-4">
                  {[
                    ...departments.map((d) => ({
                      id: d.id,
                      name: d.name,
                      blurb: d.description,
                    })),
                    { id: "none", name: "No department yet", blurb: "" },
                  ].map((d) => {
                    const inIt = people.filter((r) =>
                      d.id === "none"
                        ? !deptOf(r).length
                        : deptOf(r).includes(d.id),
                    );
                    // People on the map without a Corprax account, so they're not in the table
                    const offTeam =
                      d.id === "none"
                        ? []
                        : model.nodes.filter(
                            (n) =>
                              n.kind === "employee" &&
                              !n.metadata.AccountUid &&
                              departmentsOf(model, n.id).includes(d.id),
                          );
                    if (d.id === "none" && !inIt.length) return null;
                    const done = inIt.flatMap((r) =>
                      workOf(r).filter((a) => a.completedAt),
                    );
                    const avg = done.length
                      ? Math.round(
                          done.reduce((sum, a) => sum + (a.score ?? 0), 0) /
                            done.length,
                        )
                      : undefined;
                    return (
                      <section
                        key={d.id}
                        className="p-4 bg-white border border-slate-200 rounded-2xl shadow-xs space-y-3"
                      >
                        <div className="flex items-start gap-3">
                          <span
                            className={`w-9 h-9 rounded-xl grid place-items-center shrink-0 ${d.id === "none" ? "bg-slate-100 text-slate-400" : "bg-indigo-50 text-indigo-600"}`}
                          >
                            <Building2 className="w-4 h-4" />
                          </span>
                          <div className="min-w-0 flex-1">
                            <h3 className="text-sm font-bold text-slate-900 truncate">
                              {d.name}
                            </h3>
                            <p className="text-[11px] text-slate-500">
                              {inIt.length + offTeam.length}{" "}
                              {inIt.length + offTeam.length === 1
                                ? "person"
                                : "people"}
                              {avg !== undefined && ` · avg score ${avg}`}
                            </p>
                          </div>
                          {d.id !== "none" && (
                            <button
                              onClick={() => {
                                setDept(d.id);
                                setTab("people");
                              }}
                              className="text-[11px] font-semibold text-indigo-700 hover:text-indigo-900"
                            >
                              In People
                            </button>
                          )}
                        </div>
                        {d.blurb && (
                          <p className="text-xs text-slate-600 line-clamp-2">
                            {d.blurb}
                          </p>
                        )}
                        <ul className="space-y-1.5">
                          {inIt.map((r) => (
                            <li key={r.key} className="flex items-center gap-2">
                              {avatar(r, "w-7 h-7")}
                              <span className="min-w-0 flex-1 text-xs font-semibold text-slate-800 truncate">
                                {r.name}
                              </span>
                              <RoleChip role={roleOf(r)} />
                            </li>
                          ))}
                          {offTeam.map((n) => (
                            <React.Fragment key={n.id}>
                              <li
                                className="flex items-center gap-2"
                                title="On the map, not on Corprax yet"
                              >
                                <span className="w-7 h-7 rounded-full bg-slate-100 text-slate-400 grid place-items-center text-[10px] font-bold shrink-0">
                                  {initials(n.name)}
                                </span>
                                <span className="min-w-0 flex-1 text-xs text-slate-500 truncate">
                                  {n.name}
                                </span>
                                {inviteNode === n.id ? null : n.metadata
                                    .InviteEmail ? (
                                  <span
                                    className="text-[10px] font-semibold text-amber-600"
                                    title={n.metadata.InviteEmail}
                                  >
                                    Invited
                                  </span>
                                ) : manages ? (
                                  <button
                                    onClick={() => {
                                      setInviteNode(n.id);
                                      setInviteAddress("");
                                    }}
                                    className="px-2 py-0.5 rounded-full border border-indigo-200 bg-indigo-50 text-[10px] font-semibold text-indigo-700 hover:bg-indigo-100"
                                  >
                                    Invite
                                  </button>
                                ) : (
                                  <span className="text-[10px] text-slate-400">
                                    not on Corprax
                                  </span>
                                )}
                              </li>
                              {inviteNode === n.id && (
                                <li className="flex items-center gap-1.5 pl-9">
                                  <input
                                    autoFocus
                                    type="email"
                                    value={inviteAddress}
                                    onChange={(e) =>
                                      setInviteAddress(e.target.value)
                                    }
                                    onKeyDown={(e) =>
                                      e.key === "Enter" &&
                                      EMAIL.test(inviteAddress.trim()) &&
                                      inviteFromMap(n.id, inviteAddress)
                                    }
                                    placeholder={`${n.name.split(" ")[0]}'s email`}
                                    className="flex-1 min-w-0 px-2 py-1 rounded-lg border border-slate-200 text-xs focus:outline-none focus:ring-2 focus:ring-indigo-500"
                                  />
                                  <button
                                    onClick={() =>
                                      inviteFromMap(n.id, inviteAddress)
                                    }
                                    disabled={!EMAIL.test(inviteAddress.trim())}
                                    className="px-2.5 py-1 rounded-full bg-indigo-600 disabled:bg-slate-300 text-white text-[10px] font-semibold"
                                  >
                                    Send
                                  </button>
                                  <button
                                    onClick={() => setInviteNode(null)}
                                    aria-label="Cancel"
                                    className="p-1 text-slate-400 hover:text-slate-700"
                                  >
                                    <X className="w-3 h-3" />
                                  </button>
                                </li>
                              )}
                            </React.Fragment>
                          ))}
                          {!inIt.length && !offTeam.length && (
                            <li className="text-xs text-slate-400">
                              No one yet
                            </li>
                          )}
                        </ul>
                      </section>
                    );
                  })}
                </div>
              )}
            </>
          )}
        </div>
      )}

      {/* ---------- Skills: what the team has proven, and the gaps ---------- */}
      {tab === "skills" && (
        <div className="space-y-4">
          {skillGrid.gaps.length > 0 && (
            <section className="p-4 rounded-2xl border border-amber-200 bg-amber-50/60 flex flex-wrap items-center gap-3">
              <span className="text-sm font-bold text-amber-900">Gaps</span>
              <span className="flex flex-wrap gap-1.5 flex-1">
                {skillGrid.gaps.map(([k, n]) => (
                  <span
                    key={k}
                    className="px-2 py-0.5 rounded-full bg-white border border-amber-200 text-[11px] font-semibold text-amber-800"
                  >
                    {k}{" "}
                    <span className="font-normal">
                      · {n} of {people.length}
                    </span>
                  </span>
                ))}
              </span>
              {onOpenTraining && sends && (
                <button
                  onClick={() => onOpenTraining()}
                  className="h-8 px-3 rounded-full bg-amber-600 hover:bg-amber-700 text-white text-xs font-semibold inline-flex items-center gap-1.5"
                >
                  <GraduationCap className="w-3.5 h-3.5" />
                  Train the team
                </button>
              )}
            </section>
          )}
          <div className="bg-white border border-slate-200 rounded-2xl shadow-xs overflow-x-auto">
            {skillGrid.columns.length === 0 ? (
              <p className="px-5 py-10 text-center text-sm text-slate-500">
                No one has proven a skill yet. Send a test or training to find
                out what the team can do.
              </p>
            ) : (
              <table className="w-full text-sm">
                <thead>
                  <tr className="text-[11px] text-slate-500 border-b border-slate-100">
                    <th className="px-5 py-3 text-left font-semibold uppercase tracking-wider text-slate-400 sticky left-0 bg-white">
                      Person
                    </th>
                    {skillGrid.columns.map((k) => (
                      <th
                        key={k}
                        className="px-2 py-3 font-semibold text-center whitespace-nowrap"
                      >
                        {k}
                        <span className="block text-[10px] font-normal text-slate-400">
                          {skillGrid.counts.get(k)} of {people.length}
                        </span>
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {skillGrid.byPerson.map(({ r, skills }) => (
                    <tr key={r.key}>
                      <td className="px-5 py-2.5 sticky left-0 bg-white">
                        <span className="flex items-center gap-2 whitespace-nowrap">
                          {avatar(r, "w-7 h-7")}
                          <span className="font-semibold text-slate-900">
                            {r.name}
                          </span>
                        </span>
                      </td>
                      {skillGrid.columns.map((k) => (
                        <td key={k} className="px-2 py-2.5 text-center">
                          {skills.has(k) ? (
                            <ScorePill score={skills.get(k)} />
                          ) : (
                            <span className="text-slate-200">·</span>
                          )}
                        </td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>
          <p className="text-[11px] text-slate-500">
            Scores proven on Corprax, and the company's own tests passed. Green
            88+, amber 75–87.
          </p>
        </div>
      )}

      {/* ---------- Activity: what's happened on the team ---------- */}
      {tab === "activity" && (
        <section className="bg-white border border-slate-200 rounded-2xl shadow-xs">
          {activity.length === 0 ? (
            <p className="px-5 py-10 text-center text-sm text-slate-500">
              Nothing yet. Joins, role changes, tests and certificates show
              here.
            </p>
          ) : (
            <ol className="relative px-5 py-4 space-y-4 before:absolute before:left-[2.05rem] before:top-6 before:bottom-6 before:w-px before:bg-slate-100">
              {activity.map((e, i) => (
                <li key={i} className="relative flex items-center gap-3">
                  <span
                    className={`relative z-10 w-8 h-8 rounded-full grid place-items-center shrink-0 ring-4 ring-white ${e.tone}`}
                  >
                    <e.icon className="w-3.5 h-3.5" />
                  </span>
                  <span className="min-w-0 flex-1 text-sm text-slate-700">
                    <span className="font-semibold text-slate-900">
                      {e.who}
                    </span>{" "}
                    {e.what}
                  </span>
                  {e.score !== undefined && <ScorePill score={e.score} />}
                  <time className="text-[11px] text-slate-400 whitespace-nowrap w-16 text-right">
                    {shortDate(e.at)}
                  </time>
                </li>
              ))}
            </ol>
          )}
        </section>
      )}

      {/* ---------- Roles: what each one can do, and who has it ---------- */}
      {tab === "roles" && (
        <div className="space-y-4">
          <div className="grid sm:grid-cols-2 xl:grid-cols-5 gap-3">
            {(["owner", ...GIVEN_ROLES] as WorkRole[]).map((r) => {
              const who = people.filter((x) => roleOf(x) === r);
              return (
                <section
                  key={r}
                  className="p-4 bg-white border border-slate-200 rounded-2xl shadow-xs space-y-2"
                >
                  <RoleChip role={r} />
                  <p className="text-xs text-slate-600 min-h-[3rem]">
                    {WORK_ROLES[r].blurb}
                  </p>
                  <div className="flex -space-x-2">
                    {who.slice(0, 6).map((x) => (
                      <span key={x.key} title={x.name}>
                        {avatar(x, "w-7 h-7")}
                      </span>
                    ))}
                    {who.length === 0 && (
                      <span className="text-[11px] text-slate-400">
                        No one yet
                      </span>
                    )}
                    {who.length > 6 && (
                      <span className="w-7 h-7 rounded-full bg-slate-100 text-[10px] font-semibold text-slate-600 grid place-items-center ring-2 ring-white">
                        +{who.length - 6}
                      </span>
                    )}
                  </div>
                </section>
              );
            })}
          </div>
          <div className="bg-white border border-slate-200 rounded-2xl shadow-xs overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="text-[11px] uppercase tracking-wider text-slate-400 border-b border-slate-100">
                  <th className="px-5 py-3 text-left font-semibold">Can</th>
                  {(
                    [
                      "employee",
                      "manager",
                      "developer",
                      "admin",
                      "owner",
                    ] as WorkRole[]
                  ).map((r) => (
                    <th key={r} className="px-3 py-3 font-semibold text-center">
                      {WORK_ROLES[r].label}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {PERMISSIONS.map(([what, roles]) => (
                  <tr key={what}>
                    <td className="px-5 py-2.5 text-slate-700">{what}</td>
                    {(
                      [
                        "employee",
                        "manager",
                        "developer",
                        "admin",
                        "owner",
                      ] as WorkRole[]
                    ).map((r) => (
                      <td key={r} className="px-3 py-2.5 text-center">
                        {roles.includes(r) ? (
                          <Check className="w-4 h-4 text-emerald-600 inline" />
                        ) : (
                          <span className="text-slate-200">–</span>
                        )}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
            <p className="px-5 py-3 border-t border-slate-100 text-[11px] text-slate-500">
              Hire (jobs, tests and applicants) is separate from the role: the
              owner always has it, and the owner or an admin turns it on for
              anyone in People.
            </p>
          </div>
        </div>
      )}

      {upskilling?.member && (
        <UpskillDialog
          name={upskilling.name}
          work={workOf(upskilling)}
          proven={person(upskilling.uid)?.verifiedSkills ?? []}
          tests={tests}
          docsLeft={
            docs.filter(
              (d) =>
                !signs.some(
                  (x) =>
                    x.docId === d.id && x.memberId === upskilling.member!.id,
                ),
            ).length
          }
          onClose={() => setUpskilling(null)}
          onSendCourse={(course, test, due) => {
            onAssign([upskilling.member!], test, due, undefined, course.id);
            setUpskilling(null);
          }}
          onSendTest={() => {
            setAssigning([upskilling.member!.id]);
            setUpskilling(null);
          }}
          onSendDocs={() => {
            setSendingDoc({ docIds: [], memberIds: [upskilling.member!.id] });
            setUpskilling(null);
          }}
          onCustom={
            onOpenTraining && (() => onOpenTraining([upskilling.member!.id]))
          }
        />
      )}
      {editingDoc && (
        <DocEditor
          initial={editingDoc === "new" ? undefined : editingDoc}
          onClose={() => setEditingDoc(null)}
          onSave={async (d) => {
            const old = editingDoc === "new" ? undefined : editingDoc;
            await saveCompanyDoc({
              ...d,
              id:
                old?.id ??
                `doc-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`,
              businessId: business.id,
              createdBy: old?.createdBy ?? myUid ?? "me",
              createdByName: old?.createdByName ?? meName ?? business.name,
              createdAt: old?.createdAt ?? new Date().toISOString(),
            });
            setEditingDoc(null);
          }}
        />
      )}
      {sendingDoc && (
        <SendDocsDialog
          docs={docs}
          members={active.filter((m) => m.uid)}
          nameOf={nameOfMember}
          signs={signs}
          initial={sendingDoc}
          onClose={() => setSendingDoc(null)}
          onSend={async (docIds, memberIds, dueDate) => {
            const now = new Date().toISOString();
            const jobs: Promise<void>[] = [];
            for (const docId of docIds)
              for (const memberId of memberIds) {
                const id = signId(docId, memberId);
                const m = active.find((x) => x.id === memberId);
                if (signs.some((x) => x.id === id) || !m?.uid) continue;
                jobs.push(
                  sendDoc({
                    id,
                    businessId: business.id,
                    companyName: business.name,
                    docId,
                    title:
                      docs.find((d) => d.id === docId)?.title ?? "Document",
                    memberId,
                    uid: m.uid,
                    sentAt: now,
                    ...(dueDate && { dueDate }),
                  }),
                );
              }
            try {
              await Promise.all(jobs);
              setSendingDoc(null);
            } catch {
              setError("Couldn’t send some documents. Try again.");
            }
          }}
        />
      )}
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

// Reads the Company Map (for departments) while the Team page is open
const MapWatcher: React.FC<{
  source: MapSource;
  onModel: (
    m: CompanyModel | null,
    store: MapStore,
    canEdit: boolean,
    error?: string,
  ) => void;
}> = ({ source, onModel }) => {
  const store = useMemo(() => storeFor(source), [source]);
  const state = useMapStore(store);
  useEffect(() => {
    if (!state.loading)
      onModel(
        state.error ? null : state.model,
        store,
        !state.error && !store.readOnly && EDITING_ROLES.includes(state.role),
        state.error,
      );
  }, [state.loading, state.model, state.role, state.error, store]);
  return null;
};

type TeamTab =
  | "people"
  | "onboarding"
  | "invites"
  | "departments"
  | "skills"
  | "activity"
  | "roles";
// What each role can do in Work (firestore.rules enforces the same lines)
const PERMISSIONS: [string, WorkRole[]][] = [
  [
    "Work on boards and their own tasks",
    ["employee", "manager", "developer", "admin", "owner"],
  ],
  [
    "See the Company Map and their training",
    ["employee", "manager", "developer", "admin", "owner"],
  ],
  ["Make and delete boards", ["manager", "developer", "admin", "owner"]],
  ["Send tests and training", ["manager", "developer", "admin", "owner"]],
  ["Edit systems and AI agents on the map", ["developer", "admin", "owner"]],
  ["Invite and remove people, set roles and Hire", ["admin", "owner"]],
  ["Plan and billing", ["owner"]],
];
const AVATAR_TONES = [
  "from-indigo-500 to-violet-600",
  "from-sky-500 to-indigo-600",
  "from-emerald-500 to-teal-600",
  "from-amber-500 to-orange-600",
  "from-rose-500 to-pink-600",
  "from-fuchsia-500 to-purple-600",
];
const hashOf = (s: string) =>
  [...s].reduce((h, c) => (h * 31 + c.charCodeAt(0)) >>> 0, 7);

// Picking who gets what: the company's training, its own simulations and tests, then Corprax's library
export const AssignDialog: React.FC<{
  members: TeamMember[];
  initial: string[];
  initialTestId?: string;
  tests: AssessmentTest[];
  business: Business;
  nameOf: (m: TeamMember) => string;
  onClose: () => void;
  onAssign: (
    members: TeamMember[],
    test: AssessmentTest,
    dueDate?: string,
    note?: string,
  ) => void;
  // A heading in place of the default (e.g. a course being sent)
  title?: string;
}> = ({
  members,
  initial,
  initialTestId,
  tests,
  business,
  nameOf,
  onClose,
  onAssign,
  title,
}) => {
  const [who, setWho] = useState<string[]>(initial);
  const [testId, setTestId] = useState<string | null>(initialTestId ?? null);
  const [findWho, setFindWho] = useState("");
  const [q, setQ] = useState("");
  const [due, setDue] = useState("");
  const [note, setNote] = useState("");
  const visibility = useLibraryVisibility();
  const groups = useMemo(() => {
    const match = (t: AssessmentTest) =>
      !q.trim() ||
      `${t.title} ${t.category} ${t.skillsTested.join(" ")}`
        .toLowerCase()
        .includes(q.trim().toLowerCase());
    const own = tests.filter((t) => t.businessId === business.id && match(t));
    return [
      {
        label: "Your training",
        items: own.filter((t) => t.purpose === "training"),
      },
      {
        label: "Your job simulations and tests",
        items: own.filter((t) => t.purpose !== "training"),
      },
      {
        label: "Corprax's library",
        items: tests
          .filter(
            (t) =>
              isPublic(t) &&
              t.businessId !== business.id &&
              !testHidden(visibility, t) &&
              match(t),
          )
          .slice(0, 30),
      },
    ].filter((g) => g.items.length);
  }, [tests, q, business.id, visibility]);
  const test = tests.find((t) => t.id === testId);
  const chosen = members.filter((m) => who.includes(m.id));

  return (
    <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center sm:p-4 bg-slate-900/60">
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Send work to your team"
        className="bg-white sm:rounded-2xl rounded-t-2xl max-w-2xl w-full max-h-[90dvh] shadow-2xl flex flex-col"
      >
        <div className="px-5 pt-4 pb-3 border-b border-slate-200 flex items-start justify-between gap-4">
          <div>
            <h2 className="text-lg font-bold text-slate-900">
              {title ?? "Send work to your team"}
            </h2>
            <p className="text-sm text-slate-500">
              Training, a job simulation or a test. They'll find it on their
              Corprax home.
            </p>
          </div>
          <button
            onClick={onClose}
            aria-label="Close"
            className="p-1.5 text-slate-400 hover:text-slate-700 rounded-lg"
          >
            <X className="w-5 h-5" />
          </button>
        </div>
        <div className="flex-1 overflow-y-auto px-5 py-4 space-y-5">
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                Who{" "}
                {chosen.length > 0 && (
                  <span className="normal-case tracking-normal text-indigo-600">
                    · {chosen.length} picked
                  </span>
                )}
              </div>
              {members.length > 1 && (
                <button
                  onClick={() =>
                    setWho(
                      who.length === members.length
                        ? []
                        : members.map((m) => m.id),
                    )
                  }
                  className="text-[11px] font-semibold text-indigo-700 hover:text-indigo-900"
                >
                  {who.length === members.length ? "Clear" : "Everyone"}
                </button>
              )}
            </div>
            {members.length === 0 ? (
              <p className="text-sm text-slate-500">
                No one has joined the team yet.
              </p>
            ) : (
              <>
                {members.length > 6 && (
                  <div className="relative">
                    <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                    <input
                      value={findWho}
                      onChange={(e) => setFindWho(e.target.value)}
                      placeholder="Find someone"
                      className="w-full pl-9 pr-3 py-1.5 text-sm border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-indigo-500"
                    />
                  </div>
                )}
                <ul className="max-h-52 overflow-y-auto border border-slate-200 rounded-xl divide-y divide-slate-100">
                  {members
                    .filter(
                      (m) =>
                        !findWho.trim() ||
                        nameOf(m)
                          .toLowerCase()
                          .includes(findWho.trim().toLowerCase()),
                    )
                    .map((m) => {
                      const on = who.includes(m.id);
                      return (
                        <li key={m.id}>
                          <button
                            onClick={() =>
                              setWho((prev) =>
                                on
                                  ? prev.filter((x) => x !== m.id)
                                  : [...prev, m.id],
                              )
                            }
                            className={`w-full flex items-center gap-3 px-3 py-2 text-left ${on ? "bg-indigo-50/70" : "hover:bg-slate-50"}`}
                          >
                            <span
                              className={`w-4 h-4 rounded border grid place-items-center shrink-0 ${on ? "bg-indigo-600 border-indigo-600 text-white" : "border-slate-300 bg-white"}`}
                            >
                              {on && <Check className="w-3 h-3" />}
                            </span>
                            <span className="w-7 h-7 rounded-full bg-gradient-to-br from-indigo-500 to-violet-600 text-white text-[10px] font-bold grid place-items-center shrink-0">
                              {initials(nameOf(m))}
                            </span>
                            <span className="flex-1 min-w-0 text-sm font-semibold text-slate-800 truncate">
                              {nameOf(m)}
                            </span>
                          </button>
                        </li>
                      );
                    })}
                </ul>
              </>
            )}
          </div>

          <div className="space-y-2">
            <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
              What
            </div>
            <div className="relative">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                value={q}
                onChange={(e) => setQ(e.target.value)}
                placeholder="Search training, simulations and tests"
                className="w-full pl-9 pr-3 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-indigo-500"
              />
            </div>
            {groups.length === 0 && (
              <p className="text-sm text-slate-500">Nothing matches.</p>
            )}
            {groups.map((g) => (
              <div key={g.label} className="space-y-1">
                <div className="text-xs font-semibold text-slate-500 pt-2">
                  {g.label}
                </div>
                {g.items.map((t) => (
                  <button
                    key={t.id}
                    onClick={() => setTestId(t.id)}
                    className={`w-full text-left px-3 py-2 rounded-lg border flex items-center gap-3 ${testId === t.id ? "border-indigo-500 bg-indigo-50" : "border-slate-200 hover:border-indigo-300"}`}
                  >
                    <span className="min-w-0 flex-1">
                      <span className="block text-sm font-semibold text-slate-900 truncate">
                        {t.title}
                      </span>
                      <span className="block text-xs text-slate-500">
                        {levelName(t.difficulty)} · ~{t.estimatedMinutes} min ·{" "}
                        {t.totalQuestions} questions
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
              <input
                type="date"
                value={due}
                onChange={(e) => setDue(e.target.value)}
                className="w-full px-3 py-2 text-sm font-normal border border-slate-200 rounded-lg"
              />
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
          <button
            onClick={onClose}
            className="px-4 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-100 rounded-lg"
          >
            Cancel
          </button>
          <button
            onClick={() =>
              test &&
              chosen.length &&
              onAssign(chosen, test, due || undefined, note.trim() || undefined)
            }
            disabled={!test || !chosen.length}
            className="px-4 py-2 text-sm font-semibold text-white bg-indigo-600 hover:bg-indigo-700 disabled:bg-slate-300 rounded-lg"
          >
            Send to {chosen.length} {chosen.length === 1 ? "person" : "people"}
          </button>
        </div>
      </div>
    </div>
  );
};

// How much of what they were sent is done: tests and training finished, documents signed
export const ProgressRing: React.FC<{
  done: number;
  total: number;
  size?: number;
}> = ({ done, total, size = 34 }) => {
  const pct = total ? Math.round((done / total) * 100) : 0;
  const r = (size - 5) / 2;
  const c = 2 * Math.PI * r;
  const tone =
    pct === 100
      ? "stroke-emerald-500"
      : pct >= 50
        ? "stroke-indigo-500"
        : pct > 0
          ? "stroke-amber-500"
          : "stroke-slate-200";
  return (
    <span
      className="relative inline-grid place-items-center align-middle shrink-0"
      style={{ width: size, height: size }}
      title={`${done} of ${total} done`}
      aria-label={`${done} of ${total} done`}
    >
      <svg width={size} height={size} className="-rotate-90">
        <circle
          cx={size / 2}
          cy={size / 2}
          r={r}
          fill="none"
          strokeWidth={4}
          className="stroke-slate-100"
        />
        {pct > 0 && (
          <circle
            cx={size / 2}
            cy={size / 2}
            r={r}
            fill="none"
            strokeWidth={4}
            strokeLinecap="round"
            className={`${tone} transition-all`}
            strokeDasharray={c}
            strokeDashoffset={c - (c * pct) / 100}
          />
        )}
      </svg>
      <span
        className={`absolute font-mono font-bold tabular-nums text-slate-700 ${size >= 40 ? "text-[11px]" : "text-[9px]"}`}
      >
        {pct === 100 ? (
          <Check className="w-3.5 h-3.5 text-emerald-600" />
        ) : (
          `${pct}%`
        )}
      </span>
    </span>
  );
};

const CountChip: React.FC<{
  icon: React.ComponentType<{ className?: string }>;
  n: number;
  one: string;
  many?: string;
  tone: string;
}> = ({ icon: Icon, n, one, many, tone }) => (
  <span
    className={`inline-flex items-center gap-1 px-1.5 py-px rounded-full border text-[10px] font-semibold ${tone}`}
  >
    <Icon className="w-3 h-3" />
    {n} {n === 1 ? one : (many ?? `${one}s`)}
  </span>
);

const StatusDot: React.FC<{ state: "done" | "doing" | "late" | "todo" }> = ({
  state,
}) => (
  <span
    className={`w-4 h-4 rounded-full grid place-items-center shrink-0 ${
      state === "done"
        ? "bg-emerald-500 text-white"
        : state === "doing"
          ? "border-2 border-indigo-400 bg-indigo-50"
          : state === "late"
            ? "border-2 border-rose-400"
            : "border-2 border-slate-200"
    }`}
    title={
      state === "done"
        ? "Done"
        : state === "doing"
          ? "In progress"
          : state === "late"
            ? "Late"
            : "Not started"
    }
  >
    {state === "done" && <Check className="w-2.5 h-2.5" />}
  </span>
);

// The company's onboarding documents: what each is, and who has signed it
const OnboardingTab: React.FC<{
  docs: CompanyDoc[];
  signs: DocSign[];
  members: TeamMember[];
  nameOf: (m: TeamMember) => string;
  canEdit: boolean;
  onAdd: () => void;
  onEdit: (d: CompanyDoc) => void;
  onSend: (docIds: string[], memberIds: string[]) => void;
  onDelete: (d: CompanyDoc) => void;
}> = ({
  docs,
  signs,
  members,
  nameOf,
  canEdit,
  onAdd,
  onEdit,
  onSend,
  onDelete,
}) => {
  const [confirm, setConfirm] = useState<string | null>(null);
  const pack = docs.filter((d) => d.forNewStarters);
  // People never sent some document from the onboarding pack
  const missing = members.filter((m) =>
    pack.some(
      (d) => !signs.some((x) => x.docId === d.id && x.memberId === m.id),
    ),
  );
  const sorted = [...docs].sort(
    (a, b) =>
      Number(!!b.forNewStarters) - Number(!!a.forNewStarters) ||
      a.title.localeCompare(b.title),
  );
  return (
    <div className="space-y-4">
      <section className="p-5 rounded-2xl border border-amber-200 bg-gradient-to-r from-amber-50 to-orange-50 flex flex-wrap items-center gap-4">
        <span className="w-11 h-11 rounded-xl bg-white text-amber-600 grid place-items-center shadow-xs">
          <FileSignature className="w-5 h-5" />
        </span>
        <div className="min-w-0 flex-1">
          <h2 className="text-sm font-bold text-slate-900">Onboarding pack</h2>
          <p className="text-xs text-slate-600">
            {pack.length
              ? `${pack.length} document${pack.length === 1 ? "" : "s"} every new starter reads and signs.${missing.length ? ` ${missing.length} ${missing.length === 1 ? "person hasn't" : "people haven't"} been sent all of it.` : members.length ? " Everyone on the team has it." : " Send it to people as they join."}`
              : "Add your handbook, policies, contract and forms. Put the ones every new starter must sign in the pack."}
          </p>
        </div>
        {canEdit && missing.length > 0 && (
          <button
            onClick={() =>
              onSend(
                pack.map((d) => d.id),
                missing.map((m) => m.id),
              )
            }
            className="h-9 px-4 rounded-full bg-amber-600 hover:bg-amber-700 text-white text-sm font-semibold"
          >
            Send the pack to {missing.length}
          </button>
        )}
        {canEdit && (
          <button
            onClick={onAdd}
            className="h-9 px-4 rounded-full bg-slate-900 hover:bg-slate-800 text-white text-sm font-semibold inline-flex items-center gap-1.5"
          >
            <Plus className="w-4 h-4" />
            Add a document
          </button>
        )}
      </section>

      {docs.length === 0 ? (
        <div className="p-10 text-center bg-white border border-dashed border-slate-300 rounded-2xl space-y-1">
          <FileText className="w-6 h-6 mx-auto text-slate-300" />
          <p className="text-sm font-semibold text-slate-800">
            No documents yet
          </p>
          <p className="text-xs text-slate-500">
            e.g. Employee handbook, IT and security policy, contract of
            employment, bank details form.
          </p>
        </div>
      ) : (
        <ul className="grid md:grid-cols-2 gap-3">
          {sorted.map((d) => {
            const sent = signs.filter((x) => x.docId === d.id);
            const signed = sent.filter((x) => x.signedAt);
            return (
              <li
                key={d.id}
                className="p-4 bg-white border border-slate-200 rounded-2xl shadow-xs flex flex-col gap-3"
              >
                <div className="flex items-start gap-3">
                  {sent.length ? (
                    <ProgressRing
                      done={signed.length}
                      total={sent.length}
                      size={40}
                    />
                  ) : (
                    <span className="w-10 h-10 rounded-full bg-slate-50 text-slate-400 grid place-items-center shrink-0">
                      <FileText className="w-4 h-4" />
                    </span>
                  )}
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-1.5 flex-wrap">
                      <span
                        className={`px-1.5 py-px rounded-full border text-[10px] font-semibold ${DOC_KINDS[d.kind].tone}`}
                      >
                        {DOC_KINDS[d.kind].label}
                      </span>
                      {d.forNewStarters && (
                        <span className="px-1.5 py-px rounded-full border text-[10px] font-semibold bg-amber-50 text-amber-700 border-amber-200">
                          In the pack
                        </span>
                      )}
                      <span className="text-[10px] text-slate-400">
                        {d.needsSignature ? "To sign" : "To read"}
                      </span>
                    </div>
                    <h3 className="mt-1 text-sm font-bold text-slate-900 truncate">
                      {d.title}
                    </h3>
                    <p className="text-[11px] text-slate-500">
                      {sent.length
                        ? `${signed.length} of ${sent.length} ${d.needsSignature ? "signed" : "read"}`
                        : "Not sent yet"}
                      {d.url && (
                        <>
                          {" · "}
                          <a
                            href={d.url}
                            target="_blank"
                            rel="noreferrer"
                            className="inline-flex items-center gap-0.5 text-indigo-700 hover:underline"
                          >
                            <Link2 className="w-3 h-3" />
                            file
                          </a>
                        </>
                      )}
                    </p>
                  </div>
                </div>
                {sent.length > 0 && (
                  <div className="flex flex-wrap gap-1">
                    {sent.map((x) => {
                      const m = members.find((y) => y.id === x.memberId);
                      return (
                        <span
                          key={x.id}
                          className={`px-2 py-0.5 rounded-full text-[10px] font-semibold border ${x.signedAt ? "bg-emerald-50 text-emerald-700 border-emerald-200" : "bg-slate-50 text-slate-500 border-slate-200"}`}
                        >
                          {x.signedAt && "✓ "}
                          {m ? nameOf(m) : "Left the team"}
                        </span>
                      );
                    })}
                  </div>
                )}
                {canEdit && (
                  <div className="mt-auto flex items-center gap-2 pt-1">
                    <button
                      onClick={() => onSend([d.id], [])}
                      className="px-3 py-1.5 rounded-full text-xs font-semibold text-white bg-indigo-600 hover:bg-indigo-700"
                    >
                      Send
                    </button>
                    <button
                      onClick={() => onEdit(d)}
                      className="px-3 py-1.5 rounded-full text-xs font-semibold text-slate-700 border border-slate-300 hover:bg-slate-50 inline-flex items-center gap-1"
                    >
                      <Pencil className="w-3 h-3" />
                      Edit
                    </button>
                    <span className="flex-1" />
                    {confirm === d.id ? (
                      <span className="flex items-center gap-2 text-[11px]">
                        <span className="text-rose-700">
                          Delete? Signed copies are kept.
                        </span>
                        <button
                          onClick={() => onDelete(d)}
                          className="font-semibold text-rose-700"
                        >
                          Delete
                        </button>
                        <button
                          onClick={() => setConfirm(null)}
                          className="font-semibold text-slate-500"
                        >
                          Keep
                        </button>
                      </span>
                    ) : (
                      <button
                        onClick={() => setConfirm(d.id)}
                        aria-label="Delete"
                        className="p-1.5 rounded-lg text-slate-300 hover:text-rose-600 hover:bg-rose-50"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    )}
                  </div>
                )}
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
};

type DocDraft = Pick<
  CompanyDoc,
  "title" | "kind" | "body" | "url" | "needsSignature" | "forNewStarters"
>;
const DocEditor: React.FC<{
  initial?: CompanyDoc;
  onClose: () => void;
  onSave: (d: DocDraft) => Promise<void>;
}> = ({ initial, onClose, onSave }) => {
  const [title, setTitle] = useState(initial?.title ?? "");
  const [kind, setKind] = useState<DocKind>(initial?.kind ?? "policy");
  const [url, setUrl] = useState(initial?.url ?? "");
  const [body, setBody] = useState(initial?.body ?? "");
  const [needsSignature, setNeedsSignature] = useState(
    initial?.needsSignature ?? true,
  );
  const [pack, setPack] = useState(initial?.forNewStarters ?? true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const urlOk = !url.trim() || /^https?:\/\/\S+$/.test(url.trim());
  const ok = title.trim().length > 1 && !!(body.trim() || url.trim()) && urlOk;
  const save = async () => {
    if (!ok) return;
    setBusy(true);
    try {
      await onSave({
        title: title.trim().slice(0, 160),
        kind,
        ...(url.trim() && { url: url.trim() }),
        ...(body.trim() && { body: body.trim().slice(0, 50000) }),
        needsSignature,
        forNewStarters: pack,
      });
    } catch {
      setError("Couldn’t save it. Try again.");
      setBusy(false);
    }
  };
  return (
    <div
      className="fixed inset-0 z-50 bg-slate-900/40 grid place-items-center p-4"
      onClick={onClose}
    >
      <div
        className="w-full max-w-xl max-h-[90vh] overflow-y-auto bg-white rounded-2xl shadow-xl p-6 space-y-4"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between">
          <h2 className="text-lg font-bold text-slate-900">
            {initial ? "Edit document" : "Add a document"}
          </h2>
          <button
            onClick={onClose}
            aria-label="Close"
            className="p-1.5 rounded-lg text-slate-400 hover:bg-slate-100"
          >
            <X className="w-5 h-5" />
          </button>
        </div>
        <div className="grid grid-cols-[1fr_auto] gap-2">
          <input
            autoFocus
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="Title, e.g. Employee handbook"
            className="px-3 py-2 rounded-xl border border-slate-200 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500"
          />
          <select
            value={kind}
            onChange={(e) => setKind(e.target.value as DocKind)}
            aria-label="Type"
            className="px-2 py-2 rounded-xl border border-slate-200 text-sm"
          >
            {(Object.keys(DOC_KINDS) as DocKind[]).map((k) => (
              <option key={k} value={k}>
                {DOC_KINDS[k].label}
              </option>
            ))}
          </select>
        </div>
        <label className="block">
          <span className="text-xs font-semibold text-slate-600">
            Link to the file (Google Drive, Dropbox, your intranet)
          </span>
          <input
            value={url}
            onChange={(e) => setUrl(e.target.value)}
            placeholder="https://…"
            className={`mt-1 w-full px-3 py-2 rounded-xl border text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500 ${urlOk ? "border-slate-200" : "border-rose-300"}`}
          />
        </label>
        <label className="block">
          <span className="text-xs font-semibold text-slate-600">
            Or the text itself
          </span>
          <textarea
            value={body}
            onChange={(e) => setBody(e.target.value)}
            rows={8}
            placeholder="Paste the policy, terms or instructions here"
            className="mt-1 w-full px-3 py-2 rounded-xl border border-slate-200 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500"
          />
        </label>
        <div className="space-y-2">
          <label className="flex items-center gap-2 text-sm text-slate-700">
            <input
              type="checkbox"
              checked={needsSignature}
              onChange={(e) => setNeedsSignature(e.target.checked)}
            />
            They sign it by typing their name (untick to only confirm they've
            read it)
          </label>
          <label className="flex items-center gap-2 text-sm text-slate-700">
            <input
              type="checkbox"
              checked={pack}
              onChange={(e) => setPack(e.target.checked)}
            />
            Part of the onboarding pack for new starters
          </label>
        </div>
        {error && <p className="text-xs text-rose-700">{error}</p>}
        <div className="flex justify-end gap-2">
          <button
            onClick={onClose}
            className="px-4 py-2 rounded-full border border-slate-300 text-sm font-semibold text-slate-700"
          >
            Cancel
          </button>
          <button
            onClick={save}
            disabled={!ok || busy}
            className="px-4 py-2 rounded-full bg-indigo-600 hover:bg-indigo-700 disabled:bg-slate-300 text-white text-sm font-semibold"
          >
            {initial ? "Save" : "Add document"}
          </button>
        </div>
      </div>
    </div>
  );
};

const SendDocsDialog: React.FC<{
  docs: CompanyDoc[];
  members: TeamMember[];
  nameOf: (m: TeamMember) => string;
  signs: DocSign[];
  initial: { docIds: string[]; memberIds: string[] };
  onClose: () => void;
  onSend: (
    docIds: string[],
    memberIds: string[],
    dueDate?: string,
  ) => Promise<void>;
}> = ({ docs, members, nameOf, signs, initial, onClose, onSend }) => {
  const [docIds, setDocIds] = useState<string[]>(
    initial.docIds.length
      ? initial.docIds
      : docs.filter((d) => d.forNewStarters).map((d) => d.id),
  );
  const [memberIds, setMemberIds] = useState<string[]>(initial.memberIds);
  const [due, setDue] = useState("");
  const [busy, setBusy] = useState(false);
  const toggle = (list: string[], set: (x: string[]) => void, id: string) =>
    set(list.includes(id) ? list.filter((x) => x !== id) : [...list, id]);
  const fresh = docIds.flatMap((d) =>
    memberIds.filter(
      (m) => !signs.some((x) => x.docId === d && x.memberId === m),
    ),
  ).length;
  return (
    <div
      className="fixed inset-0 z-50 bg-slate-900/40 grid place-items-center p-4"
      onClick={onClose}
    >
      <div
        className="w-full max-w-xl max-h-[90vh] overflow-y-auto bg-white rounded-2xl shadow-xl p-6 space-y-4"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between">
          <h2 className="text-lg font-bold text-slate-900">
            Send documents to sign
          </h2>
          <button
            onClick={onClose}
            aria-label="Close"
            className="p-1.5 rounded-lg text-slate-400 hover:bg-slate-100"
          >
            <X className="w-5 h-5" />
          </button>
        </div>
        <div>
          <p className="text-xs font-semibold text-slate-600 mb-1">Documents</p>
          <ul className="max-h-48 overflow-y-auto border border-slate-200 rounded-xl divide-y divide-slate-100">
            {docs.map((d) => (
              <li key={d.id}>
                <label className="flex items-center gap-2 px-3 py-2 text-sm cursor-pointer hover:bg-slate-50">
                  <input
                    type="checkbox"
                    checked={docIds.includes(d.id)}
                    onChange={() => toggle(docIds, setDocIds, d.id)}
                  />
                  <span className="flex-1 truncate">{d.title}</span>
                  <span
                    className={`px-1.5 py-px rounded-full border text-[10px] font-semibold ${DOC_KINDS[d.kind].tone}`}
                  >
                    {DOC_KINDS[d.kind].label}
                  </span>
                </label>
              </li>
            ))}
          </ul>
        </div>
        <div>
          <div className="flex items-center justify-between mb-1">
            <p className="text-xs font-semibold text-slate-600">People</p>
            {members.length > 0 && (
              <button
                onClick={() =>
                  setMemberIds(
                    memberIds.length === members.length
                      ? []
                      : members.map((m) => m.id),
                  )
                }
                className="text-[11px] font-semibold text-indigo-700"
              >
                {memberIds.length === members.length ? "None" : "Everyone"}
              </button>
            )}
          </div>
          {members.length === 0 ? (
            <p className="text-xs text-slate-500">
              No one has joined the team yet. Documents go to people once they
              join.
            </p>
          ) : (
            <ul className="max-h-48 overflow-y-auto border border-slate-200 rounded-xl divide-y divide-slate-100">
              {members.map((m) => (
                <li key={m.id}>
                  <label className="flex items-center gap-2 px-3 py-2 text-sm cursor-pointer hover:bg-slate-50">
                    <input
                      type="checkbox"
                      checked={memberIds.includes(m.id)}
                      onChange={() => toggle(memberIds, setMemberIds, m.id)}
                    />
                    <span className="flex-1 truncate">{nameOf(m)}</span>
                  </label>
                </li>
              ))}
            </ul>
          )}
        </div>
        <label className="block">
          <span className="text-xs font-semibold text-slate-600">
            Sign by (optional)
          </span>
          <input
            type="date"
            value={due}
            onChange={(e) => setDue(e.target.value)}
            className="mt-1 block px-3 py-2 rounded-xl border border-slate-200 text-sm"
          />
        </label>
        <div className="flex items-center justify-end gap-2">
          <span className="flex-1 text-[11px] text-slate-500">
            {fresh
              ? `${fresh} to send`
              : docIds.length && memberIds.length
                ? "They already have these"
                : ""}
          </span>
          <button
            onClick={onClose}
            className="px-4 py-2 rounded-full border border-slate-300 text-sm font-semibold text-slate-700"
          >
            Cancel
          </button>
          <button
            onClick={async () => {
              setBusy(true);
              await onSend(docIds, memberIds, due || undefined);
              setBusy(false);
            }}
            disabled={!fresh || busy}
            className="px-4 py-2 rounded-full bg-indigo-600 hover:bg-indigo-700 disabled:bg-slate-300 text-white text-sm font-semibold"
          >
            Send
          </button>
        </div>
      </div>
    </div>
  );
};

// Upskilling one person: where they're weakest, the library courses that cover it, and other ways to help them grow
const UpskillDialog: React.FC<{
  name: string;
  work: Assignment[];
  proven: { skillName: string; score: number }[];
  tests: AssessmentTest[];
  docsLeft: number;
  onClose: () => void;
  onSendCourse: (
    course: Course,
    test: AssessmentTest,
    dueDate?: string,
  ) => void;
  onSendTest: () => void;
  onSendDocs: () => void;
  onCustom?: () => void;
}> = ({
  name,
  work,
  proven,
  tests,
  docsLeft,
  onClose,
  onSendCourse,
  onSendTest,
  onSendDocs,
  onCustom,
}) => {
  const [due, setDue] = useState("");
  const testOf = (id: string) => tests.find((t) => t.id === id);
  const first = name.split(" ")[0];
  // Weak spots: skills from tests they scored under 75 in, and Corprax scores under 75
  const weak = useMemo(() => {
    const out = new Map<string, number>();
    for (const a of work)
      if (a.completedAt && (a.score ?? 0) < 75)
        for (const sk of testOf(a.testId)?.skillsTested ?? [])
          out.set(sk, Math.min(out.get(sk) ?? 100, a.score ?? 0));
    for (const v of proven)
      if (v.score < 75)
        out.set(v.skillName, Math.min(out.get(v.skillName) ?? 100, v.score));
    return [...out.entries()].sort((a, b) => a[1] - b[1]);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [work, proven, tests]);
  const strong = proven
    .filter((v) => v.score >= 75)
    .map((v) => v.skillName.toLowerCase());
  const sentCourses = new Set(work.map((a) => a.courseId).filter(Boolean));
  const words = (s: string) =>
    s
      .toLowerCase()
      .split(/[^a-z0-9+#]+/)
      .filter((w) => w.length > 2);
  const courses = useMemo(() => {
    const weakWords = new Set(weak.flatMap(([k]) => words(k)));
    return COURSES.filter(
      (c) => c.audiences.includes("employees") && !sentCourses.has(c.id),
    )
      .map((c) => {
        const test = [...c.testIds].reverse().map(testOf).find(Boolean);
        const hits = c.skills.filter((sk) =>
          words(sk).some((w) => weakWords.has(w)),
        );
        // Fewer points for what they've already proven
        const known = c.skills.filter((sk) =>
          strong.some((x) => x.includes(sk.toLowerCase())),
        ).length;
        return {
          c,
          test,
          hits,
          rank: hits.length * 10 - known + (c.level === "Beginner" ? 1 : 0),
        };
      })
      .filter((x): x is typeof x & { test: AssessmentTest } => !!x.test)
      .sort((a, b) => b.rank - a.rank)
      .slice(0, 4);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [weak, tests, work]);
  return (
    <div
      className="fixed inset-0 z-50 bg-slate-900/50 grid place-items-center p-4"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label={`Upskill ${name}`}
        className="w-full max-w-2xl max-h-[90vh] bg-white rounded-2xl shadow-2xl flex flex-col"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="px-6 py-4 border-b border-slate-100 flex items-start gap-3 bg-gradient-to-r from-indigo-50 to-violet-50 rounded-t-2xl">
          <span className="w-10 h-10 rounded-xl bg-white text-indigo-600 grid place-items-center shadow-xs">
            <TrendingUp className="w-5 h-5" />
          </span>
          <div className="flex-1 min-w-0">
            <h2 className="text-lg font-bold text-slate-900">Upskill {name}</h2>
            <p className="text-xs text-slate-600">
              Courses picked from {first}'s results, or send them something of
              your own.
            </p>
          </div>
          <button
            onClick={onClose}
            aria-label="Close"
            className="p-1.5 rounded-lg text-slate-400 hover:bg-white"
          >
            <X className="w-5 h-5" />
          </button>
        </div>
        <div className="px-6 py-4 overflow-y-auto space-y-5">
          <section>
            <h3 className="text-[11px] font-bold uppercase tracking-wider text-slate-500 mb-2">
              Where {first} could grow
            </h3>
            {weak.length === 0 ? (
              <p className="text-xs text-slate-500">
                No weak spots in their results yet. Send a test to find out
                where they stand.
              </p>
            ) : (
              <div className="flex flex-wrap gap-1.5">
                {weak.slice(0, 8).map(([k, sc]) => (
                  <span
                    key={k}
                    className="px-2 py-0.5 rounded-full border border-amber-200 bg-amber-50 text-[11px] font-semibold text-amber-800"
                  >
                    {k} <span className="font-mono font-normal">{sc}</span>
                  </span>
                ))}
              </div>
            )}
          </section>
          <section>
            <div className="flex items-center justify-between mb-2">
              <h3 className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
                {weak.length
                  ? "Recommended courses"
                  : "Courses from the library"}
              </h3>
              <label className="flex items-center gap-1.5 text-[11px] text-slate-500">
                Due
                <input
                  type="date"
                  value={due}
                  onChange={(e) => setDue(e.target.value)}
                  className="px-2 py-1 rounded-lg border border-slate-200 text-xs"
                />
              </label>
            </div>
            {courses.length === 0 ? (
              <p className="text-xs text-slate-500">
                They've been sent every course in the library.
              </p>
            ) : (
              <ul className="space-y-2">
                {courses.map(({ c, test, hits }) => (
                  <li
                    key={c.id}
                    className="p-3 rounded-xl border border-slate-200 flex items-center gap-3"
                  >
                    <span className="w-9 h-9 rounded-lg bg-emerald-50 text-emerald-600 grid place-items-center shrink-0">
                      <GraduationCap className="w-4 h-4" />
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block text-sm font-semibold text-slate-900 truncate">
                        {c.title}
                      </span>
                      <span className="block text-[11px] text-slate-500 truncate">
                        {c.level} · {c.weeks} weeks · ends in {test.title}
                      </span>
                      {hits.length > 0 && (
                        <span className="block text-[11px] font-semibold text-emerald-700 truncate">
                          Covers {hits.slice(0, 3).join(", ")}
                        </span>
                      )}
                    </span>
                    <button
                      onClick={() => onSendCourse(c, test, due || undefined)}
                      className="px-3 py-1.5 rounded-full bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-semibold whitespace-nowrap"
                    >
                      Send course
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </section>
          <section className="grid sm:grid-cols-3 gap-2">
            <button
              onClick={onSendTest}
              className="p-3 rounded-xl border border-slate-200 hover:border-indigo-300 hover:bg-indigo-50/40 text-left"
            >
              <ClipboardCheck className="w-4 h-4 text-indigo-600" />
              <span className="block mt-1 text-sm font-semibold text-slate-900">
                Send a test
              </span>
              <span className="block text-[11px] text-slate-500">
                Or your own training
              </span>
            </button>
            {onCustom && (
              <button
                onClick={onCustom}
                className="p-3 rounded-xl border border-slate-200 hover:border-indigo-300 hover:bg-indigo-50/40 text-left"
              >
                <Sparkles className="w-4 h-4 text-violet-600" />
                <span className="block mt-1 text-sm font-semibold text-slate-900">
                  Made-to-order training
                </span>
                <span className="block text-[11px] text-slate-500">
                  Describe what they need
                </span>
              </button>
            )}
            <button
              onClick={onSendDocs}
              disabled={!docsLeft}
              className="p-3 rounded-xl border border-slate-200 hover:border-indigo-300 hover:bg-indigo-50/40 disabled:opacity-50 disabled:hover:bg-white text-left"
            >
              <FileSignature className="w-4 h-4 text-amber-600" />
              <span className="block mt-1 text-sm font-semibold text-slate-900">
                Send documents
              </span>
              <span className="block text-[11px] text-slate-500">
                {docsLeft ? `${docsLeft} not sent yet` : "They have them all"}
              </span>
            </button>
          </section>
        </div>
      </div>
    </div>
  );
};
