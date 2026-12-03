// The Company Map's node shapes. People are round, AI agents have a violet double outline and an "AI" tag, systems are
// square-cornered with a green edge, process steps are amber (decisions get a diamond), documents and KPIs pink.
import React, { createContext, memo, useContext } from 'react';
import { BaseEdge, Handle, Position, getSmoothStepPath, type EdgeProps, type NodeProps } from '@xyflow/react';
import { CONNECTION_LABELS, NODE_KINDS, VERIFICATION_LABELS, type CompanyNode } from '../../lib/companyModel';
import type { Direction } from '../../lib/companyMapLayout';
import { CLASS_COLOURS, CONNECTION_COLOURS, KIND_ICONS, STATUS_COLOURS, VERIFICATION_COLOURS, initials, tint } from './mapTheme';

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
const shown = '!w-2.5 !h-2.5 !bg-white !border-2 !border-slate-500 hover:!bg-slate-700 transition-colors';
const Handles: React.FC<{ direction: Direction; editing?: boolean }> = ({ direction, editing }) => (
  <>
    <Handle type="target" position={direction === 'LR' ? Position.Left : Position.Top} className={editing ? shown : hidden} isConnectable={!!editing} />
    <Handle type="source" position={direction === 'LR' ? Position.Right : Position.Bottom} className={editing ? shown : hidden} isConnectable={!!editing} />
  </>
);

// Workflows and agents that can't work, with the tools that aren't connected (src/lib/flowHealth.ts)
export const BrokenContext = createContext<Map<string, string[]>>(new Map());

// Small marks in the corner: anything that can't work, anything not confirmed, and anything not simply running
const Marks: React.FC<{ n: CompanyNode }> = ({ n }) => {
  const missing = useContext(BrokenContext).get(n.id);
  return (
  <div className="absolute -top-2 right-2 flex gap-1 pointer-events-none">
    {missing && (
      <span className="pointer-events-auto inline-flex items-center gap-1 px-1 rounded-sm font-mono text-[9px] uppercase tracking-wide border border-rose-300 bg-rose-50 text-rose-700" title={`Not working: ${missing.join(', ')} ${missing.length === 1 ? 'isn’t' : 'aren’t'} connected`}>
        <span className="w-1.5 h-1.5 rounded-full bg-rose-500" /> Not working
      </span>
    )}
    {n.status !== 'active' && (
      <span className="px-1 rounded-sm font-mono text-[9px] uppercase tracking-wide border" style={{ background: 'var(--map-card)', color: STATUS_COLOURS[n.status], borderColor: tint(STATUS_COLOURS[n.status], 40) }}>
        {n.status}
      </span>
    )}
    {n.verification !== 'confirmed' && (
      <span
        className="px-1 rounded-sm font-mono text-[9px] uppercase tracking-wide border"
        style={{ background: 'var(--map-card)', color: VERIFICATION_COLOURS[n.verification], borderColor: tint(VERIFICATION_COLOURS[n.verification], 40) }}
        title={VERIFICATION_LABELS[n.verification]}
      >
        {VERIFICATION_LABELS[n.verification]}
      </span>
    )}
  </div>
  );
};

// One card for everything: white, a thin border, a coloured edge for the category, the type in small monospace.
// People show initials, AI agents an "AI" tag and their connection state, decisions a diamond.
export const EntityNode = memo(({ data, selected }: NodeProps & { data: EntityNodeData }) => {
  const n = data.entity;
  const cls = NODE_KINDS[n.kind].cls;
  const colour = CLASS_COLOURS[cls];
  const Icon = KIND_ICONS[n.kind];
  const heading = n.kind === 'company' || n.kind === 'department' || n.kind === 'workflow';
  const kindLabel =
    n.kind === 'employee' ? n.metadata.Title ?? 'Employee' : n.kind === 'agent' && n.agent ? `${n.agent.provider || 'Agent'} · ${n.agent.version}` : NODE_KINDS[n.kind].label;
  return (
    <div
      className="relative flex items-center gap-2.5 pl-3 pr-3 rounded-[5px] border"
      style={{
        width: data.width,
        height: data.height,
        background: heading ? 'var(--map-card-heading)' : 'var(--map-card)',
        opacity: data.dim ? 0.28 : 1,
        borderColor: selected ? colour : data.focus ? 'var(--map-card-focus)' : 'var(--map-card-border)',
        borderStyle: n.kind === 'role' ? 'dashed' : 'solid',
        boxShadow: selected ? `0 0 0 3px ${colour}26` : 'var(--map-card-shadow)',
        transition: 'opacity 150ms, box-shadow 150ms, border-color 150ms',
      }}
    >
      <Handles direction={data.direction} editing={data.editing} />
      <span className="absolute left-0 top-0 bottom-0 w-[3px] rounded-l-[5px]" style={{ background: colour }} />
      {n.kind === 'employee' ? (
        <div className="shrink-0 w-7 h-7 rounded-full grid place-items-center text-[10.5px] font-semibold" style={{ background: tint(colour, 8), color: colour }}>
          {initials(n.name)}
        </div>
      ) : (
        <div className={`shrink-0 grid place-items-center ${n.kind === 'decision' ? 'w-5 h-5 mx-1 rotate-45 rounded-[3px] border' : 'w-7 h-7 rounded'}`} style={{ background: tint(colour, 7), color: colour, borderColor: tint(colour, 33) }}>
          <Icon className={n.kind === 'decision' ? 'w-3 h-3 -rotate-45' : 'w-3.5 h-3.5'} />
        </div>
      )}
      <div className="min-w-0 flex-1">
        <div className="flex items-center gap-1.5">
          <div className={`truncate leading-tight text-slate-900 ${heading ? 'text-[12.5px] font-semibold' : 'text-[12px] font-medium'}`}>{n.name}</div>
          {cls === 'agent' && (
            <span className="shrink-0 px-1 rounded-sm font-mono text-[9px] font-semibold" style={{ background: tint(colour, 8), color: colour }}>
              AI
            </span>
          )}
        </div>
        <div className="flex items-center gap-1.5 mt-1 min-w-0 font-mono text-[9.5px] uppercase tracking-wide text-slate-500 leading-none">
          {cls === 'agent' && n.agent && <span className="shrink-0 w-1.5 h-1.5 rounded-full" style={{ background: CONNECTION_COLOURS[n.agent.connection] }} title={CONNECTION_LABELS[n.agent.connection]} />}
          <span className="truncate">{kindLabel}</span>
        </div>
      </div>
      <Marks n={n} />
    </div>
  );
});
EntityNode.displayName = 'EntityNode';

// A department's or workflow's box behind its members
export const GroupNode = memo(({ data }: NodeProps & { data: GroupNodeData }) => (
  <div className="w-full h-full rounded-md border border-dashed border-slate-300" style={{ opacity: data.dim ? 0.4 : 1 }}>
    <div className="px-3 pt-1.5 font-mono text-[10px] uppercase tracking-wider text-slate-500">{data.label}</div>
  </div>
));
GroupNode.displayName = 'GroupNode';

export const NODE_TYPES = { entity: EntityNode, cluster: GroupNode };

// A connection with work or data moving along it: the line, and dots travelling from the source to the target. Each
// edge starts at its own point in the cycle so the map doesn't pulse in step
export interface FlowEdgeData extends Record<string, unknown> {
  flow: boolean;
  colour: string;
}
const offset = (id: string) => [...id].reduce((n, c) => (n * 31 + c.charCodeAt(0)) % 997, 7) / 997;
export const FlowEdge = memo((p: EdgeProps & { data?: FlowEdgeData }) => {
  const [path, labelX, labelY] = getSmoothStepPath({ sourceX: p.sourceX, sourceY: p.sourceY, sourcePosition: p.sourcePosition, targetX: p.targetX, targetY: p.targetY, targetPosition: p.targetPosition, borderRadius: 8 });
  const len = Math.abs(p.targetX - p.sourceX) + Math.abs(p.targetY - p.sourceY);
  // About 140 px a second, so long and short hops move at the same pace
  const dur = Math.max(1.2, Math.min(6, len / 140));
  const begin = -offset(p.id) * dur;
  return (
    <>
      <BaseEdge
        id={p.id}
        path={path}
        markerEnd={p.markerEnd}
        style={p.style}
        label={p.label}
        labelX={labelX}
        labelY={labelY}
        labelStyle={p.labelStyle}
        labelShowBg={p.labelShowBg}
        labelBgStyle={p.labelBgStyle}
        labelBgPadding={p.labelBgPadding}
        labelBgBorderRadius={p.labelBgBorderRadius}
        interactionWidth={p.interactionWidth}
      />
      {p.data?.flow &&
        [0, 0.5].map((k) => (
          <circle key={k} r={3.4} fill={p.data!.colour} opacity={Number(p.style?.opacity ?? 1) < 0.5 ? 0.15 : 0.9} style={{ pointerEvents: 'none' }}>
            <animateMotion dur={`${dur}s`} begin={`${begin - k * dur}s`} repeatCount="indefinite" path={path} />
          </circle>
        ))}
    </>
  );
});
export const EDGE_TYPES = { flow: FlowEdge };
