/* tradingdesk — drawing engine
 * Renders TD.TOOLS primitives on a canvas overlay, handles creation / selection /
 * dragging / editing, undo-redo history (persisted per symbol) and clipboard.
 */
(function () {
  const TOOLS = () => TD.TOOLS;
  const FONT = () => TD.TOOL_FONT;
  const uid = () => Math.random().toString(36).slice(2, 10);
  const clone = (o) => JSON.parse(JSON.stringify(o));
  const STYLE_KEYS = ['color', 'width', 'dash', 'fill', 'bg', 'bgAlpha', 'fontSize', 'textColor', 'bold', 'italic', 'extLeft', 'extRight', 'levels', 'showLabels', 'showPrices', 'showPrice', 'showStats', 'middle', 'bgOn', 'borderOn', 'account', 'risk', 'riskMode', 'dev', 'reverse', 'textPos', 'angles', 'bands', 'rows', 'va', 'mode', 'mirror', 'flip', 'alwaysShow'];
  const pad2 = (n) => String(n).padStart(2, '0');
  const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  const DAY = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

  function distToSeg(px, py, x1, y1, x2, y2) {
    const dx = x2 - x1, dy = y2 - y1, l2 = dx * dx + dy * dy;
    let t = l2 ? ((px - x1) * dx + (py - y1) * dy) / l2 : 0;
    t = Math.max(0, Math.min(1, t));
    return Math.hypot(px - (x1 + t * dx), py - (y1 + t * dy));
  }
  function inPoly(x, y, pts) {
    let c = false;
    for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
      const [xi, yi] = pts[i], [xj, yj] = pts[j];
      if ((yi > y) !== (yj > y) && x < ((xj - xi) * (y - yi)) / (yj - yi || 1e-12) + xi) c = !c;
    }
    return c;
  }
  const dashArr = (v) => (Array.isArray(v) ? v : v === 1 ? [6, 4] : v === 2 ? [2, 3] : []);

  class Drawings {
    constructor(app) {
      this.app = app;
      this.tool = 'cursor';
      this.magnet = 'off';      // off | weak | strong
      this.locked = false;
      this.hidden = false;
      this.stayInDrawing = false;
      this.selectedId = null;
      this.hoverId = null;
      this.creating = null;
      this.drag = null;
      this.temp = null;
      this.trail = [];
      this.clipboard = null;
      this.emoji = '🚀';
      this.mouse = null;
      this.version = 0;
      this.lastSig = '';
      this.ctrl = false;
      this.shift = false;

      const host = app.chartHost;
      const c = (this.canvas = document.createElement('canvas'));
      c.className = 'draw-layer';
      host.appendChild(c);
      this.ctx = c.getContext('2d');

      // ignore the emulated mouse events browsers fire right after a touch
      const fromMouse = (fn) => (e) => { if (Date.now() - this.lastTouch < 800) return; this.touch = false; fn(e); };
      host.addEventListener('mousedown', fromMouse((e) => this.onDown(e)), true);
      host.addEventListener('mousemove', fromMouse((e) => this.onMove(e)), true);
      window.addEventListener('mouseup', fromMouse((e) => this.onUp(e)), true);
      host.addEventListener('dblclick', fromMouse((e) => this.onDbl(e)), true);
      this.bindTouch(host);
      host.addEventListener('contextmenu', (e) => this.onContext(e), true);
      host.addEventListener('mouseleave', () => { this.mouse = null; this.hoverId = null; this.dirty(); });
      window.addEventListener('keydown', (e) => { this.ctrl = e.ctrlKey || e.metaKey; this.shift = e.shiftKey; this.onKey(e); });
      window.addEventListener('keyup', (e) => { this.ctrl = e.ctrlKey || e.metaKey; this.shift = e.shiftKey; });

      const loop = () => { try { this.render(); } catch (err) { console.error(err); } requestAnimationFrame(loop); };
      requestAnimationFrame(loop);
    }

    /* ---------- touch (phones / tablets) ----------
     * tap-tap or drag to draw, tap to select, drag handles, double-tap to edit / finish a path,
     * long-press a drawing for its menu. Two-finger gestures go to the chart (pinch zoom). */
    bindTouch(host) {
      this.lastTouch = 0;
      const synth = (t) => ({ clientX: t.clientX, clientY: t.clientY, button: 0, shiftKey: false, ctrlKey: false, metaKey: false, used: false, stopPropagation() { this.used = true; }, preventDefault() { this.used = true; } });
      const swallow = (e) => { e.preventDefault(); e.stopPropagation(); };
      host.addEventListener('touchstart', (e) => {
        this.lastTouch = Date.now(); this.touch = true;
        if (e.touches.length !== 1) { this.touchActive = false; clearTimeout(this.lpTimer); return; }
        const t = e.touches[0];
        if (this.editor && e.target === this.editor.ta) return;
        // double-tap
        const now = Date.now(), lt = this.lastTap;
        if (lt && now - lt.t < 320 && Math.hypot(t.clientX - lt.x, t.clientY - lt.y) < 30) {
          this.lastTap = null;
          const dv = synth(t); this.onDbl(dv);
          if (dv.used) { swallow(e); this.touchActive = false; return; }
        }
        if (this.creating) this.onMove(synth(t)); // move the pending point to where the finger landed
        const ev = synth(t);
        this.onDown(ev);
        this.touchActive = ev.used;
        if (ev.used) swallow(e);
        // long-press on a drawing -> context menu
        clearTimeout(this.lpTimer);
        this.lpAt = [t.clientX, t.clientY];
        if (this.tool === 'cursor' && !this.creating) {
          this.lpTimer = setTimeout(() => {
            const [x, y] = this.localPos({ clientX: this.lpAt[0], clientY: this.lpAt[1] });
            if (!this.hitTest(x, y)) return;
            if (this.drag && this.drag.moved) return;
            this.drag = null; this.touchActive = false;
            if (navigator.vibrate) navigator.vibrate(15);
            this.onContext(synth({ clientX: this.lpAt[0], clientY: this.lpAt[1] }));
          }, 550);
        }
      }, { capture: true, passive: false });
      host.addEventListener('touchmove', (e) => {
        this.lastTouch = Date.now();
        if (e.touches.length !== 1) return;
        const t = e.touches[0];
        if (this.lpAt && Math.hypot(t.clientX - this.lpAt[0], t.clientY - this.lpAt[1]) > 8) { clearTimeout(this.lpTimer); this.pendingTap = null; }
        if (this.touchActive || this.creating || this.drag) { this.onMove(synth(t)); swallow(e); }
      }, { capture: true, passive: false });
      const end = (e) => {
        this.lastTouch = Date.now();
        clearTimeout(this.lpTimer);
        const pt = this.pendingTap; this.pendingTap = null;
        const t0 = e.changedTouches[0];
        // only a real tap (finger barely moved) can be the first half of a double-tap
        const isTap = t0 && this.lpAt && Math.hypot(t0.clientX - this.lpAt[0], t0.clientY - this.lpAt[1]) < 10;
        this.lastTap = isTap ? { t: Date.now(), x: t0.clientX, y: t0.clientY } : null;
        if (pt && t0 && this.lpAt && Math.hypot(t0.clientX - this.lpAt[0], t0.clientY - this.lpAt[1]) < 10 && !this.touchActive) {
          if (pt.id) { const d = this.list.find((q) => q.id === pt.id); if (d) { this.selectedId = d.id; this.app.onSelectDrawing(d); } }
          else if (pt.deselect && this.selectedId) { this.selectedId = null; this.app.onSelectDrawing(null); }
          this.dirty();
        }
        if (!this.touchActive && !this.drag && !(this.creating && this.creating._free)) return;
        const t = e.changedTouches[0];
        if (t) this.mouse = this.localPos(t);
        this.onUp(synth(t || { clientX: 0, clientY: 0 }));
        this.touchActive = false;
        swallow(e);
      };
      host.addEventListener('touchend', end, { capture: true, passive: false });
      host.addEventListener('touchcancel', end, { capture: true, passive: false });
    }

    get list() { return this.app.currentDrawings(); }
    dirty() { this.version++; }
    toolDef(type) { return TOOLS()[type]; }

    setTool(t) {
      this.tool = t;
      if (this.creating) this.cancelCreate();
      if (t !== 'measure' && t !== 'zoom') this.temp = null;
      const host = this.app.chartHost;
      host.classList.toggle('drawing-mode', t !== 'cursor' && t !== 'eraser');
      host.classList.toggle('eraser-mode', t === 'eraser');
      this.dirty();
    }

    /* ---------- coordinates ---------- */
    plotW() { try { return this.app.chart.timeScale().width(); } catch { return 0; } }
    plotH() { try { return this.app.chart.panes()[0].getHeight(); } catch { return 0; } }
    spacing() { const ts = this.app.chart.timeScale(); const a = ts.logicalToCoordinate(0), b = ts.logicalToCoordinate(1); return a != null && b != null ? b - a : 6; }

    timeToX(t) {
      const bars = this.app.displayBars, ts = this.app.chart.timeScale();
      if (!bars.length || t == null) return null;
      const iv = this.app.intervalSec(), n = bars.length, first = bars[0].time, last = bars[n - 1].time;
      let logical;
      if (t >= last) logical = n - 1 + (t - last) / iv;
      else if (t <= first) logical = (t - first) / iv;
      else {
        let lo = 0, hi = n - 1;
        while (hi - lo > 1) { const m = (lo + hi) >> 1; if (bars[m].time <= t) lo = m; else hi = m; }
        logical = lo + (t - bars[lo].time) / (bars[hi].time - bars[lo].time);
      }
      return this.logicalToX(logical);
    }
    // The chart library only maps whole bar indices reliably (fractional ones come back as 0),
    // so interpolate between the two neighbouring bars. Needed when a drawing made on one
    // timeframe lands between bars of another (e.g. a 15m point viewed on 1h).
    logicalToX(l) {
      const ts = this.app.chart.timeScale();
      const f = Math.floor(l), a = ts.logicalToCoordinate(f);
      if (a == null) return null;
      if (l === f) return a;
      const b = ts.logicalToCoordinate(f + 1);
      return b == null ? a : a + (l - f) * (b - a);
    }
    xToTime(x) {
      const bars = this.app.displayBars, ts = this.app.chart.timeScale();
      if (!bars.length) return null;
      const l = ts.coordinateToLogical(x);
      if (l == null) return null;
      const iv = this.app.intervalSec(), n = bars.length;
      if (l <= 0) return Math.round(bars[0].time + l * iv);
      if (l >= n - 1) return Math.round(bars[n - 1].time + (l - (n - 1)) * iv);
      const i = Math.floor(l), f = l - i;
      return Math.round(bars[i].time + f * (bars[i + 1].time - bars[i].time));
    }
    priceToY(p) { const s = this.app.mainSeries; return s && p != null ? s.priceToCoordinate(p) : null; }
    yToPrice(y) { const s = this.app.mainSeries; return s ? s.coordinateToPrice(y) : null; }

    barAt(t) {
      const bars = this.app.displayBars;
      if (!bars.length) return null;
      let lo = 0, hi = bars.length - 1;
      if (t <= bars[0].time) return bars[0];
      if (t >= bars[hi].time) return bars[hi];
      while (hi - lo > 1) { const m = (lo + hi) >> 1; if (bars[m].time <= t) lo = m; else hi = m; }
      return t - bars[lo].time <= bars[hi].time - t ? bars[lo] : bars[hi];
    }

    magnetMode() {
      let m = this.magnet;
      if (this.ctrl) m = m === 'off' ? 'strong' : 'off';
      return m;
    }

    toPoint(x, y, screen) {
      if (screen) return { sx: x / (this.plotW() || 1), sy: y / (this.plotH() || 1) };
      let t = this.xToTime(x), p = this.yToPrice(y);
      if (t == null || p == null) return null;
      const mm = this.magnetMode();
      if (mm !== 'off') {
        const ts = this.app.chart.timeScale();
        const l = Math.round(ts.coordinateToLogical(x));
        const b = this.app.displayBars[l];
        if (b) {
          let best = p, bd = Infinity;
          for (const v of [b.open, b.high, b.low, b.close]) { const dd = Math.abs(this.priceToY(v) - y); if (dd < bd) { bd = dd; best = v; } }
          if (mm === 'strong' || bd < 30) { p = best; t = b.time; }
        }
      }
      return { t, p };
    }
    toPointRaw(x, y, screen) {
      if (screen) return { sx: x / (this.plotW() || 1), sy: y / (this.plotH() || 1) };
      const t = this.xToTime(x), p = this.yToPrice(y);
      return t == null || p == null ? null : { t, p };
    }

    xy(pt) {
      if (pt.sx != null) return [pt.sx * this.plotW(), pt.sy * this.plotH()];
      return [this.timeToX(pt.t), this.priceToY(pt.p)];
    }
    localPos(e) { const r = this.app.chartHost.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; }
    inPlot(x, y) { return x >= 0 && y >= 0 && x <= this.plotW() && y <= this.plotH(); }

    intervalCat() {
      const iv = this.app.iv();
      if (iv.tick) return 'ticks';
      if (iv.agg === 'W') return 'weeks';
      if (iv.agg === 'M') return 'months';
      if (iv.sec >= 86400) return 'days';
      if (iv.sec >= 3600) return 'hours';
      return 'minutes';
    }
    isVisible(d) { return d.visible !== false && !(d.hideOn && d.hideOn[this.intervalCat()]); }

    fmtTime(t) {
      const d = new Date(t * 1000), daily = ['D', 'W', 'M'].includes(this.app.state.interval);
      const s = `${DAY[d.getUTCDay()]} ${d.getUTCDate()} ${MON[d.getUTCMonth()]} '${String(d.getUTCFullYear()).slice(2)}`;
      return daily ? s : `${s}  ${pad2(d.getUTCHours())}:${pad2(d.getUTCMinutes())}`;
    }

    env(d, sel, hover) {
      const app = this.app, c = app.colors(), ts = app.chart.timeScale();
      const P = d.pts.map((p) => this.xy(p));
      return {
        W: this.plotW(), H: this.plotH(), P, d, sel, hover, creating: d === this.creating,
        X: (t) => this.timeToX(t), Y: (p) => this.priceToY(p),
        fmt: (p) => app.formatPrice(p),
        fmtSigned: (v) => (v >= 0 ? '' : '−') + app.formatPrice(Math.abs(v)),
        fmtTime: (t) => this.fmtTime(t),
        pip: app.pipSize(), iv: app.intervalSec(), bars: app.displayBars, barAt: (t) => this.barAt(t), spacing: this.spacing(),
        text: c.text, bg: c.bg, panel: app.state.theme === 'dark' ? '#1e222d' : '#ffffff', border: app.state.theme === 'dark' ? '#434651' : '#e0e3eb',
        info: (a, b) => {
          const dp = b.p - a.p, pct = a.p ? (dp / a.p) * 100 : 0;
          const xa = this.timeToX(a.t), xb = this.timeToX(b.t), ya = this.priceToY(a.p), yb = this.priceToY(b.p);
          const la = xa != null ? ts.coordinateToLogical(xa) : 0, lb = xb != null ? ts.coordinateToLogical(xb) : 0;
          const secs = Math.abs(b.t - a.t);
          const span = secs >= 86400 ? `${Math.floor(secs / 86400)}d${secs % 86400 >= 3600 ? ' ' + Math.round((secs % 86400) / 3600) + 'h' : ''}` : secs >= 3600 ? `${Math.floor(secs / 3600)}h ${Math.round((secs % 3600) / 60)}m` : secs >= 60 ? `${Math.round(secs / 60)}m` : `${secs}s`;
          return { dp, pct, pips: dp / app.pipSize(), bars: Math.round((lb ?? 0) - (la ?? 0)), span, dist: Math.hypot((xb ?? 0) - (xa ?? 0), (yb ?? 0) - (ya ?? 0)), angle: xa != null && xb != null ? (Math.atan2(-(yb - ya), xb - xa) * 180) / Math.PI : null };
        },
      };
    }

    /* ---------- history (persisted per symbol) ---------- */
    hist() {
      const st = this.app.state;
      if (!st.drawHistory) st.drawHistory = {};
      const k = st.symbol;
      if (!st.drawHistory[k]) st.drawHistory[k] = { u: [], r: [] };
      return st.drawHistory[k];
    }
    snapshot() {
      const h = this.hist();
      h.u.push(JSON.stringify(this.list));
      while (h.u.length > 50) h.u.shift();
      h.r = [];
    }
    restore(json) {
      const arr = this.list; arr.length = 0; JSON.parse(json).forEach((d) => arr.push(d));
      this.selectedId = null; this.app.onSelectDrawing(null); this.commit();
    }
    undo() { const h = this.hist(); if (!h.u.length) return; h.r.push(JSON.stringify(this.list)); this.restore(h.u.pop()); }
    redo() { const h = this.hist(); if (!h.r.length) return; h.u.push(JSON.stringify(this.list)); this.restore(h.r.pop()); }
    commit(save = true) { this.dirty(); this.app.onDrawingsChanged(); if (save) this.app.saveState(); }

    /* ---------- creation ---------- */
    newDrawing(type, pt) {
      const def = this.toolDef(type);
      const remembered = (this.app.state.toolDefaults || {})[type] || {};
      const d = { id: uid(), type, pts: [pt], locked: false, visible: true, ...clone(def.defaults || {}), ...clone(remembered) };
      if (type === 'emoji') d.text = this.emoji;
      if (def.textOnCreate) d.text = '';
      return d;
    }

    cancelCreate() { this.creating = null; this.downAt = null; this.dirty(); }

    finishCreate() {
      const d = this.creating, def = this.toolDef(d.type);
      this.creating = null; this.downAt = null;
      delete d._free;
      if (def.n === 0) {
        while (d.pts.length > 2) {
          const a = this.xy(d.pts[d.pts.length - 1]), b = this.xy(d.pts[d.pts.length - 2]);
          if (Math.hypot(a[0] - b[0], a[1] - b[1]) < 4) d.pts.pop(); else break;
        }
        if (d.pts.length < 2) { this.dirty(); return; }
      }
      if (def.onFinish) def.onFinish(d);
      this.snapshot();
      this.list.push(d);
      this.selectedId = d.id;
      if (!this.stayInDrawing) this.app.setTool('cursor');
      this.commit();
      this.app.onSelectDrawing(d);
      if (def.textOnCreate) setTimeout(() => this.editText(d, true), 0);
    }

    // Shift: snap the segment angle to 0/45/90 degrees (pixel space)
    constrain(prev, pt, screen) {
      if (!this.shift || !prev || !pt) return pt;
      const [x0, y0] = this.xy(prev), [x1, y1] = this.xy(pt);
      if ([x0, y0, x1, y1].some((v) => v == null)) return pt;
      const dx = x1 - x0, dy = y1 - y0, a = Math.atan2(dy, dx), snap = Math.round(a / (Math.PI / 4)) * (Math.PI / 4), r = Math.hypot(dx, dy);
      let nx = x0 + r * Math.cos(snap), ny = y0 + r * Math.sin(snap);
      if (Math.abs(Math.sin(snap)) < 1e-6) ny = y0;
      if (Math.abs(Math.cos(snap)) < 1e-6) nx = x0;
      const out = this.toPointRaw(nx, ny, screen);
      if (out && !screen && Math.abs(Math.sin(snap)) < 1e-6) out.p = prev.p; // exact horizontal
      return out || pt;
    }

    /* ---------- events ---------- */
    onDown(e) {
      if (e.button !== 0) return;
      if (this.editor) this.closeEditor(true);
      const [x, y] = this.localPos(e);
      this.mouse = [x, y];
      if (!this.inPlot(x, y)) return;
      this.app.closeMenus && this.app.closeMenus();
      if (this.temp && this.temp.done) { this.temp = null; this.dirty(); }

      if (this.tool === 'eraser') {
        e.stopPropagation(); e.preventDefault();
        const hit = this.hitTest(x, y);
        if (hit) { this.selectedId = hit.id; this.removeSelected(); }
        return;
      }

      const def = this.toolDef(this.tool);
      if (def && def.kind !== 'cursor') {
        e.stopPropagation(); e.preventDefault();
        if (def.kind === 'temp') {
          const pt = this.toPoint(x, y);
          if (!pt) return;
          if (!this.temp || this.temp.done) this.temp = { type: this.tool, a: pt, b: pt, done: false, at: [x, y] };
          else this.finishTemp(pt);
          this.dirty(); return;
        }
        const screen = !!def.screen;
        let pt = this.toPoint(x, y, screen);
        if (!pt) return;
        if (def.n === -1) { this.creating = this.newDrawing(this.tool, pt); this.creating._free = true; this.dirty(); return; }
        if (!this.creating) {
          this.creating = this.newDrawing(this.tool, pt);
          if (def.n === 1) { this.finishCreate(); return; }
          this.creating.pts.push({ ...pt });
          this.downAt = [x, y];
          this.dirty(); return;
        }
        const d = this.creating, k = d.pts.length - 1;
        pt = this.constrain(d.pts[k - 1], pt, screen);
        if (def.n === 0 && d.type === 'polyline' && d.pts.length > 3) {
          const f = this.xy(d.pts[0]);
          if (Math.hypot(f[0] - x, f[1] - y) < 8) { d.pts.pop(); d.closed = true; this.finishCreate(); return; }
        }
        d.pts[k] = pt;
        if (def.n > 0 && d.pts.length >= def.n) { this.finishCreate(); return; }
        d.pts.push({ ...pt });
        this.dirty();
        return;
      }

      // cursor mode
      if (this.hidden) return;
      const hit = this.hitTest(x, y);
      if (this.touch) {
        // TradingView mobile behaviour: a finger only grabs a drawing that is already selected.
        // Anything else lets the chart pan; a tap (no movement) selects / deselects on release.
        this.pendingTap = { id: hit && hit.id !== this.selectedId ? hit.id : null, deselect: !hit };
        if (!hit || hit.id !== this.selectedId) return;
      }
      if (hit) {
        e.stopPropagation(); e.preventDefault();
        const d = this.list.find((q) => q.id === hit.id);
        this.selectedId = d.id;
        this.app.onSelectDrawing(d);
        if (!d.locked && !this.locked) {
          const def2 = this.toolDef(d.type);
          this.drag = { id: d.id, handle: hit.handle, start: this.toPointRaw(x, y) || { t: 0, p: 0 }, startXY: [x, y], orig: clone(d.pts), moved: false, screen: !!(def2 && def2.screen) };
        }
        this.dirty();
      } else if (this.selectedId) {
        this.selectedId = null;
        this.app.onSelectDrawing(null);
        this.dirty();
      }
    }

    onMove(e) {
      const [x, y] = this.localPos(e);
      this.mouse = [x, y];
      this.shift = e.shiftKey; this.ctrl = e.ctrlKey || e.metaKey;
      if (this.app.cursorMode === 'demo' && this.tool === 'cursor') { this.trail.push([x, y, performance.now()]); if (this.trail.length > 200) this.trail.shift(); }
      if (this.creating && this.creating._free) {
        e.stopPropagation();
        const pt = this.toPointRaw(x, y);
        const last = this.xy(this.creating.pts[this.creating.pts.length - 1]);
        if (pt && Math.hypot(last[0] - x, last[1] - y) > 2) this.creating.pts.push(pt);
        this.dirty(); return;
      }
      if (this.creating) {
        const def = this.toolDef(this.creating.type);
        const pt = this.toPoint(x, y, !!def.screen);
        const k = this.creating.pts.length - 1;
        if (pt) this.creating.pts[k] = this.constrain(this.creating.pts[k - 1], pt, !!def.screen);
        this.dirty(); return;
      }
      if (this.temp && !this.temp.done) {
        const pt = this.toPoint(x, y); if (pt) this.temp.b = pt;
        this.dirty(); return;
      }
      if (this.drag) {
        e.stopPropagation(); e.preventDefault();
        const d = this.list.find((q) => q.id === this.drag.id);
        if (!d) return;
        const def = this.toolDef(d.type);
        if (!this.drag.moved) {
          if (Math.hypot(x - this.drag.startXY[0], y - this.drag.startXY[1]) < 3) return;
          this.snapshot(); this.drag.moved = true;
        }
        const h = this.drag.handle;
        if (this.drag.screen) {
          const dx = (x - this.drag.startXY[0]) / (this.plotW() || 1), dy = (y - this.drag.startXY[1]) / (this.plotH() || 1);
          d.pts = this.drag.orig.map((q) => ({ sx: q.sx + dx, sy: q.sy + dy }));
        } else if (h >= 0) {
          let pt = this.toPoint(x, y);
          if (!pt) return;
          if (def.dragHandle) def.dragHandle(d, this.env(d, true), h, pt, this.drag.orig);
          else {
            if (d.pts.length === 2) pt = this.constrain(this.drag.orig[1 - h], pt);
            d.pts[h] = pt;
          }
        } else {
          const pt = this.toPointRaw(x, y);
          if (!pt) return;
          let dt = pt.t - this.drag.start.t, dp = pt.p - this.drag.start.p;
          if (this.magnetMode() !== 'off') {
            const a0 = this.drag.orig[0], ax = this.timeToX(a0.t + dt), ay = this.priceToY(a0.p + dp);
            const snapped = ax != null && ay != null ? this.toPoint(ax, ay) : null;
            if (snapped) { dt = snapped.t - a0.t; dp = snapped.p - a0.p; }
          }
          d.pts = this.drag.orig.map((q) => ({ t: q.t + dt, p: q.p + dp }));
        }
        this.dirty(); return;
      }
      if (this.tool === 'cursor' || this.tool === 'eraser') {
        const hit = !this.hidden && this.inPlot(x, y) && this.hitTest(x, y);
        this.hoverId = hit ? hit.id : null;
        const host = this.app.chartHost;
        host.classList.toggle('hover-drawing', !!hit && this.tool === 'cursor');
        host.classList.toggle('hover-handle', !!(hit && hit.handle >= 0));
      }
      this.dirty();
    }

    onUp() {
      if (this.creating && this.creating._free) {
        const d = this.creating;
        if (d.pts.length > 1) this.finishCreate(); else this.cancelCreate();
        return;
      }
      // click-and-drag creation: releasing away from the first point places the second point
      if (this.creating && this.downAt && this.mouse && this.creating.pts.length === 2) {
        const def = this.toolDef(this.creating.type);
        if (def.n !== 0 && Math.hypot(this.mouse[0] - this.downAt[0], this.mouse[1] - this.downAt[1]) > 6) {
          if (def.n === 2) { this.finishCreate(); return; }
          this.creating.pts.push({ ...this.creating.pts[1] });
        }
      }
      this.downAt = null;
      if (this.drag) {
        const moved = this.drag.moved;
        this.drag = null;
        if (moved) { this.commit(); this.app.onSelectDrawing(this.selected()); }
      }
      if (this.temp && !this.temp.done && this.mouse && this.temp.at && Math.hypot(this.temp.at[0] - this.mouse[0], this.temp.at[1] - this.mouse[1]) > 8) this.finishTemp(this.temp.b);
    }

    finishTemp(pt) {
      this.temp.b = pt; this.temp.done = true;
      if (this.temp.type === 'zoom') {
        const ts = this.app.chart.timeScale();
        const x1 = this.timeToX(this.temp.a.t), x2 = this.timeToX(this.temp.b.t);
        const l1 = ts.coordinateToLogical(Math.min(x1, x2)), l2 = ts.coordinateToLogical(Math.max(x1, x2));
        if (l2 - l1 > 2) ts.setVisibleLogicalRange({ from: l1, to: l2 });
        this.temp = null;
        this.app.setTool('cursor');
      } else if (!this.stayInDrawing) this.app.setTool('cursor', true);
      this.dirty();
    }

    onDbl(e) {
      if (this.creating) {
        const def = this.toolDef(this.creating.type);
        if (def.n === 0) { e.stopPropagation(); e.preventDefault(); this.finishCreate(); }
        return;
      }
      const [x, y] = this.localPos(e);
      const hit = this.tool === 'cursor' && this.hitTest(x, y);
      if (!hit) return;
      e.stopPropagation(); e.preventDefault();
      const d = this.list.find((q) => q.id === hit.id);
      if (!d) return;
      if (['text', 'anchoredtext', 'note', 'anchorednote', 'callout', 'comment', 'signpost', 'pricelabel', 'pricenote'].includes(d.type)) this.editText(d);
      else this.app.openDrawingSettings(d);
    }

    onContext(e) {
      if (this.creating) {
        e.preventDefault(); e.stopPropagation();
        if (this.toolDef(this.creating.type).n === 0 && this.creating.pts.length > 2) { this.creating.pts.pop(); this.finishCreate(); } else this.cancelCreate();
        return;
      }
      const [x, y] = this.localPos(e);
      if (!this.inPlot(x, y) || this.hidden) return;
      const hit = this.hitTest(x, y);
      e.preventDefault(); e.stopPropagation();
      if (!hit) { this.app.openChartMenu && this.app.openChartMenu(e.clientX, e.clientY, this.toPointRaw(x, y)); return; }
      const d = this.list.find((q) => q.id === hit.id);
      this.selectedId = d.id; this.app.onSelectDrawing(d); this.dirty();
      this.app.openDrawingMenu(d, e.clientX, e.clientY);
    }

    onKey(e) {
      if (/INPUT|TEXTAREA|SELECT/.test(document.activeElement.tagName) || document.querySelector('.modal-back')) return;
      const k = e.key, mod = e.ctrlKey || e.metaKey;
      if ((k === 'Delete' || k === 'Backspace') && this.selectedId) { this.removeSelected(); e.preventDefault(); return; }
      if (k === 'Enter' && this.creating && this.toolDef(this.creating.type).n === 0) { this.creating.pts.pop(); this.finishCreate(); return; }
      if (k === 'Escape') {
        if (this.creating) {
          if (this.toolDef(this.creating.type).n === 0 && this.creating.pts.length > 2) { this.creating.pts.pop(); this.finishCreate(); }
          else this.cancelCreate();
        }
        this.temp = null;
        this.selectedId = null; this.app.onSelectDrawing(null);
        this.app.setTool('cursor');
        this.dirty(); return;
      }
      if (mod && k.toLowerCase() === 'z') { e.preventDefault(); e.shiftKey ? this.redo() : this.undo(); return; }
      if (mod && k.toLowerCase() === 'y') { e.preventDefault(); this.redo(); return; }
      if (mod && k.toLowerCase() === 'c' && this.selectedId) { e.preventDefault(); this.copySelected(); return; }
      if (mod && k.toLowerCase() === 'v' && this.clipboard) { e.preventDefault(); this.paste(); return; }
      if (mod && k.toLowerCase() === 'd' && this.selectedId) { e.preventDefault(); this.cloneSelected(); return; }
      if (this.selectedId && ['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown'].includes(k) && !e.shiftKey && !e.altKey) {
        const d = this.selected(); if (!d || d.locked || this.locked) return;
        e.preventDefault();
        this.snapshot();
        const iv = this.app.intervalSec(), py = this.app.pipSize() * 10;
        d.pts.forEach((p) => {
          if (p.sx != null) { if (k === 'ArrowLeft') p.sx -= 0.005; if (k === 'ArrowRight') p.sx += 0.005; if (k === 'ArrowUp') p.sy -= 0.005; if (k === 'ArrowDown') p.sy += 0.005; return; }
          if (k === 'ArrowLeft') p.t -= iv; if (k === 'ArrowRight') p.t += iv; if (k === 'ArrowUp') p.p += py; if (k === 'ArrowDown') p.p -= py;
        });
        this.commit();
      }
    }

    /* ---------- inline text editor ---------- */
    editText(d, isNew = false) {
      this.closeEditor(true);
      const [x, y] = this.xy(d.pts[d.pts.length - 1]);
      if (x == null) return;
      const ta = document.createElement('textarea');
      ta.className = 'draw-editor';
      ta.value = d.text || '';
      ta.placeholder = 'Add text';
      const size = d.fontSize || 14;
      Object.assign(ta.style, { left: `${Math.min(x, this.plotW() - 140)}px`, top: `${y + (d.type === 'text' || d.type === 'anchoredtext' ? 0 : 8)}px`, fontSize: `${size}px`, fontWeight: d.bold ? '700' : '400', fontStyle: d.italic ? 'italic' : 'normal' });
      this.app.chartHost.appendChild(ta);
      const fit = () => { ta.style.height = 'auto'; ta.style.height = ta.scrollHeight + 'px'; ta.style.width = Math.max(140, Math.min(420, ta.value.split('\n').reduce((m, l) => Math.max(m, l.length), 0) * size * 0.62 + 30)) + 'px'; };
      ta.addEventListener('input', () => { d.text = ta.value; fit(); this.dirty(); });
      ta.addEventListener('keydown', (ev) => {
        ev.stopPropagation();
        if (ev.key === 'Escape') { ev.preventDefault(); this.closeEditor(false); }
        if (ev.key === 'Enter' && !ev.shiftKey) { ev.preventDefault(); this.closeEditor(true); }
      });
      ta.addEventListener('mousedown', (ev) => ev.stopPropagation());
      ta.addEventListener('blur', () => setTimeout(() => this.editor && this.editor.ta === ta && this.closeEditor(true), 0));
      if (!isNew) this.snapshot();
      this.editor = { ta, d, before: d.text, isNew };
      fit(); ta.focus(); ta.select();
    }
    closeEditor(save) {
      const ed = this.editor; if (!ed) return;
      this.editor = null;
      ed.ta.remove();
      if (!save) ed.d.text = ed.before;
      if ((!ed.d.text || !ed.d.text.trim()) && ed.isNew && ['text', 'anchoredtext'].includes(ed.d.type)) {
        const i = this.list.indexOf(ed.d); if (i >= 0) this.list.splice(i, 1);
        this.selectedId = null; this.app.onSelectDrawing(null);
      }
      this.commit();
    }

    /* ---------- object operations ---------- */
    selected() { return this.list.find((q) => q.id === this.selectedId) || null; }
    removeSelected() {
      const i = this.list.findIndex((q) => q.id === this.selectedId);
      if (i < 0) return;
      this.snapshot(); this.list.splice(i, 1);
      this.selectedId = null; this.hoverId = null; this.app.onSelectDrawing(null); this.commit();
    }
    removeAll() {
      if (!this.list.length) return;
      this.snapshot(); this.list.length = 0;
      this.selectedId = null; this.app.onSelectDrawing(null); this.commit();
    }
    cloneSelected() {
      const d = this.selected(); if (!d) return;
      this.snapshot();
      const c = clone(d); c.id = uid();
      delete c.journal;
      const iv = this.app.intervalSec() * 5;
      c.pts.forEach((p) => { if (p.sx != null) { p.sx += 0.02; p.sy += 0.02; } else p.t += iv; });
      this.list.push(c); this.selectedId = c.id; this.commit(); this.app.onSelectDrawing(c);
    }
    copySelected() { const d = this.selected(); if (d) { this.clipboard = clone(d); this.app.notify && this.app.notify('Drawing copied — Ctrl+V to paste'); } }
    paste() {
      if (!this.clipboard) return;
      this.snapshot();
      const c = clone(this.clipboard); c.id = uid();
      delete c.journal;
      const iv = this.app.intervalSec() * 3;
      c.pts.forEach((p) => { if (p.sx != null) { p.sx += 0.02; p.sy += 0.02; } else p.t += iv; });
      this.list.push(c); this.selectedId = c.id; this.commit(); this.app.onSelectDrawing(c);
    }
    reorder(where) {
      const d = this.selected(); if (!d) return;
      const arr = this.list, i = arr.indexOf(d);
      this.snapshot(); arr.splice(i, 1);
      if (where === 'front') arr.push(d); else if (where === 'back') arr.unshift(d);
      else if (where === 'forward') arr.splice(Math.min(arr.length, i + 1), 0, d); else arr.splice(Math.max(0, i - 1), 0, d);
      this.commit();
    }
    styleOf(d) { const s = {}; STYLE_KEYS.forEach((k) => { if (d[k] !== undefined) s[k] = clone(d[k]); }); return s; }

    /* ---------- geometry & hit testing ---------- */
    geom(d, sel, hover) {
      const def = this.toolDef(d.type);
      if (!def || !def.geom) return { prims: [], env: null };
      const e = this.env(d, sel, hover);
      if (e.P.some(([a, b]) => a == null || b == null)) return { prims: [], env: null };
      const min = def.min || (def.n > 0 ? def.n : 1);
      if (e.P.length < min) return { prims: [{ k: 'path', pts: e.P.slice(), dash: 1, width: 1 }], env: e };
      let prims;
      try { prims = def.geom(d, e) || []; } catch (err) { console.error(d.type, err); prims = []; }
      return { prims, env: e };
    }

    handlesOf(d) {
      const def = this.toolDef(d.type);
      if (!def) return [];
      const e = this.env(d, true);
      if (e.P.some(([a, b]) => a == null || b == null)) return [];
      if (def.handles) return def.handles(d, e) || [];
      return e.P;
    }

    textBox(prim) {
      const ctx = this.ctx;
      const size = prim.size || 12;
      ctx.font = `${prim.italic ? 'italic ' : ''}${prim.bold ? 'bold ' : ''}${size}px ${FONT()}`;
      let lines = String(prim.text).split('\n');
      if (prim.maxW) {
        const out = [];
        lines.forEach((ln) => {
          const words = ln.split(' '); let cur = '';
          words.forEach((w) => { const t = cur ? cur + ' ' + w : w; if (ctx.measureText(t).width > prim.maxW && cur) { out.push(cur); cur = w; } else cur = t; });
          out.push(cur);
        });
        lines = out;
      }
      const pad = prim.pad || 0, lh = Math.round(size * 1.25);
      const w = Math.max(...lines.map((l) => ctx.measureText(l).width)) + pad * 2, h = lines.length * lh + pad * 2;
      const a = prim.align || 'left', b = prim.base || 'top';
      const bx = a === 'center' ? -w / 2 : a === 'right' ? -w : 0;
      const by = b === 'middle' ? -h / 2 : b === 'bottom' || b === 'alphabetic' ? -h : 0;
      return { lines, pad, lh, w, h, bx, by };
    }

    hitPrim(p, x, y, d) {
      const tol = this.touch ? 14 : 6;
      if (p.noHit || p.k === 'axis') return false;
      if (p.k === 'line') return distToSeg(x, y, p.x1, p.y1, p.x2, p.y2) < Math.max(tol, (p.width ?? d.width ?? 1) / 2 + 3);
      if (p.k === 'path') {
        const pts = p.pts, w = Math.max(tol, (p.width ?? d.width ?? 1) / 2 + 3);
        for (let i = 1; i < pts.length; i++) if (distToSeg(x, y, pts[i - 1][0], pts[i - 1][1], pts[i][0], pts[i][1]) < w) return true;
        if (p.closed && pts.length > 2 && distToSeg(x, y, pts[pts.length - 1][0], pts[pts.length - 1][1], pts[0][0], pts[0][1]) < w) return true;
        if (p.fill && p.closed && pts.length > 2) return inPoly(x, y, pts);
        return pts.length === 1 && Math.hypot(pts[0][0] - x, pts[0][1] - y) < w;
      }
      if (p.k === 'ellipse') {
        const rx = Math.max(p.rx, 0.5), ry = Math.max(p.ry, 0.5);
        const nx = (x - p.cx) / rx, ny = (y - p.cy) / ry, r = Math.hypot(nx, ny);
        if (p.a0 != null) {
          let a = Math.atan2(ny, nx);
          while (a < p.a0) a += 2 * Math.PI;
          if (a > p.a1) return false;
        }
        if (p.fill) return r <= 1 + tol / Math.min(rx, ry);
        return Math.abs(r - 1) * Math.min(rx, ry) < tol;
      }
      if (p.k === 'text') {
        const tb = this.textBox(p);
        let lx = x - p.x, ly = y - p.y;
        if (p.rot) { const c = Math.cos(-p.rot), s = Math.sin(-p.rot); [lx, ly] = [lx * c - ly * s, lx * s + ly * c]; }
        return lx >= tb.bx - 3 && lx <= tb.bx + tb.w + 3 && ly >= tb.by - 3 && ly <= tb.by + tb.h + 3;
      }
      return false;
    }

    hitTest(x, y) {
      const list = this.list, sel = this.selected();
      // handles of the selected / hovered drawing first
      for (const d of [sel, list.find((q) => q.id === this.hoverId)]) {
        if (!d || !this.isVisible(d) || d.locked || this.locked) continue;
        const hs = this.handlesOf(d);
        for (let i = 0; i < hs.length; i++) {
          const [hx, hy] = hs[i];
          if (hx != null && hy != null && Math.hypot(hx - x, hy - y) <= (this.touch ? 18 : 7)) {
            if (d.pts.length === 1) return { id: d.id, handle: -1 };
            return { id: d.id, handle: i };
          }
        }
      }
      for (let k = list.length - 1; k >= 0; k--) {
        const d = list[k];
        if (!this.isVisible(d)) continue;
        const { prims } = this.geom(d, d.id === this.selectedId, d.id === this.hoverId);
        for (const p of prims) if (this.hitPrim(p, x, y, d)) return { id: d.id, handle: -1 };
      }
      return null;
    }

    /* ---------- rendering ---------- */
    signature() {
      const ts = this.app.chart.timeScale(), r = ts.getVisibleLogicalRange(), s = this.app.mainSeries;
      return [this.version, r && r.from.toFixed(3), r && r.to.toFixed(3), this.plotW(), this.plotH(), s && s.priceToCoordinate(1), s && s.priceToCoordinate(2), this.app.chartHost.clientWidth, this.app.chartHost.clientHeight, this.trail.length].join('|');
    }

    render() {
      if (!this.app.chart || !this.app.mainSeries) return;
      const now = performance.now();
      if (this.trail.length) { this.trail = this.trail.filter((p) => now - p[2] < 700); this.version++; }
      let sig;
      try { sig = this.signature(); } catch { return; }
      if (sig === this.lastSig) return;
      this.lastSig = sig;

      const host = this.app.chartHost, c = this.canvas, dpr = window.devicePixelRatio || 1;
      const FW = host.clientWidth, FH = host.clientHeight;
      if (c.width !== Math.round(FW * dpr) || c.height !== Math.round(FH * dpr)) {
        c.width = Math.round(FW * dpr); c.height = Math.round(FH * dpr);
        c.style.width = FW + 'px'; c.style.height = FH + 'px';
      }
      const ctx = this.ctx;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, FW, FH);
      const W = this.plotW(), H = this.plotH();
      const axisQueue = [];

      ctx.save();
      ctx.beginPath(); ctx.rect(0, 0, W, H); ctx.clip();
      this.drawIndShapes(ctx, W, H);
      if (!this.hidden) {
        for (const d of this.list) {
          if (!this.isVisible(d)) continue;
          this.drawOne(ctx, d, d.id === this.selectedId, d.id === this.hoverId, axisQueue);
        }
      }
      if (this.creating) this.drawOne(ctx, this.creating, true, false, axisQueue);
      if (this.temp) this.drawTemp(ctx, this.temp);
      if (this.trail.length > 1) {
        ctx.lineCap = 'round'; ctx.lineJoin = 'round'; ctx.setLineDash([]);
        for (let i = 1; i < this.trail.length; i++) {
          const a = this.trail[i - 1], b = this.trail[i], age = (now - b[2]) / 700;
          ctx.strokeStyle = `rgba(242,54,69,${Math.max(0, 0.9 - age)})`; ctx.lineWidth = 4 * (1 - age) + 1;
          ctx.beginPath(); ctx.moveTo(a[0], a[1]); ctx.lineTo(b[0], b[1]); ctx.stroke();
        }
      }
      ctx.restore();
      this.drawAxis(ctx, axisQueue, W, H, FW, FH);
      if (this.app.updateCountdown) this.app.updateCountdown();
    }

    // boxes / lines / labels / arrows produced by price-action indicators (non-interactive)
    drawIndShapes(ctx, W, H) {
      const shapes = this.app.indShapes;
      if (!shapes || !shapes.length) return;
      const font = (sz, w = 600) => `${w} ${sz}px ${FONT()}`;
      const tx = (t) => (t == null ? W + 2 : this.timeToX(t));
      for (const s of shapes) {
        if (s.k === 'box') {
          const x1 = tx(s.t1), x2 = tx(s.t2), y1 = this.priceToY(s.p1), y2 = this.priceToY(s.p2);
          if ([x1, x2, y1, y2].some((v) => v == null) || x2 < 0 || x1 > W) continue;
          const l = Math.min(x1, x2), r = Math.max(x1, x2), t = Math.min(y1, y2), b = Math.max(y1, y2);
          if (s.fill) { ctx.fillStyle = s.fill; ctx.fillRect(l, t, Math.max(1, r - l), Math.max(1, b - t)); }
          if (s.border) { ctx.strokeStyle = s.border; ctx.lineWidth = 1; ctx.setLineDash(dashArr(s.dash || 0)); ctx.strokeRect(l + 0.5, t + 0.5, Math.max(1, r - l - 1), Math.max(1, b - t - 1)); ctx.setLineDash([]); }
          if (s.text && r - l > 26 && b - t > 9) {
            ctx.font = font(10); ctx.fillStyle = s.textColor || '#787b86'; ctx.textBaseline = s.textTop ? 'top' : 'middle'; ctx.textAlign = 'right';
            const xr = Math.min(r, W) - 4;
            ctx.fillText(s.text, xr, s.textTop ? t + 3 : (t + b) / 2);
          }
        } else if (s.k === 'line') {
          const x1 = tx(s.t1), x2 = tx(s.t2), y1 = this.priceToY(s.p1), y2 = this.priceToY(s.p2);
          if ([x1, x2, y1, y2].some((v) => v == null) || Math.max(x1, x2) < 0 || Math.min(x1, x2) > W) continue;
          ctx.strokeStyle = s.color; ctx.lineWidth = s.width || 1; ctx.setLineDash(dashArr(s.dash || 0));
          ctx.beginPath(); ctx.moveTo(x1, y1); ctx.lineTo(x2, y2); ctx.stroke(); ctx.setLineDash([]);
          if (s.text) {
            ctx.font = font(10); ctx.fillStyle = s.textColor || s.color; ctx.textAlign = 'center'; ctx.textBaseline = s.below ? 'top' : 'bottom';
            const mid = (Math.max(0, x1) + Math.min(W, x2)) / 2;
            if (s.alongLine && x2 > x1) {
              const slope = (y2 - y1) / (x2 - x1);
              ctx.save();
              ctx.translate(mid, y1 + slope * (mid - x1));
              ctx.rotate(Math.atan(slope));
              ctx.fillText(s.text, 0, s.below ? 4 : -4);
              ctx.restore();
            } else ctx.fillText(s.text, mid, (y1 + y2) / 2 + (s.below ? 2 : -2));
          }
        } else if (s.k === 'label') {
          const x = this.timeToX(s.t), y = this.priceToY(s.p);
          if (x == null || y == null || x < -20 || x > W + 20) continue;
          ctx.font = font(10, 700);
          const w = ctx.measureText(s.text).width + 8, hgt = 15, up = s.pos !== 'below';
          const by = up ? y - 6 - hgt : y + 6;
          ctx.fillStyle = s.color;
          ctx.beginPath(); if (ctx.roundRect) ctx.roundRect(x - w / 2, by, w, hgt, 3); else ctx.rect(x - w / 2, by, w, hgt); ctx.fill();
          ctx.beginPath(); ctx.moveTo(x - 3, up ? by + hgt : by); ctx.lineTo(x + 3, up ? by + hgt : by); ctx.lineTo(x, up ? by + hgt + 3 : by - 3); ctx.fill();
          ctx.fillStyle = s.textColor || '#fff'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
          ctx.fillText(s.text, x, by + hgt / 2 + 0.5);
        } else if (s.k === 'candle') {
          const x = this.timeToX(s.t), y1 = this.priceToY(s.high), y2 = this.priceToY(s.low);
          if (x == null || y1 == null || y2 == null || x < -20 || x > W + 20) continue;
          let bs = 6; try { bs = this.app.chart.timeScale().options().barSpacing || 6; } catch { /* */ }
          const w = Math.max(5, bs * 0.95), pad = 3;
          ctx.fillStyle = s.fill; ctx.fillRect(x - w / 2, y1 - pad, w, y2 - y1 + pad * 2);
          ctx.strokeStyle = s.color; ctx.lineWidth = 1.2; ctx.setLineDash(dashArr(s.dash || 0));
          ctx.strokeRect(x - w / 2 + 0.5, y1 - pad + 0.5, w - 1, y2 - y1 + pad * 2 - 1); ctx.setLineDash([]);
        } else if (s.k === 'arrow') {
          const x = this.timeToX(s.t), y = this.priceToY(s.p);
          if (x == null || y == null || x < -10 || x > W + 10) continue;
          const up = s.dir === 'up', y0 = up ? y + 6 : y - 6, d = up ? 1 : -1;
          ctx.fillStyle = s.color;
          ctx.beginPath(); ctx.moveTo(x, y0); ctx.lineTo(x + 6, y0 + 8 * d); ctx.lineTo(x + 2, y0 + 8 * d); ctx.lineTo(x + 2, y0 + 15 * d); ctx.lineTo(x - 2, y0 + 15 * d); ctx.lineTo(x - 2, y0 + 8 * d); ctx.lineTo(x - 6, y0 + 8 * d); ctx.closePath(); ctx.fill();
        }
      }
    }

    drawOne(ctx, d, sel, hov, axisQueue) {
      const { prims, env } = this.geom(d, sel, hov);
      if (!env) return;
      for (const p of prims) {
        if (p.onlySel && !sel) continue;
        if (p.k === 'axis') { axisQueue.push(p); continue; }
        this.drawPrim(ctx, p, d);
      }
      const def = this.toolDef(d.type);
      if (sel || hov) {
        const hs = this.handlesOf(d), c = this.app.colors();
        ctx.setLineDash([]);
        for (const [hx, hy] of hs) {
          if (hx == null || hy == null) continue;
          ctx.beginPath(); ctx.arc(hx, hy, this.touch ? (sel ? 8 : 6) : sel ? 5 : 4, 0, Math.PI * 2);
          ctx.fillStyle = c.bg; ctx.fill(); ctx.lineWidth = 1.5; ctx.strokeStyle = d.locked || this.locked ? '#787B86' : '#2962FF'; ctx.stroke();
        }
      }
      if (sel && def && !def.screen && d !== this.creating) {
        const xs = [], ys = [];
        const many = def.n === -1 || d.pts.length > 7;
        d.pts.forEach((pt, i) => {
          if (many) { const [x, y] = env.P[i] || []; if (x != null) { xs.push(x); ys.push(y); } return; }
          const [x, y] = env.P[i] || [];
          if (x == null) return;
          if (!['hline', 'hray'].includes(d.type)) { xs.push(x); if (d.type !== 'vline' && d.type !== 'crossline') axisQueue.push({ k: 'axis', axis: 'time', v: x, text: this.fmtTime(pt.t), bg: '#2962FF' }); }
          if (!['vline', 'hline', 'hray', 'crossline'].includes(d.type)) { ys.push(y); axisQueue.push({ k: 'axis', axis: 'price', v: y, text: this.app.formatPrice(pt.p), bg: '#2962FF' }); }
        });
        if (xs.length > 1) axisQueue.unshift({ k: 'band', axis: 'time', a: Math.min(...xs), b: Math.max(...xs) });
        if (ys.length > 1) axisQueue.unshift({ k: 'band', axis: 'price', a: Math.min(...ys), b: Math.max(...ys) });
      }
    }

    drawPrim(ctx, p, d) {
      const color = p.color || d.color || '#2962FF';
      const width = p.width ?? d.width ?? 1;
      ctx.setLineDash(dashArr(p.dash ?? d.dash ?? 0));
      ctx.lineCap = p.cap || 'round'; ctx.lineJoin = 'round';
      ctx.strokeStyle = color; ctx.lineWidth = width;
      if (p.k === 'line') {
        ctx.beginPath(); ctx.moveTo(p.x1, p.y1); ctx.lineTo(p.x2, p.y2); ctx.stroke();
      } else if (p.k === 'path') {
        if (!p.pts.length) return;
        ctx.beginPath();
        p.pts.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
        if (p.closed) ctx.closePath();
        if (p.fill) { ctx.fillStyle = p.fill === true ? color : p.fill; ctx.fill(); }
        if (p.stroke !== false) ctx.stroke();
      } else if (p.k === 'ellipse') {
        ctx.beginPath();
        ctx.ellipse(p.cx, p.cy, Math.max(0, p.rx), Math.max(0, p.ry), 0, p.a0 ?? 0, p.a1 ?? Math.PI * 2);
        if (p.fill) { ctx.fillStyle = p.fill === true ? color : p.fill; ctx.fill(); }
        if (p.stroke !== false) ctx.stroke();
      } else if (p.k === 'text') {
        const tb = this.textBox(p);
        ctx.save();
        ctx.translate(p.x, p.y);
        if (p.rot) ctx.rotate(p.rot);
        ctx.setLineDash([]);
        if (p.bg || p.border) {
          ctx.beginPath();
          if (ctx.roundRect) ctx.roundRect(tb.bx, tb.by, tb.w, tb.h, p.radius || 0); else ctx.rect(tb.bx, tb.by, tb.w, tb.h);
          if (p.bg) { ctx.fillStyle = p.bg; ctx.fill(); }
          if (p.border) { ctx.strokeStyle = p.border; ctx.lineWidth = 1; ctx.stroke(); }
        }
        ctx.fillStyle = p.color || color; ctx.textAlign = 'left'; ctx.textBaseline = 'top';
        const inner = tb.w - tb.pad * 2;
        tb.lines.forEach((ln, i) => {
          const lw = ctx.measureText(ln).width;
          const off = p.align === 'center' ? (inner - lw) / 2 : p.align === 'right' ? inner - lw : 0;
          ctx.fillText(ln, tb.bx + tb.pad + off, tb.by + tb.pad + i * tb.lh + (tb.lh - (p.size || 12)) / 2);
        });
        ctx.restore();
      }
    }

    drawAxis(ctx, q, W, H, FW, FH) {
      if (!q.length) return;
      let tsH = 26;
      try { tsH = this.app.chart.timeScale().height(); } catch { /* */ }
      const timeTop = FH - tsH;
      ctx.save();
      ctx.setLineDash([]);
      ctx.font = `12px ${FONT()}`;
      ctx.textBaseline = 'middle';
      for (const a of q) {
        if (a.k === 'band') {
          ctx.fillStyle = 'rgba(41,98,255,0.18)';
          if (a.axis === 'price') { const t = Math.max(0, a.a), b = Math.min(H, a.b); if (b > t) ctx.fillRect(W + 1, t, FW - W - 1, b - t); }
          else { const l = Math.max(0, a.a), r = Math.min(W, a.b); if (r > l) ctx.fillRect(l, timeTop + 1, r - l, tsH - 1); }
          continue;
        }
        if (a.axis === 'price') {
          if (a.v < 0 || a.v > H) continue;
          const h = 20, y = Math.max(h / 2, Math.min(H - h / 2, a.v));
          ctx.fillStyle = a.bg || '#2962FF';
          ctx.beginPath(); if (ctx.roundRect) ctx.roundRect(W + 1, y - h / 2, FW - W - 2, h, 2); else ctx.rect(W + 1, y - h / 2, FW - W - 2, h); ctx.fill();
          ctx.fillStyle = '#fff'; ctx.textAlign = 'left'; ctx.fillText(a.text, W + 8, y + 0.5);
        } else {
          if (a.v < 0 || a.v > W) continue;
          const tw = ctx.measureText(a.text).width + 14, x = Math.max(tw / 2, Math.min(W - tw / 2, a.v));
          ctx.fillStyle = a.bg || '#2962FF';
          ctx.beginPath(); if (ctx.roundRect) ctx.roundRect(x - tw / 2, timeTop + 3, tw, tsH - 6, 2); else ctx.rect(x - tw / 2, timeTop + 3, tw, tsH - 6); ctx.fill();
          ctx.fillStyle = '#fff'; ctx.textAlign = 'center'; ctx.fillText(a.text, x, timeTop + tsH / 2);
        }
      }
      ctx.restore();
    }

    drawTemp(ctx, t) {
      const [x1, y1] = this.xy(t.a), [x2, y2] = this.xy(t.b);
      if ([x1, y1, x2, y2].some((v) => v == null)) return;
      if (t.type === 'zoom') {
        ctx.fillStyle = 'rgba(41,98,255,0.15)';
        ctx.fillRect(Math.min(x1, x2), 0, Math.abs(x2 - x1), this.plotH());
        return;
      }
      const fake = { type: 'datepricerange', pts: [t.a, t.b], color: '#2962FF', width: 1 };
      const { prims } = this.geom(fake, false, false);
      prims.forEach((p) => p.k !== 'axis' && this.drawPrim(ctx, p, fake));
    }
  }

  window.TD = window.TD || {};
  window.TD.Drawings = Drawings;
  window.TD.DRAW_STYLE_KEYS = STYLE_KEYS;
})();
