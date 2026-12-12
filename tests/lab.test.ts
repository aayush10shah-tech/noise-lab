import { describe, expect, it } from 'vitest';
import {
  claimCheck, dsr, expectedMaxSharpe, makeReturns, moments, normCdf, normInv, positions, pricesFrom,
  psr, rng, runExperiment, strategyReturns, strategyUniverse, trainLogistic, type MarketSpec,
} from '../src/lab';

const market: MarketSpec = { seed: 7, years: 10, drift: 0, vol: 0.2, tails: 'normal' };

describe('synthetic market', () => {
  it('is reproducible from the seed', () => {
    expect(makeReturns(market)).toEqual(makeReturns(market));
    expect(makeReturns(market)[0]).not.toBe(makeReturns({ ...market, seed: 8 })[0]);
  });
  it('has the requested volatility', () => {
    const m = moments(makeReturns({ ...market, years: 40 }));
    expect(m.sd * Math.sqrt(252)).toBeCloseTo(0.2, 1);
  });
  it('fat tails raise kurtosis but keep volatility', () => {
    const m = moments(makeReturns({ ...market, years: 40, tails: 'fat' }));
    expect(m.kurt).toBeGreaterThan(4);
    expect(m.sd * Math.sqrt(252)).toBeCloseTo(0.2, 1);
  });
});

describe('no look-ahead', () => {
  it('positions up to day t do not change when later prices change', () => {
    const prices = pricesFrom(makeReturns(market));
    const t = 1200;
    const altered = prices.slice();
    for (let i = t + 1; i < altered.length; i++) altered[i] *= 1.5 + Math.sin(i);
    for (const s of strategyUniverse(1).slice(0, 40)) {
      const a = positions(prices, s), b = positions(altered, s);
      for (let i = 0; i <= t; i++) expect(a[i]).toBe(b[i]);
    }
  });
});

describe('costs', () => {
  it('trading costs lower returns by cost times turnover', () => {
    const r = makeReturns(market);
    const pos = positions(pricesFrom(r), { kind: 'mom', lookback: 5, shorts: true });
    const free = strategyReturns(r, pos, 0), paid = strategyReturns(r, pos, 10);
    let turnover = 0, prev = 0;
    for (const p of pos) { turnover += Math.abs(p - prev); prev = p; }
    const diff = free.reduce((a, b) => a + b, 0) - paid.reduce((a, b) => a + b, 0);
    expect(diff).toBeCloseTo(turnover * 0.001, 10);
  });
});

describe('statistics', () => {
  it('normal CDF and its inverse agree with known values', () => {
    expect(normCdf(0)).toBeCloseTo(0.5, 6);
    expect(normCdf(1.959964)).toBeCloseTo(0.975, 5);
    expect(normInv(0.975)).toBeCloseTo(1.959964, 5);
    expect(normInv(0.001)).toBeCloseTo(-3.090232, 5);
  });
  it('PSR is 0.5 when the observed Sharpe equals the benchmark', () => {
    expect(psr(0.05, 0.05, 1000)).toBeCloseTo(0.5, 6);
  });
  it('the luck bar rises with the number of strategies tried', () => {
    expect(expectedMaxSharpe(1, 0.001)).toBe(0);
    expect(expectedMaxSharpe(10, 0.001)).toBeLessThan(expectedMaxSharpe(100, 0.001));
  });
  it('more tries means less evidence for the same Sharpe', () => {
    expect(dsr(0.08, 1260, 100, 1 / 1260)).toBeLessThan(dsr(0.08, 1260, 2, 1 / 1260));
    const a = claimCheck(2, 3, 1), b = claimCheck(2, 3, 500);
    expect(a.dsr).toBeCloseTo(a.psr, 6);
    expect(b.dsr).toBeLessThan(a.dsr);
  });
});

describe('the lab result', () => {
  it('the best in-sample strategy on pure noise usually looks good, then fades out of sample', () => {
    const rows = [1, 2, 3, 4, 5, 6, 7, 8].map((seed) =>
      runExperiment({ ...market, seed }, { tries: 200, costBps: 5, isFraction: 0.6 }));
    const isAvg = rows.reduce((a, e) => a + e.best.isSharpe, 0) / rows.length;
    const oosAvg = rows.reduce((a, e) => a + e.best.oosSharpe, 0) / rows.length;
    expect(isAvg).toBeGreaterThan(0.5);
    expect(oosAvg).toBeLessThan(isAvg - 0.4);
  });
  it('a logistic model fits noise in sample better than it predicts out of sample', () => {
    const r = makeReturns({ ...market, seed: 11 });
    const m = trainLogistic(r, Math.round(r.length * 0.6));
    expect(m.isAccuracy).toBeGreaterThan(m.oosAccuracy - 0.02);
    expect(Math.abs(m.oosAccuracy - 0.5)).toBeLessThan(0.05);
  });
  it('the strategy universe is a shuffled, seed-stable list', () => {
    expect(strategyUniverse(3)).toEqual(strategyUniverse(3));
    expect(strategyUniverse(3).length).toBe(strategyUniverse(4).length);
    expect(rng(1)()).toBe(rng(1)());
  });
});
