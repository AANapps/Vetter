// Add an action (src/lib/actions.ts): who it belongs to, what it does, a short form, or just type it and the AI fills
// the form. A preview shows exactly what it would do before anything is saved.
import React, { useMemo, useState } from 'react';
import { Loader2, Mail } from 'lucide-react';
import { AiSpark } from '../icons';
import type { CompanyModel } from '../../lib/companyModel';
import type { ChangeOp } from '../../lib/modelChanges';
import type { MapStore } from '../../lib/modelStore';
import { ACTION_TYPES, EMAIL, actionOps, actionType, draftFromNode, fillAction, owners, previewEmails, splitEmails, visibleFields, type ActionDraft, type FieldDef } from '../../lib/actions';
import { readSample, sheetIdOf, toolById, withLog, type ToolConnection } from '../../lib/connectors';
import { useTools, ConnectButton } from './ToolsPanel';
import { Modal, areaCls, ghostBtn, inputCls, primaryBtn } from './EntityForms';

interface Props {
  model: CompanyModel;
  store: MapStore;
  companyName: string;
  ownerId?: string;
  editId?: string;
  onClose: () => void;
  commit: (ops: ChangeOp[], summary: string) => Promise<void>;
  // "Something else": handed to the map's prompt, which can build whole processes
  onPrompt: (text: string) => void;
}

export function ActionBuilder({ model, store, companyName, ownerId, editId, onClose, commit, onPrompt }: Props) {
  const existing = editId ? model.nodes.find((n) => n.id === editId) : undefined;
  const [d, setD] = useState<ActionDraft>(() => (existing && draftFromNode(existing)) || { type: 'send-email', name: '', ownerId: ownerId ?? '', tool: '', values: { When: 'When I press Run', 'To.mode': 'typed', Sending: 'A separate email to each person' } });
  const [prompt, setPrompt] = useState('');
  const [busy, setBusy] = useState<string | null>(null);
  const [note, setNote] = useState('');
  const [error, setError] = useState('');
  const [rows, setRows] = useState<Record<string, string>[] | null>(null);
  const [preview, setPreview] = useState<ReturnType<typeof previewEmails> | null>(null);
  const tools = useTools(store);
  const people = useMemo(() => owners(model), [model]);
  const t = actionType(d.type)!;
  const set = (key: string, value: string) => setD((x) => ({ ...x, values: { ...x.values, [key]: value } }));
  const ownerName = people.find((p) => p.id === d.ownerId)?.name ?? '';
  const [ownerText, setOwnerText] = useState(ownerName);
  const sheetConn = tools.find((c) => c.provider === 'google-sheet');

  const fill = async () => {
    if (!prompt.trim()) return;
    setBusy('fill');
    setError('');
    const r = await fillAction(prompt, model, d);
    setBusy(null);
    if ('error' in r) return setError(r.error);
    const owner = people.find((p) => p.id === r.owner);
    setD((x) => ({ type: r.type, name: r.name || x.name, ownerId: owner?.id ?? x.ownerId, tool: r.tool || x.tool, values: { ...x.values, ...r.values } }));
    if (owner) setOwnerText(owner.name);
    setNote(r.reply);
    setPreview(null);
  };

  const loadRows = async (c: ToolConnection) => {
    const sheetId = sheetIdOf(d.values['To.sheet'] ?? d.values.Sheet ?? '');
    if (!sheetId) return setError('Paste the Google Sheet’s link first.');
    setBusy('rows');
    setError('');
    const r = await readSample(c, { limit: 20, sheetId });
    setBusy(null);
    if ('error' in r) return setError(r.error);
    setRows(r.records);
    await store.putDoc('mapTools', withLog({ ...c, lastUsed: new Date().toISOString() }, store.actor.name, `Read ${r.records.length} rows from a sheet (action preview)`));
    return r.records;
  };

  const runPreview = async () => {
    let data = rows ?? [];
    if (d.values['To.mode'] === 'sheet' && !rows) {
      if (!sheetConn) return setError('Connect Google Sheets to read the emails from the sheet.');
      data = (await loadRows(sheetConn)) ?? [];
    }
    setPreview(previewEmails(d.values, data));
  };

  const save = async () => {
    if (d.type === 'custom') {
      onPrompt(`${d.values.Describe ?? prompt}${ownerName ? ` (for ${ownerName})` : ''}`);
      return onClose();
    }
    setBusy('save');
    setError('');
    try {
      await commit(actionOps(model, d, store.actor, toolById(d.tool)?.label ?? '', existing?.id), `${existing ? 'Changed' : 'Added'} action "${d.name || t.label}"${ownerName ? ` for ${ownerName}` : ''}`);
      onClose();
    } catch (e) {
      setError((e as Error).message);
      setBusy(null);
    }
  };

  const columns = rows?.length ? Object.keys(rows[0]) : [];
  const fieldInput = (f: FieldDef) => {
    const v = d.values[f.key] ?? '';
    if (f.kind === 'select')
      return (
        <div className="flex flex-wrap gap-1">
          {f.options!.map((o) => (
            <button key={o} type="button" onClick={() => set(f.key, o)} className={`h-7 px-2.5 rounded-md border text-[12px] ${v === o ? 'border-indigo-400 bg-indigo-50 text-indigo-800' : 'border-slate-200 text-slate-600 hover:bg-slate-50'}`}>
              {o}
            </button>
          ))}
        </div>
      );
    if (f.kind === 'recipients') {
      const mode = d.values['To.mode'] ?? 'typed';
      const typed = splitEmails(d.values['To.list'] ?? '');
      return (
        <div className="space-y-2">
          <div className="flex gap-1">
            {[
              { id: 'typed', label: 'Type addresses' },
              { id: 'sheet', label: 'From a sheet column' },
            ].map((o) => (
              <button key={o.id} type="button" onClick={() => set('To.mode', o.id)} className={`h-7 px-2.5 rounded-md border text-[12px] ${mode === o.id ? 'border-indigo-400 bg-indigo-50 text-indigo-800' : 'border-slate-200 text-slate-600 hover:bg-slate-50'}`}>
                {o.label}
              </button>
            ))}
          </div>
          {mode === 'typed' ? (
            <>
              <textarea className={areaCls} rows={2} value={d.values['To.list'] ?? ''} onChange={(e) => set('To.list', e.target.value)} placeholder="Type or paste addresses, separated by commas or new lines" />
              {typed.length > 0 && (
                <div className="flex flex-wrap gap-1">
                  {typed.map((e) => (
                    <span key={e} className={`px-1.5 py-px rounded text-[11px] border ${EMAIL.test(e) ? 'border-slate-200 text-slate-700' : 'border-red-300 text-red-700'}`}>
                      {e}
                    </span>
                  ))}
                </div>
              )}
            </>
          ) : (
            <div className="grid grid-cols-[1fr_12rem] gap-2">
              <input className={inputCls} value={d.values['To.sheet'] ?? ''} onChange={(e) => (set('To.sheet', e.target.value), setRows(null))} placeholder="Google Sheet link" />
              {columns.length ? (
                <select className={inputCls} value={d.values['To.column'] ?? ''} onChange={(e) => set('To.column', e.target.value)}>
                  <option value="">Column with emails…</option>
                  {columns.map((c) => (
                    <option key={c}>{c}</option>
                  ))}
                </select>
              ) : (
                <input className={inputCls} value={d.values['To.column'] ?? ''} onChange={(e) => set('To.column', e.target.value)} placeholder="Column, e.g. Email" />
              )}
              <div className="col-span-2 text-[11.5px] text-slate-500">
                {sheetConn ? (
                  <button type="button" className="text-indigo-700 hover:underline" onClick={() => loadRows(sheetConn)} disabled={busy === 'rows'}>
                    {busy === 'rows' ? 'Reading…' : 'Read the sheet’s columns'}
                  </button>
                ) : (
                  <ConnectButton store={store} provider="google-sheet" companyName={companyName} connected={false} />
                )}
              </div>
            </div>
          )}
        </div>
      );
    }
    if (f.kind === 'textarea' || (f.kind === 'template' && f.key === 'Message')) return <textarea className={areaCls} rows={f.key === 'Message' ? 5 : 3} value={v} onChange={(e) => set(f.key, e.target.value)} placeholder={f.placeholder} />;
    if (f.kind === 'sheet') return <input className={inputCls} value={v} onChange={(e) => set(f.key, e.target.value)} placeholder="Google Sheet link" />;
    return <input className={inputCls} value={v} onChange={(e) => set(f.key, e.target.value)} placeholder={f.placeholder} />;
  };

  return (
    <Modal
      title={existing ? `Edit ${existing.name}` : 'Add an action'}
      onClose={onClose}
      wide
      footer={
        <>
          <span className="mr-auto text-[11.5px] text-slate-500">{error ? <span className="text-red-700">{error}</span> : d.type === 'custom' ? 'Corprax will set this up on the map for you to check.' : 'Saved to the map as planned. Running it live needs send access to the tool, which is coming next.'}</span>
          {d.type === 'send-email' && (
            <button className={`${ghostBtn} inline-flex items-center gap-1`} onClick={runPreview} disabled={!!busy}>
              <Mail className="w-3.5 h-3.5" /> Preview
            </button>
          )}
          <button className={primaryBtn} onClick={save} disabled={!!busy || store.readOnly}>
            {busy === 'save' ? 'Saving…' : d.type === 'custom' ? 'Set it up' : 'Save to the map'}
          </button>
        </>
      }
    >
      <div className="space-y-4">
        <form
          className="flex gap-2"
          onSubmit={(e) => {
            e.preventDefault();
            fill();
          }}
        >
          <input className={`${inputCls} h-9`} value={prompt} onChange={(e) => setPrompt(e.target.value)} placeholder="Or just type it, e.g. “Email everyone in the Clients sheet when their invoice is overdue”" autoFocus />
          <button className={`${primaryBtn} bg-gradient-to-r from-indigo-600 via-violet-600 to-fuchsia-600 hover:opacity-90 h-9 inline-flex items-center gap-1`} disabled={!prompt.trim() || !!busy}>
            {busy === 'fill' ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <AiSpark plain className="w-3.5 h-3.5" />} Fill in
          </button>
        </form>
        {note && <p className="text-[12px] text-slate-600 bg-slate-50 border border-slate-200 rounded-md px-2.5 py-1.5">{note}</p>}

        <div className="grid grid-cols-2 gap-3">
          <label className="block">
            <span className="block text-[11.5px] font-medium text-slate-600 mb-1">Belongs to</span>
            <input
              className={inputCls}
              list="action-owners"
              value={ownerText}
              onChange={(e) => {
                setOwnerText(e.target.value);
                const hit = people.find((p) => p.name.toLowerCase() === e.target.value.trim().toLowerCase());
                setD((x) => ({ ...x, ownerId: hit?.id ?? '' }));
              }}
              placeholder="Type a department, team or person"
            />
            <datalist id="action-owners">
              {people.map((p) => (
                <option key={p.id} value={p.name} />
              ))}
            </datalist>
          </label>
          <label className="block">
            <span className="block text-[11.5px] font-medium text-slate-600 mb-1">Name</span>
            <input className={inputCls} value={d.name} onChange={(e) => setD((x) => ({ ...x, name: e.target.value }))} placeholder={t.label} />
          </label>
        </div>

        <div>
          <span className="block text-[11.5px] font-medium text-slate-600 mb-1">What it does</span>
          <div className="grid grid-cols-4 gap-1.5">
            {ACTION_TYPES.map((a) => (
              <button
                key={a.id}
                type="button"
                onClick={() => (setD((x) => ({ ...x, type: a.id, tool: a.tools.includes(x.tool) ? x.tool : a.tools[0] ?? '' })), setPreview(null))}
                className={`text-left p-2 rounded-md border ${d.type === a.id ? 'border-indigo-400 bg-indigo-50' : 'border-slate-200 hover:bg-slate-50'}`}
              >
                <div className="text-[12.5px] font-medium text-slate-900">{a.label}</div>
                <div className="text-[11px] text-slate-500 leading-snug">{a.blurb}</div>
              </button>
            ))}
          </div>
        </div>

        {t.tools.length > 0 && (
          <div>
            <span className="block text-[11.5px] font-medium text-slate-600 mb-1">Runs in</span>
            <div className="flex flex-wrap items-start gap-1.5">
              {t.tools.map((id) => {
                const on = tools.some((c) => c.provider === id);
                return (
                  <button key={id} type="button" onClick={() => setD((x) => ({ ...x, tool: id }))} className={`h-7 px-2.5 rounded-md border text-[12px] ${d.tool === id ? 'border-indigo-400 bg-indigo-50 text-indigo-800' : 'border-slate-200 text-slate-600 hover:bg-slate-50'}`}>
                    {toolById(id)?.label ?? id}
                    {on && ' ✓'}
                  </button>
                );
              })}
              {d.tool && !tools.some((c) => c.provider === d.tool) && <ConnectButton store={store} provider={d.tool} companyName={companyName} connected={false} />}
            </div>
          </div>
        )}

        <div className="space-y-3">
          {visibleFields(t, d.values).map((f) => (
            <div key={f.key}>
              <span className="block text-[11.5px] font-medium text-slate-600 mb-1">{f.label}</span>
              {fieldInput(f)}
              {f.help && <p className="mt-0.5 text-[11px] text-slate-500">{f.help}</p>}
            </div>
          ))}
        </div>

        {preview && (
          <div className="rounded-md border border-slate-200 bg-slate-50 p-3 space-y-2">
            <div className="text-[12px] font-medium text-slate-800">
              {preview.emails.length ? `It would send ${preview.emails.length} email${preview.emails.length === 1 ? '' : 's'}${d.values['To.mode'] === 'sheet' ? ' (from the first 20 rows)' : ''}` : 'Nothing to send yet: add who it goes to.'}
              {preview.invalid.length > 0 && <span className="text-red-700"> · {preview.invalid.length} address{preview.invalid.length === 1 ? '' : 'es'} not valid: {preview.invalid.slice(0, 5).join(', ')}</span>}
            </div>
            {preview.emails.slice(0, 3).map((e, i) => (
              <div key={i} className="rounded border border-slate-200 bg-white p-2 text-[12px]">
                <div className="text-slate-500">To: {e.to.slice(0, 5).join(', ')}{e.to.length > 5 ? ` +${e.to.length - 5}` : ''}</div>
                <div className="font-medium text-slate-900">{e.subject || '(no subject)'}</div>
                <div className="whitespace-pre-wrap text-slate-700">{e.body}</div>
              </div>
            ))}
          </div>
        )}
      </div>
    </Modal>
  );
}
