import React, { useEffect, useRef, useState } from 'react';
import { CalendarClock, GraduationCap, Loader2, Phone, Send, X } from 'lucide-react';
import { DoneMark } from './icons';
import { Business } from '../types';
import { stopAiRun } from '../lib/aiRequest';
import { TrainingPlan, planTraining } from '../lib/trainingBuild';
import { TrainingRequest, overviewOf, saveTrainingRequest } from '../lib/trainingRequests';

/**
 * Training made to order (user, 2026-12-17): what the team needs becomes an overview of the training (lessons and what
 * each covers), changed by asking, and then "Book a call" with the Corprax team, who make it. Requests show in the admin
 * panel (Training requests) and on the company's Training page.
 */
export const TrainingRequestDialog: React.FC<{
  brief: string;
  business: Business;
  me: { uid: string; name: string; email: string };
  onClose: () => void;
  onNeedCredit: () => void;
  onSent: (r: TrainingRequest) => void;
}> = ({ brief, business, me, onClose, onNeedCredit, onSent }) => {
  const [plan, setPlan] = useState<TrainingPlan | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [change, setChange] = useState('');
  const [booking, setBooking] = useState(false);
  const [phone, setPhone] = useState('');
  const [times, setTimes] = useState('');
  const [people, setPeople] = useState('');
  const [notes, setNotes] = useState('');
  const [saving, setSaving] = useState(false);
  const [sent, setSent] = useState(false);
  const asked = useRef(false);

  const runPlan = async (text?: string) => {
    setBusy(true);
    setError('');
    const out = await planTraining(brief, business, text && plan ? { text, current: { summary: plan.summary, appName: plan.appName, product: plan.product, appBrief: plan.appBrief, wrapUp: plan.wrapUp, title: plan.title, lessons: plan.lessons.map((l, i) => ({ id: `l${i}`, ...l, steps: l.steps.map((s, j) => ({ id: `s${j}`, ...s })) })) } } : undefined);
    setBusy(false);
    if (!out.plan) {
      setError(out.error ?? 'Couldn’t draft the overview. Try again.');
      if (out.needsCredit) onNeedCredit();
      return;
    }
    setPlan(out.plan);
    setChange('');
  };
  useEffect(() => {
    if (asked.current) return;
    asked.current = true;
    runPlan();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const book = async () => {
    if (!plan) return;
    if (phone.replace(/[^\d]/g, '').length < 7) return setError('Add a phone number we can call.');
    setSaving(true);
    setError('');
    const r: TrainingRequest = {
      id: `tr-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`,
      businessId: business.id,
      companyName: business.name,
      uid: me.uid,
      name: me.name,
      email: me.email,
      phone: phone.trim().slice(0, 40),
      ...(times.trim() && { callTimes: times.trim().slice(0, 300) }),
      ...(notes.trim() && { notes: notes.trim().slice(0, 1500) }),
      ...(Number(people) > 0 && { people: Math.min(10000, Math.round(Number(people))) }),
      brief: brief.slice(0, 1000),
      overview: overviewOf(plan),
      status: 'new',
      createdAt: new Date().toISOString(),
    };
    try {
      await saveTrainingRequest(r);
      setSent(true);
      onSent(r);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Couldn’t send it. Try again.');
    }
    setSaving(false);
  };

  const steps = plan?.lessons.reduce((n, l) => n + l.steps.length, 0) ?? 0;
  return (
    <div className="fixed inset-0 z-[60] flex items-end sm:items-center justify-center sm:p-4 bg-slate-900/60 backdrop-blur-sm" role="dialog" aria-modal="true" aria-label="Training overview">
      <div className="bg-white sm:rounded-2xl rounded-t-2xl max-w-3xl w-full max-h-[calc(100dvh-2rem)] flex flex-col shadow-2xl">
        <div className="px-5 py-4 border-b border-slate-200 flex items-start justify-between gap-4">
          <div>
            <p className="text-[11px] font-semibold uppercase tracking-wider text-indigo-600 flex items-center gap-1">
              <GraduationCap className="w-3.5 h-3.5" /> Training overview
            </p>
            <h2 className="text-lg font-bold text-slate-900">{plan?.title || 'Drafting your training'}</h2>
            {plan && (
              <p className="text-xs text-slate-500">
                {plan.appName ? `In ${plan.appName} · ` : ''}
                {plan.lessons.length} lessons · {steps} steps · about {Math.round(plan.minutes)} minutes
              </p>
            )}
          </div>
          <button
            onClick={() => {
              if (busy) stopAiRun();
              onClose();
            }}
            aria-label="Close"
            className="p-1 text-slate-400 hover:text-slate-700"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-5 space-y-4">
          {sent ? (
            <div className="p-6 text-center space-y-2">
              <DoneMark className="w-10 h-10 text-emerald-600 mx-auto" />
              <p className="text-base font-bold text-slate-900">Call requested</p>
              <p className="text-sm text-slate-600 max-w-md mx-auto">
                The Corprax team will call you within two working days to go through “{plan?.title}” and make it for {business.name}. You'll find it under Training, Made for you.
              </p>
            </div>
          ) : (
            <>
              {!plan && busy && (
                <p className="flex items-center gap-2 text-sm text-slate-600">
                  <Loader2 className="w-4 h-4 animate-spin text-indigo-600" /> Drafting the lessons…
                </p>
              )}
              {plan && <p className="text-sm text-slate-700">{plan.summary}</p>}
              {plan?.lessons.map((l, i) => (
                <section key={i} className="p-4 rounded-xl border border-slate-200 space-y-1.5">
                  <h3 className="text-sm font-bold text-slate-900">
                    {i + 1}. {l.title}
                  </h3>
                  <p className="text-xs text-slate-600">{l.intro}</p>
                  <ul className="list-disc pl-5 space-y-0.5">
                    {l.steps.map((s, j) => (
                      <li key={j} className="text-sm text-slate-800">
                        {s.instruction}
                      </li>
                    ))}
                  </ul>
                </section>
              ))}
              {plan && busy && (
                <p className="flex items-center gap-2 text-sm text-slate-600">
                  <Loader2 className="w-4 h-4 animate-spin text-indigo-600" /> Changing the overview…
                </p>
              )}

              {booking && plan && (
                <section className="p-4 rounded-xl border border-indigo-200 bg-indigo-50/50 space-y-3">
                  <h3 className="text-sm font-bold text-slate-900 flex items-center gap-1.5">
                    <Phone className="w-4 h-4 text-indigo-600" /> Book a call about this training
                  </h3>
                  <div className="grid sm:grid-cols-2 gap-3 text-sm">
                    <label className="space-y-1">
                      <span className="text-xs font-semibold text-slate-700">Phone</span>
                      <input value={phone} onChange={(e) => setPhone(e.target.value)} type="tel" autoFocus placeholder="+44 7700 900123" className="w-full h-9 px-3 bg-white border border-slate-200 rounded-lg" />
                    </label>
                    <label className="space-y-1">
                      <span className="text-xs font-semibold text-slate-700">How many people</span>
                      <input value={people} onChange={(e) => setPeople(e.target.value.replace(/[^\d]/g, ''))} inputMode="numeric" placeholder="e.g. 12" className="w-full h-9 px-3 bg-white border border-slate-200 rounded-lg" />
                    </label>
                    <label className="space-y-1 sm:col-span-2">
                      <span className="text-xs font-semibold text-slate-700 flex items-center gap-1">
                        <CalendarClock className="w-3.5 h-3.5" /> When suits you
                      </span>
                      <input value={times} onChange={(e) => setTimes(e.target.value)} placeholder="e.g. weekday mornings, or Thursday after 2pm" className="w-full h-9 px-3 bg-white border border-slate-200 rounded-lg" />
                    </label>
                    <label className="space-y-1 sm:col-span-2">
                      <span className="text-xs font-semibold text-slate-700">Anything else</span>
                      <textarea value={notes} onChange={(e) => setNotes(e.target.value)} rows={2} placeholder="Your tools, deadlines, what the team finds hardest…" className="w-full px-3 py-2 bg-white border border-slate-200 rounded-lg" />
                    </label>
                  </div>
                  <p className="text-[11px] text-slate-500">
                    We'll call {me.name || 'you'} ({me.email}). Nothing is charged until you agree what's made.
                  </p>
                </section>
              )}
              {error && <p className="p-3 rounded-lg bg-amber-50 border border-amber-200 text-sm text-amber-950">{error}</p>}
            </>
          )}
        </div>

        <div className="px-5 py-4 border-t border-slate-200 space-y-3">
          {sent ? (
            <div className="flex justify-end">
              <button onClick={onClose} className="px-4 py-2 rounded-lg bg-indigo-600 text-white text-sm font-semibold hover:bg-indigo-700">
                Done
              </button>
            </div>
          ) : (
            <>
              {plan && !busy && !booking && (
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    if (change.trim()) runPlan(change.trim());
                  }}
                  className="flex gap-2"
                >
                  <input
                    value={change}
                    onChange={(e) => setChange(e.target.value)}
                    placeholder="Ask for a change: another lesson, less detail, our refund policy…"
                    className="flex-1 px-3 py-2 text-sm border border-slate-300 rounded-lg"
                  />
                  <button type="submit" disabled={!change.trim()} className="px-3 py-2 rounded-lg border border-slate-300 text-slate-700 disabled:opacity-40" aria-label="Change the overview">
                    <Send className="w-4 h-4" />
                  </button>
                </form>
              )}
              <div className="flex flex-wrap justify-end gap-2">
                {!plan && !busy && (
                  <button onClick={() => runPlan()} className="px-4 py-2 rounded-lg bg-indigo-600 text-white text-sm font-semibold hover:bg-indigo-700">
                    Try again
                  </button>
                )}
                {plan && !busy && !booking && (
                  <button onClick={() => setBooking(true)} className="px-5 py-2.5 rounded-lg bg-indigo-600 text-white text-sm font-semibold hover:bg-indigo-700 inline-flex items-center gap-1.5">
                    <Phone className="w-4 h-4" /> Book a call
                  </button>
                )}
                {booking && (
                  <>
                    <button onClick={() => setBooking(false)} className="px-4 py-2 rounded-lg border border-slate-300 text-sm font-semibold text-slate-700">
                      Back
                    </button>
                    <button onClick={book} disabled={saving} className="px-5 py-2.5 rounded-lg bg-indigo-600 text-white text-sm font-semibold hover:bg-indigo-700 disabled:opacity-50 inline-flex items-center gap-1.5">
                      <Phone className="w-4 h-4" /> {saving ? 'Sending…' : 'Request the call'}
                    </button>
                  </>
                )}
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
};
