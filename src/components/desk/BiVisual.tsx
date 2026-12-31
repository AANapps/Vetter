import React from 'react';
import { BiChart, BiModel, Dataset, chartSeries } from '../../lib/deskApps';
import { axisTicks } from '../SheetChart';

/** Draws one visual of a report at the size it has on the page: axes with their titles, legend, tooltips, target lines. */

export const COLORS = ['#118dff', '#12239e', '#e66c37', '#6b007b', '#e044a7', '#744ec2', '#d9b300', '#d64550', '#197278', '#1aab40'];
const FONT = "'Segoe UI', system-ui, sans-serif";
const T: React.FC<React.SVGProps<SVGTextElement>> = (p) => <text fontSize="11" fill="#605e5c" fontFamily={FONT} {...p} />;

// Numbers as the report shows them: K and M when they're big, or the format picked
export function biFormat(n: number, f?: BiChart['format'], exact = false): string {
  const pounds = f === 'currency' ? '£' : '';
  if (f === 'percent') return `${(n * 100).toLocaleString('en-GB', { maximumFractionDigits: 1 })}%`;
  if (f === 'decimal') return n.toLocaleString('en-GB', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  const sign = n < 0 ? '-' : '';
  const a = Math.abs(n);
  if (!exact && f !== 'number') {
    if (a >= 1e6) return `${sign}${pounds}${(a / 1e6).toFixed(2)}M`;
    if (a >= 1e4) return `${sign}${pounds}${(a / 1e3).toFixed(1)}K`;
  }
  return `${sign}${pounds}${a.toLocaleString('en-GB', { maximumFractionDigits: a >= 1000 && !exact ? 0 : 2 })}`;
}

export const AGG_LABEL: Record<BiChart['agg'], string> = { sum: 'Sum', avg: 'Average', count: 'Count', distinct: 'Count (distinct)', min: 'Minimum', max: 'Maximum' };
export const valueLabel = (c: BiChart, model: BiModel, second = false) => {
  const y = second ? c.y2 : c.y;
  const measure = model.measures?.some((m) => m.table === c.source && m.name === y);
  return measure ? y! : c.agg === 'count' && !second && !y ? 'Count of rows' : `${AGG_LABEL[second ? c.agg2 ?? 'sum' : c.agg]} of ${y ?? 'rows'}`;
};
export const autoTitle = (c: BiChart, model: BiModel) =>
  c.kind === 'slicer' ? c.x ?? 'Slicer' : c.kind === 'text' ? '' : `${valueLabel(c, model)}${c.y2 && (c.kind === 'combo' || c.kind === 'scatter') ? ` and ${valueLabel(c, model, true)}` : ''}${c.x && c.kind !== 'card' && c.kind !== 'kpi' ? ` by ${c.x}${c.xBy ? ` (${c.xBy})` : ''}` : ''}${c.legend && ['column', 'stacked', 'bar', 'line', 'area', 'matrix'].includes(c.kind) ? ` and ${c.legend}` : ''}`;

export const VisualBody: React.FC<{ id?: string; chart: BiChart; ds?: Dataset; model: BiModel; w: number; h: number; picked?: string; onPick?: (label: string) => void }> = ({ id, chart: c, ds, model, w: W, h: H, picked, onPick }) => {
  const { labels, series, totals } = chartSeries(c, ds, model);
  const main = c.color ?? COLORS[0];
  const colour = (j: number) => (j === 0 ? main : COLORS[(j + (COLORS.indexOf(main) > 0 ? COLORS.indexOf(main) : 0)) % COLORS.length]);
  const fmt = (n: number) => biFormat(n, c.format);
  // Hovering says the number; clicking filters the other visuals by it
  const point = (i: number) => ({ onClick: (e: React.MouseEvent) => (e.stopPropagation(), onPick?.(labels[i])), opacity: picked !== undefined && picked !== labels[i] ? 0.35 : 1, style: onPick ? { cursor: 'pointer' } : undefined });
  const tip = (i: number, s: (typeof series)[number], j: number) => <title>{`${c.x ?? ''}  ${labels[i]}\n${series.length > 1 && !(c.y2 && (c.kind === 'combo' || c.kind === 'scatter')) ? `${c.legend}  ${s.name}\n` : ''}${valueLabel(c, model, j === 1 && (c.kind === 'combo' || c.kind === 'scatter'))}  ${biFormat(s.values[i], c.format, true)}`}</title>;

  if (c.kind === 'card' || c.kind === 'kpi') {
    const v = totals[0] ?? 0;
    const size = Math.min(56, H * 0.4, (W / Math.max(4, fmt(v).length)) * 1.5);
    const good = c.target === undefined ? null : v >= c.target;
    return (
      <svg id={id} viewBox={`0 0 ${W} ${H}`} width={W} height={H} role="img" aria-label={fmt(v)}>
        <text x={W / 2} y={H * 0.5 + (c.kind === 'kpi' ? 0 : size * 0.2)} textAnchor="middle" fontSize={size} fill={c.kind === 'kpi' && good !== null ? (good ? '#1aab40' : '#d64554') : '#252423'} fontFamily={FONT}>{fmt(v)}<title>{biFormat(v, c.format, true)}</title></text>
        <T x={W / 2} y={H * 0.5 + (c.kind === 'kpi' ? 22 : size * 0.2 + 22)} textAnchor="middle" fontSize="12">
          {c.kind === 'kpi' && c.target !== undefined ? `Goal: ${fmt(c.target)} (${v >= c.target ? '+' : ''}${c.target ? Math.round((v / c.target - 1) * 1000) / 10 : 0}%)` : valueLabel(c, model)}
        </T>
      </svg>
    );
  }
  if (!labels.length) return <p className="h-full grid place-items-center text-xs text-[#605e5c]">{ds ? 'No rows match.' : ''}</p>;

  if (c.kind === 'table' || c.kind === 'matrix') {
    const wide = series.length > 1 || (c.kind === 'matrix' && c.legend);
    const cell = 'px-1.5 py-[3px] text-right tabular-nums whitespace-nowrap';
    const whole = chartSeries({ ...c, kind: 'card' }, ds, model).totals[0] ?? 0;
    const across = wide ? chartSeries({ ...c, kind: 'table', x: c.legend, xBy: undefined, legend: undefined, sort: 'label', top: undefined }, ds, model) : null;
    return (
      <div className="h-full overflow-auto">
        <table className="w-full text-[12px] text-[#252423] border-collapse">
          <thead className="sticky top-0 bg-white">
            <tr className="border-b-2 border-[#118dff]">
              <th className="text-left px-1.5 py-[3px] font-semibold">{c.x}</th>
              {wide && series.map((s) => <th key={s.name} className={`${cell} font-semibold`}>{s.name}</th>)}
              <th className={`${cell} font-semibold`}>{wide ? 'Total' : valueLabel(c, model)}</th>
            </tr>
          </thead>
          <tbody>
            {labels.map((l, i) => (
              <tr key={i} onClick={(e) => (e.stopPropagation(), onPick?.(l))} className={`border-b border-[#edebe9] ${i % 2 ? 'bg-[#faf9f8]' : ''} ${onPick ? 'cursor-pointer hover:bg-[#f3f2f1]' : ''} ${picked === l ? '!bg-[#fff4ce]' : ''}`}>
                <td className="px-1.5 py-[3px]">{l || '(Blank)'}</td>
                {wide && series.map((s) => <td key={s.name} className={cell}>{biFormat(s.values[i], c.format, true)}</td>)}
                <td className={cell}>{biFormat(totals[i], c.format, true)}</td>
              </tr>
            ))}
            <tr className="font-semibold border-t border-[#252423]">
              <td className="px-1.5 py-[3px]">Total</td>
              {wide && series.map((s) => <td key={s.name} className={cell}>{biFormat(across?.totals[across.labels.indexOf(s.name === '(Blank)' ? '' : s.name)] ?? 0, c.format, true)}</td>)}
              <td className={cell}>{biFormat(whole, c.format, true)}</td>
            </tr>
          </tbody>
        </table>
      </div>
    );
  }

  const legendH = series.length > 1 ? 20 : 0;
  const legend = series.length > 1 && (() => {
    let x = 4;
    return series.map((s, j) => {
      const at = x;
      const name = (c.kind === 'combo' || c.kind === 'scatter') && c.y2 ? valueLabel(c, model, j === 1) : s.name;
      x += 24 + name.length * 5.9;
      return at > W - 30 ? null : (
        <g key={j} transform={`translate(${at} 4)`}><circle cx="5" cy="5" r="4.5" fill={colour(j)} /><T x="14" y="9">{name}</T></g>
      );
    });
  })();

  if (c.kind === 'pie' || c.kind === 'donut') {
    const total = totals.reduce((a, b) => a + Math.max(b, 0), 0) || 1;
    const R = Math.min(H / 2 - 16, W / 4);
    const [cx, cy] = [W * 0.38, H / 2];
    let a0 = -Math.PI / 2;
    return (
      <svg id={id} viewBox={`0 0 ${W} ${H}`} width={W} height={H} role="img" aria-label={labels.map((l, i) => `${l} ${fmt(totals[i])}`).join(', ')}>
        {totals.map((v, i) => {
          const share = Math.max(v, 0) / total;
          const a1 = a0 + Math.min(share * Math.PI * 2, Math.PI * 2 - 0.0001);
          const mid = (a0 + a1) / 2;
          const at = (a: number, r: number) => `${cx + r * Math.cos(a)} ${cy + r * Math.sin(a)}`;
          const large = a1 - a0 > Math.PI ? 1 : 0;
          const inner = c.kind === 'donut' ? R * 0.6 : 0;
          const d = `M ${at(a0, R)} A ${R} ${R} 0 ${large} 1 ${at(a1, R)} L ${at(a1, inner)} ${inner ? `A ${inner} ${inner} 0 ${large} 0 ${at(a0, inner)}` : ''} Z`;
          a0 = a1;
          return (
            <g key={i}>
              <path d={d} fill={COLORS[i % COLORS.length]} stroke="#fff" strokeWidth="1" {...point(i)}>{tip(i, series[0], 0)}</path>
              {c.labels !== false && share > 0.03 && <T x={cx + (R + 8) * Math.cos(mid)} y={cy + (R + 8) * Math.sin(mid) + 4} textAnchor={Math.cos(mid) < 0 ? 'end' : 'start'}>{fmt(v)} ({Math.round(share * 1000) / 10}%)</T>}
            </g>
          );
        })}
        {labels.slice(0, Math.floor(H / 18)).map((l, i) => (
          <g key={i} transform={`translate(${W * 0.78} ${10 + i * 18})`}><circle cx="5" cy="5" r="4.5" fill={COLORS[i % COLORS.length]} /><T x="14" y="9">{l.slice(0, 18)}</T></g>
        ))}
      </svg>
    );
  }

  const stacked = c.kind === 'stacked' || (c.kind === 'bar' && series.length > 1) || c.kind === 'area';
  const sums = labels.map((_, i) => series.reduce((a, s) => a + Math.max(0, s.values[i]), 0));
  const second = c.kind === 'combo' && series.length > 1 ? series[1] : null;
  const first = second || c.kind === 'scatter' ? series.slice(0, 1) : series;
  const heights = stacked && first.length > 1 ? sums : first.flatMap((s) => s.values);
  const extra = [...(c.target !== undefined ? [c.target] : [])];
  const lows = [...heights, ...extra];
  const floor = c.zoomAxis && (c.kind === 'line' || c.kind === 'scatter') ? Math.min(...lows) - (Math.max(...lows) - Math.min(...lows)) * 0.1 : Math.min(0, ...lows);
  const ticks = axisTicks(floor, Math.max(...lows, floor + 1e-9), Math.max(3, Math.floor(H / 60)));
  const [lo, hi] = [ticks[0], ticks[ticks.length - 1]];
  const refs = (at: (v: number) => number, across: boolean, x1: number, x2: number) =>
    [
      ...(c.target !== undefined ? [{ v: c.target, name: 'Target', colour: '#d64550' }] : []),
      ...(c.average ? [{ v: (second || series.length === 1 ? totals : sums).reduce((a, b) => a + b, 0) / labels.length, name: 'Average', colour: '#252423' }] : []),
    ].map((r) =>
      across ? (
        <g key={r.name}><line x1={x1} x2={x2} y1={at(r.v)} y2={at(r.v)} stroke={r.colour} strokeWidth="1.5" strokeDasharray="5 4" /><T x={x2} y={at(r.v) - 4} textAnchor="end" fill={r.colour}>{r.name} {fmt(r.v)}</T></g>
      ) : (
        <g key={r.name}><line y1={x1} y2={x2} x1={at(r.v)} x2={at(r.v)} stroke={r.colour} strokeWidth="1.5" strokeDasharray="5 4" /><T x={at(r.v) + 3} y={x1 + 9} fill={r.colour}>{r.name} {fmt(r.v)}</T></g>
      )
    );
  const xName = c.xTitle ?? c.x ?? '';
  const yName = c.yTitle ?? valueLabel(c, model);

  if (c.kind === 'bar') {
    const L = Math.min(W * 0.36, Math.max(...labels.map((l) => l.length)) * 6 + 24);
    const top = legendH + 4;
    const bottom = 34;
    const plotH = H - top - bottom;
    const x = (v: number) => L + ((v - lo) / (hi - lo)) * (W - L - 46);
    const band = plotH / labels.length;
    return (
      <svg id={id} viewBox={`0 0 ${W} ${H}`} width={W} height={H} role="img" aria-label={labels.map((l, i) => `${l} ${fmt(totals[i])}`).join(', ')}>
        {legend}
        {ticks.map((t) => <g key={t}><line x1={x(t)} x2={x(t)} y1={top} y2={top + plotH} stroke="#e1dfdd" strokeDasharray="1 4" /><T x={x(t)} y={top + plotH + 14} textAnchor="middle">{fmt(t)}</T></g>)}
        {labels.map((l, i) => {
          let from = 0;
          return (
            <g key={i}>
              <T x={L - 6} y={top + band * (i + 0.5) + 4} textAnchor="end">{l.length * 6 > L - 20 ? `${l.slice(0, Math.floor((L - 26) / 6))}…` : l || '(Blank)'}</T>
              {series.map((s, j) => {
                const a = from;
                from += s.values[i];
                return <rect key={j} x={Math.min(x(a), x(a + s.values[i]))} y={top + band * i + band * 0.12} width={Math.max(0.5, Math.abs(x(a + s.values[i]) - x(a)))} height={band * 0.76} fill={colour(j)} {...point(i)}>{tip(i, s, j)}</rect>;
              })}
              {c.labels && <T x={x(series.length > 1 ? sums[i] : totals[i]) + 4} y={top + band * (i + 0.5) + 4}>{fmt(totals[i])}</T>}
            </g>
          );
        })}
        {refs(x, false, top, top + plotH)}
        <T x={L + (W - L - 46) / 2} y={H - 4} textAnchor="middle" fontSize="12">{yName}</T>
        <T transform={`translate(11 ${top + plotH / 2}) rotate(-90)`} textAnchor="middle" fontSize="12">{xName}</T>
      </svg>
    );
  }

  const L = 62;
  const Rr = second ? 58 : 14;
  const plotW = W - L - Rr;
  const band = plotW / labels.length;
  const longest = Math.max(...labels.map((l) => l.length));
  const every = c.kind === 'scatter' ? 1 : Math.max(1, Math.ceil(16 / band));
  const turn = c.kind !== 'scatter' && longest * 6 > band * every;
  const bottom = 36 + (turn ? Math.min(52, longest * 4.2) : 0);
  const top = legendH + 8;
  const plotH = Math.max(20, H - top - bottom);
  const y = (v: number) => top + plotH - ((v - lo) / (hi - lo)) * plotH;
  const t2 = second ? axisTicks(Math.min(0, ...second.values), Math.max(...second.values, 1e-9), ticks.length - 1) : [];
  const y2 = (v: number) => top + plotH - ((v - t2[0]) / (t2[t2.length - 1] - t2[0])) * plotH;
  const xt = c.kind === 'scatter' ? axisTicks(Math.min(...totals), Math.max(...totals)) : [];
  const px = (i: number) => (c.kind === 'scatter' ? L + ((totals[i] - xt[0]) / (xt[xt.length - 1] - xt[0])) * plotW : L + band * (i + 0.5));
  if (c.kind === 'scatter') {
    const ys = series[1]?.values ?? totals;
    const yt = axisTicks(Math.min(...(c.zoomAxis ? ys : [0, ...ys])), Math.max(...ys, 1e-9));
    const sy = (v: number) => top + plotH - ((v - yt[0]) / (yt[yt.length - 1] - yt[0])) * plotH;
    return (
      <svg id={id} viewBox={`0 0 ${W} ${H}`} width={W} height={H} role="img" aria-label={labels.map((l, i) => `${l} ${fmt(totals[i])}, ${ys[i]}`).join('; ')}>
        {yt.map((t) => <g key={t}><line x1={L} x2={W - Rr} y1={sy(t)} y2={sy(t)} stroke="#e1dfdd" strokeDasharray="1 4" /><T x={L - 6} y={sy(t) + 4} textAnchor="end">{biFormat(t)}</T></g>)}
        {xt.map((t, i) => <T key={t} x={L + (i / (xt.length - 1)) * plotW} y={top + plotH + 14} textAnchor="middle">{fmt(t)}</T>)}
        {labels.map((l, i) => <g key={i}><circle cx={px(i)} cy={sy(ys[i])} r="6" fill={main} fillOpacity="0.75" stroke={main} {...point(i)}><title>{`${l}\n${valueLabel(c, model)}  ${biFormat(totals[i], c.format, true)}\n${c.y2 ? `${valueLabel(c, model, true)}  ${biFormat(ys[i], undefined, true)}` : ''}`}</title></circle>{c.labels && <T x={px(i) + 9} y={sy(ys[i]) + 4}>{l}</T>}</g>)}
        <T x={L + plotW / 2} y={H - 4} textAnchor="middle" fontSize="12">{c.xTitle ?? valueLabel(c, model)}</T>
        <T transform={`translate(12 ${top + plotH / 2}) rotate(-90)`} textAnchor="middle" fontSize="12">{c.yTitle ?? (c.y2 ? valueLabel(c, model, true) : '')}</T>
      </svg>
    );
  }
  const bars = c.kind === 'column' || c.kind === 'stacked' || c.kind === 'combo';
  const each = (band * 0.8) / (c.kind === 'column' ? first.length : 1);
  return (
    <svg id={id} viewBox={`0 0 ${W} ${H}`} width={W} height={H} role="img" aria-label={labels.map((l, i) => `${l} ${fmt(totals[i])}`).join(', ')}>
      {legend}
      {ticks.map((t) => <g key={t}><line x1={L} x2={W - Rr} y1={y(t)} y2={y(t)} stroke="#e1dfdd" strokeDasharray="1 4" /><T x={L - 6} y={y(t) + 4} textAnchor="end">{fmt(t)}</T></g>)}
      {t2.map((t) => <T key={`r${t}`} x={W - Rr + 6} y={y2(t) + 4}>{biFormat(t)}</T>)}
      {bars
        ? labels.map((_, i) => {
            let from = 0;
            return first.map((s, j) => {
              const a = c.kind === 'stacked' ? from : 0;
              from += s.values[i];
              const [p, q] = [y(a), y(a + s.values[i])];
              return (
                <g key={`${i}-${j}`}>
                  <rect x={L + band * i + band * 0.1 + (c.kind === 'column' ? each * j : 0)} width={Math.max(0.5, each)} y={Math.min(p, q)} height={Math.max(0.5, Math.abs(p - q))} fill={colour(j)} {...point(i)}>{tip(i, s, j)}</rect>
                  {c.labels && each > 14 && <T x={L + band * i + band * 0.1 + (c.kind === 'column' ? each * (j + 0.5) : each / 2)} y={c.kind === 'stacked' && first.length > 1 ? (p + q) / 2 + 4 : q - 4} textAnchor="middle" fill={c.kind === 'stacked' && first.length > 1 ? '#fff' : '#605e5c'}>{fmt(s.values[i])}</T>}
                </g>
              );
            });
          })
        : first.map((s, j) => {
            const under = (i: number) => (c.kind === 'area' ? first.slice(0, j).reduce((a, q) => a + q.values[i], 0) : 0);
            const pts = s.values.map((v, i) => `${px(i)},${y(under(i) + v)}`);
            return (
              <g key={j}>
                {c.kind === 'area' && <polygon points={[...pts, ...s.values.map((_, i) => `${px(i)},${y(under(i))}`).reverse()].join(' ')} fill={colour(j)} opacity="0.4" />}
                <polyline fill="none" stroke={colour(j)} strokeWidth="2.5" strokeLinejoin="round" points={pts.join(' ')} />
                {s.values.map((v, i) => (
                  <g key={i}>
                    <circle cx={px(i)} cy={y(under(i) + v)} r={labels.length > 40 ? 2 : 3.5} fill={colour(j)} {...point(i)}>{tip(i, s, j)}</circle>
                    {c.labels && i % every === 0 && <T x={px(i)} y={y(under(i) + v) - 8} textAnchor="middle">{fmt(v)}</T>}
                  </g>
                ))}
              </g>
            );
          })}
      {second && (
        <g>
          <polyline fill="none" stroke={colour(1)} strokeWidth="2.5" points={second.values.map((v, i) => `${px(i)},${y2(v)}`).join(' ')} />
          {second.values.map((v, i) => <circle key={i} cx={px(i)} cy={y2(v)} r="3.5" fill={colour(1)} {...point(i)}><title>{`${labels[i]}\n${valueLabel(c, model, true)}  ${biFormat(v, undefined, true)}`}</title></circle>)}
        </g>
      )}
      {labels.map((l, i) =>
        i % every ? null : turn ? (
          <T key={i} transform={`translate(${px(i) + 4} ${top + plotH + 12}) rotate(-45)`} textAnchor="end">{(l || '(Blank)').slice(0, 16)}</T>
        ) : (
          <T key={i} x={px(i)} y={top + plotH + 15} textAnchor="middle">{l || '(Blank)'}</T>
        )
      )}
      {refs(y, true, L, W - Rr)}
      <T x={L + plotW / 2} y={H - 4} textAnchor="middle" fontSize="12">{xName}{c.xBy && !c.xTitle ? ` (${c.xBy})` : ''}</T>
      <T transform={`translate(12 ${top + plotH / 2}) rotate(-90)`} textAnchor="middle" fontSize="12">{yName}</T>
    </svg>
  );
};
