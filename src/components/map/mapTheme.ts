// The Company Map's look: one colour per entity class, one line style per relationship, one icon per kind.
// Light and restrained: muted category colours, grey links told apart by line style first and colour second. Every
// colour is a CSS variable (.corprax-map in src/index.css) with a light and a dark value, so the map follows the
// site's light/dark mode. tint() mixes a colour with transparency, since a variable can't take a hex alpha suffix.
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
  KanbanSquare,
  Rows3,
} from 'lucide-react';
import type { ComponentType, CSSProperties } from 'react';
import type { ConnectionState, EdgeKind, EntityClass, NodeKind, NodeStatus, Verification } from '../../lib/companyModel';

export const CLASS_COLOURS: Record<EntityClass, string> = {
  org: 'var(--map-org)',
  human: 'var(--map-human)',
  agent: 'var(--map-agent)',
  process: 'var(--map-process)',
  system: 'var(--map-system)',
  info: 'var(--map-info)',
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
  board: KanbanSquare,
  group: Rows3,
};

export const EDGE_STYLES: Record<EdgeKind, { colour: string; dash?: string; width: number }> = {
  reporting: { colour: 'var(--map-e-reporting)', width: 1.25 },
  task: { colour: 'var(--map-e-task)', width: 1.25 },
  control: { colour: 'var(--map-e-control)', width: 1.5 },
  data: { colour: 'var(--map-e-data)', dash: '5 4', width: 1.25 },
  access: { colour: 'var(--map-e-access)', dash: '2 3', width: 1.25 },
  assignment: { colour: 'var(--map-e-assignment)', dash: '4 4', width: 1 },
};

export const tint = (colour: string, percent: number) => `color-mix(in srgb, ${colour} ${percent}%, transparent)`;
// Neutral greys for chips that aren't a category
export const NEUTRAL = 'var(--map-neutral)';

export const VERIFICATION_COLOURS: Record<Verification, string> = {
  confirmed: 'var(--map-v-confirmed)',
  inferred: 'var(--map-v-inferred)',
  unverified: 'var(--map-v-unverified)',
  outdated: 'var(--map-v-outdated)',
};

export const STATUS_COLOURS: Record<NodeStatus, string> = {
  active: 'var(--map-s-active)',
  pilot: 'var(--map-s-pilot)',
  planned: 'var(--map-s-planned)',
  degraded: 'var(--map-s-degraded)',
  vacant: 'var(--map-s-vacant)',
  retired: 'var(--map-s-retired)',
};

export const CONNECTION_COLOURS: Record<ConnectionState, string> = {
  'not-configured': 'var(--map-c-not-configured)',
  disconnected: 'var(--map-c-disconnected)',
  pending: 'var(--map-c-pending)',
  connected: 'var(--map-c-connected)',
  failed: 'var(--map-c-failed)',
};

export const initials = (name: string) =>
  name
    .split(/\s+/)
    .map((w) => w[0])
    .filter(Boolean)
    .slice(0, 2)
    .join('')
    .toUpperCase();
