import React, { useState } from 'react';
import { X } from 'lucide-react';
import { JobPosting } from '../types';
import { CITIES } from '../lib/geo';
import { EMPLOYMENT_TYPES, EXPERIENCE_LEVELS, formatSalaryRange, parseSalaryRange } from '../lib/jobFilters';

/**
 * Editing a posted job (user, 2026-12-18): its title, description, pay, place, type and the lists on the full job.
 * Tests, sharing and who can see it are changed on the job's page as before; applicants and results stay as they are.
 */
const input =
  'w-full px-3 py-2 bg-white border border-slate-300 rounded-lg text-sm text-slate-900 focus:outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-100';
const lines = (v?: string[]) => (v ?? []).join('\n');
const toList = (v: string) => {
  const l = v
    .split('\n')
    .map((x) => x.replace(/^\s*[-•*]\s*/, '').trim())
    .filter(Boolean);
  return l.length ? l : undefined;
};

export const EditJobDialog: React.FC<{ job: JobPosting; onSave: (job: JobPosting) => void; onClose: () => void }> = ({ job, onSave, onClose }) => {
  const pay = parseSalaryRange(job.salaryRange);
  const [title, setTitle] = useState(job.title);
  const [department, setDepartment] = useState(job.department);
  const [location, setLocation] = useState(job.location);
  const [workType, setWorkType] = useState(job.workType);
  const [employmentType, setEmploymentType] = useState(job.employmentType ?? 'Full-time');
  const [experience, setExperience] = useState(job.experienceLevel ?? '');
  // A range in numbers when the old one reads as one; otherwise the text as written
  const [salaryMin, setSalaryMin] = useState(pay?.min ?? 0);
  const [salaryMax, setSalaryMax] = useState(pay?.max ?? 0);
  const [salaryText, setSalaryText] = useState(pay ? '' : job.salaryRange);
  const [closingDate, setClosingDate] = useState(job.closingDate ?? '');
  const [startDate, setStartDate] = useState(job.startDate ?? '');
  const [description, setDescription] = useState(job.description);
  const [responsibilities, setResponsibilities] = useState(lines(job.responsibilities));
  const [qualifications, setQualifications] = useState(lines(job.qualifications));
  const [niceToHave, setNiceToHave] = useState(lines(job.niceToHave));
  const [benefits, setBenefits] = useState(lines(job.benefits));

  const badPay = pay ? salaryMax < salaryMin : false;
  const ok = title.trim() && description.trim() && !badPay;
  const save = (e: React.FormEvent) => {
    e.preventDefault();
    if (!ok) return;
    const next: JobPosting = {
      ...job,
      title: title.trim(),
      department: department.trim(),
      location,
      workType,
      employmentType,
      experienceLevel: experience || undefined,
      salaryRange: pay ? formatSalaryRange(salaryMin, salaryMax) : salaryText.trim(),
      closingDate: closingDate || undefined,
      startDate: startDate || undefined,
      description: description.trim(),
      responsibilities: toList(responsibilities),
      qualifications: toList(qualifications),
      niceToHave: toList(niceToHave),
      benefits: toList(benefits),
    };
    // Firestore takes no undefined fields
    for (const k of Object.keys(next) as (keyof JobPosting)[]) if (next[k] === undefined) delete next[k];
    onSave(next);
  };

  const field = (label: string, el: React.ReactNode, wide = false) => (
    <label className={`block ${wide ? 'sm:col-span-2' : ''}`}>
      <span className="block text-xs font-semibold text-slate-700 mb-1">{label}</span>
      {el}
    </label>
  );
  const list = (label: string, v: string, set: (v: string) => void) =>
    field(`${label} (one per line)`, <textarea value={v} onChange={(e) => set(e.target.value)} rows={4} className={input} />, true);

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-sm" onClick={onClose}>
      <form
        onSubmit={save}
        onClick={(e) => e.stopPropagation()}
        role="dialog"
        aria-label="Edit job"
        className="bg-white border border-slate-200 rounded-2xl max-w-2xl w-full max-h-[calc(100vh-2rem)] flex flex-col shadow-2xl"
      >
        <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between gap-3">
          <div>
            <h3 className="text-base font-bold text-slate-900">Edit job</h3>
            <p className="text-xs text-slate-500">Changes show on the job straight away. Applicants and results stay as they are.</p>
          </div>
          <button type="button" onClick={onClose} aria-label="Close" className="p-1 rounded text-slate-400 hover:text-slate-900">
            <X className="w-5 h-5" />
          </button>
        </div>
        <div className="flex-1 overflow-y-auto px-6 py-5 grid sm:grid-cols-2 gap-4">
          {field('Job title', <input value={title} onChange={(e) => setTitle(e.target.value)} required className={input} />, true)}
          {field('Department', <input value={department} onChange={(e) => setDepartment(e.target.value)} className={input} />)}
          {field(
            'Location',
            <select value={location} onChange={(e) => setLocation(e.target.value)} className={input}>
              {!CITIES[location] && <option value={location}>{location}</option>}
              {Object.keys(CITIES)
                .sort()
                .map((c) => (
                  <option key={c}>{c}</option>
                ))}
            </select>
          )}
          {field(
            'Work type',
            <select value={workType} onChange={(e) => setWorkType(e.target.value as JobPosting['workType'])} className={input}>
              {(['Remote', 'Hybrid', 'On-site'] as const).map((t) => (
                <option key={t}>{t}</option>
              ))}
            </select>
          )}
          {field(
            'Employment type',
            <select value={employmentType} onChange={(e) => setEmploymentType(e.target.value as NonNullable<JobPosting['employmentType']>)} className={input}>
              {EMPLOYMENT_TYPES.map((t) => (
                <option key={t}>{t}</option>
              ))}
            </select>
          )}
          {field(
            'Experience',
            <select value={experience} onChange={(e) => setExperience(e.target.value)} className={input}>
              {!experience && <option value="">Not set</option>}
              {EXPERIENCE_LEVELS.map((l) => (
                <option key={l}>{l}</option>
              ))}
            </select>
          )}
          {pay ? (
            <>
              {field('Salary from', <input type="number" min={0} step={1000} value={salaryMin} onChange={(e) => setSalaryMin(Number(e.target.value))} className={input} />)}
              {field('Salary to', <input type="number" min={0} step={1000} value={salaryMax} onChange={(e) => setSalaryMax(Number(e.target.value))} className={`${input} ${badPay ? 'border-rose-400' : ''}`} />)}
            </>
          ) : (
            field('Salary', <input value={salaryText} onChange={(e) => setSalaryText(e.target.value)} className={input} />, true)
          )}
          {field('Closing date', <input type="date" value={closingDate} onChange={(e) => setClosingDate(e.target.value)} className={input} />)}
          {field('Start date', <input type="date" value={startDate} onChange={(e) => setStartDate(e.target.value)} className={input} />)}
          {field('Job description', <textarea value={description} onChange={(e) => setDescription(e.target.value)} rows={8} required className={input} />, true)}
          {list('Responsibilities', responsibilities, setResponsibilities)}
          {list('Qualifications', qualifications, setQualifications)}
          {list('Nice to have', niceToHave, setNiceToHave)}
          {list('Benefits', benefits, setBenefits)}
        </div>
        <div className="px-6 py-4 border-t border-slate-200 flex items-center justify-end gap-2">
          {badPay && <span className="mr-auto text-xs text-rose-600">The top of the range is below the bottom.</span>}
          <button type="button" onClick={onClose} className="px-4 py-2 text-sm font-semibold text-slate-700 bg-white border border-slate-300 hover:bg-slate-50 rounded-lg">
            Cancel
          </button>
          <button type="submit" disabled={!ok} className="px-4 py-2 text-sm font-semibold text-white bg-indigo-600 hover:bg-indigo-700 disabled:opacity-50 rounded-lg">
            Save changes
          </button>
        </div>
      </form>
    </div>
  );
};
