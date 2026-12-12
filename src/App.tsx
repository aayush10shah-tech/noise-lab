import { useEffect, useMemo, useRef, useState } from 'react';
import { EquityChart, SharpeScatter } from './charts';
import {
  claimCheck, describe, mean, monteCarloOne, runExperiment, strategyUniverse, trainLogistic,
  type MarketSpec, type MonteCarloRow, type Tails,
} from './lab';

interface Params { seed: number; years: number; drift: number; vol: number; tails: Tails; tries: number; cost: number; split: number }

const DEFAULTS: Params = { seed: 39, years: 10, drift: 0.06, vol: 0.2, tails: 'normal', tries: 200, cost: 5, split: 0.6 };
const MAX_TRIES = strategyUniverse(0).length;

// The whole experiment lives in the URL hash, so a link reproduces it exactly.
function readHash(): Params {
  const p = new URLSearchParams(location.hash.slice(1));
  const num = (k: keyof Params, lo: number, hi: number) => {
    const v = Number(p.get(k));
    return p.has(k) && Number.isFinite(v) ? Math.min(hi, Math.max(lo, v)) : (DEFAULTS[k] as number);
  };
  return {
    seed: Math.round(num('seed', 0, 999999)), years: num('years', 3, 30), drift: num('drift', -0.1, 0.15),
    vol: num('vol', 0.05, 0.6), tails: p.get('tails') === 'fat' ? 'fat' : 'normal', tries: Math.round(num('tries', 1, MAX_TRIES)),
    cost: num('cost', 0, 50), split: num('split', 0.4, 0.8),
  };
}

const f2 = (v: number) => (v >= 0 ? ' ' : '') + v.toFixed(2);
const pct = (v: number) => (v > 0.9999 ? ">99.99%" : v < 0.0001 ? "<0.01%" : `${(v * 100).toFixed(v > 0.999 || v < 0.001 ? 2 : 1)}%`);

function equity(r: Float64Array): number[] {
  const out = [1];
  for (let i = 0; i < r.length; i++) out.push(out[i] * (1 + r[i]));
  return out;
}

export default function App() {
  const [p, setP] = useState<Params>(readHash);
  const set = <K extends keyof Params>(k: K, v: Params[K]) => setP((q) => ({ ...q, [k]: v }));
  useEffect(() => { history.replaceState(null, '', '#' + new URLSearchParams(Object.entries(p).map(([k, v]) => [k, String(v)]))); }, [p]);

  const market: MarketSpec = { seed: p.seed, years: p.years, drift: p.drift, vol: p.vol, tails: p.tails };
  const e = useMemo(() => runExperiment(market, { tries: p.tries, costBps: p.cost, isFraction: p.split }),
    [p.seed, p.years, p.drift, p.vol, p.tails, p.tries, p.cost, p.split]);
  const ml = useMemo(() => trainLogistic(e.returns, e.split, 20, 300, 0.5, p.cost), [e, p.cost]);
  const n = e.returns.length;
  const reproduce = `seed=${p.seed} years=${p.years} drift=${pct(p.drift)} vol=${pct(p.vol)} tails=${p.tails} tries=${p.tries} cost=${p.cost}bps split=${pct(p.split)}`;
  const trueSharpe = p.drift / p.vol;

  // Monte Carlo: the same search on 100 fresh markets, run in slices so the page stays responsive.
  const [mc, setMc] = useState<MonteCarloRow[]>([]);
  const [mcBusy, setMcBusy] = useState(false);
  const runId = useRef(0);
  useEffect(() => { runId.current++; setMc([]); setMcBusy(false); }, [p.years, p.drift, p.vol, p.tails, p.tries, p.cost, p.split]);
  async function runMonteCarlo() {
    const id = ++runId.current;
    setMcBusy(true); setMc([]);
    const rows: MonteCarloRow[] = [];
    for (let i = 0; i < 100; i++) {
      rows.push(monteCarloOne(10000 + i, { years: p.years, drift: p.drift, vol: p.vol, tails: p.tails }, { tries: p.tries, costBps: p.cost, isFraction: p.split }));
      if (i % 5 === 4) { setMc([...rows]); await new Promise((r) => setTimeout(r, 0)); if (id !== runId.current) return; }
    }
    setMcBusy(false);
  }
  const mcPass = mc.filter((r) => r.dsr > 0.95).length;
  const mcBeatHold = mc.filter((r) => r.bestOos > trueSharpe).length;

  const [claim, setClaim] = useState({ sharpe: 2.5, years: 3, tries: 300 });
  const cc = claimCheck(claim.sharpe, claim.years, claim.tries);
  const verdict = cc.dsr >= 0.95 ? 'Survives the luck test. That is not proof of skill, only that luck alone is an unlikely explanation.'
    : cc.dsr >= 0.5 ? 'Cannot be told apart from luck. A result like this shows up often among that many random tries.'
    : 'Luck explains it. With that many tries, a Sharpe this high is about what pure chance hands you.';

  return (
    <main>
      <header>
        <p className="kicker">Noise Lab · a backtest overfitting experiment</p>
        <h1>Every market on this page is pure noise. Watch a strategy “win” anyway.</h1>
        <p className="lede">
          Online, someone always has a trading rule that “returned 300% in backtests.” Noise Lab builds a fake market where,
          by construction, no pattern exists, tries hundreds of rules on it, and crowns the best one. Then it checks that rule
          on the years it never saw. You can change every setting and the URL saves it, so anyone can rerun your exact result.
        </p>
        <p className="disclaimer" role="note">
          <strong>Education only, not investment advice.</strong> All prices are synthetic and generated in your browser. Nothing
          here recommends buying, selling or holding anything, and no result here predicts a real market. Returns are never guaranteed.
        </p>
      </header>

      <section aria-labelledby="s1">
        <h2 id="s1"><span className="num">1</span>Build a market with no pattern in it</h2>
        <div className="controls">
          <label>Seed <input type="number" value={p.seed} min={0} max={999999} onChange={(ev) => set('seed', Math.max(0, Math.round(+ev.target.value || 0)))} /></label>
          <button onClick={() => set('seed', Math.floor(Math.random() * 999999))}>New random market</button>
          <label>Years <select value={p.years} onChange={(ev) => set('years', +ev.target.value)}>{[5, 10, 20].map((y) => <option key={y}>{y}</option>)}</select></label>
          <label>Yearly drift <select value={p.drift} onChange={(ev) => set('drift', +ev.target.value)}><option value={0}>0%</option><option value={0.06}>6%</option></select></label>
          <label>Volatility <select value={p.vol} onChange={(ev) => set('vol', +ev.target.value)}><option value={0.1}>10%</option><option value={0.2}>20%</option><option value={0.4}>40%</option></select></label>
          <label>Daily moves <select value={p.tails} onChange={(ev) => set('tails', ev.target.value as Tails)}><option value="normal">bell curve</option><option value="fat">fat tails (crash-prone)</option></select></label>
        </div>
        <p className="note">
          Each day’s move is drawn at random, independently of every other day. Yesterday tells you nothing about tomorrow, so the only
          real “edge” is the drift, and simply holding captures it. Simply holding has a true Sharpe ratio of about <b>{trueSharpe.toFixed(2)}</b> here.
        </p>
      </section>

      <section aria-labelledby="s2">
        <h2 id="s2"><span className="num">2</span>Try {p.tries} trading rules and keep the best</h2>
        <div className="controls">
          <label className="wide">Rules tried: <b>{p.tries}</b>
            <input type="range" min={1} max={MAX_TRIES} value={p.tries} onChange={(ev) => set('tries', +ev.target.value)} /></label>
          <label>Cost per trade <select value={p.cost} onChange={(ev) => set('cost', +ev.target.value)}>{[0, 5, 10, 20].map((c) => <option key={c} value={c}>{c} bps</option>)}</select></label>
          <label>In-sample share <select value={p.split} onChange={(ev) => set('split', +ev.target.value)}>{[0.5, 0.6, 0.7].map((s) => <option key={s} value={s}>{pct(s)}</option>)}</select></label>
        </div>
        <figure>
          <EquityChart
            series={[{ values: equity(e.returns), className: 'line hold', label: 'Buy and hold' }, { values: equity(e.bestReturns), className: 'line best', label: 'Best rule' }]}
            split={e.split} total={n} years={p.years}
            label={`Growth of one dollar. Best rule in-sample Sharpe ${e.best.isSharpe.toFixed(2)}, out-of-sample ${e.best.oosSharpe.toFixed(2)}.`} />
          <figcaption>
            <b>Fig. 1.</b> Growth of $1 (log scale). <span className="swatch best" /> <span className="key best">the winning rule</span>: {describe(e.best.strategy)}.{' '}
            <span className="swatch hold" /> <span className="key hold">buy and hold</span> the same market.
          </figcaption>
        </figure>
        <table className="ledger">
          <thead><tr><th /><th>In sample (chosen here)</th><th>Out of sample (never seen)</th></tr></thead>
          <tbody>
            <tr><th>Winning rule, Sharpe</th><td>{f2(e.best.isSharpe)}</td><td className={e.best.oosSharpe < e.best.isSharpe - 0.3 ? 'drop' : ''}>{f2(e.best.oosSharpe)}</td></tr>
            <tr><th>Buy and hold, Sharpe</th><td>{f2(e.benchIs)}</td><td>{f2(e.benchOos)}</td></tr>
            <tr><th>Best Sharpe expected from luck alone, after {e.trials.length} tries</th><td>{f2(e.luckAnnual)}</td><td>–</td></tr>
            <tr><th>Probabilistic Sharpe Ratio (ignores the other tries)</th><td>{pct(e.psrIs)}</td><td>–</td></tr>
            <tr><th>Deflated Sharpe Ratio (counts every try)</th><td><b>{pct(e.dsrIs)}</b></td><td>–</td></tr>
          </tbody>
        </table>
        <p className="note">
          The Probabilistic Sharpe Ratio asks “how sure are we this rule beats zero?” as if it were the only rule ever tested. The Deflated
          Sharpe Ratio raises the bar to the best score that luck alone would produce after {e.trials.length} tries. Researchers usually want
          95% or more before taking a result seriously.
        </p>
        <details className="disclosure">
          <summary>Backtest disclosure</summary>
          <ul>
            <li><b>Period:</b> {n} synthetic trading days ({p.years} years of 252 days). Rules are picked on days 1–{e.split} and tested on days {e.split + 1}–{n}.</li>
            <li><b>Benchmark:</b> buy and hold of the same synthetic market.</li>
            <li><b>Costs:</b> {p.cost} basis points per unit of position change, which stands in for fees, spread and slippage. No taxes, dividends or interest; the risk-free rate is 0.</li>
            <li><b>No look-ahead:</b> each position is set from prices up to that day’s close and earns the next day’s return. A unit test changes every later price and checks that earlier positions do not move.</li>
            <li><b>Rule universe:</b> {MAX_TRIES} rules (moving-average crossovers, momentum and mean reversion, long-only or long/short). The first {p.tries} of a seeded shuffle are tried.</li>
            <li><b>Reproduce:</b> <code>{reproduce}</code></li>
          </ul>
        </details>
      </section>

      <section aria-labelledby="s3">
        <h2 id="s3"><span className="num">3</span>Did the past predict the future?</h2>
        <figure>
          <SharpeScatter
            dots={e.trials.map((t) => ({ x: t.isSharpe, y: t.oosSharpe, highlight: t === e.best }))}
            xName="Sharpe in sample (where rules were judged)" yName="Sharpe out of sample"
            label={`Scatter of ${e.trials.length} rules, in-sample against out-of-sample Sharpe.`} />
          <figcaption><b>Fig. 2.</b> Each dot is one rule. The big dot is the winner. If a high score in sample meant a high score later, dots would line up along the diagonal. On noise, they don’t.</figcaption>
        </figure>
      </section>

      <section aria-labelledby="s4">
        <h2 id="s4"><span className="num">4</span>Let a machine-learning model try</h2>
        <p className="note">
          A logistic regression learns to forecast tomorrow’s direction from the last 20 days of moves. It trains on the in-sample days
          only (gradient descent, 300 passes), then trades long or short on its forecast with the same costs.
        </p>
        <table className="ledger">
          <thead><tr><th /><th>In sample (trained here)</th><th>Out of sample</th></tr></thead>
          <tbody>
            <tr><th>Direction called correctly</th><td>{pct(ml.isAccuracy)}</td><td className={ml.oosAccuracy < ml.isAccuracy - 0.02 ? 'drop' : ''}>{pct(ml.oosAccuracy)}</td></tr>
            <tr><th>Sharpe of trading the forecast</th><td>{f2(ml.isSharpe)}</td><td className={ml.oosSharpe < ml.isSharpe - 0.3 ? 'drop' : ''}>{f2(ml.oosSharpe)}</td></tr>
          </tbody>
        </table>
        <p className="note">A coin flip is right 50% of the time. Any accuracy above that in sample is the model memorizing noise, and it does not carry over.</p>
      </section>

      <section aria-labelledby="s5">
        <h2 id="s5"><span className="num">5</span>Repeat the whole thing on 100 new markets</h2>
        <button onClick={runMonteCarlo} disabled={mcBusy}>{mcBusy ? `Running… ${mc.length}/100` : mc.length ? 'Run again' : 'Run 100 markets'}</button>
        {mc.length > 0 && (
          <>
            <figure>
              <SharpeScatter
                dots={mc.map((r) => ({ x: r.bestIs, y: r.bestOos }))}
                xName="Winning rule's Sharpe in sample" yName="Same rule, out of sample"
                label={`Monte Carlo across ${mc.length} synthetic markets.`} />
              <figcaption><b>Fig. 3.</b> One dot per market: the winning rule’s score where it was picked, and on the later years. Seeds 10000–10099.</figcaption>
            </figure>
            <table className="ledger">
              <tbody>
                <tr><th>Markets run</th><td>{mc.length}</td></tr>
                <tr><th>Average winning Sharpe, in sample</th><td>{f2(mean(mc.map((r) => r.bestIs)))}</td></tr>
                <tr><th>Average winning Sharpe, out of sample</th><td className="drop">{f2(mean(mc.map((r) => r.bestOos)))}</td></tr>
                <tr><th>True Sharpe of simply holding</th><td>{f2(trueSharpe)}</td></tr>
                <tr><th>Winners that beat holding out of sample</th><td>{mcBeatHold} of {mc.length}</td></tr>
                <tr><th>Winners that pass the Deflated Sharpe test (≥ 95%)</th><td>{mcPass} of {mc.length}</td></tr>
              </tbody>
            </table>
          </>
        )}
      </section>

      <section aria-labelledby="s6">
        <h2 id="s6"><span className="num">6</span>Check a claim you saw online</h2>
        <p className="note">Type in what someone claims. The tool never sees real data; it asks how likely that score is from luck, given how many rules they probably tried.</p>
        <div className="controls">
          <label>Claimed yearly Sharpe <input type="number" step={0.1} min={0} max={10} value={claim.sharpe} onChange={(ev) => setClaim({ ...claim, sharpe: Math.max(0, +ev.target.value || 0) })} /></label>
          <label>Years of daily data <input type="number" step={0.5} min={0.5} max={50} value={claim.years} onChange={(ev) => setClaim({ ...claim, years: Math.max(0.5, +ev.target.value || 0.5) })} /></label>
          <label>Rules they likely tried <input type="number" min={1} max={100000} value={claim.tries} onChange={(ev) => setClaim({ ...claim, tries: Math.max(1, Math.round(+ev.target.value || 1)) })} /></label>
        </div>
        <table className="ledger">
          <tbody>
            <tr><th>Best Sharpe that luck alone hands you after {claim.tries} tries</th><td>{cc.luckAnnual.toFixed(2)}</td></tr>
            <tr><th>Confidence it beats zero, if it were the only rule tried (PSR)</th><td>{pct(cc.psr)}</td></tr>
            <tr><th>Confidence after counting every try (DSR)</th><td><b>{pct(cc.dsr)}</b></td></tr>
          </tbody>
        </table>
        <p className="verdict">{verdict}</p>
        <p className="note">This check assumes bell-curve daily returns. Real returns have fatter tails, which makes a high Sharpe even easier to get by luck, so treat this as a lower bound on skepticism. Things to verify yourself: the exact dates, the benchmark, the costs, and how many versions were tried before the one being shown.</p>
      </section>

      <footer>
        <h2>How it works and where it falls short</h2>
        <ul>
          <li>Everything runs in your browser from a seeded random-number generator. No data leaves your device and no real prices are used.</li>
          <li>The Probabilistic and Deflated Sharpe Ratios follow Bailey and López de Prado (2012, 2014). Their “expected best Sharpe from luck” formula assumes the tries are roughly independent; similar rules are correlated, so the true number of independent tries is smaller than the count shown.</li>
          <li>Limits: a synthetic market is cleaner than a real one. It has no changing regimes or volatility clustering, and real markets are not always pattern-free. This lab shows how easily a backtest fools you. It does not show that no strategy can ever work.</li>
          <li>Possible harm: a tool like this could be misread as a way to find strategies. It is the opposite: it shows why a single impressive backtest is weak evidence.</li>
          <li>Made by Aayush Shah with the assistance of Claude Code. Claude was used to propose the idea, write the code and test features, and draft the write-up, slides and demo video.</li>
        </ul>
      </footer>
    </main>
  );
}
