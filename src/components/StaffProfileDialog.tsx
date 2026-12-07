import React, { useEffect, useState } from 'react';
import { Building2, Camera, X } from 'lucide-react';
import { Pic } from './Pic';
import { imageFromFile, isRealImage } from '../lib/imageUpload';

const inputClass = 'w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-lg text-slate-900 focus:outline-none focus:ring-1 focus:ring-indigo-500';

// A company person's own profile (user, 2026-12-07): their photo, name and job title, kept on their account, and a way
// in to the company's details for whoever may change them
export const StaffProfileDialog: React.FC<{
  name: string;
  title: string;
  email: string;
  photo?: string;
  avatar: string;
  company?: { name: string; logo: string };
  onSave: (details: { name: string; title: string }) => void;
  onPhoto: (photo: string | null) => void;
  // Owners (and the Corprax team): open the company's info editor
  onEditCompany?: () => void;
  onClose: () => void;
}> = ({ name, title, email, photo, avatar, company, onSave, onPhoto, onEditCompany, onClose }) => {
  const [details, setDetails] = useState({ name, title });
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  const changed = details.name.trim() !== name || details.title.trim() !== title;
  return (
    <div className="fixed inset-0 z-[70] flex items-center justify-center p-4 bg-slate-900/50 backdrop-blur-sm" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <form
        role="dialog"
        aria-modal="true"
        aria-label="Your profile"
        onSubmit={(e) => {
          e.preventDefault();
          if (!details.name.trim()) return;
          onSave({ name: details.name.trim(), title: details.title.trim() });
          onClose();
        }}
        className="relative bg-white rounded-2xl max-w-md w-full p-6 space-y-5 shadow-2xl max-h-[90vh] overflow-y-auto"
      >
        <button type="button" onClick={onClose} aria-label="Close" className="absolute top-4 right-4 p-1.5 text-slate-400 hover:text-slate-700 rounded-lg hover:bg-slate-100">
          <X className="w-4 h-4" />
        </button>
        <h2 className="text-lg font-bold text-slate-900">Your profile</h2>

        {/* Photo: upload (cropped square and shrunk) or take it off */}
        <div className="flex items-center gap-4">
          <Pic src={avatar} alt={name} referrerPolicy="no-referrer" className="w-20 h-20 rounded-full object-cover bg-slate-100 shrink-0" />
          <div className="space-y-1.5">
            <label className="inline-flex items-center gap-1.5 h-9 px-3 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-700 cursor-pointer">
              <Camera className="w-3.5 h-3.5" />
              {busy ? 'Adding…' : photo ? 'Change photo' : 'Add a photo'}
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
            {photo && (
              <button type="button" onClick={() => onPhoto(null)} className="block text-xs text-slate-500 hover:text-rose-700">
                Remove photo
              </button>
            )}
            {error && <p className="text-[11px] text-rose-700">{error}</p>}
          </div>
        </div>

        <label className="block space-y-1">
          <span className="text-xs font-semibold text-slate-700">Name</span>
          <input required value={details.name} onChange={(e) => setDetails((d) => ({ ...d, name: e.target.value }))} className={inputClass} />
        </label>
        <label className="block space-y-1">
          <span className="text-xs font-semibold text-slate-700">Job title</span>
          <input value={details.title} onChange={(e) => setDetails((d) => ({ ...d, title: e.target.value }))} maxLength={100} placeholder="e.g. Talent Acquisition Lead" className={inputClass} />
        </label>
        <div className="space-y-1">
          <span className="text-xs font-semibold text-slate-700">Email</span>
          <p className="text-sm text-slate-600">{email}</p>
        </div>

        {company && (
          <div className="flex items-center gap-3 p-3 rounded-xl border border-slate-200 bg-slate-50">
            <span className="w-10 h-10 rounded-lg overflow-hidden border border-slate-200 bg-white grid place-items-center shrink-0">
              {company.logo ? <Pic src={company.logo} alt="" referrerPolicy="no-referrer" className={`w-full h-full ${isRealImage(company.logo) ? 'object-contain' : 'object-cover'}`} /> : <Building2 className="w-4 h-4 text-slate-400" />}
            </span>
            <span className="min-w-0 flex-1">
              <span className="block text-sm font-semibold text-slate-900 truncate">{company.name}</span>
              <span className="block text-[11px] text-slate-500">{onEditCompany ? 'Logo, website, about and more' : 'Only the company’s owner can change its details'}</span>
            </span>
            {onEditCompany && (
              <button type="button" onClick={onEditCompany} className="shrink-0 h-8 px-3 rounded-lg bg-white border border-slate-300 hover:border-slate-400 text-xs font-semibold text-slate-700">
                Edit company info
              </button>
            )}
          </div>
        )}

        <div className="flex justify-end gap-2 pt-1">
          <button type="button" onClick={onClose} className="px-4 py-2 text-sm font-semibold text-slate-600 hover:text-slate-900">
            Close
          </button>
          <button type="submit" disabled={!changed || !details.name.trim()} className="px-4 py-2 text-sm font-semibold text-white bg-indigo-600 hover:bg-indigo-700 disabled:opacity-40 rounded-lg">
            Save
          </button>
        </div>
      </form>
    </div>
  );
};
