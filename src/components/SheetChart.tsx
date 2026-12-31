import React, { useEffect, useRef, useState } from 'react';
import { Copy, Image, Plus, Trash2 } from 'lucide-react';
import { Calc, SheetChart, SheetChartKind } from '../lib/spreadsheet';

/**
 * A chart on a sheet, drawn as Excel draws one: a centred title, light gridlines, the legend underneath, and beside it
 * while it's picked the Chart elements button. It's dragged by its frame, and resized from its corner.
 */

const SERIES = ['#156082', '#e97132', '#196b24', '#0f9ed5', '#a02b93', '#4ea72e', '#7f7f7f', '#c99700'];
const FONT = "'Aptos','Segoe UI',Calibri,system-ui,sans-serif";
export const CHART_KINDS: { id: SheetChartKind; label: string }[] = [
  { id: 'column', label: 'Clustered column' },
  { id: 'stacked', label: 'Stacked column' },
  { id: 'bar', label: 'Clustered bar' },
  { id: 'line', label: 'Line' },
  { id: 'area', label: 'Area' },
  { id: 'combo', label: 'Combo: columns and a line' },
  { id: 'scatter', label: 'Scatter (X, Y)' },
  { id: 'pie', label: 'Pie' },
  { id: 'doughnut', label: 'Doughnut' },
];

const nf = new Intl.NumberFormat('en-GB', { maximumFractionDigits: 2 });
// Round steps for an axis: 1, 2 or 5 times a power of ten, as chart axes are marked
export function axisTicks(min: number, max: number, about = 5): number[] {
  if (min === max) max = min + 1;
  const rough = (max - min) / about;
  const pow = 10 ** Math.floor(Math.log10(rough));
  const step = [1, 2, 5, 10].map((m) => m * pow).find((s) => s >= rough) ?? rough;
  const out: number[] = [];
  for (let i = Math.floor(min / step); i * step < max + step * 0.999; i++) out.push(Number((i * step).toPrecision(12)));
  return out;
}
export const fitLine = (xs: number[], ys: number[]) => {
  const n = xs.length;
  const mx = xs.reduce((a, b) => a + b, 0) / n;
  const my = ys.reduce((a, b) => a + b, 0) / n;
  const d = xs.reduce((a, x) => a + (x - mx) ** 2, 0);
  const slope = d ? xs.reduce((a, x, i) => a + (x - mx) * (ys[i] - my), 0) / d : 0;
  return { slope, at: my - slope * mx };
};

const T: React.FC<React.SVGProps<SVGTextElement>> = (p) => <text fontSize="10" fill="#595959" fontFamily={FONT} {...p} />;

const Drawing: React.FC<{ calc: Calc; sheet: number; chart: SheetChart; W: number; H: number }> = ({ calc, sheet, chart, W, H }) => {
  const data = calc.chartData(sheet, chart);
  if (!data || !data.categories.length || !data.series.length) return <T x={W / 2} y={H / 2} textAnchor="middle">No data in {chart.ref}</T>;
  const { categories, series } = data;
  const n = categories.length;
  const tip = (s: string, c: string, v: number) => <title>{`Series "${s}" Point "${c}"\nValue: ${nf.format(v)}`}</title>;
  const legend = (names: string[]) => {
    let x = 0;
    const at = names.map((name) => {
      const here = x;
      x += 26 + Math.min(name.length, 22) * 5.4;
      return here;
    });
    return names.map((name, i) => (
      <g key={i} transform={`translate(${Math.max(4, (W - x) / 2) + at[i]} ${H - 14})`}>
        <rect width="8" height="8" y="1" fill={SERIES[i % SERIES.length]} />
        <T x="12" y="8.5">{name.slice(0, 22)}</T>
      </g>
    ));
  };
  if (chart.kind === 'pie' || chart.kind === 'doughnut') {
    const vals = series[0].values.map((v) => Math.max(v, 0));
    const total = vals.reduce((a, b) => a + b, 0) || 1;
    const cx = W * 0.36;
    const cy = H / 2;
    const R = Math.min(H / 2 - 8, W * 0.3);
    let angle = -Math.PI / 2;
    return (
      <>
        {vals.map((v, i) => {
          const a2 = angle + Math.min((v / total) * Math.PI * 2, Math.PI * 2 - 0.0001);
          const mid = (angle + a2) / 2;
          const d = `M${cx},${cy} L${cx + R * Math.cos(angle)},${cy + R * Math.sin(angle)} A${R},${R} 0 ${a2 - angle > Math.PI ? 1 : 0} 1 ${cx + R * Math.cos(a2)},${cy + R * Math.sin(a2)} Z`;
          angle = a2;
          return (
            <g key={i}>
              <path d={d} fill={SERIES[i % SERIES.length]} stroke="#fff" strokeWidth={1.5}>{tip(series[0].name, categories[i], v)}</path>
              {chart.labels && v / total > 0.04 && <T x={cx + R * 0.78 * Math.cos(mid)} y={cy + R * 0.78 * Math.sin(mid) + 3} textAnchor="middle" fill="#fff">{Math.round((v / total) * 100)}%</T>}
            </g>
          );
        })}
        {chart.kind === 'doughnut' && <circle cx={cx} cy={cy} r={R * 0.55} fill="#fff" />}
        {categories.slice(0, Math.floor((H - 10) / 16)).map((c, i) => (
          <g key={i} transform={`translate(${W * 0.72} ${12 + i * 16})`}>
            <rect width="8" height="8" fill={SERIES[i % SERIES.length]} />
            <T x="12" y="7.5">{c.slice(0, 18)}</T>
          </g>
        ))}
      </>
    );
  }
  const many = series.length > 1;
  const longest = Math.max(...categories.map((c) => c.length));
  const barKind = chart.kind === 'bar';
  const pad = { l: (barKind ? Math.min(110, longest * 5.4 + 8) : 44) + (chart.yTitle ? 14 : 0), r: 14, t: 6, b: 20 + (many ? 18 : 0) + (chart.xTitle ? 14 : 0) };
  const iw = W - pad.l - pad.r;
  // Labels too wide for their column are turned, as Excel turns them
  const every = Math.max(1, Math.ceil(n / Math.floor(iw / 14)));
  const turned = !barKind && chart.kind !== 'scatter' && longest * 5.4 > (iw / n) * every;
  if (turned) pad.b += Math.min(44, longest * 3.6);
  const ih = H - pad.t - pad.b;
  const stacks = categories.map((_, i) => series.reduce((a, s) => a + Math.max(0, s.values[i]), 0));
  const all = chart.kind === 'stacked' ? stacks : series.flatMap((s) => s.values);
  const ticks = axisTicks(Math.min(0, ...all), Math.max(0, ...all));
  const [lo, hi] = [ticks[0], ticks[ticks.length - 1]];
  const label = (x: number, y: number, v: number, key: React.Key, anchor: 'middle' | 'start' = 'middle') => chart.labels && <T key={key} x={x} y={y} textAnchor={anchor} fontSize="9" fill="#404040">{nf.format(v)}</T>;
  const titles = (
    <>
      {chart.xTitle && <T x={pad.l + iw / 2} y={H - (many ? 20 : 4)} textAnchor="middle">{chart.xTitle}</T>}
      {chart.yTitle && <T transform={`translate(11 ${pad.t + ih / 2}) rotate(-90)`} textAnchor="middle">{chart.yTitle}</T>}
      {many && legend(series.map((s) => s.name))}
    </>
  );
  if (barKind) {
    const x = (v: number) => pad.l + ((v - lo) / (hi - lo)) * iw;
    const band = ih / n;
    const bh = (band * 0.68) / series.length;
    return (
      <>
        {ticks.map((t) => (
          <g key={t}>
            <line x1={x(t)} x2={x(t)} y1={pad.t} y2={pad.t + ih} stroke="#d9d9d9" />
            <T x={x(t)} y={pad.t + ih + 12} textAnchor="middle">{nf.format(t)}</T>
          </g>
        ))}
        {categories.map((c, i) => (
          <g key={i}>
            <T x={pad.l - 5} y={pad.t + band * (i + 0.5) + 3} textAnchor="end">{c.slice(0, 20)}</T>
            {series.map((s, j) => (
              <React.Fragment key={j}>
                <rect x={Math.min(x(0), x(s.values[i]))} y={pad.t + band * (i + 0.16) + bh * j} width={Math.abs(x(s.values[i]) - x(0))} height={bh} fill={SERIES[j % SERIES.length]}>{tip(s.name, c, s.values[i])}</rect>
                {label(x(s.values[i]) + 3, pad.t + band * (i + 0.16) + bh * (j + 0.5) + 3, s.values[i], `l${j}`, 'start')}
              </React.Fragment>
            ))}
          </g>
        ))}
        {titles}
      </>
    );
  }
  const y = (v: number) => pad.t + ih - ((v - lo) / (hi - lo)) * ih;
  const band = iw / n;
  // A scatter's first column is its X values
  const xNums = categories.map((c, i) => (c !== '' && Number.isFinite(Number(c.replace(/,/g, ''))) ? Number(c.replace(/,/g, '')) : i + 1));
  const xTicks = chart.kind === 'scatter' ? axisTicks(Math.min(...xNums), Math.max(...xNums)) : [];
  const px = (i: number) => (chart.kind === 'scatter' ? pad.l + ((xNums[i] - xTicks[0]) / (xTicks[xTicks.length - 1] - xTicks[0])) * iw : pad.l + band * (i + 0.5));
  const barsOf = chart.kind === 'column' || chart.kind === 'stacked' ? series.length : chart.kind === 'combo' ? Math.max(1, series.length - 1) : 0;
  const bw = (band * 0.68) / (chart.kind === 'stacked' ? 1 : Math.max(1, barsOf));
  return (
    <>
      {ticks.map((t) => (
        <g key={t}>
          <line x1={pad.l} x2={W - pad.r} y1={y(t)} y2={y(t)} stroke={t === 0 ? '#bfbfbf' : '#d9d9d9'} />
          <T x={pad.l - 5} y={y(t) + 3} textAnchor="end">{nf.format(t)}</T>
        </g>
      ))}
      {chart.kind === 'scatter'
        ? xTicks.map((t, i) => <T key={t} x={pad.l + (i / (xTicks.length - 1)) * iw} y={pad.t + ih + 13} textAnchor="middle">{nf.format(t)}</T>)
        : categories.map((c, i) =>
            i % every ? null : turned ? (
              <T key={i} transform={`translate(${px(i) + 3} ${pad.t + ih + 9}) rotate(-45)`} textAnchor="end">{c.slice(0, 14)}</T>
            ) : (
              <T key={i} x={px(i)} y={pad.t + ih + 13} textAnchor="middle">{c}</T>
            )
          )}
      {series.map((s, j) => {
        const fill = SERIES[j % SERIES.length];
        if (j < barsOf)
          return s.values.map((v, i) => {
            const base = chart.kind === 'stacked' ? series.slice(0, j).reduce((a, x) => a + Math.max(0, x.values[i]), 0) : 0;
            const top = chart.kind === 'stacked' ? base + Math.max(0, v) : v;
            const x = pad.l + band * (i + 0.16) + (chart.kind === 'stacked' ? 0 : bw * j);
            return (
              <React.Fragment key={`${j}-${i}`}>
                <rect x={x} y={Math.min(y(top), y(base))} width={bw} height={Math.abs(y(base) - y(top))} fill={fill}>{tip(s.name, categories[i], v)}</rect>
                {label(x + bw / 2, chart.kind === 'stacked' ? (y(base) + y(top)) / 2 + 3 : y(top) - 3, v, `l${j}-${i}`)}
              </React.Fragment>
            );
          });
        const pts = s.values.map((v, i) => `${px(i)},${y(v)}`);
        return (
          <g key={j}>
            {chart.kind === 'area' && <polygon points={[`${px(0)},${y(0)}`, ...pts, `${px(n - 1)},${y(0)}`].join(' ')} fill={fill} opacity={many ? 0.55 : 0.8} />}
            {chart.kind !== 'scatter' && <polyline fill="none" stroke={fill} strokeWidth={2.25} strokeLinejoin="round" strokeLinecap="round" points={pts.join(' ')} />}
            {s.values.map((v, i) => (
              <React.Fragment key={i}>
                <circle cx={px(i)} cy={y(v)} r={chart.kind === 'scatter' ? 3.2 : 6} fill={chart.kind === 'scatter' ? fill : 'transparent'}>{tip(s.name, categories[i], v)}</circle>
                {label(px(i), y(v) - 6, v, `l${i}`)}
              </React.Fragment>
            ))}
          </g>
        );
      })}
      {chart.trend &&
        n > 1 &&
        chart.kind !== 'stacked' &&
        series.map((s, j) => {
          const xs = chart.kind === 'scatter' ? xNums : s.values.map((_, i) => i);
          const f = fitLine(xs, s.values);
          const first = xs.indexOf(Math.min(...xs));
          const last = xs.indexOf(Math.max(...xs));
          return <line key={`t${j}`} x1={px(first)} y1={y(f.at + f.slope * xs[first])} x2={px(last)} y2={y(f.at + f.slope * xs[last])} stroke={SERIES[j % SERIES.length]} strokeWidth={1.75} strokeDasharray="2 4" strokeLinecap="round"><title>Linear trend line</title></line>;
        })}
      {titles}
    </>
  );
};

export const ChartBox: React.FC<{
  calc: Calc;
  sheet: number;
  chart: SheetChart;
  zoom: number;
  // Where it sits when it hasn't been moved
  home: { x: number; y: number };
  onChange: (c: SheetChart) => void;
  onDelete: () => void;
  onCopy: () => void;
  onSaveImage?: (svg: string) => void;
}> = ({ calc, sheet, chart, zoom, home, onChange, onDelete, onCopy, onSaveImage }) => {
  const [picked, setPicked] = useState(false);
  const [elements, setElements] = useState(false);
  const [naming, setNaming] = useState(false);
  const [live, setLive] = useState<{ x: number; y: number; w: number } | null>(null);
  const ref = useRef<HTMLDivElement>(null);
  const svg = useRef<SVGSVGElement>(null);
  const place = live ?? { ...(chart.at ?? home), w: chart.w ?? 460 };
  const H = Math.round(place.w * 0.52);
  useEffect(() => {
    if (!picked) return;
    const away = (e: PointerEvent) => !ref.current?.contains(e.target as Node) && (setPicked(false), setElements(false));
    document.addEventListener('pointerdown', away);
    return () => document.removeEventListener('pointerdown', away);
  }, [picked]);
  const drag = (e: React.PointerEvent, how: 'move' | 'size') => {
    if ((e.target as HTMLElement).closest('button,input,select')) return;
    e.preventDefault();
    e.stopPropagation();
    setPicked(true);
    const from = { x: e.clientX, y: e.clientY, ...{ px: place.x, py: place.y, w: place.w } };
    let now = place;
    let moved = false;
    const move = (ev: PointerEvent) => {
      const dx = (ev.clientX - from.x) / zoom;
      const dy = (ev.clientY - from.y) / zoom;
      moved ||= Math.abs(dx) + Math.abs(dy) > 3;
      now = how === 'move' ? { x: Math.max(40, from.px + dx), y: Math.max(22, from.py + dy), w: from.w } : { x: from.px, y: from.py, w: Math.max(280, Math.min(1100, from.w + dx)) };
      if (moved) setLive(now);
    };
    const up = () => {
      window.removeEventListener('pointermove', move);
      window.removeEventListener('pointerup', up);
      setLive(null);
      if (moved) onChange({ ...chart, at: { x: Math.round(now.x), y: Math.round(now.y) }, w: Math.round(now.w) });
    };
    window.addEventListener('pointermove', move);
    window.addEventListener('pointerup', up);
  };
  const check = (label: string, on: boolean, change: Partial<SheetChart>) => (
    <label className="flex items-center gap-2 h-6 px-2 rounded hover:bg-[#f3f2f1]">
      <input type="checkbox" checked={on} onChange={() => onChange({ ...chart, ...change })} className="accent-[#217346]" />
      {label}
    </label>
  );
  return (
    <div
      ref={ref}
      data-ref="sheet-chart"
      onMouseDown={(e) => e.stopPropagation()}
      onKeyDown={(e) => e.stopPropagation()}
      onPointerDown={(e) => drag(e, 'move')}
      className={`absolute z-20 bg-white select-none cursor-move ${picked ? 'outline outline-1 outline-[#7f7f7f]' : 'ring-1 ring-[#d9d9d9]'}`}
      style={{ left: place.x, top: place.y, width: place.w, fontFamily: FONT }}
    >
      {naming ? (
        <input autoFocus defaultValue={chart.title} aria-label="Chart title" onFocus={(e) => e.target.select()} onBlur={(e) => (setNaming(false), e.target.value !== chart.title && onChange({ ...chart, title: e.target.value }))} onKeyDown={(e) => e.key === 'Enter' && (e.target as HTMLInputElement).blur()} className="block mx-auto mt-1.5 h-7 w-3/4 text-center text-[14px] border border-[#217346] outline-none select-text" />
      ) : (
        <button onClick={() => (setPicked(true), setNaming(true))} title="Click to edit the chart title" className="block mx-auto mt-1.5 h-7 max-w-[90%] px-2 truncate text-[14px] text-[#595959] hover:ring-1 ring-[#bfbfbf]">
          {chart.title || 'Chart Title'}
        </button>
      )}
      <svg ref={svg} viewBox={`0 0 ${place.w} ${H}`} className="block w-full h-auto" role="img" aria-label={chart.title || 'Chart'}>
        <Drawing calc={calc} sheet={sheet} chart={chart} W={place.w} H={H} />
      </svg>
      {picked && (
        <>
          {[[0, 0], [50, 0], [100, 0], [0, 50], [100, 50], [0, 100], [50, 100]].map(([x, y]) => <span key={`${x}${y}`} className="pointer-events-none absolute w-2 h-2 -ml-1 -mt-1 rounded-full bg-white border border-[#7f7f7f]" style={{ left: `${x}%`, top: `${y}%` }} />)}
          <div className="absolute left-full top-0 ml-1.5 flex flex-col gap-1 cursor-default">
            {[
              { label: 'Chart elements', Icon: Plus, run: () => setElements(!elements) },
              { label: 'Copy the chart to a document or email', Icon: Copy, run: onCopy },
              ...(onSaveImage ? [{ label: 'Save as picture', Icon: Image, run: () => svg.current && onSaveImage(picture(svg.current, chart.title, place.w, H)) }] : []),
              { label: 'Delete chart', Icon: Trash2, run: onDelete },
            ].map(({ label, Icon, run }) => (
              <button key={label} onClick={run} title={label} aria-label={label} className="w-7 h-7 grid place-items-center bg-white border border-[#ababab] hover:bg-[#e3f1e8] text-[#217346]"><Icon className="w-4 h-4" /></button>
            ))}
          </div>
          {elements && (
            <div onPointerDown={(e) => e.stopPropagation()} className="absolute left-full top-0 ml-10 w-56 p-2 bg-white border border-[#c8c6c4] shadow-lg text-[12px] text-[#242424] cursor-default space-y-1" data-ref="chart-elements">
              <div className="px-2 font-semibold">Chart type</div>
              <select value={chart.kind} onChange={(e) => onChange({ ...chart, kind: e.target.value as SheetChartKind })} aria-label="Chart type" className="w-full h-7 px-1 border border-[#c8c6c4]">
                {CHART_KINDS.map((k) => <option key={k.id} value={k.id}>{k.label}</option>)}
              </select>
              <div className="px-2 pt-1 font-semibold">Chart elements</div>
              {check('Data labels', !!chart.labels, { labels: !chart.labels })}
              {check('Trend line (linear)', !!chart.trend, { trend: !chart.trend })}
              {(['xTitle', 'yTitle'] as const).map((k) => (
                <label key={k} className="block px-2">
                  {k === 'xTitle' ? 'Horizontal axis title' : 'Vertical axis title'}
                  <input defaultValue={chart[k] ?? ''} onBlur={(e) => e.target.value !== (chart[k] ?? '') && onChange({ ...chart, [k]: e.target.value || undefined })} onKeyDown={(e) => e.key === 'Enter' && (e.target as HTMLInputElement).blur()} className="w-full h-6 px-1 border border-[#c8c6c4] select-text" />
                </label>
              ))}
              <label className="block px-2">
                Chart data range
                <input defaultValue={chart.ref} onBlur={(e) => /^[A-Z]{1,3}\d+:[A-Z]{1,3}\d+$/i.test(e.target.value.trim()) && e.target.value.trim().toUpperCase() !== chart.ref && onChange({ ...chart, ref: e.target.value.trim().toUpperCase() })} onKeyDown={(e) => e.key === 'Enter' && (e.target as HTMLInputElement).blur()} className="w-full h-6 px-1 border border-[#c8c6c4] font-mono select-text" />
              </label>
            </div>
          )}
        </>
      )}
      <span onPointerDown={(e) => drag(e, 'size')} title="Drag to resize" className={`absolute -right-1.5 -bottom-1.5 w-3.5 h-3.5 cursor-nwse-resize ${picked ? 'rounded-full bg-white border border-[#7f7f7f] scale-[.6]' : ''}`} />
    </div>
  );
};

const picture = (el: SVGSVGElement, title: string, w: number, h: number) => {
  const esc = (title || 'Chart').replace(/&/g, '&amp;').replace(/</g, '&lt;');
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${w} ${h + 34}" width="${w}" height="${h + 34}"><rect width="100%" height="100%" fill="#fff"/><text x="${w / 2}" y="22" text-anchor="middle" font-size="14" fill="#595959" font-family="Segoe UI, sans-serif">${esc}</text><g transform="translate(0 34)">${[...el.children].map((c) => new XMLSerializer().serializeToString(c)).join('')}</g></svg>`;
};
