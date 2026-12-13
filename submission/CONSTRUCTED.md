Title: Noise Lab
Tagline: Watch a "winning" trading rule appear in pure random noise and then fail on new data, so students learn to question backtest claims before they trust them.
Built with: typescript, react, vite, vitest, svg, github-pages
Links: https://aayush10shah-tech.github.io/noise-lab/ , https://github.com/aayush10shah-tech/noise-lab
Video: https://youtu.be/Nz76gwO1lDU
---
**Suggested tracks:** App/Software Development · Explain and Explore (also Understand and Diagnose)

## The educational problem

Teenagers learn about money from social media, where posts like "this rule returned 300% in backtests" appear every day. Most students, me included before this project, cannot tell whether a result like that is skill or luck. Personal-finance units in school cover budgeting and compound interest. They rarely cover the statistical idea underneath every investing claim: **if you try enough things, one of them will look great by chance.**

This gap reaches well beyond finance. The same mistake is behind p-hacking in science and behind a machine-learning model that memorizes its training data. A student who has *seen* it happen once can recognize it everywhere. Reading a warning such as "past performance does not guarantee future results" does not give them that experience.

## Inspiration

The best way I found to understand overfitting was to build a market where luck is the only thing that can win, and then watch a strategy "win" anyway.

## The solution

Noise Lab is a free browser lab that uses synthetic data only. It walks a learner through one experiment, step by step:

1. **It builds a market with no pattern in it.** Daily returns are drawn independently from a seeded generator, so yesterday says nothing about tomorrow.
2. **It tries up to 258 trading rules** on the first 60% of days, with trading costs, and crowns the best one.
3. **It tests the winner on days it never saw.** On the default link (seed 39), the winner's Sharpe ratio is **1.39 in sample and −0.88 out of sample**. Buy-and-hold stays positive at 0.52.
4. **It puts two confidence numbers side by side.** The naive one (the Probabilistic Sharpe Ratio) is above 99.9%. The one that counts all 200 tries (the Deflated Sharpe Ratio) is 62%. The gap between them is the lesson.
5. **It trains a small logistic regression** on the last 20 daily returns. It is right 54.8% of the time in sample and 47.6% out of sample, because it memorized noise.
6. **It repeats everything on 100 fresh markets.** The winner averages a Sharpe of 0.88 in sample and 0.05 out of sample, below the 0.30 you get from just holding. **0 of 100** winners pass the deflated test.
7. **It checks a claim you saw online.** Enter the claimed Sharpe, the years of data and how many rules were probably tried. The lab shows the best Sharpe luck alone would give.

The design follows a predict, observe and explain loop. The learner sees the impressive number first and the collapse second, so the misconception is confronted directly instead of only being described. Every setting lives in the URL, so a teacher can send the whole class the exact same experiment.

It is an educational demonstration, not investment advice. Nothing in it recommends a trade.

## How I made it

- **Stack.** Vite, React and TypeScript, deployed as a static site on GitHub Pages. The charts are hand-drawn SVG. A strict Content-Security-Policy (`connect-src 'none'`) means nothing is fetched or sent after the page loads, so there are no accounts and no student data.
- **Market.** A mulberry32 random generator drives Box–Muller normal draws. A fat-tail option uses Student-t(4), rescaled to the same volatility.
- **No look-ahead.** A position is set from prices up to day *t* and earns day *t*+1's return. A unit test changes every later price and checks that earlier positions don't move.
- **Statistics.** The PSR (Bailey & López de Prado, 2012) and the DSR (Bailey & López de Prado, 2014), with the skew and kurtosis correction.
- **Machine learning.** A logistic regression written from scratch, trained and standardized on in-sample days only.

## Evaluation

What I have measured:

- **12 automated tests pass.** They cover reproducibility, volatility, fat tails, no look-ahead, cost accounting, the normal CDF and its inverse, PSR/DSR behaviour, and the overfitting result itself. CI runs them before every deploy.
- **The lesson's central claim holds at scale.** Across 100 synthetic markets, 0 of 100 winning rules passed the deflated test. Their average out-of-sample Sharpe (0.05) fell below buy-and-hold (0.30).
- **Performance.** The 100-market run is about 50 million strategy-days and stays responsive in the browser, because it runs in small batches.

What I have **not** measured: whether students learn from it. No classroom trial has been run yet, and I am not claiming one.

**Planned learning evaluation.** One class would take a five-question "skill or luck?" quiz before and after a 20-minute Noise Lab session. A sample question: "A rule beat the market in backtests and was the best of 200 rules tried. How confident should you be?" A second class would read a text explanation instead. Success means a larger quiz gain for the Noise Lab group, plus students correctly using the claim checker on a real post.

## Challenges

- **Honesty over drama.** The deflated test had to sit next to the naive one. I also had to say plainly that the DSR formula assumes independent tries, while similar rules are correlated.
- **Speed.** Moving averages use prefix sums, and Monte Carlo runs yield back to the page between batches.
- **Words.** A tool that teaches skepticism about investing claims must not make any claims itself.

## Limits

- A synthetic market is cleaner than a real one: it has no regimes and no volatility clustering. Noise Lab shows how easily a backtest fools you. It does not show that no strategy can ever work.
- The claim checker assumes bell-curve returns. Fat tails make lucky Sharpe ratios even easier to get.

## Future plans

- A classroom worksheet and a one-page teacher guide, so it can be used as a lesson rather than as a toy.
- The pre/post study described above.
- Markets with volatility clustering (block bootstrap) and a walk-forward mode.

## Links

- Live: https://aayush10shah-tech.github.io/noise-lab/
- Code: https://github.com/aayush10shah-tech/noise-lab
- Video: https://youtu.be/Nz76gwO1lDU

**Also entered in the AI in Finance hackathon (Devpost, December 2026).** ConstructEd welcomes projects made before the submission period. Noise Lab was built in December 2026.

## AI statement

This project was made by Aayush Shah with the assistance of Claude Code. Claude was used to propose the idea, write the code and test features, and draft the write-up, slides and demo video. The app itself calls no AI service. Its machine-learning part is the small logistic regression above, trained in the browser. The demo narration is synthesized locally with Kokoro TTS.
