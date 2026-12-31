import React from 'react';
import { Check } from 'lucide-react';
import { passwordRules } from '../lib/password';

// The password's requirements, each ticked as soon as it's met
export const PasswordChecks: React.FC<{ id?: string; password: string; extra?: { ok: boolean; text: string }[]; className?: string }> = ({ id, password, extra = [], className = '' }) => (
  <ul id={id} aria-label="Password requirements" className={`grid grid-cols-1 min-[380px]:grid-cols-2 gap-x-3 gap-y-1 ${className}`}>
    {[...passwordRules(password), ...extra].map((r) => (
      <li key={r.text} data-met={r.ok} className={`flex items-center gap-1.5 text-[12px] transition-colors ${r.ok ? 'text-emerald-700 font-medium' : 'text-slate-500'}`}>
        <span className={`w-4 h-4 shrink-0 grid place-items-center rounded-full border transition-colors ${r.ok ? 'bg-emerald-600 border-emerald-600 text-white' : 'border-slate-300'}`}>
          {r.ok && <Check className="w-2.5 h-2.5" strokeWidth={4} />}
        </span>
        {r.text}
        <span className="sr-only">{r.ok ? ' (met)' : ' (not met yet)'}</span>
      </li>
    ))}
  </ul>
);
