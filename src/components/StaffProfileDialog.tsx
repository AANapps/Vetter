import React, { useEffect, useState } from 'react';
import { Building2, Camera, Check, Copy, X } from 'lucide-react';
import { OwnerMark } from './icons';
import { Pic } from './Pic';
import { Business } from '../types';
import { imageFromFile, isRealImage } from '../lib/imageUpload';

// The company account's profile, from Company profile in the account menu (user, 2026-12-07). The company has one owner,
// who alone changes its name, logo and details (in the company info editor); everyone else joined the company and sees
// it here as it is. Each person can still set their own photo
export const StaffProfileDialog: React.FC<{
  business: Business;
  ownerName: string;
  isOwner: boolean;
  me: { name: string; email: string; avatar: string; photo?: string };
  onPhoto: (photo: string | null) => void;
  // The owner (and the Corprax team): open the company info editor
  onEditCompany?: () => void;
  // The owner's link for colleagues: it opens sign-up on joining this company; the owner still approves each one
  inviteLink?: string;
  onClose: () => void;
}> = ({ business, ownerName, isOwner, me, onPhoto, onEditCompany, inviteLink, onClose }) => {
  const [error, setError] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  const facts = [
    ['Website', business.websiteUrl],
    ['Industry', business.industry],
    ['Headquarters', business.headquarters],
    ['Size', business.companySize && `${business.companySize} people`],
  ].filter(([, v]) => v);

  return (
    <div className="fixed inset-0 z-[70] flex items-center justify-center p-4 bg-slate-900/50 backdrop-blur-sm" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div role="dialog" aria-modal="true" aria-label="Company profile" className="relative bg-white rounded-2xl max-w-md w-full p-6 space-y-5 shadow-2xl max-h-[90vh] overflow-y-auto">
        <button type="button" onClick={onClose} aria-label="Close" className="absolute top-4 right-4 p-1.5 text-slate-400 hover:text-slate-700 rounded-lg hover:bg-slate-100">
          <X className="w-4 h-4" />
        </button>

        {/* The company: its picture, name and details */}
        <div className="flex items-center gap-4 pr-8">
          <span className="w-16 h-16 rounded-2xl overflow-hidden border border-slate-200 bg-white grid place-items-center shrink-0">
            {business.logo ? (
              <Pic src={business.logo} alt="" referrerPolicy="no-referrer" className={`w-full h-full ${isRealImage(business.logo) ? 'object-contain' : 'object-cover'}`} />
            ) : (
              <Building2 className="w-6 h-6 text-slate-400" />
            )}
          </span>
          <div className="min-w-0">
            <h2 className="text-lg font-bold text-slate-900 truncate">{business.name}</h2>
            <p className="text-xs text-slate-500 flex items-center gap-1">
              <OwnerMark className="w-3.5 h-3.5 text-amber-500" />
              Owner: {isOwner ? 'you' : ownerName || 'the person who set it up'}
            </p>
          </div>
        </div>
        {(facts.length > 0 || business.description) && (
          <div className="space-y-2 text-sm">
            {facts.map(([k, v]) => (
              <div key={k} className="flex gap-3">
                <span className="w-28 shrink-0 text-xs text-slate-500 pt-0.5">{k}</span>
                <span className="text-slate-800 break-words min-w-0">{v}</span>
              </div>
            ))}
            {business.description && <p className="text-slate-600 leading-relaxed whitespace-pre-line">{business.description}</p>}
          </div>
        )}
        {onEditCompany ? (
          <button type="button" onClick={onEditCompany} className="w-full h-10 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white text-sm font-semibold">
            Edit company
          </button>
        ) : (
          <p className="text-xs text-slate-500 bg-slate-50 border border-slate-200 rounded-lg px-3 py-2">
            Only the company owner can change its name, picture and details. Colleagues join with their work email; the owner approves them on Team.
          </p>
        )}

        {inviteLink && (
          <div className="space-y-1.5">
            <span className="text-xs font-semibold text-slate-700">Invite colleagues</span>
            <div className="flex gap-2">
              <input readOnly value={inviteLink} onFocus={(e) => e.target.select()} className="min-w-0 flex-1 px-3 py-2 text-xs bg-slate-50 border border-slate-200 rounded-lg text-slate-700" />
              <button
                type="button"
                onClick={() =>
                  navigator.clipboard.writeText(inviteLink).then(() => {
                    setCopied(true);
                    setTimeout(() => setCopied(false), 2000);
                  })
                }
                className="shrink-0 inline-flex items-center gap-1.5 h-9 px-3 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-700"
              >
                {copied ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <Copy className="w-3.5 h-3.5" />}
                {copied ? 'Copied' : 'Copy'}
              </button>
            </div>
            <p className="text-[11px] text-slate-500">They sign up from it to join {business.name}. You approve each one before they get in.</p>
          </div>
        )}

        {/* You, in the company: your own photo */}
        <div className="pt-4 border-t border-slate-200 flex items-center gap-3">
          <Pic src={me.avatar} alt={me.name} referrerPolicy="no-referrer" className="w-11 h-11 rounded-full object-cover bg-slate-100 shrink-0" />
          <span className="min-w-0 flex-1">
            <span className="block text-sm font-semibold text-slate-900 truncate">{me.name}</span>
            <span className="block text-xs text-slate-500 truncate">{me.email}</span>
          </span>
          <span className="shrink-0 text-right space-y-1">
            <label className="inline-flex items-center gap-1.5 h-8 px-2.5 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-700 cursor-pointer">
              <Camera className="w-3.5 h-3.5" />
              {busy ? 'Adding…' : me.photo ? 'Change your photo' : 'Add your photo'}
              <input
                type="file"
                accept="image/png,image/jpeg,image/webp,image/gif"
                className="sr-only"
                onChange={async (e) => {
                  const file = e.target.files?.[0];
                  e.target.value = '';
                  if (!file) return;
                  setBusy(true);
                  setError(null);
                  try {
                    onPhoto(await imageFromFile(file, { size: 256, square: true }));
                  } catch (err) {
                    setError(err instanceof Error ? err.message : 'That photo couldn’t be added.');
                  } finally {
                    setBusy(false);
                  }
                }}
              />
            </label>
            {me.photo && (
              <button type="button" onClick={() => onPhoto(null)} className="block ml-auto text-[11px] text-slate-500 hover:text-rose-700">
                Remove
              </button>
            )}
          </span>
        </div>
        {error && <p className="text-[11px] text-rose-700">{error}</p>}
      </div>
    </div>
  );
};
