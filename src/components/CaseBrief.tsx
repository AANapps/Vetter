import React, { useState } from 'react';
import { Briefcase, ChevronDown, ChevronRight, FileSpreadsheet } from 'lucide-react';
import { TestScenario } from '../types';
import { parseCsv } from '../lib/csv';

// The situation a simulation plays out in, with the files the candidate is handed
export const CaseBrief: React.FC<{ scenario: TestScenario; defaultOpen?: boolean }> = ({ scenario, defaultOpen = false }) => {
  const [open, setOpen] = useState(defaultOpen);
  const [file, setFile] = useState<string | null>(null);
  return (
    <div className="border border-slate-200 bg-indigo-50 rounded-lg text-xs">
      <button onClick={() => setOpen((o) => !o)} className="w-full flex items-center justify-between gap-2 px-3 py-2 text-left" aria-expanded={open}>
        <span className="flex items-center gap-2 font-semibold text-slate-800">
          <Briefcase className="w-3.5 h-3.5 text-slate-800" />
          Your role: {scenario.role} at {scenario.company}
        </span>
        {open ? <ChevronDown className="w-3.5 h-3.5 text-slate-800" /> : <ChevronRight className="w-3.5 h-3.5 text-slate-800" />}
      </button>
      {open && (
        <div className="px-3 pb-3 space-y-3">
          <p className="text-slate-700 leading-relaxed whitespace-pre-wrap">{scenario.brief}</p>
          {scenario.people && scenario.people.length > 0 && (
            <div className="space-y-1.5">
              <div className="font-semibold text-slate-800">Who you work with</div>
              <ul className="grid sm:grid-cols-2 gap-x-4 gap-y-1">
                {scenario.people.map((p) => (
                  <li key={p.email} className="text-slate-700 truncate" title={p.email}>
                    <span className="font-medium text-slate-900">{p.name}</span>, {p.role}
                  </li>
                ))}
              </ul>
            </div>
          )}
          {scenario.files && scenario.files.length > 0 && (
            <div className="space-y-1.5">
              <div className="font-semibold text-slate-800">Files shared with you</div>
              {scenario.files.map((f) => (
                <React.Fragment key={f.name}>
                <button
                  onClick={() => setFile(file === f.name ? null : f.name)}
                  aria-expanded={file === f.name}
                  className="w-full flex items-center justify-between gap-2 px-2.5 py-1.5 bg-white border border-slate-200 rounded hover:border-indigo-400 text-left"
                  title="Look at the file. In the test you import it into the spreadsheet or the database."
                >
                  <span className="flex items-center gap-1.5 font-mono text-slate-800">
                    <FileSpreadsheet className="w-3.5 h-3.5 text-emerald-600" />
                    {f.name}
                  </span>
                  <span className="text-slate-400">{Math.max(parseCsv(f.content).length - 1, 0)} rows &middot; {file === f.name ? 'hide' : 'view'}</span>
                </button>
                {file === f.name && <pre className="max-h-56 overflow-auto p-2.5 bg-white border border-slate-200 rounded font-mono text-[11px] text-slate-800 whitespace-pre">{f.content}</pre>}
                </React.Fragment>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
};
