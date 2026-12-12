// Small hand-drawn SVG charts. No chart library: every mark maps to a number in lab.ts.

const W = 720;

function ticks(lo: number, hi: number, count = 5): number[] {
  const step0 = (hi - lo) / count;
  const mag = 10 ** Math.floor(Math.log10(step0));
  const step = [1, 2, 2.5, 5, 10].map((m) => m * mag).find((s) => s >= step0) ?? step0;
  const out: number[] = [];
  for (let v = Math.ceil(lo / step) * step; v <= hi + 1e-9; v += step) out.push(+v.toFixed(10));
  return out;
}

export interface Series { values: number[]; className: string; label: string }

/** Growth of $1 on a log scale, with the out-of-sample stretch shaded. */
export function EquityChart({ series, split, total, years, label }: { series: Series[]; split: number; total: number; years: number; label: string }) {
  const H = 260, L = 48, R = 12, T = 12, B = 30;
  const all = series.flatMap((s) => s.values);
  const lo = Math.log(Math.min(...all) * 0.95), hi = Math.log(Math.max(...all) * 1.05);
  const x = (i: number) => L + (i / total) * (W - L - R);
  const y = (v: number) => T + (1 - (Math.log(v) - lo) / (hi - lo)) * (H - T - B);
  const step = Math.max(1, Math.floor(total / 600));
  const path = (v: number[]) => {
    let d = '';
    for (let i = 0; i < v.length; i += step) d += `${d ? 'L' : 'M'}${x(i).toFixed(1)},${y(v[i]).toFixed(1)}`;
    return d + `L${x(v.length - 1).toFixed(1)},${y(v[v.length - 1]).toFixed(1)}`;
  };
  const yt = [0.25, 0.5, 0.75, 1, 1.5, 2, 3, 4, 6, 8, 12].filter((v) => Math.log(v) >= lo && Math.log(v) <= hi);
  const xt = Array.from({ length: years + 1 }, (_, k) => k).filter((k) => years <= 10 || k % 5 === 0);
  return (
    <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label={label} className="chart">
      <rect x={x(split)} y={T} width={x(total) - x(split)} height={H - T - B} className="oos-band" />
      <text x={x(split) + 6} y={T + 14} className="band-label">out of sample: the strategy never saw this</text>
      <text x={x(split) - 6} y={T + 14} className="band-label" textAnchor="end">in sample: where it was chosen</text>
      {yt.map((v) => (
        <g key={v}>
          <line x1={L} x2={W - R} y1={y(v)} y2={y(v)} className={v === 1 ? 'axis' : 'grid'} />
          <text x={L - 6} y={y(v) + 4} textAnchor="end" className="tick">${v}</text>
        </g>
      ))}
      {xt.map((k) => (
        <text key={k} x={x(k * 252)} y={H - 10} textAnchor="middle" className="tick">yr {k}</text>
      ))}
      {series.map((s) => <path key={s.label} d={path(s.values)} className={s.className} />)}
    </svg>
  );
}

export interface Dot { x: number; y: number; highlight?: boolean }

/** In-sample Sharpe (x) against out-of-sample Sharpe (y). If the past predicted the future, dots would hug the diagonal. */
export function SharpeScatter({ dots, label, xName, yName }: { dots: Dot[]; label: string; xName: string; yName: string }) {
  const H = 320, L = 48, R = 12, T = 12, B = 40;
  const vals = dots.flatMap((d) => [d.x, d.y]);
  const lo = Math.min(-0.5, ...vals) - 0.1, hi = Math.max(0.5, ...vals) + 0.1;
  const sx = (v: number) => L + ((v - lo) / (hi - lo)) * (W - L - R);
  const sy = (v: number) => T + (1 - (v - lo) / (hi - lo)) * (H - T - B);
  const tk = ticks(lo, hi);
  const ordered = [...dots].sort((a, b) => Number(!!a.highlight) - Number(!!b.highlight));
  return (
    <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label={label} className="chart">
      {tk.map((v) => (
        <g key={v}>
          <line x1={L} x2={W - R} y1={sy(v)} y2={sy(v)} className={v === 0 ? 'axis' : 'grid'} />
          <line y1={T} y2={H - B} x1={sx(v)} x2={sx(v)} className={v === 0 ? 'axis' : 'grid'} />
          <text x={L - 6} y={sy(v) + 4} textAnchor="end" className="tick">{v.toFixed(1)}</text>
          <text x={sx(v)} y={H - B + 16} textAnchor="middle" className="tick">{v.toFixed(1)}</text>
        </g>
      ))}
      <line x1={sx(lo)} y1={sy(lo)} x2={sx(hi)} y2={sy(hi)} className="diag" />
      <text x={sx(hi) - 4} y={sy(hi) + 14} textAnchor="end" className="band-label">past = future line</text>
      {ordered.map((d, i) => (
        <circle key={i} cx={sx(d.x)} cy={sy(d.y)} r={d.highlight ? 6 : 3} className={d.highlight ? 'dot best' : 'dot'} />
      ))}
      <text x={(L + W - R) / 2} y={H - 4} textAnchor="middle" className="axis-name">{xName}</text>
      <text x={14} y={(T + H - B) / 2} textAnchor="middle" className="axis-name" transform={`rotate(-90 14 ${(T + H - B) / 2})`}>{yName}</text>
    </svg>
  );
}
