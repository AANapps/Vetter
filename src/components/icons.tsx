import React, { useId } from 'react';

// Corprax's own small icons, in place of the stock AI sparkles, crowns and tick-circles (user, 2026-12-20). One family:
// a soft diamond (the AI mark's + turned into a gem shape) on the 24 grid, taking the same className as lucide icons.
// They come in colour so they stand out (user, 2026-12-20): AI in the logo's blue → violet → pink, done in green, the
// owner's key in amber, the top pick in violet → pink. A thin white edge keeps them clear on coloured buttons.
// plain: one colour (currentColor), for the rare place colour would clash.
type IconProps = React.SVGProps<SVGSVGElement> & { className?: string; plain?: boolean };

const Svg: React.FC<Omit<IconProps, 'plain'> & { children: React.ReactNode }> = ({ className = 'w-4 h-4', children, ...rest }) => (
  <svg
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth={2}
    strokeLinecap="round"
    strokeLinejoin="round"
    aria-hidden
    className={`shrink-0 ${className}`}
    {...rest}
  >
    {children}
  </svg>
);

// The soft diamond every icon here is built on
const DIAMOND = 'M10.6 2.9a2 2 0 0 1 2.8 0l7.7 7.7a2 2 0 0 1 0 2.8l-7.7 7.7a2 2 0 0 1-2.8 0l-7.7-7.7a2 2 0 0 1 0-2.8z';

const AI_STOPS: [number, string][] = [[0, '#3b6fe0'], [0.55, '#8b5cf6'], [1, '#db5a9e']];
const DONE_STOPS: [number, string][] = [[0, '#10b981'], [1, '#0d9488']];
const OWNER_STOPS: [number, string][] = [[0, '#f59e0b'], [1, '#ea580c']];
const TOP_STOPS: [number, string][] = [[0, '#8b5cf6'], [1, '#db5a9e']];

// A diagonal gradient, bottom-left to top-right, with an id of its own
const useGradient = (stops: [number, string][]) => {
  const id = `ci-${useId().replace(/:/g, '')}`;
  const defs = (
    <defs>
      <linearGradient id={id} x1="3" y1="21" x2="21" y2="3" gradientUnits="userSpaceOnUse">
        {stops.map(([o, c]) => (
          <stop key={o} offset={o} stopColor={c} />
        ))}
      </linearGradient>
    </defs>
  );
  return { defs, url: `url(#${id})` };
};

// A filled diamond in colour with a white mark on it, or the outline version when plain
const DiamondIcon: React.FC<IconProps & { stops: [number, string][]; mark: string }> = ({ stops, mark, plain, ...p }) => {
  const g = useGradient(stops);
  return plain ? (
    <Svg {...p}>
      <path d={DIAMOND} />
      <path d={mark} />
    </Svg>
  ) : (
    <Svg {...p}>
      {g.defs}
      <path d={DIAMOND} fill={g.url} stroke="#fff" strokeWidth={1.25} />
      <path d={mark} stroke="#fff" strokeWidth={2.25} />
    </Svg>
  );
};

// AI: the Corprax + in a diamond (made by AI, ask AI, AI fills this in)
export const AiSpark: React.FC<IconProps> = (p) => <DiamondIcon {...p} stops={AI_STOPS} mark="M12 8.4v7.2M8.4 12h7.2" />;

// Done / included / passed: a tick in the same diamond
export const DoneMark: React.FC<IconProps> = (p) => <DiamondIcon {...p} stops={DONE_STOPS} mark="m8.6 12.2 2.3 2.3 4.5-4.6" />;

// The owner (of a company or team): a key, the one who holds it
export const OwnerMark: React.FC<IconProps> = ({ plain, ...p }) => {
  const g = useGradient(OWNER_STOPS);
  return (
    <Svg {...p} stroke={plain ? 'currentColor' : g.url} strokeWidth={2.4}>
      {!plain && g.defs}
      <circle cx="7.5" cy="15.5" r="4" fill={plain ? 'none' : g.url} fillOpacity={0.18} />
      <path d="m10.4 12.6 9.1-9.1M16.5 6.5l2.5 2.5M14 9l2 2" />
    </Svg>
  );
};

// Top pick / most popular / best result: a faceted gem
export const TopMark: React.FC<IconProps> = ({ plain, ...p }) => {
  const g = useGradient(TOP_STOPS);
  return plain ? (
    <Svg {...p}>
      <path d="M6.5 4h11l3.5 5-9 11L3 9z" />
      <path d="M3 9h18M9.5 4 8 9l4 11 4-11-1.5-5" />
    </Svg>
  ) : (
    <Svg {...p}>
      {g.defs}
      <path d="M6.5 4h11l3.5 5-9 11L3 9z" fill={g.url} stroke="#fff" strokeWidth={1.25} />
      <path d="M3 9h18M9.5 4 8 9l4 11 4-11-1.5-5" stroke="#fff" strokeWidth={1.25} strokeOpacity={0.8} />
    </Svg>
  );
};

// One-colour done mark, for tab lists beside grey icons
export const DoneMarkPlain: React.FC<IconProps> = (p) => <DoneMark {...p} plain />;

// Leaderboards and rankings: a trophy cup in the logo's colours with the family's soft diamond on it
export const TrophyMark: React.FC<IconProps> = ({ plain, ...p }) => {
  const g = useGradient(AI_STOPS);
  const cup = 'M7 3h10v6.5a5 5 0 0 1-10 0z';
  const handles = 'M7 5H4.2v1.8A3.4 3.4 0 0 0 7 10M17 5h2.8v1.8a3.4 3.4 0 0 1-2.8 3.2';
  const stand = 'M12 14.5V18M8 21h8M9.5 21c0-1.8 1-3 2.5-3s2.5 1.2 2.5 3';
  const gem = 'M12 5.2 14.6 7.8 12 10.4 9.4 7.8z';
  return plain ? (
    <Svg {...p}>
      <path d={cup} />
      <path d={handles} />
      <path d={stand} />
    </Svg>
  ) : (
    <Svg {...p} stroke={g.url}>
      {g.defs}
      <path d={handles} />
      <path d={stand} />
      <path d={cup} fill={g.url} />
      <path d={gem} fill="#fff" stroke="#fff" strokeWidth={0.8} />
    </Svg>
  );
};

// One-colour trophy, for menus and lists beside grey icons
export const TrophyMarkPlain: React.FC<IconProps> = (p) => <TrophyMark {...p} plain />;
