// The Company Map's node shapes. People are round, AI agents have a violet double outline and an "AI" tag, systems are
// square-cornered with a green edge, process steps are amber (decisions get a diamond), documents and KPIs pink.
import React, { memo } from 'react';
import { Handle, Position, type NodeProps } from '@xyflow/react';
import { CONNECTION_LABELS, NODE_KINDS, VERIFICATION_LABELS, type CompanyNode } from '../../lib/companyModel';
import type { Direction } from '../../lib/companyMapLayout';
import { CLASS_COLOURS, CONNECTION_COLOURS, KIND_ICONS, STATUS_COLOURS, VERIFICATION_COLOURS, initials } from './mapTheme';

export interface EntityNodeData extends Record<string, unknown> {
  entity: CompanyNode;
  direction: Direction;
  dim: boolean;
  focus: boolean;
  // Edit mode: handles show, to drag a link from one item to another
  editing?: boolean;
  width: number;
  height: number;
}

export interface GroupNodeData extends Record<string, unknown> {
  label: string;
  colour: string;
  dim: boolean;
}

const hidden = '!opacity-0 !w-1 !h-1 !min-w-0 !min-h-0 !border-0';
const shown = '!w-2.5 !h-2.5 !bg-cyan-300 !border-2 !border-[#0a0d14] hover:!scale-150 transition-transform';
const Handles: React.FC<{ direction: Direction; editing?: boolean }> = ({ direction, editing }) => (
  <>
    <Handle type="target" position={direction === 'LR' ? Position.Left : Position.Top} className={editing ? shown : hidden} isConnectable={!!editing} />
    <Handle type="source" position={direction === 'LR' ? Position.Right : Position.Bottom} className={editing ? shown : hidden} isConnectable={!!editing} />
  </>
);

// Small marks in the corner: anything not confirmed, and anything not simply running
const Marks: React.FC<{ n: CompanyNode }> = ({ n }) => (
  <div className="absolute -top-2 right-2 flex gap-1 pointer-events-none">
    {n.status !== 'active' && (
      <span className="px-1.5 py-px rounded text-[9px] font-semibold uppercase tracking-wide bg-[#0b0f17] border" style={{ color: STATUS_COLOURS[n.status], borderColor: `${STATUS_COLOURS[n.status]}55` }}>
        {n.status}
      </span>
    )}
    {n.verification !== 'confirmed' && (
      <span
        className="px-1.5 py-px rounded text-[9px] font-semibold uppercase tracking-wide bg-[#0b0f17] border"
        style={{ color: VERIFICATION_COLOURS[n.verification], borderColor: `${VERIFICATION_COLOURS[n.verification]}55` }}
        title={VERIFICATION_LABELS[n.verification]}
      >
        {VERIFICATION_LABELS[n.verification]}
      </span>
    )}
  </div>
);

export const EntityNode = memo(({ data, selected }: NodeProps & { data: EntityNodeData }) => {
  const n = data.entity;
  const cls = NODE_KINDS[n.kind].cls;
  const colour = CLASS_COLOURS[cls];
  const Icon = KIND_ICONS[n.kind];
  const ring = selected ? `0 0 0 2px ${colour}, 0 0 0 5px ${colour}33` : data.focus ? `0 0 0 1px ${colour}aa` : undefined;
  const base: React.CSSProperties = {
    width: data.width,
    height: data.height,
    opacity: data.dim ? 0.18 : 1,
    boxShadow: ring,
    transition: 'opacity 150ms, box-shadow 150ms',
  };
  const subtitle =
    n.kind === 'employee'
      ? n.metadata.Title ?? 'Employee'
      : n.kind === 'agent' && n.agent
        ? `${n.agent.provider} · ${n.agent.version}`
        : NODE_KINDS[n.kind].label;

  // People and roles: rounded pills; a person gets their initials
  if (cls === 'human') {
    return (
      <div className="relative flex items-center gap-2.5 pl-1.5 pr-3 rounded-full border bg-[#121826] text-left" style={{ ...base, borderColor: `${colour}55`, borderStyle: n.kind === 'role' ? 'dashed' : 'solid' }}>
        <Handles direction={data.direction} editing={data.editing} />
        <div className="shrink-0 w-9 h-9 rounded-full grid place-items-center text-[11px] font-semibold" style={{ background: `${colour}22`, color: colour }}>
          {n.kind === 'employee' ? initials(n.name) : <Icon className="w-4 h-4" />}
        </div>
        <div className="min-w-0">
          <div className="text-[12px] font-medium text-slate-100 truncate leading-tight">{n.name}</div>
          <div className="text-[10.5px] text-slate-400 truncate leading-tight mt-0.5">{subtitle}</div>
        </div>
        <Marks n={n} />
      </div>
    );
  }

  // Events: a small rounded start marker
  if (n.kind === 'event') {
    return (
      <div className="relative flex items-center gap-2 px-3 rounded-full border bg-[#1a1608]" style={{ ...base, borderColor: `${colour}88` }}>
        <Handles direction={data.direction} editing={data.editing} />
        <Icon className="w-3.5 h-3.5 shrink-0" style={{ color: colour }} />
        <div className="text-[11.5px] font-medium text-slate-100 truncate">{n.name}</div>
        <Marks n={n} />
      </div>
    );
  }

  const isSystem = cls === 'system';
  const isAgent = cls === 'agent';
  const radius = isSystem ? 'rounded-[3px]' : n.kind === 'company' || n.kind === 'department' ? 'rounded-md' : 'rounded-lg';
  return (
    <div
      className={`relative flex items-center gap-2.5 pl-2.5 pr-3 border bg-[#121826] ${radius}`}
      style={{
        ...base,
        borderColor: isAgent ? `${colour}aa` : `${colour}44`,
        outline: isAgent ? `1px solid ${colour}33` : undefined,
        outlineOffset: isAgent ? 3 : undefined,
        background: n.kind === 'company' ? '#182033' : n.kind === 'workflow' ? '#1c1a12' : undefined,
      }}
    >
      <Handles direction={data.direction} editing={data.editing} />
      {(isSystem || cls === 'info') && <span className="absolute left-0 top-1.5 bottom-1.5 w-[3px] rounded-r" style={{ background: colour }} />}
      <div
        className={`shrink-0 w-8 h-8 grid place-items-center ${n.kind === 'decision' ? 'rotate-45 rounded-[4px] w-6 h-6 mx-1' : 'rounded-md'}`}
        style={{ background: `${colour}1f`, color: colour, border: n.kind === 'decision' ? `1px solid ${colour}88` : undefined }}
      >
        <Icon className={`w-4 h-4 ${n.kind === 'decision' ? '-rotate-45 w-3.5 h-3.5' : ''}`} />
      </div>
      <div className="min-w-0 flex-1">
        <div className="flex items-center gap-1.5">
          <div className={`truncate leading-tight text-slate-100 ${n.kind === 'company' || n.kind === 'department' || n.kind === 'workflow' ? 'text-[13px] font-semibold' : 'text-[12px] font-medium'}`}>{n.name}</div>
          {isAgent && <span className="shrink-0 px-1 rounded text-[9px] font-bold tracking-wide" style={{ background: `${colour}33`, color: colour }}>AI</span>}
        </div>
        <div className="flex items-center gap-1.5 mt-0.5 text-[10.5px] text-slate-400 leading-tight min-w-0">
          {isAgent && n.agent && <span className="shrink-0 w-1.5 h-1.5 rounded-full" style={{ background: CONNECTION_COLOURS[n.agent.connection] }} title={CONNECTION_LABELS[n.agent.connection]} />}
          <span className="truncate">{subtitle}</span>
        </div>
      </div>
      <Marks n={n} />
    </div>
  );
});
EntityNode.displayName = 'EntityNode';

// A department's or workflow's box behind its members
export const GroupNode = memo(({ data }: NodeProps & { data: GroupNodeData }) => (
  <div className="w-full h-full rounded-xl border border-dashed" style={{ borderColor: `${data.colour}40`, background: `${data.colour}08`, opacity: data.dim ? 0.35 : 1 }}>
    <div className="px-3 pt-1.5 text-[10.5px] font-semibold uppercase tracking-wider" style={{ color: `${data.colour}cc` }}>
      {data.label}
    </div>
  </div>
));
GroupNode.displayName = 'GroupNode';

export const NODE_TYPES = { entity: EntityNode, cluster: GroupNode };
