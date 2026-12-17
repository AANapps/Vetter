import React, { useEffect, useState } from 'react';
import { Building2, Check } from 'lucide-react';
import { companyForDomain, findCompanies } from '../lib/accounts';
import { invitedCompanyId } from '../lib/hireHost';

export type JoinChoice = { id: string; name: string } | null;

// Came from a company's invite link: start on joining it, with it picked
export function useInvite(setJoining: (j: boolean) => void, setJoinCompany: (c: JoinChoice) => void) {
  useEffect(() => {
    const id = invitedCompanyId();
    if (!id) return;
    setJoining(true);
    companyForDomain(id)
      .then((c) => c && c.status === 'active' && setJoinCompany({ id: c.id, name: c.name }))
      .catch(() => {});
  }, []);
}

// Business sign-up: set up a new company, or join one already on Corprax by typing its name (its owner approves)
export const CompanyModeSwitch: React.FC<{ joining: boolean; onChange: (joining: boolean) => void }> = ({ joining, onChange }) => (
  <div role="radiogroup" aria-label="Company" className="grid grid-cols-2 gap-1 p-1 bg-white rounded-lg ring-1 ring-slate-200">
    {[
      { v: false, label: 'Set up a new company' },
      { v: true, label: 'Join a company' },
    ].map((o) => (
      <button
        key={o.label}
        type="button"
        role="radio"
        aria-checked={joining === o.v}
        onClick={() => onChange(o.v)}
        className={`py-1.5 rounded-md text-xs font-semibold ${joining === o.v ? 'bg-indigo-600 text-white' : 'text-slate-600 hover:bg-slate-50'}`}
      >
        {o.label}
      </button>
    ))}
  </div>
);

export const CompanyJoinPicker: React.FC<{ value: JoinChoice; onChange: (c: JoinChoice) => void; inputClass: string; id: string }> = ({ value, onChange, inputClass, id }) => {
  const [text, setText] = useState(value?.name ?? '');
  const [matches, setMatches] = useState<{ id: string; name: string; website: string }[]>([]);
  const [error, setError] = useState<string | null>(null);
  // Picked from outside (an invite link): show its name
  useEffect(() => {
    if (value) setText(value.name);
  }, [value?.id]);

  useEffect(() => {
    if (value && text === value.name) return setMatches([]);
    let live = true;
    const t = setTimeout(() => {
      findCompanies(text)
        .then((m) => live && (setMatches(m), setError(null)))
        .catch(() => live && setError("Couldn't search companies. Check your connection."));
    }, 200);
    return () => {
      live = false;
      clearTimeout(t);
    };
  }, [text, value]);

  return (
    <div className="space-y-1.5">
      <label htmlFor={id} className="block text-xs font-semibold text-slate-700">
        Company to join
      </label>
      <input
        id={id}
        value={text}
        onChange={(e) => {
          setText(e.target.value);
          if (value) onChange(null);
        }}
        placeholder="Type your company's name"
        autoComplete="off"
        className={inputClass}
      />
      {value ? (
        <p className="flex items-center gap-1.5 text-[11px] text-emerald-800">
          <Check className="w-3.5 h-3.5" /> You'll ask to join {value.name}. Its owner approves you before you can see anything.
        </p>
      ) : matches.length > 0 ? (
        <ul className="bg-white border border-slate-200 rounded-lg divide-y divide-slate-100 max-h-48 overflow-y-auto">
          {matches.map((c) => (
            <li key={c.id}>
              <button
                type="button"
                onClick={() => {
                  setText(c.name);
                  onChange({ id: c.id, name: c.name });
                }}
                className="w-full flex items-center gap-2 px-3 py-2 text-left hover:bg-indigo-50"
              >
                <Building2 className="w-4 h-4 text-slate-400 shrink-0" />
                <span className="min-w-0">
                  <span className="block text-sm font-semibold text-slate-900 truncate">{c.name}</span>
                  {(c.website || !c.id.startsWith('review-')) && <span className="block text-[11px] text-slate-500 truncate">{c.website || c.id}</span>}
                </span>
              </button>
            </li>
          ))}
        </ul>
      ) : (
        text.trim().length >= 2 && !error && <p className="text-[11px] text-slate-500">No company by that name yet. Ask its owner to sign up first, or set up a new company.</p>
      )}
      {error && <p className="text-[11px] text-rose-700">{error}</p>}
    </div>
  );
};

// Setting up a new company with the name of one already on Corprax: most likely they meant to join it (user,
// 2026-12-17: a colleague set up a second "Acme" by mistake and became its owner)
export const SameNameNotice: React.FC<{ name: string; onJoin: (c: { id: string; name: string }) => void }> = ({ name, onJoin }) => {
  const [match, setMatch] = useState<{ id: string; name: string } | null>(null);
  useEffect(() => {
    const q = name.trim().toLowerCase();
    if (q.length < 2) return setMatch(null);
    let live = true;
    const t = setTimeout(() => {
      findCompanies(q)
        .then((m) => live && setMatch(m.find((c) => c.name.trim().toLowerCase() === q) ?? null))
        .catch(() => live && setMatch(null));
    }, 300);
    return () => {
      live = false;
      clearTimeout(t);
    };
  }, [name]);
  if (!match) return null;
  return (
    <div className="mt-2 p-3 rounded-lg bg-amber-50 border border-amber-200 text-xs text-amber-900 space-y-2">
      <p>
        <b>{match.name}</b> is already on Corprax. Setting up a new company makes you the owner of a separate one. Work there? Ask to join it instead.
      </p>
      <button type="button" onClick={() => onJoin(match)} className="px-3 py-1.5 rounded-full bg-white border border-amber-300 font-semibold text-amber-900 hover:bg-amber-100">
        Ask to join {match.name}
      </button>
    </div>
  );
};
