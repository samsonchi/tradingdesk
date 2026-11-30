/* tradingdesk — price-action / Smart Money indicators drawn as shapes (boxes, labels, lines)
 * Each returns { shapes: [...] } in time/price coordinates; the drawing layer renders them.
 *   box   {k:'box', t1, t2|null(extend right), p1, p2, fill, border, dash, text, textColor}
 *   line  {k:'line', t1, t2|null, p1, p2, color, width, dash, text, textColor}
 *   label {k:'label', t, p, text, color, textColor, pos:'above'|'below'}
 *   arrow {k:'arrow', t, p, dir:'up'|'down', color}
 */
(function () {
  const { DEFS } = TD.Indicators;
  const A = (hex, a) => {
    const n = parseInt(String(hex).slice(1, 7), 16);
    return `rgba(${(n >> 16) & 255},${(n >> 8) & 255},${n & 255},${a})`;
  };
  const LOOKBACK = 1500; // bars scanned — keeps live updates fast

  // confirmed swing points: a high/low with `len` lower/higher bars on both sides
  function pivots(b, len) {
    const out = [];
    for (let i = len; i < b.length - len; i++) {
      let hi = true, lo = true;
      for (let k = 1; k <= len && (hi || lo); k++) {
        if (b[i - k].high >= b[i].high || b[i + k].high > b[i].high) hi = false;
        if (b[i - k].low <= b[i].low || b[i + k].low < b[i].low) lo = false;
      }
      if (hi) out.push({ i, type: 'H', price: b[i].high });
      if (lo) out.push({ i, type: 'L', price: b[i].low });
    }
    return out;
  }

  function hhmm(s) {
    const m = String(s || '').trim().match(/^(\d{1,2}):?(\d{2})$/);
    return m ? (+m[1] % 24) * 3600 + Math.min(59, +m[2]) * 60 : null;
  }
  function range(s) {
    const [a, b] = String(s || '').split('-');
    const x = hhmm(a), y = hhmm(b);
    return x == null || y == null ? null : [x, y];
  }

  /* ---------- Fair Value Gaps ---------- */
  DEFS.fvg = {
    name: 'Fair Value Gap (FVG)', short: 'FVG', overlay: true, shapes: true, category: 'Smart Money',
    params: { showBullish: true, showBearish: true, extendUntilFilled: true, hideFilled: true, minSizePct: 0, maxShown: 30, alertOnTouch: false },
    legendParams: [],
    plots: [{ key: 'bull', title: 'Bullish FVG', color: '#089981' }, { key: 'bear', title: 'Bearish FVG', color: '#F23645' }],
    calc(b, p, c) {
      const n = b.length, start = Math.max(2, n - LOOKBACK), gaps = [];
      for (let i = start; i < n; i++) {
        const ref = b[i].close || 1;
        if (p.showBullish && b[i].low > b[i - 2].high && ((b[i].low - b[i - 2].high) / ref) * 100 >= +p.minSizePct)
          gaps.push({ dir: 1, top: b[i].low, bot: b[i - 2].high, i0: i - 1 });
        if (p.showBearish && b[i].high < b[i - 2].low && ((b[i - 2].low - b[i].high) / ref) * 100 >= +p.minSizePct)
          gaps.push({ dir: -1, top: b[i - 2].low, bot: b[i].high, i0: i - 1 });
      }
      const shapes = [];
      for (const g of gaps) {
        let end = null, part = null;
        for (let j = g.i0 + 2; j < n; j++) {
          if (g.dir > 0 ? b[j].low <= g.bot : b[j].high >= g.top) { end = j; break; }      // fully filled
          if (part == null && (g.dir > 0 ? b[j].low < g.top : b[j].high > g.bot)) part = j; // touched
        }
        if (end != null && p.hideFilled) continue;
        g.end = end; g.part = part;
        shapes.push(g);
      }
      return {
        shapes: shapes.slice(-Math.max(1, +p.maxShown)).map((g) => {
          const col = g.dir > 0 ? c.colors.bull : c.colors.bear;
          const t2 = g.end != null ? b[g.end].time : p.extendUntilFilled ? null : b[Math.min(n - 1, g.i0 + 12)].time;
          return { k: 'box', t1: b[g.i0].time, t2, p1: g.top, p2: g.bot, fill: A(col, g.end != null ? 0.08 : 0.2), border: A(col, 0.5), text: 'FVG', textColor: col,
            zone: { id: `fvg:${b[g.i0].time}:${g.dir}`, name: `${g.dir > 0 ? 'bullish' : 'bearish'} FVG`, top: g.top, bot: g.bot, active: g.end == null, from: g.i0 + 2 } };
        }),
      };
    },
  };

  /* ---------- Order blocks / breaker blocks (shared engine) ---------- */
  function orderBlocks(b, len) {
    const n = b.length, start = Math.max(0, n - LOOKBACK);
    const piv = pivots(b, len).filter((q) => q.i >= start);
    const obs = [];
    let ph = null, pl = null, pi = 0;
    for (let i = start; i < n; i++) {
      // a pivot becomes known `len` bars after it forms
      while (pi < piv.length && piv[pi].i + len <= i) { const q = piv[pi++]; if (q.type === 'H') ph = q; else pl = q; }
      if (ph && b[i].close > ph.price) {          // bullish break of structure → last down move's lowest candle
        let k = -1;
        for (let j = i - 1; j >= ph.i; j--) if (b[j].close < b[j].open && (k < 0 || b[j].low < b[k].low)) k = j;
        if (k < 0) { k = ph.i; for (let j = ph.i; j < i; j++) if (b[j].low < b[k].low) k = j; }
        obs.push({ dir: 1, top: b[k].high, bot: b[k].low, i0: k, iBreak: i });
        ph = null;
      }
      if (pl && b[i].close < pl.price) {          // bearish break → last up move's highest candle
        let k = -1;
        for (let j = i - 1; j >= pl.i; j--) if (b[j].close > b[j].open && (k < 0 || b[j].high > b[k].high)) k = j;
        if (k < 0) { k = pl.i; for (let j = pl.i; j < i; j++) if (b[j].high > b[k].high) k = j; }
        obs.push({ dir: -1, top: b[k].high, bot: b[k].low, i0: k, iBreak: i });
        pl = null;
      }
    }
    // lifecycle: OB → invalidated (close through it) → breaker → breaker invalidated
    for (const o of obs) {
      o.broken = null; o.bbEnd = null;
      for (let j = o.iBreak + 1; j < n; j++) {
        if (o.broken == null) {
          if (o.dir > 0 ? b[j].close < o.bot : b[j].close > o.top) o.broken = j;
        } else if (o.dir > 0 ? b[j].close > o.top : b[j].close < o.bot) { o.bbEnd = j; break; }
      }
    }
    return obs;
  }

  DEFS.orderblocks = {
    name: 'Order Blocks', short: 'OB', overlay: true, shapes: true, category: 'Smart Money',
    params: { swingLength: 10, maxBullish: 3, maxBearish: 3, showBroken: false, alertOnTouch: false },
    legendParams: ['swingLength'],
    plots: [{ key: 'bull', title: 'Bullish OB', color: '#2962FF' }, { key: 'bear', title: 'Bearish OB', color: '#FF9800' }],
    calc(b, p, c) {
      const obs = orderBlocks(b, Math.max(2, +p.swingLength)).filter((o) => p.showBroken || o.broken == null);
      const pick = (dir, max) => obs.filter((o) => o.dir === dir).slice(-Math.max(0, +max));
      return {
        shapes: [...pick(1, p.maxBullish), ...pick(-1, p.maxBearish)].map((o) => {
          const col = o.dir > 0 ? c.colors.bull : c.colors.bear;
          return { k: 'box', t1: b[o.i0].time, t2: o.broken != null ? b[o.broken].time : null, p1: o.top, p2: o.bot, fill: A(col, o.broken != null ? 0.07 : 0.18), border: A(col, 0.7), text: o.dir > 0 ? 'Bull OB' : 'Bear OB', textColor: col,
            zone: { id: `ob:${b[o.i0].time}:${o.dir}`, name: `${o.dir > 0 ? 'bullish' : 'bearish'} order block`, top: o.top, bot: o.bot, active: o.broken == null, from: o.iBreak + 1 } };
        }),
      };
    },
  };

  DEFS.breakers = {
    name: 'Breaker Blocks', short: 'BB', overlay: true, shapes: true, category: 'Smart Money',
    params: { swingLength: 10, maxBullish: 3, maxBearish: 3, showInvalidated: false, alertOnTouch: false },
    legendParams: ['swingLength'],
    plots: [{ key: 'bull', title: 'Bullish breaker', color: '#089981' }, { key: 'bear', title: 'Bearish breaker', color: '#F23645' }],
    calc(b, p, c) {
      // a failed bullish OB becomes a bearish breaker (resistance) and vice-versa
      const bb = orderBlocks(b, Math.max(2, +p.swingLength)).filter((o) => o.broken != null && (p.showInvalidated || o.bbEnd == null))
        .map((o) => ({ ...o, bdir: -o.dir }));
      const pick = (dir, max) => bb.filter((o) => o.bdir === dir).slice(-Math.max(0, +max));
      return {
        shapes: [...pick(1, p.maxBullish), ...pick(-1, p.maxBearish)].map((o) => {
          const col = o.bdir > 0 ? c.colors.bull : c.colors.bear;
          return { k: 'box', t1: b[o.i0].time, t2: o.bbEnd != null ? b[o.bbEnd].time : null, p1: o.top, p2: o.bot, fill: A(col, o.bbEnd != null ? 0.06 : 0.16), border: A(col, 0.75), dash: 1, text: o.bdir > 0 ? 'Bull BB' : 'Bear BB', textColor: col,
            zone: { id: `bb:${b[o.i0].time}:${o.bdir}`, name: `${o.bdir > 0 ? 'bullish' : 'bearish'} breaker block`, top: o.top, bot: o.bot, active: o.bbEnd == null, from: o.broken + 1 } };
        }),
      };
    },
  };

  /* ---------- Market structure: HH / HL / LH / LL, zigzag, BOS / CHoCH ---------- */
  DEFS.structure = {
    name: 'Market Structure (HH/HL/LH/LL)', short: 'Structure', overlay: true, shapes: true, category: 'Smart Money',
    params: { swingLength: 5, showLabels: true, showZigzag: true, showBosChoch: true },
    legendParams: ['swingLength'],
    plots: [{ key: 'bull', title: 'Bullish', color: '#089981' }, { key: 'bear', title: 'Bearish', color: '#F23645' }, { key: 'zz', title: 'Zigzag', color: '#787B86' }],
    calc(b, p, c) {
      const len = Math.max(2, +p.swingLength), n = b.length, start = Math.max(0, n - LOOKBACK);
      const piv = pivots(b, len).filter((q) => q.i >= start);
      const shapes = [];
      let lastH = null, lastL = null;
      for (const q of piv) {
        if (q.type === 'H') { q.tag = lastH ? (q.price > lastH.price ? 'HH' : 'LH') : 'H'; lastH = q; }
        else { q.tag = lastL ? (q.price > lastL.price ? 'HL' : 'LL') : 'L'; lastL = q; }
      }
      if (p.showZigzag) {
        const zz = [];
        for (const q of piv) {
          const last = zz[zz.length - 1];
          if (last && last.type === q.type) { if (q.type === 'H' ? q.price > last.price : q.price < last.price) zz[zz.length - 1] = q; }
          else zz.push(q);
        }
        for (let i = 1; i < zz.length; i++) shapes.push({ k: 'line', t1: b[zz[i - 1].i].time, t2: b[zz[i].i].time, p1: zz[i - 1].price, p2: zz[i].price, color: c.colors.zz, width: 1 });
      }
      if (p.showLabels) {
        for (const q of piv) {
          if (q.tag.length < 2) continue;
          const bull = q.tag === 'HH' || q.tag === 'HL';
          shapes.push({ k: 'label', t: b[q.i].time, p: q.price, text: q.tag, color: bull ? c.colors.bull : c.colors.bear, pos: q.type === 'H' ? 'above' : 'below' });
        }
      }
      if (p.showBosChoch) {
        let trend = 0, uh = null, ul = null, pi = 0;
        for (let i = start; i < n; i++) {
          while (pi < piv.length && piv[pi].i + len <= i) { const q = piv[pi++]; if (q.type === 'H') uh = q; else ul = q; }
          if (uh && b[i].close > uh.price) {
            shapes.push({ k: 'line', t1: b[uh.i].time, t2: b[i].time, p1: uh.price, p2: uh.price, color: c.colors.bull, width: 1, dash: 1, text: trend < 0 ? 'CHoCH' : 'BOS', textColor: c.colors.bull });
            trend = 1; uh = null;
          }
          if (ul && b[i].close < ul.price) {
            shapes.push({ k: 'line', t1: b[ul.i].time, t2: b[i].time, p1: ul.price, p2: ul.price, color: c.colors.bear, width: 1, dash: 1, text: trend > 0 ? 'CHoCH' : 'BOS', textColor: c.colors.bear, below: true });
            trend = -1; ul = null;
          }
        }
      }
      return { shapes };
    },
  };

  /* ---------- Sessions ---------- */
  DEFS.sessions = {
    name: 'Trading Sessions', short: 'Sessions', overlay: true, shapes: true, category: 'Sessions',
    params: { asia: true, asiaUTC: '00:00-09:00', london: true, londonUTC: '07:00-16:00', newYork: true, newYorkUTC: '13:00-22:00', days: 10, showHighLow: true },
    legendParams: [],
    plots: [{ key: 'asia', title: 'Asia', color: '#FF9800' }, { key: 'london', title: 'London', color: '#2962FF' }, { key: 'ny', title: 'New York', color: '#089981' }],
    calc(b, p, c) {
      if (!b.length || c.iv >= 86400) return { shapes: [], note: 'Sessions need an intraday timeframe' };
      const defs = [['asia', 'Asia', p.asia, p.asiaUTC], ['london', 'London', p.london, p.londonUTC], ['ny', 'New York', p.newYork, p.newYorkUTC]];
      const shapes = [], last = b[b.length - 1].time;
      const firstDay = last - (last % 86400) - (Math.max(1, +p.days) - 1) * 86400;
      for (const [key, label, on, spec] of defs) {
        const r = range(spec);
        if (!on || !r) continue;
        const col = c.colors[key];
        for (let day = firstDay - 86400; day <= last; day += 86400) {
          const s = day + r[0], e = r[1] > r[0] ? day + r[1] : day + 86400 + r[1];
          if (e <= firstDay || s > last) continue;
          let hi = -Infinity, lo = Infinity, t1 = null, t2 = null;
          for (let i = b.length - 1; i >= 0; i--) {
            const t = b[i].time;
            if (t < s) break;
            if (t >= e) continue;
            hi = Math.max(hi, b[i].high); lo = Math.min(lo, b[i].low); t1 = t; if (t2 == null) t2 = t;
          }
          if (t1 == null) continue;
          shapes.push({ k: 'box', t1, t2: Math.min(t2 + c.iv, e), p1: hi, p2: lo, fill: A(col, 0.07), border: A(col, 0.55), dash: 2, text: label, textColor: col, textTop: true });
          if (p.showHighLow) {
            shapes.push({ k: 'line', t1, t2: Math.min(t2 + c.iv, e), p1: hi, p2: hi, color: A(col, 0.9), width: 1 });
            shapes.push({ k: 'line', t1, t2: Math.min(t2 + c.iv, e), p1: lo, p2: lo, color: A(col, 0.9), width: 1 });
          }
        }
      }
      return { shapes };
    },
  };

  /* ---------- Opening Range Breakout ---------- */
  DEFS.orb = {
    name: 'Opening Range Breakout (ORB)', short: 'ORB', overlay: true, shapes: true, category: 'Sessions',
    params: { sessionStartUTC: '13:30', rangeMinutes: 15, sessionEndUTC: '20:00', showBreakouts: true, days: 10 },
    legendParams: ['sessionStartUTC', 'rangeMinutes'],
    plots: [{ key: 'range', title: 'Opening range', color: '#2962FF' }, { key: 'up', title: 'Breakout up', color: '#089981' }, { key: 'down', title: 'Breakout down', color: '#F23645' }],
    calc(b, p, c) {
      const mins = Math.max(1, +p.rangeMinutes), st = hhmm(p.sessionStartUTC), en = hhmm(p.sessionEndUTC);
      if (!b.length || st == null || c.iv >= mins * 60 || c.iv >= 86400) return { shapes: [], note: `ORB needs a timeframe below ${mins}m` };
      const shapes = [], last = b[b.length - 1].time;
      const firstDay = last - (last % 86400) - (Math.max(1, +p.days) - 1) * 86400;
      let idx = b.findIndex((x) => x.time >= firstDay - 86400);
      if (idx < 0) return { shapes };
      for (let day = firstDay - 86400; day <= last; day += 86400) {
        const s = day + st, rEnd = s + mins * 60;
        const dEnd = en == null ? day + 86400 : en > st ? day + en : day + 86400 + en;
        let hi = -Infinity, lo = Infinity, any = false;
        while (idx < b.length && b[idx].time < s) idx++;
        let i = idx;
        for (; i < b.length && b[i].time < rEnd; i++) { hi = Math.max(hi, b[i].high); lo = Math.min(lo, b[i].low); any = true; }
        if (!any || day + 86400 < firstDay) continue;
        const col = c.colors.range;
        shapes.push({ k: 'box', t1: s, t2: rEnd, p1: hi, p2: lo, fill: A(col, 0.18), border: A(col, 0.8), text: 'OR', textColor: col, textTop: true });
        const lineEnd = Math.min(dEnd, last + c.iv);
        shapes.push({ k: 'line', t1: rEnd, t2: lineEnd, p1: hi, p2: hi, color: c.colors.up, width: 1, dash: 1, text: 'ORH', textColor: c.colors.up });
        shapes.push({ k: 'line', t1: rEnd, t2: lineEnd, p1: lo, p2: lo, color: c.colors.down, width: 1, dash: 1, text: 'ORL', textColor: c.colors.down, below: true });
        if (p.showBreakouts) {
          let up = false, dn = false;
          for (; i < b.length && b[i].time < dEnd; i++) {
            if (!up && b[i].close > hi) { up = true; shapes.push({ k: 'arrow', t: b[i].time, p: b[i].low, dir: 'up', color: c.colors.up }); }
            if (!dn && b[i].close < lo) { dn = true; shapes.push({ k: 'arrow', t: b[i].time, p: b[i].high, dir: 'down', color: c.colors.down }); }
            if (up && dn) break;
          }
        }
      }
      return { shapes };
    },
  };
})();
