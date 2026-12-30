import React, { useMemo, useRef, useState } from 'react';
import { ChevronDown, ChevronRight, CircleX, Files, FlaskConical, GitBranch, Play, Search, Undo2, X } from 'lucide-react';
import { CodeField } from '../CodeField';
import { DeskProject, TestRun, runDeskTests } from '../../lib/deskCode';

type DiffLine = { kind: ' ' | '+' | '-'; text: string; line: number };
// What changed between two versions, line by line
const diffLines = (a: string, b: string): DiffLine[] => {
  const x = a.split('\n');
  const y = b.split('\n');
  const n: number[][] = Array.from({ length: x.length + 1 }, () => new Array(y.length + 1).fill(0));
  for (let i = x.length - 1; i >= 0; i--) for (let j = y.length - 1; j >= 0; j--) n[i][j] = x[i] === y[j] ? n[i + 1][j + 1] + 1 : Math.max(n[i + 1][j], n[i][j + 1]);
  const out: DiffLine[] = [];
  let i = 0;
  let j = 0;
  while (i < x.length || j < y.length) {
    if (i < x.length && j < y.length && x[i] === y[j]) out.push({ kind: ' ', text: x[i++], line: ++j });
    else if (i < x.length && (j >= y.length || n[i + 1][j] >= n[i][j + 1])) out.push({ kind: '-', text: x[i++], line: i });
    else out.push({ kind: '+', text: y[j++], line: j });
  }
  return out;
};
const langOf = (name: string) => (/\.tsx?$/.test(name) ? 'TypeScript' : /\.json$/.test(name) ? 'JSON' : /\.md$/.test(name) ? 'Markdown' : /\.css$/.test(name) ? 'CSS' : /\.html$/.test(name) ? 'HTML' : 'JavaScript');
const markOf = (name: string) => (/\.tsx?$/.test(name) ? 'TS' : /\.json$/.test(name) ? '{}' : /\.md$/.test(name) ? 'M↓' : 'JS');

type Side = 'files' | 'search' | 'git' | 'tests';
type Pane = 'problems' | 'output' | 'terminal';

// VS Code: the project's files in tabs, search across them, what's changed since the start, the tests with their
// problems, and a terminal that runs them
export const CodeApp: React.FC<{ project: DeskProject; files: Record<string, string>; onFiles: (files: Record<string, string>) => void }> = ({ project, files, onFiles }) => {
  const first = project.files[0]?.name ?? '';
  // A tab is a file, or "diff:<file>" for its changes
  const [tabs, setTabs] = useState<string[]>(first ? [first] : []);
  const [tab, setTab] = useState(first);
  const [side, setSide] = useState<Side | null>('files');
  const [pane, setPane] = useState<Pane | null>('terminal');
  const [tree, setTree] = useState(true);
  const [q, setQ] = useState('');
  const [goTo, setGoTo] = useState<{ line: number; n: number } | null>(null);
  const [cursor, setCursor] = useState({ line: 1, col: 1 });
  const [run, setRun] = useState<TestRun | null>(null);
  const [busy, setBusy] = useState(false);
  const [log, setLog] = useState<string[]>([]);
  const [term, setTerm] = useState<{ text: string; tint?: string }[]>([]);
  const [cmd, setCmd] = useState('');
  const [past, setPast] = useState<string[]>([]);
  const [pastAt, setPastAt] = useState(0);
  const termEnd = useRef<HTMLDivElement>(null);

  const diffOf = tab.startsWith('diff:') ? tab.slice(5) : null;
  const file = project.files.find((f) => f.name === tab);
  const latest = useRef(files);
  latest.current = files;
  const original = (name: string) => project.files.find((f) => f.name === name)?.content ?? '';
  const text = (name: string) => latest.current[name] ?? original(name);
  const changed = project.files.filter((f) => files[f.name] !== undefined && files[f.name] !== f.content);
  const open = (name: string, line?: number) => {
    setTabs((t) => (t.includes(name) ? t : [...t, name]));
    setTab(name);
    if (line) setTimeout(() => setGoTo((g) => ({ line, n: (g?.n ?? 0) + 1 })), 30);
  };
  const close = (name: string) => {
    const left = tabs.filter((t) => t !== name);
    setTabs(left);
    if (tab === name) setTab(left[Math.max(0, tabs.indexOf(name) - 1)] ?? '');
  };
  const say = (lines: { text: string; tint?: string }[]) => {
    setTerm((t) => [...t, ...lines].slice(-400));
    setTimeout(() => termEnd.current?.scrollIntoView({ block: 'end' }));
  };
  const runTests = async () => {
    if (busy) return;
    setBusy(true);
    setPane('terminal');
    say([{ text: `> ${project.name} test`, tint: 'text-[#858585]' }, { text: `Running ${project.testFile}…` }]);
    const t0 = performance.now();
    try {
      const r = await runDeskTests(project, Object.fromEntries(project.files.map((f) => [f.name, text(f.name)])), 'mine');
      const ok = r.results.filter((x) => x.pass).length;
      const ms = Math.round(performance.now() - t0);
      setRun(r);
      setLog((l) => [...l, `Test run: ${ok} of ${r.results.length} passed in ${ms} ms${r.error ? ` (${r.error})` : ''}`]);
      say([
        ...r.results.flatMap((x) => [{ text: `${x.pass ? '✓' : '✗'} ${x.name}`, tint: x.pass ? 'text-emerald-300' : 'text-rose-300' }, ...(x.error ? [{ text: `    ${x.error}`, tint: 'text-slate-400' }] : [])]),
        ...(r.error ? [{ text: r.error, tint: 'text-rose-300' }] : []),
        { text: `${ok} of ${r.results.length} tests passed (${ms} ms)`, tint: ok === r.results.length && !r.error ? 'text-emerald-400' : 'text-amber-300' },
      ]);
    } finally {
      setBusy(false);
    }
  };
  // The few commands a developer reaches for here
  const command = async (line: string) => {
    const [c, ...args] = line.trim().split(/\s+/);
    say([{ text: `$ ${line}`, tint: 'text-white' }]);
    if (!c) return;
    setPast((p) => [...p, line]);
    setPastAt(past.length + 1);
    const known = (n: string) => project.files.some((f) => f.name === n.replace(/^\.\//, ''));
    if (/^(npm|yarn|pnpm)$/.test(c) && args.includes('test')) return runTests();
    if (c === 'node' && args[0] === '--test') return runTests();
    if (c === 'ls' || c === 'dir') return say([{ text: project.files.map((f) => f.name).join('   ') }]);
    if (c === 'pwd') return say([{ text: `/home/dev/${project.name}` }]);
    if (c === 'clear' || c === 'cls') return setTerm([]);
    if (c === 'echo') return say([{ text: args.join(' ') }]);
    if (c === 'cat' || c === 'type') return say(args[0] && known(args[0]) ? text(args[0].replace(/^\.\//, '')).split('\n').map((t) => ({ text: t })) : [{ text: `cat: ${args[0] ?? ''}: No such file`, tint: 'text-rose-300' }]);
    if (c === 'code' && args[0] && known(args[0])) return open(args[0].replace(/^\.\//, ''));
    if (c === 'grep' && args[0]) {
      const w = args[0].replace(/^["']|["']$/g, '');
      const hits = project.files.flatMap((f) => text(f.name).split('\n').flatMap((t, i) => (t.includes(w) ? [{ text: `${f.name}:${i + 1}: ${t.trim()}` }] : [])));
      return say(hits.length ? hits : [{ text: '' }]);
    }
    if (c === 'git' && args[0] === 'status') return say([{ text: 'On branch main' }, ...(changed.length ? [{ text: 'Changes not staged for commit:' }, ...changed.map((f) => ({ text: `  modified:   ${f.name}`, tint: 'text-rose-300' }))] : [{ text: 'nothing to commit, working tree clean' }])]);
    if (c === 'git' && args[0] === 'diff')
      return say(changed.filter((f) => !args[1] || f.name === args[1]).flatMap((f) => [{ text: `diff --git a/${f.name} b/${f.name}`, tint: 'text-white' }, ...diffLines(f.content, text(f.name)).filter((l) => l.kind !== ' ').map((l) => ({ text: l.kind + l.text, tint: l.kind === '+' ? 'text-emerald-300' : 'text-rose-300' }))]));
    if (c === 'git' && args[0] === 'branch') return say([{ text: '* main', tint: 'text-emerald-300' }]);
    if (c === 'help') return say([{ text: 'npm test   ls   cat <file>   code <file>   grep <words>   git status   git diff   clear' }]);
    say([{ text: `${c}: command not found. Type help for what works here.`, tint: 'text-rose-300' }]);
  };

  const hits = useMemo(() => {
    const w = q.trim().toLowerCase();
    return w ? project.files.map((f) => ({ name: f.name, lines: (files[f.name] ?? f.content).split('\n').flatMap((t, i) => (t.toLowerCase().includes(w) ? [{ n: i + 1, text: t.trim() }] : [])) })).filter((h) => h.lines.length) : [];
  }, [q, files, project]);
  const failed = run?.results.filter((r) => !r.pass) ?? [];
  const problems = failed.length + (run?.error ? 1 : 0);
  const passed = run?.results.filter((r) => r.pass).length ?? 0;
  const lineOf = (name: string) => Math.max(0, text(project.testFile).split('\n').findIndex((l) => l.includes(name))) + 1;
  const diff = useMemo(() => (diffOf ? diffLines(original(diffOf), files[diffOf] ?? original(diffOf)) : []), [diffOf, files]);

  const activity = (id: Side, label: string, Icon: typeof Files, badge = 0) => (
    <button onClick={() => setSide(side === id ? null : id)} aria-pressed={side === id} aria-label={label} title={label} className={`relative w-12 h-11 grid place-items-center border-l-2 ${side === id ? 'text-white border-white' : 'border-transparent hover:text-white'}`} data-ref={`code-${id}`}>
      <Icon className="w-6 h-6" strokeWidth={1.5} />
      {badge > 0 && <span className="absolute right-1.5 bottom-1 min-w-4 h-4 px-1 rounded-full bg-[#007acc] text-white text-[9px] font-bold grid place-items-center">{badge}</span>}
    </button>
  );
  const row = (name: string, extra?: React.ReactNode) => (
    <>
      <span className="text-[10px] font-bold text-[#e8c34b] w-4 shrink-0">{markOf(name)}</span>
      <span className={`truncate ${changed.some((f) => f.name === name) ? 'text-[#e2c08d]' : ''}`}>{name}</span>
      {extra}
    </>
  );
  return (
    <div
      className="h-full flex flex-col text-sm bg-[#1e1e1e] text-[#cccccc]"
      data-ref="code"
      onKeyDown={(e) => {
        if (!(e.ctrlKey || e.metaKey)) return;
        if (e.shiftKey && e.key.toLowerCase() === 'f') (e.preventDefault(), setSide('search'));
        else if (e.key === '`') (e.preventDefault(), setPane((p) => (p ? null : 'terminal')));
        else if (!e.shiftKey && e.key.toLowerCase() === 'b') (e.preventDefault(), setSide((s) => (s ? null : 'files')));
      }}
    >
      <div className="flex-1 min-h-0 flex">
        <nav className="w-12 shrink-0 bg-[#333333] flex flex-col items-center pt-2 gap-1 text-[#858585]" aria-label="Side bar">
          {activity('files', 'Explorer', Files)}
          {activity('search', 'Search', Search)}
          {activity('git', 'Source control', GitBranch, changed.length)}
          {activity('tests', 'Testing', FlaskConical)}
        </nav>
        {side && (
          <aside className="w-56 shrink-0 bg-[#252526] flex flex-col overflow-hidden">
            <div className="px-5 h-9 shrink-0 flex items-center text-[11px] tracking-wide text-[#bbbbbb]">{{ files: 'EXPLORER', search: 'SEARCH', git: 'SOURCE CONTROL', tests: 'TESTING' }[side]}</div>
            <div className="flex-1 overflow-y-auto text-[13px]">
              {side === 'files' && (
                <>
                  <button onClick={() => setTree(!tree)} aria-expanded={tree} className="w-full px-2 h-6 flex items-center gap-1 text-[11px] font-bold uppercase">
                    {tree ? <ChevronDown className="w-3.5 h-3.5" /> : <ChevronRight className="w-3.5 h-3.5" />}
                    {project.name}
                  </button>
                  {tree &&
                    project.files.map((f) => (
                      <button key={f.name} onClick={() => open(f.name)} className={`w-full text-left pl-6 pr-3 h-6 flex items-center gap-1.5 ${tab === f.name ? 'bg-[#37373d] text-white outline outline-1 outline-[#007fd4] -outline-offset-1' : 'hover:bg-[#2a2d2e]'}`}>
                        {row(f.name, changed.some((x) => x.name === f.name) && <span className="ml-auto text-[10px] text-[#e2c08d]" title="Changed">M</span>)}
                      </button>
                    ))}
                </>
              )}
              {side === 'search' && (
                <div className="px-3 space-y-2">
                  <input autoFocus value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search" aria-label="Search the project" className="w-full h-7 px-2 bg-[#3c3c3c] text-white border border-transparent focus:border-[#007fd4] outline-none" />
                  {q.trim() && <p className="text-[11px] text-[#969696]">{hits.reduce((a, h) => a + h.lines.length, 0)} results in {hits.length} files</p>}
                  {hits.map((h) => (
                    <div key={h.name}>
                      <div className="h-6 flex items-center gap-1.5">{row(h.name, <span className="ml-auto px-1.5 rounded-full bg-[#4d4d4d] text-[10px]">{h.lines.length}</span>)}</div>
                      {h.lines.map((l) => (
                        <button key={l.n} onClick={() => open(h.name, l.n)} className="w-full pl-5 h-6 text-left text-[12px] truncate hover:bg-[#2a2d2e]">{l.text}</button>
                      ))}
                    </div>
                  ))}
                </div>
              )}
              {side === 'git' && (
                <>
                  <p className="px-5 pb-1 text-[11px] text-[#969696]">{changed.length ? `Changes since you started (${changed.length})` : 'No changes yet.'}</p>
                  {changed.map((f) => (
                    <div key={f.name} className={`group pl-5 pr-2 h-6 flex items-center gap-1.5 ${diffOf === f.name ? 'bg-[#37373d]' : 'hover:bg-[#2a2d2e]'}`}>
                      <button onClick={() => open(`diff:${f.name}`)} className="flex-1 min-w-0 h-full flex items-center gap-1.5 text-left">{row(f.name)}</button>
                      <button onClick={() => (onFiles({ [f.name]: f.content }), setLog((l) => [...l, `Discarded the changes to ${f.name}`]))} aria-label={`Discard changes to ${f.name}`} title="Discard changes" className="w-5 h-5 grid place-items-center rounded hover:bg-white/10"><Undo2 className="w-3.5 h-3.5" /></button>
                      <span className="text-[10px] text-[#e2c08d]">M</span>
                    </div>
                  ))}
                </>
              )}
              {side === 'tests' && (
                <div className="px-3 space-y-1">
                  <button onClick={runTests} disabled={busy} className="w-full h-7 bg-[#0e639c] hover:bg-[#1177bb] text-white disabled:opacity-50">{busy ? 'Running…' : 'Run all tests'}</button>
                  {run?.results.map((r, i) => (
                    <button key={i} onClick={() => open(project.testFile, lineOf(r.name))} className="w-full min-h-6 flex items-start gap-1.5 text-left hover:bg-[#2a2d2e] py-0.5"><span className={r.pass ? 'text-emerald-400' : 'text-rose-400'}>{r.pass ? '✓' : '✗'}</span>{r.name}</button>
                  ))}
                  {!run && <p className="text-[11px] text-[#969696]">Run them to see the results.</p>}
                </div>
              )}
            </div>
          </aside>
        )}
        <div className="flex-1 min-w-0 flex flex-col">
          <div className="h-9 shrink-0 flex items-stretch bg-[#252526] text-[13px]">
            <div className="flex-1 min-w-0 flex overflow-x-auto">
              {tabs.map((t) => {
                const name = t.replace(/^diff:/, '');
                return (
                  <span key={t} onAuxClick={(e) => e.button === 1 && close(t)} className={`shrink-0 pl-3 pr-1 flex items-center gap-1.5 border-t ${t === tab ? 'bg-[#1e1e1e] text-white border-[#007acc]' : 'bg-[#2d2d2d] text-[#969696] border-transparent'}`}>
                    <button onClick={() => setTab(t)} className="h-full flex items-center gap-1.5">{name}{t !== name && ' (changes)'}{project.files.find((f) => f.name === name)?.readonly && <span className="text-[10px] text-[#858585]">read only</span>}</button>
                    <button onClick={() => close(t)} aria-label={`Close ${name}`} className="w-5 h-5 grid place-items-center rounded hover:bg-white/10"><X className="w-3.5 h-3.5" /></button>
                  </span>
                );
              })}
            </div>
            <button onClick={runTests} disabled={busy} title={`Run tests (${project.testFile})`} className="shrink-0 mx-2 my-1 px-2.5 rounded hover:bg-white/10 disabled:opacity-50 text-[#89d185] text-xs flex items-center gap-1.5" data-ref="code-run">
              <Play className="w-4 h-4" />
              {busy ? 'Running…' : 'Run tests'}
            </button>
          </div>
          <div className="flex-1 min-h-0 overflow-auto">
            {file ? (
              <CodeField key={tab} value={text(tab)} onChange={(v) => !file.readonly && onFiles({ [tab]: v })} language={langOf(tab)} ariaLabel={tab} className="h-full" onCursor={(line, col) => setCursor({ line, col })} goTo={goTo} />
            ) : diffOf ? (
              <pre className="font-mono text-[12.5px] leading-5 min-w-max" data-ref="code-diff">
                {diff.map((l, i) => (
                  <div key={i} className={l.kind === '+' ? 'bg-emerald-500/20' : l.kind === '-' ? 'bg-rose-500/20' : ''}>
                    <span className="inline-block w-12 pr-3 text-right text-[#858585] select-none">{l.line}</span>
                    <span className="inline-block w-4 select-none">{l.kind}</span>
                    {l.text}
                  </div>
                ))}
              </pre>
            ) : (
              <p className="h-full grid place-items-center text-[#858585]">Open a file from the Explorer.</p>
            )}
          </div>
          {pane && (
            <div className="h-44 shrink-0 border-t border-[#414141] bg-[#1e1e1e] flex flex-col">
              <div className="h-8 shrink-0 px-4 flex items-end gap-5 text-[11px] text-[#969696]">
                {(['problems', 'output', 'terminal'] as const).map((p) => (
                  <button key={p} onClick={() => setPane(p)} aria-pressed={pane === p} className={`pb-1 border-b ${pane === p ? 'text-[#e7e7e7] border-[#e7e7e7]' : 'border-transparent hover:text-[#e7e7e7]'}`}>
                    {p.toUpperCase()}
                    {p === 'problems' && problems > 0 && <span className="ml-1 px-1.5 rounded-full bg-[#4d4d4d] text-white">{problems}</span>}
                  </button>
                ))}
                <button onClick={() => setPane(null)} aria-label="Close panel" title="Close panel (Ctrl+`)" className="ml-auto mb-1 w-5 h-5 grid place-items-center rounded hover:bg-white/10"><X className="w-3.5 h-3.5" /></button>
              </div>
              <div className="flex-1 overflow-y-auto px-4 py-1 font-mono text-[12px] select-text" data-ref="code-results" aria-live="polite" onClick={(e) => window.getSelection()?.isCollapsed && e.currentTarget.querySelector('input')?.focus()}>
                {pane === 'terminal' && (
                  <>
                    {term.map((t, i) => (
                      <div key={i} className={`whitespace-pre-wrap ${t.tint ?? ''}`}>{t.text || ' '}</div>
                    ))}
                    <form onSubmit={(e) => (e.preventDefault(), void command(cmd), setCmd(''))} className="flex gap-1.5">
                      <span className="text-emerald-300">{project.name}</span>$
                      <input
                        value={cmd}
                        onChange={(e) => setCmd(e.target.value)}
                        onKeyDown={(e) => {
                          if (e.key !== 'ArrowUp' && e.key !== 'ArrowDown') return;
                          e.preventDefault();
                          const n = Math.max(0, Math.min(past.length, pastAt + (e.key === 'ArrowUp' ? -1 : 1)));
                          setPastAt(n);
                          setCmd(past[n] ?? '');
                        }}
                        placeholder={term.length ? '' : 'npm test'}
                        aria-label="Terminal"
                        spellCheck={false}
                        className="flex-1 bg-transparent outline-none text-white placeholder:text-[#666]"
                        data-ref="code-terminal"
                      />
                    </form>
                    <div ref={termEnd} />
                  </>
                )}
                {pane === 'output' && (log.length ? log.map((l, i) => <div key={i}>{l}</div>) : <span className="text-[#858585]">Nothing yet.</span>)}
                {pane === 'problems' && (
                  <>
                    {!problems && <span className="text-[#858585]">{run ? 'No problems found.' : 'Run the tests to check for problems.'}</span>}
                    {run?.error && <div className="flex items-center gap-1.5 text-rose-300"><CircleX className="w-3.5 h-3.5" />{run.error}</div>}
                    {failed.map((r, i) => (
                      <button key={i} onClick={() => open(project.testFile, lineOf(r.name))} className="w-full flex items-start gap-1.5 text-left hover:bg-white/5"><CircleX className="w-3.5 h-3.5 mt-0.5 shrink-0 text-rose-400" /><span>{r.name}{r.error ? <span className="text-slate-400"> · {r.error}</span> : null} <span className="text-[#858585]">{project.testFile}:{lineOf(r.name)}</span></span></button>
                    ))}
                  </>
                )}
              </div>
            </div>
          )}
        </div>
      </div>
      {/* Status bar */}
      <div className="h-6 shrink-0 bg-[#007acc] text-white text-[11px] flex items-center px-2">
        <button onClick={() => setSide('git')} className="h-full px-1.5 hover:bg-white/15 inline-flex items-center gap-1"><GitBranch className="w-3 h-3" />main{changed.length ? '*' : ''}</button>
        <button onClick={() => setPane('problems')} className="h-full px-1.5 hover:bg-white/15 inline-flex items-center gap-1"><CircleX className="w-3 h-3" />{problems}</button>
        <button onClick={() => setPane(pane ? null : 'terminal')} className="h-full px-1.5 hover:bg-white/15">{run ? `${passed}/${run.results.length} tests passed` : 'Terminal'}</button>
        <span className="ml-auto px-1.5">{file ? `Ln ${cursor.line}, Col ${cursor.col}` : ''}</span>
        <span className="px-1.5">UTF-8</span>
        <span className="px-1.5">{langOf(diffOf ?? tab)}</span>
      </div>
    </div>
  );
};
