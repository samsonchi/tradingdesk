// node tests/support-resistance-backtest.js /tmp/td-xag-year.json
// Expects a chronological array of Deriv 15-minute candles, including warm-up history.
const assert = require('node:assert/strict');
const fs = require('node:fs');
global.TD = { Indicators: { DEFS: {} } };
require('../js/smc.js');
const def = TD.Indicators.DEFS.supportResistance;
const bars = [], iv = 900, horizon = 20, windowSize = def.params.lookback + 14;
const start = Date.parse('2026-01-01') / 1000, end = Date.parse('2026-12-16') / 1000;
let previous = -Infinity;
for (const { epoch, open, high, low, close } of JSON.parse(fs.readFileSync(process.argv[2], 'utf8'))) {
  assert([epoch, open, high, low, close].every(Number.isFinite) && epoch > previous);
  assert(high >= Math.max(open, close) && low <= Math.min(open, close));
  previous = epoch;
  if (epoch >= end) break;
  const time = Math.floor(epoch / iv) * iv, last = bars.at(-1);
  // Join split bars at Deriv request boundaries.
  if (last?.time === time) {
    last.high = Math.max(last.high, high);
    last.low = Math.min(last.low, low);
    last.close = close;
  } else if (epoch === time) bars.push({ time, open, high, low, close });
}
const begin = bars.findIndex(b => b.time >= start);
assert(begin >= windowSize && begin + horizon < bars.length);
function evaluate(i, { dir, top, bot }) {
  let atr = 0;
  for (let j = i - 14; j < i; j++)
    atr += (Math.max(bars[j].high, bars[j-1].close) - Math.min(bars[j].low, bars[j-1].close)) / 14;
  const entry = dir > 0 ? top : bot;
  for (let j = i; j <= i + horizon; j++) {
    const b = bars[j];
    if (dir > 0 ? b.close < bot : b.close > top) return 'broken';
    // On the touch candle the favorable wick might have happened before the touch.
    const best = i === j ? b.close : dir > 0 ? b.high : b.low;
    if (dir * (best - entry) >= atr) return 'hit';
  }
  return 'timeout';
}
console.log('Evaluation bars', bars.length - begin);
console.table(def.paramOptions.mode.map(mode => {
  const params = { ...def.params, mode }, colors = { support: '#089981', resistance: '#E04F5F' };
  const seen = new Set(), totals = { hit: 0, broken: 0, timeout: 0 };
  let count = 0;
  for (let i = begin; i < bars.length - horizon; i++) {
    const history = bars.slice(i - windowSize, i);
    const { shapes } = def.calc(history, params, { iv, colors });
    for (const { zone } of shapes) {
      if (!zone) continue;
      count++;
      const touches = b => b.high >= zone.bot && b.low <= zone.top;
      if (seen.has(zone.id) || !touches(bars[i])) continue;
      seen.add(zone.id);
      if (history.slice(zone.from).some(touches)) continue;
      totals[evaluate(i, zone)]++;
    }
  }
  const tests = Object.values(totals).reduce((a,b) => a + b, 0);
  return { mode, tests, ...totals, hitPct: tests ? (100 * totals.hit / tests).toFixed(1) : null,
    avgLevels: (count / (bars.length - horizon - begin)).toFixed(2) };
}));
