/* tradingdesk — technical indicators (pure functions over OHLC bars) */
(function () {
  const N = null;

  function source(bars, s) {
    switch (s) {
      case 'open': return bars.map((b) => b.open);
      case 'high': return bars.map((b) => b.high);
      case 'low': return bars.map((b) => b.low);
      case 'hl2': return bars.map((b) => (b.high + b.low) / 2);
      case 'hlc3': return bars.map((b) => (b.high + b.low + b.close) / 3);
      case 'ohlc4': return bars.map((b) => (b.open + b.high + b.low + b.close) / 4);
      default: return bars.map((b) => b.close);
    }
  }

  // fast sma for dense arrays (no nulls after first valid index)
  function smaDense(v, n) {
    const out = new Array(v.length).fill(N);
    let start = v.findIndex((x) => x != null);
    if (start < 0) return out;
    let sum = 0;
    for (let i = start; i < v.length; i++) {
      sum += v[i];
      if (i - start >= n) sum -= v[i - n];
      if (i - start >= n - 1) out[i] = sum / n;
    }
    return out;
  }

  function ema(v, n) {
    const out = new Array(v.length).fill(N);
    const k = 2 / (n + 1);
    let start = v.findIndex((x) => x != null);
    if (start < 0 || v.length - start < n) return out;
    let seed = 0;
    for (let i = start; i < start + n; i++) seed += v[i];
    let prev = seed / n;
    out[start + n - 1] = prev;
    for (let i = start + n; i < v.length; i++) { prev = v[i] * k + prev * (1 - k); out[i] = prev; }
    return out;
  }

  function rma(v, n) { // Wilder's smoothing
    const out = new Array(v.length).fill(N);
    let start = v.findIndex((x) => x != null);
    if (start < 0 || v.length - start < n) return out;
    let s = 0;
    for (let i = start; i < start + n; i++) s += v[i];
    let prev = s / n; out[start + n - 1] = prev;
    for (let i = start + n; i < v.length; i++) { prev = (prev * (n - 1) + v[i]) / n; out[i] = prev; }
    return out;
  }

  function wma(v, n) {
    const out = new Array(v.length).fill(N);
    const denom = (n * (n + 1)) / 2;
    for (let i = n - 1; i < v.length; i++) {
      let s = 0, ok = true;
      for (let j = 0; j < n; j++) { const x = v[i - j]; if (x == null) { ok = false; break; } s += x * (n - j); }
      if (ok) out[i] = s / denom;
    }
    return out;
  }

  function stdev(v, n, mean) {
    const out = new Array(v.length).fill(N);
    for (let i = n - 1; i < v.length; i++) {
      if (mean[i] == null) continue;
      let s = 0;
      for (let j = 0; j < n; j++) s += (v[i - j] - mean[i]) ** 2;
      out[i] = Math.sqrt(s / n);
    }
    return out;
  }

  function highest(v, n) { const o = new Array(v.length).fill(N); for (let i = n - 1; i < v.length; i++) { let m = -Infinity; for (let j = 0; j < n; j++) m = Math.max(m, v[i - j]); o[i] = m; } return o; }
  function lowest(v, n) { const o = new Array(v.length).fill(N); for (let i = n - 1; i < v.length; i++) { let m = Infinity; for (let j = 0; j < n; j++) m = Math.min(m, v[i - j]); o[i] = m; } return o; }

  function trueRange(bars) {
    return bars.map((b, i) => (i === 0 ? b.high - b.low : Math.max(b.high - b.low, Math.abs(b.high - bars[i - 1].close), Math.abs(b.low - bars[i - 1].close))));
  }

  function maByType(type, v, n) {
    if (type === 'EMA') return ema(v, n);
    if (type === 'WMA') return wma(v, n);
    if (type === 'RMA') return rma(v, n);
    return smaDense(v, n);
  }

  const SOURCES = ['close', 'open', 'high', 'low', 'hl2', 'hlc3', 'ohlc4'];

  /* Indicator catalogue.
   * plots: {key, title, color, type: 'line'|'histogram'|'dots', width}
   * levels: horizontal reference lines for pane indicators */
  const DEFS = {
    sma: {
      name: 'Moving Average Simple', short: 'MA', overlay: true, category: 'Trend',
      params: { length: 9, source: 'close' },
      plots: [{ key: 'v', title: 'MA', color: '#2962FF' }],
      calc: (b, p) => ({ v: smaDense(source(b, p.source), +p.length) }),
    },
    ema: {
      name: 'Moving Average Exponential', short: 'EMA', overlay: true, category: 'Trend',
      params: { length: 21, source: 'close' },
      plots: [{ key: 'v', title: 'EMA', color: '#FF6D00' }],
      calc: (b, p) => ({ v: ema(source(b, p.source), +p.length) }),
    },
    wma: {
      name: 'Moving Average Weighted', short: 'WMA', overlay: true, category: 'Trend',
      params: { length: 9, source: 'close' },
      plots: [{ key: 'v', title: 'WMA', color: '#AB47BC' }],
      calc: (b, p) => ({ v: wma(source(b, p.source), +p.length) }),
    },
    ma_ribbon: {
      name: 'Moving Average Ribbon (20/50/100/200)', short: 'MA Ribbon', overlay: true, category: 'Trend',
      params: { type: 'SMA' },
      paramOptions: { type: ['SMA', 'EMA', 'WMA'] },
      plots: [
        { key: 'a', title: 'MA20', color: '#F7525F' }, { key: 'b', title: 'MA50', color: '#FF9800' },
        { key: 'c', title: 'MA100', color: '#2962FF' }, { key: 'd', title: 'MA200', color: '#089981' },
      ],
      calc: (b, p) => { const c = source(b, 'close'); return { a: maByType(p.type, c, 20), b: maByType(p.type, c, 50), c: maByType(p.type, c, 100), d: maByType(p.type, c, 200) }; },
    },
    bb: {
      name: 'Bollinger Bands', short: 'BB', overlay: true, category: 'Volatility',
      params: { length: 20, mult: 2, source: 'close' },
      plots: [
        { key: 'basis', title: 'Basis', color: '#FF6D00' },
        { key: 'upper', title: 'Upper', color: '#2962FF' },
        { key: 'lower', title: 'Lower', color: '#2962FF' },
      ],
      calc: (b, p) => {
        const s = source(b, p.source), n = +p.length, basis = smaDense(s, n), sd = stdev(s, n, basis);
        return { basis, upper: basis.map((x, i) => (x == null ? N : x + p.mult * sd[i])), lower: basis.map((x, i) => (x == null ? N : x - p.mult * sd[i])) };
      },
    },
    keltner: {
      name: 'Keltner Channels', short: 'KC', overlay: true, category: 'Volatility',
      params: { length: 20, mult: 2 },
      plots: [
        { key: 'basis', title: 'Basis', color: '#2962FF' },
        { key: 'upper', title: 'Upper', color: '#2962FF' },
        { key: 'lower', title: 'Lower', color: '#2962FF' },
      ],
      calc: (b, p) => {
        const basis = ema(source(b, 'close'), +p.length), atr = rma(trueRange(b), +p.length);
        return { basis, upper: basis.map((x, i) => (x == null || atr[i] == null ? N : x + p.mult * atr[i])), lower: basis.map((x, i) => (x == null || atr[i] == null ? N : x - p.mult * atr[i])) };
      },
    },
    donchian: {
      name: 'Donchian Channels', short: 'DC', overlay: true, category: 'Volatility',
      params: { length: 20 },
      plots: [
        { key: 'upper', title: 'Upper', color: '#2962FF' },
        { key: 'basis', title: 'Basis', color: '#FF6D00' },
        { key: 'lower', title: 'Lower', color: '#2962FF' },
      ],
      calc: (b, p) => {
        const n = +p.length, up = highest(source(b, 'high'), n), lo = lowest(source(b, 'low'), n);
        return { upper: up, lower: lo, basis: up.map((x, i) => (x == null ? N : (x + lo[i]) / 2)) };
      },
    },
    psar: {
      name: 'Parabolic SAR', short: 'SAR', overlay: true, category: 'Trend',
      params: { start: 0.02, inc: 0.02, max: 0.2 },
      plots: [{ key: 'v', title: 'SAR', color: '#2962FF', type: 'dots' }],
      calc: (b, p) => {
        const out = new Array(b.length).fill(N);
        if (b.length < 3) return { v: out };
        let up = b[1].close >= b[0].close, af = +p.start, ep = up ? b[0].high : b[0].low, sar = up ? b[0].low : b[0].high;
        for (let i = 1; i < b.length; i++) {
          sar = sar + af * (ep - sar);
          if (up) {
            sar = Math.min(sar, b[i - 1].low, i > 1 ? b[i - 2].low : b[i - 1].low);
            if (b[i].low < sar) { up = false; sar = ep; ep = b[i].low; af = +p.start; }
            else if (b[i].high > ep) { ep = b[i].high; af = Math.min(af + +p.inc, +p.max); }
          } else {
            sar = Math.max(sar, b[i - 1].high, i > 1 ? b[i - 2].high : b[i - 1].high);
            if (b[i].high > sar) { up = true; sar = ep; ep = b[i].high; af = +p.start; }
            else if (b[i].low < ep) { ep = b[i].low; af = Math.min(af + +p.inc, +p.max); }
          }
          out[i] = sar;
        }
        return { v: out };
      },
    },
    supertrend: {
      name: 'Supertrend', short: 'Supertrend', overlay: true, category: 'Trend',
      params: { length: 10, factor: 3 },
      plots: [{ key: 'up', title: 'Up Trend', color: '#089981' }, { key: 'dn', title: 'Down Trend', color: '#F23645' }],
      calc: (b, p) => {
        const atr = rma(trueRange(b), +p.length), v = new Array(b.length).fill(N), c = new Array(b.length).fill(N);
        let fu = 0, fl = 0, dir = 1, prevST = null;
        for (let i = 0; i < b.length; i++) {
          if (atr[i] == null) continue;
          const hl2 = (b[i].high + b[i].low) / 2;
          const bu = hl2 + p.factor * atr[i], bl = hl2 - p.factor * atr[i];
          const pc = i > 0 ? b[i - 1].close : b[i].close;
          fu = prevST == null || bu < fu || pc > fu ? bu : fu;
          fl = prevST == null || bl > fl || pc < fl ? bl : fl;
          if (prevST == null) dir = 1;
          else if (prevST === 'U') dir = b[i].close > fu ? 1 : -1;
          else dir = b[i].close < fl ? -1 : 1;
          prevST = dir === 1 ? 'L' : 'U';
          v[i] = dir === 1 ? fl : fu;
          c[i] = dir;
        }
        // split into two series so the line breaks on trend flips
        const up = v.map((x, i) => (c[i] === 1 ? x : N)), dn = v.map((x, i) => (c[i] === -1 ? x : N));
        return { up, dn };
      },
    },
    rsi: {
      name: 'Relative Strength Index', short: 'RSI', overlay: false, category: 'Oscillators',
      params: { length: 14, source: 'close' },
      plots: [{ key: 'v', title: 'RSI', color: '#7E57C2' }],
      levels: [70, 50, 30], range: [0, 100],
      calc: (b, p) => {
        const s = source(b, p.source), n = +p.length;
        const g = s.map((x, i) => (i === 0 ? 0 : Math.max(x - s[i - 1], 0)));
        const l = s.map((x, i) => (i === 0 ? 0 : Math.max(s[i - 1] - x, 0)));
        g[0] = N; l[0] = N;
        const ag = rma(g.slice(1), n), al = rma(l.slice(1), n);
        const v = [N].concat(ag.map((x, i) => (x == null ? N : al[i] === 0 ? 100 : 100 - 100 / (1 + x / al[i]))));
        return { v };
      },
    },
    macd: {
      name: 'MACD', short: 'MACD', overlay: false, category: 'Oscillators',
      params: { fast: 12, slow: 26, signal: 9, source: 'close' },
      plots: [
        { key: 'hist', title: 'Histogram', color: '#26A69A', type: 'histogram', colorKey: 'hc' },
        { key: 'macd', title: 'MACD', color: '#2962FF' },
        { key: 'sig', title: 'Signal', color: '#FF6D00' },
      ],
      calc: (b, p) => {
        const s = source(b, p.source), f = ema(s, +p.fast), sl = ema(s, +p.slow);
        const macd = f.map((x, i) => (x == null || sl[i] == null ? N : x - sl[i]));
        const sig = ema(macd, +p.signal);
        const hist = macd.map((x, i) => (x == null || sig[i] == null ? N : x - sig[i]));
        const hc = hist.map((h, i) => {
          if (h == null) return N;
          const prev = hist[i - 1] ?? h;
          return h >= 0 ? (h >= prev ? '#26A69A' : '#B2DFDB') : (h < prev ? '#FF5252' : '#FFCDD2');
        });
        return { macd, sig, hist, hc };
      },
    },
    stoch: {
      name: 'Stochastic', short: 'Stoch', overlay: false, category: 'Oscillators',
      params: { k: 14, kSmooth: 1, d: 3 },
      plots: [{ key: 'k', title: '%K', color: '#2962FF' }, { key: 'd', title: '%D', color: '#FF6D00' }],
      levels: [80, 20], range: [0, 100],
      calc: (b, p) => {
        const hh = highest(source(b, 'high'), +p.k), ll = lowest(source(b, 'low'), +p.k);
        const raw = b.map((x, i) => (hh[i] == null ? N : hh[i] === ll[i] ? 50 : (100 * (x.close - ll[i])) / (hh[i] - ll[i])));
        const k = smaDense(raw, +p.kSmooth), d = smaDense(k, +p.d);
        return { k, d };
      },
    },
    stochrsi: {
      name: 'Stochastic RSI', short: 'Stoch RSI', overlay: false, category: 'Oscillators',
      params: { rsi: 14, stoch: 14, k: 3, d: 3 },
      plots: [{ key: 'k', title: 'K', color: '#2962FF' }, { key: 'd', title: 'D', color: '#FF6D00' }],
      levels: [80, 20], range: [0, 100],
      calc: (b, p) => {
        const r = DEFS.rsi.calc(b, { length: p.rsi, source: 'close' }).v;
        const raw = r.map((x, i) => {
          if (x == null || i < +p.stoch - 1) return N;
          let hi = -Infinity, lo = Infinity;
          for (let j = 0; j < +p.stoch; j++) { const y = r[i - j]; if (y == null) return N; hi = Math.max(hi, y); lo = Math.min(lo, y); }
          return hi === lo ? 50 : (100 * (x - lo)) / (hi - lo);
        });
        const k = smaDense(raw, +p.k), d = smaDense(k, +p.d);
        return { k, d };
      },
    },
    cci: {
      name: 'Commodity Channel Index', short: 'CCI', overlay: false, category: 'Oscillators',
      params: { length: 20 },
      plots: [{ key: 'v', title: 'CCI', color: '#2962FF' }],
      levels: [100, 0, -100],
      calc: (b, p) => {
        const n = +p.length, tp = source(b, 'hlc3'), m = smaDense(tp, n);
        const v = tp.map((x, i) => {
          if (m[i] == null) return N;
          let md = 0; for (let j = 0; j < n; j++) md += Math.abs(tp[i - j] - m[i]);
          md /= n; return md === 0 ? 0 : (x - m[i]) / (0.015 * md);
        });
        return { v };
      },
    },
    willr: {
      name: 'Williams %R', short: '%R', overlay: false, category: 'Oscillators',
      params: { length: 14 },
      plots: [{ key: 'v', title: '%R', color: '#7E57C2' }],
      levels: [-20, -80], range: [-100, 0],
      calc: (b, p) => {
        const hh = highest(source(b, 'high'), +p.length), ll = lowest(source(b, 'low'), +p.length);
        return { v: b.map((x, i) => (hh[i] == null ? N : hh[i] === ll[i] ? -50 : (-100 * (hh[i] - x.close)) / (hh[i] - ll[i]))) };
      },
    },
    mom: {
      name: 'Momentum', short: 'Mom', overlay: false, category: 'Oscillators',
      params: { length: 10, source: 'close' },
      plots: [{ key: 'v', title: 'Mom', color: '#2962FF' }],
      levels: [0],
      calc: (b, p) => { const s = source(b, p.source), n = +p.length; return { v: s.map((x, i) => (i < n ? N : x - s[i - n])) }; },
    },
    roc: {
      name: 'Rate Of Change', short: 'ROC', overlay: false, category: 'Oscillators',
      params: { length: 9, source: 'close' },
      plots: [{ key: 'v', title: 'ROC', color: '#2962FF' }],
      levels: [0],
      calc: (b, p) => { const s = source(b, p.source), n = +p.length; return { v: s.map((x, i) => (i < n ? N : (100 * (x - s[i - n])) / s[i - n])) }; },
    },
    atr: {
      name: 'Average True Range', short: 'ATR', overlay: false, category: 'Volatility',
      params: { length: 14 },
      plots: [{ key: 'v', title: 'ATR', color: '#B71C1C' }],
      calc: (b, p) => ({ v: rma(trueRange(b), +p.length) }),
    },
    adx: {
      name: 'Directional Movement Index', short: 'DMI', overlay: false, category: 'Trend',
      params: { length: 14, smoothing: 14 },
      plots: [
        { key: 'adx', title: 'ADX', color: '#FF6D00' },
        { key: 'pdi', title: '+DI', color: '#2962FF' },
        { key: 'mdi', title: '-DI', color: '#F23645' },
      ],
      calc: (b, p) => {
        const n = +p.length;
        const pdm = b.map((x, i) => { if (!i) return 0; const u = x.high - b[i - 1].high, d = b[i - 1].low - x.low; return u > d && u > 0 ? u : 0; });
        const mdm = b.map((x, i) => { if (!i) return 0; const u = x.high - b[i - 1].high, d = b[i - 1].low - x.low; return d > u && d > 0 ? d : 0; });
        const tr = rma(trueRange(b), n), sp = rma(pdm, n), sm = rma(mdm, n);
        const pdi = sp.map((x, i) => (x == null || !tr[i] ? N : (100 * x) / tr[i]));
        const mdi = sm.map((x, i) => (x == null || !tr[i] ? N : (100 * x) / tr[i]));
        const dx = pdi.map((x, i) => (x == null ? N : x + mdi[i] === 0 ? 0 : (100 * Math.abs(x - mdi[i])) / (x + mdi[i])));
        return { pdi, mdi, adx: rma(dx, +p.smoothing) };
      },
    },
    stdev: {
      name: 'Standard Deviation', short: 'StDev', overlay: false, category: 'Volatility',
      params: { length: 20, source: 'close' },
      plots: [{ key: 'v', title: 'StDev', color: '#2962FF' }],
      calc: (b, p) => { const s = source(b, p.source); return { v: stdev(s, +p.length, smaDense(s, +p.length)) }; },
    },
  };

  window.TD = window.TD || {};
  window.TD.Indicators = { DEFS, SOURCES, sma: smaDense, ema };
})();
