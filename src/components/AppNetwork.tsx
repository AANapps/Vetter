// Top of the Work tab on the company page (user, 2026-12-02): animated workflows, drawn like the Company Map. Groups of
// steps, square nodes for apps and records, round nodes for people, agents and triggers, edges with work flowing along
// them; fades out at the bottom and sides. Light and muted (map style: no black, neon or glows). Names only, no logos.
import React from 'react';

type Shape = 'square' | 'circle';
type Kind = 'app' | 'agent' | 'person' | 'trigger';
type N = { id: string; label: string; x: number; y: number; shape: Shape; kind: Kind };
const NODES: N[] = [
  // Sales: a lead comes in, an agent qualifies it, a person takes the call, the CRM is updated
  { id: 'lead', label: 'New lead', x: 70, y: 120, shape: 'circle', kind: 'trigger' },
  { id: 'hubspot', label: 'HubSpot', x: 180, y: 120, shape: 'square', kind: 'app' },
  { id: 'qualify', label: 'Qualify', x: 290, y: 76, shape: 'circle', kind: 'agent' },
  { id: 'sales', label: 'Sales rep', x: 290, y: 164, shape: 'circle', kind: 'person' },
  { id: 'crm', label: 'Clients', x: 390, y: 120, shape: 'square', kind: 'app' },
  // Orders: an order is checked against stock and goes out for delivery
  { id: 'order', label: 'Orders', x: 500, y: 246, shape: 'square', kind: 'app' },
  { id: 'check', label: 'Stock check', x: 610, y: 246, shape: 'circle', kind: 'agent' },
  { id: 'stock', label: 'Inventory', x: 720, y: 200, shape: 'square', kind: 'app' },
  { id: 'deliver', label: 'Deliveries', x: 720, y: 292, shape: 'square', kind: 'app' },
  // Support: a ticket is answered by an agent, escalated to a person when needed
  { id: 'ticket', label: 'Ticket in', x: 820, y: 104, shape: 'circle', kind: 'trigger' },
  { id: 'zendesk', label: 'Zendesk', x: 930, y: 104, shape: 'square', kind: 'app' },
  { id: 'reply', label: 'Reply', x: 1040, y: 60, shape: 'circle', kind: 'agent' },
  { id: 'escalate', label: 'Support lead', x: 1040, y: 148, shape: 'circle', kind: 'person' },
  { id: 'slack', label: 'Slack', x: 1140, y: 104, shape: 'square', kind: 'app' },
];
const EDGES: [string, string][] = [
  ['lead', 'hubspot'], ['hubspot', 'qualify'], ['hubspot', 'sales'], ['qualify', 'crm'], ['sales', 'crm'],
  ['crm', 'order'], ['order', 'check'], ['check', 'stock'], ['check', 'deliver'],
  ['stock', 'ticket'], ['ticket', 'zendesk'], ['zendesk', 'reply'], ['zendesk', 'escalate'], ['reply', 'slack'], ['escalate', 'slack'],
];
const GROUPS = [
  { label: 'Sales', x: 30, y: 34, w: 400, h: 170 },
  { label: 'Orders', x: 460, y: 166, w: 300, h: 162 },
  { label: 'Support', x: 790, y: 20, w: 390, h: 166 },
];
const COLOUR: Record<Kind, { fill: string; stroke: string; text: string }> = {
  app: { fill: '#ffffff', stroke: '#94a3b8', text: '#334155' },
  agent: { fill: '#eef2ff', stroke: '#818cf8', text: '#4338ca' },
  person: { fill: '#ecfdf5', stroke: '#6ee7b7', text: '#047857' },
  trigger: { fill: '#fffbeb', stroke: '#fcd34d', text: '#b45309' },
};
const at = (id: string) => NODES.find((n) => n.id === id)!;
// Edges leave a node's right side and enter the next one's left side, like a workflow
const half = (n: N) => (n.shape === 'square' ? 38 : 14);
const edgePath = (a: N, b: N) => {
  const x1 = a.x + half(a), x2 = b.x - half(b), mx = (x1 + x2) / 2;
  return `M${x1},${a.y} C${mx},${a.y} ${mx},${b.y} ${x2},${b.y}`;
};

export const AppNetwork: React.FC<{ className?: string }> = ({ className = '' }) => (
  <div aria-hidden className={`pointer-events-none absolute inset-0 overflow-hidden app-network ${className}`}>
    <svg viewBox="0 0 1200 340" preserveAspectRatio="xMidYMid slice" className="w-full h-full">
      <defs>
        <linearGradient id="an-v" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0.55" stopColor="#fff" stopOpacity="1" />
          <stop offset="1" stopColor="#fff" stopOpacity="0" />
        </linearGradient>
        <linearGradient id="an-h" x1="0" y1="0" x2="1" y2="0">
          <stop offset="0" stopColor="#fff" stopOpacity="0" />
          <stop offset="0.08" stopColor="#fff" stopOpacity="1" />
          <stop offset="0.92" stopColor="#fff" stopOpacity="1" />
          <stop offset="1" stopColor="#fff" stopOpacity="0" />
        </linearGradient>
        <mask id="an-mask-h">
          <rect width="1200" height="340" fill="url(#an-h)" />
        </mask>
        <mask id="an-mask">
          <rect width="1200" height="340" fill="url(#an-v)" />
        </mask>
        <marker id="an-arrow" viewBox="0 0 8 8" refX="7" refY="4" markerWidth="6" markerHeight="6" orient="auto">
          <path d="M0,0 L8,4 L0,8 z" fill="#94a3b8" />
        </marker>
      </defs>
      <g mask="url(#an-mask)">
        <g mask="url(#an-mask-h)">
          {GROUPS.map((g) => (
            <g key={g.label}>
              <rect x={g.x} y={g.y} width={g.w} height={g.h} rx="14" fill="#f8fafc" fillOpacity="0.7" stroke="#e2e8f0" strokeDasharray="5 5" />
              <text x={g.x + 14} y={g.y + 20} fontSize="11" fontWeight="600" letterSpacing="0.08em" fill="#94a3b8">
                {g.label.toUpperCase()}
              </text>
            </g>
          ))}
          {EDGES.map(([a, b], i) => {
            const d = edgePath(at(a), at(b));
            return (
              <g key={a + b}>
                <path d={d} fill="none" stroke="#cbd5e1" strokeWidth="1.3" markerEnd="url(#an-arrow)" />
                <path d={d} fill="none" stroke="#a5b4fc" strokeWidth="1.3" strokeDasharray="3 9" className="an-flow" style={{ animationDelay: `${-(i % 6) * 0.3}s` }} />
                <circle r="3" fill="#6366f1">
                  <animateMotion dur={`${2.6 + (i % 4) * 0.5}s`} begin={`${(i * 0.45) % 3}s`} repeatCount="indefinite" path={d} />
                  <animate attributeName="opacity" values="0;1;1;0" dur={`${2.6 + (i % 4) * 0.5}s`} begin={`${(i * 0.45) % 3}s`} repeatCount="indefinite" />
                </circle>
              </g>
            );
          })}
          {NODES.map((n, i) => {
            const c = COLOUR[n.kind];
            return (
              <g key={n.id} transform={`translate(${n.x},${n.y})`}>
                {n.shape === 'square' ? (
                  <>
                    <rect x="-38" y="-15" width="76" height="30" rx="7" fill={c.fill} stroke={c.stroke} strokeWidth="1.2" />
                    <text y="4" textAnchor="middle" fontSize="11.5" fontWeight="600" fill={c.text}>
                      {n.label}
                    </text>
                  </>
                ) : (
                  <>
                    <circle r="14" fill={c.fill} stroke={c.stroke} strokeWidth="1.2" />
                    <circle r="14" fill="none" stroke={c.stroke} className="an-ping" style={{ animationDelay: `${(i % 5) * 0.6}s` }} />
                    <circle r="4" fill={c.stroke} />
                    <text y="29" textAnchor="middle" fontSize="11" fontWeight="500" fill={c.text}>
                      {n.label}
                    </text>
                  </>
                )}
              </g>
            );
          })}
        </g>
      </g>
    </svg>
  </div>
);
