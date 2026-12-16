/* tradingdesk — price-action / Smart Money indicators drawn as shapes (boxes, labels, lines)
 * Each returns { shapes: [...] } in time/price coordinates; the drawing layer renders them.
 *   box   {k:'box', t1, t2|null(extend right), p1, p2, fill, border, dash, text, textColor}
 *   line  {k:'line', t1, t2|null, p1, p2, color, width, dash, text, textColor}
 *   label {k:'label', t, p, text, color, textColor, pos:'above'|'below'}
 *   arrow {k:'arrow', t, p, dir:'up'|'down', color}
 *   candle {k:'candle', t, high, low, color, fill, dash}  — outline around one bar
 *   any shape may carry signal {id, at, name, text} — a confirmed event that can raise an alert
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

  /* ---------- Order blocks, breakers and gaps ---------- */
  const thresholds = { All: 0, Balanced: 60, 'High Quality': 75, Strict: 85 };
  const intersects = (a, b) => a.bot <= b.top && b.bot <= a.top;
  const touched = (z, bar) => bar.low <= z.top && bar.high >= z.bot;
  const edge = (z) => z.dir > 0 ? z.bot : z.top;

  // Use only completed 4x intervals. Compare successive confirmed swing highs and lows.
  function higherTrend(b, iv) {
    const groups = [], index = [];
    for (const bar of b) {
      const time = Math.floor(bar.time / (4 * iv));
      let g = groups.at(-1);
      if (!g || g.time !== time) {
        g = { time, high: bar.high, low: bar.low };
        groups.push(g);
      }
      g.high = Math.max(g.high, bar.high);
      g.low = Math.min(g.low, bar.low);
      index.push(groups.length - 2);
    }
    const swings = pivots(groups, 2), last = {}, direction = {};
    let j = 0;
    return index.map(i => {
      while (j < swings.length && swings[j].i + 2 <= i) {
        const { type, price } = swings[j++];
        direction[type] = Math.sign(price - last[type]);
        last[type] = price;
      }
      return direction.H === direction.L ? direction.H || 0 : 0;
    });
  }

  function priorAtr(b) {
    const tr = [];
    let sum = 0;
    return b.map((bar, i) => {
      const prev = b[i - 1]?.close ?? bar.open;
      const atr = i >= 14 ? sum / 14 : Infinity;
      tr.push(Math.max(bar.high, prev) - Math.min(bar.low, prev));
      sum += tr[i] - (tr[i - 14] || 0);
      return atr;
    });
  }

  function zoneContext(b, len, iv) {
    const swings = pivots(b, len), trend = higherTrend(b, iv), ranges = priorAtr(b);
    const levels = {}, broken = new Set();
    let j = 0;
    return b.map((bar, i) => {
      const atr = ranges[i];
      while (j < swings.length && swings[j].i + len <= i) {
        const q = swings[j++];
        levels[q.type] = q;
      }
      const { H, L } = levels;
      const pivot = bar.close > H?.price ? H : bar.close < L?.price ? L : null;
      const bos = pivot && !broken.has(pivot) ? (pivot === H ? 1 : -1) : 0;
      if (bos) broken.add(pivot);
      const gap = i < 2 ? 0 : bar.low > b[i-2].high ? 1 : bar.high < b[i-2].low ? -1 : 0;
      return { atr, trend: trend[i], bos, pivot, gap, mid: (H?.price + L?.price) / 2,
        bullSweep: bar.low < L?.price && bar.close > L?.price,
        bearSweep: bar.high > H?.price && bar.close < H?.price };
    });
  }

  function qualifyZones(b, p, iv, kind) {
    const len = Math.max(2, Math.floor(p.swingLength));
    const ctx = zoneContext(b, len, iv), blocks = [], gaps = [], breakers = [];
    const impulse = (i, d) => {
      const bar = b[i], body = d * (bar.close - bar.open);
      return body >= p.minBodyAtr * ctx[i].atr && body >= 0.6 * (bar.high - bar.low);
    };
    function score(z, strong, structure, confluence, before, type = 'ob') {
      const { dir, at } = z, c = ctx[at];
      let sweep = false;
      for (let j = Math.max(0, before - 10); j <= before; j++)
        if (dir > 0 ? ctx[j].bullSweep : ctx[j].bearSweep) sweep = true;
      const aligned = c.trend === dir;
      const location = dir * (c.mid - (z.top + z.bot) / 2) > 0;
      z.score = 10 + 20 * strong + 20 * structure + 15 * confluence + 15 * sweep + 10 * aligned + 10 * location;
      // Breakers already require a qualified parent, decisive failure and structure shift.
      if (type === 'bb') z.score = 55 + 20 * strong + 10 * sweep + 10 * aligned + 5 * location;
      if (type === 'fvg') {
        const wide = z.top - z.bot >= 0.35 * c.atr;
        z.score = 10 + 20 * strong + 20 * structure + 15 * confluence + 15 * wide + 10 * sweep + 10 * aligned;
      }
      z.allowed = (!p.requireDisplacement || strong) && (!p.requireLiquiditySweep || sweep) &&
        (!p.requireHigherTimeframe || aligned);
    }

    for (let i = 2; i < b.length; i++) {
      const c = ctx[i], d = c.bos;
      if (d && Number.isFinite(c.atr)) {
        // Last opposite candle at the origin of the leg, never an arbitrary fallback.
        let k = i - 1;
        while (k >= c.pivot.i && d * (b[k].close - b[k].open) >= 0) k--;
        if (k >= c.pivot.i) {
          const z = { dir: d, at: i, origin: k, top: b[k].high, bot: b[k].low };
          let strong = false, imbalance = false;
          for (let j = k + 1; j <= i; j++) {
            strong ||= impulse(j, d);
            imbalance ||= ctx[j].gap === d && j > k + 1 &&
              Math.abs((d > 0 ? b[j].low - b[j-2].high : b[j-2].low - b[j].high)) >= p.minGapAtr * ctx[j].atr;
          }
          score(z, strong, true, imbalance, k);
          if (d * (b[i].close - (d > 0 ? z.top : z.bot)) > 0) blocks.push(z);
        }
      }
      if (kind !== 'fvg' || !c.gap) continue;
      const dir = c.gap;
      const z = { dir, at: i, origin: i - 1, top: dir > 0 ? b[i].low : b[i-2].low,
        bot: dir > 0 ? b[i-2].high : b[i].high };
      const size = z.top - z.bot;
      if (size < p.minGapAtr * c.atr || size * 100 < p.minSizePct * b[i].close) continue;
      const structure = [c, ctx[i-1], ctx[i-2]].some(x => x.bos === dir);
      const overlap = blocks.some(o => o.dir === dir && o.score >= 75 && intersects(o, z) &&
        !b.slice(o.at + 1, i + 1).some(bar => dir * (bar.close - edge(o)) < 0));
      score(z, impulse(i - 1, dir), structure, overlap, i - 2, 'fvg');
      gaps.push(z);
    }

    function lifecycle(z, gap) {
      for (let j = z.at + 1; j < b.length; j++) {
        const bar = b[j];
        if (touched(z, bar)) z.first ??= j;
        if (gap ? (z.dir > 0 ? bar.low <= z.bot : bar.high >= z.top) : z.dir * (bar.close - edge(z)) < 0) {
          z.end = j;
          break;
        }
      }
    }
    if (kind === 'fvg') {
      for (const z of gaps) lifecycle(z, true);
      return gaps;
    }
    for (const o of blocks) {
      lifecycle(o, false);
      if (kind !== 'bb' || o.score < 75 || o.end == null) continue;
      const i = o.end, dir = -o.dir;
      if (dir * (b[i].close - edge(o)) < 0.15 * ctx[i].atr) continue;
      // Accept a shift up to three bars before or five bars after failure.
      // A retest before confirmation cancels the setup.
      const start = Math.max(o.at + 1, i - 3);
      let at = i;
      if (!ctx.slice(start, i + 1).some(c => c.bos === dir)) {
        while (++at < b.length && at <= i + 5) {
          if (touched(o, b[at]) || dir * (b[at].close - edge(o)) <= 0) break;
          if (ctx[at].bos === dir) break;
        }
        if (at >= b.length || at > i + 5 || touched(o, b[at]) ||
            dir * (b[at].close - edge(o)) <= 0 || ctx[at].bos !== dir) continue;
      }
      const z = { dir, at, origin: o.origin, top: o.top, bot: o.bot };
      const strong = impulse(i, dir) || (i > start && impulse(i - 1, dir)) || impulse(at, dir);
      score(z, strong, true, true, i - 1, 'bb');
      lifecycle(z, false);
      breakers.push(z);
    }
    return kind === 'bb' ? breakers : blocks;
  }

  function rankedZones(b, p, c, kind) {
    const candidates = qualifyZones(b, p, c.iv || 60, kind);
    const history = kind === 'ob' ? p.showBroken : kind === 'bb' ? p.showInvalidated : !p.hideFilled;
    const ranked = candidates.filter(z => {
      if (!z.allowed || (!history && z.end != null)) return false;
      if (kind === 'fvg' && !(z.dir > 0 ? p.showBullish : p.showBearish)) return false;
      if (z.first != null) {
        if (p.freshOnly) return false;
        z.score -= 10;
        const mid = (z.top + z.bot) / 2;
        const mitigated = b.slice(z.first, (z.end ?? b.length - 1) + 1)
          .some(bar => z.dir > 0 ? bar.low <= mid : bar.high >= mid);
        if (mitigated && p.hideMitigated) return false;
        if (mitigated) z.score -= 10;
      }
      return z.score >= thresholds[p.mode];
    }).sort((a, b) => (a.end != null) - (b.end != null) || b.score - a.score || b.at - a.at);
    const selected = [];
    for (const z of ranked) {
      const same = selected.filter(x => x.dir === z.dir);
      if (same.length >= Math.floor(z.dir > 0 ? p.maxBullish : p.maxBearish)) continue;
      if (p.removeOverlaps && same.some(x => Math.min(z.top, x.top) - Math.max(z.bot, x.bot) >=
          0.6 * Math.min(z.top - z.bot, x.top - x.bot))) continue;
      selected.push(z);
    }
    return { shapes: selected.map(z => {
      const bull = z.dir > 0, col = bull ? c.colors.bull : c.colors.bear;
      const label = kind === 'fvg' ? 'FVG' : (bull ? 'Bull ' : 'Bear ') + kind.toUpperCase();
      const end = z.end ?? (kind === 'fvg' && !p.extendUntilFilled ? Math.min(b.length - 1, z.at + 11) : null);
      // Draw back to the source candle only after confirmation. Touches start on the next bar.
      return { k: 'box', t1: b[z.origin].time, t2: end == null ? null : b[end].time, p1: z.top, p2: z.bot,
        fill: A(col, z.end == null ? 0.18 : 0.07), border: A(col, 0.7), dash: kind === 'bb' ? 1 : 0,
        text: label + (p.showScore ? ' · ' + z.score + '/100' : ''), textColor: col,
        zone: { id: kind + ':' + b[z.origin].time + ':' + z.dir, name: label, dir: z.dir, score: z.score,
          top: z.top, bot: z.bot, active: z.end == null, from: z.at + 1, fresh: z.first == null } };
    }) };
  }

  // Keep the original algorithms for All mode and historical comparisons.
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
      const pick = (dir, max) => max <= 0 ? [] : obs.filter((o) => o.dir === dir).slice(-Math.max(0, +max));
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
      const pick = (dir, max) => max <= 0 ? [] : bb.filter((o) => o.bdir === dir).slice(-Math.max(0, +max));
      return {
        shapes: [...pick(1, p.maxBullish), ...pick(-1, p.maxBearish)].map((o) => {
          const col = o.bdir > 0 ? c.colors.bull : c.colors.bear;
          return { k: 'box', t1: b[o.i0].time, t2: o.bbEnd != null ? b[o.bbEnd].time : null, p1: o.top, p2: o.bot, fill: A(col, o.bbEnd != null ? 0.06 : 0.16), border: A(col, 0.75), dash: 1, text: o.bdir > 0 ? 'Bull BB' : 'Bear BB', textColor: col,
            zone: { id: `bb:${b[o.i0].time}:${o.bdir}`, name: `${o.bdir > 0 ? 'bullish' : 'bearish'} breaker block`, top: o.top, bot: o.bot, active: o.bbEnd == null, from: o.broken + 1 } };
        }),
      };
    },
  };

  for (const [key, kind] of [['orderblocks', 'ob'], ['breakers', 'bb'], ['fvg', 'fvg']]) {
    const def = DEFS[key], legacy = def.calc, original = def.params;
    const max = kind === 'bb' ? 1 : 2;
    def.paramOptions = { mode: Object.keys(thresholds) };
    const limits = kind === 'fvg' ? {} : { allMaxBullish: original.maxBullish, allMaxBearish: original.maxBearish };
    def.params = { mode: 'High Quality', swingLength: 10, ...original, ...limits, maxBullish: max, maxBearish: max,
      minBodyAtr: 0.8, minGapAtr: 0.15, requireDisplacement: true, requireLiquiditySweep: false,
      requireHigherTimeframe: false, freshOnly: false, hideMitigated: true, removeOverlaps: true, showScore: false };
    def.legendParams = ['mode'];
    def.normalize = saved => {
      const p = { ...def.params, ...saved };
      if (!Object.hasOwn(thresholds, p.mode)) p.mode = 'High Quality';
      for (const k of ['maxBullish', 'maxBearish']) {
        if (saved?.mode == null && kind !== 'fvg' && saved?.[k] != null) {
          p[k === 'maxBullish' ? 'allMaxBullish' : 'allMaxBearish'] = saved[k];
          if (saved[k] === original[k]) p[k] = max;
        }
      }
      return p;
    };
    def.calc = (bars, saved, c) => {
      const p = def.normalize(saved);
      const n = Math.max(0, bars.length - (c.live ? 1 : 0));
      if (p.mode === 'All') return legacy(bars.slice(0, n), { ...p, swingLength: Math.floor(p.swingLength),
        maxBullish: p.allMaxBullish, maxBearish: p.allMaxBearish }, c);
      const offset = Math.max(0, n - LOOKBACK);
      const result = rankedZones(bars.slice(offset, n), p, c, kind);
      for (const s of result.shapes) s.zone.from += offset;
      return result;
    };
  }

  /* ---------- Horizontal support and resistance ---------- */
  function horizontalLevels(b, swings, atr, p, dir) {
    const last = b.length - 1, len = p.swingLength;
    const required = p.mode === 'Strict' ? 3 : p.mode === 'Balanced' ? 1 : 2;
    const minMove = required === 3 ? 1.5 : required === 2 ? 1.25 : 1;
    const points = [];
    for (const q of swings) {
      if (q.type !== (dir > 0 ? 'L' : 'H') || q.i < 14 || atr[q.i] <= 0) continue;
      let move = 0;
      for (let i = q.i + 1; i <= q.i + len; i++)
        move = Math.max(move, dir * (b[i].close - q.price) / atr[q.i]);
      if (move >= minMove) points.push({ ...q, move });
    }

    const candidates = [];
    for (let k = 0; k <= points.length - required; k++) {
      const anchor = points[k], price = anchor.price;
      // Freeze the band at the first swing. Later volatility cannot move it.
      const radius = p.zoneWidthAtr * atr[anchor.i] / 2;
      const distance = dir * (b[last].close - price) / atr[last];
      if (distance < 0 || distance > p.maxDistanceAtr) continue;
      let touches = 1, recent = anchor.i, strength = anchor.move;
      let confirmed = required === 1 ? anchor.i + len : null;
      for (let j = k + 1; j < points.length; j++) {
        const q = points[j];
        if (q.i - recent < 2 * len || Math.abs(q.price - price) > radius) continue;
        recent = q.i;
        strength += q.move;
        if (++touches === required) confirmed = recent + len;
      }
      if (confirmed == null || last - recent > p.maxAgeBars) continue;
      let broken = false;
      for (let i = anchor.i + 1; i <= last; i++) {
        if (dir * (b[i].close - price) < -radius) { broken = true; break; }
      }
      if (broken) continue;
      const rank = Math.min(4, touches) + Math.min(3, strength / touches) / 2
        - (last - recent) / p.maxAgeBars - distance / p.maxDistanceAtr;
      candidates.push({ price, radius, touches, confirmed, rank, start: anchor.i, dir });
    }
    return candidates;
  }

  DEFS.supportResistance = {
    name: 'Support & Resistance', short: 'S/R', overlay: true, shapes: true, category: 'Trend',
    params: { mode: 'High Quality', swingLength: 4, lookback: 400, zoneWidthAtr: 0.5,
      maxAgeBars: 160, maxDistanceAtr: 8, maxPerSide: 2, showSupport: true, showResistance: true,
      showZones: true, showLabels: true, alertOnTouch: false },
    paramOptions: { mode: ['Balanced', 'High Quality', 'Strict'] },
    legendParams: ['mode'],
    plots: [{ key: 'support', title: 'Support', color: '#089981' },
      { key: 'resistance', title: 'Resistance', color: '#E04F5F' }],
    calc(bars, p, c) {
      const n = bars.length - (c.live ? 1 : 0);
      const offset = Math.max(0, n - Math.min(LOOKBACK, Math.floor(p.lookback)) - 14);
      const shapes = [], selected = [];
      p = { ...p, swingLength: Math.max(2, Math.floor(p.swingLength)) };
      if (n - offset <= 14 + p.swingLength) return { shapes };
      const b = bars.slice(offset, n), atr = priorAtr(b);
      if (atr.at(-1) <= 0) return { shapes };
      const swings = pivots(b, p.swingLength);
      const levels = [
        ...(p.showSupport ? horizontalLevels(b, swings, atr, p, 1) : []),
        ...(p.showResistance ? horizontalLevels(b, swings, atr, p, -1) : []),
      ];
      for (const z of levels.sort((a, b) => b.rank - a.rank || b.start - a.start)) {
        const { price, radius, touches, start, confirmed, dir } = z;
        if (selected.filter(x => x.dir === dir).length >= Math.floor(p.maxPerSide)) continue;
        // Leave at least half the narrower band's width between nearby levels.
        if (selected.some(x => Math.abs(x.price - price) <= x.radius + radius + Math.min(x.radius, radius))) continue;
        selected.push(z);
        const name = dir > 0 ? 'Support' : 'Resistance';
        const color = dir > 0 ? c.colors.support : c.colors.resistance;
        const top = price + radius, bot = price - radius, t1 = b[start].time;
        if (p.showZones) shapes.push({ k: 'box', t1, t2: null, p1: top, p2: bot, fill: A(color, 0.10) });
        shapes.push({ k: 'line', t1, t2: null, p1: price, p2: price, color, width: 1.5, below: dir > 0,
          text: p.showLabels ? name + ' · ' + touches + (touches === 1 ? ' test' : ' tests') : '',
          zone: { id: 'sr:' + t1 + ':' + dir, name, dir, top, bot, active: true, from: offset + confirmed + 1 } });
      }
      return { shapes, note: selected.length ? '' : 'No qualifying levels' };
    },
  };

  /* ---------- Automatic trendlines ---------- */
  function latestTrendline(b, swings, atr, len, p, dir) {
    const last = b.length - 1, support = dir > 0;
    const strict = p.mode === 'Strict', balanced = p.mode === 'Balanced';
    const reaction = balanced ? 0.5 : strict ? 1.25 : 1;
    const points = swings.filter(q => {
      if (q.type !== (support ? 'L' : 'H') || !Number.isFinite(atr[q.i]) || atr[q.i] <= 0) return false;
      // Require a move away from the wick during its confirmation window.
      for (let i = q.i + 1; i <= q.i + len; i++)
        if (dir * (b[i].close - q.price) >= reaction * atr[q.i]) return true;
      return false;
    }).slice(-40);

    // Newest qualifying second anchor wins. Prefer more supporting touches
    // for that anchor, then the more recent first anchor.
    for (let j = points.length - 1; j > 0; j--) {
      const end = points[j];
      if (last - end.i > p.maxAgeBars) break;
      let best = null;
      for (let k = j - 1; k >= 0; k--) {
        const start = points[k], span = end.i - start.i;
        if (span < 2 * len || dir * (end.price - start.price) < 0.25 * atr[end.i]) continue;
        const slope = (end.price - start.price) / span;
        const price = i => start.price + slope * (i - start.i);
        const distance = dir * (b[last].close - price(last));
        if (distance < -p.breakBufferAtr * atr[last] || distance > p.maxDistanceAtr * atr[last]) continue;
        let broken = false;
        for (let i = start.i + 1; i <= last; i++) {
          const wick = support ? b[i].low : b[i].high;
          if (dir * (b[i].close - price(i)) < -p.breakBufferAtr * atr[i] ||
              dir * (wick - price(i)) < -(balanced ? 1 : 0.5) * atr[i]) {
            broken = true;
            break;
          }
        }
        if (broken) continue;
        let touches = 2;
        for (let m = k + 1; m < j; m++) {
          const q = points[m];
          if (Math.abs(q.price - price(q.i)) <= 0.2 * atr[q.i]) touches++;
        }
        if ((strict && touches < 3) || (best && best.touches >= touches)) continue;
        best = { start, price, touches };
      }
      if (best) return best;
    }
    return null;
  }

  DEFS.trendlines = {
    name: 'Auto Trendlines', short: 'Trendlines', overlay: true, shapes: true, category: 'Trend',
    params: { mode: 'High Quality', swingLength: 5, lookback: 250, maxAgeBars: 60, maxDistanceAtr: 6,
      breakBufferAtr: 0.1, showSupport: true, showResistance: true, extendRight: true, projectionBars: 12, showTouches: false },
    paramOptions: { mode: ['Balanced', 'High Quality', 'Strict'] },
    legendParams: ['mode'],
    plots: [{ key: 'support', title: 'Rising support', color: '#089981' },
      { key: 'resistance', title: 'Falling resistance', color: '#F23645' }],
    calc(bars, p, c) {
      const n = bars.length - (c.live ? 1 : 0), len = Math.max(2, Math.floor(p.swingLength));
      if (n < 14 + 3 * len) return { shapes: [] };
      const b = bars.slice(Math.max(0, n - Math.min(LOOKBACK, Math.floor(p.lookback)) - 14), n);
      const atr = priorAtr(b), swings = pivots(b, len), shapes = [];
      for (const dir of [1, -1]) {
        if (!(dir > 0 ? p.showSupport : p.showResistance)) continue;
        const line = latestTrendline(b, swings, atr, len, p, dir);
        if (!line) continue;
        const { start, price, touches } = line;
        const extra = p.extendRight ? Math.min(200, Math.floor(p.projectionBars)) : 0;
        // Use bar indices for slope so weekends and market closures add no drift.
        shapes.push({ k: 'line', t1: b[start.i].time, p1: start.price,
          t2: bars.at(-1).time + extra * c.iv, p2: price(b.length - 1 + (c.live ? 1 : 0) + extra),
          color: dir > 0 ? c.colors.support : c.colors.resistance, width: 2,
          text: p.showTouches ? touches + ' touches' : '', alongLine: true, below: dir > 0 });
      }
      return { shapes, note: shapes.length ? '' : 'No qualifying lines' };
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
  /* ---------- Independent confirmation indicators ---------- */
  function confirmation(name, short, params, detect) {
    return {
      name, short, category: 'Smart Money', overlay: true, shapes: true,
      params: { ...params, showBullish: true, showBearish: true, maxShown: 4, alertOnSignal: false },
      legendParams: [],
      plots: [{ key: 'bull', title: 'Bullish', color: '#089981' }, { key: 'bear', title: 'Bearish', color: '#E34C60' }],
      calc(bars, p, c) {
        const n = Math.max(0, bars.length - (c.live ? 1 : 0));
        const offset = Math.max(0, n - LOOKBACK), b = bars.slice(offset, n);
        const events = [], shapes = [];
        const note = detect(b, p, c, events);
        const visible = events.filter(e => e.dir > 0 ? p.showBullish : p.showBearish);
        for (const e of visible.sort((a, b) => a.at - b.at).slice(-Math.max(1, Math.floor(p.maxShown)))) {
          const bull = e.dir > 0, color = bull ? c.colors.bull : c.colors.bear;
          const start = b[e.start].time, time = b[e.at].time;
          const label = short + (bull ? ' ↑' : ' ↓');
          const signal = { id: [short, c.peerSymbol || '', start, time, e.dir].join(':'), at: offset + e.at,
            name: (bull ? 'Bullish ' : 'Bearish ') + short, text: e.description };
          if (e.box) {
            shapes.push({ k: 'box', t1: start, t2: e.end == null ? null : b[e.end].time,
              p1: e.top, p2: e.bot, fill: A(color, e.end == null ? 0.14 : 0.05), border: A(color, 0.7),
              text: label, textColor: color, signal });
          } else {
            shapes.push({ k: 'line', t1: start, t2: b[e.to ?? e.at].time, p1: e.price, p2: e.last ?? e.price,
              color, width: 1.5, dash: e.last == null ? 2 : 0, text: label, below: bull, alongLine: true, signal });
          }
        }
        return { shapes, note };
      },
    };
  }

  DEFS.cisd = confirmation('Change in State of Delivery (CISD)', 'CISD',
    { minRun: 2, maxWaitBars: 6, requireSweep: false, sweepLookback: 10 }, (b, p, c, out) => {
      // Keep the opening price of the first candle of each directional run.
      const pending = new Map();
      let start = 0, run = 0;
      for (let i = 0; i < b.length; i++) {
        const bar = b[i], direction = Math.sign(bar.close - bar.open);
        if (direction !== run) {
          if (run && i - start >= p.minRun) {
            const left = Math.max(0, start - Math.floor(p.sweepLookback));
            const edge = x => run > 0 ? x.high : -x.low;
            const prior = Math.max(...b.slice(left, start).map(edge));
            const tip = Math.max(...b.slice(start, i).map(edge));
            if (!p.requireSweep || (start > left && tip > prior)) {
              pending.set(-run, { start, price: b[start].open, tip, end: i - 1 });
            }
          }
          start = i;
          run = direction;
        }
        for (const [dir, q] of pending) {
          if (i - q.end > p.maxWaitBars) { pending.delete(dir); continue; }
          if (dir * (bar.close - q.price) > 0) {
            out.push({ dir, start: q.start, price: q.price, at: i,
              description: 'Closed through the opening price of the opposing run at ' + q.price });
            pending.delete(dir);
          } else if ((dir > 0 ? -bar.low : bar.high) > q.tip) pending.delete(dir);
        }
      }
    });

  DEFS.ifvg = confirmation('Inversion Fair Value Gap (IFVG)', 'IFVG',
    { minGapAtr: 0.15, minBodyAtr: 0.5, maxAgeBars: 80, showInvalidated: false }, (b, p, c, out) => {
      const atr = priorAtr(b);
      for (let i = 14; i < b.length; i++) {
        const a = b[i - 2], z = b[i];
        const dir = z.high < a.low ? 1 : z.low > a.high ? -1 : 0;
        if (!dir) continue;
        const top = dir > 0 ? a.low : z.low, bot = dir > 0 ? z.high : a.high;
        if (top - bot < p.minGapAtr * atr[i]) continue;
        const level = dir > 0 ? top : bot;
        for (let j = i + 1; j < b.length && j - i <= p.maxAgeBars; j++) {
          if (dir * (b[j].close - level) <= 0) continue;
          // Only the first close through the far edge can invert this gap.
          if (dir * (b[j].close - b[j].open) < p.minBodyAtr * atr[j]) break;
          let end = null;
          for (let k = j + 1; k < b.length; k++) {
            if (dir > 0 ? b[k].close < bot : b[k].close > top) { end = k; break; }
          }
          if (end == null || p.showInvalidated) out.push({ box: true, start: i - 1, top, bot, dir, at: j, end,
            description: 'Gap inverted on a close through ' + level });
          break;
        }
      }
    });

  DEFS.mss = confirmation('Market Structure Shift (MSS) with Displacement', 'MSS',
    { swingLength: 4, minBodyAtr: 0.8, minBodyPct: 60, breakBufferAtr: 0.1 }, (b, p, c, out) => {
      const len = Math.max(2, Math.floor(p.swingLength)), swings = pivots(b, len), atr = priorAtr(b);
      const levels = {}, change = {};
      let next = 0, bias = 0;
      for (let i = 0; i < b.length; i++) {
        while (next < swings.length && swings[next].i + len <= i) {
          const q = swings[next++];
          if (levels[q.type]) change[q.type] = Math.sign(q.price - levels[q.type].price);
          levels[q.type] = q;
          if (change.H && change.H === change.L) bias = change.H;
        }
        const bar = b[i];
        for (const dir of [1, -1]) {
          const q = levels[dir > 0 ? 'H' : 'L'];
          if (!q || q.broken || dir * (bar.close - q.price) <= 0) continue;
          q.broken = true;
          const body = dir * (bar.close - bar.open);
          if (bias === -dir && body >= p.minBodyAtr * atr[i] &&
              body * 100 >= p.minBodyPct * (bar.high - bar.low) &&
              dir * (bar.close - q.price) >= p.breakBufferAtr * atr[i]) {
            out.push({ dir, start: q.i, at: i, price: q.price,
              description: 'Displacement closed through swing ' + q.price });
          }
          bias = dir;
        }
      }
    });

  DEFS.smt = confirmation('SMT Divergence', 'SMT',
    { comparisonSymbol: 'Auto', swingLength: 4, maxSpanBars: 80 }, (b, p, c, out) => {
      if (!c.peerBars) return c.peerNote || 'Waiting for comparison';
      const len = Math.max(2, Math.floor(p.swingLength));
      const byTime = new Map(c.peerBars.map(x => [x.time, x]));
      const peer = b.map(x => byTime.get(x.time));
      const previous = {};
      let matched = 0;
      for (const q of pivots(b, len)) {
        // Compare extrema in matching windows, allowing the two swing times to differ slightly.
        const window = peer.slice(q.i - len, q.i + len + 1);
        if (window.some(x => !x)) { delete previous[q.type]; continue; }
        matched++;
        const high = q.type === 'H', dir = high ? -1 : 1;
        const price = high ? Math.max(...window.map(x => x.high)) : Math.min(...window.map(x => x.low));
        const prev = previous[q.type];
        previous[q.type] = { ...q, peer: price };
        if (!prev || q.i - prev.i > p.maxSpanBars || q.i - prev.i <= 2 * len) continue;
        if (peer.slice(prev.i, q.i).some(x => !x)) continue;
        if ((q.price - prev.price) * (price - prev.peer) < 0) {
          out.push({ dir, start: prev.i, to: q.i, at: q.i + len, price: prev.price, last: q.price,
            description: 'Diverging swing ' + (high ? 'highs' : 'lows') + ' versus ' + c.peerSymbol });
        }
      }
      return c.peerSymbol + (matched ? '' : ' · No matching swings');
    });

  /* ---------- Engineered liquidity: repeated swing extremes ---------- */
  function nearestPool(b, swings, atr, p, dir) {
    // Work in signed prices so both sides use the same outward break rule.
    const extreme = bar => dir > 0 ? bar.high : -bar.low;
    const inside = bar => dir > 0 ? bar.low : -bar.high;
    const last = b.length - 1, len = p.swingLength;
    const balanced = p.mode === 'Balanced', strict = p.mode === 'Strict';
    const required = strict ? 3 : 2;
    const minMove = balanced ? 0.5 : strict ? 1.25 : 1;
    const candidates = [];
    const points = swings.filter(q => q.type === (dir > 0 ? 'H' : 'L') && q.i >= 14 && atr[q.i] > 0);
    for (let k = 0; k < points.length - 1; k++) {
      const start = points[k].i;
      const tolerance = atr[start] * p.toleranceAtr;
      let outer = extreme(b[start]), inner = outer, prev = start, count = 1;
      let formed = null, approaching = false, highestTip = outer;
      let pullback = Infinity, j = k + 1;
      for (let i = start + 1; i <= last; i++) {
        const tip = extreme(b[i]);
        if (formed != null && tip > outer) { formed = null; break; }
        highestTip = Math.max(highestTip, tip);
        if (formed == null && (tip > inner + tolerance || dir * b[i].close > outer)) break;
        if (points[j]?.i === i) {
          j++;
          if (i - prev >= 2 * len && Math.max(outer, tip) - Math.min(inner, tip) <= tolerance &&
              Math.min(inner, tip) - pullback >= minMove * atr[i]) {
            inner = Math.min(inner, tip);
            outer = Math.max(outer, tip);
            prev = i;
            count++;
            pullback = Infinity;
          }
        }
        if (formed == null && count >= required && i === prev + len) {
          // Confirm only after a retreat from the last test. No unfinished candles.
          if (highestTip > outer || outer - dir * b[i].close < minMove * atr[i]) break;
          formed = i;
        }
        // Wait for a return toward the pool after the rejection. Keep it visible once armed.
        if (formed != null && i > formed && outer - dir * b[i].close <= 2 * atr[i] &&
            dir * (b[i].close - b[i - len].close) > 0) approaching = true;
        if (i > prev) pullback = Math.min(pullback, inside(b[i]));
      }
      if (formed == null || (!balanced && !approaching) || last - prev > p.maxAgeBars) continue;
      const distance = (outer - dir * b[last].close) / atr[last];
      if (distance <= 0 || distance > p.maxDistanceAtr) continue;
      candidates.push({ start, count, formed, distance, level: dir * outer, inner: dir * inner });
    }
    return candidates.sort((a, b) => a.distance - b.distance || b.count - a.count || a.start - b.start)[0];
  }

  function activePools(bars, n, p) {
    const offset = Math.max(0, n - Math.min(LOOKBACK, Math.floor(p.lookback)) - 14);
    const result = [];
    if (n - offset < 15 + 3 * p.swingLength) return result;
    const b = bars.slice(offset, n), atr = priorAtr(b), swings = pivots(b, p.swingLength);
    for (const dir of [1, -1]) {
      if (!(dir > 0 ? p.showBuySide : p.showSellSide)) continue;
      const pool = nearestPool(b, swings, atr, p, dir);
      if (pool) result.push({ ...pool, dir, start: pool.start + offset, formed: pool.formed + offset });
    }
    return result;
  }

  DEFS.engineeredLiquidity = {
    name: 'Engineered Liquidity', short: 'Liquidity', overlay: true, shapes: true, category: 'Smart Money',
    params: { mode: 'High Quality', swingLength: 4, lookback: 240, toleranceAtr: 0.2,
      maxAgeBars: 80, maxDistanceAtr: 5, showBuySide: true, showSellSide: true,
      showTouches: true, showSweeps: true, sweepMemoryBars: 12, alertOnSweep: false },
    paramOptions: { mode: ['Balanced', 'High Quality', 'Strict'] },
    legendParams: ['mode'],
    plots: [{ key: 'buy', title: 'Buy-side liquidity', color: '#D97706' },
      { key: 'sell', title: 'Sell-side liquidity', color: '#00897B' }],
    calc(bars, p, c) {
      const n = bars.length - (c.live ? 1 : 0);
      p = { ...p, swingLength: Math.max(2, Math.floor(p.swingLength)) };
      const shapes = [];
      for (const pool of activePools(bars, n, p)) {
        const { dir, start, count, level, formed } = pool;
        const tag = dir > 0 ? 'BSL' : 'SSL';
        shapes.push({ k: 'line', t1: bars[start].time, t2: null, p1: level, p2: level, below: dir < 0,
          dash: 2, width: 1.5, color: dir > 0 ? c.colors.buy : c.colors.sell,
          text: tag + (p.showTouches ? ' · ' + count : ''),
          pool: { side: tag, level, count, confirmed: bars[formed].time } });
      }
      // Only mark sweeps of a pool actually visible before the sweep candle opened.
      const shown = new Set();
      const memory = p.showSweeps ? Math.min(80, Math.floor(p.sweepMemoryBars)) : p.alertOnSweep ? 1 : 0;
      for (let i = n - 1; i >= Math.max(0, n - memory) && shown.size < 2; i--) {
        const bar = bars[i];
        for (const { dir, level, inner, start } of activePools(bars, i, p)) {
          const buy = dir > 0, tag = buy ? 'BSL' : 'SSL';
          if (shown.has(tag) || (buy ? bar.high <= level : bar.low >= level) ||
              dir * (bar.close - inner) >= 0 || dir * (bar.open - level) > 0) continue;
          shown.add(tag);
          const signal = { id: 'el:' + tag + ':' + bar.time, at: i,
            name: tag + ' sweep', text: 'Swept ' + level + ' and closed back at ' + bar.close };
          if (!p.showSweeps) { shapes.push({ k: 'signal', signal }); continue; }
          const color = buy ? c.colors.buy : c.colors.sell;
          shapes.push({ k: 'line', t1: bars[start].time, t2: bar.time, p1: level, p2: level,
            dash: 2, color: A(color, 0.55) });
          shapes.push({ k: 'label', t: bar.time, p: buy ? bar.high : bar.low, color,
            pos: buy ? 'above' : 'below', text: tag + ' swept', signal });
        }
      }
      return { shapes, note: shapes.some(s => s.pool) ? '' : 'No active pools' };
    },
  };

  /* ---------- Liquidity sweeps: a wick takes a level, the candle closes back ---------- */
  DEFS.sweep = {
    name: 'Liquidity Sweep', short: 'Sweep', overlay: true, shapes: true, category: 'Smart Money',
    params: { mode: 'Swing high/low', swingLength: 5, showLevels: true, maxShown: 20, alertOnSweep: false },
    paramOptions: { mode: ['Swing high/low', 'Previous candle'] },
    legendParams: ['mode'],
    plots: [{ key: 'bull', title: 'Sell-side sweep (bullish)', color: '#089981' }, { key: 'bear', title: 'Buy-side sweep (bearish)', color: '#F23645' }],
    calc(b, p, c) {
      const n = b.length, start = Math.max(1, n - LOOKBACK), out = [];
      if (p.mode === 'Previous candle') {
        for (let i = start; i < n; i++) {
          const q = b[i - 1], x = b[i];
          if (x.high > q.high && x.close < q.high) out.push({ dir: -1, i, level: q.high, from: i - 1 });
          if (x.low < q.low && x.close > q.low) out.push({ dir: 1, i, level: q.low, from: i - 1 });
        }
      } else {
        const len = Math.max(1, +p.swingLength);
        const piv = pivots(b, len).filter((q) => q.i >= start - 300);
        let highs = [], lows = [], pi = 0;
        for (let i = start; i < n; i++) {
          while (pi < piv.length && piv[pi].i + len <= i) { const q = piv[pi++]; (q.type === 'H' ? highs : lows).push(q); }
          const x = b[i];
          let hit = null;
          highs = highs.filter((q) => { if (x.high <= q.price) return true; if (x.close < q.price && (!hit || q.price > hit.price)) hit = q; return false; });
          if (hit) out.push({ dir: -1, i, level: hit.price, from: hit.i });
          hit = null;
          lows = lows.filter((q) => { if (x.low >= q.price) return true; if (x.close > q.price && (!hit || q.price < hit.price)) hit = q; return false; });
          if (hit) out.push({ dir: 1, i, level: hit.price, from: hit.i });
          if (highs.length > 40) highs = highs.slice(-40);
          if (lows.length > 40) lows = lows.slice(-40);
        }
      }
      const shapes = [];
      for (const w of out.slice(-Math.max(1, +p.maxShown))) {
        const col = w.dir > 0 ? c.colors.bull : c.colors.bear, live = w.i === n - 1, x = b[w.i];
        if (p.showLevels) shapes.push({ k: 'line', t1: b[w.from].time, t2: x.time, p1: w.level, p2: w.level, color: A(col, live ? 0.5 : 0.85), width: 1, dash: 2 });
        shapes.push({ k: 'candle', t: x.time, high: x.high, low: x.low, color: col, fill: A(col, live ? 0.08 : 0.16), dash: live ? 2 : 0 });
        shapes.push({ k: 'label', t: x.time, p: w.dir > 0 ? x.low : x.high, text: live ? 'Sweep?' : 'Sweep', color: A(col, live ? 0.55 : 1), pos: w.dir > 0 ? 'below' : 'above',
          signal: live ? null : { id: `sw:${x.time}:${w.dir}`, at: w.i, name: `${w.dir > 0 ? 'sell-side (low)' : 'buy-side (high)'} liquidity sweep`, text: `Swept ${w.level} and closed back at ${x.close}` } });
      }
      return { shapes };
    },
  };

  /* ---------- Candle Range Theory: range, sweep and expansion ---------- */
  const TF_SEC = { Chart: 0, '15m': 900, '30m': 1800, '1h': 3600, '4h': 14400, '1D': 86400, '1W': 604800 };
  const nyOffsets = new Map();
  let nyClock;
  function nyOffset(time) {
    const hour = Math.floor(time / 3600);
    if (!nyOffsets.has(hour)) {
      nyClock ||= new Intl.DateTimeFormat('en-US', { timeZone: 'America/New_York', hourCycle: 'h23', hour: '2-digit' });
      const local = Number(nyClock.format(hour * 3600000));
      nyOffsets.set(hour, ((local - hour % 24 + 36) % 24 - 12) * 3600);
    }
    return nyOffsets.get(hour);
  }

  function crtCandles(b, tf, ny, c) {
    const candles = [];
    // UTC weeks begin Monday. New York trading weeks begin Sunday at 17:00 local.
    const anchor = ny ? (tf === 604800 ? 3 * 86400 : 0) + 17 * 3600 : tf === 604800 ? 4 * 86400 : 0;
    const bucket = time => tf ? Math.floor((time + (ny ? nyOffset(time) : 0) - anchor) / tf) : time;
    for (let i = Math.max(0, b.length - LOOKBACK * 2); i < b.length; i++) {
      const x = b[i], key = bucket(x.time), h = candles.at(-1);
      if (h && h.key === key) {
        h.close = x.close; h.end = i;
        if (x.high > h.high) { h.high = x.high; h.hi = i; }
        if (x.low < h.low) { h.low = x.low; h.lo = i; }
      } else candles.push({ ...x, key, start: i, end: i, hi: i, lo: i, closed: true });
    }
    const last = candles.at(-1);
    // A replay bar is closed, but may represent only part of a higher-timeframe candle.
    last.closed = !c.live && (!tf || bucket(b.at(-1).time + c.iv) !== last.key);
    if (tf && bucket(b[candles[0].start].time - c.iv) === candles[0].key) candles.shift();
    return candles;
  }

  function crtOutcome(b, first, sweep, third, dir, extended) {
    const target = dir > 0 ? first.high : first.low;
    const extreme = dir > 0 ? sweep.low : sweep.high;
    const mid = (first.high + first.low) / 2;
    const result = { target, extreme, mid, midpoint: dir * (sweep.close - mid) >= 0 ? 'past' : 'pending',
      status: 'active', end: null };
    if (!third) return result;
    const limit = extended ? b.length - 1 : third.end;
    for (let i = third.start; i <= limit; i++) {
      const x = b[i], best = dir > 0 ? x.high : x.low;
      const hit = dir * (best - target) >= 0;
      const failed = dir > 0 ? x.low < extreme : x.high > extreme;
      // OHLC alone cannot establish which extreme was reached first.
      if (result.midpoint === 'pending' && dir * (best - mid) >= 0)
        result.midpoint = failed ? 'uncertain' : 'hit';
      if (failed || hit) {
        result.status = failed && hit ? 'ambiguous' : failed ? 'invalidated' : 'target hit';
        result.end = i;
        return result;
      }
    }
    if (!extended && third.closed) { result.status = 'expired'; result.end = third.end; }
    return result;
  }

  DEFS.crt = {
    name: 'Candle Range Theory (CRT)', short: 'CRT', overlay: true, shapes: true, category: 'Smart Money',
    params: { timeframe: '4h', alignment: 'UTC', tracking: 'Candle 3 only', showMidpoint: true,
      showTarget: true, showInvalidation: true, hideCompleted: false, maxShown: 3, alertOnCRT: false },
    paramOptions: { timeframe: Object.keys(TF_SEC), alignment: ['UTC', 'New York 5pm'],
      tracking: ['Candle 3 only', 'Until resolved'] },
    legendParams: ['timeframe'],
    plots: [{ key: 'bull', title: 'Bullish CRT', color: '#089981' }, { key: 'bear', title: 'Bearish CRT', color: '#F23645' }, { key: 'range', title: 'CRT range', color: '#787B86' }],
    calc(b, p, c) {
      const shapes = [];
      if (!b.length) return { shapes };
      p = { ...DEFS.crt.params, ...p };
      const tf = TF_SEC[p.timeframe] || 0, ny = p.alignment === 'New York 5pm' && tf >= 14400;
      if (tf && (tf < c.iv || tf % c.iv || c.iv < 60))
        return { shapes, note: 'Choose a compatible lower chart interval or Chart' };
      if (ny && c.iv > 3600) return { shapes, note: 'New York alignment needs a 1h or lower chart' };
      const candles = crtCandles(b, tf, ny, c);
      const extended = p.tracking === 'Until resolved';
      const wide = tf >= 8 * c.iv;
      const limit = Math.max(1, Math.floor(p.maxShown));
      let note = '', shown = 0;
      for (let k = candles.length - 1; k > 0 && shown < limit; k--) {
        const first = candles[k-1], sweep = candles[k], third = candles[k+1];
        if (!sweep.closed || sweep.close <= first.low || sweep.close >= first.high) continue;
        const low = sweep.low < first.low, high = sweep.high > first.high;
        if (low === high) continue;
        const dir = low ? 1 : -1, side = low ? 'Bullish' : 'Bearish';
        const outcome = crtOutcome(b, first, sweep, third, dir, extended);
        const { target, extreme, mid, midpoint, status, end } = outcome;
        if (p.hideCompleted && end != null) continue;
        shown++;
        if (shown === 1) {
          const progress = { pending: '', hit: ' · 50% hit', past: ' · C2 past 50%', uncertain: ' · 50% order unknown' };
          note = side + ' · ' + status + (p.showMidpoint ? progress[midpoint] : '');
        }
        const col = low ? c.colors.bull : c.colors.bear, rc = c.colors.range;
        const start = b[first.start].time, swept = low ? first.low : first.high;
        const iExt = low ? sweep.lo : sweep.hi;
        const confirmation = third ? b[third.start].time : b[sweep.end].time + c.iv;
        const until = end != null ? (b[end+1]?.time ?? b[end].time + c.iv)
          : extended ? null : confirmation + (tf || c.iv);
        const line = (t1, t2, price, color, text, dash, below) =>
          shapes.push({ k: 'line', t1, t2, p1: price, p2: price, color, width: 1.3, dash, text: wide ? text : '', below });
        shapes.push({ k: 'box', t1: start, t2: b[sweep.start].time, p1: first.high, p2: first.low,
          fill: A(rc, 0.08), border: A(rc, 0.6), text: wide ? 'C1' : '', textColor: rc, textTop: true });
        line(start, b[iExt].time, swept, rc, low ? 'CRL' : 'CRH', 2, low);
        line(start, p.showTarget ? until : confirmation, target, col,
          (low ? 'CRH' : 'CRL') + (p.showTarget ? ' · ' + (status === 'active' ? 'Target' : status) : ''), 0, !low);
        if (p.showMidpoint) {
          const suffix = { past: ' · C2 past', uncertain: ' ?', hit: ' ✓', pending: '' }[midpoint];
          line(start, until, mid, rc, '50%' + suffix, 2, !low);
        }
        if (p.showInvalidation) line(b[iExt].time, until, extreme, A(col, 0.75), 'Invalidation', 1, low);
        shapes.push({ k: 'label', t: b[iExt].time, p: extreme, pos: low ? 'below' : 'above', color: col,
          text: (wide ? 'C2 · ' : '') + 'CRT ' + (low ? '↑' : '↓'),
          signal: { id: 'crt:' + p.timeframe + ':' + p.alignment + ':' + sweep.time + ':' + dir,
            at: sweep.end, name: side + ' CRT (' + p.timeframe + ')',
            text: 'Closed back inside after sweeping ' + swept + '. Midpoint ' + mid + ', opposite edge ' + target } });
        if (third && wide) shapes.push({ k: 'label', t: confirmation, p: third.open,
          pos: low ? 'below' : 'above', color: col, text: 'C3' });
      }
      return { shapes, note: note || 'No confirmed setup' };
    },
  };
})();
