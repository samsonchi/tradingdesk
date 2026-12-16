// node tests/backtest.js [--train] EURUSD.csv GOOG.csv
const fs = require('node:fs');
const path = require('node:path');
global.TD = { Indicators: { DEFS: {} } };
require('../js/smc.js');
const training = process.argv.includes('--train');
const horizon = 20;
const results = [];
const colors = { bull: '#009900', bear: '#cc0000' };

function evaluate(b, i, z, d, atr, gap) {
  const entry = d > 0 ? z.top : z.bot, stop = d > 0 ? z.bot : z.top;
  let favorable = 0, adverse = 0;
  for (let j = i; j <= i + horizon; j++) {
    const bar = b[j];
    const worst = d > 0 ? bar.low : bar.high;
    adverse = Math.max(adverse, d * (entry - worst) / atr);
    // No credit for a high/low that might have preceded entry. Invalidation wins ties.
    if (gap ? d * (worst - stop) <= 0 : d * (bar.close - stop) < 0)
      return { outcome: 'failed', favorable, adverse };
    const best = j === i ? bar.close : d > 0 ? bar.high : bar.low;
    favorable = Math.max(favorable, d * (best - entry) / atr);
    if (favorable >= 1) return { outcome: 'hit', favorable, adverse };
  }
  return { outcome: 'timeout', favorable, adverse };
}

function run(b, market, iv, type, mode) {
  const def = TD.Indicators.DEFS[type];
  const params = { ...def.params, mode };
  const split = Math.floor(b.length * 0.5);
  const start = training ? 100 : split, end = training ? split : b.length;
  const seen = new Set(), events = [];
  let count = 0;
  for (let i = start; i < end - horizon; i++) {
    const bars = b.slice(Math.max(0, i - 1500), i);
    const { shapes } = def.calc(bars, params, { colors, iv });
    count += shapes.length;
    for (const { zone: z } of shapes) {
      if (seen.has(z.id) || !z.active || z.fresh === false || b[i].low > z.top || b[i].high < z.bot) continue;
      seen.add(z.id);
      if (bars.slice(z.from).some(bar => bar.low <= z.top && bar.high >= z.bot)) continue;
      let atr = 0;
      for (let j = i - 14; j < i; j++)
        atr += (Math.max(b[j].high, b[j-1].close) - Math.min(b[j].low, b[j-1].close)) / 14;
      if (atr <= 0) continue;
      const d = z.dir ?? Number(z.id.split(':').at(-1));
      events.push({ score: z.score, ...evaluate(b, i, z, d, atr, type === 'fvg') });
    }
  }
  results.push({ market, type, mode, events, count, bars: end - horizon - start });
}

function summarize(rows) {
  const events = rows.flatMap(r => r.events), n = events.length;
  const total = key => rows.reduce((v, r) => v + r[key], 0);
  const mean = key => n ? +(events.reduce((v, e) => v + e[key], 0) / n).toFixed(2) : null;
  const hits = events.filter(e => e.outcome === 'hit').length;
  const failed = events.filter(e => e.outcome === 'failed').length;
  return { n, hits, failed, timeout: n - hits - failed, hitPct: n ? +(100 * hits / n).toFixed(1) : null,
    failPct: n ? +(100 * failed / n).toFixed(1) : null, mfe: mean('favorable'), mae: mean('adverse'),
    avgZones: +(total('count') / total('bars')).toFixed(2) };
}

const types = ['orderblocks', 'breakers', 'fvg'];
const modes = ['All', 'High Quality'];
for (const file of process.argv.slice(2).filter(x => x !== '--train')) {
  const b = fs.readFileSync(file, 'utf8').trim().split(/\r?\n/).slice(1).map(line => {
    const [date, ...values] = line.split(',');
    const [open, high, low, close] = values.map(Number);
    const time = Date.parse(date.replace(' ', 'T') + (date.length > 10 ? 'Z' : '')) / 1000;
    return { time, open, high, low, close };
  });
  if (b.length < 250 || b.some((bar, i) => !Object.values(bar).every(Number.isFinite) ||
    (i && bar.time <= b[i-1].time) || bar.low > Math.min(bar.open, bar.close) || bar.high < Math.max(bar.open, bar.close)))
    throw Error('Invalid or insufficient OHLC data in ' + file);
  const iv = Math.min(...b.slice(1, 200).map((bar, i) => bar.time - b[i].time));
  const market = path.basename(file, '.csv') + '/' + iv + 's';
  console.log(market, b.length, 'split', new Date(b[Math.floor(b.length / 2)].time * 1000).toISOString());
  for (const mode of modes) for (const type of types) run(b, market, iv, type, mode);
}
if (!results.length) throw Error('Provide OHLC CSV files');
console.table(results.map(({ market, mode, type, ...row }) => ({ market, mode, type, ...summarize([row]) })));
console.table(modes.flatMap(mode => [...types, 'pooled'].map(type => ({ mode, type,
  ...summarize(results.filter(r => r.mode === mode && (type === 'pooled' || r.type === type))) }))));
const scores = results.flatMap(r => r.events).filter(e => e.score != null);
console.table([...new Set(scores.map(e => e.score))].sort((a,b) => a-b).map(score => {
  const group = scores.filter(e => e.score === score);
  return { score, touches: group.length, hits: group.filter(e => e.outcome === 'hit').length };
}));
