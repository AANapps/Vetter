import { EmailContact, EmailMessage } from '../../types';

/**
 * What makes the Data Analyst tests' workplaces feel real: a pool of believable names, and the colleagues who ask for
 * the work, with their emails already in the inbox. The emails say why the work is wanted; everything a task is marked
 * on is in the task itself, so nobody loses marks for not reading one.
 */

const FIRST = ['Aria', 'Ben', 'Cara', 'Dev', 'Eva', 'Femi', 'Gus', 'Hana', 'Ian', 'Jade', 'Kofi', 'Leila', 'Marcus', 'Niamh', 'Owen', 'Priya', 'Rosa', 'Sanjay', 'Tess', 'Umar', 'Violet', 'Will', 'Yasmin', 'Zack', 'Alice', 'Callum', 'Divya', 'Ewan', 'Freya', 'Hassan'];
const LAST = ['Hughes', 'Fox', 'Lin', 'Shah', 'Moss', 'Adeyemi', 'Pratt', 'Ito', 'Rowe', 'Kerr', 'Mensah', 'Haddad', 'Bell', 'Doyle', 'Price', 'Nair', 'Marino', 'Gill', 'Barker', 'Malik', 'Lowe', 'Turner', 'Aziz', 'Webb', 'Cole', 'Fraser', 'Rao', 'Sinclair', 'Dunn'];

// Full names, no two the same in the first 870 (30 and 29 share no factor)
export const fullName = (i: number) => `${FIRST[i % FIRST.length]} ${LAST[(i * 7) % LAST.length]}`;

// A colleague, at the address the desktop gives the company (taskDesktop.ts)
export const colleague = (company: string, name: string, role: string): EmailContact => ({
  name,
  role,
  email: `${name.toLowerCase().replace(/[^a-z]+/g, '.')}@${company.toLowerCase().replace(/[^a-z0-9]+/g, '')}.example`,
});

export const mail = (from: EmailContact, date: string, subject: string, body: string): EmailMessage => ({
  from: `${from.name} <${from.email}>`,
  to: [],
  cc: [],
  date,
  subject,
  body,
});
