// node tests/liquidity-backtest.js path/to/deriv-15m.json [start-date] [end-date-exclusive]
// Input is a chronological JSON array of Deriv candles (epoch in seconds).
const fs = require('node:fs');
const assert = require('node:assert/strict');
global.TD = { Indicators: { DEFS: {} } };
require('../js/smc.js');
const def = TD.Indicators.DEFS.engineeredLiquidity;
const [file, from = '2026-01-01', until = '2026-12-16'] = process.argv.slice(2);
const start = Date.parse(from) / 1000, end = Date.parse(until) / 1000;
const iv = 900, horizon = 40, warmup = def.params.lookback + 14;
const bars = [];
let previous = -Infinity;
for (const { epoch, open, high, low, close } of JSON.parse(fs.readFileSync(file, 'utf8'))) {
  assert([epoch, open, high, low, close].every(Number.isFinite) && epoch > previous);
  assert(high >= Math.max(open, close) && low <= Math.min(open, close) && low > 0);
  previous = epoch;
  if (epoch >= end) break;
  const time = Math.floor(epoch / iv) * iv;
  const last = bars.at(-1);
  // A Deriv request boundary can divide one candle into two fragments.
  if (last?.time === time) {
    last.high = Math.max(last.high, high);
    last.low = Math.min(last.low, low);
    last.close = close;
  } else if (epoch === time) bars.push({ time, open, high, low, close });
}
const begin = bars.findIndex(x => x.time >= start);
assert(begin >= warmup && begin + horizon < bars.length, 'Include at least 254 warm-up candles');
const index = new Map(bars.map((b, i) => [b.time, i]));
const atr = bars.map((_, i) => {
  if (i < 15) return NaN;
  let total = 0;
  for (let j = i-14; j < i; j++)
    total += Math.max(bars[j].high, bars[j-1].close) - Math.min(bars[j].low, bars[j-1].close);
  return total / 14;
});

// Use a fixed horizon from first display. Track the level even if replaced.
const colors = { buy: '#D97706', sell: '#00897B' };
const rows = [];
for (const mode of def.paramOptions.mode) {
  const p = { ...def.params, mode, showSweeps: false };
  const seen = new Set();
  let mirrorReached = 0, displayed = 0, reached = 0, oppositeFirst = 0, first = 0, sweeps = 0, reactions = 0;
  for (let i = warmup; i < bars.length - horizon; i++) {
    const history = bars.slice(i - warmup, i);
    const { shapes } = def.calc(history, p, { colors, iv });
    if (i >= begin && shapes.length) displayed++;
    for (const { pool } of shapes) {
      const { side, level, confirmed } = pool;
      const dir = side === 'BSL' ? 1 : -1;
      const key = [side, level, confirmed].join('/');
      const bar = bars[i];
      const through = x => dir > 0 ? x.high > level : x.low < level;
      // Score actual close-confirmed alerts, including the alert bar in history.
      if (i >= begin && through(bar)) {
        const result = def.calc([...history, bar], { ...p, alertOnSweep: true }, { colors, iv });
        if (result.shapes.some(s => s.signal?.id === 'el:' + side + ':' + bar.time)) {
          sweeps++;
          for (let j = i + 1; j <= i + 20; j++) {
            const x = bars[j];
            if (dir * ((dir > 0 ? x.high : x.low) - bar.close) >= atr[i+1]) break;
            if (dir * (bar.close - (dir > 0 ? x.low : x.high)) >= atr[i+1]) { reactions++; break; }
          }
        }
      }
      if (seen.has(key)) continue;
      seen.add(key);
      if (i < begin) continue;
      first++;
      const close = bars[i-1].close, mirror = 2 * close - level;
      if (bars.slice(i, i + horizon).some(x => dir > 0 ? x.low <= mirror : x.high >= mirror)) mirrorReached++;
      let opposite = false;
      for (let j = i; j < i + horizon; j++) {
        const x = bars[j];
        if (dir > 0 ? x.low <= mirror : x.high >= mirror) opposite = true;
        if (through(x)) {
          reached++;
          if (opposite) oppositeFirst++;
          break;
        }
      }
    }
  }
  const pct = (x, n) => n ? (x * 100 / n).toFixed(1) : null;
  rows.push({ mode, displayed, first, reached, reachPct: pct(reached, first),
    mirrorPct: pct(mirrorReached, first), levelFirstPct: pct(reached - oppositeFirst, first), sweeps, reactions, reactionPct: pct(reactions, sweeps) });
}
console.log(new Date(bars[begin].time*1000), new Date(bars.at(-1).time*1000), bars.length - begin);
console.table(rows);
