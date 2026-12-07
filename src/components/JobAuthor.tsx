import React from 'react';
import { JobPosting } from '../types';

// "by Sam Lee": who posted a job, kept small beside it (user, 2026-12-07)
export const JobAuthor: React.FC<{ job: JobPosting; className?: string }> = ({ job, className = '' }) =>
  job.author?.name ? <span className={`text-[11px] font-normal text-slate-400 truncate ${className}`}>by {job.author.name}</span> : null;
