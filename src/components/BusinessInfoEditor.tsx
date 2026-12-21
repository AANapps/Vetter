import React, { useEffect, useState } from "react";
import { Building2, Upload, X } from "lucide-react";
import { imageFromFile, isRealImage } from "../lib/imageUpload";
import { Business } from "../types";
import { Pic } from "./Pic";
import { SaveButton, useSave } from "./SaveButton";

const inputClass =
  "w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-lg text-slate-900 focus:outline-none focus:ring-1 focus:ring-indigo-500";

export type BusinessInfo = Pick<
  Business,
  | "name"
  | "logo"
  | "industry"
  | "headquarters"
  | "companySize"
  | "websiteUrl"
  | "description"
  | "techStack"
>;

const SIZES = [
  "1–10",
  "11–50",
  "51–200",
  "201–500",
  "501–1,000",
  "1,001–5,000",
  "5,000+",
];

// A company's public details: what candidates see on its page and its jobs. Its owner or the Corprax team changes them
export const BusinessInfoEditor: React.FC<{
  business: Business;
  onSave: (info: BusinessInfo) => void;
  onClose: () => void;
  // Inside Settings' Company tab (user, 2026-12-19): just the form, no pop-up of its own
  embedded?: boolean;
  // Embedded with a formId: the host shows the Save button (form={formId}) where it stays on screen
  formId?: string;
}> = ({ business, onSave, onClose, embedded, formId }) => {
  const [info, setInfo] = useState<BusinessInfo>({
    name: business.name,
    logo: business.logo,
    industry: business.industry,
    headquarters: business.headquarters,
    companySize: business.companySize,
    websiteUrl: business.websiteUrl,
    description: business.description,
    techStack: business.techStack ?? [],
  });
  // The tools it works with, typed comma-separated and kept as a list
  const [tools, setTools] = useState((business.techStack ?? []).join(", "));
  const [uploading, setUploading] = useState(false);
  const [logoError, setLogoError] = useState<string | null>(null);
  const set =
    (k: keyof BusinessInfo) =>
    (
      e: React.ChangeEvent<
        HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement
      >,
    ) =>
      setInfo((p) => ({ ...p, [k]: e.target.value }));

  useEffect(() => {
    if (embedded) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose, embedded]);

  const save = useSave();
  const form = (
    <form
      id={formId}
      {...(embedded
        ? { "aria-label": "Company" }
        : { role: "dialog", "aria-modal": true, "aria-label": "Company info" })}
      onClick={(e) => e.stopPropagation()}
      onSubmit={(e) => {
        e.preventDefault();
        if (!info.name.trim()) return;
        const saved = () => onSave({
          ...info,
          techStack: [
            ...new Set(
              tools
                .split(",")
                .map((t) => t.trim())
                .filter(Boolean),
            ),
          ].slice(0, 30),
          name: info.name.trim(),
          websiteUrl: info.websiteUrl.trim(),
          logo: isRealImage(info.logo.trim()) ? info.logo.trim() : "",
        });
        // Embedded, the host spins its own Save; on its own, spin and tick here, then save (which closes it)
        if (formId) saved();
        else save.run(undefined, saved);
      }}
      className={
        embedded
          ? "max-w-lg"
          : "bg-white rounded-2xl max-w-lg w-full shadow-2xl relative max-h-[90vh] flex flex-col"
      }
    >
      <div className={embedded ? "space-y-4" : "flex-1 min-h-0 overflow-y-auto p-6 space-y-4"}>
      {!embedded && (
        <>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="absolute top-4 right-4 p-1.5 text-slate-400 hover:text-slate-700 rounded-lg hover:bg-slate-100"
          >
            <X className="w-4 h-4" />
          </button>
          <div className="flex items-center gap-3">
            <div className="w-12 h-12 rounded-xl overflow-hidden border border-slate-200 bg-slate-100 flex items-center justify-center">
              {info.logo ? (
                <Pic
                  src={info.logo}
                  alt=""
                  referrerPolicy="no-referrer"
                  className={`w-full h-full ${isRealImage(info.logo) ? "object-contain bg-white" : "object-cover"}`}
                />
              ) : (
                <Building2 className="w-5 h-5 text-slate-400" />
              )}
            </div>
            <div>
              <h2 className="text-lg font-bold text-slate-900">Edit company</h2>
              <p className="text-xs text-slate-500">
                Shown on your company page and on every job you post.
              </p>
            </div>
          </div>
        </>
      )}
      <label className="block space-y-1">
        <span className="text-xs font-semibold text-slate-700">Name</span>
        <input
          required
          value={info.name}
          onChange={set("name")}
          className={inputClass}
        />
      </label>
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        <label className="block space-y-1">
          <span className="text-xs font-semibold text-slate-700">Website</span>
          <input
            value={info.websiteUrl}
            onChange={set("websiteUrl")}
            placeholder="https://"
            className={inputClass}
          />
        </label>
        {/* Upload a logo (shrunk and kept with the company), or paste a link to one. It also becomes the desktop
              wallpaper in this company's job simulations */}
        <div className="block space-y-1">
          <span className="text-xs font-semibold text-slate-700">Logo</span>
          <div className="flex gap-1.5">
            <label className="shrink-0 h-[38px] px-3 inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-700 cursor-pointer">
              <Upload className="w-3.5 h-3.5" />
              {uploading ? "Adding…" : "Upload"}
              <input
                type="file"
                accept="image/png,image/jpeg,image/webp,image/gif,image/svg+xml"
                className="sr-only"
                onChange={async (e) => {
                  const file = e.target.files?.[0];
                  e.target.value = "";
                  if (!file) return;
                  setUploading(true);
                  setLogoError(null);
                  try {
                    const logo = await imageFromFile(file, {
                      size: 512,
                      square: false,
                    });
                    setInfo((prev) => ({ ...prev, logo }));
                  } catch (err) {
                    setLogoError(
                      err instanceof Error
                        ? err.message
                        : "That image couldn’t be added.",
                    );
                  } finally {
                    setUploading(false);
                  }
                }}
              />
            </label>
            <input
              value={info.logo.startsWith("data:") ? "" : info.logo}
              onChange={set("logo")}
              placeholder={
                info.logo.startsWith("data:") && isRealImage(info.logo)
                  ? "Uploaded ✓ (or paste a link)"
                  : "or paste an image link"
              }
              className={inputClass}
            />
          </div>
          {logoError && (
            <span className="block text-[11px] text-rose-700">{logoError}</span>
          )}
          <span className="block text-[11px] text-slate-500">
            Also the desktop wallpaper in your job simulations.
          </span>
        </div>
        <label className="block space-y-1">
          <span className="text-xs font-semibold text-slate-700">Industry</span>
          <input
            value={info.industry}
            onChange={set("industry")}
            placeholder="e.g. Fintech"
            className={inputClass}
          />
        </label>
        <label className="block space-y-1">
          <span className="text-xs font-semibold text-slate-700">
            Headquarters
          </span>
          <input
            value={info.headquarters}
            onChange={set("headquarters")}
            placeholder="e.g. London, UK"
            className={inputClass}
          />
        </label>
        <label className="block space-y-1 sm:col-span-2">
          <span className="text-xs font-semibold text-slate-700">
            Company size
          </span>
          <select
            value={info.companySize}
            onChange={set("companySize")}
            className={inputClass}
          >
            <option value="">Not set</option>
            {[
              ...new Set([
                ...SIZES,
                ...(info.companySize && !SIZES.includes(info.companySize)
                  ? [info.companySize]
                  : []),
              ]),
            ].map((s) => (
              <option key={s} value={s}>
                {s} employees
              </option>
            ))}
          </select>
        </label>
      </div>
      <label className="block space-y-1">
        <span className="text-xs font-semibold text-slate-700">
          About the company
        </span>
        <textarea
          value={info.description}
          onChange={set("description")}
          rows={4}
          className={inputClass}
          placeholder="What you do, who for, and what it's like to work there."
        />
      </label>
      <label className="block space-y-1">
        <span className="text-xs font-semibold text-slate-700">
          Tools and tech you use
        </span>
        <input
          value={tools}
          onChange={(e) => setTools(e.target.value)}
          placeholder="e.g. Excel, Salesforce, Python"
          className={inputClass}
        />
        <span className="block text-[11px] text-slate-500">
          Separate with commas. Shown on your company page and jobs.
        </span>
      </label>
      </div>
      {!formId && (
      <div className={embedded ? "flex justify-end gap-2 pt-5" : "shrink-0 px-6 py-4 border-t border-slate-100 flex justify-end gap-2"}>
        {!embedded && (
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 text-sm font-semibold text-slate-700 rounded-lg hover:bg-slate-100"
          >
            Cancel
          </button>
        )}
        <SaveButton
          type="submit"
          state={save.state}
          className="px-4 py-2 text-sm font-semibold text-white bg-indigo-600 hover:bg-indigo-700 rounded-lg"
        >
          Save
        </SaveButton>
      </div>
      )}
    </form>
  );
  return embedded ? (
    form
  ) : (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-sm"
      onClick={onClose}
    >
      {form}
    </div>
  );
};
