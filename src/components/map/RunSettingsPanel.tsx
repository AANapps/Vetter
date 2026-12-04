// An automation's "How it runs" (user, 2026-12-04): how often, what it watches in the tool that starts it, where it
// creates things and which fields go where, duplicates and errors. Shown in the automation pop-up, below the lane view.
import React, { useEffect, useState } from 'react';
import { Clock, Plus, X } from 'lucide-react';
import type { CompanyModel } from '../../lib/companyModel';
import { parseWhen, DAY_NAMES, isScheduled, whenText } from '../../lib/schedule';
import { DUPLICATES, FREQUENCIES, ON_ERROR, canBeInstant, readRunSettings, sourceHint, type Duplicates, type OnError, type RunSettings } from '../../lib/runSettings';
import { inputCls, primaryBtn } from './EntityForms';

interface Props {
  model: CompanyModel;
  flowId: string;
  canEdit: boolean;
  // Each change as it's made (the checklist follows it, and a draft keeps it until applied)
  onChange: (s: RunSettings) => void;
  // Saving it on its own; left out for a draft, which saves it with Apply
  onSave?: (s: RunSettings) => void;
  // For a draft: what was asked for, read for when it runs when the AI didn't write it down
  prompt?: string;
  // A sentence about when it runs, from the lane view's talk bar
  said?: { text: string; nonce: number } | null;
  // The form is behind "Edit details" (user, 2026-12-04: say it instead); shown as a summary otherwise
  open: boolean;
  onOpen: (open: boolean) => void;
}

// Outside the panel, so typing doesn't remount the inputs
function Row({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="grid gap-1 sm:grid-cols-[9rem_minmax(0,1fr)] sm:items-center">
      <span className="text-[11.5px] font-medium text-slate-600">{label}</span>
      <div className="min-w-0">{children}</div>
    </div>
  );
}

export const RunSettingsPanel = React.forwardRef<HTMLElement, Props>(function RunSettingsPanel({ model, flowId, canEdit, onChange, onSave, prompt, said, open, onOpen }, ref) {
  const [s, setS] = useState<RunSettings>(() => readRunSettings(model, flowId, prompt));
  const [dirty, setDirty] = useState(false);
  useEffect(() => {
    setS(readRunSettings(model, flowId, prompt));
    setDirty(false);
    // A new version of the map (saved) starts the form again
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [flowId, model.version]);
  const up = (patch: Partial<RunSettings>) => {
    const next = { ...s, ...patch };
    setS(next);
    setDirty(true);
    onChange(next);
  };
  const heard = React.useRef(said?.nonce);
  useEffect(() => {
    if (!said || heard.current === said.nonce) return;
    heard.current = said.nonce;
    const w = parseWhen(said.text);
    if (w) up(w);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [said]);
  const instantOk = canBeInstant(model, s.source);
  const scheduled = isScheduled(s.frequency);
  const sheet = /excel|sheet|csv|airtable/i.test(s.source);
  const fields = s.fields.length ? s.fields : [{ from: '', to: '' }];
  const setField = (i: number, patch: Partial<{ from: string; to: string }>) => up({ fields: fields.map((f, j) => (j === i ? { ...f, ...patch } : f)) });
  const sel = `${inputCls} w-auto`;
  const mapped = s.fields.filter((f) => f.from.trim() && f.to.trim());
  const summary: [string, string][] = [
    ['When', s.frequency === 'instant' ? (s.source ? `Instantly, as it happens in ${s.source}` : 'Instantly, as it happens') : whenText(s)],
    ...(s.source ? ([['Watches', [s.watches || s.source, s.newMeans].filter(Boolean).join(' · ')], ['Match on', s.matchOn]] as [string, string][]) : []),
    ['Creates in', s.target],
    ['Fields', mapped.map((f) => `${f.from} → ${f.to}`).join(', ')],
    ['If it exists', DUPLICATES[s.duplicates]],
    ['If a step fails', ON_ERROR[s.onError]],
  ];

  return (
    <section ref={ref} className="mt-4 rounded-lg border border-slate-200 bg-white p-3.5 scroll-mt-4">
      <div className="flex flex-wrap items-center gap-2">
        <Clock className="w-4 h-4 text-sky-600" />
        <h3 className="text-[13px] font-semibold text-slate-900">How it runs</h3>
        {dirty && <span className="text-[11px] text-amber-700">Not saved yet</span>}
        <button type="button" className="ml-auto text-[12px] text-slate-500 hover:text-slate-900 underline underline-offset-2" onClick={() => onOpen(!open)}>
          {open ? 'Hide details' : canEdit ? 'Edit details' : 'Details'}
        </button>
        {open && dirty && onSave && canEdit && (
          <button className={primaryBtn} onClick={() => (onSave(s), setDirty(false))}>
            Save
          </button>
        )}
      </div>
      {!open && (
        <dl className="mt-2.5 grid gap-x-3 gap-y-1 text-[12.5px] sm:grid-cols-[7.5rem_minmax(0,1fr)]">
          {summary.map(([k, v]) => (
            <React.Fragment key={k}>
              <dt className="text-slate-500">{k}</dt>
              <dd className={`min-w-0 break-words ${v ? 'text-slate-900' : 'text-slate-400'}`}>{v || 'Not set'}</dd>
            </React.Fragment>
          ))}
        </dl>
      )}
      {open && (
      <fieldset disabled={!canEdit} className="mt-3 space-y-2.5">
        <Row label="How often">
          <div className="flex flex-wrap items-center gap-2">
            <select className={sel} value={s.frequency} onChange={(e) => up({ frequency: e.target.value as RunSettings['frequency'] })}>
              {FREQUENCIES.map((f) => (
                <option key={f.id} value={f.id} disabled={f.id === 'instant' && !instantOk}>
                  {f.id === 'instant' ? (s.source ? `Instantly, as it happens in ${s.source}` : 'Instantly, as it happens') : f.label}
                  {f.id === 'instant' && !instantOk ? ' (not possible)' : ''}
                </option>
              ))}
            </select>
            {s.frequency === 'weekly' && (
              <span className="flex flex-wrap gap-1">
                {DAY_NAMES.map((d, i) => {
                  const on = s.weekdays.includes(i);
                  return (
                    <button
                      type="button"
                      key={d}
                      aria-pressed={on}
                      title={d}
                      onClick={() => up({ weekdays: on ? (s.weekdays.length > 1 ? s.weekdays.filter((x) => x !== i) : s.weekdays) : [...s.weekdays, i].sort() })}
                      className={`h-7 w-9 rounded-md border text-[11.5px] font-medium ${on ? 'border-sky-600 bg-sky-50 text-sky-800' : 'border-slate-200 text-slate-500 hover:border-slate-300'}`}
                    >
                      {d.slice(0, 3)}
                    </button>
                  );
                })}
              </span>
            )}
            {s.frequency === 'every' && (
              <label className="flex items-center gap-1 text-[12px] text-slate-600">
                every
                <input type="number" min={2} max={30} value={s.days} onChange={(e) => up({ days: Math.max(2, Math.min(30, Number(e.target.value) || 2)) })} className={`${inputCls} w-14`} />
                days
              </label>
            )}
            {scheduled && (
              <label className="flex items-center gap-1 text-[12px] text-slate-600">
                at
                <input type="time" value={s.time.padStart(5, '0')} onChange={(e) => up({ time: e.target.value.replace(/^0(\d)/, '$1') || '9:00' })} className={`${inputCls} w-24`} />
              </label>
            )}
          </div>
          <p className="mt-1 text-[11px] text-slate-500">
            {scheduled ? `${whenText(s)}: picks up everything new since the last run.` : s.frequency === 'instant' ? 'Runs for each new item the moment it comes in.' : 'Checks for anything new since the last check, and runs once for each.'}
          </p>
        </Row>
        {s.source && (
          <>
            <Row label={`Watches in ${s.source}`}>
              <input className={inputCls} value={s.watches} onChange={(e) => up({ watches: e.target.value })} placeholder={sheet ? 'e.g. Leads.xlsx › Sheet1 › table “Leads”' : `e.g. which ${s.source} list, inbox or record type`} />
            </Row>
            <Row label="Counts as new">
              <input className={inputCls} value={s.newMeans} onChange={(e) => up({ newMeans: e.target.value })} placeholder="e.g. A new row is added" />
            </Row>
            <Row label="Match on">
              <input className={inputCls} value={s.matchOn} onChange={(e) => up({ matchOn: e.target.value })} placeholder={sheet ? 'A column that tells rows apart, e.g. Email or Lead ID' : 'e.g. its ID or email'} />
            </Row>
            <p className="rounded-md bg-sky-50 px-2.5 py-1.5 text-[11.5px] leading-snug text-sky-900">{sourceHint(model, s.source)}</p>
          </>
        )}
        <Row label="Creates in">
          <input className={inputCls} value={s.target} onChange={(e) => up({ target: e.target.value })} placeholder="e.g. Sales board › New leads group" />
        </Row>
        <Row label="Fields">
          <div className="space-y-1.5">
            {fields.map((f, i) => (
              <div key={i} className="flex items-center gap-1.5">
                <input className={inputCls} value={f.from} onChange={(e) => setField(i, { from: e.target.value })} placeholder={s.source ? `From ${s.source}, e.g. Company` : 'From, e.g. Company'} aria-label="From" />
                <span className="text-slate-400">→</span>
                <input className={inputCls} value={f.to} onChange={(e) => setField(i, { to: e.target.value })} placeholder={s.target ? `In ${s.target.split('›')[0].trim()}, e.g. Item name` : 'Into, e.g. Item name'} aria-label="Into" />
                <button type="button" className="shrink-0 p-1 text-slate-400 hover:text-rose-700" title="Remove" onClick={() => up({ fields: fields.filter((_, j) => j !== i) })}>
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>
            ))}
            <button type="button" className="inline-flex items-center gap-1 text-[11.5px] font-medium text-slate-600 hover:text-slate-900" onClick={() => up({ fields: [...fields, { from: '', to: '' }] })}>
              <Plus className="w-3.5 h-3.5" /> Add a field
            </button>
          </div>
        </Row>
        <Row label="If it already exists">
          <select className={sel} value={s.duplicates} onChange={(e) => up({ duplicates: e.target.value as Duplicates })}>
            {Object.entries(DUPLICATES).map(([k, v]) => (
              <option key={k} value={k}>
                {v}
              </option>
            ))}
          </select>
        </Row>
        <Row label="If a step fails">
          <select className={sel} value={s.onError} onChange={(e) => up({ onError: e.target.value as OnError })}>
            {Object.entries(ON_ERROR).map(([k, v]) => (
              <option key={k} value={k}>
                {v}
              </option>
            ))}
          </select>
        </Row>
      </fieldset>
      )}
      <p className="mt-3 text-[11px] text-slate-400">Corprax doesn’t run automations by itself yet. These settings are saved on your map, ready for when it does.</p>
    </section>
  );
});
