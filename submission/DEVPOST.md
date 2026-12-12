## Inspiration

Every week someone online posts a trading rule that "returned 300% in backtests." Most students, me included, can't tell whether a result like that is skill or luck. The best way I found to learn it was to build a market where luck is the *only* thing that can win, and watch a strategy win anyway.

## What it does

Noise Lab runs entirely in the browser on synthetic data:

1. **Builds a market with no pattern in it.** Daily returns are drawn independently from a seeded generator, so yesterday says nothing about tomorrow. The only real edge is the drift, and simply holding captures it.
2. **Tries up to 258 trading rules** (moving-average crossovers, momentum, mean reversion, long-only or long/short) on the first 60% of days, with trading costs, and crowns the best one.
3. **Tests the winner on the days it never saw.** On the default link (seed 39), the winner's Sharpe is **1.39 in sample and −0.88 out of sample**. Buy-and-hold stays positive at 0.52.
4. **Computes the Probabilistic Sharpe Ratio (>99.9%) and the Deflated Sharpe Ratio (62%).** The DSR counts all 200 tries and shows the "proof" is not convincing.
5. **Trains a logistic regression** on the last 20 daily returns. It is right 54.8% of the time in sample and 47.6% out of sample: it memorized noise.
6. **Repeats everything on 100 fresh markets.** The winner averages a Sharpe of 0.88 in sample and 0.05 out of sample, below the 0.30 you get from just holding. **0 of 100** winners pass the deflated test.
7. **Checks a claim you saw online.** You enter a claimed Sharpe, the years of data and how many rules were probably tried. It shows the best Sharpe luck alone would give, plus the PSR and DSR.

It is an educational demonstration, not investment advice. Nothing in it recommends a trade, and no result predicts a real market.

## How I built it

- **Stack.** Vite + React + TypeScript, deployed as a static site on GitHub Pages. Charts are hand-drawn SVG. The site sets a strict Content-Security-Policy (`connect-src 'none'`), so nothing is fetched or sent after the page loads.
- **Market.** A mulberry32 PRNG drives Box–Muller normals. The fat-tail option uses Student-t(4), rescaled to the same volatility.
- **No look-ahead.** A position is set from prices up to the close of day *t* and earns day *t*+1's return. A unit test changes every later price and checks that earlier positions don't move.
- **Statistics.** PSR (Bailey & López de Prado, 2012) includes the skew and kurtosis correction. DSR (Bailey & López de Prado, 2014) uses the expected maximum Sharpe of *N* no-skill trials and the measured variance of the trial Sharpe ratios. Φ uses Abramowitz–Stegun and Φ⁻¹ uses Acklam's approximation.
- **ML.** Logistic regression with full-batch gradient descent, trained on in-sample days only and standardized with in-sample statistics only.
- **Tests.** 12 vitest tests cover reproducibility, volatility, fat tails, no look-ahead, cost accounting, CDF/inverse values, PSR/DSR behaviour and the overfitting result itself. CI runs them before every deploy.
- **Reproducibility.** Every setting lives in the URL, and the page prints a one-line recipe (`seed=39 years=10 drift=6.0% …`).

## Backtest disclosure

- **Period:** synthetic, 10 years of 252 days by default (5 or 20 selectable). In-sample is days 1–1512 and out-of-sample is days 1513–2520.
- **Benchmark:** buy and hold of the same synthetic market.
- **Costs:** 5 bps per unit of position change by default (0–20 selectable), standing in for fees, spread and slippage. No taxes, dividends or interest; the risk-free rate is 0.
- **Look-ahead:** none by construction, and checked by a unit test.

## Challenges I ran into

- Making the result honest rather than dramatic. I had to show the deflated test alongside the normal one, and say plainly that the DSR formula assumes independent tries (similar rules are correlated).
- Keeping 100 Monte Carlo runs (about 50 million strategy-days in total) responsive in the browser. Moving averages use prefix sums, and the runs are split into small batches that yield back to the page.
- Being careful with the words. A tool about investing claims must not make any itself.

## What I learned

- A 99.97% confidence number can be meaningless if you don't count how many things you tried.
- An ML model that beats a coin flip in sample is not evidence of anything until it's tested on data it never saw.

## Limits and possible harms

- A synthetic market is cleaner than a real one. It has no regimes and no volatility clustering, and real markets are not always pattern-free. Noise Lab shows how easily a backtest fools you, not that no strategy can ever work.
- The claim check assumes bell-curve returns. Fat tails make lucky Sharpe ratios even easier to get.
- Possible misuse: someone could read it as a strategy finder. It is the opposite. Before trusting a claim, verify the dates, the benchmark, the costs and how many versions were tried.

## What's next

- Block-bootstrap markets with volatility clustering.
- A walk-forward mode.
- A classroom worksheet.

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

This project was made by Aayush Shah with the assistance of Claude Code. Claude was used to propose the idea, write the code and test features, and draft the write-up, slides and demo video. The app itself calls no AI service. Its machine-learning part is the small logistic regression above, trained in the browser. The demo narration is synthesized locally with Kokoro TTS. The build config and LICENSE were reused from an earlier project of mine. All app code was written for this hackathon in December 2026.
