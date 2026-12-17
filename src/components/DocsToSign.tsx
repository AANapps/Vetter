import React, { useState } from "react";
import { Check, ExternalLink, FileSignature, FileText, X } from "lucide-react";
import { DOC_KINDS, DocSign, signDoc, useCompanyDoc } from "../lib/companyDocs";

/**
 * Documents a person's companies sent them to read and sign (onboarding: handbook, policies, contracts, forms).
 * Shown at the top of My work; signing is typing their full name.
 */
export const DocsToSign: React.FC<{
  signs: DocSign[];
  personName: string;
  businessId?: string;
  compact?: boolean;
}> = ({ signs, personName, businessId, compact }) => {
  const [opened, setOpened] = useState<DocSign | null>(null);
  const [showDone, setShowDone] = useState(false);
  const mine = signs.filter((s) => !businessId || s.businessId === businessId);
  const todo = mine
    .filter((s) => !s.signedAt)
    .sort((a, b) => (a.dueDate ?? "9").localeCompare(b.dueDate ?? "9"));
  const done = mine.filter((s) => s.signedAt);
  if (!mine.length) return null;
  return (
    <section className="bg-white border border-slate-200 rounded-2xl shadow-xs overflow-hidden">
      <div className="px-4 py-2.5 flex items-center gap-2 border-b border-slate-100">
        <FileSignature className="w-4 h-4 text-amber-600" />
        <h3 className="flex-1 text-sm font-bold text-slate-800">
          Documents to sign{" "}
          <span className="font-normal text-slate-400 tabular-nums">
            {todo.length}
          </span>
        </h3>
        {done.length > 0 && (
          <button
            onClick={() => setShowDone(!showDone)}
            className="text-[11px] font-semibold text-slate-500 hover:text-slate-800"
          >
            {showDone ? "Hide signed" : `Signed (${done.length})`}
          </button>
        )}
      </div>
      {todo.length === 0 && !showDone && (
        <p className="px-4 py-3 text-xs text-slate-500">
          All signed. Thank you.
        </p>
      )}
      <ul className="divide-y divide-slate-100">
        {[...todo, ...(showDone ? done : [])].map((s) => (
          <li key={s.id} className="px-4 py-2.5 flex items-center gap-3">
            <span
              className={`w-8 h-8 rounded-lg grid place-items-center shrink-0 ${s.signedAt ? "bg-emerald-50 text-emerald-600" : "bg-amber-50 text-amber-600"}`}
            >
              {s.signedAt ? (
                <Check className="w-4 h-4" />
              ) : (
                <FileText className="w-4 h-4" />
              )}
            </span>
            <span className="min-w-0 flex-1">
              <span className="block text-sm font-semibold text-slate-900 truncate">
                {s.title}
              </span>
              <span className="block text-[11px] text-slate-500">
                {compact ? "" : `${s.companyName} · `}
                {s.signedAt
                  ? `Signed ${new Date(s.signedAt).toLocaleDateString(undefined, { day: "numeric", month: "short" })}`
                  : s.dueDate
                    ? `Due ${new Date(s.dueDate).toLocaleDateString(undefined, { day: "numeric", month: "short" })}`
                    : "Waiting for you"}
              </span>
            </span>
            <button
              onClick={() => setOpened(s)}
              className={`px-3 py-1.5 rounded-full text-xs font-semibold ${s.signedAt ? "text-slate-700 border border-slate-300 hover:bg-slate-50" : "text-white bg-indigo-600 hover:bg-indigo-700"}`}
            >
              {s.signedAt ? "View" : "Read and sign"}
            </button>
          </li>
        ))}
      </ul>
      {opened && (
        <SignDialog
          sign={opened}
          personName={personName}
          onClose={() => setOpened(null)}
        />
      )}
    </section>
  );
};

const SignDialog: React.FC<{
  sign: DocSign;
  personName: string;
  onClose: () => void;
}> = ({ sign, personName, onClose }) => {
  const d = useCompanyDoc(sign.docId);
  const [name, setName] = useState("");
  const [agree, setAgree] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const needsSignature = d?.needsSignature ?? true;
  const ok = agree && (!needsSignature || name.trim().length > 1);
  const submit = async () => {
    if (!ok) return;
    setBusy(true);
    setError("");
    try {
      await signDoc(sign.id, needsSignature ? name : personName || "Read");
      onClose();
    } catch {
      setError("Couldn’t save that. Try again.");
      setBusy(false);
    }
  };
  return (
    <div
      className="fixed inset-0 z-50 bg-slate-900/40 grid place-items-center p-4"
      onClick={onClose}
    >
      <div
        className="w-full max-w-2xl max-h-[90vh] bg-white rounded-2xl shadow-xl flex flex-col"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="px-6 py-4 border-b border-slate-100 flex items-start gap-3">
          <div className="min-w-0 flex-1">
            {d && (
              <span
                className={`inline-block px-2 py-px rounded-full border text-[10px] font-semibold ${DOC_KINDS[d.kind].tone}`}
              >
                {DOC_KINDS[d.kind].label}
              </span>
            )}
            <h2 className="mt-1 text-lg font-bold text-slate-900">
              {sign.title}
            </h2>
            <p className="text-xs text-slate-500">From {sign.companyName}</p>
          </div>
          <button
            onClick={onClose}
            aria-label="Close"
            className="p-1.5 rounded-lg text-slate-400 hover:bg-slate-100"
          >
            <X className="w-5 h-5" />
          </button>
        </div>
        <div className="px-6 py-4 overflow-y-auto flex-1 space-y-3">
          {d === undefined ? (
            <p className="text-sm text-slate-500">Loading…</p>
          ) : d === null ? (
            <p className="text-sm text-slate-500">
              The company has taken this document down.
            </p>
          ) : (
            <>
              {d.url && (
                <a
                  href={d.url}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-slate-200 text-sm font-semibold text-indigo-700 hover:bg-indigo-50"
                >
                  <ExternalLink className="w-4 h-4" />
                  Open the document
                </a>
              )}
              {d.body && (
                <div className="text-sm text-slate-700 whitespace-pre-wrap leading-relaxed">
                  {d.body}
                </div>
              )}
            </>
          )}
        </div>
        <div className="px-6 py-4 border-t border-slate-100 bg-slate-50/60 rounded-b-2xl space-y-3">
          {sign.signedAt ? (
            <p className="text-sm text-emerald-700 font-semibold inline-flex items-center gap-1.5">
              <Check className="w-4 h-4" />
              {needsSignature ? `Signed by ${sign.signedName}` : "Read"} on{" "}
              {new Date(sign.signedAt).toLocaleDateString(undefined, {
                day: "numeric",
                month: "long",
                year: "numeric",
              })}
            </p>
          ) : d ? (
            <>
              <label className="flex items-start gap-2 text-sm text-slate-700">
                <input
                  type="checkbox"
                  checked={agree}
                  onChange={(e) => setAgree(e.target.checked)}
                  className="mt-0.5"
                />
                {needsSignature
                  ? "I have read this document and agree to it."
                  : "I have read this document."}
              </label>
              {needsSignature && (
                <label className="block">
                  <span className="text-xs font-semibold text-slate-600">
                    Type your full name to sign
                  </span>
                  <input
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder={personName}
                    className="mt-1 w-full px-3 py-2 rounded-xl border border-slate-200 text-lg italic font-serif focus:outline-none focus:ring-2 focus:ring-indigo-500"
                  />
                </label>
              )}
              {error && <p className="text-xs text-rose-700">{error}</p>}
              <div className="flex justify-end">
                <button
                  onClick={submit}
                  disabled={!ok || busy}
                  className="px-4 py-2 rounded-full bg-indigo-600 hover:bg-indigo-700 disabled:bg-slate-300 text-white text-sm font-semibold inline-flex items-center gap-1.5"
                >
                  <FileSignature className="w-4 h-4" />
                  {needsSignature ? "Sign" : "Confirm I’ve read it"}
                </button>
              </div>
            </>
          ) : null}
        </div>
      </div>
    </div>
  );
};
