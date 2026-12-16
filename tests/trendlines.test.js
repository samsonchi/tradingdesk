const { test } = require('node:test');
const assert = require('node:assert/strict');
global.TD = { Indicators: { DEFS: {} } };
require('../js/smc.js');
const def = TD.Indicators.DEFS.trendlines;
const colors = { support: 'green', resistance: 'red' };
const calc = (bars, params = {}, live = false) =>
  def.calc(bars, { ...def.params, ...params }, { iv: 60, colors, live }).shapes;

// Three rising lows, separated by 15 bars, with a session break.
const bars = Array.from({ length: 56 }, (_, i) => {
  const low = 100 + i * 0.1 + ([20, 35, 50].includes(i) ? 0 : 2);
  return { time: i * 60 + (i >= 30 ? 86400 : 0), low, high: low + 1, open: low + 0.4, close: low + 0.6 };
});

test('two confirmed lows produce support and a third qualifies in Strict mode', () => {
  const two = bars.slice(0, 41);
  assert.equal(def.params.mode, 'High Quality');
  assert.equal(calc(two, {}, true).length, 0);
  assert.equal(calc(two).length, 1);
  assert.equal(calc(two, { mode: 'Strict' }).length, 0);
  const lines = calc(bars, { mode: 'Strict', showTouches: true });
  assert.equal(lines.length, 1);
  const [line] = lines;
  assert.equal(line.color, 'green');
  assert.equal(line.text, '3 touches');
  assert.equal(line.t1, bars[20].time);
  assert.equal(line.p1, 102);
  assert.equal(line.t2, bars.at(-1).time + 12 * 60);
  assert.equal(line.p2, 106.7);
  assert.equal(calc(bars, { extendRight: false })[0].p2, 105.5);
});

test('mirrored highs produce resistance and directional controls work', () => {
  const down = bars.map(b => ({ ...b, low: 220 - b.high, high: 220 - b.low, open: 220 - b.open, close: 220 - b.close }));
  const [line] = calc(down);
  assert.equal(line.color, 'red');
  assert.equal(line.p1, 118);
  assert.equal(line.p2, 113.3);
  assert.equal(calc(down, { showResistance: false }).length, 0);
  assert.equal(calc(bars, { showSupport: false }).length, 0);
});

test('ignore unfinished breaks, reject broken or stale lines and flat markets', () => {
  const breakBar = { time: bars.at(-1).time + 60, low: 103, open: 107, high: 108, close: 104 };
  const broken = [...bars, breakBar];
  assert.equal(calc(broken, {}, true).length, 1);
  assert.equal(calc(broken).length, 0);
  assert.equal(calc([...broken, { ...breakBar, time: breakBar.time + 60, close: 108 }]).length, 0);
  assert.equal(calc(bars, { maxAgeBars: 4 }).length, 0);
  assert.equal(calc(bars.map(b => ({ ...b, low: 99, high: 101, open: 100, close: 100 }))).length, 0);
});
