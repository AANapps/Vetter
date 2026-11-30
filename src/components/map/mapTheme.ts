// The Company Map's look: one colour per entity class, one line style per relationship, one icon per kind.
// The map is always dark, whatever the site theme, so these are fixed values.
import {
  AppWindow,
  Bot,
  Braces,
  Building2,
  Cable,
  Database,
  FileText,
  Gauge,
  GitBranch,
  Globe,
  IdCard,
  Layers,
  ListChecks,
  Stamp,
  User,
  Users,
  Workflow,
  Zap,
} from 'lucide-react';
import type { ComponentType, CSSProperties } from 'react';
import type { ConnectionState, EdgeKind, EntityClass, NodeKind, NodeStatus, Verification } from '../../lib/companyModel';

export const CLASS_COLOURS: Record<EntityClass, string> = {
  org: '#94a3b8',
  human: '#60a5fa',
  agent: '#c084fc',
  process: '#f5b84a',
  system: '#34d399',
  info: '#f472b6',
};

export const KIND_ICONS: Record<NodeKind, ComponentType<{ className?: string; style?: CSSProperties }>> = {
  company: Building2,
  department: Layers,
  team: Users,
  employee: User,
  role: IdCard,
  agent: Bot,
  workflow: Workflow,
  task: ListChecks,
  decision: GitBranch,
  approval: Stamp,
  event: Zap,
  application: AppWindow,
  database: Database,
  api: Braces,
  integration: Cable,
  external: Globe,
  document: FileText,
  kpi: Gauge,
};

export const EDGE_STYLES: Record<EdgeKind, { colour: string; dash?: string; width: number }> = {
  reporting: { colour: '#64748b', width: 1.25 },
  task: { colour: '#f97316', width: 1.5 },
  control: { colour: '#e2e8f0', width: 1.75 },
  data: { colour: '#22d3ee', dash: '6 4', width: 1.5 },
  access: { colour: '#34d399', dash: '2 4', width: 1.25 },
  assignment: { colour: '#94a3b8', dash: '5 5', width: 1 },
};

export const VERIFICATION_COLOURS: Record<Verification, string> = {
  confirmed: '#34d399',
  inferred: '#fbbf24',
  unverified: '#94a3b8',
  outdated: '#f87171',
};

export const STATUS_COLOURS: Record<NodeStatus, string> = {
  active: '#34d399',
  pilot: '#38bdf8',
  planned: '#94a3b8',
  degraded: '#fbbf24',
  vacant: '#f87171',
  retired: '#64748b',
};

export const CONNECTION_COLOURS: Record<ConnectionState, string> = {
  'not-configured': '#64748b',
  disconnected: '#94a3b8',
  pending: '#fbbf24',
  connected: '#34d399',
  failed: '#f87171',
};

export const initials = (name: string) =>
  name
    .split(/\s+/)
    .map((w) => w[0])
    .filter(Boolean)
    .slice(0, 2)
    .join('')
    .toUpperCase();
