// Noise Lab core: synthetic markets, a strategy search, out-of-sample checks and the
// Probabilistic / Deflated Sharpe Ratio (Bailey & López de Prado). Pure functions, no DOM,
// so every number on screen can be reproduced from a seed and tested.

export const DAYS_PER_YEAR = 252;

/** Seeded PRNG (mulberry32). Same seed, same market, on every machine. */
export function rng(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function gauss(r: () => number): number {
  const u = Math.max(r(), 1e-12);
  return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * r());
}

export type Tails = 'normal' | 'fat';

export interface MarketSpec {
  seed: number;
  years: number;
  /** Annual drift of the log price, e.g. 0.06 for 6%. */
  drift: number;
  /** Annual volatility, e.g. 0.2 for 20%. */
  vol: number;
  tails: Tails;
}

/**
 * Daily simple returns of a market with no predictable pattern: each day is drawn
 * independently, so no strategy can have a real edge on it except by riding the drift.
 * 'fat' uses a Student-t with 4 degrees of freedom, rescaled to the same volatility.
 */
export function makeReturns(m: MarketSpec): Float64Array {
  const n = Math.round(m.years * DAYS_PER_YEAR);
  const r = rng(m.seed);
  const out = new Float64Array(n);
  const sd = m.vol / Math.sqrt(DAYS_PER_YEAR);
  const mu = m.drift / DAYS_PER_YEAR - (sd * sd) / 2;
  for (let i = 0; i < n; i++) {
    let z = gauss(r);
    if (m.tails === 'fat') {
      let chi = 0;
      for (let k = 0; k < 4; k++) chi += gauss(r) ** 2;
      z = (z / Math.sqrt(chi / 4)) / Math.SQRT2; // t(4) has variance 2
    }
    out[i] = Math.exp(mu + sd * z) - 1;
  }
  return out;
}

export function pricesFrom(returns: Float64Array, start = 100): Float64Array {
  const p = new Float64Array(returns.length + 1);
  p[0] = start;
  for (let i = 0; i < returns.length; i++) p[i + 1] = p[i] * (1 + returns[i]);
  return p;
}

// ---------- strategies ----------

export type Strategy =
  | { kind: 'ma'; fast: number; slow: number; shorts: boolean }
  | { kind: 'mom'; lookback: number; shorts: boolean }
  | { kind: 'rev'; lookback: number; shorts: boolean };

export function describe(s: Strategy): string {
  const side = s.shorts ? 'long/short' : 'long-only';
  if (s.kind === 'ma') return `${s.fast}/${s.slow}-day moving-average crossover, ${side}`;
  if (s.kind === 'mom') return `${s.lookback}-day momentum, ${side}`;
  return `${s.lookback}-day mean reversion, ${side}`;
}

/** Every strategy the lab can try, in a fixed order, shuffled by `seed` so a smaller search is a fair sample. */
export function strategyUniverse(seed: number): Strategy[] {
  const list: Strategy[] = [];
  const fasts = [2, 3, 5, 8, 10, 13, 15, 20, 25, 30, 40, 50];
  const slows = [10, 20, 30, 50, 75, 100, 125, 150, 200, 250];
  const looks = [2, 3, 5, 10, 15, 20, 30, 40, 60, 90, 120, 180, 250];
  for (const shorts of [false, true]) {
    for (const fast of fasts) for (const slow of slows) if (fast < slow) list.push({ kind: 'ma', fast, slow, shorts });
    for (const lookback of looks) list.push({ kind: 'mom', lookback, shorts });
    for (const lookback of looks) list.push({ kind: 'rev', lookback, shorts });
  }
  const r = rng(seed ^ 0x9e3779b9);
  for (let i = list.length - 1; i > 0; i--) {
    const j = Math.floor(r() * (i + 1));
    [list[i], list[j]] = [list[j], list[i]];
  }
  return list;
}

/**
 * Position held over day t+1, decided at the close of day t from prices[0..t] only.
 * pos[t] multiplies returns[t] (the return from price t to price t+1), so there is no look-ahead.
 */
export function positions(prices: Float64Array, s: Strategy): Float64Array {
  const n = prices.length - 1;
  const pos = new Float64Array(n);
  const cs = new Float64Array(prices.length + 1);
  for (let i = 0; i < prices.length; i++) cs[i + 1] = cs[i] + prices[i];
  const ma = (t: number, w: number) => (cs[t + 1] - cs[t + 1 - w]) / w;
  const lo = s.shorts ? -1 : 0;
  for (let t = 0; t < n; t++) {
    let signal = 0;
    if (s.kind === 'ma') {
      if (t + 1 >= s.slow) signal = ma(t, s.fast) > ma(t, s.slow) ? 1 : lo;
    } else if (t >= s.lookback) {
      const up = prices[t] > prices[t - s.lookback];
      signal = s.kind === 'mom' ? (up ? 1 : lo) : up ? lo : 1;
    }
    pos[t] = signal;
  }
  return pos;
}

/** Daily strategy returns after a cost of `costBps` per unit of position change. */
export function strategyReturns(returns: Float64Array, pos: Float64Array, costBps: number): Float64Array {
  const out = new Float64Array(returns.length);
  const c = costBps / 10000;
  let prev = 0;
  for (let t = 0; t < returns.length; t++) {
    out[t] = pos[t] * returns[t] - c * Math.abs(pos[t] - prev);
    prev = pos[t];
  }
  return out;
}

// ---------- statistics ----------

export interface Moments { n: number; mean: number; sd: number; skew: number; kurt: number }

export function moments(x: ArrayLike<number>, from = 0, to = x.length): Moments {
  const n = to - from;
  let s = 0;
  for (let i = from; i < to; i++) s += x[i];
  const mean = s / n;
  let m2 = 0, m3 = 0, m4 = 0;
  for (let i = from; i < to; i++) {
    const d = x[i] - mean, d2 = d * d;
    m2 += d2; m3 += d2 * d; m4 += d2 * d2;
  }
  m2 /= n; m3 /= n; m4 /= n;
  const sd = Math.sqrt(m2);
  return { n, mean, sd, skew: sd > 0 ? m3 / sd ** 3 : 0, kurt: sd > 0 ? m4 / m2 ** 2 : 3 };
}

/** Per-day Sharpe ratio (risk-free rate taken as zero). */
export function sharpeDaily(x: ArrayLike<number>, from = 0, to = x.length): number {
  const m = moments(x, from, to);
  return m.sd > 0 ? m.mean / m.sd : 0;
}

export const annualize = (srDaily: number) => srDaily * Math.sqrt(DAYS_PER_YEAR);

/** Standard normal CDF (Abramowitz–Stegun 7.1.26 on erf, |error| < 1.5e-7). */
export function normCdf(z: number): number {
  const x = Math.abs(z) / Math.SQRT2;
  const t = 1 / (1 + 0.3275911 * x);
  const y = 1 - ((((1.061405429 * t - 1.453152027) * t + 1.421413741) * t - 0.284496736) * t + 0.254829592) * t * Math.exp(-x * x);
  return z >= 0 ? 0.5 * (1 + y) : 0.5 * (1 - y);
}

/** Inverse standard normal CDF (Acklam's rational approximation, relative error < 1.2e-9). */
export function normInv(p: number): number {
  const a = [-39.69683028665376, 220.9460984245205, -275.9285104469687, 138.357751867269, -30.66479806614716, 2.506628277459239];
  const b = [-54.47609879822406, 161.5858368580409, -155.6989798598866, 66.80131188771972, -13.28068155288572];
  const c = [-0.007784894002430293, -0.3223964580411365, -2.400758277161838, -2.549732539343734, 4.374664141464968, 2.938163982698783];
  const d = [0.007784695709041462, 0.3224671290700398, 2.445134137142996, 3.754408661907416];
  const pl = 0.02425;
  if (p <= 0) return -Infinity;
  if (p >= 1) return Infinity;
  if (p < pl) {
    const q = Math.sqrt(-2 * Math.log(p));
    return (((((c[0] * q + c[1]) * q + c[2]) * q + c[3]) * q + c[4]) * q + c[5]) / ((((d[0] * q + d[1]) * q + d[2]) * q + d[3]) * q + 1);
  }
  if (p > 1 - pl) return -normInv(1 - p);
  const q = p - 0.5, r = q * q;
  return (((((a[0] * r + a[1]) * r + a[2]) * r + a[3]) * r + a[4]) * r + a[5]) * q / (((((b[0] * r + b[1]) * r + b[2]) * r + b[3]) * r + b[4]) * r + 1);
}

/**
 * Probabilistic Sharpe Ratio: the probability that the true per-day Sharpe exceeds `benchmark`,
 * given the observed one over n days, corrected for skew and kurtosis (Bailey & López de Prado, 2012).
 */
export function psr(sr: number, benchmark: number, n: number, skew = 0, kurt = 3): number {
  const denom = Math.sqrt(Math.max(1e-12, 1 - skew * sr + ((kurt - 1) / 4) * sr * sr));
  return normCdf(((sr - benchmark) * Math.sqrt(n - 1)) / denom);
}

const EULER = 0.5772156649015329;

/** Expected best per-day Sharpe among `trials` strategies with no skill, given the variance of their Sharpe ratios. */
export function expectedMaxSharpe(trials: number, varSr: number): number {
  if (trials <= 1) return 0;
  return Math.sqrt(varSr) * ((1 - EULER) * normInv(1 - 1 / trials) + EULER * normInv(1 - 1 / (trials * Math.E)));
}

/** Deflated Sharpe Ratio: PSR measured against the best Sharpe you would expect from luck alone (Bailey & López de Prado, 2014). */
export function dsr(sr: number, n: number, trials: number, varSr: number, skew = 0, kurt = 3): number {
  return psr(sr, expectedMaxSharpe(trials, varSr), n, skew, kurt);
}

/**
 * Claim check for a number someone posts online: annual Sharpe, years of daily data, and how many
 * strategies they (probably) tried. Assumes normal daily returns and the no-skill variance 1/n.
 */
export function claimCheck(annualSharpe: number, years: number, trials: number) {
  const n = Math.max(2, Math.round(years * DAYS_PER_YEAR));
  const sr = annualSharpe / Math.sqrt(DAYS_PER_YEAR);
  const luck = expectedMaxSharpe(trials, 1 / n);
  return { n, luckAnnual: annualize(luck), psr: psr(sr, 0, n), dsr: dsr(sr, n, trials, 1 / n) };
}

// ---------- one experiment ----------

export interface Trial { strategy: Strategy; isSharpe: number; oosSharpe: number }

export interface Experiment {
  returns: Float64Array;
  prices: Float64Array;
  split: number;
  trials: Trial[];
  best: Trial;
  bestReturns: Float64Array;
  benchIs: number;
  benchOos: number;
  psrIs: number;
  dsrIs: number;
  luckAnnual: number;
}

export interface SearchSpec { tries: number; costBps: number; isFraction: number }

export function runExperiment(m: MarketSpec, s: SearchSpec): Experiment {
  const returns = makeReturns(m);
  const prices = pricesFrom(returns);
  const n = returns.length;
  const split = Math.round(n * s.isFraction);
  const universe = strategyUniverse(m.seed).slice(0, Math.max(1, s.tries));
  const trials: Trial[] = [];
  let best = -1, bestSr = -Infinity, bestRet: Float64Array = new Float64Array(n);
  for (const strategy of universe) {
    const r = strategyReturns(returns, positions(prices, strategy), s.costBps);
    const isSr = sharpeDaily(r, 0, split);
    trials.push({ strategy, isSharpe: annualize(isSr), oosSharpe: annualize(sharpeDaily(r, split, n)) });
    if (isSr > bestSr) { bestSr = isSr; best = trials.length - 1; bestRet = r; }
  }
  const daily = trials.map((t) => t.isSharpe / Math.sqrt(DAYS_PER_YEAR));
  const mu = daily.reduce((a, b) => a + b, 0) / daily.length;
  const varSr = daily.length > 1 ? daily.reduce((a, b) => a + (b - mu) ** 2, 0) / (daily.length - 1) : 1 / split;
  const mo = moments(bestRet, 0, split);
  return {
    returns, prices, split, trials, best: trials[best], bestReturns: bestRet,
    benchIs: annualize(sharpeDaily(returns, 0, split)),
    benchOos: annualize(sharpeDaily(returns, split, n)),
    psrIs: psr(bestSr, 0, split, mo.skew, mo.kurt),
    dsrIs: dsr(bestSr, split, trials.length, varSr, mo.skew, mo.kurt),
    luckAnnual: annualize(expectedMaxSharpe(trials.length, varSr)),
  };
}

// ---------- machine learning on the same noise ----------

export interface ModelResult { isAccuracy: number; oosAccuracy: number; isSharpe: number; oosSharpe: number; weights: number[] }

/**
 * Logistic regression that predicts tomorrow's direction from the last `lags` daily returns,
 * trained by full-batch gradient descent on the in-sample days only. The fitted model then trades
 * long/short on its own forecast. Features are standardized with in-sample statistics only.
 */
export function trainLogistic(returns: Float64Array, split: number, lags = 20, epochs = 300, lr = 0.5, costBps = 0): ModelResult {
  const n = returns.length;
  const is = moments(returns, 0, split);
  const feat = (t: number, k: number) => (returns[t - k] - is.mean) / (is.sd || 1);
  const w = new Array(lags + 1).fill(0);
  const rows: number[] = [];
  for (let t = lags; t < split - 1; t++) rows.push(t);
  for (let e = 0; e < epochs; e++) {
    const g = new Array(lags + 1).fill(0);
    for (const t of rows) {
      let z = w[0];
      for (let k = 0; k < lags; k++) z += w[k + 1] * feat(t, k);
      const err = 1 / (1 + Math.exp(-z)) - (returns[t + 1] > 0 ? 1 : 0);
      g[0] += err;
      for (let k = 0; k < lags; k++) g[k + 1] += err * feat(t, k);
    }
    for (let k = 0; k <= lags; k++) w[k] -= (lr * g[k]) / rows.length;
  }
  // pos[t] is the bet on returns[t]; it is decided from returns up to t-1.
  const pos = new Float64Array(n);
  let hitIs = 0, cntIs = 0, hitOos = 0, cntOos = 0;
  for (let t = lags; t < n; t++) {
    let z = w[0];
    for (let k = 0; k < lags; k++) z += w[k + 1] * feat(t - 1, k);
    pos[t] = z > 0 ? 1 : -1;
    const hit = (pos[t] > 0) === (returns[t] > 0) ? 1 : 0;
    if (t < split) { hitIs += hit; cntIs++; } else { hitOos += hit; cntOos++; }
  }
  const r = strategyReturns(returns, pos, costBps);
  return {
    isAccuracy: hitIs / cntIs, oosAccuracy: hitOos / cntOos,
    isSharpe: annualize(sharpeDaily(r, lags, split)), oosSharpe: annualize(sharpeDaily(r, split, n)),
    weights: w,
  };
}

// ---------- many experiments ----------

export interface MonteCarloRow { seed: number; bestIs: number; bestOos: number; dsr: number }

export function monteCarloOne(seed: number, base: Omit<MarketSpec, 'seed'>, s: SearchSpec): MonteCarloRow {
  const e = runExperiment({ ...base, seed }, s);
  return { seed, bestIs: e.best.isSharpe, bestOos: e.best.oosSharpe, dsr: e.dsrIs };
}

export function mean(x: number[]): number {
  return x.length ? x.reduce((a, b) => a + b, 0) / x.length : 0;
}
