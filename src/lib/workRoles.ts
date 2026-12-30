import { collection, deleteDoc, doc, onSnapshot, setDoc } from 'firebase/firestore';
import { answered, db, firebaseEnabled } from './firebase';
import type { MapRole } from './companyModel';

/**
 * Everyone's role in a company's Work (user, 2026-12-17): one Work for everyone at the company, whether they joined as a
 * business colleague or as a job seeker on its team. Everyone starts as an Employee; the owner (whoever set the company
 * up) or an admin promotes them. Kept with the Company Map's roles (companies/{id}/mapRoles/{uid}), so a role means the
 * same on the map, the boards and the Team page. Hire is separate: the owner always, anyone else (job seekers on the team too) once given it on the Team page.
 * firestore.rules enforces the same lines.
 */
export type WorkRole = MapRole;

export const WORK_ROLES: Record<WorkRole, { label: string; blurb: string; tone: string }> = {
  owner: { label: 'Owner', blurb: 'Set up the company. Everything, including billing and roles.', tone: 'bg-violet-50 text-violet-700 border-violet-200' },
  admin: { label: 'Admin', blurb: 'Everything but billing: invites and removes people, sets roles, all boards.', tone: 'bg-indigo-50 text-indigo-700 border-indigo-200' },
  manager: { label: 'Manager', blurb: 'Creates and deletes boards, sends work and training, edits the map.', tone: 'bg-sky-50 text-sky-700 border-sky-200' },
  developer: { label: 'Developer', blurb: 'Like a manager, and edits systems and AI agents on the map.', tone: 'bg-teal-50 text-teal-700 border-teal-200' },
  employee: { label: 'Member', blurb: 'Works on the boards and their tasks, sees the map and their training.', tone: 'bg-slate-50 text-slate-600 border-slate-200' },
};
// The roles an owner or admin can give (owner is never given)
export const GIVEN_ROLES: WorkRole[] = ['admin', 'manager', 'developer', 'employee'];

export const canManagePeople = (r: WorkRole | null | undefined) => r === 'owner' || r === 'admin';
export const canSendWork = (r: WorkRole | null | undefined) => r === 'owner' || r === 'admin' || r === 'manager' || r === 'developer';
export const canManageBoards = canSendWork;

const rolesOf = (companyId: string) => collection(db(), 'companies', companyId, 'mapRoles');

// Your own role at one company: owner if you own it, otherwise what you were given (Member until then); and whether
// you have Hire (the owner always; others once the owner or an admin gives it on the Team page)
export function watchMyWorkRole(companyId: string, uid: string, ownerUid: string | undefined, onChange: (role: WorkRole, hire: boolean) => void) {
  if (ownerUid && ownerUid === uid) {
    onChange('owner', true);
    return () => {};
  }
  if (!firebaseEnabled) {
    onChange('employee', false);
    return () => {};
  }
  return onSnapshot(
    doc(rolesOf(companyId), uid),
    { includeMetadataChanges: true },
    (s) => answered(s, s.exists()) && onChange(((s.data()?.role as WorkRole) ?? 'employee') as WorkRole, s.data()?.hire === true),
    () => onChange('employee', false)
  );
}

// The company's business colleagues (business accounts that joined it), without its owner; null until loaded
export function watchColleagues(companyId: string, ownerUid: string, onChange: (people: { uid: string; name: string; email?: string }[]) => void) {
  if (!firebaseEnabled) {
    onChange([]);
    return () => {};
  }
  return onSnapshot(
    collection(db(), 'companies', companyId, 'members'),
    (s) =>
      onChange(
        s.docs
          .filter((d) => d.data().status === 'active' && d.id !== ownerUid)
          .map((d) => ({ uid: d.id, name: String(d.data().name ?? 'Colleague'), email: d.data().email as string | undefined }))
      ),
    () => onChange([])
  );
}

export type RoleEntry = { uid: string; role: WorkRole; name?: string; hire?: boolean; at?: string; setBy?: string };
// Everyone's roles at a company (people at the company can read them)
export function watchWorkRoles(companyId: string, onChange: (roles: RoleEntry[]) => void) {
  if (!firebaseEnabled) return () => {};
  return onSnapshot(
    rolesOf(companyId),
    (s) => onChange(s.docs.map((d) => ({ uid: d.id, role: (d.data().role as WorkRole) ?? 'employee', name: d.data().name as string | undefined, hire: d.data().hire === true, at: d.data().at as string | undefined, setBy: d.data().setBy as string | undefined }))),
    () => onChange([])
  );
}

// Giving someone a role and Hire access (a Member without Hire goes back to having no record)
export async function setWorkAccess(companyId: string, setBy: string, person: { uid: string; name: string; email?: string }, role: WorkRole, hire: boolean) {
  const ref = doc(rolesOf(companyId), person.uid);
  if (role === 'employee' && !hire) return deleteDoc(ref);
  return setDoc(ref, { role, ...(hire && { hire: true }), name: person.name, ...(person.email && { email: person.email }), setBy, at: new Date().toISOString() });
}
