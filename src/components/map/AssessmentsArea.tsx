// Job Assessments (Phase 5): job simulations built from the company's own workflows. The employer picks the workflow
// and the role, checks the tasks, and sends a link that expires; candidates work on a cleaned copy with practice data
// and never touch the map or any live system. People at the company review the answers.
import React, { useEffect, useState } from 'react';
import { Copy, Eye, Link2, Loader2, Trash2 } from 'lucide-react';
import { nodeById, type CompanyModel } from '../../lib/companyModel';
import type { MapSource, MapStore } from '../../lib/modelStore';
import type { Scenario } from '../../lib/simulation';
import { buildAssessment, loadSubmission, newToken, reviewSession, saveSession, sessionLink, stepsForRole, watchSessions, type AssessmentSession, type AssessmentSubmission } from '../../lib/assessments';
import { AssessmentView } from '../AssessmentPage';
import { useCollection } from './SimulationsArea';
import { Field, Modal, areaCls, ghostBtn, inputCls, primaryBtn } from './EntityForms';
import type { AppTab } from '../Navigation';

interface Props {
  model: CompanyModel;
  store: MapStore;
  source: MapSource;
  showDemo: boolean;
  canEdit: boolean;
  onGoTo: (tab: AppTab) => void;
}

type Draft = Omit<AssessmentSession, 'id' | 'companyId' | 'companyName' | 'createdBy' | 'createdAt' | 'expiresAtMs' | 'status' | 'candidateLabel'>;

export function AssessmentsArea({ model, store, source, showDemo, canEdit, onGoTo }: Props) {
  const flows = model.nodes.filter((n) => n.kind === 'workflow');
  const [wfId, setWfId] = useState(flows[0]?.id ?? '');
  const [roleId, setRoleId] = useState('');
  const [scnId, setScnId] = useState('');
  const [draft, setDraft] = useState<Draft | null>(null);
  const [label, setLabel] = useState('');
  const [days, setDays] = useState(7);
  const [error, setError] = useState('');
  const [preview, setPreview] = useState<AssessmentSession | null>(null);
  const [sessions, setSessions] = useState<AssessmentSession[]>([]);
  const [review, setReview] = useState<AssessmentSession | null>(null);
  const [created, setCreated] = useState<string | null>(null);
  const scenarios = useCollection<Scenario>(store, 'mapScenarios').filter((s) => s.workflowId === wfId);
  const company = source.kind === 'company' && !showDemo ? source : null;

  useEffect(() => {
    if (!company) return;
    return watchSessions(company.companyId, setSessions);
  }, [company?.companyId]);

  const roles = model.nodes.filter((n) => n.kind === 'role' && stepsForRole(model, wfId, n.id).size > 0);
  const build = async () => {
    setError('');
    try {
      const d = await buildAssessment(model, wfId, roleId || undefined, scenarios.find((s) => s.id === scnId));
      setDraft(d);
      setLabel(roleId ? `Candidate for ${nodeById(model, roleId)?.name}` : 'Candidate');
    } catch (e) {
      setError((e as Error).message);
      setDraft(null);
    }
  };
  const asSession = (d: Draft): AssessmentSession => ({
    ...d,
    id: newToken(),
    companyId: company?.companyId ?? 'preview',
    companyName: company?.companyName ?? model.name,
    candidateLabel: label || 'Candidate',
    createdBy: store.actor.uid,
    createdAt: new Date().toISOString(),
    expiresAtMs: Date.now() + days * 86400_000,
    status: 'open',
  });

  return (
    <div className="space-y-6 max-w-6xl">
      <p className="text-[12.5px] text-slate-500 max-w-3xl">
        Build a job simulation from one of your workflows. Candidates get a private link that expires; they work on a cleaned copy with practice data (no people's names, nothing live) and hand in once.
        People at your company review the answers. For Corprax's ready-made job simulations and tests, use{' '}
        <button className="text-indigo-700 hover:underline" onClick={() => onGoTo('business-jobs')}>
          Hiring → Jobs
        </button>
        .
      </p>

      <div className="rounded-lg border border-slate-200 bg-white p-4 space-y-3">
        <div className="grid grid-cols-4 gap-3">
          <Field label="Workflow">
            <select value={wfId} onChange={(e) => (setWfId(e.target.value), setRoleId(''), setScnId(''), setDraft(null))} className="w-full h-8 pl-2 text-[12.5px]">
              {flows.map((f) => (
                <option key={f.id} value={f.id}>
                  {f.name}
                </option>
              ))}
            </select>
          </Field>
          <Field label="Role the candidate would do">
            <select value={roleId} onChange={(e) => (setRoleId(e.target.value), setDraft(null))} className="w-full h-8 pl-2 text-[12.5px]">
              <option value="">Every step</option>
              {roles.map((r) => (
                <option key={r.id} value={r.id}>
                  {r.name}
                </option>
              ))}
            </select>
          </Field>
          <Field label="Practice data from scenario" hint="Simulations → scenarios">
            <select value={scnId} onChange={(e) => (setScnId(e.target.value), setDraft(null))} className="w-full h-8 pl-2 text-[12.5px]">
              <option value="">None (write it below)</option>
              {scenarios.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name}
                </option>
              ))}
            </select>
          </Field>
          <div className="flex items-end">
            <button className={primaryBtn} onClick={build} disabled={!wfId}>
              Build tasks
            </button>
          </div>
        </div>
        {error && <p className="text-[12.5px] text-red-700">{error}</p>}
        {draft && (
          <div className="space-y-3 border-t border-slate-100 pt-3">
            <Field label="Title">
              <input className={inputCls} value={draft.title} onChange={(e) => setDraft({ ...draft, title: e.target.value })} />
            </Field>
            <Field label="Practice data (synthetic: never real customer or company data)">
              <textarea className={`${areaCls} font-mono text-[12px]`} rows={4} value={draft.syntheticData} onChange={(e) => setDraft({ ...draft, syntheticData: e.target.value })} placeholder={'Customer: C-1042 (made up)\nRefund requested: £320\nOrder: #A-7781, delivered late'} />
            </Field>
            <div>
              <div className="mb-1 text-[11px] font-medium text-slate-500">Tasks ({draft.tasks.length})</div>
              {draft.tasks.map((t, i) => (
                <div key={t.id} className="flex gap-2 mb-1.5">
                  <span className="w-6 pt-1.5 text-right font-mono text-[11px] text-slate-500">{i + 1}</span>
                  <textarea aria-label={`Task ${i + 1}`} className={areaCls} rows={2} value={t.prompt} onChange={(e) => setDraft({ ...draft, tasks: draft.tasks.map((x, j) => (j === i ? { ...x, prompt: e.target.value } : x)) })} />
                  <span className="pt-1.5 font-mono text-[10px] uppercase text-slate-500 w-12">{t.kind}</span>
                  <button aria-label={`Remove task ${i + 1}`} onClick={() => setDraft({ ...draft, tasks: draft.tasks.filter((_, j) => j !== i) })} className="p-1 text-slate-400 hover:text-red-700">
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              ))}
            </div>
            <div className="grid grid-cols-[1fr_8rem_auto_auto] gap-3 items-end">
              <Field label="Who it's for (only you see this)">
                <input className={inputCls} value={label} onChange={(e) => setLabel(e.target.value)} />
              </Field>
              <Field label="Expires after (days)">
                <input type="number" min={1} max={30} className={inputCls} value={days} onChange={(e) => setDays(Math.min(30, Math.max(1, Number(e.target.value) || 1)))} />
              </Field>
              <button className={`${ghostBtn} inline-flex items-center gap-1`} onClick={() => setPreview(asSession(draft))}>
                <Eye className="w-3.5 h-3.5" /> Preview as candidate
              </button>
              <button
                className={`${primaryBtn} inline-flex items-center gap-1`}
                disabled={!company || !canEdit || !draft.tasks.length}
                title={company ? '' : 'Candidate links need your own company map (not the demo) on a site with accounts'}
                onClick={async () => {
                  try {
                    const s = asSession(draft);
                    await saveSession(s);
                    setCreated(s.id);
                    setDraft(null);
                  } catch (e) {
                    setError((e as Error).message);
                  }
                }}
              >
                <Link2 className="w-3.5 h-3.5" /> Create link
              </button>
            </div>
            {!company && <p className="text-[11.5px] text-amber-700">Preview works here; candidate links need your own company map on a site with company accounts.</p>}
          </div>
        )}
        {created && (
          <div className="rounded-md border border-emerald-300 bg-emerald-50 p-3 text-[12.5px] text-emerald-700 flex items-center gap-2">
            Link created. Send it to the candidate:
            <code className="font-mono text-[11.5px] truncate">{sessionLink(created)}</code>
            <button className={`${ghostBtn} ml-auto inline-flex items-center gap-1`} onClick={() => navigator.clipboard?.writeText(sessionLink(created))}>
              <Copy className="w-3.5 h-3.5" /> Copy
            </button>
          </div>
        )}
      </div>

      {company && (
        <div className="rounded-lg border border-slate-200 bg-white">
          <div className="px-4 py-2 border-b border-slate-200 text-[12.5px] font-semibold text-slate-800">Sent</div>
          {sessions.length === 0 ? (
            <p className="px-4 py-3 text-[12.5px] text-slate-500">None yet.</p>
          ) : (
            <table className="w-full text-[12.5px]">
              <tbody className="divide-y divide-slate-100">
                {sessions.map((s) => {
                  const expired = Date.now() > s.expiresAtMs;
                  return (
                    <tr key={s.id}>
                      <td className="px-4 py-2">
                        <div className="font-medium text-slate-900">{s.title}</div>
                        <div className="text-[11.5px] text-slate-500">{s.candidateLabel}</div>
                      </td>
                      <td className="px-4 py-2 text-slate-700">{s.status === 'closed' ? 'Closed' : expired ? 'Expired' : `Open until ${new Date(s.expiresAtMs).toLocaleDateString('en-GB')}`}</td>
                      <td className="px-4 py-2 text-slate-700">{s.review ? `Reviewed${s.review.score !== null ? `: ${s.review.score}/100` : ''}` : 'Not reviewed'}</td>
                      <td className="px-4 py-2">
                        <div className="flex gap-2 justify-end">
                          <button className="text-indigo-700 hover:underline" onClick={() => navigator.clipboard?.writeText(sessionLink(s.id))}>
                            Copy link
                          </button>
                          <button className="text-indigo-700 hover:underline" onClick={() => setReview(s)}>
                            Answers
                          </button>
                          {s.status === 'open' && canEdit && (
                            <button className="text-slate-500 hover:underline" onClick={() => reviewSession(s.id, s.review ?? { score: null, notes: '', by: store.actor.name, at: new Date().toISOString() }, 'closed')}>
                              Close
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          )}
        </div>
      )}

      {preview && (
        <Modal title="Candidate preview" wide onClose={() => setPreview(null)}>
          <AssessmentView session={preview} preview onSubmit={async () => {}} />
        </Modal>
      )}
      {review && <ReviewDialog session={review} reviewer={store.actor.name} canEdit={canEdit} onClose={() => setReview(null)} />}
    </div>
  );
}

function ReviewDialog({ session, reviewer, canEdit, onClose }: { session: AssessmentSession; reviewer: string; canEdit: boolean; onClose: () => void }) {
  const [sub, setSub] = useState<AssessmentSubmission | null | undefined>(undefined);
  const [notes, setNotes] = useState(session.review?.notes ?? '');
  const [score, setScore] = useState<string>(session.review?.score?.toString() ?? '');
  const [saved, setSaved] = useState(false);
  useEffect(() => {
    loadSubmission(session.id).then(setSub);
  }, [session.id]);
  return (
    <Modal
      wide
      title={`${session.title} · ${session.candidateLabel}`}
      onClose={onClose}
      footer={
        canEdit && sub ? (
          <>
            {saved && <span className="mr-auto text-[12px] text-emerald-700">Review saved.</span>}
            <button
              className={primaryBtn}
              onClick={async () => {
                await reviewSession(session.id, { score: score === '' ? null : Math.max(0, Math.min(100, Number(score))), notes, by: reviewer, at: new Date().toISOString() });
                setSaved(true);
              }}
            >
              Save review
            </button>
          </>
        ) : undefined
      }
    >
      {sub === undefined ? (
        <Loader2 className="mx-auto w-5 h-5 animate-spin text-slate-400" />
      ) : sub === null ? (
        <p className="text-[12.5px] text-slate-500">Not handed in yet.</p>
      ) : (
        <div className="space-y-4">
          <p className="text-[12px] text-slate-500">
            Handed in by <b className="text-slate-800">{sub.candidateName}</b> on {new Date(sub.submittedAt).toLocaleString('en-GB')} (started {new Date(sub.startedAt).toLocaleTimeString('en-GB')}). Reviewed by people at your company: Corprax doesn't mark
            these automatically.
          </p>
          {session.tasks.map((t, i) => (
            <div key={t.id}>
              <div className="text-[12.5px] font-medium text-slate-900">
                {i + 1}. {t.prompt}
              </div>
              <div className="mt-1 whitespace-pre-wrap rounded-md bg-slate-50 border border-slate-200 p-2 text-[12.5px] text-slate-700">{sub.answers[t.id] || '—'}</div>
            </div>
          ))}
          <div className="grid grid-cols-[1fr_8rem] gap-3">
            <Field label="Notes">
              <textarea className={areaCls} rows={3} value={notes} onChange={(e) => setNotes(e.target.value)} disabled={!canEdit} />
            </Field>
            <Field label="Score (0–100)">
              <input type="number" min={0} max={100} className={inputCls} value={score} onChange={(e) => setScore(e.target.value)} disabled={!canEdit} />
            </Field>
          </div>
        </div>
      )}
    </Modal>
  );
}
