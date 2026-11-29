/* tradingdesk — drawing tool registry (TradingView-style tool set)
 * Each tool returns a list of primitives from geom(d, e); the engine (drawings.js)
 * renders and hit-tests those primitives.
 *   line   {k:'line', x1,y1,x2,y2, color,width,dash, noHit}
 *   path   {k:'path', pts:[[x,y]..], closed, fill, stroke(bool), color,width,dash}
 *   ellipse{k:'ellipse', cx,cy,rx,ry, a0,a1, fill, color,width,dash}
 *   text   {k:'text', x,y, text, size,color,bold,italic, align,base, bg,border,pad,radius, rot}
 *   axis   {k:'axis', axis:'price'|'time', v, text, bg}
 */
(function () {
  const FONT = '-apple-system, BlinkMacSystemFont, "Trebuchet MS", Roboto, Ubuntu, sans-serif';

  function rgba(c, a) {
    if (!c) return c;
    if (c[0] === '#') {
      const n = parseInt(c.slice(1, 7), 16);
      return `rgba(${(n >> 16) & 255},${(n >> 8) & 255},${n & 255},${a})`;
    }
    const m = c.match(/rgba?\(([^)]+)\)/);
    if (m) { const p = m[1].split(',').map((s) => s.trim()); return `rgba(${p[0]},${p[1]},${p[2]},${a})`; }
    return c;
  }

  const L = (x1, y1, x2, y2, o = {}) => ({ k: 'line', x1, y1, x2, y2, ...o });
  const PA = (pts, o = {}) => ({ k: 'path', pts, ...o });
  const T = (x, y, text, o = {}) => ({ k: 'text', x, y, text, ...o });
  const E = (cx, cy, rx, ry, o = {}) => ({ k: 'ellipse', cx, cy, rx, ry, ...o });
  const AX = (axis, v, text, o = {}) => ({ k: 'axis', axis, v, text, ...o });
  const mid = (a, b) => [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
  const dist = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);

  function ext(x1, y1, x2, y2, l, r, e) {
    const dx = x2 - x1, dy = y2 - y1;
    if (Math.abs(dx) < 1e-9 && Math.abs(dy) < 1e-9) return [x1, y1, x2, y2];
    const k = ((e.W + e.H) * 4) / Math.hypot(dx, dy);
    return [l ? x1 - dx * k : x1, l ? y1 - dy * k : y1, r ? x2 + dx * k : x2, r ? y2 + dy * k : y2];
  }

  function head(x1, y1, x2, y2, s, o = {}) {
    const a = Math.atan2(y2 - y1, x2 - x1);
    return PA([[x2, y2], [x2 - s * Math.cos(a - 0.42), y2 - s * Math.sin(a - 0.42)], [x2 - s * Math.cos(a + 0.42), y2 - s * Math.sin(a + 0.42)]], { closed: true, fill: o.color || true, stroke: false, noHit: true, ...o });
  }

  function quad(p0, c, p1, n = 40) {
    const out = [];
    for (let i = 0; i <= n; i++) { const t = i / n, u = 1 - t; out.push([u * u * p0[0] + 2 * u * t * c[0] + t * t * p1[0], u * u * p0[1] + 2 * u * t * c[1] + t * t * p1[1]]); }
    return out;
  }
  function cubic(p0, c1, c2, p1, n = 60) {
    const out = [];
    for (let i = 0; i <= n; i++) {
      const t = i / n, u = 1 - t;
      out.push([u ** 3 * p0[0] + 3 * u * u * t * c1[0] + 3 * u * t * t * c2[0] + t ** 3 * p1[0], u ** 3 * p0[1] + 3 * u * u * t * c1[1] + 3 * u * t * t * c2[1] + t ** 3 * p1[1]]);
    }
    return out;
  }

  // text written along a line (TradingView "Text" on line tools)
  function lineText(out, d, x1, y1, x2, y2) {
    if (!d.text) return;
    let a = Math.atan2(y2 - y1, x2 - x1);
    if (a > Math.PI / 2) a -= Math.PI; else if (a < -Math.PI / 2) a += Math.PI;
    const [mx, my] = mid([x1, y1], [x2, y2]);
    const pos = d.textPos || 'center';
    const tx = pos === 'left' ? Math.min(x1, x2) + 6 : pos === 'right' ? Math.max(x1, x2) - 6 : mx;
    const ty = pos === 'center' ? my : y1 + ((tx - x1) * (y2 - y1)) / ((x2 - x1) || 1);
    out.push(T(tx, ty - 4, d.text, { size: d.fontSize || 14, color: d.textColor || d.color, bold: d.bold, italic: d.italic, align: pos === 'left' ? 'left' : pos === 'right' ? 'right' : 'center', base: 'bottom', rot: a }));
  }

  // text box inside a shape
  function boxText(out, d, cx, cy) {
    if (!d.text) return;
    out.push(T(cx, cy, d.text, { size: d.fontSize || 14, color: d.textColor || d.color, bold: d.bold, italic: d.italic, align: 'center', base: 'middle' }));
  }

  function infoLines(d, e, a, b) {
    const m = e.info(a, b);
    return `${e.fmtSigned(m.dp)} (${m.pct.toFixed(2)}%) ${Math.round(m.pips)}\n${m.bars} bars, ${m.span}` + (m.angle != null ? `\nDistance: ${Math.round(m.dist)} px  ∠${m.angle.toFixed(1)}°` : '');
  }

  function label(x, y, text, color, o = {}) {
    return T(x, y, text, { size: 12, color: '#ffffff', bg: color, pad: 5, radius: 3, align: 'center', base: 'middle', ...o });
  }

  const LV = (v, c, on = true) => ({ v, c, on });
  const FIB_RET = [LV(0, '#787B86'), LV(0.236, '#F23645'), LV(0.382, '#FF9800'), LV(0.5, '#4CAF50'), LV(0.618, '#089981'), LV(0.786, '#00BCD4'), LV(1, '#787B86'), LV(1.618, '#2962FF'), LV(2.618, '#F23645'), LV(3.618, '#9C27B0', false), LV(4.236, '#E91E63', false)];
  const FIB_EXT = [LV(0, '#787B86'), LV(0.236, '#F23645'), LV(0.382, '#FF9800'), LV(0.5, '#4CAF50'), LV(0.618, '#089981'), LV(0.786, '#00BCD4'), LV(1, '#787B86'), LV(1.272, '#FF9800', false), LV(1.414, '#F23645', false), LV(1.618, '#2962FF'), LV(2, '#9C27B0', false), LV(2.618, '#F23645'), LV(3.618, '#9C27B0', false), LV(4.236, '#E91E63', false)];
  const FIB_TIME = [LV(0, '#787B86'), LV(0.382, '#F23645'), LV(0.5, '#FF9800'), LV(0.618, '#4CAF50'), LV(1, '#089981'), LV(1.382, '#00BCD4'), LV(1.618, '#2962FF'), LV(2, '#9C27B0'), LV(2.382, '#E91E63'), LV(2.618, '#F23645'), LV(3, '#FF9800', false), LV(3.618, '#4CAF50', false), LV(4.236, '#089981', false)];
  const FIB_CIRC = [LV(0.236, '#F23645'), LV(0.382, '#FF9800'), LV(0.5, '#4CAF50'), LV(0.618, '#089981'), LV(0.786, '#00BCD4'), LV(1, '#787B86'), LV(1.618, '#2962FF'), LV(2.618, '#9C27B0'), LV(3.618, '#E91E63', false), LV(4.236, '#F23645', false)];
  const FIB_FAN = [LV(0, '#787B86'), LV(0.25, '#F23645'), LV(0.382, '#FF9800'), LV(0.5, '#4CAF50'), LV(0.618, '#089981'), LV(0.75, '#00BCD4'), LV(1, '#787B86')];
  const FIB_ARC = [LV(0.236, '#F23645'), LV(0.382, '#FF9800'), LV(0.5, '#4CAF50'), LV(0.618, '#089981'), LV(0.786, '#00BCD4'), LV(1, '#787B86')];
  const GANN = [LV(0, '#787B86'), LV(0.25, '#F23645'), LV(0.382, '#FF9800'), LV(0.5, '#4CAF50'), LV(0.618, '#089981'), LV(0.75, '#00BCD4'), LV(1, '#787B86')];
  const PFAN = [LV(0, '#F23645'), LV(0.25, '#FF9800'), LV(0.382, '#4CAF50'), LV(0.5, '#089981'), LV(0.618, '#00BCD4'), LV(0.75, '#2962FF'), LV(1, '#9C27B0')];

  const lv = (d) => (d.levels || []).filter((l) => l.on !== false);
  const LINE = { color: '#2962FF', width: 2, dash: 0 };

  /* ------------------------------------------------------------------ */
  const TOOLS = {};
  const def = (id, o) => { TOOLS[id] = { id, n: 2, kind: 'draw', props: ['line'], ...o, defaults: { ...LINE, ...(o.defaults || {}) } }; };

  /* ---------- cursors / temp ---------- */
  TOOLS.cross = { id: 'cross', kind: 'cursor', name: 'Cross' };
  TOOLS.dot = { id: 'dot', kind: 'cursor', name: 'Dot' };
  TOOLS.arrowcur = { id: 'arrowcur', kind: 'cursor', name: 'Arrow' };
  TOOLS.demo = { id: 'demo', kind: 'cursor', name: 'Demonstration' };
  TOOLS.eraser = { id: 'eraser', kind: 'cursor', name: 'Eraser' };
  TOOLS.measure = { id: 'measure', kind: 'temp', n: 2, name: 'Measure' };
  TOOLS.zoom = { id: 'zoom', kind: 'temp', n: 2, name: 'Zoom In' };

  /* ---------- lines ---------- */
  def('trend', {
    name: 'Trend Line', props: ['line', 'ext', 'text', 'stats'], hotkey: 'Alt + T',
    geom(d, e) {
      const [[x1, y1], [x2, y2]] = e.P, o = [L(...ext(x1, y1, x2, y2, d.extLeft, d.extRight, e))];
      lineText(o, d, x1, y1, x2, y2);
      if (d.showStats) o.push(T(x2 + 8, y2, infoLines(d, e, d.pts[0], d.pts[1]), { size: 12, color: e.text, bg: e.panel, border: e.border, pad: 6, radius: 4, align: 'left', base: 'middle' }));
      return o;
    },
  });
  def('ray', { name: 'Ray', props: ['line', 'text'], geom(d, e) { const [[x1, y1], [x2, y2]] = e.P, o = [L(...ext(x1, y1, x2, y2, false, true, e))]; lineText(o, d, x1, y1, x2, y2); return o; } });
  def('infoline', {
    name: 'Info Line', props: ['line', 'ext', 'text'],
    geom(d, e) {
      const [[x1, y1], [x2, y2]] = e.P, o = [L(...ext(x1, y1, x2, y2, d.extLeft, d.extRight, e))];
      lineText(o, d, x1, y1, x2, y2);
      o.push(T(x2 + 10, y2 + (y2 < y1 ? -10 : 10), infoLines(d, e, d.pts[0], d.pts[1]), { size: 12, color: e.text, bg: e.panel, border: e.border, pad: 7, radius: 4, align: 'left', base: y2 < y1 ? 'bottom' : 'top' }));
      return o;
    },
  });
  def('extended', { name: 'Extended Line', props: ['line', 'text'], geom(d, e) { const [[x1, y1], [x2, y2]] = e.P, o = [L(...ext(x1, y1, x2, y2, true, true, e))]; lineText(o, d, x1, y1, x2, y2); return o; } });
  def('trendangle', {
    name: 'Trend Angle', props: ['line', 'ext', 'text'],
    geom(d, e) {
      const [[x1, y1], [x2, y2]] = e.P, o = [L(...ext(x1, y1, x2, y2, d.extLeft, d.extRight, e))];
      const r = 40, a = Math.atan2(y2 - y1, x2 - x1);
      const dir = x2 >= x1 ? 1 : -1;
      o.push(L(x1, y1, x1 + dir * Math.max(r + 20, Math.abs(x2 - x1)), y1, { dash: 1, width: 1, noHit: true }));
      const base = dir > 0 ? 0 : Math.PI;
      o.push(E(x1, y1, r, r, { a0: Math.min(base, a), a1: Math.max(base, a), width: 1, noHit: true }));
      let deg = (-a * 180) / Math.PI; if (dir < 0) deg = 180 - deg; if (deg > 180) deg -= 360;
      o.push(T(x1 + dir * (r + 6), y1 + (y2 < y1 ? -6 : 14), `${deg.toFixed(2)}°`, { size: 12, color: d.color, align: dir > 0 ? 'left' : 'right', base: 'middle' }));
      lineText(o, d, x1, y1, x2, y2);
      return o;
    },
  });
  def('hline', {
    name: 'Horizontal Line', n: 1, props: ['line', 'text', 'priceLabel'], hotkey: 'Alt + H', defaults: { showPrice: true },
    geom(d, e) {
      const [[, y]] = e.P, o = [L(0, y, e.W, y)];
      if (d.showPrice !== false) o.push(AX('price', y, e.fmt(d.pts[0].p), { bg: d.color }));
      if (d.text) o.push(T(d.textPos === 'right' ? e.W - 8 : d.textPos === 'center' ? e.W / 2 : 8, y - 4, d.text, { size: d.fontSize || 14, color: d.textColor || d.color, bold: d.bold, italic: d.italic, align: d.textPos === 'right' ? 'right' : d.textPos === 'center' ? 'center' : 'left', base: 'bottom' }));
      return o;
    },
  });
  def('hray', {
    name: 'Horizontal Ray', n: 1, props: ['line', 'text', 'priceLabel'], hotkey: 'Alt + J', defaults: { showPrice: true },
    geom(d, e) { const [[x, y]] = e.P, o = [L(x, y, e.W + 10, y)]; if (d.showPrice !== false) o.push(AX('price', y, e.fmt(d.pts[0].p), { bg: d.color })); if (d.text) o.push(T(x + 6, y - 4, d.text, { size: d.fontSize || 14, color: d.textColor || d.color, align: 'left', base: 'bottom' })); return o; },
  });
  def('vline', {
    name: 'Vertical Line', n: 1, props: ['line', 'text', 'priceLabel'], hotkey: 'Alt + V', defaults: { showPrice: true },
    geom(d, e) { const [[x]] = e.P, o = [L(x, -10, x, e.H + 10)]; if (d.showPrice !== false) o.push(AX('time', x, e.fmtTime(d.pts[0].t), { bg: d.color })); if (d.text) o.push(T(x - 4, 12, d.text, { size: d.fontSize || 14, color: d.textColor || d.color, align: 'right', base: 'top' })); return o; },
  });
  def('crossline', {
    name: 'Cross Line', n: 1, props: ['line', 'priceLabel'], hotkey: 'Alt + C', defaults: { showPrice: true },
    geom(d, e) { const [[x, y]] = e.P, o = [L(0, y, e.W, y), L(x, -10, x, e.H + 10)]; if (d.showPrice !== false) { o.push(AX('price', y, e.fmt(d.pts[0].p), { bg: d.color })); o.push(AX('time', x, e.fmtTime(d.pts[0].t), { bg: d.color })); } return o; },
  });

  /* ---------- channels ---------- */
  def('channel', {
    name: 'Parallel Channel', n: 3, min: 2, props: ['line', 'fill', 'ext'], defaults: { fill: true, bg: '#2962FF', bgAlpha: 0.12, middle: true },
    geom(d, e) {
      const [[x1, y1], [x2, y2], p3] = e.P;
      const off = p3 ? p3[1] - (y1 + ((p3[0] - x1) * (y2 - y1)) / ((x2 - x1) || 1)) : 0;
      const a = ext(x1, y1, x2, y2, d.extLeft, d.extRight, e), b = ext(x1, y1 + off, x2, y2 + off, d.extLeft, d.extRight, e);
      const o = [];
      if (d.fill) o.push(PA([[a[0], a[1]], [a[2], a[3]], [b[2], b[3]], [b[0], b[1]]], { closed: true, fill: rgba(d.bg || d.color, d.bgAlpha ?? 0.12), stroke: false }));
      o.push(L(...a), L(...b));
      if (d.middle !== false) { const m = ext(x1, y1 + off / 2, x2, y2 + off / 2, d.extLeft, d.extRight, e); o.push(L(...m, { dash: 1, width: 1 })); }
      return o;
    },
    handles(d, e) { const [[x1, y1], [x2, y2], p3] = e.P; if (!p3) return e.P; const off = p3[1] - (y1 + ((p3[0] - x1) * (y2 - y1)) / ((x2 - x1) || 1)); return [[x1, y1], [x2, y2], [x1, y1 + off], [x2, y2 + off]]; },
    dragHandle(d, e, h, pt, orig) {
      if (h < 2) { d.pts[h] = pt; return; }
      // dragging the parallel line: move point 3 to keep it on that line
      d.pts[2] = { t: h === 2 ? orig[0].t : orig[1].t, p: pt.p };
    },
  });
  def('regression', {
    name: 'Regression Trend', props: ['line', 'fill', 'ext'], defaults: { color: '#2962FF', fill: true, bg: '#2962FF', bgAlpha: 0.08, dev: 2 },
    geom(d, e) {
      const bars = e.bars, ta = Math.min(d.pts[0].t, d.pts[1].t), tb = Math.max(d.pts[0].t, d.pts[1].t);
      const idx = []; for (let i = 0; i < bars.length; i++) if (bars[i].time >= ta && bars[i].time <= tb) idx.push(i);
      const [[x1, y1], [x2, y2]] = e.P;
      if (idx.length < 2) return [L(x1, y1, x2, y2, { dash: 1 })];
      const n = idx.length; let sx = 0, sy = 0, sxy = 0, sxx = 0;
      idx.forEach((bi, k) => { const v = bars[bi].close; sx += k; sy += v; sxy += k * v; sxx += k * k; });
      const slope = (n * sxy - sx * sy) / (n * sxx - sx * sx || 1), icp = (sy - slope * sx) / n;
      let ss = 0; idx.forEach((bi, k) => { ss += (bars[bi].close - (icp + slope * k)) ** 2; });
      const sd = Math.sqrt(ss / n), dev = +d.dev || 2;
      const xa = e.X(bars[idx[0]].time), xb = e.X(bars[idx[n - 1]].time);
      const pa = icp, pb = icp + slope * (n - 1);
      const lines = [0, dev, -dev].map((k) => ext(xa, e.Y(pa + k * sd), xb, e.Y(pb + k * sd), false, d.extRight, e));
      const o = [];
      if (d.fill) o.push(PA([[lines[1][0], lines[1][1]], [lines[1][2], lines[1][3]], [lines[2][2], lines[2][3]], [lines[2][0], lines[2][1]]], { closed: true, fill: rgba(d.bg || d.color, d.bgAlpha ?? 0.08), stroke: false }));
      o.push(L(...lines[0], { dash: 1 }), L(...lines[1]), L(...lines[2]));
      o.push(L(xa, lines[2][1], xa, lines[1][1], { width: 1, dash: 2, noHit: true }), L(xb, lines[2][3], xb, lines[1][3], { width: 1, dash: 2, noHit: true }));
      // pin handles onto the regression line
      d.pts[0].p = d.pts[0].t <= d.pts[1].t ? pa : pb; d.pts[1].p = d.pts[0].t <= d.pts[1].t ? pb : pa;
      return o;
    },
  });
  def('flattop', {
    name: 'Flat Top/Bottom', n: 3, min: 2, props: ['line', 'fill', 'ext'], defaults: { fill: true, bg: '#2962FF', bgAlpha: 0.12 },
    geom(d, e) {
      const [[x1, y1], [x2, y2], p3] = e.P, yf = p3 ? p3[1] : y1;
      const a = ext(x1, y1, x2, y2, d.extLeft, d.extRight, e), b = ext(x1, yf, x2, yf, d.extLeft, d.extRight, e);
      const o = [];
      if (d.fill) o.push(PA([[a[0], a[1]], [a[2], a[3]], [b[2], b[3]], [b[0], b[1]]], { closed: true, fill: rgba(d.bg || d.color, d.bgAlpha ?? 0.12), stroke: false }));
      o.push(L(...a), L(...b));
      return o;
    },
  });
  def('disjoint', {
    name: 'Disjoint Channel', n: 3, min: 2, props: ['line', 'fill', 'ext'], defaults: { fill: true, bg: '#2962FF', bgAlpha: 0.12 },
    geom(d, e) {
      const [[x1, y1], [x2, y2], p3] = e.P, o = [];
      if (!p3) return [L(x1, y1, x2, y2)];
      const [x3, y3] = p3, x4 = x3 + (x2 - x1), y4 = y3 - (y2 - y1);
      if (d.fill) o.push(PA([[x1, y1], [x2, y2], [x4, y4], [x3, y3]], { closed: true, fill: rgba(d.bg || d.color, d.bgAlpha ?? 0.12), stroke: false }));
      o.push(L(...ext(x1, y1, x2, y2, d.extLeft, d.extRight, e)), L(...ext(x3, y3, x4, y4, d.extLeft, d.extRight, e)));
      return o;
    },
  });

  /* ---------- pitchforks ---------- */
  function pitchfork(variant) {
    return {
      n: 3, min: 2, props: ['line', 'fill'], defaults: { fill: true, bg: '#2962FF', bgAlpha: 0.08 },
      geom(d, e) {
        const [p0, p1, p2] = e.P;
        if (!p2) return [L(p0[0], p0[1], p1[0], p1[1])];
        const m = mid(p1, p2);
        let O = p0;
        if (variant === 'schiff') O = [p0[0], (p0[1] + p1[1]) / 2];
        if (variant === 'modschiff') O = [(p0[0] + p1[0]) / 2, (p0[1] + p1[1]) / 2];
        if (variant === 'inside') O = mid(p0, m);
        const dx = m[0] - O[0], dy = m[1] - O[1], k = (e.W + e.H) * 4 / (Math.hypot(dx, dy) || 1);
        const far = (p) => [p[0] + dx * k, p[1] + dy * k];
        const o = [];
        if (d.fill) {
          const f1 = far(p1), f2 = far(p2);
          o.push(PA([p1, f1, f2, p2], { closed: true, fill: rgba(d.bg || d.color, d.bgAlpha ?? 0.08), stroke: false }));
        }
        o.push(L(O[0], O[1], ...far(m)), L(p1[0], p1[1], ...far(p1)), L(p2[0], p2[1], ...far(p2)), L(p1[0], p1[1], p2[0], p2[1]));
        if (variant !== 'pitchfork') o.push(L(p0[0], p0[1], O[0], O[1], { dash: 1, width: 1 }));
        [0.5].forEach((f) => {
          const a = [p1[0] + (m[0] - p1[0]) * f, p1[1] + (m[1] - p1[1]) * f], b = [p2[0] + (m[0] - p2[0]) * f, p2[1] + (m[1] - p2[1]) * f];
          o.push(L(a[0], a[1], ...far(a), { dash: 2, width: 1, noHit: true }), L(b[0], b[1], ...far(b), { dash: 2, width: 1, noHit: true }));
        });
        return o;
      },
    };
  }
  def('pitchfork', { name: 'Pitchfork', ...pitchfork('pitchfork') });
  def('schiff', { name: 'Schiff Pitchfork', ...pitchfork('schiff') });
  def('modschiff', { name: 'Modified Schiff Pitchfork', ...pitchfork('modschiff') });
  def('insidepitchfork', { name: 'Inside Pitchfork', ...pitchfork('inside') });

  /* ---------- fibonacci ---------- */
  function levelLabel(d, e, lvl, price) {
    const parts = [];
    if (d.showLabels !== false) parts.push(String(lvl.v));
    if (d.showPrices !== false && price != null) parts.push(`(${e.fmt(price)})`);
    return parts.join(' ');
  }

  def('fib', {
    name: 'Fib Retracement', props: ['line', 'levels', 'ext', 'fill'], hotkey: 'Alt + F',
    defaults: { color: '#787B86', width: 1, fill: true, bgAlpha: 0.1, levels: FIB_RET, showLabels: true, showPrices: true, reverse: false },
    geom(d, e) {
      const [[x1, y1], [x2, y2]] = e.P, q0 = d.pts[0].p, q1 = d.pts[1].p;
      let l = Math.min(x1, x2), r = Math.max(x1, x2);
      if (d.extLeft) l = -10; if (d.extRight) r = e.W + 10;
      const o = [], L2 = lv(d);
      const prices = L2.map((x) => (d.reverse ? q0 + (q1 - q0) * x.v : q1 + (q0 - q1) * x.v));
      if (d.fill) for (let i = 1; i < L2.length; i++) {
        const ya = e.Y(prices[i - 1]), yb = e.Y(prices[i]);
        o.push(PA([[l, ya], [r, ya], [r, yb], [l, yb]], { closed: true, fill: rgba(L2[i].c, d.bgAlpha ?? 0.1), stroke: false, noHit: true }));
      }
      L2.forEach((x, i) => {
        const y = e.Y(prices[i]);
        o.push(L(l, y, r, y, { color: x.c, width: 1 }));
        const t = levelLabel(d, e, x, prices[i]);
        if (t) o.push(T(l - 4 < 70 ? l + 4 : l - 4, y, t, { size: 11, color: x.c, align: l - 4 < 70 ? 'left' : 'right', base: 'middle', noHit: true }));
      });
      o.push(L(x1, y1, x2, y2, { dash: 1, width: 1, color: d.color }));
      return o;
    },
  });
  def('fibext', {
    name: 'Trend-Based Fib Extension', n: 3, min: 2, props: ['line', 'levels', 'ext', 'fill'],
    defaults: { color: '#787B86', width: 1, fill: true, bgAlpha: 0.1, levels: FIB_EXT, showLabels: true, showPrices: true },
    geom(d, e) {
      const P = e.P, o = [PA(P.slice(), { dash: 1, width: 1 })];
      if (P.length < 3) return o;
      const [[x1], [x2], [x3]] = P, mv = d.pts[1].p - d.pts[0].p, base = d.pts[2].p;
      let l = Math.min(x2, x3), r = Math.max(x3, x2) + Math.max(60, Math.abs(x2 - x1));
      if (d.extLeft) l = -10; if (d.extRight) r = e.W + 10;
      const L2 = lv(d), prices = L2.map((x) => base + mv * x.v);
      if (d.fill) for (let i = 1; i < L2.length; i++) { const ya = e.Y(prices[i - 1]), yb = e.Y(prices[i]); o.push(PA([[l, ya], [r, ya], [r, yb], [l, yb]], { closed: true, fill: rgba(L2[i].c, d.bgAlpha ?? 0.1), stroke: false, noHit: true })); }
      L2.forEach((x, i) => { const y = e.Y(prices[i]); o.push(L(l, y, r, y, { color: x.c, width: 1 })); const t = levelLabel(d, e, x, prices[i]); if (t) o.push(T(l - 4, y, t, { size: 11, color: x.c, align: 'right', base: 'middle', noHit: true })); });
      return o;
    },
  });
  def('fibchannel', {
    name: 'Fib Channel', n: 3, min: 2, props: ['line', 'levels', 'ext', 'fill'],
    defaults: { color: '#787B86', width: 1, fill: true, bgAlpha: 0.1, levels: FIB_RET.slice(0, 9), showLabels: true, extRight: false },
    geom(d, e) {
      const [[x1, y1], [x2, y2], p3] = e.P;
      const off = p3 ? p3[1] - (y1 + ((p3[0] - x1) * (y2 - y1)) / ((x2 - x1) || 1)) : 0;
      const o = [], L2 = lv(d);
      const ls = L2.map((x) => ext(x1, y1 + off * x.v, x2, y2 + off * x.v, d.extLeft, d.extRight, e));
      if (d.fill) for (let i = 1; i < ls.length; i++) o.push(PA([[ls[i - 1][0], ls[i - 1][1]], [ls[i - 1][2], ls[i - 1][3]], [ls[i][2], ls[i][3]], [ls[i][0], ls[i][1]]], { closed: true, fill: rgba(L2[i].c, d.bgAlpha ?? 0.1), stroke: false, noHit: true }));
      ls.forEach((s, i) => { o.push(L(...s, { color: L2[i].c, width: 1 })); if (d.showLabels !== false) o.push(T(s[0] - 4, s[1], String(L2[i].v), { size: 11, color: L2[i].c, align: 'right', base: 'middle', noHit: true })); });
      return o;
    },
  });
  def('fibtimezone', {
    name: 'Fib Time Zone', props: ['line', 'levels'], defaults: { color: '#2962FF', width: 1, levels: [0, 1, 2, 3, 5, 8, 13, 21, 34, 55, 89, 144, 233].map((v, i) => LV(v, ['#787B86', '#2962FF', '#2962FF', '#089981', '#089981', '#FF9800', '#FF9800', '#F23645', '#F23645', '#9C27B0', '#9C27B0', '#787B86', '#787B86'][i])) },
    geom(d, e) {
      const [[x1, y1], [x2, y2]] = e.P, u = x2 - x1, o = [L(x1, y1, x2, y2, { dash: 1, width: 1 })];
      if (Math.abs(u) < 2) return o;
      lv(d).forEach((x) => { const xx = x1 + u * x.v; o.push(L(xx, -10, xx, e.H + 10, { color: x.c, width: 1 })); o.push(T(xx + 4, e.H - 6, String(x.v), { size: 11, color: x.c, align: 'left', base: 'bottom', noHit: true })); });
      return o;
    },
  });
  def('fibfan', {
    name: 'Fib Speed Resistance Fan', props: ['line', 'levels', 'fill'], defaults: { color: '#787B86', width: 1, fill: true, bgAlpha: 0.08, levels: FIB_FAN, showLabels: true },
    geom(d, e) {
      const [[x1, y1], [x2, y2]] = e.P, dx = x2 - x1, dy = y2 - y1, o = [], L2 = lv(d);
      L2.forEach((x) => {
        const gx = x1 + dx * x.v, gy = y1 + dy * x.v;
        o.push(L(gx, y1, gx, y2, { color: rgba(x.c, 0.5), width: 1, noHit: true }), L(x1, gy, x2, gy, { color: rgba(x.c, 0.5), width: 1, noHit: true }));
      });
      const rays = L2.map((x) => ext(x1, y1, x2, y1 + dy * x.v, false, true, e));
      if (d.fill) for (let i = 1; i < rays.length; i++) o.push(PA([[x1, y1], [rays[i - 1][2], rays[i - 1][3]], [rays[i][2], rays[i][3]]], { closed: true, fill: rgba(L2[i].c, d.bgAlpha ?? 0.08), stroke: false, noHit: true }));
      rays.forEach((r, i) => { o.push(L(...r, { color: L2[i].c, width: 1 })); if (d.showLabels !== false) o.push(T(x2 + 4, y1 + dy * L2[i].v, String(L2[i].v), { size: 11, color: L2[i].c, align: 'left', base: 'middle', noHit: true })); });
      L2.forEach((x) => { o.push(L(...ext(x1, y1, x1 + dx * x.v, y2, false, true, e), { color: x.c, width: 1 })); });
      o.push(PA([[x1, y1], [x2, y1], [x2, y2], [x1, y2]], { closed: true, width: 1, color: rgba(d.color, 0.6), noHit: true }));
      return o;
    },
  });
  def('fibtime', {
    name: 'Trend-Based Fib Time', n: 3, min: 2, props: ['line', 'levels'], defaults: { color: '#787B86', width: 1, levels: FIB_TIME, showLabels: true },
    geom(d, e) {
      const P = e.P, o = [PA(P.slice(), { dash: 1, width: 1 })];
      if (P.length < 3) return o;
      const u = P[1][0] - P[0][0], x3 = P[2][0];
      lv(d).forEach((x) => { const xx = x3 + u * x.v; o.push(L(xx, -10, xx, e.H + 10, { color: x.c, width: 1 })); if (d.showLabels !== false) o.push(T(xx + 4, e.H - 6, String(x.v), { size: 11, color: x.c, align: 'left', base: 'bottom', noHit: true })); });
      return o;
    },
  });
  def('fibcircles', {
    name: 'Fib Circles', props: ['line', 'levels', 'fill'], defaults: { color: '#787B86', width: 1, fill: false, bgAlpha: 0.06, levels: FIB_CIRC },
    geom(d, e) {
      const [a, b] = e.P, c = mid(a, b), r = dist(a, b) / 2, o = [L(a[0], a[1], b[0], b[1], { dash: 1, width: 1 })];
      lv(d).forEach((x) => o.push(E(c[0], c[1], r * x.v, r * x.v, { color: x.c, width: 1, fill: d.fill ? rgba(x.c, d.bgAlpha ?? 0.06) : null })));
      return o;
    },
  });
  def('fibspiral', {
    name: 'Fib Spiral', props: ['line'], defaults: { color: '#F23645', width: 1 },
    geom(d, e) {
      const [a, b] = e.P, r0 = dist(a, b), a0 = Math.atan2(b[1] - a[1], b[0] - a[0]);
      const k = Math.log(1.618034) / (Math.PI / 2), pts = [];
      for (let th = -6 * Math.PI; th <= 2.5 * Math.PI; th += 0.05) { const r = r0 * Math.exp(k * th); if (r > (e.W + e.H) * 3) break; pts.push([a[0] + r * Math.cos(a0 + th), a[1] + r * Math.sin(a0 + th)]); }
      return [L(a[0], a[1], b[0], b[1], { dash: 1, width: 1 }), PA(pts)];
    },
  });
  def('fibarcs', {
    name: 'Fib Speed Resistance Arcs', props: ['line', 'levels'], defaults: { color: '#787B86', width: 1, levels: FIB_ARC, showLabels: true },
    geom(d, e) {
      const [a, b] = e.P, r = dist(a, b), down = a[1] > b[1], o = [L(a[0], a[1], b[0], b[1], { dash: 1, width: 1 })];
      lv(d).forEach((x) => {
        o.push(E(b[0], b[1], r * x.v, r * x.v, { color: x.c, width: 1, a0: down ? 0 : Math.PI, a1: down ? Math.PI : 2 * Math.PI }));
        if (d.showLabels !== false) o.push(T(b[0], b[1] + (down ? r * x.v + 2 : -r * x.v - 2), String(x.v), { size: 11, color: x.c, align: 'center', base: down ? 'top' : 'bottom', noHit: true }));
      });
      return o;
    },
  });
  def('fibwedge', {
    name: 'Fib Wedge', n: 3, min: 2, props: ['line', 'levels', 'fill'], defaults: { color: '#787B86', width: 1, fill: true, bgAlpha: 0.08, levels: FIB_ARC },
    geom(d, e) {
      const [c, p1, p2] = e.P, o = [L(c[0], c[1], p1[0], p1[1])];
      if (!p2) return o;
      const r = dist(c, p1);
      let a1 = Math.atan2(p1[1] - c[1], p1[0] - c[0]), a2 = Math.atan2(p2[1] - c[1], p2[0] - c[0]);
      let s = a2 - a1; while (s > Math.PI) s -= 2 * Math.PI; while (s < -Math.PI) s += 2 * Math.PI;
      const from = s >= 0 ? a1 : a1 + s, to = s >= 0 ? a1 + s : a1;
      o.push(L(c[0], c[1], c[0] + r * Math.cos(a2), c[1] + r * Math.sin(a2)));
      const L2 = lv(d);
      L2.forEach((x, i) => {
        if (d.fill && i > 0) {
          const pts = []; const r0 = r * L2[i - 1].v, r1 = r * x.v;
          for (let t = from; t <= to + 1e-6; t += (to - from) / 24 || 1) pts.push([c[0] + r1 * Math.cos(t), c[1] + r1 * Math.sin(t)]);
          for (let t = to; t >= from - 1e-6; t -= (to - from) / 24 || 1) pts.push([c[0] + r0 * Math.cos(t), c[1] + r0 * Math.sin(t)]);
          o.push(PA(pts, { closed: true, fill: rgba(x.c, d.bgAlpha ?? 0.08), stroke: false, noHit: true }));
        }
        o.push(E(c[0], c[1], r * x.v, r * x.v, { a0: from, a1: to, color: x.c, width: 1 }));
      });
      return o;
    },
  });
  def('pitchfan', {
    name: 'Pitchfan', n: 3, min: 2, props: ['line', 'levels', 'fill'], defaults: { color: '#787B86', width: 1, fill: true, bgAlpha: 0.08, levels: PFAN },
    geom(d, e) {
      const [c, p1, p2] = e.P, o = [];
      if (!p2) return [L(c[0], c[1], p1[0], p1[1])];
      const L2 = lv(d), ends = L2.map((x) => ext(c[0], c[1], p1[0] + (p2[0] - p1[0]) * x.v, p1[1] + (p2[1] - p1[1]) * x.v, false, true, e));
      if (d.fill) for (let i = 1; i < ends.length; i++) o.push(PA([c, [ends[i - 1][2], ends[i - 1][3]], [ends[i][2], ends[i][3]]], { closed: true, fill: rgba(L2[i].c, d.bgAlpha ?? 0.08), stroke: false, noHit: true }));
      ends.forEach((s, i) => o.push(L(...s, { color: L2[i].c, width: 1 })));
      o.push(L(p1[0], p1[1], p2[0], p2[1], { dash: 1, width: 1 }));
      return o;
    },
  });

  /* ---------- gann ---------- */
  function gannGrid(d, e, levels, o) {
    const [[x1, y1], [x2, y2]] = e.P;
    if (d.fill) for (let i = 1; i < levels.length; i++) {
      const ya = y1 + (y2 - y1) * levels[i - 1].v, yb = y1 + (y2 - y1) * levels[i].v;
      o.push(PA([[x1, ya], [x2, ya], [x2, yb], [x1, yb]], { closed: true, fill: rgba(levels[i].c, d.bgAlpha ?? 0.06), stroke: false, noHit: true }));
    }
    levels.forEach((x) => {
      const gx = x1 + (x2 - x1) * x.v, gy = y1 + (y2 - y1) * x.v;
      o.push(L(gx, y1, gx, y2, { color: x.c, width: 1 }), L(x1, gy, x2, gy, { color: x.c, width: 1 }));
      if (d.showLabels !== false) {
        o.push(T(gx, Math.min(y1, y2) - 3, String(x.v), { size: 10, color: x.c, align: 'center', base: 'bottom', noHit: true }));
        o.push(T(Math.min(x1, x2) - 4, gy, String(x.v), { size: 10, color: x.c, align: 'right', base: 'middle', noHit: true }));
      }
    });
  }
  def('gannbox', {
    name: 'Gann Box', props: ['line', 'levels', 'fill'], defaults: { color: '#787B86', width: 1, fill: true, bgAlpha: 0.06, levels: GANN, showLabels: true, angles: false },
    geom(d, e) { const o = []; gannGrid(d, e, lv(d), o); const [[x1, y1], [x2, y2]] = e.P; if (d.angles) o.push(L(x1, y1, x2, y2, { width: 1, dash: 1 }), L(x1, y2, x2, y1, { width: 1, dash: 1 })); return o; },
  });
  def('gannsquarefixed', {
    name: 'Gann Square Fixed', props: ['line', 'fill'], defaults: { color: '#787B86', width: 1, fill: true, bgAlpha: 0.04, showLabels: false },
    geom(d, e) {
      const levels = [0, 0.125, 0.25, 0.375, 0.5, 0.625, 0.75, 0.875, 1].map((v, i) => LV(v, ['#787B86', '#F23645', '#FF9800', '#4CAF50', '#089981', '#00BCD4', '#2962FF', '#9C27B0', '#787B86'][i]));
      const o = []; gannGrid(d, e, levels, o);
      const [[x1, y1], [x2, y2]] = e.P;
      o.push(L(x1, y1, x2, y2, { color: '#2962FF', width: 1 }), L(x1, y2, x2, y1, { color: '#2962FF', width: 1 }));
      return o;
    },
  });
  def('gannsquare', {
    name: 'Gann Square', props: ['line', 'fill'], defaults: { color: '#787B86', width: 1, fill: true, bgAlpha: 0.05, showLabels: true },
    geom(d, e) {
      const levels = [0, 0.25, 0.382, 0.5, 0.618, 0.75, 1].map((v, i) => LV(v, GANN[i].c));
      const o = []; gannGrid(d, e, levels, o);
      const [[x1, y1], [x2, y2]] = e.P, w = x2 - x1, hh = y2 - y1;
      [0.25, 0.5, 0.75, 1].forEach((f) => { o.push(L(x1, y1, x2, y1 + hh * f, { color: '#2962FF', width: 1, noHit: true }), L(x1, y1, x1 + w * f, y2, { color: '#2962FF', width: 1, noHit: true })); });
      const sx = Math.sign(w) || 1, sy = Math.sign(hh) || 1;
      const a0 = Math.atan2(0, sx), a1 = Math.atan2(sy, 0);
      [0.382, 0.5, 0.618, 1].forEach((f) => o.push(E(x1, y1, Math.abs(w) * f, Math.abs(hh) * f, { a0: Math.min(a0, a1), a1: Math.max(a0, a1) + (a0 > a1 ? 0 : 0), color: '#F23645', width: 1, noHit: true })));
      return o;
    },
  });
  def('gannfan', {
    name: 'Gann Fan', props: ['line'], defaults: { color: '#787B86', width: 1, showLabels: true },
    geom(d, e) {
      const [[x1, y1], [x2, y2]] = e.P, dx = x2 - x1, dy = y2 - y1, o = [];
      const R = [[1, 8, '#F23645'], [1, 4, '#FF9800'], [1, 3, '#4CAF50'], [1, 2, '#089981'], [1, 1, '#2962FF'], [2, 1, '#089981'], [3, 1, '#4CAF50'], [4, 1, '#FF9800'], [8, 1, '#F23645']];
      R.forEach(([p, t, c]) => {
        const m = Math.max(p, t), ex2 = x1 + (dx * t) / m, ey2 = y1 + (dy * p) / m;
        o.push(L(...ext(x1, y1, ex2, ey2, false, true, e), { color: c, width: 1 }));
        if (d.showLabels !== false) o.push(T(ex2 + 3, ey2, `${p}/${t}`, { size: 10, color: c, align: 'left', base: 'middle', noHit: true }));
      });
      return o;
    },
  });

  /* ---------- patterns ---------- */
  function ptLabel(e, P, i, text, color, forceUp) {
    const up = forceUp != null ? forceUp : (() => { const y = P[i][1], a = P[i - 1] ? P[i - 1][1] : null, b = P[i + 1] ? P[i + 1][1] : null; const ref = [a, b].filter((v) => v != null); return ref.length ? y <= Math.min(...ref) : true; })();
    return T(P[i][0], P[i][1] + (up ? -10 : 10), text, { size: 12, color: '#fff', bg: color, pad: 4, radius: 3, align: 'center', base: up ? 'bottom' : 'top', noHit: true });
  }
  function ratioText(e, a, b, text) { const m = mid(a, b); return T(m[0], m[1], text, { size: 11, color: e.text, bg: e.panel, border: e.border, pad: 3, radius: 3, align: 'center', base: 'middle', noHit: true }); }
  const R = (a, b) => (Math.abs(b) < 1e-12 ? 0 : Math.abs(a / b));

  function harmonic(names) {
    return {
      n: 5, min: 2, props: ['line', 'fill'], defaults: { color: '#2962FF', width: 2, fill: true, bg: '#2962FF', bgAlpha: 0.15 },
      geom(d, e) {
        const P = e.P, Q = d.pts, o = [];
        if (d.fill && P.length >= 3) o.push(PA([P[0], P[1], P[2]], { closed: true, fill: rgba(d.bg || d.color, d.bgAlpha ?? 0.15), stroke: false }));
        if (d.fill && P.length >= 5) o.push(PA([P[2], P[3], P[4]], { closed: true, fill: rgba(d.bg || d.color, d.bgAlpha ?? 0.15), stroke: false }));
        o.push(PA(P.slice()));
        const dash = { dash: 1, width: 1 };
        if (P.length >= 3) { o.push(L(...P[0], ...P[2], dash)); o.push(ratioText(e, P[0], P[2], R(Q[2].p - Q[1].p, Q[1].p - Q[0].p).toFixed(3))); }
        if (P.length >= 4) { o.push(L(...P[1], ...P[3], dash)); o.push(ratioText(e, P[1], P[3], R(Q[3].p - Q[2].p, Q[2].p - Q[1].p).toFixed(3))); }
        if (P.length >= 5) {
          o.push(L(...P[2], ...P[4], dash)); o.push(ratioText(e, P[2], P[4], R(Q[4].p - Q[3].p, Q[3].p - Q[2].p).toFixed(3)));
          o.push(L(...P[0], ...P[4], dash)); o.push(ratioText(e, P[0], P[4], R(Q[4].p - Q[1].p, Q[1].p - Q[0].p).toFixed(3)));
        }
        P.forEach((_, i) => o.push(ptLabel(e, P, i, names[i], d.color)));
        return o;
      },
    };
  }
  def('xabcd', { name: 'XABCD Pattern', ...harmonic(['X', 'A', 'B', 'C', 'D']) });
  def('cypher', { name: 'Cypher Pattern', ...harmonic(['X', 'A', 'B', 'C', 'D']), defaults: { color: '#089981', width: 2, fill: true, bg: '#089981', bgAlpha: 0.15 } });
  def('headshoulders', {
    name: 'Head and Shoulders', n: 7, min: 2, props: ['line', 'fill'], defaults: { color: '#089981', width: 2, fill: true, bg: '#089981', bgAlpha: 0.15 },
    geom(d, e) {
      const P = e.P, o = [];
      if (d.fill) [[0, 1, 2], [2, 3, 4], [4, 5, 6]].forEach((tri) => { if (P.length > tri[2]) o.push(PA(tri.map((i) => P[i]), { closed: true, fill: rgba(d.bg || d.color, d.bgAlpha ?? 0.15), stroke: false })); });
      o.push(PA(P.slice()));
      if (P.length >= 5) { const s = ext(...P[2], ...P[4], true, true, e); const x0 = P[0][0], x6 = P[P.length - 1][0]; const yAt = (x) => P[2][1] + ((x - P[2][0]) * (P[4][1] - P[2][1])) / ((P[4][0] - P[2][0]) || 1); o.push(L(x0, yAt(x0), x6, yAt(x6), { dash: 1 })); void s; }
      const names = { 1: 'Left Shoulder', 3: 'Head', 5: 'Right Shoulder' };
      P.forEach((_, i) => names[i] && o.push(ptLabel(e, P, i, names[i], d.color)));
      return o;
    },
  });
  def('abcd', {
    name: 'ABCD Pattern', n: 4, min: 2, props: ['line'], defaults: { color: '#089981', width: 2 },
    geom(d, e) {
      const P = e.P, Q = d.pts, o = [PA(P.slice())];
      if (P.length >= 3) { o.push(L(...P[0], ...P[2], { dash: 1, width: 1 })); o.push(ratioText(e, P[0], P[2], R(Q[2].p - Q[1].p, Q[1].p - Q[0].p).toFixed(3))); }
      if (P.length >= 4) { o.push(L(...P[1], ...P[3], { dash: 1, width: 1 })); o.push(ratioText(e, P[1], P[3], R(Q[3].p - Q[2].p, Q[2].p - Q[1].p).toFixed(3))); }
      P.forEach((_, i) => o.push(ptLabel(e, P, i, 'ABCD'[i], d.color)));
      return o;
    },
  });
  def('trianglepattern', {
    name: 'Triangle Pattern', n: 4, min: 2, props: ['line', 'fill'], defaults: { color: '#9C27B0', width: 2, fill: true, bg: '#9C27B0', bgAlpha: 0.12 },
    geom(d, e) {
      const P = e.P, o = [];
      if (P.length >= 4 && d.fill) o.push(PA([P[0], P[1], P[3], P[2]], { closed: true, fill: rgba(d.bg || d.color, d.bgAlpha ?? 0.12), stroke: false }));
      o.push(PA(P.slice()));
      if (P.length >= 3) o.push(L(...ext(...P[0], ...P[2], false, true, e), { dash: 1, width: 1 }));
      if (P.length >= 4) o.push(L(...ext(...P[1], ...P[3], false, true, e), { dash: 1, width: 1 }));
      P.forEach((_, i) => o.push(ptLabel(e, P, i, 'ABCD'[i], d.color)));
      return o;
    },
  });
  def('threedrives', {
    name: 'Three Drives Pattern', n: 7, min: 2, props: ['line'], defaults: { color: '#2962FF', width: 2 },
    geom(d, e) {
      const P = e.P, Q = d.pts, o = [PA(P.slice())];
      const names = { 1: '1', 3: '2', 5: '3' };
      [[1, 3], [3, 5]].forEach(([a, b]) => { if (P.length > b) { o.push(L(...P[a], ...P[b], { dash: 1, width: 1 })); o.push(ratioText(e, P[a], P[b], R(Q[b].p - Q[b - 1].p, Q[a].p - Q[a - 1].p).toFixed(3))); } });
      P.forEach((_, i) => names[i] && o.push(ptLabel(e, P, i, names[i], d.color)));
      return o;
    },
  });
  function elliott(names, color) {
    return {
      n: names.length, min: 2, props: ['line'], defaults: { color, width: 2 },
      geom(d, e) { const P = e.P, o = [PA(P.slice())]; P.forEach((_, i) => i > 0 && o.push(T(P[i][0], P[i][1] + (ptUp(P, i) ? -8 : 8), names[i], { size: 13, color: d.color, bold: true, align: 'center', base: ptUp(P, i) ? 'bottom' : 'top', noHit: true }))); return o; },
    };
  }
  function ptUp(P, i) { const y = P[i][1], a = P[i - 1] ? P[i - 1][1] : null, b = P[i + 1] ? P[i + 1][1] : null; const ref = [a, b].filter((v) => v != null); return ref.length ? y <= Math.min(...ref) : true; }
  def('elliott_impulse', { name: 'Elliott Impulse Wave (12345)', ...elliott(['(0)', '(1)', '(2)', '(3)', '(4)', '(5)'], '#2962FF') });
  def('elliott_correction', { name: 'Elliott Correction Wave (ABC)', ...elliott(['(0)', '(A)', '(B)', '(C)'], '#089981') });
  def('elliott_triangle', { name: 'Elliott Triangle Wave (ABCDE)', ...elliott(['(0)', '(A)', '(B)', '(C)', '(D)', '(E)'], '#FF9800') });
  def('elliott_double', { name: 'Elliott Double Combo Wave (WXY)', ...elliott(['(0)', '(W)', '(X)', '(Y)'], '#9C27B0') });
  def('elliott_triple', { name: 'Elliott Triple Combo Wave (WXYXZ)', ...elliott(['(0)', '(W)', '(X)', '(Y)', '(X)', '(Z)'], '#F23645') });

  /* ---------- cycles ---------- */
  def('cyclic', {
    name: 'Cyclic Lines', props: ['line'], defaults: { color: '#2962FF', width: 1 },
    geom(d, e) {
      const [[x1], [x2]] = e.P, u = x2 - x1, o = [];
      if (Math.abs(u) < 3) return [L(x1, -10, x1, e.H + 10)];
      const k0 = Math.floor(-x1 / Math.abs(u)) - 1, k1 = Math.ceil((e.W - x1) / Math.abs(u)) + 1;
      for (let k = Math.max(k0, -400); k <= Math.min(k1, 400); k++) { const x = x1 + k * Math.abs(u); o.push(L(x, -10, x, e.H + 10, { noHit: k !== 0 && k !== 1, dash: k === 0 || k === 1 ? 0 : 0 })); }
      return o;
    },
  });
  def('timecycles', {
    name: 'Time Cycles', props: ['line', 'fill'], defaults: { color: '#9C27B0', width: 1, fill: true, bg: '#9C27B0', bgAlpha: 0.08 },
    geom(d, e) {
      const [[x1, y1], [x2, y2]] = e.P, u = Math.abs(x2 - x1), o = [];
      if (u < 3) return [L(x1, y1, x2, y2)];
      const ry = Math.max(Math.abs(y2 - y1), u / 2), start = Math.min(x1, x2);
      for (let k = -1; k < 200; k++) {
        const cx = start + u * k + u / 2; if (cx - u / 2 > e.W) break;
        if (cx + u / 2 < 0) continue;
        o.push(E(cx, y1, u / 2, ry, { a0: Math.PI, a1: 2 * Math.PI, fill: d.fill ? rgba(d.bg || d.color, d.bgAlpha ?? 0.08) : null, noHit: k !== 0 }));
      }
      o.push(L(-10, y1, e.W + 10, y1, { width: 1, dash: 2, noHit: true }));
      return o;
    },
  });
  def('sineline', {
    name: 'Sine Line', props: ['line'], defaults: { color: '#2962FF', width: 2 },
    geom(d, e) {
      const [[x1, y1], [x2, y2]] = e.P, hp = x2 - x1, m = (y1 + y2) / 2, a = (y1 - y2) / 2;
      if (Math.abs(hp) < 2) return [L(x1, y1, x2, y2)];
      const pts = []; for (let x = -10; x <= e.W + 10; x += 2) pts.push([x, m + a * Math.cos((Math.PI * (x - x1)) / hp)]);
      return [PA(pts)];
    },
  });

  /* ---------- forecasting & measurement ---------- */
  function position(isLong) {
    return {
      n: 2, props: ['position'], defaults: { color: '#787B86', width: 1, account: 1000, risk: 1, riskMode: 'percent', lot: 1 },
      onFinish(d) {
        const [e0, tg] = d.pts;
        let target = tg.p;
        if (isLong && target < e0.p) target = e0.p + (e0.p - target);
        if (!isLong && target > e0.p) target = e0.p - (target - e0.p);
        d.pts = [e0, { t: tg.t, p: target }, { t: tg.t, p: e0.p - (target - e0.p) }];
      },
      geom(d, e) {
        let Q = d.pts;
        if (Q.length < 3) { const s = Q[0].p - (Q[1].p - Q[0].p); Q = [Q[0], Q[1], { t: Q[1].t, p: s }]; }
        const ex = e.X(Q[0].t), ey = e.Y(Q[0].p), rx = e.X(Q[1].t), ty = e.Y(Q[1].p), sy = e.Y(Q[2].p);
        if ([ex, ey, rx, ty, sy].some((v) => v == null)) return [];
        const l = Math.min(ex, rx), r = Math.max(ex, rx);
        const entry = Q[0].p, target = Q[1].p, stop = Q[2].p;
        const o = [];
        o.push(PA([[l, ey], [r, ey], [r, ty], [l, ty]], { closed: true, fill: 'rgba(8,153,129,0.2)', stroke: false }));
        o.push(PA([[l, ey], [r, ey], [r, sy], [l, sy]], { closed: true, fill: 'rgba(242,54,69,0.2)', stroke: false }));
        // outcome from real bars: the trade is only activated once a bar trades through the
        // entry price (at/after the start time); only then are stop and target checked.
        const t0 = Math.min(Q[0].t, Q[1].t), t1 = Math.max(Q[0].t, Q[1].t);
        let outcome = null, last = null, hitT = null, fillT = null;
        for (const b of e.bars) {
          if (b.time < t0 - e.iv + 1) continue; if (b.time > t1) break;
          if (fillT == null) {
            if (b.low <= entry && b.high >= entry) fillT = Math.max(b.time, t0); else continue;
          }
          last = b;
          const hitTarget = isLong ? b.high >= target : b.low <= target, hitStop = isLong ? b.low <= stop : b.high >= stop;
          if (hitStop) { outcome = 'stop'; hitT = b.time; break; }
          if (hitTarget) { outcome = 'target'; hitT = b.time; break; }
        }
        const filled = fillT != null;
        const closeP = !filled ? null : outcome === 'target' ? target : outcome === 'stop' ? stop : last ? last.close : null;
        if (closeP != null) {
          const fx = Math.max(l, e.X(fillT) ?? l);
          const cy = e.Y(closeP), cx = hitT ? e.X(hitT) : last ? e.X(last.time) : r;
          o.push(PA([[fx, ey], [cx, ey], [cx, cy], [fx, cy]], { closed: true, fill: (isLong ? closeP >= entry : closeP <= entry) ? 'rgba(8,153,129,0.25)' : 'rgba(242,54,69,0.25)', stroke: false, noHit: true }));
          o.push(L(fx, ey, cx, cy, { color: e.text, width: 1, dash: 1, noHit: true }));
        }
        o.push(L(l, ey, r, ey, { color: '#787B86', width: 1 }));
        const riskAmt = d.riskMode === 'cash' ? +d.risk : (+d.account * +d.risk) / 100;
        const qty = riskAmt / (Math.abs(entry - stop) || 1e-12);
        const tAmt = Math.abs(target - entry) * qty, sAmt = Math.abs(stop - entry) * qty;
        const tp = ((target - entry) / entry) * 100, sp = ((stop - entry) / entry) * 100;
        const rr = Math.abs(target - entry) / (Math.abs(stop - entry) || 1e-12);
        const mx = (l + r) / 2;
        const pip = e.pip;
        if (!(e.sel || e.hover || e.creating)) return o;
        o.push(label(mx, ty + (ty < ey ? -12 : 12), `Target: ${e.fmt(target)} (${tp.toFixed(3)}%) ${Math.round(Math.abs(target - entry) / pip)}, Amount: ${tAmt.toFixed(2)}`, '#089981'));
        o.push(label(mx, sy + (sy > ey ? 12 : -12), `Stop: ${e.fmt(stop)} (${sp.toFixed(3)}%) ${Math.round(Math.abs(stop - entry) / pip)}, Amount: ${sAmt.toFixed(2)}`, '#F23645'));
        {
          const status = !filled ? 'Waiting for entry' : outcome === 'target' ? 'Closed (target hit)' : outcome === 'stop' ? 'Closed (stop hit)' : 'Open';
          const pnl = closeP != null ? (closeP - entry) * qty * (isLong ? 1 : -1) : 0;
          o.push(label(mx, ey + (ty < ey ? 14 : -14), `${isLong ? 'Long' : 'Short'} · ${status} P&L: ${pnl.toFixed(2)}, Qty: ${qty < 1 ? qty.toPrecision(3) : qty.toFixed(2)}\nRisk/Reward Ratio: ${rr.toFixed(2)}`, !filled ? '#787B86' : closeP != null && (isLong ? closeP >= entry : closeP <= entry) ? '#089981' : '#F23645', { base: ty < ey ? 'top' : 'bottom' }));
        }
        return o;
      },
      handles(d, e) {
        const Q = d.pts; if (Q.length < 3) return e.P;
        return [[e.X(Q[0].t), e.Y(Q[0].p)], [e.X(Q[0].t), e.Y(Q[1].p)], [e.X(Q[0].t), e.Y(Q[2].p)], [e.X(Q[1].t), e.Y(Q[0].p)]];
      },
      dragHandle(d, e, h, pt, orig) {
        if (h === 0) { const dp = pt.p - orig[0].p, dt = pt.t - orig[0].t; d.pts[0] = { t: pt.t, p: pt.p }; d.pts[1] = { t: orig[1].t + dt, p: orig[1].p + dp }; d.pts[2] = { t: orig[2].t + dt, p: orig[2].p + dp }; }
        else if (h === 1) { const ok = isLong ? pt.p > d.pts[0].p : pt.p < d.pts[0].p; if (ok) d.pts[1].p = pt.p; }
        else if (h === 2) { const ok = isLong ? pt.p < d.pts[0].p : pt.p > d.pts[0].p; if (ok) d.pts[2].p = pt.p; }
        else if (h === 3) { if (pt.t > d.pts[0].t) d.pts[1].t = d.pts[2].t = pt.t; }
      },
    };
  }
  def('longpos', { name: 'Long Position', ...position(true) });
  def('shortpos', { name: 'Short Position', ...position(false) });
  def('forecast', {
    name: 'Forecast', props: ['line'], defaults: { color: '#2962FF', width: 2 },
    geom(d, e) {
      const [[x1, y1], [x2, y2]] = e.P, Q = d.pts, o = [];
      o.push(L(x1, y1, x2, y2), head(x1, y1, x2, y2, 12, { color: d.color }), E(x1, y1, 5, 5, { fill: d.color, noHit: true }));
      const m = e.info(Q[0], Q[1]);
      let status = 'In progress';
      const up = Q[1].p >= Q[0].p;
      for (const b of e.bars) { if (b.time <= Q[0].t) continue; if (b.time > Q[1].t) break; if (up ? b.high >= Q[1].p : b.low <= Q[1].p) { status = 'Success'; break; } }
      if (status !== 'Success' && e.bars.length && e.bars[e.bars.length - 1].time >= Q[1].t) status = 'Failure';
      const col = status === 'Success' ? '#089981' : status === 'Failure' ? '#F23645' : '#2962FF';
      o.push(label(x2, y2 + (up ? -16 : 16), `${e.fmtSigned(m.dp)} (${m.pct.toFixed(2)}%)\n${m.bars} bars, ${m.span}\n${status}`, col, { base: up ? 'bottom' : 'top' }));
      return o;
    },
  });
  def('barspattern', {
    name: 'Bars Pattern', props: ['line'], defaults: { color: '#2962FF', width: 1, mode: 'hl', mirror: false, flip: false },
    geom(d, e) {
      const [[x1, y1], [x2, y2]] = e.P, Q = d.pts, ta = Math.min(Q[0].t, Q[1].t), tb = Math.max(Q[0].t, Q[1].t);
      const src = e.bars.filter((b) => b.time >= ta && b.time <= tb);
      const o = [PA([[Math.min(x1, x2), 0], [Math.max(x1, x2), 0], [Math.max(x1, x2), e.H], [Math.min(x1, x2), e.H]], { closed: true, fill: rgba(d.color, 0.05), stroke: false, noHit: true })];
      if (!src.length) return o.concat([L(x1, y1, x2, y2)]);
      const sp = e.spacing, base = src[0].open, shift = Q[1].p - base, x0 = Math.max(x1, x2) + sp;
      const lo = Math.min(...src.map((b) => b.low)), hi = Math.max(...src.map((b) => b.high));
      const tr = (p) => { let v = p; if (d.flip) v = hi + lo - v; return e.Y(v + shift); };
      const seq = d.mirror ? src.slice().reverse() : src;
      const w = Math.max(1, sp * 0.35);
      const pts = [];
      seq.forEach((b, i) => {
        const x = x0 + i * sp;
        if (d.mode === 'line') { pts.push([x, tr(b.close)]); return; }
        const o1 = tr(b.open), c1 = tr(b.close), h1 = tr(b.high), l1 = tr(b.low);
        o.push(L(x, h1, x, l1, { color: rgba(d.color, 0.7), width: 1 }));
        o.push(PA([[x - w, o1], [x + w, o1], [x + w, c1], [x - w, c1]], { closed: true, fill: rgba(d.color, 0.45), color: rgba(d.color, 0.8), width: 1 }));
      });
      if (pts.length) o.push(PA(pts, { color: rgba(d.color, 0.8) }));
      return o;
    },
  });
  def('ghostfeed', {
    name: 'Ghost Feed', n: 0, props: ['line'], defaults: { color: '#2962FF', width: 1 },
    geom(d, e) {
      const P = e.P.slice().sort((a, b) => a[0] - b[0]), o = [PA(e.P.slice(), { dash: 1, width: 1, color: rgba(d.color, 0.5) })];
      if (P.length < 2) return o;
      const sp = Math.max(3, e.spacing), w = Math.max(1, sp * 0.35);
      const yAt = (x) => { for (let i = 1; i < P.length; i++) if (x <= P[i][0]) { const a = P[i - 1], b = P[i]; return a[1] + ((x - a[0]) * (b[1] - a[1])) / ((b[0] - a[0]) || 1); } return P[P.length - 1][1]; };
      let prev = P[0][1];
      for (let x = P[0][0] + sp; x <= P[P.length - 1][0] + 0.1; x += sp) {
        const c = yAt(x), up = c <= prev, wick = Math.max(2, Math.abs(c - prev) * 0.35);
        o.push(L(x, Math.min(prev, c) - wick, x, Math.max(prev, c) + wick, { color: up ? 'rgba(8,153,129,0.6)' : 'rgba(242,54,69,0.6)', width: 1, noHit: true }));
        o.push(PA([[x - w, prev], [x + w, prev], [x + w, c], [x - w, c]], { closed: true, fill: up ? 'rgba(8,153,129,0.45)' : 'rgba(242,54,69,0.45)', stroke: false }));
        prev = c;
      }
      return o;
    },
  });
  def('projection', {
    name: 'Projection', n: 3, min: 2, props: ['line', 'fill'], defaults: { color: '#2962FF', width: 1, fill: true, bg: '#2962FF', bgAlpha: 0.12 },
    geom(d, e) {
      const P = e.P, Q = d.pts, o = [];
      if (P.length >= 3 && d.fill) o.push(PA(P.slice(), { closed: true, fill: rgba(d.bg || d.color, d.bgAlpha ?? 0.12), stroke: false }));
      o.push(PA(P.slice()));
      if (P.length >= 3) {
        const r1 = Math.hypot(P[0][0] - P[1][0], P[0][1] - P[1][1]);
        const a0 = Math.atan2(P[0][1] - P[1][1], P[0][0] - P[1][0]), a2 = Math.atan2(P[2][1] - P[1][1], P[2][0] - P[1][0]);
        o.push(E(P[1][0], P[1][1], r1, r1, { a0: Math.min(a0, a2), a1: Math.max(a0, a2), dash: 1, width: 1, noHit: true }));
        o.push(label(P[2][0], P[2][1] - 14, `${(R(Q[2].p - Q[1].p, Q[1].p - Q[0].p) * 100).toFixed(1)}%  ${e.fmtSigned(Q[2].p - Q[1].p)}`, d.color, { base: 'bottom' }));
      }
      return o;
    },
  });
  def('anchoredvwap', {
    name: 'Anchored VWAP', n: 1, props: ['line'], defaults: { color: '#2962FF', width: 2, bands: true },
    geom(d, e) {
      const t0 = d.pts[0].t, pts = [], up = [], dn = [];
      let n = 0, sum = 0, sum2 = 0;
      for (const b of e.bars) {
        if (b.time < t0) continue;
        const tp = (b.high + b.low + b.close) / 3; n++; sum += tp; sum2 += tp * tp;
        const v = sum / n, sd = Math.sqrt(Math.max(0, sum2 / n - v * v));
        const x = e.X(b.time); pts.push([x, e.Y(v)]); up.push([x, e.Y(v + sd)]); dn.push([x, e.Y(v - sd)]);
      }
      const [[x, y]] = e.P, o = [E(x, y, 4, 4, { fill: d.color })];
      if (pts.length) {
        if (d.bands) { o.push(PA(up, { width: 1, color: rgba(d.color, 0.5), noHit: true }), PA(dn, { width: 1, color: rgba(d.color, 0.5), noHit: true })); }
        o.push(PA(pts));
        const lp = pts[pts.length - 1];
        o.push(T(lp[0] + 6, lp[1], 'VWAP', { size: 11, color: d.color, align: 'left', base: 'middle', noHit: true }));
      }
      return o;
    },
  });
  def('fixedrangevp', {
    name: 'Fixed Range Volume Profile', props: ['line'], defaults: { color: '#2962FF', width: 1, rows: 24, va: 70 },
    geom(d, e) {
      const Q = d.pts, ta = Math.min(Q[0].t, Q[1].t), tb = Math.max(Q[0].t, Q[1].t);
      const [[x1], [x2]] = e.P, l = Math.min(x1, x2), r = Math.max(x1, x2);
      const src = e.bars.filter((b) => b.time >= ta && b.time <= tb);
      const o = [PA([[l, 0], [r, 0], [r, e.H], [l, e.H]], { closed: true, fill: rgba(d.color, 0.04), color: rgba(d.color, 0.3), width: 1 })];
      if (!src.length) return o;
      const lo = Math.min(...src.map((b) => b.low)), hi = Math.max(...src.map((b) => b.high)), rows = Math.max(4, +d.rows || 24), step = (hi - lo) / rows || 1;
      // Deriv candles have no volume: weight each bar by its range share per row (time-at-price profile)
      const vol = new Array(rows).fill(0);
      for (const b of src) { const span = b.high - b.low || step; for (let i = 0; i < rows; i++) { const a = lo + i * step, c = a + step; const ov = Math.max(0, Math.min(c, b.high) - Math.max(a, b.low)); vol[i] += (b.high === b.low ? (b.close >= a && b.close <= c ? 1 : 0) : ov / span); } }
      const maxV = Math.max(...vol) || 1, poc = vol.indexOf(maxV), total = vol.reduce((s, v) => s + v, 0);
      const inVA = new Set([poc]); let acc = vol[poc], lo2 = poc, hi2 = poc;
      while (acc < total * (d.va / 100) && (lo2 > 0 || hi2 < rows - 1)) { const a = lo2 > 0 ? vol[lo2 - 1] : -1, b = hi2 < rows - 1 ? vol[hi2 + 1] : -1; if (b >= a) { hi2++; acc += vol[hi2]; inVA.add(hi2); } else { lo2--; acc += vol[lo2]; inVA.add(lo2); } }
      const maxW = (r - l) * 0.35 || 60;
      for (let i = 0; i < rows; i++) {
        const ya = e.Y(lo + i * step), yb = e.Y(lo + (i + 1) * step), w = (vol[i] / maxV) * maxW;
        o.push(PA([[l, ya - 0.5], [l + w, ya - 0.5], [l + w, yb + 0.5], [l, yb + 0.5]], { closed: true, fill: inVA.has(i) ? 'rgba(41,98,255,0.45)' : 'rgba(41,98,255,0.18)', stroke: false, noHit: true }));
      }
      const py = e.Y(lo + (poc + 0.5) * step);
      o.push(L(l, py, r, py, { color: '#F23645', width: 2, noHit: true }), T(r - 4, py - 3, 'POC', { size: 10, color: '#F23645', align: 'right', base: 'bottom', noHit: true }));
      return o;
    },
  });

  function measureBox(kind) {
    return {
      props: ['line'], defaults: { color: '#2962FF', width: 1 },
      geom(d, e) {
        const [[x1, y1], [x2, y2]] = e.P, Q = d.pts;
        const up = kind === 'daterange' ? x2 >= x1 : Q[1].p >= Q[0].p, col = up ? '#2962FF' : '#F23645';
        const o = [PA([[x1, y1], [x2, y1], [x2, y2], [x1, y2]], { closed: true, fill: rgba(col, 0.15), stroke: false })];
        const lc = { color: col, width: 1 };
        if (kind !== 'daterange') { o.push(L(Math.min(x1, x2), y1, Math.max(x1, x2), y1, lc), L(Math.min(x1, x2), y2, Math.max(x1, x2), y2, lc)); const cx = (x1 + x2) / 2; o.push(L(cx, y1, cx, y2, lc), head(cx, y1, cx, y2, 8, { color: col })); }
        if (kind !== 'pricerange') { o.push(L(x1, Math.min(y1, y2), x1, Math.max(y1, y2), lc), L(x2, Math.min(y1, y2), x2, Math.max(y1, y2), lc)); const cy = (y1 + y2) / 2; o.push(L(x1, cy, x2, cy, lc), head(x1, cy, x2, cy, 8, { color: col })); }
        const m = e.info(Q[0], Q[1]);
        const txt = kind === 'pricerange' ? `${e.fmtSigned(m.dp)} (${m.pct.toFixed(2)}%) ${Math.round(m.pips)}` : kind === 'daterange' ? `${m.bars} bars, ${m.span}` : `${e.fmtSigned(m.dp)} (${m.pct.toFixed(2)}%) ${Math.round(m.pips)}\n${m.bars} bars, ${m.span}`;
        const below = kind === 'daterange' ? true : !up;
        o.push(label((x1 + x2) / 2, below ? Math.max(y1, y2) + 8 : Math.min(y1, y2) - 8, txt, col, { base: below ? 'top' : 'bottom' }));
        return o;
      },
    };
  }
  def('pricerange', { name: 'Price Range', ...measureBox('pricerange') });
  def('daterange', { name: 'Date Range', ...measureBox('daterange') });
  def('datepricerange', { name: 'Date and Price Range', ...measureBox('datepricerange') });

  /* ---------- geometric shapes ---------- */
  def('brush', { name: 'Brush', n: -1, props: ['line'], defaults: { color: '#2962FF', width: 2 }, geom(d, e) { return [PA(e.P.slice())]; }, handles() { return []; } });
  def('highlighter', { name: 'Highlighter', n: -1, props: ['line'], defaults: { color: '#FFEB3B', width: 14 }, geom(d, e) { return [PA(e.P.slice(), { color: rgba(d.color, 0.45), cap: 'round' })]; }, handles() { return []; } });
  def('arrowmarker', {
    name: 'Arrow Marker', props: ['line', 'text'], defaults: { color: '#2962FF', width: 1 },
    geom(d, e) {
      const [[x1, y1], [x2, y2]] = e.P, a = Math.atan2(y2 - y1, x2 - x1), len = Math.hypot(x2 - x1, y2 - y1);
      const hl = Math.min(22, len * 0.45), sw = 5, hw = 13;
      const rot = (x, y) => [x1 + x * Math.cos(a) - y * Math.sin(a), y1 + x * Math.sin(a) + y * Math.cos(a)];
      const shape = [rot(0, -sw), rot(len - hl, -sw), rot(len - hl, -hw), rot(len, 0), rot(len - hl, hw), rot(len - hl, sw), rot(0, sw)];
      const o = [PA(shape, { closed: true, fill: d.color, stroke: false })];
      if (d.text) o.push(T(x1 - Math.cos(a) * 8, y1 - Math.sin(a) * 8, d.text, { size: d.fontSize || 14, color: d.textColor || d.color, align: Math.cos(a) >= 0 ? 'right' : 'left', base: 'middle' }));
      return o;
    },
  });
  def('arrow', { name: 'Arrow', props: ['line', 'text'], defaults: { color: '#2962FF', width: 2 }, geom(d, e) { const [[x1, y1], [x2, y2]] = e.P, o = [L(x1, y1, x2, y2), head(x1, y1, x2, y2, 10 + d.width * 2, { color: d.color })]; lineText(o, d, x1, y1, x2, y2); return o; } });
  function markArrow(up) {
    return {
      n: 1, props: ['line', 'text'], defaults: { color: up ? '#089981' : '#F23645', width: 1 },
      geom(d, e) {
        const [[x, y]] = e.P, s = up ? 1 : -1;
        const shape = [[x, y], [x + 11, y + 13 * s], [x + 4, y + 13 * s], [x + 4, y + 28 * s], [x - 4, y + 28 * s], [x - 4, y + 13 * s], [x - 11, y + 13 * s]];
        const o = [PA(shape, { closed: true, fill: d.color, stroke: false })];
        if (d.text) o.push(T(x, y + 34 * s, d.text, { size: d.fontSize || 14, color: d.textColor || d.color, align: 'center', base: up ? 'top' : 'bottom' }));
        return o;
      },
    };
  }
  def('arrowup', { name: 'Arrow Mark Up', ...markArrow(true) });
  def('arrowdown', { name: 'Arrow Mark Down', ...markArrow(false) });
  def('rect', {
    name: 'Rectangle', props: ['line', 'fill', 'text', 'extH'], hotkey: 'Alt + Shift + R', defaults: { color: '#9C27B0', width: 2, fill: true, bg: '#9C27B0', bgAlpha: 0.2 },
    geom(d, e) {
      let [[x1, y1], [x2, y2]] = e.P;
      let l = Math.min(x1, x2), r = Math.max(x1, x2); if (d.extLeft) l = -10; if (d.extRight) r = e.W + 10;
      const t = Math.min(y1, y2), b = Math.max(y1, y2);
      const o = [PA([[l, t], [r, t], [r, b], [l, b]], { closed: true, fill: d.fill ? rgba(d.bg || d.color, d.bgAlpha ?? 0.2) : null })];
      if (d.middle) o.push(L(l, (t + b) / 2, r, (t + b) / 2, { dash: 1, width: 1 }));
      boxText(o, d, (l + r) / 2, (t + b) / 2);
      return o;
    },
    handles(d, e) { const [[x1, y1], [x2, y2]] = e.P; return [[x1, y1], [x2, y2], [x1, y2], [x2, y1], [(x1 + x2) / 2, y1], [(x1 + x2) / 2, y2], [x1, (y1 + y2) / 2], [x2, (y1 + y2) / 2]]; },
    dragHandle(d, e, h, pt) {
      if (h === 0) d.pts[0] = pt; else if (h === 1) d.pts[1] = pt;
      else if (h === 2) { d.pts[0].t = pt.t; d.pts[1].p = pt.p; } else if (h === 3) { d.pts[1].t = pt.t; d.pts[0].p = pt.p; }
      else if (h === 4) d.pts[0].p = pt.p; else if (h === 5) d.pts[1].p = pt.p; else if (h === 6) d.pts[0].t = pt.t; else if (h === 7) d.pts[1].t = pt.t;
    },
  });
  def('rotatedrect', {
    name: 'Rotated Rectangle', n: 3, min: 2, props: ['line', 'fill'], defaults: { color: '#9C27B0', width: 2, fill: true, bg: '#9C27B0', bgAlpha: 0.2 },
    geom(d, e) {
      const [a, b, c] = e.P;
      if (!c) return [L(...a, ...b)];
      const dx = b[0] - a[0], dy = b[1] - a[1], len = Math.hypot(dx, dy) || 1, nx = -dy / len, ny = dx / len;
      const w = (c[0] - a[0]) * nx + (c[1] - a[1]) * ny;
      return [PA([a, b, [b[0] + nx * w, b[1] + ny * w], [a[0] + nx * w, a[1] + ny * w]], { closed: true, fill: d.fill ? rgba(d.bg || d.color, d.bgAlpha ?? 0.2) : null })];
    },
  });
  def('path', { name: 'Path', n: 0, props: ['line'], defaults: { color: '#2962FF', width: 2 }, geom(d, e) { const P = e.P, o = [PA(P.slice())]; if (P.length >= 2) o.push(head(...P[P.length - 2], ...P[P.length - 1], 10 + d.width * 2, { color: d.color })); return o; } });
  def('circle', {
    name: 'Circle', props: ['line', 'fill', 'text'], defaults: { color: '#FF9800', width: 2, fill: true, bg: '#FF9800', bgAlpha: 0.2 },
    geom(d, e) { const [a, b] = e.P, r = dist(a, b), o = [E(a[0], a[1], r, r, { fill: d.fill ? rgba(d.bg || d.color, d.bgAlpha ?? 0.2) : null })]; boxText(o, d, a[0], a[1]); return o; },
  });
  def('ellipse', {
    name: 'Ellipse', props: ['line', 'fill', 'text'], defaults: { color: '#F23645', width: 2, fill: true, bg: '#F23645', bgAlpha: 0.2 },
    geom(d, e) { const [[x1, y1], [x2, y2]] = e.P, o = [E((x1 + x2) / 2, (y1 + y2) / 2, Math.abs(x2 - x1) / 2, Math.abs(y2 - y1) / 2, { fill: d.fill ? rgba(d.bg || d.color, d.bgAlpha ?? 0.2) : null })]; boxText(o, d, (x1 + x2) / 2, (y1 + y2) / 2); return o; },
  });
  def('polyline', {
    name: 'Polyline', n: 0, props: ['line', 'fill'], defaults: { color: '#2962FF', width: 2, fill: true, bg: '#2962FF', bgAlpha: 0.2 },
    geom(d, e) { const P = e.P, closed = !!d.closed; return [PA(P.slice(), { closed, fill: closed && d.fill ? rgba(d.bg || d.color, d.bgAlpha ?? 0.2) : null })]; },
  });
  def('triangle', {
    name: 'Triangle', n: 3, min: 2, props: ['line', 'fill'], defaults: { color: '#089981', width: 2, fill: true, bg: '#089981', bgAlpha: 0.2 },
    geom(d, e) { const P = e.P; return [PA(P.slice(), { closed: P.length === 3, fill: P.length === 3 && d.fill ? rgba(d.bg || d.color, d.bgAlpha ?? 0.2) : null })]; },
  });
  def('arc', {
    name: 'Arc', n: 3, min: 2, props: ['line', 'fill'], defaults: { color: '#FF9800', width: 2, fill: true, bg: '#FF9800', bgAlpha: 0.2 },
    geom(d, e) {
      const [a, b, c] = e.P;
      if (!c) return [L(...a, ...b)];
      const m = mid(a, b), ctrl = [2 * c[0] - m[0], 2 * c[1] - m[1]];
      return [PA(quad(a, ctrl, b), { closed: !!d.fill, fill: d.fill ? rgba(d.bg || d.color, d.bgAlpha ?? 0.2) : null })];
    },
    handles(d, e) { return e.P; },
  });
  def('curve', {
    name: 'Curve', n: 3, min: 2, props: ['line'], defaults: { color: '#2962FF', width: 2 },
    geom(d, e) { const [a, b, c] = e.P; if (!c) return [L(...a, ...b)]; return [PA(quad(a, c, b)), L(...a, ...c, { width: 1, dash: 2, color: rgba(d.color, 0.5), noHit: true, onlySel: true }), L(...b, ...c, { width: 1, dash: 2, color: rgba(d.color, 0.5), noHit: true, onlySel: true })]; },
  });
  def('doublecurve', {
    name: 'Double Curve', n: 4, min: 2, props: ['line'], defaults: { color: '#2962FF', width: 2 },
    geom(d, e) { const [a, b, c1, c2] = e.P; if (!c1) return [L(...a, ...b)]; const k2 = c2 || c1; return [PA(cubic(a, c1, k2, b)), L(...a, ...c1, { width: 1, dash: 2, color: rgba(d.color, 0.5), noHit: true, onlySel: true }), L(...b, ...k2, { width: 1, dash: 2, color: rgba(d.color, 0.5), noHit: true, onlySel: true })]; },
  });

  /* ---------- annotation ---------- */
  const TEXT_DEF = { color: '#2962FF', width: 1, text: '', fontSize: 14, textColor: null, bold: false, italic: false };
  const tc = (d, e) => d.textColor || (d.color === '#2962FF' && d.type === 'text' ? e.text : d.color);
  def('text', {
    name: 'Text', n: 1, props: ['text', 'textBox'], textOnCreate: true, defaults: { ...TEXT_DEF, color: '#2962FF', bgOn: false, bg: '#2962FF', bgAlpha: 0.15, borderOn: false },
    geom(d, e) { const [[x, y]] = e.P; return [T(x, y, d.text || 'Text', { size: d.fontSize, color: d.textColor || e.text, bold: d.bold, italic: d.italic, align: 'left', base: 'top', bg: d.bgOn ? rgba(d.bg, d.bgAlpha ?? 0.15) : null, border: d.borderOn ? d.color : null, pad: d.bgOn || d.borderOn ? 6 : 2, radius: 3 })]; },
  });
  def('anchoredtext', {
    name: 'Anchored Text', n: 1, screen: true, props: ['text', 'textBox'], textOnCreate: true, defaults: { ...TEXT_DEF, bgOn: false, bg: '#2962FF', bgAlpha: 0.15, borderOn: false },
    geom(d, e) { const [[x, y]] = e.P; return [T(x, y, d.text || 'Text', { size: d.fontSize, color: d.textColor || e.text, bold: d.bold, italic: d.italic, align: 'left', base: 'top', bg: d.bgOn ? rgba(d.bg, d.bgAlpha ?? 0.15) : null, border: d.borderOn ? d.color : null, pad: d.bgOn || d.borderOn ? 6 : 2, radius: 3 })]; },
  });
  function noteGeom(d, e) {
    const [[x, y]] = e.P, o = [];
    // pin
    o.push(E(x, y - 14, 9, 9, { fill: d.color, stroke: false }), PA([[x - 5, y - 8], [x + 5, y - 8], [x, y]], { closed: true, fill: d.color, stroke: false }), E(x, y - 14, 3.5, 3.5, { fill: '#fff', stroke: false, noHit: true }));
    if (e.sel || e.hover || d.alwaysShow) o.push(T(x + 14, y - 28, d.text || 'Note', { size: d.fontSize || 14, color: d.textColor || e.text, bg: e.panel, border: d.color, pad: 8, radius: 4, align: 'left', base: 'top', maxW: 260 }));
    return o;
  }
  def('note', { name: 'Note', n: 1, props: ['text', 'note'], textOnCreate: true, defaults: { ...TEXT_DEF, color: '#2962FF' }, geom: noteGeom });
  def('anchorednote', { name: 'Anchored Note', n: 1, screen: true, props: ['text', 'note'], textOnCreate: true, defaults: { ...TEXT_DEF, color: '#2962FF' }, geom: noteGeom });
  def('signpost', {
    name: 'Signpost', n: 1, props: ['text'], textOnCreate: true, defaults: { ...TEXT_DEF, color: '#2962FF', textColor: '#ffffff' },
    geom(d, e) {
      const [[x, y]] = e.P, b = e.barAt(d.pts[0].t), above = !b || d.pts[0].p >= (b.high + b.low) / 2;
      const ay = b ? e.Y(above ? b.high : b.low) : y, ly = ay + (above ? -50 : 50);
      return [L(x, ay + (above ? -4 : 4), x, ly, { width: 1 }), T(x, ly, d.text || 'Signpost', { size: d.fontSize || 14, color: d.textColor || '#fff', bg: d.color, pad: 6, radius: 12, align: 'center', base: above ? 'bottom' : 'top' })];
    },
  });
  def('callout', {
    name: 'Callout', props: ['text'], textOnCreate: true, defaults: { ...TEXT_DEF, color: '#2962FF', textColor: '#ffffff' },
    geom(d, e) {
      const [[x1, y1], [x2, y2]] = e.P;
      return [PA([[x1, y1], [x2 - 8, y2], [x2 + 8, y2]], { closed: true, fill: d.color, stroke: false }), T(x2, y2, d.text || 'Callout', { size: d.fontSize || 14, color: d.textColor || '#fff', bg: d.color, pad: 8, radius: 6, align: 'center', base: 'middle', maxW: 260 })];
    },
  });
  def('comment', {
    name: 'Comment', n: 1, props: ['text'], textOnCreate: true, defaults: { ...TEXT_DEF, color: '#2962FF', textColor: '#ffffff' },
    geom(d, e) {
      const [[x, y]] = e.P;
      return [PA([[x, y], [x + 4, y - 12], [x + 16, y - 12]], { closed: true, fill: d.color, stroke: false }), T(x, y - 10, d.text || 'Comment', { size: d.fontSize || 14, color: d.textColor || '#fff', bg: d.color, pad: 8, radius: 10, align: 'left', base: 'bottom', maxW: 260 })];
    },
  });
  def('pricelabel', {
    name: 'Price Label', n: 1, props: ['text'], defaults: { ...TEXT_DEF, color: '#2962FF', textColor: '#ffffff' },
    geom(d, e) { const [[x, y]] = e.P; return [PA([[x, y], [x + 6, y - 10], [x + 14, y - 10]], { closed: true, fill: d.color, stroke: false }), T(x + 2, y - 8, d.text || e.fmt(d.pts[0].p), { size: d.fontSize || 13, color: d.textColor || '#fff', bg: d.color, pad: 6, radius: 4, align: 'left', base: 'bottom' })]; },
  });
  def('pricenote', {
    name: 'Price Note', props: ['line', 'text'], defaults: { ...TEXT_DEF, color: '#2962FF', width: 1, textColor: '#ffffff' },
    geom(d, e) { const [[x1, y1], [x2, y2]] = e.P; return [E(x1, y1, 3, 3, { fill: d.color }), L(x1, y1, x2, y2), T(x2, y2, d.text || e.fmt(d.pts[0].p), { size: d.fontSize || 13, color: d.textColor || '#fff', bg: d.color, pad: 6, radius: 4, align: x2 >= x1 ? 'left' : 'right', base: 'middle' })]; },
  });
  def('flagmark', {
    name: 'Flag Mark', n: 1, props: ['line'], defaults: { color: '#F23645', width: 1 },
    geom(d, e) { const [[x, y]] = e.P; return [L(x, y, x, y - 26, { width: 2 }), PA([[x, y - 26], [x + 16, y - 21], [x, y - 15]], { closed: true, fill: d.color, stroke: false })]; },
  });
  def('emoji', {
    name: 'Icon', n: 1, props: ['emoji'], defaults: { color: '#131722', width: 1, text: '🚀', fontSize: 28 },
    geom(d, e) { const [[x, y]] = e.P; return [T(x, y, d.text || '🚀', { size: d.fontSize || 28, color: e.text, align: 'center', base: 'middle', emoji: true })]; },
  });

  /* ---------- toolbar groups (TradingView order) ---------- */
  const GROUPS = [
    { id: 'cursor', title: 'Cursors', sections: [{ items: ['cross', 'dot', 'arrowcur', 'demo', 'eraser'] }] },
    { id: 'lines', title: 'Trend line tools', sections: [
      { title: 'Lines', items: ['trend', 'ray', 'infoline', 'extended', 'trendangle', 'hline', 'hray', 'vline', 'crossline'] },
      { title: 'Channels', items: ['channel', 'regression', 'flattop', 'disjoint'] },
      { title: 'Pitchforks', items: ['pitchfork', 'schiff', 'modschiff', 'insidepitchfork'] },
    ] },
    { id: 'fib', title: 'Gann and Fibonacci tools', sections: [
      { title: 'Fibonacci', items: ['fib', 'fibext', 'fibchannel', 'fibtimezone', 'fibfan', 'fibtime', 'fibcircles', 'fibspiral', 'fibarcs', 'fibwedge', 'pitchfan'] },
      { title: 'Gann', items: ['gannbox', 'gannsquarefixed', 'gannsquare', 'gannfan'] },
    ] },
    { id: 'patterns', title: 'Patterns', sections: [
      { title: 'Chart patterns', items: ['xabcd', 'cypher', 'headshoulders', 'abcd', 'trianglepattern', 'threedrives'] },
      { title: 'Elliott waves', items: ['elliott_impulse', 'elliott_correction', 'elliott_triangle', 'elliott_double', 'elliott_triple'] },
      { title: 'Cycles', items: ['cyclic', 'timecycles', 'sineline'] },
    ] },
    { id: 'forecast', title: 'Forecasting and measurement tools', sections: [
      { title: 'Forecasting', items: ['longpos', 'shortpos', 'forecast', 'barspattern', 'ghostfeed', 'projection'] },
      { title: 'Volume-based', items: ['anchoredvwap', 'fixedrangevp'] },
      { title: 'Measurer', items: ['pricerange', 'daterange', 'datepricerange'] },
    ] },
    { id: 'shapes', title: 'Geometric shapes', sections: [
      { title: 'Brushes', items: ['brush', 'highlighter'] },
      { title: 'Arrows', items: ['arrowmarker', 'arrow', 'arrowup', 'arrowdown'] },
      { title: 'Shapes', items: ['rect', 'rotatedrect', 'path', 'circle', 'ellipse', 'polyline', 'triangle', 'arc', 'curve', 'doublecurve'] },
    ] },
    { id: 'annotation', title: 'Annotation tools', sections: [
      { title: 'Text & notes', items: ['text', 'anchoredtext', 'note', 'anchorednote', 'signpost', 'callout', 'comment', 'pricelabel', 'pricenote', 'flagmark'] },
    ] },
    { id: 'icons', title: 'Icons', emoji: true, sections: [{ items: ['emoji'] }] },
  ];

  const EMOJI_SETS = {
    Emojis: ['😀', '😂', '😍', '😎', '🤔', '😱', '😭', '😡', '🤑', '🥳', '😴', '🤯', '👍', '👎', '👏', '🙏', '💪', '👀', '🔥', '💯', '🚀', '🌙', '⭐', '⚡', '💰', '💎', '🐂', '🐻', '🐳', '🦄', '🎯', '🏆'],
    Symbols: ['✅', '❌', '⚠️', '⛔', '❗', '❓', '⏰', '📌', '📍', '🔔', '🔒', '🔑', '📈', '📉', '📊', '💹', '⬆️', '⬇️', '➡️', '⬅️', '↗️', '↘️', '🔺', '🔻', '🟢', '🔴', '🟡', '🔵', '⚪', '⚫', '★', '♦'],
    Stickers: ['🏁', '🚩', '🎉', '💥', '🌋', '🧨', '💣', '🪙', '💵', '🏦', '🤖', '🧠', '🛑', '🚨', '🧲', '🔮'],
  };

  window.TD = window.TD || {};
  Object.assign(window.TD, { TOOLS, TOOL_GROUPS: GROUPS, EMOJI_SETS, toolRgba: rgba, TOOL_FONT: FONT });
})();
