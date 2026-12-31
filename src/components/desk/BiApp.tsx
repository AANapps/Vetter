import React, { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { AreaChart, BarChart3, BarChartHorizontal, Calculator, ChartColumnStacked, ChartNoAxesCombined, ChevronDown, ChevronRight, CircleDot, Copy, CopyPlus, Database, Donut, FileDown, Filter, Gauge, Grid3x3, Hash, Image, LineChart, ListFilter, Mail, Maximize2, Minimize2, MoreHorizontal, Network, Paintbrush, PieChart, Plus, Redo2, Save, ScatterChart, Search, Sigma, Table2, Trash2, Type, Undo2, X } from 'lucide-react';
import { Agg, BiChart, BiConfig, BiModel, ChartKind, Dataset, chartData, chartSeries, datasetsOf } from '../../lib/deskApps';
import { BiMeasure, BiRelation, DAX_FUNCTIONS, DateBy, isDateColumn, isNumberColumn, measureProblem, relate, relationProblem } from '../../lib/biModel';
import { copyGrid, toCsv } from '../../lib/deskData';
import { AGG_LABEL, COLORS, VisualBody, autoTitle, biFormat, valueLabel } from './BiVisual';
import { DataGrid, DeskCtx, FilePicker, Menu, Modal, accent, btn, primary } from './shared';

/**
 * A Power BI-style report. Its data is any table on the computer (CSV files from email, the browser, Spreadsheet or
 * Database exports, and the database's tables); tables are related in Model view, measures written in the formula bar.
 * Visuals sit where they're put on a 1280 x 720 page, and the picked one is built from the Visualizations pane: a kind,
 * fields dropped in its wells, then its format. Each visual's numbers can be copied or saved, and the report saved as a
 * file to attach.
 */

const KINDS: { id: ChartKind; label: string; Icon: typeof PieChart }[] = [
  { id: 'stacked', label: 'Stacked column chart', Icon: ChartColumnStacked },
  { id: 'column', label: 'Clustered column chart', Icon: BarChart3 },
  { id: 'bar', label: 'Bar chart', Icon: BarChartHorizontal },
  { id: 'line', label: 'Line chart', Icon: LineChart },
  { id: 'area', label: 'Area chart', Icon: AreaChart },
  { id: 'combo', label: 'Line and column chart', Icon: ChartNoAxesCombined },
  { id: 'scatter', label: 'Scatter chart', Icon: ScatterChart },
  { id: 'pie', label: 'Pie chart', Icon: PieChart },
  { id: 'donut', label: 'Donut chart', Icon: Donut },
  { id: 'card', label: 'Card', Icon: Hash },
  { id: 'kpi', label: 'KPI', Icon: Gauge },
  { id: 'table', label: 'Table', Icon: Table2 },
  { id: 'matrix', label: 'Matrix', Icon: Grid3x3 },
  { id: 'slicer', label: 'Slicer', Icon: ListFilter },
  { id: 'text', label: 'Text box', Icon: Type },
];
const kindOf = (k: ChartKind) => KINDS.find((x) => x.id === k)!;
const PAGE = { w: 1280, h: 720 };
type Box = NonNullable<BiChart['at']>;

// A visual not placed yet takes the page's next free third, two rows to a page
const slot = (i: number): Box => ({ x: 16 + (i % 3) * 420, y: 16 + Math.floor(i / 3) * 348, w: 408, h: 336 });
const boxOf = (c: BiChart, i: number): Box => c.at ?? slot(i);

const ribbonBtn = 'min-w-16 px-2 whitespace-nowrap rounded hover:bg-[#f3f2f1] flex flex-col items-center justify-center gap-1 text-[11px] text-[#252423] disabled:opacity-40 disabled:hover:bg-transparent [&>svg]:w-5 [&>svg]:h-5 [&>svg]:stroke-[1.5]';
const field = 'w-full h-7 px-1.5 truncate border border-[#c8c6c4] rounded-sm bg-white text-[12px] focus:outline-none focus:border-[#118dff]';

export const BiApp: React.FC<{ ctx: DeskCtx; cfg: BiConfig }> = ({ ctx, cfg }) => {
  const bi = ctx.state.desk?.bi;
  const charts = bi?.charts ?? cfg.charts ?? [];
  const model: BiModel = { relations: bi?.relations ?? [], measures: bi?.measures ?? [], filters: bi?.filters ?? [] };
  // Files first, then the database and the workbook's sheets
  const plain = useMemo(() => {
    const all = datasetsOf(ctx.files, ctx.cfg.tables ?? [], ctx.state.workbook, ctx.cfg.workbookName || 'Spreadsheet');
    const rank = (d: Dataset) => (/\.(csv|tsv)$/i.test(d.name) ? 0 : d.name.startsWith('sheet:') ? 2 : 1);
    return [...all].sort((a, b) => rank(a) - rank(b));
  }, [ctx.files, ctx.cfg.tables, ctx.state.workbook, ctx.cfg.workbookName]);
  const datasets = useMemo(() => relate(plain, bi?.relations), [plain, bi?.relations]);
  const ro = !!ctx.readOnly;
  const [tab, setTab] = useState<'report' | 'data' | 'model'>('report');
  const [dataAt, setDataAt] = useState(datasets[0]?.name ?? '');
  const [adding, setAdding] = useState(false);
  const pages = bi?.pages ?? ['Page 1'];
  const [pageAt, setPageAt] = useState(pages[0]);
  const page = pages.includes(pageAt) ? pageAt : pages[0];
  const pageOf = (c: BiChart) => (c.page && pages.includes(c.page) ? c.page : pages[0]);
  const [naming, setNaming] = useState(false);
  const [ribbon, setRibbon] = useState<'Home' | 'Insert' | 'Modeling' | 'View'>('Home');
  const [zoom, setZoom] = useState<number | 'fit'>('fit');
  const [panes, setPanes] = useState({ filters: true, build: true, data: true });
  const [picked, setPicked] = useState<string | null>(null);
  const [focus, setFocus] = useState<string | null>(null);
  const [measure, setMeasure] = useState<{ was: string | null; name: string; table: string; formula: string } | null>(null);
  // Slicers on the page as they're being looked at, and a value clicked on a visual, which filters the others
  const [slices, setSlices] = useState<Record<string, string[]>>({});
  const [cross, setCross] = useState<{ from: string; field: string; value: string } | null>(null);
  const canvas = useRef<HTMLDivElement>(null);
  const [room, setRoom] = useState(900);
  useLayoutEffect(() => {
    if (!canvas.current) return;
    const see = () => canvas.current && setRoom(canvas.current.clientWidth);
    see();
    const o = new ResizeObserver(see);
    o.observe(canvas.current);
    return () => o.disconnect();
  }, [tab]);

  type Saved = BiModel & { charts: BiChart[]; pages?: string[] };
  const past = useRef<{ list: Saved[]; at: number }>({ list: [{ ...bi, charts }], at: 0 });
  const save = (next: Partial<Saved>) => {
    if (ro) return;
    const now: Saved = { charts, ...(ctx.latest().desk?.bi ?? {}), ...next };
    past.current = { list: [...past.current.list.slice(Math.max(0, past.current.at - 60), past.current.at + 1), now], at: Math.min(past.current.at, 60) + 1 };
    ctx.setWork('bi', now);
  };
  const step = (n: number) => {
    const to = past.current.list[past.current.at + n];
    if (!to) return;
    past.current.at += n;
    ctx.setWork('bi', to);
  };
  const latest = () => ctx.latest().desk?.bi?.charts ?? charts;
  const change = (id: string, to: Partial<BiChart>) => save({ charts: latest().map((c) => (c.id === id ? { ...c, ...to } : c)) });
  const onPage = charts.filter((c) => pageOf(c) === page);
  const sel = onPage.find((c) => c.id === picked);
  const dsOf = (name: string) => datasets.find((d) => d.name === name);

  const add = (kind: ChartKind, start: Partial<BiChart> = {}) => {
    const source = start.source ?? sel?.source ?? dataAt ?? datasets[0]?.name ?? '';
    // The first free place: a third of the page nothing sits on
    const taken = onPage.map((c, i) => boxOf(c, i));
    const free = Array.from({ length: 24 }, (_, i) => slot(i)).find((s) => !taken.some((t) => t.x < s.x + s.w && s.x < t.x + t.w && t.y < s.y + s.h && s.y < t.y + t.h)) ?? slot(onPage.length);
    const c: BiChart = { id: `c${Date.now().toString(36)}`, title: '', source: dsOf(source) ? source : datasets[0]?.name ?? '', kind, agg: 'sum', at: free, ...(kind === 'bar' || kind === 'column' ? { sort: 'value-desc' as const } : {}), ...(page !== pages[0] && { page }), ...start };
    save({ charts: [...latest(), c] });
    setPicked(c.id);
    setTab('report');
    setPanes((p) => ({ ...p, build: true }));
  };
  const drop = (id: string) => {
    save({ charts: latest().filter((c) => c.id !== id) });
    setPicked(null);
  };
  const duplicate = (c: BiChart) => {
    const i = onPage.indexOf(c);
    const at = boxOf(c, i);
    const copy = { ...c, id: `c${Date.now().toString(36)}`, title: c.title ? `${c.title} (copy)` : '', at: { ...at, x: Math.min(PAGE.w - at.w, at.x + 24), y: at.y + 24 } };
    save({ charts: [...latest(), copy] });
    setPicked(copy.id);
  };

  // A visual as it's looked at now: with the page's slicers, and what's picked on another visual
  const seenAs = (c: BiChart): BiChart => {
    const cols = dsOf(c.source)?.grid[0] ?? [];
    const more = [
      ...onPage.filter((s) => s.kind === 'slicer' && s.id !== c.id && s.x && slices[s.id]?.length).map((s) => ({ field: s.x!, values: slices[s.id] })),
      ...(cross && cross.from !== c.id ? [{ field: cross.field, values: [cross.value] }] : []),
    ].filter((f) => cols.includes(f.field));
    return more.length ? { ...c, filters: [...(c.filters ?? []), ...more] } : c;
  };
  const pick = (c: BiChart, value: string) => {
    if (!c.x) return;
    if (c.xBy) return ctx.toast('Pick a whole category to filter by: this axis is grouped by date.');
    setCross(cross?.from === c.id && cross.value === value ? null : { from: c.id, field: c.x, value });
  };

  const addPage = () => {
    let n = pages.length + 1;
    while (pages.includes(`Page ${n}`)) n++;
    save({ pages: [...pages, `Page ${n}`] });
    setPageAt(`Page ${n}`);
  };
  const renamePage = (to: string) => {
    setNaming(false);
    const name = to.trim();
    if (!name || pages.includes(name)) return;
    save({ charts: latest().map((c) => (pageOf(c) === page ? { ...c, page: name } : c)), pages: pages.map((x) => (x === page ? name : x)) });
    setPageAt(name);
  };
  const dropPage = () => {
    const left = pages.filter((x) => x !== page);
    // The first page holds every visual with no page of its own, so each keeps the page it was on
    save({ charts: latest().filter((c) => pageOf(c) !== page).map((c) => ({ ...c, page: pageOf(c) })), pages: left });
    setPageAt(left[0]);
  };

  // The report as a file: a picture of its pages as they stand, saved over the last one, to open in Files or attach
  const reportName = cfg.name ?? 'Report';
  const reportFile = `${reportName.replace(/[\\/:*?"<>|]/g, ' ').trim() || 'Report'}.pbix`;
  const saveReport = (note?: string) => ctx.saveFile({ name: reportFile, content: reportPicture(reportName, pages.map((p) => ({ name: p, charts: charts.filter((c) => pageOf(c) === p) })), datasets, model) }, note);
  const noReport = !charts.length || tab !== 'report' || ro;

  const scale = zoom === 'fit' ? Math.max(0.3, (room - 32) / PAGE.w) : zoom / 100;
  const tall = Math.max(PAGE.h, ...onPage.map((c, i) => boxOf(c, i)).map((b) => b.y + b.h + 16));
  const ds = dsOf(dataAt) ?? datasets[0];

  const onKey = (e: React.KeyboardEvent) => {
    if ((e.target as HTMLElement).closest('input,textarea,select') || ro) return;
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z') (e.preventDefault(), step(-1));
    else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'y') (e.preventDefault(), step(1));
    else if (sel && (e.key === 'Delete' || e.key === 'Backspace')) (e.preventDefault(), drop(sel.id));
    else if (sel && e.key.startsWith('Arrow')) {
      e.preventDefault();
      const b = boxOf(sel, onPage.indexOf(sel));
      const by = e.shiftKey ? 32 : 8;
      change(sel.id, { at: { ...b, x: Math.max(0, Math.min(PAGE.w - b.w, b.x + (e.key === 'ArrowLeft' ? -by : e.key === 'ArrowRight' ? by : 0))), y: Math.max(0, b.y + (e.key === 'ArrowUp' ? -by : e.key === 'ArrowDown' ? by : 0)) } });
    } else if (e.key === 'Escape') setPicked(null);
  };

  return (
    <div tabIndex={-1} onKeyDown={onKey} className="relative h-full flex flex-col bg-[#f3f2f1] text-[13px] text-[#252423] outline-none" data-ref="bi" style={{ ...accent('#f2c811', '#fff8d6', '#252423'), fontFamily: "'Segoe UI', system-ui, sans-serif" }}>
      {/* Title bar and ribbon */}
      <div className="h-8 shrink-0 bg-[#252423] text-white/90 flex items-center px-3 gap-1 text-xs">
        <button onClick={() => saveReport(`${reportFile} saved to Files`)} disabled={noReport} aria-label="Save" title="Save" className="w-6 h-6 grid place-items-center rounded hover:bg-white/15 disabled:opacity-40"><Save className="w-3.5 h-3.5" /></button>
        <button onClick={() => step(-1)} disabled={past.current.at === 0 || ro} aria-label="Undo" title="Undo (Ctrl+Z)" className="w-6 h-6 grid place-items-center rounded hover:bg-white/15 disabled:opacity-40"><Undo2 className="w-3.5 h-3.5" /></button>
        <button onClick={() => step(1)} disabled={past.current.at >= past.current.list.length - 1 || ro} aria-label="Redo" title="Redo (Ctrl+Y)" className="w-6 h-6 grid place-items-center rounded hover:bg-white/15 disabled:opacity-40"><Redo2 className="w-3.5 h-3.5" /></button>
        <span className="mx-auto">{reportName}</span>
      </div>
      <div className="shrink-0 bg-white border-b border-[#e1dfdd] shadow-[0_1px_3px_rgba(0,0,0,.08)] z-10">
        <div className="flex gap-1 px-2 text-[12.5px] text-[#605e5c]">
          {(['Home', 'Insert', 'Modeling', 'View'] as const).map((t) => (
            <button key={t} onClick={() => setRibbon(t)} aria-pressed={ribbon === t} className={`relative h-8 px-2.5 ${ribbon === t ? 'text-[#252423] font-semibold' : 'hover:text-[#252423]'}`}>{t}{ribbon === t && <span className="absolute inset-x-2.5 bottom-0.5 h-[3px] rounded bg-[#f2c811]" />}</button>
          ))}
        </div>
        <div className="h-[64px] flex items-stretch gap-0.5 px-2 pb-1 overflow-x-auto">
          {ribbon === 'Home' && (
            <>
              <button className={ribbonBtn} disabled={ro} onClick={() => setAdding(true)} title="Add a CSV or a pasted table as data"><Database className="text-[#b88700]" />Get data</button>
              <span className="w-px bg-[#edebe9] mx-1" />
              <button className={ribbonBtn} disabled={!datasets.length || ro} onClick={() => add('column')} data-ref="bi-new"><BarChart3 className="text-[#118dff]" />New visual</button>
              <button className={ribbonBtn} disabled={ro} onClick={() => add('text', { text: 'Type your text' })}><Type className="text-[#605e5c]" />Text box</button>
              <button className={ribbonBtn} disabled={!datasets.length || ro} onClick={() => setMeasure({ was: null, name: 'Measure', table: ds?.name ?? '', formula: '' })}><Calculator className="text-[#197278]" />New measure</button>
              <span className="w-px bg-[#edebe9] mx-1" />
              <button className={ribbonBtn} disabled={noReport} onClick={() => saveReport(`${reportFile} saved to Files. Attach it from Mail, or press Email report`)} title={`Save the report to Files as ${reportFile}`} data-ref="bi-save-report"><Save className="text-[#605e5c]" />Save report</button>
              <button className={ribbonBtn} disabled={noReport} onClick={() => (saveReport(''), ctx.emailFile(reportFile))} title="Save the report and attach it to an email" data-ref="bi-email-report"><Mail className="text-[#605e5c]" />Email report</button>
            </>
          )}
          {ribbon === 'Insert' && KINDS.map((k) => <button key={k.id} disabled={(!datasets.length && k.id !== 'text') || ro} onClick={() => add(k.id, k.id === 'text' ? { text: 'Type your text' } : {})} className={ribbonBtn}><k.Icon className="text-[#605e5c]" />{k.label.replace(' chart', '')}</button>)}
          {ribbon === 'Modeling' && (
            <>
              <button className={ribbonBtn} onClick={() => setTab('model')}><Network className="text-[#744ec2]" />Manage relationships</button>
              <button className={ribbonBtn} disabled={!datasets.length || ro} onClick={() => setMeasure({ was: null, name: 'Measure', table: ds?.name ?? '', formula: '' })}><Calculator className="text-[#197278]" />New measure</button>
            </>
          )}
          {ribbon === 'View' && (
            <>
              <button onClick={() => setZoom('fit')} aria-pressed={zoom === 'fit'} className={`${ribbonBtn} ${zoom === 'fit' ? 'bg-[#f3f2f1]' : ''}`}><Maximize2 className="text-[#605e5c]" />Fit to width</button>
              {[75, 100, 125].map((z) => <button key={z} onClick={() => setZoom(z)} aria-pressed={zoom === z} className={`${ribbonBtn} ${zoom === z ? 'bg-[#f3f2f1]' : ''}`}><Search className="text-[#605e5c]" />{z}%</button>)}
              <span className="w-px bg-[#edebe9] mx-1" />
              {([['filters', 'Filters', Filter], ['build', 'Visualizations', BarChart3], ['data', 'Data', Database]] as const).map(([k, l, Icon]) => <button key={k} onClick={() => setPanes({ ...panes, [k]: !panes[k] })} aria-pressed={panes[k]} className={`${ribbonBtn} ${panes[k] ? 'bg-[#f3f2f1]' : ''}`}><Icon className="text-[#605e5c]" />{l}</button>)}
            </>
          )}
        </div>
      </div>
      {measure && (
        <MeasureBar
          m={measure}
          datasets={datasets}
          measures={model.measures!}
          onClose={() => setMeasure(null)}
          onSave={(m) => {
            // A renamed measure keeps its place on the visuals that use it
            const rename = (y?: string) => (measure.was && y === measure.was ? m.name : y);
            save({ measures: [...model.measures!.filter((x) => x.name !== measure.was), m], ...(measure.was && measure.was !== m.name && { charts: latest().map((c) => ({ ...c, y: rename(c.y), y2: rename(c.y2) })) }) });
            setMeasure(null);
            ctx.toast(`${m.name} is in the Data pane under ${dsOf(m.table)?.label ?? 'its table'}.`);
          }}
        />
      )}
      <div className="flex-1 min-h-0 flex">
        <nav className="w-11 shrink-0 bg-[#f3f2f1] border-r border-[#e1dfdd] flex flex-col items-center pt-2 gap-1" aria-label="Views">
          {([['report', BarChart3, 'Report view'], ['data', Table2, 'Table view'], ['model', Network, 'Model view']] as const).map(([t, Icon, label]) => (
            <button key={t} onClick={() => setTab(t)} title={label} aria-label={label} aria-pressed={tab === t} className={`relative w-9 h-9 grid place-items-center rounded ${tab === t ? 'bg-white' : 'hover:bg-white/60'}`}>
              {tab === t && <span className="absolute left-[-4px] top-1.5 bottom-1.5 w-[3px] rounded bg-[#f2c811]" />}
              <Icon className="w-[18px] h-[18px] text-[#605e5c] stroke-[1.5]" />
            </button>
          ))}
        </nav>
        {tab === 'model' ? (
          <ModelView datasets={plain} relations={model.relations!} readOnly={ro} onChange={(relations) => save({ relations })} />
        ) : tab === 'data' ? (
          <div className="flex-1 min-w-0 flex flex-col bg-white">
            <div className="flex-1 min-h-0 overflow-auto">{ds && <DataGrid rows={ds.grid.slice(1, 1001).map((r, i) => ({ id: i, ...Object.fromEntries(ds.grid[0].map((h, j) => [h, r[j]])) }))} columns={ds.grid[0].map((h) => ({ key: h, label: h, num: isNumberColumn(ds, h) }))} />}</div>
            {ds && <div className="h-6 shrink-0 px-3 flex items-center text-[11px] text-[#605e5c] bg-[#f3f2f1] border-t border-[#e1dfdd]">Table: {ds.label} ({(ds.grid.length - 1).toLocaleString('en-GB')} rows{ds.grid.length > 1001 ? ', the first 1,000 shown' : ''})</div>}
          </div>
        ) : (
          <div className="flex-1 min-w-0 flex flex-col">
            <div ref={canvas} className="flex-1 min-h-0 overflow-auto p-4" onPointerDown={(e) => e.target === e.currentTarget && setPicked(null)}>
              <div style={{ width: PAGE.w * scale, height: tall * scale }}>
                <div className="relative bg-white shadow-[0_0_6px_rgba(0,0,0,.18)] origin-top-left" style={{ width: PAGE.w, height: tall, transform: `scale(${scale})` }} onPointerDown={(e) => e.target === e.currentTarget && (setPicked(null), setCross(null))} data-ref="bi-page">
                  {!onPage.length && (
                    <div className="absolute inset-0 grid place-items-center text-center pointer-events-none">
                      <div>
                        <p className="text-2xl text-[#252423]">{datasets.length ? 'Build visuals with your data' : 'Add data to your report'}</p>
                        <p className="mt-2 text-base text-[#605e5c]">{datasets.length ? 'Choose a visual, then tick or drag fields from the Data pane onto it.' : 'Any CSV in Files or a database table can be used: Get data.'}</p>
                      </div>
                    </div>
                  )}
                  {/* Other pages' visuals stay drawn but hidden, so the saved report has them all */}
                  {pages.flatMap((p) => charts.filter((c) => pageOf(c) === p).map((c, i) => (
                    <Visual
                      key={c.id}
                      ctx={ctx}
                      chart={p === page ? seenAs(c) : c}
                      ds={dsOf(c.source)}
                      model={model}
                      hidden={p !== page}
                      box={focus === c.id ? { x: 0, y: 0, w: PAGE.w, h: PAGE.h } : boxOf(c, i)}
                      scale={scale}
                      selected={picked === c.id}
                      focused={focus === c.id}
                      cross={cross?.from === c.id ? cross.value : undefined}
                      slice={slices[c.id] ?? []}
                      onSlice={(values) => setSlices({ ...slices, [c.id]: values })}
                      onSelect={() => setPicked(c.id)}
                      onPick={(v) => pick(c, v)}
                      onPlace={(at) => change(c.id, { at })}
                      onChange={(to) => change(c.id, to)}
                      onFocus={() => setFocus(focus === c.id ? null : c.id)}
                      onDuplicate={() => duplicate(c)}
                      onDelete={() => drop(c.id)}
                      onDropField={(f, table) => change(c.id, wellFor(c, f, table, dsOf(table), model))}
                    />
                  )))}
                </div>
              </div>
            </div>
            {/* Page tabs */}
            <div className="h-8 shrink-0 bg-[#f3f2f1] border-t border-[#e1dfdd] flex items-end px-2 overflow-x-auto">
              {pages.map((x) =>
                x === page && naming ? (
                  <form key={x} onSubmit={(e) => (e.preventDefault(), renamePage(String(new FormData(e.currentTarget).get('n'))))} className="h-7 px-1 bg-white grid place-items-center">
                    <input name="n" autoFocus defaultValue={x} onFocus={(e) => e.target.select()} onBlur={(e) => e.currentTarget.form?.requestSubmit()} aria-label="Page name" className="w-28 h-5 px-1 border border-[#f2c811] text-xs outline-none" />
                  </form>
                ) : (
                  <button key={x} onClick={() => (setPageAt(x), setPicked(null), setFocus(null), setCross(null))} onDoubleClick={() => !ro && setNaming(true)} aria-pressed={x === page} title={ro ? x : 'Double-click to rename'} className={`h-7 px-4 text-xs relative shrink-0 ${x === page ? 'bg-white font-semibold' : 'text-[#605e5c] hover:bg-white/60'}`}>
                    {x === page && <span className="absolute inset-x-0 bottom-0 h-[3px] bg-[#f2c811]" />}
                    {x}
                  </button>
                )
              )}
              {!ro && <button onClick={addPage} aria-label="New page" title="New page" className="w-7 h-7 shrink-0 grid place-items-center hover:bg-white/60"><Plus className="w-3.5 h-3.5" /></button>}
              {!ro && pages.length > 1 && <button onClick={dropPage} aria-label={`Delete ${page}`} title={`Delete ${page} and its visuals`} className="w-7 h-7 shrink-0 grid place-items-center hover:bg-white/60 text-[#605e5c]"><Trash2 className="w-3.5 h-3.5" /></button>}
              {cross && <button onClick={() => setCross(null)} className="ml-auto h-6 mb-0.5 px-2 rounded bg-white border border-[#e1dfdd] text-[11px] flex items-center gap-1">{cross.field}: {cross.value}<X className="w-3 h-3" /></button>}
              <span className={`${cross ? 'ml-2' : 'ml-auto'} mb-1.5 text-[11px] text-[#605e5c] shrink-0`}>Page {pages.indexOf(page) + 1} of {pages.length}</span>
            </div>
          </div>
        )}
        {tab === 'report' && panes.filters && (
          <Pane title="Filters" onClose={() => setPanes({ ...panes, filters: false })} width="w-44">
            <div className="p-2 space-y-3" data-ref="bi-filters">
              {sel && sel.kind !== 'text' && sel.kind !== 'slicer' && (
                <FilterList title="Filters on this visual" ds={dsOf(sel.source)} columns={dsOf(sel.source)?.grid[0] ?? []} filters={sel.filters ?? []} readOnly={ro} onChange={(filters) => change(sel.id, { filters })}>
                  <label className="block">Top N by value<input type="number" min={1} key={sel.id} defaultValue={sel.top ?? ''} placeholder="All" onBlur={(e) => change(sel.id, { top: Number(e.target.value) > 0 ? Math.round(Number(e.target.value)) : undefined })} onKeyDown={(e) => e.key === 'Enter' && e.currentTarget.blur()} disabled={ro} className={field} aria-label="Top N" /></label>
                </FilterList>
              )}
              <FilterList title="Filters on all pages" ds={ds} columns={[...new Set(datasets.flatMap((d) => d.grid[0]))]} all={datasets} filters={model.filters!} readOnly={ro} onChange={(filters) => save({ filters })} />
            </div>
          </Pane>
        )}
        {tab === 'report' && panes.build && !ro && (
          <Pane title="Visualizations" onClose={() => setPanes({ ...panes, build: false })} width="w-52">
            <BuildPane sel={sel} datasets={datasets} model={model} onKind={(kind) => (sel ? change(sel.id, { kind }) : add(kind, kind === 'text' ? { text: 'Type your text' } : {}))} onChange={(to) => sel && change(sel.id, to)} />
          </Pane>
        )}
        {tab !== 'model' && panes.data && (
          <Pane title="Data" onClose={() => setPanes({ ...panes, data: false })} width="w-48">
            <FieldList
              datasets={plain}
              model={model}
              sel={tab === 'report' ? sel : undefined}
              at={ds?.name}
              onTable={(name) => setDataAt(name)}
              onField={(f, table) => {
                if (tab !== 'report') return setDataAt(table);
                if (ro) return;
                if (!sel || sel.kind === 'text') return add(isNumberColumn(dsOf(table), f) || model.measures!.some((m) => m.name === f) ? 'card' : 'table', { source: table, ...wellFor({ id: '', title: '', source: table, kind: isNumberColumn(dsOf(table), f) ? 'card' : 'table', agg: 'sum' }, f, table, dsOf(table), model) });
                change(sel.id, usesField(sel, f, table) ? { ...(sel.x === f && { x: undefined, xBy: undefined }), ...(sel.y === f && { y: undefined }), ...(sel.legend === f && { legend: undefined }), ...(sel.y2 === f && { y2: undefined }) } : wellFor(sel, f, table, dsOf(table), model));
              }}
              onMeasure={(m) => !ro && setMeasure({ was: m.name, ...m })}
              onDropMeasure={(m) => !ro && save({ measures: model.measures!.filter((x) => x !== m) })}
            />
          </Pane>
        )}
      </div>
      {adding && (
        <FilePicker
          ctx={ctx}
          kinds={['csv']}
          title="Get data"
          pasteTable
          onClose={() => setAdding(false)}
          onPick={(f) => {
            // Data from outside Files (a pasted table) is kept in Files so the report can use it
            if (!ctx.files.some((x) => x.name === f.name)) ctx.saveFile(f, '');
            setAdding(false);
            setDataAt(f.name);
            setTab('data');
          }}
        />
      )}
    </div>
  );
};

const usesField = (c: BiChart, f: string, table: string) => c.source === table && [c.x, c.y, c.legend, c.y2].includes(f);

// Where a field goes when it's ticked or dropped on the visual: numbers and measures to the values, the rest to the axis
// first and then the legend. A field of another table starts the visual on that table
function wellFor(c: BiChart, f: string, table: string, ds: Dataset | undefined, model: BiModel): Partial<BiChart> {
  const fresh = c.source === table || (!c.x && !c.y) ? {} : { x: undefined, y: undefined, y2: undefined, legend: undefined, xBy: undefined, filters: [] };
  const now = { ...c, ...fresh };
  // A week, month or year is what to group by, though it's a number
  const period = /^(week|month|year|quarter|day)( ?(no|number|num))?$/i.test(f.split('.').pop()!) && c.kind !== 'card' && c.kind !== 'kpi';
  if (period && !now.x) return { source: table, ...fresh, x: f, sort: 'label' };
  const splits = ['column', 'stacked', 'bar', 'line', 'area', 'matrix'].includes(c.kind);
  const value = (isNumberColumn(ds, f) && !(period && splits)) || !!model.measures?.some((m) => m.table === table && m.name === f);
  const base = { source: table, ...fresh };
  if (c.kind === 'slicer') return { ...base, x: f };
  if (value) return now.y && (c.kind === 'combo' || c.kind === 'scatter') ? { ...base, y2: f, agg2: 'sum' } : { ...base, y: f, ...(c.agg === 'count' && { agg: 'sum' as const }) };
  if (c.kind === 'card' || c.kind === 'kpi') return { ...base, y: f, agg: 'count' };
  if (now.x && splits) return { ...base, legend: f };
  return { ...base, x: f, ...(isDateColumn(ds, f) ? { sort: 'label' as const } : {}) };
}

const Pane: React.FC<{ title: string; width: string; onClose: () => void; children: React.ReactNode }> = ({ title, width, onClose, children }) => (
  <aside aria-label={title} className={`${width} shrink-0 bg-white border-l border-[#e1dfdd] flex flex-col min-h-0 text-[12px]`}>
    <div className="h-9 shrink-0 pl-3 pr-1 flex items-center font-semibold text-[13.5px]">{title}<button onClick={onClose} aria-label={`Close ${title}`} title="Close (View opens it again)" className="ml-auto w-6 h-6 grid place-items-center rounded hover:bg-[#f3f2f1]"><X className="w-3.5 h-3.5" /></button></div>
    <div className="flex-1 min-h-0 overflow-y-auto">{children}</div>
  </aside>
);

// ---------- Filters ----------

const FilterList: React.FC<{ title: string; ds?: Dataset; all?: Dataset[]; columns: string[]; filters: { field: string; values: string[] }[]; readOnly: boolean; onChange: (f: { field: string; values: string[] }[]) => void; children?: React.ReactNode }> = ({ title, ds, all, columns, filters, readOnly, onChange, children }) => {
  const [open, setOpen] = useState<string | null>(null);
  const [find, setFind] = useState('');
  const valuesOf = (f: string) => [...new Set((all ?? (ds ? [ds] : [])).flatMap((d) => { const i = d.grid[0].indexOf(f); return i < 0 ? [] : d.grid.slice(1).map((r) => r[i] ?? ''); }))].sort((a, b) => a.localeCompare(b, undefined, { numeric: true }));
  return (
    <section className="space-y-1.5">
      <h4 className="font-semibold text-[#252423]">{title}</h4>
      {filters.map((f, i) => (
        <div key={f.field} className="rounded-sm bg-[#f3f2f1] p-1.5">
          <div className="flex items-center gap-0.5">
            <button onClick={() => (setOpen(open === f.field ? null : f.field), setFind(''))} aria-expanded={open === f.field} className="flex-1 min-w-0 text-left"><span className="block truncate font-medium">{f.field}</span><span className="block truncate text-[11px] text-[#605e5c]">{f.values.length ? `is ${f.values.join(' or ')}` : 'is (All)'}</span></button>
            {!readOnly && <button onClick={() => onChange(filters.filter((_, j) => j !== i))} aria-label={`Remove ${f.field}`} className="w-5 h-5 grid place-items-center hover:bg-white"><X className="w-3 h-3" /></button>}
          </div>
          {open === f.field && !readOnly && (
            <div className="mt-1 bg-white border border-[#e1dfdd] p-1">
              <input value={find} onChange={(e) => setFind(e.target.value)} placeholder="Search" aria-label={`Search ${f.field}`} className="w-full h-6 px-1 border-b border-[#e1dfdd] outline-none" />
              <div className="max-h-36 overflow-y-auto">
                {valuesOf(f.field).filter((v) => v.toLowerCase().includes(find.toLowerCase())).slice(0, 200).map((v) => (
                  <label key={v} className="flex items-center gap-1.5 h-[22px]"><input type="checkbox" checked={f.values.includes(v)} onChange={(e) => onChange(filters.map((x, j) => (j === i ? { ...x, values: e.target.checked ? [...x.values, v] : x.values.filter((y) => y !== v) } : x)))} className="accent-[#252423]" /><span className="truncate">{v || '(Blank)'}</span></label>
                ))}
              </div>
            </div>
          )}
        </div>
      ))}
      {!readOnly && (
        <select value="" onChange={(e) => (onChange([...filters, { field: e.target.value, values: [] }]), setOpen(e.target.value))} disabled={!columns.length} className={`${field} border-dashed text-[#605e5c]`} aria-label={`Add to ${title.toLowerCase()}`}>
          <option value="" hidden>Add a field…</option>
          {columns.filter((h) => !filters.some((f) => f.field === h)).map((h) => <option key={h}>{h}</option>)}
        </select>
      )}
      {children}
    </section>
  );
};

// ---------- Visualizations: build and format ----------

const BuildPane: React.FC<{ sel?: BiChart; datasets: Dataset[]; model: BiModel; onKind: (k: ChartKind) => void; onChange: (c: Partial<BiChart>) => void }> = ({ sel, datasets, model, onKind, onChange }) => {
  const [tab, setTab] = useState<'build' | 'format'>('build');
  const ds = datasets.find((d) => d.name === sel?.source);
  const cols = ds?.grid[0] ?? [];
  const measures = (model.measures ?? []).filter((m) => m.table === sel?.source).map((m) => m.name);
  const well = (label: string, key: 'x' | 'y' | 'y2' | 'legend', extra?: React.ReactNode) => {
    const v = sel?.[key];
    const values = key === 'y' || key === 'y2';
    return (
      <div onDragOver={(e) => e.preventDefault()} onDrop={(e) => {
        const [table, f] = e.dataTransfer.getData('text/bi-field').split('\u0001');
        if (f && (table === sel?.source || datasets.some((d) => d.name === table))) onChange({ ...(table !== sel?.source && { source: table, x: undefined, y: undefined, y2: undefined, legend: undefined, filters: [] }), [key]: f, ...(values && !isNumberColumn(datasets.find((d) => d.name === table), f) && !model.measures?.some((m) => m.name === f) && { [key === 'y' ? 'agg' : 'agg2']: 'count' }) });
      }}>
        <div className="font-medium mb-0.5">{label}</div>
        <div className="flex gap-1">
          <select value={v ?? ''} onChange={(e) => onChange({ [key]: e.target.value || undefined, ...(key === 'x' && { xBy: undefined }) })} aria-label={label} className={`${field} ${v ? '' : 'border-dashed text-[#605e5c]'}`}>
            <option value="">{key === 'y' ? 'Rows (count)' : 'Add a field'}</option>
            {values && measures.length > 0 && <optgroup label="Measures">{measures.map((m) => <option key={m}>{m}</option>)}</optgroup>}
            <optgroup label="Columns">{cols.map((h) => <option key={h}>{h}</option>)}</optgroup>
          </select>
          {v && <button onClick={() => onChange({ [key]: undefined })} aria-label={`Clear ${label}`} className="shrink-0 w-5 grid place-items-center hover:bg-[#f3f2f1]"><X className="w-3 h-3" /></button>}
        </div>
        {extra}
      </div>
    );
  };
  const how = (key: 'agg' | 'agg2', y?: string) =>
    !measures.includes(y ?? '') && (
      <select value={sel?.[key] ?? 'sum'} onChange={(e) => onChange({ [key]: e.target.value as Agg })} aria-label={key === 'agg' ? 'Summarise by' : 'Summarise the second by'} className={`${field} mt-1`}>
        {(Object.keys(AGG_LABEL) as Agg[]).map((a) => <option key={a} value={a}>{AGG_LABEL[a]}</option>)}
      </select>
    );
  const k = sel?.kind;
  const text = (label: string, key: 'title' | 'xTitle' | 'yTitle', placeholder: string) => (
    <label className="block"><span className="font-medium">{label}</span><input key={`${sel?.id}${key}`} defaultValue={sel?.[key] ?? ''} placeholder={placeholder} onBlur={(e) => e.target.value.trim() !== (sel?.[key] ?? '') && onChange({ [key]: key === 'title' ? e.target.value.trim() : e.target.value.trim() || undefined })} onKeyDown={(e) => e.key === 'Enter' && e.currentTarget.blur()} data-ref={key === 'title' ? 'bi-title' : undefined} className={field} /></label>
  );
  const flag = (label: string, key: 'labels' | 'average' | 'zoomAxis') => <label className="flex items-center gap-2 h-6"><input type="checkbox" checked={!!sel?.[key]} onChange={(e) => onChange({ [key]: e.target.checked })} className="accent-[#252423]" />{label}</label>;
  const axes = k && ['column', 'stacked', 'bar', 'line', 'area', 'combo', 'scatter'].includes(k);
  return (
    <div className="px-2 pb-3 space-y-2.5" data-ref="bi-build">
      <div className="flex border-b border-[#e1dfdd]">
        {([['build', 'Build visual', BarChart3], ['format', 'Format visual', Paintbrush]] as const).map(([t, l, Icon]) => <button key={t} onClick={() => setTab(t)} aria-pressed={tab === t} title={l} aria-label={l} className={`flex-1 h-8 grid place-items-center border-b-2 ${tab === t ? 'border-[#f2c811]' : 'border-transparent hover:bg-[#f3f2f1]'}`}><Icon className="w-4 h-4 stroke-[1.5]" /></button>)}
      </div>
      {tab === 'build' && (
        <div className="grid grid-cols-6 gap-0.5">
          {KINDS.map(({ id, label, Icon }) => <button key={id} onClick={() => onKind(id)} title={label} aria-label={label} aria-pressed={k === id} disabled={!datasets.length && id !== 'text'} className={`h-7 grid place-items-center border disabled:opacity-40 ${k === id ? 'border-[#252423] bg-[#f3f2f1]' : 'border-transparent hover:border-[#c8c6c4]'}`}><Icon className="w-[17px] h-[17px] text-[#3b3a39] stroke-[1.5]" /></button>)}
        </div>
      )}
      {!sel && <p className="text-[#605e5c]">Select a visual on the page to {tab === 'build' ? 'add fields to it, or pick a kind above to start one' : 'format it'}.</p>}
      {sel && tab === 'build' && k !== 'text' && (
        <>
          <label className="block"><span className="font-medium">Table</span><select value={sel.source} onChange={(e) => onChange({ source: e.target.value, x: undefined, y: undefined, y2: undefined, legend: undefined, xBy: undefined, filters: [] })} aria-label="Data" className={field}>{datasets.map((d) => <option key={d.name} value={d.name}>{d.label}</option>)}</select></label>
          {k !== 'card' && k !== 'kpi' && well(k === 'slicer' ? 'Field' : k === 'pie' || k === 'donut' ? 'Legend' : k === 'bar' ? 'Y-axis' : k === 'table' || k === 'matrix' ? 'Rows' : k === 'scatter' ? 'Details' : 'X-axis', 'x', k !== 'slicer' && isDateColumn(ds, sel.x) && (
            <select value={sel.xBy ?? ''} onChange={(e) => onChange({ xBy: (e.target.value || undefined) as DateBy })} aria-label="Group dates by" className={`${field} mt-1`}><option value="">Each day</option><option value="week">Week starting</option><option value="month">Month</option><option value="quarter">Quarter</option><option value="year">Year</option></select>
          ))}
          {k !== 'slicer' && well(k === 'bar' || k === 'scatter' ? 'X-axis' : k === 'combo' ? 'Column y-axis' : axes ? 'Y-axis' : 'Values', 'y', how('agg', sel.y))}
          {(k === 'combo' || k === 'scatter') && well(k === 'combo' ? 'Line y-axis' : 'Y-axis', 'y2', sel.y2 ? how('agg2', sel.y2) : undefined)}
          {k && ['column', 'stacked', 'bar', 'line', 'area', 'matrix'].includes(k) && well(k === 'matrix' ? 'Columns' : 'Legend', 'legend')}
          {k !== 'slicer' && k !== 'card' && k !== 'kpi' && (
            <label className="block"><span className="font-medium">Sort axis</span><select value={sel.sort ?? ''} onChange={(e) => onChange({ sort: (e.target.value || undefined) as BiChart['sort'] })} aria-label="Sort" className={field}><option value="">As in the data</option><option value="value-desc">Value, largest first</option><option value="value-asc">Value, smallest first</option><option value="label">Category, ascending</option></select></label>
          )}
        </>
      )}
      {sel && tab === 'format' && (
        <>
          {text('Title', 'title', autoTitle(sel, model))}
          {k !== 'text' && k !== 'slicer' && <label className="block"><span className="font-medium">Number format</span><select value={sel.format ?? ''} onChange={(e) => onChange({ format: (e.target.value || undefined) as BiChart['format'] })} className={field}><option value="">Auto (K, M)</option><option value="number">Whole number</option><option value="decimal">Decimal number</option><option value="currency">Currency (£)</option><option value="percent">Percentage</option></select></label>}
          {axes && text(k === 'bar' ? 'Y-axis title' : 'X-axis title', 'xTitle', k === 'scatter' ? valueLabel(sel, model) : sel.x ?? '')}
          {axes && text(k === 'bar' ? 'X-axis title' : 'Y-axis title', 'yTitle', valueLabel(sel, model, k === 'scatter'))}
          {(axes || k === 'pie' || k === 'donut') && k !== 'pie' && k !== 'donut' && flag('Data labels', 'labels')}
          {axes && k !== 'scatter' && flag('Average line', 'average')}
          {(k === 'line' || k === 'scatter') && flag('Axis can start above zero', 'zoomAxis')}
          {((axes && k !== 'scatter') || k === 'kpi') && <label className="block"><span className="font-medium">{k === 'kpi' ? 'Target' : 'Target line'}</span><input key={`${sel.id}t`} type="number" defaultValue={sel.target ?? ''} placeholder="None" onBlur={(e) => onChange({ target: e.target.value === '' ? undefined : Number(e.target.value) })} onKeyDown={(e) => e.key === 'Enter' && e.currentTarget.blur()} className={field} /></label>}
          {axes && <div><span className="font-medium">Colour</span><div className="flex gap-1 mt-0.5 flex-wrap">{COLORS.map((c) => <button key={c} onClick={() => onChange({ color: c === COLORS[0] ? undefined : c })} aria-label={`Colour ${c}`} aria-pressed={(sel.color ?? COLORS[0]) === c} className={`w-5 h-5 ${(sel.color ?? COLORS[0]) === c ? 'ring-2 ring-offset-1 ring-[#252423]' : ''}`} style={{ background: c }} />)}</div></div>}
        </>
      )}
    </div>
  );
};

// ---------- Data pane ----------

const FieldList: React.FC<{ datasets: Dataset[]; model: BiModel; sel?: BiChart; at?: string; onTable: (name: string) => void; onField: (f: string, table: string) => void; onMeasure: (m: BiMeasure) => void; onDropMeasure: (m: BiMeasure) => void }> = ({ datasets, model, sel, at, onTable, onField, onMeasure, onDropMeasure }) => {
  const [find, setFind] = useState('');
  const [open, setOpen] = useState<string[]>([datasets.find((d) => /\.csv$/i.test(d.name))?.name ?? datasets[0]?.name ?? '']);
  useEffect(() => {
    if (sel?.source) setOpen((o) => (o.includes(sel.source) ? o : [...o, sel.source]));
  }, [sel?.source]);
  const drag = (f: string, table: string) => (e: React.DragEvent) => e.dataTransfer.setData('text/bi-field', `${table}\u0001${f}`);
  return (
    <div className="pb-3" data-ref="bi-data">
      <label className="mx-2 mb-1 flex items-center gap-1.5 h-7 px-1.5 border border-[#c8c6c4] rounded-sm"><Search className="w-3 h-3 text-[#605e5c]" /><input value={find} onChange={(e) => setFind(e.target.value)} placeholder="Search" aria-label="Search fields" className="flex-1 min-w-0 outline-none" /></label>
      {datasets.map((d) => {
        const shown = d.grid[0].filter((h) => h.toLowerCase().includes(find.toLowerCase()));
        const ms = (model.measures ?? []).filter((m) => m.table === d.name && m.name.toLowerCase().includes(find.toLowerCase()));
        if (find && !shown.length && !ms.length) return null;
        const isOpen = !!find || open.includes(d.name);
        return (
          <div key={d.name}>
            <button onClick={() => (setOpen(open.includes(d.name) ? open.filter((x) => x !== d.name) : [...open, d.name]), onTable(d.name))} title={d.label} aria-expanded={isOpen} className={`w-full h-7 px-1.5 flex items-center gap-1 text-left hover:bg-[#f3f2f1] ${d.name === at && !sel ? 'bg-[#f3f2f1]' : ''}`}>
              {isOpen ? <ChevronDown className="w-3 h-3 shrink-0" /> : <ChevronRight className="w-3 h-3 shrink-0" />}
              <Table2 className="w-3.5 h-3.5 shrink-0 text-[#605e5c]" />
              <span className="truncate font-medium">{d.label}</span>
            </button>
            {isOpen && (
              <ul className="pl-6">
                {ms.map((m) => (
                  <li key={m.name} draggable onDragStart={drag(m.name, d.name)} className="group h-6 flex items-center gap-1.5 hover:bg-[#f3f2f1]">
                    <input type="checkbox" checked={!!sel && usesField(sel, m.name, d.name)} onChange={() => onField(m.name, d.name)} aria-label={m.name} className="accent-[#252423]" />
                    <Calculator className="w-3 h-3 shrink-0 text-[#197278]" />
                    <button onClick={() => onMeasure(m)} title={`${m.name} = ${m.formula}`} className="flex-1 min-w-0 truncate text-left">{m.name}</button>
                    <button onClick={() => onDropMeasure(m)} aria-label={`Delete ${m.name}`} className="opacity-0 group-hover:opacity-100 focus:opacity-100 w-5"><X className="w-3 h-3" /></button>
                  </li>
                ))}
                {shown.map((h) => (
                  <li key={h}>
                    <label draggable onDragStart={drag(h, d.name)} className="h-6 flex items-center gap-1.5 hover:bg-[#f3f2f1] cursor-pointer">
                      <input type="checkbox" checked={!!sel && usesField(sel, h, d.name)} onChange={() => onField(h, d.name)} className="accent-[#252423]" />
                      {isNumberColumn(d, h) ? <Sigma className="w-3 h-3 shrink-0 text-[#605e5c]" /> : <span className="w-3 shrink-0" />}
                      <span className="truncate">{h}</span>
                    </label>
                  </li>
                ))}
              </ul>
            )}
          </div>
        );
      })}
      {!datasets.length && <p className="px-2 text-[#605e5c]">No data yet. Use Get data.</p>}
    </div>
  );
};

// ---------- A visual on the page ----------

const Visual: React.FC<{
  ctx: DeskCtx;
  chart: BiChart;
  ds?: Dataset;
  model: BiModel;
  hidden: boolean;
  box: Box;
  scale: number;
  selected: boolean;
  focused: boolean;
  cross?: string;
  slice: string[];
  onSlice: (v: string[]) => void;
  onSelect: () => void;
  onPick: (label: string) => void;
  onPlace: (b: Box) => void;
  onChange: (c: Partial<BiChart>) => void;
  onFocus: () => void;
  onDuplicate: () => void;
  onDelete: () => void;
  onDropField: (f: string, table: string) => void;
}> = ({ ctx, chart, ds, model, hidden, box, scale, selected, focused, cross, slice, onSlice, onSelect, onPick, onPlace, onChange, onFocus, onDuplicate, onDelete, onDropField }) => {
  const [live, setLive] = useState<Box | null>(null);
  const b = live ?? box;
  const ro = !!ctx.readOnly;
  const title = chart.title || autoTitle(chart, model);
  const started = chart.kind === 'text' || !!chart.x || !!chart.y || chart.agg === 'count';
  const drag = (e: React.PointerEvent, how: string) => {
    if (e.button !== 0 || (how === 'move' && (e.target as HTMLElement).closest('button,input,textarea,label,table,[role=menu]'))) return;
    onSelect();
    if (ro || focused) return;
    e.stopPropagation();
    const from = { x: e.clientX, y: e.clientY };
    let now = b;
    let moved = false;
    const move = (ev: PointerEvent) => {
      const dx = Math.round((ev.clientX - from.x) / scale / 8) * 8;
      const dy = Math.round((ev.clientY - from.y) / scale / 8) * 8;
      if (!dx && !dy && !moved) return;
      moved = true;
      now = { ...box };
      if (how === 'move') now = { ...box, x: Math.max(0, Math.min(PAGE.w - box.w, box.x + dx)), y: Math.max(0, box.y + dy) };
      if (how.includes('e')) now.w = Math.max(120, Math.min(PAGE.w - box.x, box.w + dx));
      if (how.includes('s')) now.h = Math.max(72, box.h + dy);
      if (how.includes('w')) {
        const x = Math.max(0, Math.min(box.x + box.w - 120, box.x + dx));
        now = { ...now, x, w: box.w + box.x - x };
      }
      if (how.includes('n')) {
        const y = Math.max(0, Math.min(box.y + box.h - 72, box.y + dy));
        now = { ...now, y, h: box.h + box.y - y };
      }
      setLive(now);
    };
    const up = () => {
      window.removeEventListener('pointermove', move);
      window.removeEventListener('pointerup', up);
      setLive(null);
      if (moved) onPlace(now);
    };
    window.addEventListener('pointermove', move);
    window.addEventListener('pointerup', up);
  };
  const grid = () => {
    const d = chartSeries(chart, ds, model);
    return [[chart.x || 'Category', ...d.series.map((s) => (d.series.length > 1 ? s.name : valueLabel(chart, model)))], ...d.labels.map((l, i) => [l, ...d.series.map((s) => String(s.values[i]))])];
  };
  const svgId = `bi-${chart.id}`;
  const head = chart.kind === 'text' ? 0 : 30;
  const values = chart.kind === 'slicer' && ds && chart.x ? [...new Set(ds.grid.slice(1).map((r) => r[ds.grid[0].indexOf(chart.x!)] ?? ''))].sort((x, y) => x.localeCompare(y, undefined, { numeric: true })) : [];
  return (
    <section
      aria-label={title || 'Visual'}
      onPointerDown={(e) => drag(e, 'move')}
      onDragOver={(e) => e.dataTransfer.types.includes('text/bi-field') && e.preventDefault()}
      onDrop={(e) => {
        const [table, f] = e.dataTransfer.getData('text/bi-field').split('\u0001');
        if (f && !ro) (onSelect(), onDropField(f, table));
      }}
      className={`absolute group bg-white ${hidden ? 'hidden' : ''} ${focused ? 'z-30' : selected ? 'z-20 outline outline-1 outline-[#605e5c]' : 'hover:outline hover:outline-1 hover:outline-[#c8c6c4]'} ${ro || focused ? '' : 'cursor-move'}`}
      style={{ left: b.x, top: b.y, width: b.w, height: b.h }}
    >
      {chart.kind !== 'text' && (
        <div className="h-[30px] pl-2 pr-1 flex items-center gap-1">
          <h3 className="flex-1 min-w-0 truncate text-[14px] font-semibold text-[#252423]" title={title}>{title}</h3>
          <span className={`flex shrink-0 text-[#605e5c] ${selected || focused ? '' : 'opacity-0 group-hover:opacity-100 focus-within:opacity-100'}`}>
            {(chart.filters ?? []).some((f) => f.values.length) && <span className="w-6 h-6 grid place-items-center" title={(chart.filters ?? []).filter((f) => f.values.length).map((f) => `${f.field} is ${f.values.join(', ')}`).join('; ')}><Filter className="w-3.5 h-3.5" /></span>}
            <button onClick={onFocus} title={focused ? 'Back to report' : 'Focus mode'} aria-label={focused ? 'Back to report' : 'Focus mode'} className="w-6 h-6 grid place-items-center rounded hover:bg-[#f3f2f1]">{focused ? <Minimize2 className="w-3.5 h-3.5" /> : <Maximize2 className="w-3.5 h-3.5" />}</button>
            <Menu
              label="More options"
              right
              className="w-6 h-6 grid place-items-center rounded hover:bg-[#f3f2f1]"
              items={[
                { label: 'Copy the numbers', onPick: async () => ctx.toast((await copyGrid(grid())) ? 'Copied the numbers. Paste them into Spreadsheet, Docs or Mail.' : 'Copy was blocked: use Export data.') },
                { label: 'Export data (CSV)', onPick: () => ctx.saveFile({ name: `${title || 'visual'}.csv`, content: toCsv(grid()) }) },
                { label: 'Save as image', onPick: () => ctx.saveFile({ name: `${title || 'visual'}.svg`, content: reportPicture('', [{ name: '', charts: [{ ...chart, at: { x: 0, y: 0, w: b.w, h: b.h } }] }], ds ? [ds] : [], model, { w: b.w, h: b.h }) }) },
                !ro && { label: 'Duplicate', onPick: onDuplicate },
                !ro && { label: 'Remove', onPick: onDelete },
              ]}
            >
              <MoreHorizontal className="w-4 h-4" />
            </Menu>
          </span>
        </div>
      )}
      <div style={{ height: b.h - head }} className="overflow-hidden px-1">
        {chart.kind === 'text' ? (
          <textarea key={chart.text} defaultValue={chart.text} readOnly={ro} aria-label="Text box" onFocus={onSelect} onBlur={(e) => e.target.value !== (chart.text ?? '') && onChange({ text: e.target.value })} className="w-full h-full p-2 resize-none bg-transparent outline-none text-[16px] leading-snug cursor-text" />
        ) : !started ? (
          <div className="h-full grid place-items-center text-center text-[#a19f9d]"><span>{React.createElement(kindOf(chart.kind).Icon, { className: 'w-16 h-16 mx-auto stroke-1' })}<span className="block mt-2 text-[13px]">Add fields from the Data pane</span></span></div>
        ) : !ds ? (
          <p className="h-full grid place-items-center text-center text-xs text-rose-600">Its data ({chart.source}) is no longer on the computer.</p>
        ) : chart.kind === 'slicer' ? (
          <div className="h-full overflow-y-auto px-1 text-[13px]">
            {values.map((v) => <label key={v} className="flex items-center gap-2 h-7 hover:bg-[#f3f2f1] cursor-pointer"><input type="checkbox" checked={slice.includes(v)} onChange={(e) => onSlice(e.target.checked ? [...slice, v] : slice.filter((x) => x !== v))} className="w-3.5 h-3.5 accent-[#252423]" />{v || '(Blank)'}</label>)}
          </div>
        ) : (
          <VisualBody id={svgId} chart={chart} ds={ds} model={model} w={b.w - 8} h={b.h - head - 2} picked={cross} onPick={onPick} />
        )}
      </div>
      {selected && !ro && !focused && (['nw', 'n', 'ne', 'e', 'se', 's', 'sw', 'w'] as const).map((h) => (
        <span key={h} onPointerDown={(e) => drag(e, h)} className="absolute w-3 h-3 -m-1.5 grid place-items-center" style={{ cursor: `${h}-resize`, left: h.includes('w') ? 0 : h.includes('e') ? '100%' : '50%', top: h.includes('n') ? 0 : h.includes('s') ? '100%' : '50%' }}><span className="w-2 h-2 bg-white border border-[#605e5c]" /></span>
      ))}
    </section>
  );
};

// ---------- Measures ----------

const MeasureBar: React.FC<{ m: { was: string | null; name: string; table: string; formula: string }; datasets: Dataset[]; measures: BiMeasure[]; onSave: (m: BiMeasure) => void; onClose: () => void }> = ({ m, datasets, measures, onSave, onClose }) => {
  const [table, setTable] = useState(m.table);
  const [text, setText] = useState(`${m.name} = ${m.formula}`);
  const [said, setSaid] = useState('');
  const ds = datasets.find((d) => d.name === table) ?? datasets[0];
  const commit = () => {
    const at = text.indexOf('=');
    const name = text.slice(0, at).trim();
    const formula = text.slice(at + 1).trim();
    if (at < 1 || !formula) return setSaid('Write it as Name = formula, e.g. Total Sales = SUM([Sales])');
    if (ds.grid[0].some((h) => h.toLowerCase() === name.toLowerCase())) return setSaid(`There’s already a column called ${name}: give the measure its own name.`);
    if (measures.some((x) => x.name.toLowerCase() === name.toLowerCase() && x.name !== m.was)) return setSaid(`There’s already a measure called ${name}.`);
    const problemIn = (d: Dataset) => measureProblem(formula, d, measures.filter((x) => x.table === d.name && x.name !== m.was));
    // Its columns may be another table's: the measure goes there
    const problem = problemIn(ds);
    const home = problem ? datasets.find((d) => !problemIn(d)) : ds;
    if (!home) return setSaid(problem!);
    onSave({ name, table: home.name, formula });
  };
  return (
    <div className="shrink-0 bg-white border-b border-[#e1dfdd] px-3 py-1.5" data-ref="bi-measure">
      <div className="flex items-start gap-2">
        <select value={ds?.name} onChange={(e) => setTable(e.target.value)} aria-label="Home table" className={`${field} !w-44`}>{datasets.map((d) => <option key={d.name} value={d.name}>{d.label}</option>)}</select>
        <button onClick={onClose} aria-label="Cancel" title="Cancel" className="w-7 h-7 grid place-items-center hover:bg-[#f3f2f1]"><X className="w-4 h-4" /></button>
        <button onClick={commit} title="Commit (Enter)" className="h-7 px-2 bg-[#f2c811] font-semibold text-[12px]">Commit</button>
        <textarea autoFocus rows={2} value={text} onChange={(e) => (setText(e.target.value), setSaid(''))} onKeyDown={(e) => (e.key === 'Enter' && !e.shiftKey ? (e.preventDefault(), commit()) : e.key === 'Escape' && onClose())} spellCheck={false} aria-label="Measure formula" className="flex-1 min-w-0 px-2 py-1 border border-[#c8c6c4] font-mono text-[12.5px] resize-y outline-none focus:border-[#118dff]" />
      </div>
      <p className={`mt-1 text-[11px] ${said ? 'text-[#a4262c]' : 'text-[#605e5c]'}`}>{said || `Functions: ${DAX_FUNCTIONS.join(', ')}. Columns in square brackets: [${ds?.grid[0].slice(0, 5).join('], [')}]`}</p>
    </div>
  );
};

// ---------- Model view ----------

const ModelView: React.FC<{ datasets: Dataset[]; relations: BiRelation[]; readOnly: boolean; onChange: (r: BiRelation[]) => void }> = ({ datasets, relations, readOnly, onChange }) => {
  const [making, setMaking] = useState<BiRelation | null>(null);
  const [picked, setPicked] = useState<number | null>(null);
  const [from, setFrom] = useState<{ table: string; column: string } | null>(null);
  const at = (i: number) => ({ x: 30 + (i % 4) * 270, y: 30 + Math.floor(i / 4) * 270 });
  const W = 200;
  const tall = 210;
  const place = (name: string) => at(Math.max(0, datasets.findIndex((d) => d.name === name)));
  const propose = (a: { table: string; column: string }, b: { table: string; column: string }) => {
    const f = (x: typeof a) => datasets.find((d) => d.name === x.table);
    // Whichever side has each value once is the "one" side
    const ab: BiRelation = { from: a, to: b };
    const ba: BiRelation = { from: b, to: a };
    setMaking(relationProblem(f(a), a.column, f(b), b.column) && !relationProblem(f(b), b.column, f(a), a.column) ? ba : ab);
  };
  const name = (t: string) => datasets.find((d) => d.name === t)?.label ?? t;
  const problem = making && (relationProblem(datasets.find((d) => d.name === making.from.table), making.from.column, datasets.find((d) => d.name === making.to.table), making.to.column) ?? (relations.some((r) => r.from.table === making.from.table && r.to.table === making.to.table) ? 'Those two tables are already related.' : null));
  const side = (key: 'from' | 'to', label: string) => (
    <div className="space-y-1">
      <div className="font-semibold">{label}</div>
      <select value={making![key].table} onChange={(e) => setMaking({ ...making!, [key]: { table: e.target.value, column: datasets.find((d) => d.name === e.target.value)!.grid[0][0] } })} aria-label={`${label} table`} className={field}>{datasets.map((d) => <option key={d.name} value={d.name}>{d.label}</option>)}</select>
      <select value={making![key].column} onChange={(e) => setMaking({ ...making!, [key]: { ...making![key], column: e.target.value } })} aria-label={`${label} column`} className={field}>{datasets.find((d) => d.name === making![key].table)?.grid[0].map((h) => <option key={h}>{h}</option>)}</select>
    </div>
  );
  return (
    <div className="relative flex-1 min-w-0 flex flex-col bg-[#eaeaea]" data-ref="bi-model">
      <div className="h-10 shrink-0 px-3 flex items-center gap-2 bg-white border-b border-[#e1dfdd]">
        <button className={btn} disabled={readOnly || datasets.length < 2} onClick={() => propose({ table: datasets[0].name, column: datasets[0].grid[0][0] }, { table: datasets[1].name, column: datasets[1].grid[0][0] })}><Plus className="w-3.5 h-3.5" />New relationship</button>
        {picked !== null && relations[picked] ? (
          <>
            <span className="truncate">{name(relations[picked].from.table)}[{relations[picked].from.column}] → {name(relations[picked].to.table)}[{relations[picked].to.column}]</span>
            {!readOnly && <button className={btn} onClick={() => (onChange(relations.filter((_, i) => i !== picked)), setPicked(null))}><Trash2 className="w-3.5 h-3.5" />Delete</button>}
          </>
        ) : (
          <span className="text-[#605e5c]">Drag a column onto the matching column of another table to relate them.</span>
        )}
      </div>
      <div className="flex-1 overflow-auto relative">
        <div className="relative" style={{ width: 30 + Math.min(4, datasets.length) * 270, height: 60 + Math.ceil(datasets.length / 4) * 270 }}>
          <svg className="absolute inset-0 w-full h-full">
            {relations.map((r, i) => {
              const [a, b] = [place(r.from.table), place(r.to.table)];
              const right = b.x > a.x || (b.x === a.x && b.y !== a.y);
              const [x1, y1] = [a.x + (right ? W : 0), a.y + tall / 2];
              const [x2, y2] = [b.x === a.x ? b.x + W : b.x + (right ? 0 : W), b.y + tall / 2];
              const mid = b.x === a.x ? x1 + 34 : (x1 + x2) / 2;
              return (
                <g key={i} onClick={() => setPicked(i)} className="cursor-pointer">
                  <path d={`M${x1} ${y1} H${mid} V${y2} H${x2}`} fill="none" stroke="transparent" strokeWidth="12" />
                  <path d={`M${x1} ${y1} H${mid} V${y2} H${x2}`} fill="none" stroke={picked === i ? '#118dff' : '#605e5c'} strokeWidth={picked === i ? 2.5 : 1.5} />
                  <text x={x1 + (mid > x1 ? 6 : -12)} y={y1 - 5} fontSize="15">*</text>
                  <text x={x2 + (mid > x2 ? 6 : -12)} y={y2 - 5} fontSize="12">1</text>
                </g>
              );
            })}
          </svg>
          {datasets.map((d, i) => (
            <div key={d.name} className="absolute bg-white border-t-4 border-[#118dff] shadow flex flex-col text-[12px]" style={{ left: at(i).x, top: at(i).y, width: W, height: tall }}>
              <div className="px-2 h-8 shrink-0 flex items-center gap-1.5 font-semibold border-b border-[#e1dfdd]"><Table2 className="w-3.5 h-3.5 shrink-0" /><span className="truncate" title={d.label}>{d.label}</span></div>
              <ul className="flex-1 overflow-y-auto py-1">
                {d.grid[0].map((h) => {
                  const key = relations.some((r) => (r.from.table === d.name && r.from.column === h) || (r.to.table === d.name && r.to.column === h));
                  return (
                    <li key={h} draggable={!readOnly} onDragStart={() => setFrom({ table: d.name, column: h })} onDragOver={(e) => e.preventDefault()} onDrop={() => (from && from.table !== d.name && propose(from, { table: d.name, column: h }), setFrom(null))} className={`h-6 px-2 flex items-center gap-1.5 hover:bg-[#f3f2f1] cursor-grab ${key ? 'font-semibold' : ''}`}>
                      {isNumberColumn(d, h) ? <Sigma className="w-3 h-3 text-[#605e5c]" /> : key ? <CircleDot className="w-3 h-3 text-[#118dff]" /> : <span className="w-3" />}
                      <span className="truncate">{h}</span>
                    </li>
                  );
                })}
              </ul>
            </div>
          ))}
        </div>
      </div>
      {making && (
        <Modal title="New relationship" onClose={() => setMaking(null)} footer={<><button className={btn} onClick={() => setMaking(null)}>Cancel</button><button className={primary} disabled={!!problem} onClick={() => (onChange([...relations, making]), setMaking(null))}>Save</button></>}>
          <div className="grid grid-cols-2 gap-4">{side('from', 'Many side (*)')}{side('to', 'One side (1)')}</div>
          <p className={problem ? 'text-[#a4262c]' : 'text-[#605e5c]'}>{problem ?? `Cardinality: many to one. ${name(making.from.table)}’s visuals can use every column of ${name(making.to.table)}.`}</p>
        </Modal>
      )}
    </div>
  );
};

// ---------- The report as a picture ----------

// Its pages one under another, each as it stands on screen (SVG)
function reportPicture(name: string, pages: { name: string; charts: BiChart[] }[], datasets: Dataset[], model: BiModel, size = PAGE): string {
  const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  const text = (x: number, y: number, fs: number, s: string, more = '') => `<text x="${x}" y="${y}" font-size="${fs}" fill="#252423" font-family="Segoe UI, sans-serif" ${more}>${esc(s)}</text>`;
  let y = name ? 52 : 0;
  let out = '';
  for (const p of pages) {
    if (!p.charts.length) continue;
    const boxes = p.charts.map((c, i) => boxOf(c, i));
    const tall = Math.max(size.h, ...boxes.map((b) => b.y + b.h + (name ? 16 : 0)));
    if (pages.length > 1) out += text(16, y + 14, 14, p.name, 'font-weight="600"');
    if (pages.length > 1) y += 24;
    out += `<g transform="translate(0 ${y})"><rect width="${size.w}" height="${tall}" fill="#fff" stroke="#e1dfdd"/>`;
    p.charts.forEach((c, i) => {
      const b = boxes[i];
      const title = c.kind === 'text' ? '' : text(8, 21, 14, c.title || autoTitle(c, model), 'font-weight="600"');
      const drawn = document.getElementById(`bi-${c.id}`);
      let body = '';
      if (c.kind === 'text') body = (c.text ?? '').split('\n').map((l, j) => text(8, 24 + j * 22, 16, l)).join('');
      else if (drawn) {
        const svg = drawn.cloneNode(true) as Element;
        for (const [k, v] of Object.entries({ x: 4, y: 30, width: b.w - 8, height: b.h - 32 })) svg.setAttribute(k, String(v));
        svg.removeAttribute('id');
        body = new XMLSerializer().serializeToString(svg);
      } else if (c.kind !== 'slicer') {
        const d = chartData(c, datasets.find((x) => x.name === c.source), model);
        const fits = Math.max(1, Math.floor((b.h - 56) / 18));
        const row = (l: string, v: string, j: number, more = '') => text(10, 48 + j * 18, 12, l, more) + text(b.w - 12, 48 + j * 18, 12, v, `text-anchor="end" ${more}`);
        body = !d.labels.length ? text(10, 48, 12, 'No rows match.') : [row(c.x ?? '', valueLabel(c, model), 0, 'font-weight="600"'), ...d.labels.slice(0, fits).map((l, j) => row(l, biFormat(d.values[j], c.format, true), j + 1))].join('');
      }
      out += `<g transform="translate(${b.x} ${b.y})">${title}${body}</g>`;
    });
    out += '</g>';
    y += tall + 20;
  }
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${size.w} ${y || size.h}" width="${size.w}" height="${y || size.h}"><rect width="100%" height="100%" fill="#f3f2f1"/>${name ? text(16, 34, 20, name, 'font-weight="600"') : ''}${out}</svg>`;
}
