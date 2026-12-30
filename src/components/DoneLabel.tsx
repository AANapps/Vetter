import React from 'react';
import { Check } from 'lucide-react';

// Done, Applied: one label wherever a candidate's jobs show it, the same indigo pill as the site's other labels
// (user, 2026-12-30: the green ones didn't fit)
export const DoneLabel: React.FC<{ children?: React.ReactNode; big?: boolean } & React.HTMLAttributes<HTMLSpanElement>> = ({ children = 'Done', big, className = '', ...rest }) => (
  <span
    {...rest}
    className={`shrink-0 inline-flex items-center rounded-full bg-indigo-50 text-indigo-700 ring-1 ring-inset ring-indigo-100 font-semibold whitespace-nowrap ${big ? 'h-11 px-5 gap-2 text-sm' : 'h-6 px-2.5 gap-1 text-[11px]'} ${className}`}
  >
    <Check aria-hidden="true" className={big ? 'w-4 h-4' : 'w-3 h-3'} strokeWidth={3} />
    {children}
  </span>
);

// A finished step's or card's tick: the round numbered steps' shape, filled. Green on an application's
// stages (user, 2026-12-30)
export const DoneDot: React.FC<{ className?: string; green?: boolean }> = ({ className = 'w-6 h-6', green }) => (
  <span aria-hidden="true" className={`${className} rounded-full grid place-items-center shrink-0 ${green ? 'bg-emerald-600 text-white' : 'bg-indigo-100 text-indigo-700'}`}>
    <Check className="w-[55%] h-[55%]" strokeWidth={3} />
  </span>
);
