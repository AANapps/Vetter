// Top of the Work tab on the company page (user, 2026-12-02): a neural-network-style tree of a company's work. Layers of
// nodes (squares for apps and records, circles for people and agents) wired to the next layer, signals running along
// the wires; a few nodes are pulled out of the tree on a tether and labelled (Excel, Power BI, Product management...).
// Fades out at the bottom and sides. Light and muted (map style: no black, neon or glows). Names only, no logos.
import React from 'react';

const W = 1200;
const H = 340;
// Nodes per layer: narrow at the ends, widest in the middle, like a tree that branches and joins again
const LAYERS = [3, 5, 7, 8, 7, 5, 3];
type N = { id: string; x: number; y: number; layer: number; square: boolean };
const NODES: N[] = LAYERS.flatMap((count, l) => {
  const x = 90 + (l * (W - 180)) / (LAYERS.length - 1);
  const span = 30 + count * 24;
  return Array.from({ length: count }, (_, i) => ({
    id: `${l}-${i}`,
    x,
    y: 150 + (count === 1 ? 0 : -span / 2 + (i * span) / (count - 1)),
    layer: l,
    // A fixed mix of squares and circles
    square: (l * 7 + i * 3) % 5 < 2,
  }));
});
const layer = (l: number) => NODES.filter((n) => n.layer === l);
// Each node wires to the two or three nearest nodes in the next layer
const EDGES: [N, N][] = NODES.flatMap((a) => {
  const next = layer(a.layer + 1);
  if (!next.length) return [];
  const near = [...next].sort((p, q) => Math.abs(p.y - a.y) - Math.abs(q.y - a.y));
  return near.slice(0, (a.layer + Number(a.id.slice(-1))) % 2 ? 3 : 2).map((b) => [a, b] as [N, N]);
});
const curve = (a: { x: number; y: number }, b: { x: number; y: number }) => {
  const mx = (a.x + b.x) / 2;
  return `M${a.x},${a.y} C${mx},${a.y} ${mx},${b.y} ${b.x},${b.y}`;
};

// The nodes pulled out of the tree: which node, where it's pulled to (kept clear of the fades), and its label
const PULLED: { id: string; x: number; y: number; label: string; kind: 'tool' | 'skill' | 'agent' }[] = [
  { id: '0-0', x: 70, y: 38, label: 'Excel', kind: 'tool' },
  { id: '1-4', x: 300, y: 252, label: 'HubSpot', kind: 'tool' },
  { id: '2-1', x: 430, y: 30, label: 'Product management', kind: 'skill' },
  { id: '3-7', x: 610, y: 256, label: 'Support agent', kind: 'agent' },
  { id: '4-1', x: 850, y: 32, label: 'Power BI', kind: 'tool' },
  { id: '5-4', x: 990, y: 250, label: 'Finance', kind: 'skill' },
  { id: '6-0', x: 1080, y: 44, label: 'Slack', kind: 'tool' },
];
const TONE = {
  tool: { fill: '#ffffff', stroke: '#94a3b8', text: '#334155', dot: '#64748b' },
  skill: { fill: '#ecfdf5', stroke: '#6ee7b7', text: '#047857', dot: '#10b981' },
  agent: { fill: '#eef2ff', stroke: '#a5b4fc', text: '#4338ca', dot: '#6366f1' },
};

export const AppNetwork: React.FC<{ className?: string }> = ({ className = '' }) => (
  <div aria-hidden className={`pointer-events-none absolute inset-0 overflow-hidden app-network ${className}`}>
    <svg viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="xMidYMid slice" className="w-full h-full">
      <defs>
        <linearGradient id="an-v" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0.78" stopColor="#fff" stopOpacity="1" />
          <stop offset="1" stopColor="#fff" stopOpacity="0" />
        </linearGradient>
        <linearGradient id="an-h" x1="0" y1="0" x2="1" y2="0">
          <stop offset="0" stopColor="#fff" stopOpacity="0" />
          <stop offset="0.07" stopColor="#fff" stopOpacity="1" />
          <stop offset="0.93" stopColor="#fff" stopOpacity="1" />
          <stop offset="1" stopColor="#fff" stopOpacity="0" />
        </linearGradient>
        <mask id="an-mask-h">
          <rect width={W} height={H} fill="url(#an-h)" />
        </mask>
        <mask id="an-mask">
          <rect width={W} height={H} fill="url(#an-v)" />
        </mask>
      </defs>
      <g mask="url(#an-mask)">
        <g mask="url(#an-mask-h)">
          {/* Wires, with a signal running along some of them */}
          {EDGES.map(([a, b], i) => {
            const d = curve(a, b);
            return (
              <g key={a.id + b.id}>
                <path d={d} fill="none" stroke="#e2e8f0" strokeWidth="1" />
                {i % 3 === 0 && (
                  <circle r="2.4" fill="#818cf8">
                    <animateMotion dur={`${1.8 + (i % 5) * 0.35}s`} begin={`${(i * 0.29) % 3}s`} repeatCount="indefinite" path={d} />
                    <animate attributeName="opacity" values="0;1;1;0" dur={`${1.8 + (i % 5) * 0.35}s`} begin={`${(i * 0.29) % 3}s`} repeatCount="indefinite" />
                  </circle>
                )}
              </g>
            );
          })}
          {/* The tree's nodes; a pulled-out node leaves a faint ghost where it was */}
          {NODES.map((n, i) => {
            const pulled = PULLED.some((p) => p.id === n.id);
            const fill = pulled ? 'none' : '#ffffff';
            const stroke = pulled ? '#e2e8f0' : '#94a3b8';
            return n.square ? (
              <rect key={n.id} x={n.x - 6} y={n.y - 6} width="12" height="12" rx="2.5" fill={fill} stroke={stroke} strokeWidth="1.2" strokeDasharray={pulled ? '2 2' : undefined} />
            ) : (
              <g key={n.id}>
                <circle cx={n.x} cy={n.y} r="6" fill={fill} stroke={stroke} strokeWidth="1.2" strokeDasharray={pulled ? '2 2' : undefined} />
                {!pulled && i % 4 === 0 && <circle cx={n.x} cy={n.y} r="6" fill="none" stroke="#a5b4fc" className="an-ping" style={{ animationDelay: `${(i % 6) * 0.5}s` }} />}
              </g>
            );
          })}
          {/* Pulled-out nodes: tethered to their place, bigger, with a label */}
          {PULLED.map((p, i) => {
            const n = NODES.find((x) => x.id === p.id)!;
            const t = TONE[p.kind];
            const { x, y } = p;
            const w = p.label.length * 6.6 + 34;
            // The label sits beside the node, on the left near the right-hand edge
            const left = x > 950;
            return (
              <g key={p.id} className="an-float" style={{ animationDelay: `${i * 0.7}s` }}>
                <path d={curve(n, { x, y })} fill="none" stroke={t.stroke} strokeWidth="1" strokeDasharray="3 3" className="an-flow" />
                {n.square ? (
                  <rect x={x - 9} y={y - 9} width="18" height="18" rx="4" fill={t.fill} stroke={t.stroke} strokeWidth="1.4" />
                ) : (
                  <circle cx={x} cy={y} r="9" fill={t.fill} stroke={t.stroke} strokeWidth="1.4" />
                )}
                <circle cx={x} cy={y} r="3" fill={t.dot} />
                <g transform={`translate(${left ? x - 16 - w : x + 16},${y - 12})`}>
                  <rect width={w} height="24" rx="12" fill={t.fill} stroke={t.stroke} />
                  <circle cx="13" cy="12" r="3" fill={t.dot} />
                  <text x="22" y="16" fontSize="11.5" fontWeight="600" fill={t.text}>
                    {p.label}
                  </text>
                </g>
              </g>
            );
          })}
        </g>
      </g>
    </svg>
  </div>
);
