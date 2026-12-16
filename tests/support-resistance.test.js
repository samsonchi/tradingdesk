const { test } = require('node:test');
const assert = require('node:assert/strict');
global.TD = { Indicators: { DEFS: {} } };
require('../js/smc.js');
const def = TD.Indicators.DEFS.supportResistance;
const colors = { support: '#089981', resistance: '#E04F5F' };
const draw = (b, p = {}, live = false) => def.calc(b, { ...def.params, ...p }, { colors, live }).shapes;
const lines = (...args) => draw(...args).filter(s => s.zone);
const bars = Array.from({ length: 55 }, (_, i) => ({
  time: i * 900, open: 100, high: 100.5, low: [20,35,50].includes(i) ? 97 : 99.5, close: 100,
}));
const mirror = b => b.map(x => ({ ...x, high: 200 - x.low, low: 200 - x.high }));
test('support needs two distinct reactions and starts from its first low only after confirmation', () => {
  assert.equal(def.params.mode, 'High Quality');
  const two = bars.slice(0,40);
  assert.deepEqual(draw(two, {}, true), []);
  const [line] = lines(two);
  assert.equal(line.t1, bars[20].time);
  assert.equal(line.p1, 97);
  assert.equal(line.p2, 97);
  assert.equal(line.zone.from, 40);
  assert.equal(line.zone.bot,96.75);
  assert.equal(line.text,'Support · 2 tests');
  assert.equal(lines(bars).length,1);
  assert.equal(lines(bars)[0].zone.id,line.zone.id);
  assert.equal(lines(bars)[0].text,'Support · 3 tests');
  assert.equal(lines(mirror(bars))[0].p1,103);
  assert.equal(lines(mirror(bars))[0].color,colors.resistance);
});
test('mode, visibility, distance and age settings work independently', () => {
  assert.equal(lines(bars.slice(0,25),{ mode:'Balanced' }).length,1);
  assert.deepEqual(draw(bars.slice(0,40),{ mode:'Strict' }),[]);
  assert.equal(lines(bars,{ mode:'Strict' }).length,1);
  assert.deepEqual(draw(bars,{ showSupport:false }),[]);
  assert.deepEqual(draw(mirror(bars),{ showResistance:false }),[]);
  assert.equal(draw(bars,{ showZones:false }).length,1);
  assert.deepEqual(draw(bars,{ maxAgeBars:3 }),[]);
  assert.deepEqual(draw(bars,{ maxDistanceAtr:1 }),[]);
});
test('wick rejection preserves a level, a closed break retires it', () => {
  const wick = {time:55*900,open:100,high:101,low:96,close:99};
  const broken = [...bars,{...wick,close:96}];
  assert.equal(lines([...bars,wick]).length,1);
  assert.deepEqual(draw(broken,{},true),draw(bars));
  assert.deepEqual(draw(broken),[]);
  assert.deepEqual(draw([...broken,{...wick,time:56*900}]),[]);
});
