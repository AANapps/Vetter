import React, { useState } from 'react';
import { Check, Link2, Mail, Monitor } from 'lucide-react';
import { BrandWordmark } from './Brand';

/**
 * Tests can't be taken on a phone (user, 2026-12-19): a Corprax page in the site's theme saying to open the link on a
 * computer, with the link to copy. Nothing is used up.
 */
// path: the test's own page, when it was started from a list. "Email me the link" opens their own mail app: Corprax sends
// nothing
export const PhoneBlock: React.FC<{ what?: string; path?: string; onClose?: () => void }> = ({ what = 'test', path, onClose }) => {
  const [copied, setCopied] = useState(false);
  const link = typeof window !== 'undefined' ? (path ? window.location.origin + path : window.location.href) : '';
  return (
    <div className="fixed inset-0 z-[70] bg-slate-50 flex flex-col" role="dialog" aria-modal="true" aria-labelledby="phone-title">
      <header className="h-14 px-5 flex items-center border-b border-slate-200 bg-white">
        <BrandWordmark size="sm" />
      </header>
      <main className="flex-1 overflow-y-auto flex items-center justify-center p-5">
        <div className="w-full max-w-sm bg-white border border-slate-200 rounded-2xl shadow-sm p-6 text-center space-y-4">
          <div className="mx-auto w-14 h-14 rounded-2xl bg-indigo-50 border border-indigo-100 flex items-center justify-center">
            <Monitor className="w-7 h-7 text-indigo-600" />
          </div>
          <div className="space-y-1.5">
            <h1 id="phone-title" className="text-lg font-bold text-slate-900">
              Open this {what} on a computer
            </h1>
            <p className="text-sm text-slate-600">
              Corprax {what}s run full screen on a laptop or desktop computer, so they can't be taken on a phone. Nothing has been used up: open the same link on a computer to start.
            </p>
          </div>
          {link && (
            <button
              onClick={() =>
                navigator.clipboard?.writeText(link).then(
                  () => setCopied(true),
                  () => {},
                )
              }
              className="w-full h-10 inline-flex items-center justify-center gap-2 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white text-sm font-semibold"
            >
              {copied ? <Check className="w-4 h-4" /> : <Link2 className="w-4 h-4" />}
              {copied ? 'Link copied' : 'Copy link'}
            </button>
          )}
          {link && (
            <a
              href={`mailto:?subject=${encodeURIComponent(`Corprax ${what} to open on a computer`)}&body=${encodeURIComponent(link)}`}
              className="w-full h-10 inline-flex items-center justify-center gap-2 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-slate-700 text-sm font-semibold"
            >
              <Mail className="w-4 h-4" />
              Email me the link
            </a>
          )}
          {onClose && (
            <button onClick={onClose} className="w-full h-10 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-slate-700 text-sm font-semibold">
              Close
            </button>
          )}
        </div>
      </main>
    </div>
  );
};
