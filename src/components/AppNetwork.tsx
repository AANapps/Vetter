// The top of the company page (user, 2026-12-02): a neural-network-style tree of connected apps, pulses running along
// the links, fading out downwards behind the hero. Light and muted (map style: no black, neon or glows). Names only.
import React from 'react';

type N = { id: string; label: string; x: number; y: number; hub?: boolean };
// Three layers, like a network: tools → Corprax → what it runs
const NODES: N[] = [
  { id: 'hubspot', label: 'HubSpot', x: 80, y: 40 },
  { id: 'slack', label: 'Slack', x: 230, y: 70 },
  { id: 'sheets', label: 'Sheets', x: 390, y: 34 },
  { id: 'outlook', label: 'Outlook', x: 560, y: 64 },
  { id: 'monday', label: 'monday', x: 720, y: 36 },
  { id: 'zendesk', label: 'Zendesk', x: 880, y: 70 },
  { id: 'xero', label: 'Xero', x: 1040, y: 40 },
  { id: 'jira', label: 'Jira', x: 1150, y: 76 },
  { id: 'crm', label: 'CRM', x: 260, y: 170 },
  { id: 'tasks', label: 'Tasks', x: 450, y: 190 },
  { id: 'core', label: 'Corprax', x: 600, y: 160, hub: true },
  { id: 'agents', label: 'Agents', x: 760, y: 192 },
  { id: 'map', label: 'Company Map', x: 940, y: 168 },
  { id: 'clients', label: 'Clients', x: 140, y: 250 },
  { id: 'people', label: 'People', x: 380, y: 280 },
  { id: 'sims', label: 'Job simulations', x: 600, y: 268 },
  { id: 'flows', label: 'Workflows', x: 830, y: 284 },
  { id: 'reports', label: 'Reports', x: 1060, y: 252 },
];
const LINKS: [string, string][] = [
  ['hubspot', 'crm'], ['slack', 'tasks'], ['sheets', 'tasks'], ['sheets', 'core'], ['outlook', 'core'], ['monday', 'core'],
  ['monday', 'agents'], ['zendesk', 'agents'], ['xero', 'map'], ['jira', 'map'], ['hubspot', 'core'], ['slack', 'crm'],
  ['crm', 'core'], ['tasks', 'core'], ['core', 'agents'], ['core', 'map'], ['crm', 'clients'], ['tasks', 'people'],
  ['core', 'sims'], ['core', 'people'], ['agents', 'flows'], ['map', 'flows'], ['map', 'reports'], ['agents', 'sims'], ['clients', 'people'],
];
const at = (id: string) => NODES.find((n) => n.id === id)!;
const path = (a: N, b: N) => `M${a.x},${a.y} C${a.x},${(a.y + b.y) / 2} ${b.x},${(a.y + b.y) / 2} ${b.x},${b.y}`;

export const AppNetwork: React.FC<{ className?: string }> = ({ className = '' }) => (
  <div aria-hidden className={`pointer-events-none absolute inset-x-0 top-0 h-[26rem] overflow-hidden app-network ${className}`}>
    <svg viewBox="0 0 1200 320" preserveAspectRatio="xMidYMin slice" className="w-full h-full">
      <defs>
        <linearGradient id="an-fade" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#fff" stopOpacity="1" />
          <stop offset="0.55" stopColor="#fff" stopOpacity="0.55" />
          <stop offset="1" stopColor="#fff" stopOpacity="0" />
        </linearGradient>
        <mask id="an-mask">
          <rect width="1200" height="320" fill="url(#an-fade)" />
        </mask>
      </defs>
      <g mask="url(#an-mask)">
        {LINKS.map(([a, b], i) => {
          const d = path(at(a), at(b));
          return (
            <g key={a + b}>
              <path d={d} fill="none" stroke="#cbd5e1" strokeWidth="1" />
              <circle r="2.2" fill="#818cf8" opacity="0.8">
                <animateMotion dur={`${3.5 + (i % 5) * 0.7}s`} begin={`${(i * 0.37) % 4}s`} repeatCount="indefinite" path={d} />
              </circle>
            </g>
          );
        })}
        {NODES.map((n) => (
          <g key={n.id} transform={`translate(${n.x},${n.y})`}>
            <circle r={n.hub ? 7 : 4} fill={n.hub ? '#6366f1' : '#fff'} stroke={n.hub ? '#6366f1' : '#94a3b8'} strokeWidth="1.2" />
            <text y={n.hub ? -13 : -10} textAnchor="middle" fontSize={n.hub ? 13 : 11} fontWeight={n.hub ? 600 : 500} fill={n.hub ? '#4338ca' : '#64748b'}>
              {n.label}
            </text>
          </g>
        ))}
      </g>
    </svg>
  </div>
);
