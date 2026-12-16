const { test } = require('node:test');
const assert = require('node:assert/strict');
global.TD = { Indicators: { DEFS: {} } };
require('../js/smc.js');
const def = TD.Indicators.DEFS.engineeredLiquidity;
const colors = { buy: '#D97706', sell: '#00897B' };
const calc = (b, p = {}, live = false) => def.calc(b, { ...def.params, ...p }, { colors, live }).shapes;
const candle = (i, high, close) => ({ time: i * 900, high, low: 99, open: 99.5, close });
const bars = Array.from({ length: 56 }, (_, i) => {
  if ([20, 35, 50].includes(i)) return candle(i, 102, 100);
  if ([40, 55].includes(i)) return candle(i, 101, 100.8);
  return candle(i, 100, 99.5);
});
const two = bars.slice(0, 41);
const mirror = b => ({ time: b.time, high: 200-b.low, low: 200-b.high, open: 200-b.open, close: 200-b.close });
test('liquidity waits for confirmed pivots and a closed approach candle', () => {
  assert.equal(def.params.mode, 'High Quality');
  assert.deepEqual(calc(two, {}, true), []);
  assert.deepEqual(calc(two.slice(0, 39), { mode: 'Balanced' }), []);
  assert.equal(calc(two.slice(0, 40), { mode: 'Balanced' }).length, 1);
  const [line] = calc(two);
  assert.equal(line.t1, bars[20].time);
  assert.equal(line.p1, 102);
  assert.equal(line.text, 'BSL · 2');
  assert.equal(calc(two.map(mirror))[0].text, 'SSL · 2');
  assert.equal(calc(two, { showBuySide: false }).length, 0);
  assert.equal(calc(two, { maxAgeBars: 4 }).length, 0);
});
test('strict needs three separated touches and rejects mismatched highs', () => {
  assert.deepEqual(calc(two, { mode: 'Strict' }), []);
  assert.equal(calc(bars, { mode: 'Strict' })[0].pool.count, 3);
  const mismatch = two.map((b,i) => i === 35 ? candle(i,101,100) : b);
  assert.deepEqual(calc(mismatch), []);
});
test('closed sweep retires the pool and emits one alert, breakout does not', () => {
  const sweep = [...two, candle(41, 102.4, 101)];
  assert.deepEqual(calc(sweep, {}, true), calc(two));
  for (const b of [sweep, sweep.map(mirror)]) {
    const result = calc(b);
    assert.equal(result.filter(s => s.pool).length, 0);
    assert.equal(result.filter(s => s.signal).length, 1);
    assert.equal(result.find(s => s.signal).signal.at, 41);
    assert.equal(calc(b, { showSweeps: false, alertOnSweep: true })[0].signal.at, 41);
    assert.deepEqual(calc(b, { showSweeps: false }), []);
  }
  assert.deepEqual(calc([...two, candle(41,103,102.5)]), []);
});
