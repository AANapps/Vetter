// The Company Map's look: one colour per entity class, one line style per relationship, one icon per kind.
// Light and restrained: muted category colours on white, grey links told apart by line style first and colour second.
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
  org: '#475569',
  human: '#2f5fb3',
  agent: '#6d4bb8',
  process: '#a1620d',
  system: '#1f7a6d',
  info: '#a23d6b',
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
  reporting: { colour: '#94a3b8', width: 1.25 },
  task: { colour: '#c08a3e', width: 1.25 },
  control: { colour: '#475569', width: 1.5 },
  data: { colour: '#3b82a6', dash: '5 4', width: 1.25 },
  access: { colour: '#4f9488', dash: '2 3', width: 1.25 },
  assignment: { colour: '#b6bfcc', dash: '4 4', width: 1 },
};

export const VERIFICATION_COLOURS: Record<Verification, string> = {
  confirmed: '#15803d',
  inferred: '#b45309',
  unverified: '#64748b',
  outdated: '#b91c1c',
};

export const STATUS_COLOURS: Record<NodeStatus, string> = {
  active: '#15803d',
  pilot: '#1d4ed8',
  planned: '#64748b',
  degraded: '#b45309',
  vacant: '#b91c1c',
  retired: '#64748b',
};

export const CONNECTION_COLOURS: Record<ConnectionState, string> = {
  'not-configured': '#94a3b8',
  disconnected: '#64748b',
  pending: '#b45309',
  connected: '#15803d',
  failed: '#b91c1c',
};

export const initials = (name: string) =>
  name
    .split(/\s+/)
    .map((w) => w[0])
    .filter(Boolean)
    .slice(0, 2)
    .join('')
    .toUpperCase();
