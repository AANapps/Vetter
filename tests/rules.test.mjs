import { runnerImport } from 'vite';
// Run with `npm run test:rules`: checks firestore.rules against the Firebase emulators, acting out candidates,
// company owners, colleagues, outsiders and the Corprax team
const root = new URL('..', import.meta.url).pathname.replace(/\/$/, '');
const env = { VITE_FIREBASE_API_KEY: 'demo-key', VITE_FIREBASE_AUTH_DOMAIN: 'demo-vetter.firebaseapp.com', VITE_FIREBASE_PROJECT_ID: 'demo-vetter', VITE_FIREBASE_APP_ID: 'demo-app', VITE_FIREBASE_EMULATORS: 'true' };
const define = Object.fromEntries(Object.entries(env).map(([k, v]) => [`import.meta.env.${k}`, JSON.stringify(v)]));
const { A, F, P, C, M, MC, AS, D, CS } = (await runnerImport(`${root}/tests/rulesEntry.ts`, { configFile: false, root, define, logLevel: 'silent' })).module;
const { doc, setDoc, getDoc, getDocs, updateDoc, deleteDoc, collection, collectionGroup, query, where, increment, addDoc, serverTimestamp, writeBatch } = (await runnerImport('firebase/firestore', { configFile: false, root, logLevel: 'silent' })).module;
const PROJECT = 'demo-vetter';
let pass = 0, fail = 0;
const check = async (name, fn, shouldWork) => {
  try { await fn(); if (shouldWork) { pass++; console.log('  ok  ', name); } else { fail++; console.log('  FAIL (allowed but should be refused):', name); } }
  catch (e) { if (!shouldWork) { pass++; console.log('  ok   refused:', name); } else { fail++; console.log('  FAIL', name, '->', e.code || e.message); } }
};
const verify = async (email) => {
  const { oobCodes } = await (await fetch(`http://127.0.0.1:9099/emulator/v1/projects/${PROJECT}/oobCodes`)).json();
  const code = oobCodes.filter((c) => c.email === email && c.requestType === 'VERIFY_EMAIL').at(-1);
  await fetch(code.oobLink);
  return A.refreshVerification(F.auth().currentUser);
};
const account = async (uid) => ({ uid, ...(await getDoc(doc(F.db(), 'users', uid))).data() });
const db = F.db();

console.log('Candidate');
await check('signs up with any email', () => A.signUp({ role: 'candidate', name: 'Cara', email: 'cara@gmail.com', password: 'Password123!' }), true);
const cara = F.auth().currentUser.uid;
await check('cannot make themselves an admin', () => updateDoc(doc(db, 'users', cara), { role: 'admin' }), false);
await check('can change their name', () => updateDoc(doc(db, 'users', cara), { name: 'Cara B' }), true);
const caraProfile = { id: cara, name: 'Cara B', email: 'cara@gmail.com', role: 'candidate', avatarUrl: '', title: '', location: '', yearsExperience: 0, workPreference: 'Remote', bio: '', verifiedSkills: [], testResults: [{ testId: 't1', score: 88, completedAt: '2026-10-28' }], appliedJobIds: [] };
await check('cannot save progress before verifying', () => P.saveProfile(caraProfile), false);
await verify('cara@gmail.com');
await check('saves her progress once verified', () => P.saveProfile(caraProfile), true);
await check('loads it back on any device', async () => { if ((await P.loadProfile(cara))?.testResults[0]?.score !== 88) throw new Error('not saved'); }, true);
await check('cannot pass herself off as a company', () => P.saveProfile({ ...caraProfile, role: 'recruiter' }), false);
await check('cannot put her email on her public profile', () => setDoc(doc(db, 'profiles', cara), { ...caraProfile }), false);
await check('her CV is public, her test starts are not', async () => { const p = (await getDoc(doc(db, 'profiles', cara))).data(); if (!('bio' in p) || 'testStarts' in p || p.testResults[0].score !== 88) throw new Error(JSON.stringify(p)); }, true);
await check('cannot put her test starts on her public profile', () => setDoc(doc(db, 'profiles', cara), { id: cara, role: 'candidate', name: 'Cara B', testStarts: [] }), false);
await A.signOut();

console.log('Company owner (alice@acme.io)');
await A.signUp({ role: 'recruiter', name: 'Alice', email: 'alice@acme.io', password: 'Password123!', company: { name: 'Acme', website: 'acme.io', noWorkEmail: false } });
const alice = F.auth().currentUser.uid;
await check('cannot claim the company before verifying', async () => A.finishCompanySetup({ ...(await account(alice)) }), false);
await verify('alice@acme.io');
await check('creates Acme once verified', async () => A.finishCompanySetup(await account(alice)), true);
console.log('    status:', (await account(alice)).status, '| company:', (await getDoc(doc(db, 'companies', 'acme.io'))).data()?.status);
await A.signOut();

console.log('Colleague (bob@acme.io)');
await A.signUp({ role: 'recruiter', name: 'Bob', email: 'bob@acme.io', password: 'Password123!', company: { name: 'Acme Ltd', website: 'acme.io', noWorkEmail: false } });
const bob = F.auth().currentUser.uid;
await verify('bob@acme.io');
await check('asks to join Acme', async () => A.finishCompanySetup(await account(bob)), true);
console.log('    status:', (await account(bob)).status);
await check('cannot approve himself', () => updateDoc(doc(db, 'users', bob), { status: 'active' }), false);
await check('cannot take over the company', () => updateDoc(doc(db, 'companies', 'acme.io'), { ownerUid: bob }), false);
await check('a colleague cannot change the company\'s sector', () => updateDoc(doc(db, 'companies', 'acme.io'), { sector: 'retail' }), false);
await A.signOut();
await A.signIn('alice@acme.io', 'Password123!');
await check('owner approves Bob', () => A.decideMember('acme.io', bob, true), true);
await check('owner changes the company\'s sector', () => A.updateCompanySector('acme.io', 'trades'), true);
console.log('    Bob now:', (await account(bob)).status);
await A.signOut();

console.log('Outsider (eve@evil.com)');
await A.signUp({ role: 'recruiter', name: 'Eve', email: 'eve@evil.com', password: 'Password123!', company: { name: 'Evil', website: 'evil.com', noWorkEmail: false } });
const eve = F.auth().currentUser.uid;
await verify('eve@evil.com');
await check('cannot claim someone else\'s domain', () => setDoc(doc(db, 'companies', 'rival.io'), { name: 'Rival', website: 'rival.io', domain: 'rival.io', ownerUid: eve, ownerName: 'Eve', ownerEmail: 'eve@evil.com', status: 'active' }), false);
await check('cannot read Acme\'s members', () => getDoc(doc(db, 'companies', 'acme.io', 'members', bob)), false);
await check('cannot read Acme\'s Docs & notes', () => getDocs(query(collection(db, 'companyNotes'), where('businessId', '==', 'acme.io'))), false);
await check('cannot read Alice\'s account', () => getDoc(doc(db, 'users', alice)), false);
await check('can see Cara\'s public profile and results', () => P.loadProfile(cara), true);
await check('cannot write Cara\'s progress', () => setDoc(doc(db, 'profiles', cara), { ...caraProfile, testResults: [] }), false);
await check('cannot read Cara\'s full profile directly', () => getDoc(doc(db, 'profileDetails', cara)), false);
await A.signOut();

console.log('A job seeker asking to join a company team');
const caraReq = { id: `acme.io__${cara}`, businessId: 'acme.io', companyName: 'Acme', uid: cara, name: 'Cara B', status: 'requested', invitedAt: '2026-12-17T10:00:00Z' };
await A.signIn('cara@gmail.com', 'Password123!');
await check('Cara asks to join Acme\'s team', () => setDoc(doc(db, 'teamMembers', caraReq.id), caraReq), true);
await check('cannot approve her own request', () => updateDoc(doc(db, 'teamMembers', caraReq.id), { status: 'active', joinedAt: '2026-12-17T11:00:00Z' }), false);
await check('cannot ask in someone else\'s name', () => setDoc(doc(db, 'teamMembers', 'acme.io__someone'), { ...caraReq, id: 'acme.io__someone', uid: 'someone' }), false);
await A.signOut();
await A.signIn('eve@evil.com', 'Password123!');
await check('a business account cannot ask to join as a team member', () => setDoc(doc(db, 'teamMembers', `acme.io__${eve}`), { ...caraReq, id: `acme.io__${eve}`, uid: eve }), false);
await A.signOut();
await A.signIn('alice@acme.io', 'Password123!');
await check('Acme approves Cara onto its team', () => updateDoc(doc(db, 'teamMembers', caraReq.id), { status: 'active', joinedAt: '2026-12-17T11:00:00Z' }), true);
await deleteDoc(doc(db, 'teamMembers', caraReq.id));
await A.signOut();

console.log('Work roles: everyone starts as a Member');
const board = { id: 'board-roles', businessId: 'acme.io', name: 'Roles board' };
const bobInvite = { id: 'acme.io__dan@acme.io', businessId: 'acme.io', companyName: 'Acme', email: 'dan@acme.io', name: 'Dan', status: 'invited', invitedAt: '2026-12-17T10:00:00Z' };
await A.signIn('bob@acme.io', 'Password123!');
await check('Bob (Member) makes a board', () => setDoc(doc(db, 'projects', board.id), board), true);
await check('Bob (Member) cannot delete it', () => deleteDoc(doc(db, 'projects', board.id)), false);
await check('Bob (Member) cannot invite people', () => setDoc(doc(db, 'teamMembers', bobInvite.id), bobInvite), false);
await check('Bob cannot make himself an admin', () => setDoc(doc(db, 'companies', 'acme.io', 'mapRoles', bob), { role: 'admin', name: 'Bob' }), false);
await check('Bob sees his own role', () => getDoc(doc(db, 'companies', 'acme.io', 'mapRoles', bob)), true);
await A.signOut();
await A.signIn('alice@acme.io', 'Password123!');
await check('Alice (Owner) makes Bob an admin', () => setDoc(doc(db, 'companies', 'acme.io', 'mapRoles', bob), { role: 'admin', name: 'Bob', setBy: alice, at: '2026-12-17' }), true);
await A.signOut();
await A.signIn('bob@acme.io', 'Password123!');
await check('Bob (Admin) invites people', () => setDoc(doc(db, 'teamMembers', bobInvite.id), bobInvite), true);
await check('Bob (Admin) deletes the board', () => deleteDoc(doc(db, 'projects', board.id)), true);
await deleteDoc(doc(db, 'teamMembers', bobInvite.id));
await A.signOut();
await A.signIn('alice@acme.io', 'Password123!');
await deleteDoc(doc(db, 'companies', 'acme.io', 'mapRoles', bob));
await A.signOut();
console.log('Hire access: granted on the Team page');
const hireJob = { id: 'job-hire-1', title: 'Analyst', businessId: 'acme.io', status: 'active', testIds: [] };
await A.signIn('bob@acme.io', 'Password123!');
await check('Bob without Hire access cannot post a job', () => setDoc(doc(db, 'jobs', hireJob.id), hireJob), false);
await A.signOut();
await A.signIn('alice@acme.io', 'Password123!');
await check('Alice gives Bob Hire access', () => setDoc(doc(db, 'companies', 'acme.io', 'mapRoles', bob), { role: 'employee', hire: true, name: 'Bob' }), true);
await A.signOut();
await A.signIn('bob@acme.io', 'Password123!');
await check('Bob with Hire access posts a job', () => setDoc(doc(db, 'jobs', hireJob.id), hireJob), true);
await check('and deletes it', () => deleteDoc(doc(db, 'jobs', hireJob.id)), true);
await A.signOut();
await A.signIn('alice@acme.io', 'Password123!');
await deleteDoc(doc(db, 'companies', 'acme.io', 'mapRoles', bob));
await A.signOut();

console.log('A job seeker on the company\'s side (Work | Hire)');
const caraMember = { id: `acme.io__${cara}`, businessId: 'acme.io', companyName: 'Acme', uid: cara, name: 'Cara B', status: 'requested', invitedAt: '2026-12-17T10:00:00Z' };
const sideJob = { id: 'job-side-1', title: 'Analyst', businessId: 'acme.io', status: 'active', testIds: [] };
await A.signIn('cara@gmail.com', 'Password123!');
await setDoc(doc(db, 'teamMembers', caraMember.id), caraMember);
await check('before she\'s approved, Cara cannot see Acme\'s team', () => getDocs(query(collection(db, 'teamMembers'), where('businessId', '==', 'acme.io'))), false);
await A.signOut();
await A.signIn('alice@acme.io', 'Password123!');
await updateDoc(doc(db, 'teamMembers', caraMember.id), { status: 'active', joinedAt: '2026-12-17T11:00:00Z' });
const hb = { id: 'doc-hb', businessId: 'acme.io', title: 'Handbook', kind: 'handbook', body: 'Be kind', needsSignature: true, forNewStarters: true, createdBy: 'alice', createdByName: 'Alice', createdAt: '2026-12-17' };
const hbSign = { id: `doc-hb__${caraMember.id}`, businessId: 'acme.io', companyName: 'Acme', docId: 'doc-hb', title: 'Handbook', memberId: caraMember.id, uid: cara, sentAt: '2026-12-17' };
await check('Alice adds an onboarding document', () => setDoc(doc(db, 'companyDocs', hb.id), hb), true);
const note = { id: 'note-1', businessId: 'acme.io', title: 'Refunds', body: '<p>How we do refunds</p>', createdBy: alice, createdByName: 'Alice', createdAt: '2026-12-23', updatedBy: alice, updatedByName: 'Alice', updatedAt: '2026-12-23', rev: 1 };
await check('Alice writes a page in Docs & notes', () => setDoc(doc(db, 'companyNotes', note.id), note), true);
await check('and sends it to Cara to sign', () => setDoc(doc(db, 'docSigns', hbSign.id), hbSign), true);
await check('but cannot sign it for her', () => updateDoc(doc(db, 'docSigns', hbSign.id), { signedAt: '2026-12-17', signedName: 'Cara B' }), false);
await check('Alice sends Cara a course (with the test it ends in)', () => setDoc(doc(db, 'assignments', 'asg-course-1'), { id: 'asg-course-1', businessId: 'acme.io', companyName: 'Acme', memberId: caraMember.id, uid: cara, testId: 'test-sql-01', courseId: 'sql-course', assignedAt: '2026-12-17T12:00:00Z' }), true);
await A.signOut();
await A.signIn('cara@gmail.com', 'Password123!');
await check('Cara (on the team) sees Acme\'s team', () => getDocs(query(collection(db, 'teamMembers'), where('businessId', '==', 'acme.io'))), true);
await check('and its work and training sent out', () => getDocs(query(collection(db, 'assignments'), where('businessId', '==', 'acme.io'))), true);
await check('reads the document sent to her', () => getDoc(doc(db, 'companyDocs', hb.id)), true);
await check('reads the company\'s Docs & notes', () => getDocs(query(collection(db, 'companyNotes'), where('businessId', '==', 'acme.io'))), true);
await check('edits a page', () => updateDoc(doc(db, 'companyNotes', note.id), { body: '<p>New</p>', updatedBy: cara, updatedByName: 'Cara B', updatedAt: '2026-12-24', rev: 2 }), true);
await check('pins a page', () => updateDoc(doc(db, 'companyNotes', note.id), { pinned: true }), true);
await check('cannot edit it in Alice\'s name', () => updateDoc(doc(db, 'companyNotes', note.id), { body: 'x', updatedBy: alice }), false);
await check('cannot move it to another company', () => updateDoc(doc(db, 'companyNotes', note.id), { businessId: 'evil.com' }), false);
await check('as a Member, cannot delete Alice\'s page', () => deleteDoc(doc(db, 'companyNotes', note.id)), false);
await check('writes a page of her own', () => setDoc(doc(db, 'companyNotes', 'note-2'), { ...note, id: 'note-2', createdBy: cara, updatedBy: cara }), true);
await check('and deletes it', () => deleteDoc(doc(db, 'companyNotes', 'note-2')), true);
await check('cannot write one in another company', () => setDoc(doc(db, 'companyNotes', 'note-3'), { ...note, id: 'note-3', businessId: 'evil.com', createdBy: cara }), false);
await check('as a Member, cannot change it', () => updateDoc(doc(db, 'companyDocs', hb.id), { title: 'x' }), false);
await check('signs it', () => updateDoc(doc(db, 'docSigns', hbSign.id), { signedAt: '2026-12-18', signedName: 'Cara B' }), true);
await check('only once', () => updateDoc(doc(db, 'docSigns', hbSign.id), { signedAt: '2026-12-19', signedName: 'Cara' }), false);
await check('as a Member, cannot send documents', () => setDoc(doc(db, 'docSigns', 'doc-hb__x'), { ...hbSign, id: 'doc-hb__x', memberId: 'x' }), false);
await check('and finishes her course\'s test', () => updateDoc(doc(db, 'assignments', 'asg-course-1'), { completedAt: '2026-12-18', score: 81 }), true);
const treq = { id: 'tr-1', businessId: 'acme.io', companyName: 'Acme', uid: cara, name: 'Cara B', email: 'cara@gmail.com', phone: '07700900123', brief: 'Zendesk refunds', overview: { title: 'Refunds', summary: '', appName: 'Zendesk', minutes: 20, lessons: [] }, status: 'new', createdAt: '2026-12-17' };
await check('asks for training and a call', () => setDoc(doc(db, 'trainingRequests', treq.id), treq), true);
await check('cannot mark it delivered herself', () => updateDoc(doc(db, 'trainingRequests', treq.id), { status: 'done' }), false);
await check('cannot ask in someone else\'s name', () => setDoc(doc(db, 'trainingRequests', 'tr-2'), { ...treq, id: 'tr-2', uid: 'someone' }), false);
await check('and its boards', () => getDocs(query(collection(db, 'projects'), where('businessId', '==', 'acme.io'))), true);
await check('and everyone\'s Work roles', () => getDocs(collection(db, 'companies', 'acme.io', 'mapRoles')), true);
await check('without Hire, not its applicants', () => getDocs(query(collection(db, 'leads'), where('businessId', '==', 'acme.io'))), false);
await check('without Hire, cannot post a job', () => setDoc(doc(db, 'jobs', sideJob.id), sideJob), false);
await check('as a Member, cannot invite people', () => setDoc(doc(db, 'teamMembers', 'acme.io__fay@x.com'), { id: 'acme.io__fay@x.com', businessId: 'acme.io', companyName: 'Acme', email: 'fay@x.com', name: 'Fay', status: 'invited', invitedAt: '2026-12-17' }), false);
await A.signOut();
await A.signIn('alice@acme.io', 'Password123!');
await check('Alice makes Cara an admin with Hire', () => setDoc(doc(db, 'companies', 'acme.io', 'mapRoles', cara), { role: 'admin', hire: true, name: 'Cara B' }), true);
await A.signOut();
await A.signIn('cara@gmail.com', 'Password123!');
await check('Cara with Hire sees its applicants', () => getDocs(query(collection(db, 'leads'), where('businessId', '==', 'acme.io'))), true);
await check('and posts a job', () => setDoc(doc(db, 'jobs', sideJob.id), sideJob), true);
await check('and deletes it', () => deleteDoc(doc(db, 'jobs', sideJob.id)), true);
await check('as an admin, invites people', () => setDoc(doc(db, 'teamMembers', 'acme.io__fay@x.com'), { id: 'acme.io__fay@x.com', businessId: 'acme.io', companyName: 'Acme', email: 'fay@x.com', name: 'Fay', status: 'invited', invitedAt: '2026-12-17' }), true);
await deleteDoc(doc(db, 'teamMembers', 'acme.io__fay@x.com'));
await check('still cannot change the company\'s details', () => updateDoc(doc(db, 'companies', 'acme.io'), { sector: 'retail' }), false);
await check('leaves the team', () => deleteDoc(doc(db, 'teamMembers', caraMember.id)), true);
await check('and then cannot post a job any more', () => setDoc(doc(db, 'jobs', sideJob.id), sideJob), false);
await check('or see Acme\'s team', () => getDocs(query(collection(db, 'teamMembers'), where('businessId', '==', 'acme.io'))), false);
await A.signOut();
await A.signIn('alice@acme.io', 'Password123!');
await deleteDoc(doc(db, 'companies', 'acme.io', 'mapRoles', cara));
await A.signOut();

console.log('Jobs, tests and applications');
const job = { id: 'job-1', title: 'Analyst', companyName: 'Acme', companyLogo: '', businessId: 'acme.io', location: 'Leeds', workType: 'Remote', salaryRange: '', description: '', department: '', postedDate: '2026-10-28', requirements: [], testIds: [], testPassingScore: 70, testsRequired: false, invitations: [], applicantCount: 0, status: 'active' };
const noop = (e) => { throw e; };
await A.signIn('alice@acme.io', 'Password123!');
await check('Alice posts a job for Acme', () => C.syncJobs([], [job], noop), true);
await check('Alice writes a test for Acme', () => C.syncTests([], [{ id: 'test-custom-1', title: 'Acme SQL', type: 'custom', businessId: 'acme.io', questions: [] }], noop), true);
const acmeTest = { id: 'test-custom-1', title: 'Acme SQL', type: 'custom', businessId: 'acme.io', questions: [] };
await check('cannot write a test that is already public', () => setDoc(doc(db, 'tests', 'test-custom-9'), { ...acmeTest, id: 'test-custom-9', publicStatus: 'approved' }), false);
await check('cannot approve her own test for the public library', () => setDoc(doc(db, 'tests', 'test-custom-1'), { ...acmeTest, publicStatus: 'approved' }), false);
await check('cannot mark it turned down either', () => setDoc(doc(db, 'tests', 'test-custom-1'), { ...acmeTest, publicStatus: 'rejected' }), false);
await check('asks for it to join the public library', () => setDoc(doc(db, 'tests', 'test-custom-1'), { ...acmeTest, publicStatus: 'pending' }), true);
await check('Alice cannot post a job for another company', () => C.syncJobs([], [{ ...job, id: 'job-x', businessId: 'rival.io' }], noop), false);
await check('Alice cannot make a Corprax library test', () => setDoc(doc(db, 'tests', 'test-vetter-1'), { id: 'test-vetter-1', type: 'standard', title: 'x' }), false);
await check('Alice sends the job to Cara and tells her', async () => {
  await C.syncJobs([job], [{ ...job, invitations: [{ candidateId: cara, invitedAt: '2026-10-28', via: 'invite' }] }], noop);
  await C.syncNotifications([], [{ id: 'note-1', userId: cara, kind: 'job-invite', jobId: 'job-1', createdAt: new Date().toISOString(), read: false }], noop);
}, true);
await check('Alice emails it to dan@example.com', () => C.syncJobs([job], [{ ...job, invitedEmails: ['dan@example.com'] }], noop), true);
await A.signOut();

console.log('    visitors:');
await check('anyone can see jobs, tests and profiles', async () => { await getDocs(collection(db, 'jobs')); await getDocs(collection(db, 'tests')); await getDocs(collection(db, 'profiles')); }, true);
await check('anyone can see approved companies', () => getDocs(query(collection(db, 'companies'), where('status', '==', 'active'))), true);
await check('visitors cannot see who a job was sent to', () => getDocs(query(collectionGroup(db, 'invitations'), where('businessId', '==', 'acme.io'))), false);

await A.signIn('cara@gmail.com', 'Password123!');
console.log('    Cara:');
await check('sees her invitation and notification', async () => {
  const inv = await getDocs(query(collectionGroup(db, 'invitations'), where('candidateId', '==', cara)));
  const notes = await getDocs(query(collection(db, 'notifications'), where('userId', '==', cara)));
  if (inv.size !== 1 || notes.size !== 1) throw new Error(`${inv.size} invitations, ${notes.size} notifications`);
}, true);
await check('marks it read', () => updateDoc(doc(db, 'notifications', 'note-1'), { read: true }), true);
await check('records starting the tests', () => updateDoc(doc(db, 'jobs', 'job-1', 'invitations', cara), { startedAt: new Date().toISOString() }), true);
await check('cannot change how she was invited', () => updateDoc(doc(db, 'jobs', 'job-1', 'invitations', cara), { via: 'link' }), false);
const t1 = { testId: 'test-1', startedAt: '2026-11-02T09:00:00.000Z' };
const t2 = { testId: 'test-1', startedAt: '2026-11-02T10:00:00.000Z' };
await check('records starting a test attempt', () => updateDoc(doc(db, 'jobs', 'job-1', 'invitations', cara), { attempts: [t1] }), true);
await check('records a second attempt and submitting the first', () => updateDoc(doc(db, 'jobs', 'job-1', 'invitations', cara), { attempts: [{ ...t1, finishedAt: '2026-11-02T09:30:00.000Z' }, t2] }), true);
await check('cannot wipe an attempt she left unsubmitted', () => updateDoc(doc(db, 'jobs', 'job-1', 'invitations', cara), { attempts: [t1] }), false);
await check('applies', () => C.apply(job, cara, undefined), true);
const sub = { id: `test-1__${cara}__1`, candidateId: cara, candidateName: 'Cara B', businessId: 'acme.io', jobId: 'job-1', testId: 'test-1', testTitle: 'T', score: 80, completedAt: '2026-11-04T10:00:00.000Z', answers: [{ id: 'q1', answer: 'B' }] };
await check('keeps her answers for Acme', () => setDoc(doc(db, 'submissions', sub.id), sub), true);
await check('reads back her own answers', () => getDoc(doc(db, 'submissions', sub.id)), true);
await check('cannot change her answers afterwards', () => updateDoc(doc(db, 'submissions', sub.id), { score: 100 }), false);
await check('cannot keep answers as someone else', () => setDoc(doc(db, 'submissions', 'x'), { ...sub, id: 'x', candidateId: eve }), false);
await check('cannot keep answers without a company', () => setDoc(doc(db, 'submissions', 'y'), { ...sub, id: 'y', businessId: '' }), false);
console.log('    applicants:', (await getDoc(doc(db, 'jobs', 'job-1'))).data().applicantCount);
await check('cannot add applicants without applying', () => updateDoc(doc(db, 'jobs', 'job-1'), { applicantCount: increment(1) }), false);
await check('cannot edit the job', () => updateDoc(doc(db, 'jobs', 'job-1'), { title: 'Hacked' }), false);
await check('cannot apply as someone else', () => setDoc(doc(db, 'applications', `job-1__${eve}`), { jobId: 'job-1', candidateId: eve, businessId: 'acme.io', appliedAt: '' }), false);
await check('cannot see Dan\'s emailed invite', () => getDocs(query(collectionGroup(db, 'emailInvites'), where('email', '==', 'dan@example.com'))), false);
await check('cannot write a test', () => setDoc(doc(db, 'tests', 'test-custom-2'), { id: 'test-custom-2', type: 'custom', businessId: 'acme.io' }), false);
await check('posts on the feed', () => C.syncSocial({ posts: [], comments: {}, kudosGiven: [], following: [] }, { posts: [{ id: 'post-1', authorId: cara, text: 'Hi', createdAt: new Date().toISOString() }], comments: { 'post-1': [{ id: 'cmt-1', authorId: cara, text: 'me', createdAt: new Date().toISOString() }] }, kudosGiven: ['post-1'], following: ['acme.io'] }, cara, noop), true);
await A.signOut();

await A.signIn('alice@acme.io', 'Password123!');
console.log('    Alice:');
await check('sees who she sent the job to', () => getDocs(query(collectionGroup(db, 'invitations'), where('businessId', '==', 'acme.io'))), true);
await check('sees Cara\'s application', () => getDocs(query(collection(db, 'applications'), where('businessId', '==', 'acme.io'))), true);
const caraLead = { id: `job-1__${cara}`, jobId: 'job-1', candidateId: cara, businessId: 'acme.io', stage: 'interview', note: 'Strong', updatedAt: '2026-10-31', history: [{ stage: 'interview', at: '2026-10-31' }] };
await check('moves Cara to interview', () => setDoc(doc(db, 'leads', caraLead.id), caraLead), true);
await check('tells Cara her new stage', () => setDoc(doc(db, 'notifications', 'note-stage-1'), { id: 'note-stage-1', userId: cara, kind: 'stage', stage: 'interview', jobId: 'job-1', createdAt: new Date().toISOString(), read: false }), true);
await check('sees her leads', () => getDocs(query(collection(db, 'leads'), where('businessId', '==', 'acme.io'))), true);
await check('reads Cara\'s answers on Acme\'s test', async () => { const s = await getDocs(query(collection(db, 'submissions'), where('businessId', '==', 'acme.io'), where('candidateId', '==', cara))); if (s.size !== 1) throw new Error(`${s.size}`); }, true);
await check('cannot change Cara\'s answers', () => updateDoc(doc(db, 'submissions', `test-1__${cara}__1`), { score: 10 }), false);
await check('cannot file a lead under another company', () => setDoc(doc(db, 'leads', caraLead.id), { ...caraLead, businessId: 'evil.com' }), false);
await check('cannot use a stage that does not exist', () => setDoc(doc(db, 'leads', caraLead.id), { ...caraLead, stage: 'secret' }), false);
const draft = { id: 'draft-1', businessId: 'acme.io', test: { id: 'draft-1', title: 'Draft', questions: [] }, updatedAt: '2026-11-01' };
await check('saves a test draft', () => setDoc(doc(db, 'testDrafts', draft.id), draft), true);
await check('sees her drafts', () => getDocs(query(collection(db, 'testDrafts'), where('businessId', '==', 'acme.io'))), true);
await check('cannot move a draft to another company', () => setDoc(doc(db, 'testDrafts', draft.id), { ...draft, businessId: 'evil.com' }), false);
await check('cannot save a draft for the Corprax library', () => setDoc(doc(db, 'testDrafts', 'draft-2'), { ...draft, id: 'draft-2', businessId: '' }), false);
await check('cannot give kudos as Cara', () => setDoc(doc(db, 'kudos', `x__${cara}`), { itemId: 'x', uid: cara }), false);
await check('cannot delete Cara\'s post', () => deleteDoc(doc(db, 'posts', 'post-1')), false);
await check('cannot read Cara\'s notifications', () => getDocs(query(collection(db, 'notifications'), where('userId', '==', cara))), false);
await check('cannot see who Cara follows', () => getDoc(doc(db, 'follows', cara)), false);
await A.signOut();

await A.signIn('eve@evil.com', 'Password123!');
console.log('    Eve (not at Acme):');
await check('cannot see who Acme sent its job to', () => getDocs(query(collectionGroup(db, 'invitations'), where('businessId', '==', 'acme.io'))), false);
await check('cannot see Acme\'s applications', () => getDocs(query(collection(db, 'applications'), where('businessId', '==', 'acme.io'))), false);
await check('cannot see Acme\'s leads', () => getDocs(query(collection(db, 'leads'), where('businessId', '==', 'acme.io'))), false);
await check('cannot move Acme\'s leads', () => setDoc(doc(db, 'leads', caraLead.id), { ...caraLead, stage: 'archived' }), false);
await check('cannot see Acme\'s drafts', () => getDocs(query(collection(db, 'testDrafts'), where('businessId', '==', 'acme.io'))), false);
await check('cannot read Cara\'s answers on Acme\'s test', () => getDocs(query(collection(db, 'submissions'), where('businessId', '==', 'acme.io'), where('candidateId', '==', cara))), false);
await check('cannot read them by id either', () => getDoc(doc(db, 'submissions', `test-1__${cara}__1`)), false);
await check('cannot delete Acme\'s draft', () => deleteDoc(doc(db, 'testDrafts', 'draft-1')), false);
await check('cannot edit Acme\'s job', () => updateDoc(doc(db, 'jobs', 'job-1'), { title: 'Hacked' }), false);
await check('cannot edit Acme\'s test', () => updateDoc(doc(db, 'tests', 'test-custom-1'), { title: 'Hacked' }), false);
await A.signOut();

await A.signIn('cara@gmail.com', 'Password123!');
console.log('    Cara:');
await check('cannot see her own stage or notes', () => getDoc(doc(db, 'leads', caraLead.id)), false);
await check('cannot see Acme\'s test drafts', () => getDoc(doc(db, 'testDrafts', 'draft-1')), false);
await A.signOut();

console.log('    Dan, emailed before he had an account:');
await A.signUp({ role: 'candidate', name: 'Dan', email: 'dan@example.com', password: 'Password123!' });
const dan = F.auth().currentUser.uid;
await verify('dan@example.com');
await check('sees the job emailed to him', async () => { const s = await getDocs(query(collectionGroup(db, 'emailInvites'), where('email', '==', 'dan@example.com'))); if (s.size !== 1) throw new Error(`${s.size}`); }, true);
await check('puts himself on it', () => setDoc(doc(db, 'jobs', 'job-1', 'invitations', dan), { candidateId: dan, invitedAt: '2026-10-28', via: 'email', jobId: 'job-1', businessId: 'acme.io' }), true);
await check('cannot claim he was picked by the company', () => setDoc(doc(db, 'jobs', 'job-1', 'invitations', `${dan}`), { candidateId: dan, invitedAt: '2026-10-28', via: 'invite', jobId: 'job-1', businessId: 'acme.io' }), false);
await A.signOut();

console.log('No work email (mo@gmail.com)');
await A.signUp({ role: 'recruiter', name: 'Mo', email: 'mo@gmail.com', password: 'Password123!', company: { name: "Mo's Bakery", website: '', noWorkEmail: true } });
const mo = F.auth().currentUser.uid;
await verify('mo@gmail.com');
await check('cannot claim gmail.com as a company', () => setDoc(doc(db, 'companies', 'gmail.com'), { name: 'G', website: '', domain: 'gmail.com', ownerUid: mo, ownerName: 'Mo', ownerEmail: 'mo@gmail.com', status: 'active' }), false);
await check('opens his company at once', async () => { await A.finishCompanySetup(await account(mo)); if ((await account(mo)).status !== 'active') throw new Error((await account(mo)).status); }, true);
await check('cannot give his company a plan', () => updateDoc(doc(db, 'companies', `review-${mo}`), { plan: 'scale' }), false);
await A.signOut();

console.log('No work email, still waiting from before the check was removed (nia@outlook.com)');
await A.signUp({ role: 'recruiter', name: 'Nia', email: 'nia@outlook.com', password: 'Password123!', company: { name: 'Nia Studio', website: 'nia.studio', noWorkEmail: true } });
const nia = F.auth().currentUser.uid;
await verify('nia@outlook.com');
await A.finishCompanySetup(await account(nia));
await check('cannot recreate a company record as someone else', () => setDoc(doc(db, 'companies', `review-${mo}`), { name: 'X', website: '', ownerUid: nia, ownerName: 'Nia', status: 'active' }), false);
// Her records say she's waiting, as sign-ups before 2026-12-18 did (rule-free emulator access)
for (const path of [`users/${nia}`, `companies/review-${nia}`])
  await fetch(`http://127.0.0.1:8080/v1/projects/${PROJECT}/databases/(default)/documents/${path}?updateMask.fieldPaths=status`, {
    method: 'PATCH', headers: { Authorization: 'Bearer owner', 'Content-Type': 'application/json' }, body: JSON.stringify({ fields: { status: { stringValue: 'pending-review' } } }),
  });
await check('opens her own company', async () => A.openOwnCompany(await account(nia)), true);
await check('Nia and her company are both active', async () => {
  const [a, c] = [await account(nia), (await getDoc(doc(db, 'companies', `review-${nia}`))).data()];
  if (a.status !== 'active' || c?.status !== 'active' || a.companyId !== `review-${nia}`) throw new Error(`${a.status} ${c?.status}`);
}, true);
await A.signOut();

console.log('Course sign-ups (signed out)');
const signup = { courseId: 'data-analysis-bootcamp', courseTitle: 'Data Analysis Bootcamp', price: 5000, name: 'Sam', email: 'sam@example.com', phone: '+44 7700 900123', note: '' };
await check('signs up with email and phone', () => addDoc(collection(db, 'courseSignups'), { ...signup, createdAt: serverTimestamp() }), true);
await check('cannot sign up without a phone', () => { const { phone, ...rest } = signup; return addDoc(collection(db, 'courseSignups'), { ...rest, createdAt: serverTimestamp() }); }, false);
await check('cannot sign up with a bad email', () => addDoc(collection(db, 'courseSignups'), { ...signup, email: 'not-an-email', createdAt: serverTimestamp() }), false);
await check('cannot claim to be someone signed in', () => addDoc(collection(db, 'courseSignups'), { ...signup, uid: 'someone', createdAt: serverTimestamp() }), false);
await check('cannot read sign-ups', () => getDocs(collection(db, 'courseSignups')), false);

console.log('Corprax team');
// Admins are made by hand in the Firebase console; here, through the emulator's rule-free access
await fetch(`http://127.0.0.1:8080/v1/projects/${PROJECT}/databases/(default)/documents/users/${cara}?updateMask.fieldPaths=role`, {
  method: 'PATCH', headers: { Authorization: 'Bearer owner', 'Content-Type': 'application/json' }, body: JSON.stringify({ fields: { role: { stringValue: 'admin' } } }),
});
await A.signIn('cara@gmail.com', 'Password123!');
const all = await A.allCompanies();
console.log('    companies:', all.map((c) => c.name).join(', '));
await check('admin sees every company with its owner', () => { const m = all.find((c) => c.ownerUid === mo); if (!m || m.ownerEmail !== 'mo@gmail.com') throw new Error(JSON.stringify(m)); }, true);
await check('admin suspends Mo', () => A.decideCompany(all.find((c) => c.ownerUid === mo), false), true);
await check('and restores him', () => A.decideCompany(all.find((c) => c.ownerUid === mo), true), true);
const client = CS.newClientSim('test-da-sim', { company: 'Smith & Co', managerName: 'Sarah Jones', managerRole: 'Head of Data' });
await check('admin makes a client link', () => CS.saveClientSim(client), true);
await check('admin makes several client links at once', () => CS.saveClientSims([CS.newClientSim('test-da-sim', client), CS.newClientSim('test-da-sim', client)], () => {}), true);
await check('admin edits a client link and lists them', async () => { await CS.saveClientSim({ ...client, company: 'Smith Ltd' }); if ((await CS.listClientSims()).length !== 3) throw new Error('count'); }, true);
await check('admin approves Acme\'s test for the public library', () => updateDoc(doc(db, 'tests', 'test-custom-1'), { publicStatus: 'approved' }), true);
await check('admin gives Bob Hire access at Acme (Team page)', () => setDoc(doc(db, 'companies', 'acme.io', 'mapRoles', bob), { role: 'employee', hire: true, name: 'Bob', setBy: cara, at: '2026-12-19' }), true);
await check('and takes it away again', () => deleteDoc(doc(db, 'companies', 'acme.io', 'mapRoles', bob)), true);
await check('admin reads course sign-ups', async () => { if ((await getDocs(collection(db, 'courseSignups'))).size !== 1) throw new Error('missing'); }, true);
console.log('    Mo now:', (await account(mo)).status);
await A.signOut();

await check('a client opens their link signed out', async () => { if ((await CS.loadClientSim(client.id))?.company !== 'Smith Ltd') throw new Error('missing'); }, true);
await check('but cannot list the others', () => CS.listClientSims(), false);
await check('or change it', () => CS.saveClientSim({ ...client, company: 'Mine' }), false);
await check('or delete it', () => CS.deleteClientSim(client.id), false);

await A.signIn('alice@acme.io', 'Password123!');
console.log('    Alice, with her test public:');
await check('a company cannot list client links', () => CS.listClientSims(), false);
await check('or make one', () => CS.saveClientSim(CS.newClientSim('test-da-sim', client)), false);
await check('cannot change it and keep it approved', () => updateDoc(doc(db, 'tests', 'test-custom-1'), { title: 'Changed quietly' }), false);
await check('changes it, which sends it back for approval', () => updateDoc(doc(db, 'tests', 'test-custom-1'), { title: 'Changed', publicStatus: 'pending' }), true);
await check('takes it out of the public library', () => setDoc(doc(db, 'tests', 'test-custom-1'), { ...acmeTest, title: 'Changed' }), true);
await A.signOut();

console.log('Environment library');
const envSub = (uid, extra = {}) => ({ app: 'Meta Ads Manager', name: 'Meta Ads', product: 'ads manager', summary: 'Campaigns', features: ['Campaigns'], added: ['Campaigns'], builtFor: 'Launch', owner: 'Acme', createdAt: '2026-11-15T00:00:00Z', createdBy: uid, status: 'pending', ...extra });
const submit = (id, uid, data = envSub(uid)) => {
  const b = writeBatch(db);
  b.set(doc(db, 'environmentSubmissions', id), data);
  b.set(doc(db, 'submissionPages', id), { html: '<p>Ads</p>', callouts: [] });
  return b.commit();
};
const libApp = { app: 'Meta Ads Manager', name: 'Meta Ads', product: 'ads manager', summary: 'Campaigns', features: ['Campaigns'], version: 1, builtFor: 'Launch', createdAt: '2026-11-15T00:00:00Z', updatedAt: '2026-11-15T00:00:00Z', uses: 0 };
await A.signIn('alice@acme.io', 'Password123!');
await check('a company sends a simulation it built for review', () => submit('sub-1', alice), true);
await check('cannot send one as someone else', () => submit('sub-2', bob, envSub(bob)), false);
await check('cannot send one already approved', () => submit('sub-3', alice, envSub(alice, { status: 'approved' })), false);
await check('reads back what it sent', () => getDoc(doc(db, 'submissionPages', 'sub-1')), true);
await check('cannot approve its own', () => updateDoc(doc(db, 'environmentSubmissions', 'sub-1'), { status: 'approved' }), false);
await check('cannot put an app straight into the library', () => setDoc(doc(db, 'environments', 'env-x'), libApp), false);
await check('cannot change a library page', () => setDoc(doc(db, 'environmentPages', 'env-x'), { html: 'x' }), false);
await A.signOut();
await A.signIn('bob@acme.io', 'Password123!');
await check('a colleague cannot read someone else\'s submission', () => getDoc(doc(db, 'environmentSubmissions', 'sub-1')), false);
await check('nor its page', () => getDoc(doc(db, 'submissionPages', 'sub-1')), false);
await A.signOut();
await A.signIn('cara@gmail.com', 'Password123!');
await check('the Corprax team reads every submission', () => getDocs(collection(db, 'environmentSubmissions')), true);
await check('and its page', () => getDoc(doc(db, 'submissionPages', 'sub-1')), true);
await check('approves it into the library', async () => {
  const b = writeBatch(db);
  b.set(doc(db, 'environments', 'env-1'), libApp);
  b.set(doc(db, 'environmentPages', 'env-1'), { html: '<p>Ads</p>' });
  b.update(doc(db, 'environmentSubmissions', 'sub-1'), { status: 'approved', envId: 'env-1', version: 1 });
  await b.commit();
}, true);
await A.signOut();
await A.signIn('bob@acme.io', 'Password123!');
await check('another company account reads the library', () => getDocs(collection(db, 'environments')), true);
await check('and the app\'s page, to build on', () => getDoc(doc(db, 'environmentPages', 'env-1')), true);
await check('counts one use when building on it', () => updateDoc(doc(db, 'environments', 'env-1'), { uses: increment(1) }), true);
await check('cannot change the app\'s features', () => updateDoc(doc(db, 'environments', 'env-1'), { features: [] }), false);
await check('cannot delete it', () => deleteDoc(doc(db, 'environments', 'env-1')), false);
await A.signOut();
await A.signIn('eve@evil.com', 'Password123!');
await check('an account not approved at a company cannot read the library', () => getDoc(doc(db, 'environmentPages', 'env-1')), false);
await check('nor send to it', () => submit('sub-4', eve, envSub(eve)), false);
await A.signOut();

console.log('Company map');
{
  const mapCol = (name) => collection(db, 'companies', 'acme.io', name);
  const mapDoc = (name, id) => doc(db, 'companies', 'acme.io', name, id);
  const storeAs = (uid, name) => M.storeFor({ kind: 'company', companyId: 'acme.io', companyName: 'Acme', uid, userName: name, ownerUid: alice });
  let model = MC.emptyModel('acme.io', 'Acme');
  const saved = (cs) => { model = { ...MC.applyOps(model, cs.ops), version: cs.version }; };
  const commitAs = async (uid, name, ops, summary = 'change') => {
    const cs = MC.makeChangeSet(model, ops, summary, { uid, name });
    await storeAs(uid, name).commit(cs);
    saved(cs);
  };
  const A1 = { uid: alice, name: 'Alice' };
  const co = MC.createNode({ kind: 'company', name: 'Acme', description: 'Acme' }, A1, undefined, 'co');
  const dept = MC.createNode({ kind: 'department', name: 'Ops', description: 'Operations' }, A1, undefined, 'd-ops');
  const crm = MC.createNode({ kind: 'application', name: 'CRM', description: 'Sales CRM' }, A1, undefined, 's-crm');
  const person = MC.createNode({ kind: 'employee', name: 'Pat', description: 'Ops lead' }, A1, undefined, 'e-pat');

  await A.signIn('alice@acme.io', 'Password123!');
  await check('owner saves the first version of the map, with its audit entry', () => commitAs(alice, 'Alice', [co, dept, crm, person].map(MC.addNodeOp), 'seed'), true);
  await check('owner saves 40 items in one change', () => commitAs(alice, 'Alice', Array.from({ length: 40 }, (_, i) => MC.addNodeOp(MC.createNode({ kind: 'task', name: `Step ${i}`, description: 's' }, A1, undefined, `tk-${i}`))), 'bulk'), true);
  await check('owner reads the audit log', () => getDocs(mapCol('mapAudit')), true);
  await check('a node written without an audit entry is refused', () => setDoc(mapDoc('mapNodes', 'sneaky'), { ...crm, id: 'sneaky' }), false);
  await check('a stale version (someone saved first) is refused', async () => {
    const stale = { ...model, version: model.version - 1 };
    const cs = MC.makeChangeSet(stale, [MC.updateNodeOp(stale, 's-crm', { description: 'stale' })], 'stale', A1);
    await storeAs(alice, 'Alice').commit(cs);
  }, false);
  const firstChange = (await getDocs(mapCol('mapAudit'))).docs[0].id;
  await check('history cannot be rewritten', () => updateDoc(mapDoc('mapAudit', firstChange), { summary: 'nothing happened' }), false);
  await check('or deleted', () => deleteDoc(mapDoc('mapAudit', firstChange)), false);
  await check('owner makes Bob a developer', () => storeAs(alice, 'Alice').setRole({ uid: bob, role: 'developer', name: 'Bob' }), true);
  await check('nobody can be made owner', () => storeAs(alice, 'Alice').setRole({ uid: bob, role: 'owner', name: 'Bob' }), false);
  await A.signOut();

  await A.signIn('bob@acme.io', 'Password123!');
  await check('a developer lists the items developers may see', () => getDocs(query(mapCol('mapNodes'), where('permissions.view', 'array-contains', 'developer'))), true);
  await check('but not every item', () => getDocs(mapCol('mapNodes')), false);
  await check('nor a person record (people are for owners, admins and managers)', () => getDoc(mapDoc('mapNodes', 'e-pat')), false);
  await check('nor the audit log', () => getDocs(mapCol('mapAudit')), false);
  await check('a developer edits a system', () => commitAs(bob, 'Bob', [MC.updateNodeOp(model, 's-crm', { description: 'Sales and renewals CRM' })]), true);
  await check('but not a department', () => commitAs(bob, 'Bob', [MC.updateNodeOp(model, 'd-ops', { description: 'x' })]), false);
  await check('nor who may see a system', () => commitAs(bob, 'Bob', [MC.updateNodeOp(model, 's-crm', { permissions: { view: ['employee'], edit: ['developer'] } })]), false);
  await check('nor save a change in someone else\'s name', async () => {
    const cs = MC.makeChangeSet(model, [MC.updateNodeOp(model, 's-crm', { description: 'z' })], 'x', A1);
    await storeAs(bob, 'Bob').commit(cs);
  }, false);
  await check('nor change his own role', () => storeAs(bob, 'Bob').setRole({ uid: bob, role: 'admin', name: 'Bob' }), false);
  await A.signOut();

  await A.signIn('alice@acme.io', 'Password123!');
  await check('owner sets Bob back to employee', () => storeAs(alice, 'Alice').setRole({ uid: bob, role: 'employee', name: 'Bob' }), true);
  await A.signOut();
  await A.signIn('bob@acme.io', 'Password123!');
  await check('an employee views the organisation', () => getDocs(query(mapCol('mapNodes'), where('permissions.view', 'array-contains', 'employee'))), true);
  await check('but cannot edit anything', () => commitAs(bob, 'Bob', [MC.updateNodeOp(model, 's-crm', { description: 'nope' })]), false);
  await check('nor move things on the shared layout', () => storeAs(bob, 'Bob').saveLayout('all:none', { 's-crm': { x: 1, y: 1 } }), false);
  await A.signOut();

  // Work on the map, and agent approval
  await A.signIn('alice@acme.io', 'Password123!');
  await check('owner makes Bob a developer again', () => storeAs(alice, 'Alice').setRole({ uid: bob, role: 'developer', name: 'Bob' }), true);
  await check('owner saves a scenario', () => storeAs(alice, 'Alice').putDoc('mapScenarios', { id: 'scn-1', name: 'Standard', workflowId: 'wf' }), true);
  await check('and a simulation run', () => storeAs(alice, 'Alice').putDoc('mapRuns', { id: 'run-1', kind: 'workflow', mode: 'simulated' }), true);
  await check('a run cannot be changed afterwards', () => updateDoc(mapDoc('mapRuns', 'run-1'), { mode: 'production' }), false);
  await check('or deleted', () => deleteDoc(mapDoc('mapRuns', 'run-1')), false);
  await check('only known collections are writable', () => setDoc(mapDoc('mapAnything', 'x'), { id: 'x', createdBy: alice }), false);
  const agentNode = MC.createNode({ kind: 'agent', name: 'Bot', description: 'b', agent: { origin: 'in-house', adapter: 'model-provider', provider: 'Anthropic', version: 'v1', purpose: 'p', triggers: [], scopes: [], connection: 'not-configured', evaluations: [], approval: { state: 'pending' } } }, A1, undefined, 'a-bot');
  await check('owner adds an agent pending approval', () => commitAs(alice, 'Alice', [MC.addNodeOp(agentNode)]), true);
  await A.signOut();
  await A.signIn('bob@acme.io', 'Password123!');
  await check('a developer reads the team’s scenarios', () => getDocs(mapCol('mapScenarios')), true);
  await check('a developer cannot save work in someone else’s name', () => setDoc(mapDoc('mapScenarios', 'scn-2'), { id: 'scn-2', createdBy: alice }), false);
  await check('a developer edits the agent', () => commitAs(bob, 'Bob', [MC.updateNodeOp(model, 'a-bot', { description: 'Refund bot' })]), true);
  await check('but cannot approve it for deployment', () => commitAs(bob, 'Bob', [MC.updateNodeOp(model, 'a-bot', { agent: { ...model.nodes.find((n) => n.id === 'a-bot').agent, approval: { state: 'approved', by: 'Bob' } } })]), false);
  await A.signOut();
  await A.signIn('alice@acme.io', 'Password123!');
  await check('the owner approves it', () => commitAs(alice, 'Alice', [MC.updateNodeOp(model, 'a-bot', { agent: { ...model.nodes.find((n) => n.id === 'a-bot').agent, approval: { state: 'approved', by: 'Alice' } } })]), true);
  await check('owner sets Bob back to employee for the next checks', () => storeAs(alice, 'Alice').setRole({ uid: bob, role: 'employee', name: 'Bob' }), true);
  await A.signOut();
  await A.signIn('bob@acme.io', 'Password123!');
  await check('an employee cannot read simulation work', () => getDocs(mapCol('mapRuns')), false);
  await A.signOut();

  await A.signIn('eve@evil.com', 'Password123!');
  await check('another company cannot read its simulations', () => getDocs(mapCol('mapScenarios')), false);
  await check('another company cannot open the map', () => getDoc(mapDoc('mapMeta', 'model')), false);
  await check('or list its items', () => getDocs(query(mapCol('mapNodes'), where('permissions.view', 'array-contains', 'owner'))), false);
  await check('or write to it', () => commitAs(eve, 'Eve', [MC.updateNodeOp(model, 's-crm', { description: 'hacked' })]), false);
  await A.signOut();

  await A.signIn('dan@example.com', 'Password123!');
  await check('a candidate cannot open a company map', () => getDoc(mapDoc('mapMeta', 'model')), false);
  await check('or any item on it', () => getDocs(query(mapCol('mapNodes'), where('permissions.view', 'array-contains', 'employee'))), false);
  await A.signOut();

  await A.signIn('cara@gmail.com', 'Password123!');
  await check('the Corprax team can read a company map (support)', () => getDocs(mapCol('mapNodes')), true);
  await A.signOut();
}

console.log('Job assessments from the map');
{
  const base = { companyId: 'acme.io', companyName: 'Acme', title: 'Support simulation', roleName: '', workflowName: 'Refund', intro: '', steps: [], syntheticData: '', tasks: [{ id: 't1', kind: 'text', prompt: 'Do it' }], candidateLabel: 'Applicant', createdAt: new Date().toISOString(), status: 'open' };
  const open = 'tokOpen_' + 'a'.repeat(28);
  const old = 'tokExpired_' + 'b'.repeat(26);
  const sub = { answers: { t1: 'My answer' }, candidateName: 'Sam', startedAt: new Date().toISOString(), submittedAt: new Date().toISOString() };
  await A.signIn('alice@acme.io', 'Password123!');
  await check('owner creates a candidate link', () => AS.saveSession({ ...base, id: open, createdBy: alice, expiresAtMs: Date.now() + 86400000 }), true);
  await check('and an expired one', () => AS.saveSession({ ...base, id: old, createdBy: alice, expiresAtMs: Date.now() - 1000 }), true);
  await check('a short, guessable link is refused', () => AS.saveSession({ ...base, id: 'short', createdBy: alice, expiresAtMs: Date.now() + 1000 }), false);
  await check('cannot create one for another company', () => AS.saveSession({ ...base, companyId: 'evil.com', id: 'tokEvil_' + 'c'.repeat(28), createdBy: alice, expiresAtMs: Date.now() + 1000 }), false);
  await A.signOut();
  await check('a candidate with the link (no account) opens it', async () => { if (!(await AS.loadSession(open))) throw new Error('missing'); }, true);
  await check('but cannot list a company\'s assessments', () => getDocs(query(collection(db, 'assessmentSessions'), where('companyId', '==', 'acme.io'))), false);
  await check('hands in answers', () => AS.submit(open, sub), true);
  await check('only once', () => AS.submit(open, { ...sub, answers: { t1: 'changed' } }), false);
  await check('cannot read answers back', () => getDoc(doc(db, 'assessmentSessions', open, 'submission', 'main')), false);
  await check('cannot hand in after the link expires', () => AS.submit(old, sub), false);
  await check('cannot change the assessment', () => updateDoc(doc(db, 'assessmentSessions', open), { status: 'open', title: 'x' }), false);
  await A.signIn('eve@evil.com', 'Password123!');
  await check('another company cannot list them', () => getDocs(query(collection(db, 'assessmentSessions'), where('companyId', '==', 'acme.io'))), false);
  await check('or review them', () => AS.reviewSession(open, { score: 0, notes: 'x', by: 'Eve', at: '' }), false);
  await A.signOut();
  await A.signIn('alice@acme.io', 'Password123!');
  await check('the company lists its assessments', () => getDocs(query(collection(db, 'assessmentSessions'), where('companyId', '==', 'acme.io'))), true);
  await check('reads the answers', async () => { if ((await AS.loadSubmission(open))?.answers.t1 !== 'My answer') throw new Error('no'); }, true);
  await check('reviews and closes it', () => AS.reviewSession(open, { score: 80, notes: 'Good', by: 'Alice', at: new Date().toISOString() }, 'closed'), true);
  await check('but cannot rewrite what the candidate was asked', () => updateDoc(doc(db, 'assessmentSessions', open), { title: 'Changed' }), false);
  await A.signOut();
}

console.log('Leaving a company');
{
  await A.signUp({ role: 'recruiter', name: 'Lea', email: 'lea@acme.io', password: 'Password123!', company: { name: 'Acme', website: 'acme.io', noWorkEmail: false } });
  const lea = F.auth().currentUser.uid;
  await verify('lea@acme.io');
  await A.finishCompanySetup(await account(lea));
  await check('a colleague cannot drop the company but stay active', () => updateDoc(doc(db, 'users', lea), { companyId: 'other.io' }), false);
  await check('takes back her request to join', async () => A.leaveCompany(await account(lea)), true);
  await check('is back to choosing a company', async () => {
    const a = await account(lea);
    if (a.status !== 'setup' || a.companyId || a.companySetup) throw new Error(`${a.status} ${a.companyId}`);
  }, true);
  await check('asks to join Acme again', async () => A.chooseCompany(await account(lea), { name: 'Acme', website: '', noWorkEmail: false, joinCompanyId: 'acme.io' }), true);
  await A.signOut();
  await A.signIn('alice@acme.io', 'Password123!');
  await A.decideMember('acme.io', lea, true);
  await check('the owner cannot leave her own company', async () => A.leaveCompany(await account(alice)), false);
  await A.signOut();
  await A.signIn('lea@acme.io', 'Password123!');
  await check('an approved colleague leaves', async () => A.leaveCompany(await account(lea)), true);
  await check('then cannot see who works at Acme', () => getDocs(collection(db, 'companies', 'acme.io', 'members')), false);
  await check('sets up her own company (open at once, no Corprax check)', async () => {
    await A.chooseCompany(await account(lea), { name: 'Lea Co', website: '', noWorkEmail: false });
    if ((await account(lea)).status !== 'active') throw new Error((await account(lea)).status);
  }, true);
  await A.signOut();
}

console.log('Deleting accounts');
{
  const exists = async (path) => { await A.signIn('cara@gmail.com', 'Password123!'); const there = (await getDoc(doc(db, path))).exists(); await A.signOut(); return there; };
  await A.signUp({ role: 'candidate', name: 'Dee', email: 'dee@gmail.com', password: 'Password123!' });
  const dee = F.auth().currentUser.uid;
  await verify('dee@gmail.com');
  await P.saveProfile({ ...caraProfile, id: dee, name: 'Dee' });
  await setDoc(doc(db, 'submissions', 'sub-dee'), { id: 'sub-dee', candidateId: dee, businessId: 'acme.io', answers: [] });
  await setDoc(doc(db, 'follows', dee), { following: [] });
  await A.signOut();
  await A.signIn('eve@evil.com', 'Password123!');
  await check('someone else cannot delete her answers', () => deleteDoc(doc(db, 'submissions', 'sub-dee')), false);
  await check('or her account', () => deleteDoc(doc(db, 'users', dee)), false);
  await check('or mark it deleted', () => setDoc(doc(db, 'deletedAccounts', dee), { deletedAt: serverTimestamp() }), false);
  await A.signOut();
  await A.signIn('dee@gmail.com', 'Password123!');
  await check('a candidate deletes her own account', async () => { await D.confirmItsYou('Password123!'); await D.deleteMyAccount(await account(dee)); }, true);
  await check('and can no longer sign in', () => A.signIn('dee@gmail.com', 'Password123!'), false);
  await check('her profile, answers and account are gone', async () => {
    for (const p of [`profiles/${dee}`, `profileDetails/${dee}`, 'submissions/sub-dee', `users/${dee}`]) if (await exists(p)) throw new Error(p);
  }, true);

  await A.signIn('alice@acme.io', 'Password123!');
  await check('a company owner cannot delete her account outright', () => deleteDoc(doc(db, 'users', alice)), false);
  await check('but asks to close her company', async () => D.requestCompanyClosure(await account(alice), 'Acme', 'Closing down'), true);
  await A.signOut();
  await A.signIn('cara@gmail.com', 'Password123!');
  await check('the Corprax team sees the request', async () => { if (!(await D.listDeletionRequests()).some((r) => r.uid === alice)) throw new Error('missing'); }, true);
  await check('and closes Acme', () => D.adminCloseCompany('acme.io', (s) => console.log('    step:', s)), true);
  await check('Acme, its jobs and Alice\'s account are gone; Bob is back at setup', async () => {
    if ((await getDoc(doc(db, 'companies', 'acme.io'))).exists()) throw new Error('company');
    if ((await getDocs(query(collection(db, 'jobs'), where('businessId', '==', 'acme.io')))).size) throw new Error('jobs');
    if ((await getDocs(query(collection(db, 'tests'), where('businessId', '==', 'acme.io')))).size) throw new Error('tests');
    if ((await getDoc(doc(db, 'users', alice))).exists()) throw new Error('alice');
    const b = await account(bob);
    if (b.status !== 'setup' || b.companyId) throw new Error(`bob ${b.status} ${b.companyId}`);
  }, true);
  await A.signOut();
  await check('Alice\'s sign-in deletes itself when she next uses it', async () => {
    await A.signIn('alice@acme.io', 'Password123!');
    if (!(await D.removeDeletedSignIn(F.auth().currentUser))) throw new Error('not marked');
  }, true);
  await check('then she cannot sign in', () => A.signIn('alice@acme.io', 'Password123!'), false);
}

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
