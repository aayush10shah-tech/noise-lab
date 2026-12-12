# Noise Lab

**Every market on this page is pure noise. A trading strategy “wins” anyway.**

Live: https://aayush10shah-tech.github.io/noise-lab/

Noise Lab is a free, in-browser lesson on **backtest overfitting**. It is for students who see “this strategy returned 300%” posts online. It builds a synthetic market where, by construction, no pattern exists. Then it tries up to 258 trading rules, crowns the best one, and checks that winner on years it never saw. It also trains a small machine-learning model on the same noise, repeats the whole experiment on 100 markets, and lets you check a claimed Sharpe ratio for luck.

> **Education only, not investment advice.** All prices are synthetic. Nothing here recommends buying, selling or holding anything, and no result predicts a real market.

## What it shows (default link, seed 39)

| | In sample (chosen here) | Out of sample (never seen) |
|---|---|---|
| Winning rule: 10/50-day MA crossover, long/short | Sharpe 1.39 | Sharpe −0.88 |
| Buy and hold, same market | 0.74 | 0.52 |
| Probabilistic Sharpe Ratio (ignores the other 199 tries) | >99.99% | – |
| Deflated Sharpe Ratio (counts every try) | 62.0% | – |
| Logistic regression, direction accuracy | 54.8% | 47.6% |

Over 100 fresh markets (seeds 10000–10099, same settings), the winning rule averaged a Sharpe of 0.88 in sample and 0.05 out of sample. Simply holding has a true Sharpe of 0.30. 0 of 100 winners passed the Deflated Sharpe test at 95%.

## How it works

- **Market.** A seeded PRNG (mulberry32) draws independent daily log returns with a chosen drift and volatility, either bell-curve or fat-tailed (Student-t, 4 degrees of freedom, rescaled). There is no autocorrelation, so the only real edge is the drift.
- **Rule search.** 258 rules: moving-average crossovers, momentum and mean reversion, long-only or long/short. A seeded shuffle picks the first *k*. Each position is set from prices up to that day’s close and earns the next day’s return.
- **Costs.** Costs are charged per unit of position change (0–20 bps), standing in for fees, spread and slippage.
- **Selection and test.** The rule with the best in-sample Sharpe is chosen (first 50–70% of days) and then measured on the rest.
- **Statistics.** Probabilistic Sharpe Ratio (Bailey & López de Prado, 2012), with skew and kurtosis correction. Deflated Sharpe Ratio (Bailey & López de Prado, 2014), using the expected maximum Sharpe of *N* no-skill trials and the measured variance of the trial Sharpe ratios.
- **Machine learning.** A logistic regression on the last 20 standardized daily returns predicts tomorrow’s direction. It is trained by full-batch gradient descent on in-sample days only, with standardization from in-sample statistics only. It then trades its own forecast with the same costs.
- **Claim check.** You enter a claimed annual Sharpe, years of data and a guess of how many rules were tried. It returns the PSR, the DSR and the best Sharpe that luck alone would give. This assumes normal returns and a no-skill variance of 1/n.
- **Reproducibility.** Every setting lives in the URL hash, and the page prints a one-line `seed=… years=…` recipe. The Monte Carlo uses fixed seeds.

## Backtest disclosure

- **Period:** synthetic, 5, 10 or 20 years of 252 trading days.
- **Benchmark:** buy and hold of the same synthetic market.
- **Costs:** 0–20 bps per unit of turnover. No taxes, dividends or interest; the risk-free rate is 0.
- **Look-ahead:** none by construction. A unit test changes all later prices and checks that earlier positions do not move.

## Limits and possible harms

- A synthetic market is cleaner than a real one. It has no regimes and no volatility clustering, and real markets are not always pattern-free. The lab shows how easily a backtest fools you, not that no strategy can work.
- The DSR formula assumes roughly independent tries. Similar rules are correlated, so the effective number of tries is smaller than the count shown.
- The claim check uses a normal-returns assumption. Fat tails make lucky Sharpe ratios even easier to get.
- Possible misuse: the tool could be misread as a way to find strategies. It is meant to show why one impressive backtest is weak evidence. Before trusting a claim, verify the dates, the benchmark, the costs and how many versions were tried.

## Run it

```
npm install
npm test        # 12 vitest tests: reproducibility, no look-ahead, costs, PSR/DSR, overfitting result
npm run dev
```

The production build ships a strict Content-Security-Policy (`connect-src 'none'`). Nothing is fetched or sent after the page loads.

## Baselines, data, models and tools (cited)

- **Baselines:** buy-and-hold of the same market for every strategy result, and a 50% coin flip for the ML model's accuracy.
- **Data:** synthetic only, generated in the browser from a seed. No real prices and no personal financial data.
- **Models and methods:**
  - Bailey, D. H. & López de Prado, M. (2012). The Sharpe ratio efficient frontier. *Journal of Risk*, 15(2). Source of the Probabilistic Sharpe Ratio.
  - Bailey, D. H. & López de Prado, M. (2014). The deflated Sharpe ratio: correcting for selection bias, backtest overfitting and non-normality. *Journal of Portfolio Management*, 40(5). Source of the Deflated Sharpe Ratio.
  - Abramowitz & Stegun 7.1.26 for the normal CDF, Acklam's algorithm for its inverse, and the mulberry32 PRNG.
  - Logistic regression, implemented from scratch.
- **Tools:** Vite, React, TypeScript, Vitest, GitHub Pages, Playwright (screenshots), ffmpeg and Kokoro TTS (demo video), and Claude Code (see the AI statement).

## AI statement

This project was made by Aayush Shah with the assistance of Claude Code. Claude was used to propose the idea, write the code and test features, and draft the write-up, slides and demo video. The app itself runs no AI service. Its “AI” is the small logistic-regression model and the statistics above, computed in your browser. The narration in the demo video is synthesized with Kokoro TTS, a local model.

Build config and LICENSE were copied from an earlier project of the same author. All app code was written for this hackathon in December 2026.

MIT License.
