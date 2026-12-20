import React from 'react';

// Corprax's own small icons, in place of the stock AI sparkles, crowns and tick-circles (user, 2026-12-20). One family:
// a soft diamond (the AI mark's + turned into a gem shape), drawn like lucide (24 grid, 2px round stroke,
// currentColor), so they sit beside lucide icons and take the same className.
type IconProps = React.SVGProps<SVGSVGElement> & { className?: string };

const Svg: React.FC<IconProps & { children: React.ReactNode }> = ({ className = 'w-4 h-4', children, ...rest }) => (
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

// AI: the Corprax + in a soft diamond (made by AI, ask AI, AI fills this in)
export const AiSpark: React.FC<IconProps> = (p) => (
  <Svg {...p}>
    <path d={DIAMOND} />
    <path d="M12 8.6v6.8M8.6 12h6.8" />
  </Svg>
);

// Done / included / passed: a tick inside the same diamond
export const DoneMark: React.FC<IconProps> = (p) => (
  <Svg {...p}>
    <path d={DIAMOND} />
    <path d="m8.8 12.2 2.2 2.2 4.2-4.4" />
  </Svg>
);

// The owner (of a company or team): a key, the one who holds it
export const OwnerMark: React.FC<IconProps> = (p) => (
  <Svg {...p}>
    <circle cx="7.5" cy="15.5" r="4" />
    <path d="m10.4 12.6 9.1-9.1M16.5 6.5l2.5 2.5M14 9l2 2" />
  </Svg>
);

// Top pick / most popular / best result: a faceted gem
export const TopMark: React.FC<IconProps> = (p) => (
  <Svg {...p}>
    <path d="M6.5 4h11l3.5 5-9 11L3 9z" />
    <path d="M3 9h18M9.5 4 8 9l4 11 4-11-1.5-5" />
  </Svg>
);
