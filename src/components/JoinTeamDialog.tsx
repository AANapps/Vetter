import React, { useEffect, useState } from 'react';
import { Building2, Clock, X } from 'lucide-react';
import { CompanyJoinPicker, JoinChoice } from './CompanyJoinPicker';
import type { TeamMember } from '../types';

/**
 * A job seeker asking to join their company's team (user, 2026-12-17). They stay a candidate account: the company can
 * send them work and training and they see its boards in Work, but they never get hiring. The company approves on its
 * Team page. Requests already sent are listed, and can be taken back.
 */
export const JoinTeamDialog: React.FC<{
  requests: TeamMember[];
  onRequest: (company: { id: string; name: string }) => void;
  onCancel: (request: TeamMember) => void;
  onClose: () => void;
}> = ({ requests, onRequest, onCancel, onClose }) => {
  const [pick, setPick] = useState<JoinChoice>(null);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);
  const already = !!pick && requests.some((r) => r.businessId === pick.id);
  return (
    <div className="fixed inset-0 z-[60] flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-sm" onClick={onClose}>
      <div role="dialog" aria-modal="true" aria-labelledby="join-team-title" className="w-full max-w-md bg-white rounded-2xl shadow-2xl overflow-hidden" onClick={(e) => e.stopPropagation()}>
        <div className="h-1" style={{ background: 'linear-gradient(90deg, #4f46e5 0%, #7c3aed 60%, #c026d3 100%)' }} />
        <div className="p-6 space-y-4">
          <div className="flex items-start gap-3">
            <span className="w-10 h-10 rounded-xl bg-indigo-50 text-indigo-600 grid place-items-center shrink-0">
              <Building2 className="w-5 h-5" />
            </span>
            <div className="min-w-0 flex-1">
              <h2 id="join-team-title" className="text-base font-bold text-slate-900">
                Join your company&rsquo;s team
              </h2>
              <p className="text-xs text-slate-600">
                Your company can then send you work and training, and you&rsquo;ll see its boards in Work. Your account stays yours, as a job seeker.
              </p>
            </div>
            <button onClick={onClose} aria-label="Close" className="p-1.5 -mr-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100">
              <X className="w-4 h-4" />
            </button>
          </div>
          <CompanyJoinPicker
            id="join-team-company"
            value={pick}
            onChange={setPick}
            inputClass="w-full px-3 py-2.5 bg-white border border-slate-300 rounded-lg text-sm text-slate-900 focus:outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-100"
          />
          <button
            disabled={!pick || already}
            onClick={() => {
              if (!pick) return;
              onRequest(pick);
              setPick(null);
            }}
            className="w-full h-10 rounded-full text-sm font-semibold text-white bg-indigo-600 hover:bg-indigo-700 disabled:opacity-40"
          >
            {already ? 'Request already sent' : 'Ask to join'}
          </button>
          {requests.length > 0 && (
            <div className="pt-4 border-t border-slate-100 space-y-2">
              <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">Waiting for approval</p>
              {requests.map((r) => (
                <div key={r.id} className="flex items-center gap-2 text-sm">
                  <Clock className="w-4 h-4 text-amber-500 shrink-0" />
                  <span className="flex-1 min-w-0 truncate text-slate-800">{r.companyName}</span>
                  <button onClick={() => onCancel(r)} className="text-xs font-semibold text-slate-500 hover:text-rose-700">
                    Take back
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
