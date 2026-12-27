import React, { useId } from 'react';

/**
 * The computer's app icons, drawn like a real desktop's: layered, lit shapes rather than a glyph on a coloured square.
 * Our own drawings of what each kind of app usually looks like, never a product's logo. An app without a drawing (a
 * custom app) gets a lit tile with its line icon.
 */

type Draw = (g: (stops: [string, string], angle?: 'down' | 'across') => string) => React.ReactNode;

const letterTile = (fill: string, letter: string) => (
  <>
    <rect x="3" y="14" width="22" height="22" rx="3.5" fill="#000" opacity=".18" transform="translate(1 1.4)" />
    <rect x="3" y="14" width="22" height="22" rx="3.5" fill={fill} />
    <text x="14" y="30.6" textAnchor="middle" fontSize="16" fontWeight="700" fill="#fff" fontFamily="'Segoe UI',system-ui,sans-serif">
      {letter}
    </text>
  </>
);

const DRAWN: Record<string, Draw> = {
  mail: (g) => (
    <>
      <rect x="4" y="10" width="40" height="29" rx="4" fill={g(['#1b66b8', '#0d3f85'])} />
      <path d="M8 6h32v20L24 35 8 26z" fill="#fff" />
      <path d="M13 12h22M13 17h22M13 22h14" stroke="#9cc3ea" strokeWidth="2" strokeLinecap="round" />
      <path d="M4 19l20 13 20-13v16a4 4 0 0 1-4 4H8a4 4 0 0 1-4-4z" fill={g(['#4fb3f6', '#1677d2'])} />
      <path d="M5.2 37.6 20 28.4l4 2.6 4-2.6 14.8 9.2A4 4 0 0 1 40 39H8a4 4 0 0 1-2.8-1.4z" fill="#0f5fb5" opacity=".55" />
    </>
  ),
  browser: (g) => (
    <>
      <circle cx="24" cy="24" r="20" fill={g(['#2fc3d8', '#1552c0'])} />
      <path d="M6 32C9 18 20 12 30 16c7 3 8 10 3 12-4 1.6-9 0-9 0 2 7 11 9 18 4-4 8-11 12-18 12C15 44 8.6 39.5 6 32z" fill={g(['#7be3b0', '#1aa1c4'])} />
      <path d="M24 4c10 0 18 7 19.7 16C39 12 30 9 21 12 12 15 7 22 5 30 2.5 16 11 4 24 4z" fill="#fff" opacity=".22" />
    </>
  ),
  files: (g) => (
    <>
      <path d="M4 12a4 4 0 0 1 4-4h10l5 5h17a4 4 0 0 1 4 4v6H4z" fill={g(['#e8a317', '#c98208'])} />
      <rect x="9" y="13" width="30" height="16" rx="2" fill="#fff" opacity=".85" />
      <path d="M4 20a3 3 0 0 1 3-3h34a3 3 0 0 1 3 3v16a4 4 0 0 1-4 4H8a4 4 0 0 1-4-4z" fill={g(['#ffdc73', '#f7b52c'])} />
      <path d="M15 40v-6a3 3 0 0 1 3-3h12a3 3 0 0 1 3 3v6z" fill={g(['#3ba0ea', '#1a6fc4'])} />
    </>
  ),
  sheet: (g) => (
    <>
      <rect x="12" y="5" width="33" height="38" rx="3.5" fill={g(['#37c481', '#137a43'])} />
      <path d="M12 17.500h33M12 30h33M28.5 5v38" stroke="#0c5c31" strokeOpacity=".45" strokeWidth="1.5" />
      <path d="M28.5 8.500A3.5 3.5 0 0 1 32 5h9.500A3.5 3.5 0 0 1 45 8.500v9H28.500z" fill="#5fe0a4" opacity=".55" />
      {letterTile('#0f6b39', 'S')}
    </>
  ),
  docs: (g) => (
    <>
      <rect x="12" y="5" width="33" height="38" rx="3.5" fill={g(['#4ea3f1', '#174ea6'])} />
      <path d="M28 14h12M28 20h12M28 26h12M28 32h9" stroke="#fff" strokeWidth="2" strokeLinecap="round" opacity=".85" />
      {letterTile('#163f8c', 'D')}
    </>
  ),
  sql: (g) => (
    <>
      <path d="M8 11v26c0 3.9 7.2 7 16 7s16-3.1 16-7V11z" fill={g(['#c9d3dd', '#7d8b99'], 'across')} />
      <path d="M8 19.500c0 3.9 7.2 7 16 7s16-3.1 16-7M8 28.500c0 3.9 7.2 7 16 7s16-3.1 16-7" fill="none" stroke="#5e6c79" strokeWidth="1.6" />
      <ellipse cx="24" cy="11" rx="16" ry="7" fill="#eef3f7" />
      <ellipse cx="24" cy="11" rx="11" ry="4.2" fill="#cfd9e2" />
      <circle cx="35" cy="35" r="10" fill={g(['#ffc93f', '#e58a00'])} />
      <path d="M32 30.300v9.400l7.6-4.700z" fill="#fff" />
    </>
  ),
  bi: (g) => (
    <>
      <rect x="27" y="4" width="15" height="40" rx="3" fill={g(['#f7c948', '#d99a06'])} />
      <rect x="16.5" y="14" width="15" height="30" rx="3" fill={g(['#ffe08a', '#edb51f'])} />
      <rect x="6" y="25" width="15" height="19" rx="3" fill={g(['#fff0bd', '#f6cd4d'])} />
    </>
  ),
  code: (g) => (
    <>
      <rect x="4" y="5" width="40" height="38" rx="6" fill={g(['#3c4654', '#171c24'])} />
      <path d="M4 11a6 6 0 0 1 6-6h28a6 6 0 0 1 6 6v3H4z" fill="#fff" opacity=".14" />
      <path d="m17 21-6 6 6 6M31 21l6 6-6 6" fill="none" stroke="#5cc8ff" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" />
      <path d="m26.5 19-5 16" stroke="#ffd166" strokeWidth="3" strokeLinecap="round" />
    </>
  ),
  chat: (g) => (
    <>
      <path d="M20 14h19a5 5 0 0 1 5 5v13a5 5 0 0 1-5 5h-1v6l-7-6H20a5 5 0 0 1-5-5V19a5 5 0 0 1 5-5z" fill={g(['#8f7bf0', '#4d3fb8'])} />
      <path d="M9 5h19a5 5 0 0 1 5 5v12a5 5 0 0 1-5 5H16l-7 6v-6a5 5 0 0 1-5-5V10a5 5 0 0 1 5-5z" fill={g(['#c9bfff', '#7c68e6'])} />
      <path d="M11 13h15M11 19h10" stroke="#fff" strokeWidth="2.6" strokeLinecap="round" />
    </>
  ),
  ai: (g) => (
    <>
      <rect x="4" y="4" width="40" height="40" rx="11" fill={g(['#5b7cff', '#c13bd0'])} />
      <path d="M4 15A11 11 0 0 1 15 4h18a11 11 0 0 1 11 11v4C32 24 16 24 4 19z" fill="#fff" opacity=".18" />
      <path d="M24 11c1.2 8 4.8 11.8 13 13-8.2 1.2-11.8 5-13 13-1.2-8-4.8-11.8-13-13 8.2-1.2 11.8-5 13-13z" fill="#fff" />
    </>
  ),
  calendar: (g) => (
    <>
      <rect x="5" y="7" width="38" height="36" rx="5" fill="#fff" />
      <rect x="5" y="7" width="38" height="36" rx="5" fill="none" stroke="#b9cbe0" />
      <path d="M5 12a5 5 0 0 1 5-5h28a5 5 0 0 1 5 5v5H5z" fill={g(['#2f8ce0', '#1359a8'])} />
      <path d="M15 4v7M33 4v7" stroke="#0d3f78" strokeWidth="3" strokeLinecap="round" />
      {[0, 1, 2, 3].flatMap((c) => [0, 1, 2].map((r) => <rect key={`${c}${r}`} x={10.5 + c * 7.2} y={21 + r * 6.8} width="5" height="4.6" rx="1" fill={c === 2 && r === 1 ? '#1f7ad1' : '#cfdceb'} />))}
    </>
  ),
  crm: (g) => (
    <>
      <rect x="6" y="4" width="36" height="40" rx="6" fill={g(['#36a9ef', '#0a5bb0'])} />
      <circle cx="24" cy="18" r="6.5" fill="#fff" />
      <path d="M12 36c1-8 6-11 12-11s11 3 12 11z" fill="#fff" />
      <path d="M42 11h3v6h-3zM42 21h3v6h-3zM42 31h3v6h-3z" fill="#7fd0ff" />
    </>
  ),
  people: (g) => (
    <>
      <circle cx="33" cy="16" r="6.5" fill={g(['#7fd8e6', '#1c8ca5'])} />
      <path d="M22 40c0-10 4-15 11-15s12 5 12 13a2 2 0 0 1-2 2z" fill={g(['#5cc4d6', '#126f87'])} />
      <circle cx="18" cy="15" r="8" fill={g(['#4aa7e8', '#1a63b5'])} />
      <path d="M3 41c0-11 6-16 15-16s15 5 15 16a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z" fill={g(['#3b98e0', '#12509a'])} />
    </>
  ),
  board: (g) => (
    <>
      <rect x="4" y="5" width="40" height="38" rx="6" fill={g(['#fdfdff', '#dfe4f2'])} stroke="#b7c0d6" />
      <rect x="9" y="11" width="8.5" height="26" rx="2" fill={g(['#ff7d92', '#d92d50'])} />
      <rect x="19.8" y="11" width="8.5" height="17" rx="2" fill={g(['#ffd166', '#ef9f1a'])} />
      <rect x="30.6" y="11" width="8.5" height="21" rx="2" fill={g(['#5fd3a0', '#1e9a63'])} />
    </>
  ),
};

export const AppIcon: React.FC<{ app: string; Icon: React.ComponentType<{ className?: string }>; tint: string; size?: number }> = ({ app, Icon, tint, size = 40 }) => {
  const id = useId().replace(/[^\w-]/g, '');
  const draw = DRAWN[app];
  if (!draw)
    return (
      <span className={`relative ${tint} text-white grid place-items-center shadow-[0_1px_2px_rgba(0,0,0,.35)] overflow-hidden`} style={{ width: size * 0.88, height: size * 0.88, margin: size * 0.06, borderRadius: size * 0.2 }} aria-hidden="true">
        <span className="absolute inset-0 bg-gradient-to-b from-white/35 via-white/5 to-black/25" />
        <span className="relative grid place-items-center" style={{ transform: `scale(${(size * 0.5) / 16})` }}>
          <Icon className="w-4 h-4" />
        </span>
      </span>
    );
  const defs: React.ReactNode[] = [];
  const g = (stops: [string, string], angle: 'down' | 'across' = 'down') => {
    const key = `${id}-${defs.length}`;
    defs.push(
      <linearGradient key={key} id={key} x1="0" y1="0" x2={angle === 'down' ? '.35' : '1'} y2={angle === 'down' ? '1' : '0'}>
        <stop stopColor={stops[0]} />
        <stop offset="1" stopColor={stops[1]} />
      </linearGradient>
    );
    return `url(#${key})`;
  };
  const art = draw(g);
  return (
    <svg viewBox="0 0 48 48" width={size} height={size} aria-hidden="true" style={{ filter: 'drop-shadow(0 1px 1.5px rgba(0,0,0,.28))' }}>
      <defs>{defs}</defs>
      {art}
    </svg>
  );
};

// A file on the desktop or in a list: a page with a folded corner, marked by what it is
export const FileIcon: React.FC<{ name: string; size?: number }> = ({ name, size = 40 }) => {
  const ext = (name.match(/\.(\w+)$/)?.[1] ?? '').toLowerCase();
  const [label, colour] = /^(csv|tsv|xlsx?)$/.test(ext) ? [ext.toUpperCase(), '#17804a'] : /^(docx?|md|txt)$/.test(ext) ? [ext.toUpperCase(), '#2462b8'] : ext === 'pdf' ? ['PDF', '#c4302b'] : [ext.toUpperCase() || 'FILE', '#5f6b7a'];
  return (
    <svg viewBox="0 0 48 48" width={size} height={size} aria-hidden="true" style={{ filter: 'drop-shadow(0 1px 1.5px rgba(0,0,0,.28))' }}>
      <path d="M10 6a3 3 0 0 1 3-3h16l10 10v29a3 3 0 0 1-3 3H13a3 3 0 0 1-3-3z" fill="#fff" />
      <path d="M29 3l10 10h-7a3 3 0 0 1-3-3z" fill="#cdd6e0" />
      <path d="M15 17h18M15 22h18M15 27h12" stroke="#c4ccd6" strokeWidth="1.8" strokeLinecap="round" />
      <rect x="6" y="30" width="28" height="11" rx="2" fill={colour} />
      <text x="20" y="38.3" textAnchor="middle" fontSize="8" fontWeight="700" fill="#fff" fontFamily="'Segoe UI',system-ui,sans-serif">
        {label.slice(0, 4)}
      </text>
    </svg>
  );
};

export const BinIcon: React.FC<{ full: boolean; size?: number }> = ({ full, size = 40 }) => (
  <svg viewBox="0 0 48 48" width={size} height={size} aria-hidden="true" style={{ filter: 'drop-shadow(0 1px 1.5px rgba(0,0,0,.28))' }}>
    {full && <path d="m14 14 6-9 7 5 6-4 3 9z" fill="#fff" stroke="#b9c5d1" />}
    <path d="M9 13h30l-3.5 28a3.5 3.5 0 0 1-3.5 3H16a3.5 3.5 0 0 1-3.5-3z" fill="#e6f0f8" fillOpacity=".88" stroke="#9fb4c6" />
    <ellipse cx="24" cy="13" rx="15" ry="3.2" fill="#cfdeea" stroke="#9fb4c6" />
    <path d="m20 24 4-5 4 5M29 27l2 6h-6M23 33h-6l3-6" fill="none" stroke="#2f7fc4" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" />
  </svg>
);
