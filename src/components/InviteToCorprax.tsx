import React, { useEffect, useRef, useState } from 'react';
import { Check, Copy, Mail, X } from 'lucide-react';
import { candidateOrigin } from '../lib/hireHost';

/**
 * A company inviting someone not on Corprax yet (user, 2026-12-18): the invitation to send them, by email or copied.
 * It tells them the account is their own, with access to every company on Corprax, not only the one inviting them.
 */
export const inviteMessage = (company: string, email: string) => {
  const link = `${candidateOrigin()}/?auth=sign-up&role=candidate`;
  return {
    subject: `${company} invited you to join its team on Corprax`,
    body: [
      'Hi,',
      '',
      `${company} has invited you to join its team on Corprax, where the team plans its work, training and tests.`,
      '',
      `Create your free account with this address (${email}) and the invitation will be waiting on your home page:`,
      link,
      '',
      `Your Corprax account is your own. As well as ${company}'s team, it gives you access to every company on Corprax: see their jobs, take their tests and simulations to build your profile, apply, and join other companies' teams when they invite you.`,
      '',
      `${company}`,
    ].join('\n'),
  };
};

export const InviteToCorprax: React.FC<{ email: string; company: string; onClose: () => void }> = ({ email, company, onClose }) => {
  const { subject, body } = inviteMessage(company, email);
  const [copied, setCopied] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    ref.current?.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
  }, [email]);
  const copy = () =>
    navigator.clipboard?.writeText(`${subject}\n\n${body}`).then(() => {
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    });
  return (
    <div ref={ref} className="rounded-xl border border-indigo-200 bg-indigo-50/40 p-4 space-y-3">
      <div className="flex items-start gap-2">
        <div className="flex-1 min-w-0">
          <div className="text-sm font-semibold text-slate-900">Invite {email} to Corprax</div>
          <div className="text-xs text-slate-500">They're on your team's list. Send them this so they can sign up and accept.</div>
        </div>
        <button onClick={onClose} aria-label="Close" className="p-1 rounded text-slate-400 hover:text-slate-900">
          <X className="w-4 h-4" />
        </button>
      </div>
      <div className="rounded-lg bg-white border border-slate-200 p-3 text-xs text-slate-700 whitespace-pre-wrap max-h-56 overflow-y-auto">
        <div className="font-semibold text-slate-900 mb-2">{subject}</div>
        {body}
      </div>
      <p className="text-[11px] text-slate-500">
        The invitation says their account gives them access to every company on Corprax, not only {company}: jobs, tests and other teams' invitations.
      </p>
      <div className="flex flex-wrap gap-2">
        <a
          href={`mailto:${encodeURIComponent(email)}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`}
          className="h-9 px-4 rounded-full bg-indigo-600 hover:bg-indigo-700 text-white text-sm font-semibold inline-flex items-center gap-1.5"
        >
          <Mail className="w-4 h-4" />
          Email it
        </a>
        <button onClick={copy} className="h-9 px-4 rounded-full border border-slate-300 bg-white text-sm font-semibold text-slate-700 hover:bg-slate-50 inline-flex items-center gap-1.5">
          {copied ? <Check className="w-4 h-4 text-emerald-600" /> : <Copy className="w-4 h-4" />}
          {copied ? 'Copied' : 'Copy'}
        </button>
      </div>
    </div>
  );
};
