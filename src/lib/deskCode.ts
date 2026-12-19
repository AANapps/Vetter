import { runProgram } from './codeRunner';
import { languageById } from './languages';

/**
 * The desktop's Code app: a small JavaScript project (its files, and the tests the candidate can run) and Corprax's own
 * checks, run on the candidate's files when the work is marked. Tests are written with test(name, fn) and
 * expect(value).toBe(expected) / .toEqual(expected) / .toBeCloseTo(expected).
 */

export interface DeskProject {
  name: string;
  // The files, in the order they load; a file named in tests is the candidate's test file
  files: { name: string; content: string; readonly?: boolean }[];
  // The file holding the tests the candidate runs and adds to
  testFile: string;
  // Corprax's checks, run on the candidate's code when marked: each is a test body using the project's functions
  checks?: { id: string; code: string }[];
  // For a tester's day: broken versions of a (read-only) file. The candidate's own tests are run on each, and a check
  // test:kill:<id> passes when their tests, green on the real code, fail on that version (they'd catch that bug);
  // test:suite:green passes when their tests all pass on the real code and there are at least minTests of them
  mutants?: { id: string; file: string; content: string; bug: string }[];
  minTests?: number;
}

const HARNESS = `
const __results = [];
function expect(actual) {
  const fail = (msg) => { throw new Error(msg); };
  const show = (v) => { try { return JSON.stringify(v); } catch { return String(v); } };
  return {
    toBe: (e) => { if (actual !== e) fail('expected ' + show(e) + ', got ' + show(actual)); },
    toEqual: (e) => { if (show(actual) !== show(e)) fail('expected ' + show(e) + ', got ' + show(actual)); },
    toBeCloseTo: (e, d = 2) => { if (!(Math.abs(actual - e) < Math.pow(10, -d) / 2)) fail('expected about ' + e + ', got ' + show(actual)); },
    toThrow: () => { let threw = false; try { actual(); } catch { threw = true; } if (!threw) fail('expected it to throw'); },
  };
}
function test(name, fn) {
  try { fn(); __results.push({ name, pass: true }); } catch (e) { __results.push({ name, pass: false, error: String(e && e.message || e) }); }
}
`;

export interface TestRun {
  results: { name: string; pass: boolean; error?: string }[];
  error?: string;
}

// The program a test run executes: the project's code (as the candidate left it), then the candidate's tests or
// Corprax's checks, printing the results on one line
export function deskTestProgram(project: DeskProject, files: Record<string, string>, which: 'mine' | 'checks'): string {
  const code = project.files.filter((f) => f.name !== project.testFile).map((f) => files[f.name] ?? f.content).join('\n;\n');
  const tests = which === 'mine' ? files[project.testFile] ?? project.files.find((f) => f.name === project.testFile)?.content ?? '' : (project.checks ?? []).map((c) => `test(${JSON.stringify(c.id)}, () => {\n${c.code}\n});`).join('\n');
  return `${HARNESS}\n${code}\n;\n${tests}\nconsole.log('__RESULTS__' + JSON.stringify(__results));`;
}

const parseRun = (stdout: string, error?: string): TestRun => {
  const line = stdout.split('\n').find((l) => l.startsWith('__RESULTS__'));
  if (!line) return { results: [], error: error || 'The code didn’t run.' };
  return { results: JSON.parse(line.slice('__RESULTS__'.length)), error };
};
const execInRunner = async (program: string): Promise<TestRun> => {
  const [run] = await runProgram(languageById('javascript')!, program, ['']);
  return parseRun(run?.stdout ?? '', run?.error || run?.stderr || undefined);
};

// Every test:<id> check's result when the work is marked: Corprax's checks on the candidate's code, and for a tester's
// day their own tests on the real code and on each broken version. exec runs a program (a worker in the browser)
export async function deskTestsPassed(project: DeskProject, files: Record<string, string>, exec: (program: string) => Promise<TestRun> = execInRunner): Promise<Record<string, boolean>> {
  const out: Record<string, boolean> = {};
  if (project.checks?.length) {
    const run = await exec(deskTestProgram(project, files, 'checks')).catch(() => ({ results: [] }) as TestRun);
    for (const r of run.results) out[r.name] = r.pass;
  }
  if (project.mutants?.length) {
    const real = await exec(deskTestProgram(project, files, 'mine')).catch(() => ({ results: [], error: 'failed' }) as TestRun);
    const green = !real.error && real.results.length >= (project.minTests ?? 1) && real.results.every((r) => r.pass);
    out['suite:green'] = green;
    for (const m of project.mutants) {
      const run = await exec(deskTestProgram(project, { ...files, [m.file]: m.content }, 'mine')).catch(() => ({ results: [], error: 'failed' }) as TestRun);
      // A version their tests can't even run on doesn't count as caught: only a test that fails on it
      out[`kill:${m.id}`] = green && run.results.some((r) => !r.pass);
    }
  }
  return out;
}

export async function runDeskTests(project: DeskProject, files: Record<string, string>, which: 'mine' | 'checks'): Promise<TestRun> {
  const program = deskTestProgram(project, files, which);
  const [run] = await runProgram(languageById('javascript')!, program, ['']);
  const line = (run?.stdout ?? '').split('\n').find((l) => l.startsWith('__RESULTS__'));
  if (!line) return { results: [], error: run?.error || run?.stderr || 'The code didn’t run.' };
  return { results: JSON.parse(line.slice('__RESULTS__'.length)), error: run.error };
}
