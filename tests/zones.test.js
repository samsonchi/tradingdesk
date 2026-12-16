const { test } = require('node:test');
const assert = require('node:assert/strict');
global.TD = { Indicators: { DEFS: {} } };
require('../js/smc.js');
const { orderblocks, breakers, fvg } = TD.Indicators.DEFS;
const ctx = { iv: 60, colors: { bull: '#ffffff', bear: '#000000' } };
let seed = 35, price = 1000;
function rand() { seed = (1664525 * seed + 1013904223) >>> 0; return seed / 2 ** 32; }
const bars = Array.from({ length: 4000 }, (_, i) => {
  const open = price;
  price += (rand() - 0.5) * 5;
  return { open, close: price, high: Math.max(open, price) + rand() * 0.5,
    low: Math.min(open, price) - rand() * 0.5, time: 60 * i };
});
test('migrate legacy defaults and preserve custom limits', () => {
  assert.equal(orderblocks.normalize({ maxBullish: 3 }).maxBullish, 2);
  assert.equal(breakers.normalize({ maxBullish: 3 }).maxBullish, 1);
  assert.equal(breakers.normalize({ maxBearish: 5 }).allMaxBearish, 5);
  assert.equal(fvg.normalize({ maxShown: 12 }).maxShown, 12);
});
for (const def of [orderblocks, breakers, fvg]) {
  test(def.short + ' confirmed signals, limits, score and first touch', () => {
    assert.equal(def.params.mode, 'High Quality');
    let found = 0;
    for (let n = 150; n < bars.length; n += 83) {
      const closed = bars.slice(0, n);
      const p = { showScore: true, freshOnly: true };
      const result = def.calc(closed, p, ctx);
      assert.deepEqual(def.calc(bars.slice(0, n + 1), p, { ...ctx, live: true }), result);
      for (const dir of [1, -1])
        assert.ok(result.shapes.filter(s => s.zone.dir === dir).length <= def.params.maxBullish);
      for (const { zone, text, t1 } of result.shapes) {
        found++;
        assert.ok(zone.score >= 75 && zone.score <= 100);
        assert.ok(text.endsWith(zone.score + '/100'));
        const origin = closed.findIndex(b => b.time === t1);
        assert.ok(origin >= 0 && origin < zone.from - 1);
        if (def === fvg) {
          assert.equal(origin, zone.from - 2);
          const left = closed[origin - 1], right = closed[origin + 1];
          assert.deepEqual([zone.top, zone.bot], zone.dir > 0 ? [right.low, left.high] : [left.low, right.high]);
        } else {
          const source = closed[origin];
          assert.deepEqual([zone.top, zone.bot], [source.high, source.low]);
          assert.equal(Math.sign(source.close - source.open), def === breakers ? zone.dir : -zone.dir);
        }
        assert.ok(closed.slice(zone.from).every(b => b.low > zone.top || b.high < zone.bot));
      }
      assert.ok(def.calc(closed, { mode: 'Strict' }, ctx).shapes.every(s => s.zone.score >= 85));
      assert.equal(def.calc(closed, { maxBullish: 0, maxBearish: 0 }, ctx).shapes.length, 0);
    }
    assert.ok(found > 0);
  });
}
test('All retains small gaps that High Quality rejects', () => {
  const sample = [10, 11, 12.01].map((open, time) => ({ time, open, close: open + 1, high: open + 2, low: open }));
  assert.equal(fvg.calc(sample, { mode: 'All' }, ctx).shapes.length, 1);
  assert.equal(fvg.calc(sample, {}, ctx).shapes.length, 0);
});
