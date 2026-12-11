// The Company Map's node shapes: a round node per item, coloured by class, its name under it (2026-12-05).
import React, { createContext, memo, useContext } from 'react';
import { BaseEdge, Handle, Position, getBezierPath, getSmoothStepPath, useInternalNode, type EdgeProps, type InternalNode, type NodeProps } from '@xyflow/react';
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
  <div className="w-full h-full rounded-xl border" style={{ opacity: data.dim ? 0.4 : 1, background: tint(data.colour, 6), borderColor: tint(data.colour, 30) }}>
    <div className="px-3 pt-2 text-[12px] font-semibold tracking-wide" style={{ color: data.colour }}>
      {data.label}
    </div>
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
// Where a line meets an item: on the side facing the other item (user, 2026-12-11), so lines never wrap round a node.
// Sideways, the circle's left or right edge at its middle; downwards, under the item's name; upwards, the circle's top
type Ends = { sx: number; sy: number; tx: number; ty: number; sp: Position; tp: Position };
function circleOf2(n: InternalNode) {
  const d = n.data as Partial<EntityNodeData>;
  const w = n.measured?.width ?? d.width ?? 140;
  const h = n.measured?.height ?? d.height ?? 96;
  const r = (d.entity ? circleOf(d.entity.kind) : 52) / 2;
  const { x, y } = n.internals.positionAbsolute;
  return { cx: x + w / 2, cy: y + r, r, top: y, bottom: y + h };
}
function facingEnds(a: InternalNode, b: InternalNode): Ends {
  const s = circleOf2(a);
  const t = circleOf2(b);
  const dx = t.cx - s.cx;
  const dy = t.cy - s.cy;
  // Mostly sideways: left and right sides; mostly up or down: top and bottom
  if (Math.abs(dx) >= Math.abs(dy) * 0.8) {
    const right = dx >= 0;
    return { sx: s.cx + (right ? s.r : -s.r), sy: s.cy, tx: t.cx + (right ? -t.r : t.r), ty: t.cy, sp: right ? Position.Right : Position.Left, tp: right ? Position.Left : Position.Right };
  }
  const down = dy >= 0;
  return { sx: s.cx, sy: down ? s.bottom : s.top, tx: t.cx, ty: down ? t.top : t.bottom, sp: down ? Position.Bottom : Position.Top, tp: down ? Position.Top : Position.Bottom };
}

export const FlowEdge = memo((p: EdgeProps & { data?: FlowEdgeData }) => {
  const a = useInternalNode(p.source);
  const b = useInternalNode(p.target);
  const e: Ends = a && b ? facingEnds(a, b) : { sx: p.sourceX, sy: p.sourceY, tx: p.targetX, ty: p.targetY, sp: p.sourcePosition, tp: p.targetPosition };
  // A smooth curve between the facing sides; a short straight hop on the same line stays a clean step
  const aligned = Math.abs(e.sx - e.tx) < 4 || Math.abs(e.sy - e.ty) < 4;
  const [path, labelX, labelY] = aligned
    ? getSmoothStepPath({ sourceX: e.sx, sourceY: e.sy, sourcePosition: e.sp, targetX: e.tx, targetY: e.ty, targetPosition: e.tp, borderRadius: 12 })
    : getBezierPath({ sourceX: e.sx, sourceY: e.sy, sourcePosition: e.sp, targetX: e.tx, targetY: e.ty, targetPosition: e.tp, curvature: 0.3 });
  const len = Math.abs(e.tx - e.sx) + Math.abs(e.ty - e.sy);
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
