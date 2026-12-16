const { test } = require('node:test');
const assert = require('node:assert/strict');
global.TD = { Indicators: { DEFS: {} } };
require('../js/smc.js');
const { cisd, ifvg, mss, smt } = TD.Indicators.DEFS;
const colors = { bull: '#089981', bear: '#E34C60' };
const run = (def, bars, params = {}, ctx = {}) =>
  def.calc(bars, { ...def.params, ...params }, { colors, ...ctx }).shapes;
const candles = rows => rows.map(([open, close, high, low], i) =>
  ({ open, close, high: high ?? Math.max(open, close) + 0.1, low: low ?? Math.min(open, close) - 0.1, time: i*900 }));
const mirror = bars => bars.map(x => ({ time: x.time, open: 200-x.open, close: 200-x.close,
  high: 200-x.low, low: 200-x.high }));
const flat = n => Array.from({ length: n }, () => [100,100,100.5,99.5]);
test('CISD needs a close through the first open, not a wick or a partial retrace', () => {
  const b = candles([[100,99],[99,98],[98,99.5,101],[99.5,101]]);
  assert.deepEqual(run(cisd, b, {}, { live:true }), []);
  const [s] = run(cisd,b);
  assert.equal(s.p1,100);
  assert.equal(s.signal.at,3);
  assert.equal(s.color,colors.bull);
  assert.equal(run(cisd,mirror(b))[0].color,colors.bear);
  assert.deepEqual(run(cisd,b,{ showBullish:false }),[]);
  assert.deepEqual(run(cisd,b,{ requireSweep:true }),[]);
});
test('IFVG waits for a decisive inversion then retires on invalidation', () => {
  const b = candles([...flat(13), [100,97], [97,97,98,96], [97,99,100], [99,101]]);
  const p = { minGapAtr: 0.1 };
  assert.deepEqual(run(ifvg,b,p,{live:true}),[]);
  const [s] = run(ifvg,b,p);
  assert.equal(s.t1,b[13].time);
  assert.equal(s.signal.at,16);
  assert.equal(s.textColor,colors.bull);
  assert.equal(run(ifvg,mirror(b),p)[0].textColor,colors.bear);
  const failed = [...b, {time:17*900,open:101,high:102,low:96,close:97}];
  assert.deepEqual(run(ifvg,failed,p).map(x => x.signal.name), ['Bearish IFVG']);
  assert.equal(run(ifvg,failed,{...p,showInvalidated:true})[0].t2,17*900);
});
test('MSS requires opposing bias and a strong first close through a swing', () => {
  const rows = flat(30);
  rows[16] = [100,100,104,99.5];
  rows[19] = [100,100,100.5,98];
  rows[22] = [100,100,102,99.5];
  rows[25] = [100,100,100.5,96];
  rows[29] = [100,104];
  const b = candles(rows), p = { swingLength: 2 };
  assert.deepEqual(run(mss,b,p,{live:true}),[]);
  assert.equal(run(mss,b,p)[0].p1,102);
  assert.equal(run(mss,mirror(b),p)[0].color,colors.bear);
  rows[29] = [102,102.1];
  assert.deepEqual(run(mss,candles(rows),p),[]);
});
test('SMT uses matching closed windows and ignores future or incomplete comparisons', () => {
  const rows = flat(17);
  rows[5] = [100,100,102,99.5];
  rows[14] = [100,100,103,99.5];
  const b = candles(rows), p = { swingLength:2 };
  rows[14] = [100,100,101,99.5];
  const peerBars = candles(rows), ctx = { peerBars, peerSymbol:'XAUUSD' };
  assert.deepEqual(run(smt,b,p,{...ctx,live:true}),[]);
  assert.deepEqual(run(smt,b,p,{peerBars:b}),[]);
  assert.deepEqual(run(smt,b,p,{peerBars:peerBars.filter((_,i)=>i!==7)}),[]);
  const [s] = run(smt,b,p,ctx);
  assert.equal(s.signal.at,16);
  assert.equal(s.t2,b[14].time);
  assert.equal(s.color,colors.bear);
  assert.equal(run(smt,mirror(b),p,{ peerBars:mirror(peerBars) })[0].color,colors.bull);
  assert.deepEqual(run(smt,b,p,{...ctx,peerBars:[...peerBars,{time:17*900,high:200}]}),[s]);
});
