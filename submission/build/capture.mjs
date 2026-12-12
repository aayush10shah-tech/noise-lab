// Captures stills of the running app for the demo video and the Devpost screenshots.
import { chromium } from 'playwright-core';
import { mkdirSync, writeFileSync } from 'node:fs';
const base = process.env.BASE ?? 'http://localhost:4318/';
mkdirSync('work/frames', { recursive: true }); mkdirSync('../screenshots', { recursive: true });
const b = await chromium.launch({ channel: 'chrome' });
const p = await (await b.newContext({ viewport: { width: 1280, height: 720 }, deviceScaleFactor: 1.5 })).newPage();
const scenes = {}; let k = 0;
const shot = async (scene, png) => {
  const f = `work/frames/${String(k++).padStart(4, '0')}.png`;
  await p.screenshot({ path: f }); (scenes[scene] ??= []).push(f);
  if (png) await p.screenshot({ path: `../screenshots/${png}.png` });
};
const to = async (sel, off = 0) => { await p.evaluate(([s, o]) => { const e = document.querySelector(s); scrollTo(0, e.getBoundingClientRect().top + scrollY - 24 + o); }, [sel, off]); await p.waitForTimeout(250); };
const setTries = (v) => p.evaluate((v) => { const i = document.querySelector('input[type=range]'); Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set.call(i, String(v)); i.dispatchEvent(new Event('input', { bubbles: true })); }, v);
await p.goto(base + '#seed=39&years=10&drift=0.06&vol=0.2&tails=normal&tries=1&cost=5&split=0.6'); await p.waitForTimeout(800);
await shot('intro', '1-overview');
await to('#s1'); await shot('market');
await to('#s2');
for (const v of [1, 2, 4, 8, 15, 25, 40, 60, 90, 120, 160, 200]) { await setTries(v); await p.waitForTimeout(120); await shot('search'); }
await to('#s2', 120); await shot('fig1', '2-winning-rule-fades');
await to('.ledger'); await p.evaluate(() => scrollBy(0, -120)); await p.waitForTimeout(200); await shot('ledger', '3-psr-vs-dsr');
await to('#s3'); await shot('scatter', '4-past-vs-future');
await to('#s4'); await shot('ml', '5-ml-model');
await to('#s5'); await p.click('section[aria-labelledby=s5] button');
for (let i = 0; i < 40; i++) { await p.waitForTimeout(150); await shot('mc'); if (await p.evaluate(() => !document.querySelector('section[aria-labelledby=s5] button').disabled)) break; }
await to('#s5', 60); await shot('mc', '6-monte-carlo');
await to('#s6'); await shot('claim', '7-claim-check');
await to('footer'); await shot('outro');
await p.evaluate(() => scrollTo(0, 0)); await p.waitForTimeout(200); await shot('outro');
writeFileSync('work/frames.json', JSON.stringify(scenes)); await b.close();
console.log(Object.fromEntries(Object.entries(scenes).map(([s, f]) => [s, f.length])));
