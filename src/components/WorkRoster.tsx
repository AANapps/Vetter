import React from 'react';
import { OwnerMark } from './icons';
import { WORK_ROLES, WorkRole } from '../lib/workRoles';

// A Work role as a chip (user, 2026-12-17). Everyone's roles are set in the Team table (TeamPage.tsx)
export const RoleChip: React.FC<{ role: WorkRole; you?: boolean }> = ({ role, you }) => (
  <span title={WORK_ROLES[role].blurb} className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full border text-[11px] font-semibold ${WORK_ROLES[role].tone}`}>
    {role === 'owner' && <OwnerMark className="w-3 h-3" />}
    {WORK_ROLES[role].label}
    {you && <span className="font-normal opacity-70">· you</span>}
  </span>
);
