const {test} = require('node:test');
const assert = require('node:assert/strict');
global.TD = { Indicators: { DEFS: {} } };
require('../js/smc.js');
const crt = TD.Indicators.DEFS.crt;
const colors = { bull: '#089981', bear: '#F23645', range: '#787B86' };
const run = (bars, p = {}, live = false, iv = 900) =>
  crt.calc(bars, { ...crt.params, timeframe: 'Chart', ...p }, { colors, live, iv });
const series = (rows, start = 0, iv = 900) => rows.map(([high,low,close], i) =>
  ({ time: start+i*iv, high, low, open: i ? rows[i-1][2] : close, close }));
const signals = res => res.shapes.filter(x => x.signal);
const c1 = [110,100,105], c2 = [106,98,102];
test('one-sided sweep confirms only after C2 closes and the swept level spans from C1', () => {
  const b = series([c1,c2]);
  assert.equal(signals(run(b,{},true)).length,0);
  const result = run(b);
  assert.equal(signals(result)[0].signal.at,1);
  assert.equal(result.note,'Bullish · active');
  assert.ok(result.shapes.some(x => x.k === 'line' && x.p1 === 100 && x.t1 === 0 && x.t2 === 900));
  for (const reject of [[112,98,105],[109,99,99],[110,100,105],[112,101,110]])
    assert.equal(signals(run(series([c1,reject]))).length,0);
  assert.equal(run(series([c1,[112,102,108]])).note,'Bearish · active');
});
test('C3 expires without credit for a later candle unless tracking is extended', () => {
  const b = series([c1,c2,[106,101,105],[111,103,111]]);
  assert.equal(run(b).note,'Bullish · expired · 50% hit');
  assert.equal(run(b,{tracking:'Until resolved'}).note,'Bullish · target hit · 50% hit');
  assert.deepEqual(run(b,{hideCompleted:true}).shapes,[]);
  assert.equal(run(b.slice(0,3),{},true).note,'Bullish · active · 50% hit');
});
test('C3 distinguishes breached wick, target and unresolved intrabar ordering', () => {
  const outcome = row => run(series([c1,c2,row])).note;
  assert.equal(outcome([104,97,97]),'Bullish · invalidated');
  assert.equal(outcome([111,101,111]),'Bullish · target hit · 50% hit');
  assert.equal(outcome([111,97,104]),'Bullish · ambiguous · 50% order unknown');
});
test('4h replay needs all of C2 and never uses a partial first range', () => {
  const p = { timeframe:'4h' };
  const b = series([...Array(16).fill(c1),...Array(16).fill(c2)]);
  assert.equal(signals(run(b.slice(0,-1),p)).length,0);
  assert.equal(signals(run(b,p,true)).length,0);
  assert.equal(signals(run(b,p))[0].signal.at,31);
  assert.equal(signals(run(b.slice(1),p)).length,0);
  const next = series([...Array(16).fill(c1),...Array(16).fill(c2),[103,100,102]]);
  assert.equal(signals(run(next,p,true))[0].signal.at,31);
  assert.ok(run(b,{timeframe:'15m'},true,3600).note.includes('lower'));
});
test('New York starts the 4h range at 01:00 local in both winter and summer', () => {
  for (const start of ['2026-01-05T06:00Z','2026-07-06T05:00Z']) {
    const b = series([...Array(4).fill(c1),...Array(4).fill(c2)],Date.parse(start)/1000,3600);
    const result = run(b,{timeframe:'4h',alignment:'New York 5pm'},false,3600);
    assert.equal(signals(result)[0].signal.at,7);
  }
});

test('a midpoint passed before C3 gets no new target credit', () => {
  const result = run(series([c1,[109,98,107],[109,106,108]]));
  assert.equal(result.note,'Bullish · expired · C2 past 50%');
  assert.equal(signals(result).length,1);
});
