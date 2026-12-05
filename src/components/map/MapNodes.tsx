// The Company Map's node shapes: a round node per item, coloured by class, its name under it (2026-12-05).
import React, { createContext, memo, useContext } from 'react';
import { BaseEdge, Handle, Position, getSmoothStepPath, type EdgeProps, type NodeProps } from '@xyflow/react';
import { CONNECTION_LABELS, NODE_KINDS, VERIFICATION_LABELS, type CompanyNode } from '../../lib/companyModel';
import { circleOf, type Direction } from '../../lib/companyMapLayout';
import { AlertDot } from './Popup';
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
// Left to right, the links meet the circle's middle; top to bottom, its top and the bottom of the name
const Handles: React.FC<{ direction: Direction; editing?: boolean; circle: number }> = ({ direction, editing, circle }) => (
  <>
    <Handle type="target" position={direction === 'LR' ? Position.Left : Position.Top} style={direction === 'LR' ? { top: circle / 2, left: 70 - circle / 2 } : undefined} className={editing ? shown : hidden} isConnectable={!!editing} />
    <Handle type="source" position={direction === 'LR' ? Position.Right : Position.Bottom} style={direction === 'LR' ? { top: circle / 2, right: 70 - circle / 2 } : undefined} className={editing ? shown : hidden} isConnectable={!!editing} />
  </>
);

// Workflows and agents that can't work, with the tools that aren't connected (src/lib/flowHealth.ts)
export const BrokenContext = createContext<Map<string, string[]>>(new Map());

// Small marks in the corner: anything that can't work, anything not confirmed, and anything not simply running
const Marks: React.FC<{ n: CompanyNode }> = ({ n }) => {
  const missing = useContext(BrokenContext).get(n.id);
  return (
  <div className="absolute -top-2 left-[70%] flex gap-1 pointer-events-none whitespace-nowrap">
    {missing && (
      <span className="pointer-events-auto">
        <AlertDot size={15} title={NODE_KINDS[n.kind].cls === 'system' ? `${n.name} isn’t connected. Connect it under Connections.` : `${missing.join(', ')} ${missing.length === 1 ? 'isn’t' : 'aren’t'} connected, so this can’t run`} />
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

// Every item is a round node, coloured by what it is (team, person, AI agent, step, app, document), with its name
// under it: the same look as the automation and agent builders (user, 2026-12-05)
export const EntityNode = memo(({ data, selected }: NodeProps & { data: EntityNodeData }) => {
  const n = data.entity;
  const cls = NODE_KINDS[n.kind].cls;
  const colour = CLASS_COLOURS[cls];
  const Icon = KIND_ICONS[n.kind];
  const size = circleOf(n.kind);
  const kindLabel = n.kind === 'employee' ? n.metadata.Title ?? 'Person' : n.kind === 'role' ? 'Job role' : n.kind === 'event' ? 'Trigger' : n.kind === 'decision' ? 'If / split' : NODE_KINDS[n.kind].label;
  return (
    <div className="relative flex flex-col items-center" style={{ width: data.width, height: data.height, opacity: data.dim ? 0.25 : 1, transition: 'opacity 150ms' }}>
      <Handles direction={data.direction} editing={data.editing} circle={size} />
      <div className="relative shrink-0">
        <div
          className="rounded-full grid place-items-center text-white"
          style={{
            width: size,
            height: size,
            background: colour,
            boxShadow: selected ? `0 0 0 5px ${tint(colour, 30)}` : data.focus ? `0 0 0 4px ${tint(colour, 18)}` : '0 1px 2px rgba(15,23,42,.15)',
            transition: 'box-shadow 150ms',
          }}
        >
          {n.kind === 'employee' ? <span className="text-[14px] font-semibold">{initials(n.name)}</span> : <Icon className={size > 56 ? 'w-7 h-7' : 'w-6 h-6'} />}
        </div>
        {cls === 'agent' && n.agent && <span className="absolute bottom-0 right-0 w-3 h-3 rounded-full border-2 border-white" style={{ background: CONNECTION_COLOURS[n.agent.connection] }} title={CONNECTION_LABELS[n.agent.connection]} />}
        <Marks n={n} />
      </div>
      <div className="mt-1 max-w-full px-1 py-0.5 rounded text-center leading-tight" style={{ background: 'color-mix(in srgb, var(--map-canvas) 88%, transparent)' }}>
        <div className="text-[12px] font-semibold text-slate-900 line-clamp-2">{n.name}</div>
        <div className="mt-0.5 text-[10.5px] text-slate-500 truncate">{kindLabel}</div>
      </div>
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
