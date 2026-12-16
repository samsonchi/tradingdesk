/* tradingdesk — main application */
(function () {
  'use strict';
  const LW = window.LightweightCharts;
  const { DEFS, SOURCES } = TD.Indicators;
  const ICON = TD.ICONS;
  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => Array.from(r.querySelectorAll(s));
  const h = (html) => { const t = document.createElement('template'); t.innerHTML = html.trim(); const el = t.content.firstElementChild; TD.hydrateIcons(t.content); return el; };
  const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const uid = () => Math.random().toString(36).slice(2, 10);

  /* ======================= constants ======================= */
  const INTERVALS = [
    { id: '1T', label: '1 tick', short: '1T', sec: 1, tick: true, group: 'Ticks' },
    { id: '1', label: '1 minute', short: '1m', sec: 60, group: 'Minutes' },
    { id: '2', label: '2 minutes', short: '2m', sec: 120, group: 'Minutes' },
    { id: '3', label: '3 minutes', short: '3m', sec: 180, group: 'Minutes' },
    { id: '5', label: '5 minutes', short: '5m', sec: 300, group: 'Minutes' },
    { id: '10', label: '10 minutes', short: '10m', sec: 600, group: 'Minutes' },
    { id: '15', label: '15 minutes', short: '15m', sec: 900, group: 'Minutes' },
    { id: '30', label: '30 minutes', short: '30m', sec: 1800, group: 'Minutes' },
    { id: '60', label: '1 hour', short: '1h', sec: 3600, group: 'Hours' },
    { id: '120', label: '2 hours', short: '2h', sec: 7200, group: 'Hours' },
    { id: '240', label: '4 hours', short: '4h', sec: 14400, group: 'Hours' },
    { id: '480', label: '8 hours', short: '8h', sec: 28800, group: 'Hours' },
    { id: 'D', label: '1 day', short: 'D', sec: 86400, group: 'Days' },
    { id: 'W', label: '1 week', short: 'W', sec: 604800, agg: 'W', group: 'Days' },
    { id: 'M', label: '1 month', short: 'M', sec: 2592000, agg: 'M', group: 'Days' },
  ];
  const IVMAP = Object.fromEntries(INTERVALS.map((i) => [i.id, i]));

  const CHART_TYPES = [
    { id: 'bars', name: 'Bars' }, { id: 'candles', name: 'Candles' }, { id: 'hollow', name: 'Hollow candles' },
    { id: 'heikin', name: 'Heikin Ashi' }, { sep: true },
    { id: 'line', name: 'Line' }, { id: 'linemarkers', name: 'Line with markers' }, { id: 'step', name: 'Step line' },
    { id: 'area', name: 'Area' }, { id: 'baseline', name: 'Baseline' }, { id: 'columns', name: 'Columns' },
  ];

  const RANGES = [
    { id: '1D', iv: '1', days: 1, title: '1 day in 1 minute intervals' },
    { id: '5D', iv: '5', days: 5, title: '5 days in 5 minute intervals' },
    { id: '1M', iv: '30', days: 30, title: '1 month in 30 minute intervals' },
    { id: '3M', iv: '60', days: 90, title: '3 months in 1 hour intervals' },
    { id: '6M', iv: '120', days: 180, title: '6 months in 2 hour intervals' },
    { id: 'YTD', iv: 'D', ytd: true, title: 'Year to date in 1 day intervals' },
    { id: '1Y', iv: 'D', days: 365, title: '1 year in 1 day intervals' },
    { id: '5Y', iv: 'W', all: true, title: 'All available history in 1 week intervals' },
    { id: 'All', iv: 'M', all: true, title: 'All data in 1 month intervals' },
  ];

  const MARKETS = [
    { id: 'all', name: 'All' }, { id: 'forex', name: 'Forex' }, { id: 'indices', name: 'Indices' },
    { id: 'cryptocurrency', name: 'Crypto' }, { id: 'commodities', name: 'Commodities' }, { id: 'synthetic_index', name: 'Synthetics' },
  ];

  const CUR = {
    EUR: ['€', '#1a4fb4'], USD: ['$', '#2e7d32'], GBP: ['£', '#6a1b9a'], JPY: ['¥', '#c62828'], AUD: ['A$', '#00838f'],
    CAD: ['C$', '#d84315'], CHF: ['₣', '#e53935'], NZD: ['N$', '#283593'], MXN: ['M$', '#558b2f'], PLN: ['zł', '#ad1457'],
    XAU: ['Au', '#c9a227'], XAG: ['Ag', '#8d99ae'], XPT: ['Pt', '#78909c'], XPD: ['Pd', '#5d6d7e'], BTC: ['₿', '#f7931a'], ETH: ['Ξ', '#627eea'],
  };

  const COMPARE_COLORS = ['#FF9800', '#AB47BC', '#00BCD4', '#E91E63', '#8BC34A', '#795548'];
  const EMOJIS = ['🚀', '📈', '📉', '🔥', '💰', '⚠️', '✅', '❌', '⭐', '🎯', '👀', '💎', '🐂', '🐻', '⏰', '📌'];

  const DEFAULT_STATE = {
    symbol: 'frxEURUSD', interval: 'D', chartType: 'candles', theme: 'light',
    indicators: [], drawings: {}, compares: [],
    watchlist: [
      { section: 'Indices' }, 'OTC_DJI', 'OTC_SPC', 'OTC_NDX', 'OTC_GDAXI',
      { section: 'Forex' }, 'frxEURUSD', 'frxGBPUSD', 'frxUSDJPY', 'frxAUDUSD',
      { section: 'Crypto' }, 'cryBTCUSD', 'cryETHUSD', 'BINANCE:BTCUSDT', 'BINANCE:ETHUSDT', 'BINANCE:SOLUSDT', 'BINANCE:BNBUSDT',
      { section: 'Commodities' }, 'frxXAUUSD', 'frxXAGUSD',
      { section: 'Synthetics' }, 'R_100', 'R_75', '1HZ100V', 'BOOM1000', 'CRASH1000', 'stpRNG',
    ],
    alerts: [], alertLog: [], positions: [], orders: [], balance: 100000, orderQty: 1000,
    settings: { upColor: '#089981', downColor: '#F23645', grid: true, watermark: false, brand: true, scaleMode: 0, autoScale: true, crosshair: 'cross', showBidAsk: true },
    rightPanel: 'watchlist', rightOpen: true, bottomOpen: false, bottomTab: 'trading', layoutName: 'Unnamed', toolMemory: {}, magnet: 'off',
    toolDefaults: {}, drawHistory: {}, favIntervals: ['1', '5', '15', '60', '240', 'D'], mFavBar: { show: true, x: null, y: null }, mFavV: 3, favTools: ['trend', 'hline', 'fib', 'rect', 'longpos', 'text'], favBar: { show: false, x: null, y: null }, lastTool: 'cursor', cursorMode: 'cross', drawFlags: { stay: false, lock: false, hide: false }, hideInd: false, hidePos: false,
  };

  const STORE_KEY = 'tradingdesk.v1';
  function loadState() {
    try {
      const s = JSON.parse(localStorage.getItem(STORE_KEY));
      if (s) {
        const st = { ...JSON.parse(JSON.stringify(DEFAULT_STATE)), ...s, settings: { ...DEFAULT_STATE.settings, ...(s.settings || {}) } };
        if (typeof st.magnet === 'boolean') st.magnet = st.magnet ? 'strong' : 'off';
        st.drawFlags = { ...DEFAULT_STATE.drawFlags, ...(st.drawFlags || {}) };
        st.favBar = { ...DEFAULT_STATE.favBar, ...(st.favBar || {}) };
        st.mFavBar = { ...DEFAULT_STATE.mFavBar, ...(st.mFavBar || {}) };
        if (st.mFavV !== 3) { st.mFavBar = { show: true, x: null, y: null }; st.mFavV = 3; st.mDrawOpen = false; }
        if (!Array.isArray(st.favIntervals)) st.favIntervals = DEFAULT_STATE.favIntervals.slice();
        for (const list of Object.values(st.drawings || {})) for (const d of list) {
          if ((d.type === 'emoji' || d.type === 'text') && d.fontSize == null) d.fontSize = d.width || (d.type === 'emoji' ? 28 : 14);
          if ((d.type === 'rect' || d.type === 'ellipse') && d.fill && !d.bg) { d.bg = d.color; d.bgAlpha = 0.15; }
          if (d.type === 'fib' && !d.levels) Object.assign(d, JSON.parse(JSON.stringify(TD.TOOLS.fib.defaults)), { color: d.color });
        }
        return st;
      }
    } catch { /* ignore */ }
    return JSON.parse(JSON.stringify(DEFAULT_STATE));
  }

  /* ======================= helpers ======================= */
  const shortCode = (sym) => (sym || '').replace(/^(BINANCE:|frx|cry|OTC_)/, '');
  const titleCase = (s) => (s || '').replace(/_/g, ' ').replace(/\bOTC\b/i, 'OTC').replace(/\b\w/g, (c) => c.toUpperCase());
  const fmtNum = (v, d) => (v == null || isNaN(v) ? '—' : Number(v).toLocaleString('en-US', { minimumFractionDigits: d, maximumFractionDigits: d }));
  const fmtSigned = (v, d) => (v == null || isNaN(v) ? '—' : (v > 0 ? '+' : v < 0 ? '−' : '') + fmtNum(Math.abs(v), d));
  const fmtPct = (v) => (v == null || !isFinite(v) ? '—' : (v > 0 ? '+' : v < 0 ? '−' : '') + Math.abs(v).toFixed(2) + '%');
  const cls = (v) => (v > 0 ? 'up' : v < 0 ? 'down' : '');
  const pad = (n) => String(n).padStart(2, '0');
  const fmtTime = (t, withTime = true) => {
    const d = new Date(t * 1000);
    const date = `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())}`;
    return withTime ? `${date} ${pad(d.getUTCHours())}:${pad(d.getUTCMinutes())}` : date;
  };
  const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

  function aggregate(bars, mode) {
    const out = [];
    for (const b of bars) {
      const d = new Date(b.time * 1000);
      let key;
      if (mode === 'W') { const day = (d.getUTCDay() + 6) % 7; key = Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate() - day) / 1000; }
      else key = Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), 1) / 1000;
      const last = out[out.length - 1];
      if (last && last.time === key) { last.high = Math.max(last.high, b.high); last.low = Math.min(last.low, b.low); last.close = b.close; }
      else out.push({ time: key, open: b.open, high: b.high, low: b.low, close: b.close });
    }
    return out;
  }

  function heikin(bars) {
    const out = [];
    for (let i = 0; i < bars.length; i++) {
      const b = bars[i];
      const close = (b.open + b.high + b.low + b.close) / 4;
      const open = i === 0 ? (b.open + b.close) / 2 : (out[i - 1].open + out[i - 1].close) / 2;
      out.push({ time: b.time, open, close, high: Math.max(b.high, open, close), low: Math.min(b.low, open, close) });
    }
    return out;
  }

  function normCandles(cs, gran) {
    const out = [];
    for (const c of cs || []) {
      const t = c.epoch - (c.epoch % gran);
      const b = { time: t, open: +c.open, high: +c.high, low: +c.low, close: +c.close };
      const last = out[out.length - 1];
      if (last && last.time === t) { last.high = Math.max(last.high, b.high); last.low = Math.min(last.low, b.low); last.close = b.close; }
      else if (!last || t > last.time) out.push(b);
    }
    return out;
  }

  function alpha(hex, a) {
    const n = parseInt(hex.slice(1, 7), 16);
    return `rgba(${(n >> 16) & 255},${(n >> 8) & 255},${n & 255},${a})`;
  }

  /* ======================= UI primitives ======================= */
  let openMenuEl = null;
  function closeMenus() {
    if (openMenuEl) { openMenuEl.remove(); openMenuEl = null; }
    $$('.flyout').forEach((f) => f.remove());
  }
  function openMenu(anchor, items, { align = 'left', className = '', width } = {}) {
    closeMenus();
    const m = document.createElement('div');
    m.className = 'menu ' + className;
    if (width) m.style.minWidth = width + 'px';
    for (const it of items) {
      if (it.sep) { m.appendChild(h('<div class="m-sep"></div>')); continue; }
      if (it.title) { m.appendChild(h(`<div class="m-title">${esc(it.title)}</div>`)); continue; }
      if (it.el) { m.appendChild(it.el); continue; }
      const b = h(`<button class="m-item ${it.icon ? '' : 'noicon'} ${it.active ? 'active' : ''}">${it.icon ? `<span data-i="${it.icon}"></span>` : ''}<span>${esc(it.label)}</span>${it.key ? `<span class="k">${esc(it.key)}</span>` : ''}</button>`);
      b.addEventListener('click', (e) => { e.stopPropagation(); if (!it.keepOpen) closeMenus(); it.onClick && it.onClick(); });
      m.appendChild(b);
    }
    TD.hydrateIcons(m);
    document.getElementById('app').appendChild(m);
    const r = anchor.getBoundingClientRect();
    const mw = m.offsetWidth, mh = m.offsetHeight;
    let left = align === 'right' ? r.right - mw : r.left;
    left = Math.max(4, Math.min(left, window.innerWidth - mw - 4));
    let top = r.bottom + 4;
    if (top + mh > window.innerHeight - 4) top = Math.max(4, r.top - mh - 4);
    m.style.left = left + 'px'; m.style.top = top + 'px';
    openMenuEl = m;
    return m;
  }
  const outside = (e) => {
    if (openMenuEl && !openMenuEl.contains(e.target)) closeMenus();
    $$('.flyout').forEach((f) => { if (!f.contains(e.target) && !e.target.closest('.lt-group')) f.remove(); });
  };
  document.addEventListener('mousedown', outside);
  document.addEventListener('touchstart', outside, { passive: true });

  function openModal({ title, body, size = '', footer, onClose, noHead }) {
    closeMenus();
    const back = h(`<div class="modal-back"><div class="modal ${size}">${noHead ? '' : `<div class="modal-head"><h2>${esc(title)}</h2><button class="x" title="Close"><span data-i="close"></span></button></div>`}</div></div>`);
    const modal = back.firstElementChild;
    if (typeof body === 'string') modal.appendChild(h(`<div class="modal-body">${body}</div>`));
    else modal.appendChild(body);
    if (footer) {
      const f = h('<div class="modal-foot"></div>');
      footer.forEach((b) => { const btn = h(`<button class="btn ${b.cls || ''}">${esc(b.label)}</button>`); btn.onclick = () => b.onClick(api); f.appendChild(btn); });
      modal.appendChild(f);
    }
    TD.hydrateIcons(back);
    const api = {
      el: modal,
      close() { back.remove(); document.removeEventListener('keydown', onKey, true); onClose && onClose(); },
    };
    const onKey = (e) => { if (e.key === 'Escape') { e.stopPropagation(); api.close(); } };
    document.addEventListener('keydown', onKey, true);
    back.addEventListener('mousedown', (e) => { if (e.target === back) api.close(); });
    const x = modal.querySelector('.x'); if (x) x.onclick = () => api.close();
    $('#overlay-root').appendChild(back);
    return api;
  }

  function toast(msg, type = '', ms = 3500) {
    const t = h(`<div class="toast ${type}">${msg}</div>`);
    $('#toasts').appendChild(t);
    setTimeout(() => t.remove(), ms);
  }

  function beep() {
    try {
      const ctx = new (window.AudioContext || window.webkitAudioContext)();
      [0, 0.18].forEach((d) => {
        const o = ctx.createOscillator(), g = ctx.createGain();
        o.frequency.value = 880; o.connect(g); g.connect(ctx.destination);
        g.gain.setValueAtTime(0.15, ctx.currentTime + d); g.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + d + 0.15);
        o.start(ctx.currentTime + d); o.stop(ctx.currentTime + d + 0.16);
      });
    } catch { /* ignore */ }
  }

  /* ======================= App ======================= */
  const App = {
    state: loadState(),
    api: new TD.DerivAPI(),
    sources: null,
    symbols: new Map(),
    raw: [], full: [], displayBars: [],
    loadToken: 0,
    indEntries: [],
    compareSeries: [],
    priceLines: [],
    quotes: new Map(),
    tickSubs: new Map(),
    replay: { active: false, selecting: false, idx: 0, playing: false, timer: null, speed: 1 },
    crosshairIdx: null,
    dailyCache: new Map(),

    /* ---------- boot ---------- */
    init() {
      TD.hydrateIcons();
      this.sources = [TD.Sources.BinanceSource(), TD.Sources.DerivSource(this.api)];
      if (window.innerWidth < 980) { this.state.rightOpen = false; this.state.bottomOpen = false; }
      // link parameters (?symbol=…&interval=…) win over the saved layout — applied before the chart is built
      const qp = new URLSearchParams(location.search);
      if (qp.get('symbol')) this.state.symbol = qp.get('symbol');
      if (qp.get('interval') && IVMAP[qp.get('interval')]) this.state.interval = qp.get('interval');
      this.chartHost = $('#chart-host');
      this.applyTheme(false);
      this.createChart();
      this.drawings = new TD.Drawings(this);
      this.drawings.magnet = this.state.magnet || 'off';
      Object.assign(this.drawings, { stayInDrawing: !!this.state.drawFlags.stay, locked: !!this.state.drawFlags.lock, hidden: !!this.state.drawFlags.hide });
      this.buildLeftToolbar();
      this.bindTopbar();
      this.bindBottom();
      this.bindRightIcons();
      this.bindMobile();
      this.bindReplay();
      this.bindDrawToolbar();
      this.bindKeyboard();
      this.renderRanges();
      this.renderRightPanel();
      this.renderBottomPanel();
      this.updateTopbar();
      this.startClock();
      this.startCountdown();
      this.setupPWA();

      this.api.onStatus((s) => {
        const dot = $('#conn-dot'), txt = $('#conn-text');
        dot.className = 'live-dot ' + (s === 'open' ? 'open' : s === 'closed' ? 'closed' : '');
        txt.textContent = s === 'open' ? 'Deriv live' : s === 'closed' ? 'Reconnecting…' : 'Connecting…';
      });

      const ready = this.loadSymbolsBySource();
      (ready[this.src().id] || Promise.resolve()).then(() => {
        if (!this.symbols.has(this.state.symbol) && this.loadedSources.has(this.src().id)) this.state.symbol = DEFAULT_STATE.symbol;
        this.loadSymbol(this.state.symbol, true);
        this.syncTickSubs();
      });
      setInterval(() => this.loadSymbols(), 5 * 60 * 1000);
      window.addEventListener('resize', () => this.positionPaneLegends());
      window.addEventListener('beforeunload', () => this.saveNow());
      window.addEventListener('pagehide', () => this.saveNow());
      document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden') this.saveNow(); });
    },

    saveState() {
      clearTimeout(this._saveT);
      this._saveT = setTimeout(() => this.saveNow(), 120);
    },
    saveNow() {
      clearTimeout(this._saveT);
      try { localStorage.setItem(STORE_KEY, JSON.stringify(this.state)); }
      catch {
        // storage full: drop the oldest undo history and try again
        const h = this.state.drawHistory || {};
        for (const k of Object.keys(h)) { if (k !== this.state.symbol) delete h[k]; else { h[k].u = h[k].u.slice(-10); h[k].r = []; } }
        try { localStorage.setItem(STORE_KEY, JSON.stringify(this.state)); } catch { toast('Browser storage is full — could not save', 'err'); }
      }
    },
    notify(msg) { toast(msg, '', 2000); },

    src(sym = this.state.symbol) { return this.sources.find((x) => x.owns(sym)) || this.sources[this.sources.length - 1]; },
    exch(sym = this.state.symbol) { return this.meta(sym).exchange || this.src(sym).exchange; },

    // returns a promise per source so the chart can start as soon as *its* source is ready
    loadSymbolsBySource() {
      this.loadedSources = this.loadedSources || new Set();
      return Object.fromEntries(this.sources.map((src) => [src.id, (async () => {
        try {
          const list = await src.symbols();
          for (const m of list) this.symbols.set(m.symbol, m);
          this.loadedSources.add(src.id);
        } catch (e) {
          toast(`Could not load ${src.name} symbols: ${esc(e.message || e.code || 'network error')}`, 'err', 5000);
        }
        if (this.mainSeries) { this.updateLegendHeader(); this.renderRightPanel(); this.updateMobileBar(); }
      })()]));
    },
    async loadSymbols() { await Promise.all(Object.values(this.loadSymbolsBySource())); },

    meta(sym = this.state.symbol) {
      return this.symbols.get(sym) || { symbol: sym, name: shortCode(sym), market: String(sym).startsWith('BINANCE:') ? 'cryptocurrency' : '', submarket: '', pip: 0.01, decimals: 2, open: String(sym).startsWith('BINANCE:'), exchange: this.sources ? this.src(sym).exchange : 'Deriv' };
    },
    decimals(sym = this.state.symbol) { return this.meta(sym).decimals; },
    pipSize() { return this.meta().pip; },
    formatPrice(p) { return fmtNum(p, this.decimals()); },
    iv() { return IVMAP[this.state.interval] || IVMAP.D; },
    intervalSec() { return this.iv().sec; },
    colors() {
      const dark = this.state.theme === 'dark';
      return {
        bg: dark ? '#131722' : '#ffffff', text: dark ? '#d1d4dc' : '#131722', grid: dark ? 'rgba(42,46,57,0.6)' : 'rgba(42,46,57,0.06)',
        border: dark ? '#2a2e39' : '#e0e3eb', sub: dark ? '#787b86' : '#6a6d78', label: dark ? '#363a45' : '#131722',
      };
    },

    /* ---------- chart ---------- */
    chartOptions() {
      const c = this.colors(), st = this.state.settings;
      const ch = st.crosshair;
      return {
        autoSize: true,
        layout: {
          background: { type: 'solid', color: c.bg }, textColor: c.text, fontSize: 12,
          fontFamily: '-apple-system, BlinkMacSystemFont, "Trebuchet MS", Roboto, Ubuntu, sans-serif',
          attributionLogo: true,
          panes: { separatorColor: c.border, separatorHoverColor: alpha('#2962ff', 0.2), enableResize: true },
        },
        grid: { vertLines: { color: c.grid, visible: st.grid }, horzLines: { color: c.grid, visible: st.grid } },
        crosshair: {
          mode: this.drawings && this.drawings.magnet === 'strong' ? LW.CrosshairMode.Magnet : LW.CrosshairMode.Normal,
          vertLine: { color: '#9598a1', width: 1, style: LW.LineStyle.LargeDashed, labelBackgroundColor: c.label, visible: ch === 'cross' },
          horzLine: { color: '#9598a1', width: 1, style: LW.LineStyle.LargeDashed, labelBackgroundColor: c.label, visible: ch === 'cross' },
        },
        rightPriceScale: { borderColor: c.border, scaleMargins: { top: 0.12, bottom: 0.08 }, mode: this.effectiveScaleMode(), autoScale: st.autoScale },
        timeScale: { borderColor: c.border, timeVisible: !['D', 'W', 'M'].includes(this.state.interval), secondsVisible: this.iv().tick, rightOffset: 8, barSpacing: 7, minBarSpacing: 0.5 },
        localization: { priceFormatter: (p) => this.formatPrice(p) },
        handleScale: { axisPressedMouseMove: { time: true, price: true } },
      };
    },

    effectiveScaleMode() {
      if (this.state.compares.length && !this.iv().tick) return LW.PriceScaleMode.Percentage;
      return [LW.PriceScaleMode.Normal, LW.PriceScaleMode.Logarithmic, LW.PriceScaleMode.Percentage][this.state.settings.scaleMode] ?? 0;
    },

    createChart() {
      this.chart = LW.createChart(this.chartHost, this.chartOptions());
      this.createMainSeries();
      this.chart.subscribeCrosshairMove((p) => this.onCrosshair(p));
      this.chart.subscribeClick((p) => this.onChartClick(p));
      this.chart.timeScale().subscribeVisibleLogicalRangeChange((r) => this.onRangeChange(r));
      new ResizeObserver(() => this.positionPaneLegends()).observe(this.chartHost);
    },

    effectiveType() {
      const t = this.state.chartType;
      if (this.iv().tick && ['candles', 'hollow', 'heikin', 'bars', 'columns'].includes(t)) return 'line';
      return t;
    },

    createMainSeries() {
      if (this.mainSeries) { this.chart.removeSeries(this.mainSeries); this.mainSeries = null; }
      const st = this.state.settings, up = st.upColor, dn = st.downColor;
      const d = this.decimals();
      const priceFormat = { type: 'price', precision: d, minMove: 1 / 10 ** d };
      const common = { priceFormat, lastValueVisible: true, priceLineVisible: true, priceLineWidth: 1, priceLineStyle: LW.LineStyle.Dotted };
      let s;
      switch (this.effectiveType()) {
        case 'bars': s = this.chart.addSeries(LW.BarSeries, { ...common, upColor: up, downColor: dn, thinBars: false }); break;
        case 'hollow': s = this.chart.addSeries(LW.CandlestickSeries, { ...common, upColor: 'rgba(0,0,0,0)', downColor: dn, borderUpColor: up, borderDownColor: dn, wickUpColor: up, wickDownColor: dn, borderVisible: true }); break;
        case 'line': s = this.chart.addSeries(LW.LineSeries, { ...common, color: '#2962FF', lineWidth: 2 }); break;
        case 'linemarkers': s = this.chart.addSeries(LW.LineSeries, { ...common, color: '#2962FF', lineWidth: 2, pointMarkersVisible: true, pointMarkersRadius: 2.5 }); break;
        case 'step': s = this.chart.addSeries(LW.LineSeries, { ...common, color: '#2962FF', lineWidth: 2, lineType: LW.LineType.WithSteps }); break;
        case 'area': s = this.chart.addSeries(LW.AreaSeries, { ...common, lineColor: '#2962FF', lineWidth: 2, topColor: 'rgba(41,98,255,0.28)', bottomColor: 'rgba(41,98,255,0.02)' }); break;
        case 'baseline': s = this.chart.addSeries(LW.BaselineSeries, { ...common, baseValue: { type: 'price', price: 0 }, topLineColor: up, topFillColor1: alpha(up, 0.28), topFillColor2: alpha(up, 0.05), bottomLineColor: dn, bottomFillColor1: alpha(dn, 0.05), bottomFillColor2: alpha(dn, 0.28), lineWidth: 2 }); break;
        case 'columns': s = this.chart.addSeries(LW.HistogramSeries, { ...common }); break;
        default: s = this.chart.addSeries(LW.CandlestickSeries, { ...common, upColor: up, downColor: dn, borderVisible: false, wickUpColor: up, wickDownColor: dn });
      }
      this.mainSeries = s;
      if (this.state.settings.watermark) this.applyWatermark();
    },

    applyWatermark() {
      try {
        if (this.watermark) { this.watermark.detach(); this.watermark = null; }
        if (this.mobile) {
          const ivs = this.iv(), txt = ivs.tick ? '1T' : ivs.agg ? ivs.id : ivs.sec >= 86400 ? '1D' : ivs.sec >= 3600 ? `${ivs.sec / 3600}H` : String(ivs.sec / 60);
          this.watermark = LW.createTextWatermark(this.chart.panes()[0], { horzAlign: 'center', vertAlign: 'center', lines: [{ text: `${shortCode(this.state.symbol)}, ${txt}`, color: this.state.theme === 'dark' ? 'rgba(209,212,220,0.07)' : 'rgba(19,23,34,0.09)', fontSize: 64 }] });
          return;
        }
        if (!this.state.settings.watermark) return;
        this.watermark = LW.createTextWatermark(this.chart.panes()[0], {
          horzAlign: 'center', vertAlign: 'center',
          lines: [
            { text: `${shortCode(this.state.symbol)}, ${this.iv().short}`, color: this.state.theme === 'dark' ? 'rgba(209,212,220,0.08)' : 'rgba(19,23,34,0.07)', fontSize: 64, fontStyle: 'bold' },
            { text: this.meta().name, color: this.state.theme === 'dark' ? 'rgba(209,212,220,0.08)' : 'rgba(19,23,34,0.07)', fontSize: 22 },
          ],
        });
      } catch { /* ignore */ }
    },

    toSeriesData(bars) {
      const st = this.state.settings;
      switch (this.effectiveType()) {
        case 'heikin': return heikin(bars);
        case 'line': case 'linemarkers': case 'step': case 'area': case 'baseline':
          return bars.map((b) => ({ time: b.time, value: b.close }));
        case 'columns': return bars.map((b) => ({ time: b.time, value: b.close, color: alpha(b.close >= b.open ? st.upColor : st.downColor, 0.6) }));
        default: return bars.map((b) => ({ time: b.time, open: b.open, high: b.high, low: b.low, close: b.close }));
      }
    },

    applyTheme(updateChart = true) {
      const app = $('#app');
      app.classList.toggle('theme-dark', this.state.theme === 'dark');
      app.classList.toggle('theme-light', this.state.theme !== 'dark');
      const tb = $('#btn-theme span');
      if (tb) { tb.dataset.i = this.state.theme === 'dark' ? 'sun' : 'moon'; delete tb.dataset.iDone; TD.hydrateIcons($('#btn-theme')); }
      $('#brand-mark').classList.toggle('off', !this.state.settings.brand);
      if (updateChart && this.chart) {
        this.chart.applyOptions(this.chartOptions());
        this.rebuildIndicators();
        this.applyWatermark();
        this.drawings.dirty();
      }
    },

    /* ---------- data loading ---------- */
    async loadSymbol(sym, initial = false) {
      if (!initial && sym === this.state.symbol && this.raw.length) return;
      this.state.symbol = sym;
      this.state.recentSyms = [sym, ...(this.state.recentSyms || []).filter((x) => x !== sym)].slice(0, 15);
      if (this.drawings) { this.drawings.selectedId = null; this.drawings.hoverId = null; if (this.drawings.creating) this.drawings.cancelCreate(); }
      this.onSelectDrawing(null);
      this.createMainSeries();
      this.rebuildIndicators();
      this.updateTopbar();
      this.updateLegendHeader();
      this.renderRightPanel();
      this.syncTickSubs();
      this.saveNow();
      this.syncUrl();
      document.title = `${shortCode(sym)} — tradingdesk`;
      await this.loadData();
    },

    async setInterval(id) {
      if (!IVMAP[id]) return;
      if (id === this.state.interval && this.raw.length) return;
      const wasTick = this.iv().tick;
      this.state.interval = id;
      this.chart.applyOptions({ timeScale: { timeVisible: !['D', 'W', 'M'].includes(id), secondsVisible: !!IVMAP[id].tick }, rightPriceScale: { mode: this.effectiveScaleMode() } });
      if (wasTick !== !!IVMAP[id].tick) this.createMainSeries();
      this.updateTopbar();
      this.saveNow();
      this.syncUrl();
      await this.loadData();
    },

    syncUrl() {
      try {
        const u = new URL(location.href);
        u.searchParams.set('symbol', this.state.symbol);
        u.searchParams.set('interval', this.state.interval);
        history.replaceState(null, '', u);
      } catch { /* file:// etc. */ }
    },

    setChartType(t) {
      this.state.chartType = t;
      this.createMainSeries();
      this.fullRender(false);
      this.refreshPriceLines();
      this.updateTopbar();
      this.saveState();
    },

    showMsg(html) {
      const m = $('#chart-msg');
      if (!html) { m.classList.add('hidden'); return; }
      m.innerHTML = html; m.classList.remove('hidden');
    },

    stopLive() {
      if (this.liveSub) { this.liveSub.unsubscribe(); this.liveSub = null; }
    },

    async loadData() {
      clearTimeout(this.retryTimer);
      const token = ++this.loadToken;
      this.stopLive();
      this.exitReplay(true);
      this.raw = []; this.noMore = false; this.loadingMore = false;
      this.full = []; this.displayBars = [];
      this.mainSeries.setData([]);
      this.showMsg('<span class="spinner"></span> Loading data…');
      const sym = this.state.symbol, iv = this.iv();
      try {
        if (iv.tick) {
          const bars = await this.src(sym).ticks(sym, 1000);
          if (token !== this.loadToken) return;
          this.raw = bars;
          this.noMore = true;
        } else {
          const gran = iv.agg ? 86400 : iv.sec;
          const bars = await this.src(sym).candles(sym, gran, { count: iv.agg ? 5000 : 1000 });
          if (token !== this.loadToken) return;
          this.raw = bars;
          if (iv.agg) await this.loadAllHistory(token);
        }
      } catch (e) {
        if (token !== this.loadToken) return;
        const src = this.src(sym);
        if (src.isTransient && src.isTransient(e)) {
          // the exchange's price feed is struggling (e.g. Deriv answering "RequestTimeout") — keep retrying
          this.loadRetries = (this.loadRetries || 0) + 1;
          let wait = Math.min(60, 5 * 2 ** Math.min(this.loadRetries - 1, 4));
          const tick = () => {
            if (token !== this.loadToken) return;
            if (wait <= 0) { this.loadData(); return; }
            this.showMsg(`<span class="spinner"></span><div><b>${esc(src.name)}'s price feed isn't responding</b><br/><span style="font-size:12px">Their server returned “${esc(e.message || e.code)}”. Retrying in ${wait}s… <a href="#" id="retry-now">Retry now</a></span></div>`);
            const a = document.getElementById('retry-now'); if (a) a.onclick = (ev) => { ev.preventDefault(); this.loadData(); };
            wait--; this.retryTimer = setTimeout(tick, 1000);
          };
          clearTimeout(this.retryTimer); tick();
          return;
        }
        this.showMsg(`⚠️ ${esc(e.message || e.code || 'Failed to load data')}`);
        return;
      }
      this.loadRetries = 0;
      if (token !== this.loadToken) return;
      if (!this.raw.length) {
        this.showMsg(iv.tick ? 'No recent ticks — the market is closed. Pick a candle interval to see history.' : 'No data available for this interval.');
      } else this.showMsg(null);
      this.fullRender(true);
      this.startLive(token);
      this.loadCompares();
      this.loadDailyStats(sym);
    },

    async loadAllHistory(token) {
      for (let i = 0; i < 12 && !this.noMore; i++) {
        await this.loadMore(token, true);
      }
    },

    async loadMore(token = this.loadToken, silent = false) {
      if (this.loadingMore || this.noMore || !this.raw.length || this.iv().tick) return false;
      this.loadingMore = true;
      const iv = this.iv(), gran = iv.agg ? 86400 : iv.sec;
      const end = this.raw[0].time - 1;
      try {
        const got = await this.src().candles(this.state.symbol, gran, { count: iv.agg ? 5000 : 1000, end });
        if (token !== this.loadToken) return false;
        const older = got.filter((b) => b.time < this.raw[0].time);
        if (!older.length) { this.noMore = true; return false; }
        this.raw = older.concat(this.raw);
        if (!silent) this.fullRender(false);
        return true;
      } catch {
        this.noMore = true; return false;
      } finally {
        this.loadingMore = false;
      }
    },

    async ensureHistory(fromTime) {
      const token = this.loadToken;
      let guard = 0;
      while (this.raw.length && this.raw[0].time > fromTime && !this.noMore && guard++ < 15) {
        const ok = await this.loadMore(token, true);
        if (!ok) break;
      }
      if (token === this.loadToken) this.fullRender(false);
    },

    startLive(token) {
      const sym = this.state.symbol, iv = this.iv(), src = this.src(sym);
      this.stopLive();
      if (iv.tick) {
        this.liveSub = src.subscribeTicks(sym, ({ price: p, epoch: t }) => {
          if (token !== this.loadToken) return;
          const last = this.raw[this.raw.length - 1];
          if (last && last.time === t) Object.assign(last, { high: Math.max(last.high, p), low: Math.min(last.low, p), close: p });
          else if (!last || t > last.time) this.raw.push({ time: t, open: p, high: p, low: p, close: p });
          if (this.raw.length > 5000) this.raw.splice(0, this.raw.length - 5000);
          if (this.raw.length === 1) this.showMsg(null);
          this.liveRender();
        });
        return;
      }
      const gran = iv.agg ? 86400 : iv.sec;
      this.liveSub = src.subscribeCandles(sym, gran, (bar) => {
        if (token !== this.loadToken) return;
        this.applyBar(bar);
        this.liveRender();
      });
    },

    applyBar(b) {
      const raw = this.raw, last = raw[raw.length - 1];
      if (b.merge) {
        // a finer live bar inside a larger bucket (e.g. 1m bars building a 2m candle)
        delete b.merge;
        if (last && last.time === b.time) { last.high = Math.max(last.high, b.high); last.low = Math.min(last.low, b.low); last.close = b.close; return; }
      }
      if (!last || b.time > last.time) raw.push(b);
      else if (b.time === last.time) raw[raw.length - 1] = b;
      else {
        const i = raw.findIndex((x) => x.time === b.time);
        if (i >= 0) raw[i] = b;
      }
    },

    baseBars() {
      const iv = this.iv();
      return iv.agg ? aggregate(this.raw, iv.agg) : this.raw;
    },

    fullRender(fit) {
      this.full = this.baseBars();
      this.displayBars = this.replay.active ? this.full.slice(0, this.replay.idx) : this.full;
      try { this.mainSeries.setData(this.toSeriesData(this.displayBars)); } catch (e) { console.error(e); }
      if (this.effectiveType() === 'baseline' && this.displayBars.length) {
        const cl = this.displayBars.map((b) => b.close);
        this.mainSeries.applyOptions({ baseValue: { type: 'price', price: (Math.max(...cl) + Math.min(...cl)) / 2 } });
      }
      this.computeIndicators(true);
      if (fit) {
        const n = this.displayBars.length;
        const pw = this.chart.timeScale().width() || 800;
        const show = Math.round(Math.min(this.iv().tick ? 300 : this.state.interval === 'M' ? 80 : 220, Math.max(45, pw / (this.mobile ? 6 : 4))));
        this.chart.timeScale().setVisibleLogicalRange({ from: Math.max(-5, n - show), to: n + 8 });
      }
      this.refreshPriceLines();
      this.updateLegend();
      this.drawings.dirty();
      if (this.replay.active) this.updateReplayInfo();
    },

    liveRender() {
      const prevLen = this.full.length;
      this.full = this.baseBars();
      if (this.replay.active) return;
      if (this.full.length - prevLen > 1 || this.full.length < prevLen || this.effectiveType() === 'baseline' && prevLen === 0) { this.fullRender(false); return; }
      this.displayBars = this.full;
      const last = this.full[this.full.length - 1];
      if (!last) return;
      try {
        const data = this.effectiveType() === 'heikin' ? heikin(this.full.slice(-500)).pop() : this.toSeriesData([last])[0];
        this.mainSeries.update(data);
      } catch { this.fullRender(false); return; }
      this.computeIndicators(false);
      if (this.crosshairIdx == null) this.updateLegend();
      this.updatePositionLines();
      this.updateCountdown();
      if (prevLen !== this.full.length) this.drawings.dirty();
    },

    onRangeChange(r) {
      if (!r || this.replay.active) return;
      if (r.from < 15 && !this.noMore && !this.loadingMore && this.raw.length) this.loadMore();
    },

    /* ---------- compares ---------- */
    async loadCompares() {
      this.compareSeries.forEach((c) => this.chart.removeSeries(c.series));
      this.compareSeries = [];
      const iv = this.iv();
      this.chart.applyOptions({ rightPriceScale: { mode: this.effectiveScaleMode() } });
      if (iv.tick || !this.state.compares.length) { this.renderCompareLegend(); return; }
      const token = this.loadToken;
      const gran = iv.agg ? 86400 : iv.sec;
      for (const [i, sym] of this.state.compares.entries()) {
        const color = COMPARE_COLORS[i % COMPARE_COLORS.length];
        const series = this.chart.addSeries(LW.LineSeries, { color, lineWidth: 2, priceLineVisible: false, lastValueVisible: true, title: shortCode(sym) });
        const entry = { sym, series, color, bars: [] };
        this.compareSeries.push(entry);
        try {
          const first = this.raw[0] ? this.raw[0].time : undefined;
          let bars = await this.src(sym).candles(sym, gran, { count: 5000, end: 'latest', start: first });
          if (token !== this.loadToken) return;
          if (iv.agg) bars = aggregate(bars, iv.agg);
          entry.bars = bars;
          series.setData(bars.map((b) => ({ time: b.time, value: b.close })));
        } catch { /* ignore */ }
      }
      this.renderCompareLegend();
    },

    addCompare(sym) {
      if (sym === this.state.symbol || this.state.compares.includes(sym)) return;
      this.state.compares.push(sym);
      this.saveState();
      this.loadCompares();
    },
    removeCompare(sym) {
      this.state.compares = this.state.compares.filter((s) => s !== sym);
      this.saveState();
      this.loadCompares();
    },

    renderCompareLegend() {
      const box = $('#lg-compares');
      box.innerHTML = '';
      for (const c of this.compareSeries) {
        const last = c.bars[c.bars.length - 1];
        const row = h(`<div class="ind-row"><span class="t" style="color:${c.color}">${esc(shortCode(c.sym))}</span><span class="v" style="color:${c.color}">${last ? fmtNum(last.close, this.decimals(c.sym)) : ''}</span><span class="acts"><button title="Remove"><span data-i="close-sm"></span></button></span></div>`);
        row.querySelector('button').onclick = () => this.removeCompare(c.sym);
        box.appendChild(row);
      }
    },

    /* ---------- indicators ---------- */
    addIndicator(type) {
      const def = DEFS[type];
      this.state.indicators.push({ id: uid(), type, params: { ...def.params }, colors: {}, visible: true });
      this.rebuildIndicators();
      this.saveState();
      this.renderRightPanel();
    },
    removeIndicator(id) {
      this.state.indicators = this.state.indicators.filter((i) => i.id !== id);
      this.rebuildIndicators();
      this.saveState();
      this.renderRightPanel();
    },
    toggleIndicator(id) {
      const ind = this.state.indicators.find((i) => i.id === id);
      if (!ind) return;
      ind.visible = ind.visible === false;
      const e = this.indEntries.find((x) => x.ind.id === id);
      if (e) e.plots.forEach((p) => p.series.applyOptions({ visible: ind.visible && !this.state.hideInd }));
      if (e?.def.shapes) this.computeIndicators(true);
      this.renderIndicatorLegends();
      this.saveState();
      this.renderRightPanel();
    },

    rebuildIndicators() {
      if (!this.chart) return;
      for (const e of this.indEntries) for (const p of e.plots) { try { this.chart.removeSeries(p.series); } catch { /* */ } }
      this.indEntries = [];
      let pane = 1;
      const d = this.decimals();
      for (const ind of this.state.indicators) {
        const def = DEFS[ind.type];
        if (!def) continue;
        if (ind.type === 'crt') ind.params = { ...def.params, ...ind.params };
        if (def.normalize) ind.params = def.normalize(ind.params);
        const paneIdx = def.overlay ? 0 : pane++;
        const priceBased = def.overlay || ['atr', 'macd', 'mom', 'stdev'].includes(ind.type);
        const precision = priceBased ? d : 2;
        const plots = def.shapes ? [] : def.plots.map((pl, k) => {
          const color = (ind.colors && ind.colors[pl.key]) || pl.color;
          const opts = {
            color, lineWidth: pl.type === 'dots' ? 1 : 1.5, priceLineVisible: false, lastValueVisible: true, crosshairMarkerVisible: pl.type !== 'dots',
            visible: ind.visible !== false && !this.state.hideInd, priceFormat: { type: 'price', precision, minMove: 1 / 10 ** precision },
          };
          let series;
          if (pl.type === 'histogram') series = this.chart.addSeries(LW.HistogramSeries, opts, paneIdx);
          else series = this.chart.addSeries(LW.LineSeries, { ...opts, lineVisible: pl.type !== 'dots', pointMarkersVisible: pl.type === 'dots', pointMarkersRadius: 1.5 }, paneIdx);
          if (k === 0 && def.levels) {
            def.levels.forEach((lv) => series.createPriceLine({ price: lv, color: '#787b86', lineWidth: 1, lineStyle: LW.LineStyle.Dashed, axisLabelVisible: false, title: '' }));
          }
          return { pl, series, color };
        });
        this.indEntries.push({ ind, def, plots, paneIdx, res: null });
      }
      // pane sizing
      const panes = this.chart.panes();
      panes.forEach((p, i) => { try { p.setStretchFactor(i === 0 ? 3 : 1); } catch { /* */ } });
      this.computeIndicators(true);
      this.renderIndicatorLegends();
    },

    // Keep SMT independent of Compare, which changes the chart's price scale.
    smtContext(e, bars) {
      const iv = this.iv(), symbol = this.state.symbol;
      if (iv.tick) return { peerNote: 'Use a candle interval' };
      const pairs = { frxXAGUSD: 'frxXAUUSD', frxXAUUSD: 'frxXAGUSD',
        frxEURUSD: 'frxGBPUSD', frxGBPUSD: 'frxEURUSD',
        'BINANCE:BTCUSDT': 'BINANCE:ETHUSDT', 'BINANCE:ETHUSDT': 'BINANCE:BTCUSDT' };
      const input = (e.ind.params.comparisonSymbol || 'Auto').trim().toUpperCase();
      let peer = pairs[symbol];
      if (input !== 'AUTO') {
        peer = [...this.symbols.keys()].find(s => s.toUpperCase() === input) ||
          [...this.symbols.keys()].find(s => shortCode(s).toUpperCase() === input) ||
          (input.startsWith('FRX') ? 'frx' + input.slice(3) : /^[A-Z]{6}$/.test(input) ? 'frx' + input : input);
      }
      if (!peer || symbol === peer) return { peerNote: 'Set a different comparison symbol' };
      const key = [this.loadToken, symbol, iv.id, peer, this.replay.active].join('|');
      const last = bars.at(this.replay.active ? -1 : -2);
      if (!last) return { peerNote: 'Waiting for closed candles' };
      if (e.peer?.key !== key) e.peer = { key };
      const cache = e.peer;
      const target = last.time;
      // In replay prefetch ahead, then match only timestamps in the displayed prefix.
      const end = this.replay.active ? Math.min(this.full.at(-1).time, target + 300 * iv.sec) : target;
      const covered = cache.bars && target >= cache.first && target <= cache.end;
      if (!covered && !cache.loading && Date.now() >= (cache.retry || 0)) {
        cache.loading = true;
        const gran = iv.agg ? 86400 : iv.sec;
        const until = iv.agg ? (this.full.find(x => x.time > end)?.time || Date.now() / 1000) : end + gran;
        this.src(peer).candles(peer, gran, { count: iv.agg ? 5000 : 1000, end: Math.floor(until) - 1 })
          .then(data => {
            if (!data.length) throw new Error('No comparison candles');
            cache.bars = iv.agg ? aggregate(data, iv.agg) : data;
            cache.first = Math.min(target, cache.bars[0].time);
            cache.end = end;
            cache.retry = 0;
          }).catch(() => { cache.retry = Date.now() + 30000; })
          .finally(() => {
            cache.loading = false;
            if (e.peer === cache && this.indEntries.includes(e) && e.ind.visible !== false)
              this.computeIndicators(true);
          });
      }
      if (covered || (cache.loading && cache.bars && !this.replay.active)) return { peerSymbol: shortCode(peer), peerBars: cache.bars };
      return { peerNote: shortCode(peer) + (cache.loading ? ' · Loading…' : ' · Data unavailable') };
    },

    computeIndicators(full) {
      const bars = this.displayBars;
      for (const e of this.indEntries) {
        if (!bars.length) { e.plots.forEach((p) => p.series.setData([])); e.res = null; continue; }
        if (e.def.shapes && e.ind.visible === false) { e.res = null; e.sig = null; e.touch = null; continue; }
        if (e.def.shapes && !full && e.res && e.shapeLen === bars.length && Date.now() - (e.shapeAt || 0) < 1000) continue;
        let res;
        const ctx = { iv: this.intervalSec(), live: !this.replay.active, colors: Object.fromEntries(e.def.plots.map((pl) => [pl.key, (e.ind.colors && e.ind.colors[pl.key]) || pl.color])) };
        if (e.ind.type === 'smt') Object.assign(ctx, this.smtContext(e, bars));
        try { res = e.def.calc(bars, e.ind.params, ctx); } catch (err) { console.error(err); continue; }
        e.res = res;
        if (e.def.shapes) {
          e.shapeLen = bars.length; e.shapeAt = Date.now();
          if (e.ind.params.alertOnTouch) this.checkZoneTouches(e, bars); else e.touch = null;
          if (e.ind.params.alertOnSweep || e.ind.params.alertOnCRT || e.ind.params.alertOnSignal) {
            if (e.ind.type !== 'smt' || ctx.peerBars) this.checkSignals(e, bars);
          } else e.sig = null;
        }
        for (const p of e.plots) {
          const arr = res[p.pl.key], colors = p.pl.colorKey ? res[p.pl.colorKey] : null;
          const point = (i) => {
            const v = arr[i];
            if (v == null || !isFinite(v)) return { time: bars[i].time };
            const o = { time: bars[i].time, value: v };
            if (colors && colors[i]) o.color = colors[i];
            return o;
          };
          if (full) p.series.setData(bars.map((_, i) => point(i)));
          else { try { p.series.update(point(bars.length - 1)); } catch { p.series.setData(bars.map((_, i) => point(i))); } }
        }
      }
      // shapes from price-action indicators (FVG, order blocks, sessions…) go to the drawing layer
      this.indShapes = this.state.hideInd ? [] : this.indEntries.filter((e) => e.def.shapes && e.ind.visible !== false && e.res && e.res.shapes).flatMap((e) => e.res.shapes);
      if (this.drawings) this.drawings.dirty();
      if (this.crosshairIdx == null) this.updateIndicatorValues();
    },

    /* Alert when the live candle enters an FVG / order block / breaker zone.
       Fires once per zone (on the first touch after the zone formed), only on live data, never for history. */
    checkZoneTouches(e, bars) {
      if (this.replay.active || !bars.length || !e.res || !e.res.shapes) return;
      const sym = this.state.symbol, last = bars[bars.length - 1], n = bars.length;
      const key = `${sym}|${this.state.interval}|${e.ind.id}`;
      const fresh = !e.touch || e.touch.key !== key;
      if (fresh) e.touch = { key, inside: new Map() };
      const fired = (this.state.zoneFired = this.state.zoneFired || []);
      for (const s of e.res.shapes) {
        const z = s.zone;
        if (!z || !z.active || n - 1 < z.from) continue;
        const inside = last.low <= z.top && last.high >= z.bot;
        const was = e.touch.inside.get(z.id);
        e.touch.inside.set(z.id, inside);
        if (fresh || (was === undefined && z.from !== n - 1) || z.fresh === false || !inside || was) continue;  // need a fresh outside → inside transition
        const fid = `${sym}|${this.state.interval}|${z.id}`;
        if (fired.includes(fid)) continue;
        fired.push(fid); if (fired.length > 500) fired.splice(0, fired.length - 500);
        const d = this.decimals(sym);
        const title = `${shortCode(sym)} ${this.iv().short}: price touched ${z.name}`;
        const text = `Zone ${fmtNum(z.bot, d)} – ${fmtNum(z.top, d)} · price ${fmtNum(last.close, d)}`;
        this.notifyAlert(title, text);
        this.saveState();
      }
    },

    /* Alert on new confirmed events (liquidity sweep, CRT) — only those that appear while watching, never history. */
    checkSignals(e, bars) {
      if (this.replay.active || !e.res || !e.res.shapes) return;
      const sym = this.state.symbol, key = `${sym}|${this.state.interval}|${e.ind.id}|${JSON.stringify(e.ind.params)}`;
      const sigs = e.res.shapes.map((s) => s.signal).filter(Boolean);
      if (!e.sig || e.sig.key !== key) { e.sig = { key, seen: new Set(sigs.map((g) => g.id)) }; return; }
      const fired = (this.state.zoneFired = this.state.zoneFired || []);
      for (const g of sigs) {
        if (e.sig.seen.has(g.id)) continue;
        e.sig.seen.add(g.id);
        if (g.at < bars.length - 3) continue; // only the candle(s) that just closed
        const fid = `${sym}|${this.state.interval}|${g.id}`;
        if (fired.includes(fid)) continue;
        fired.push(fid); if (fired.length > 500) fired.splice(0, fired.length - 500);
        const d = this.decimals(sym);
        const text = g.text.replace(/-?\d+\.\d+(e-?\d+)?/g, (m) => fmtNum(+m, d));
        this.notifyAlert(`${shortCode(sym)} ${this.iv().short}: ${g.name}`, text);
        this.saveState();
      }
    },

    notifyAlert(title, text) {
      this.log('alert', title, text);
      toast(`⏰ <b>${esc(title)}</b><br/>${esc(text)}`, 'alert', 9000);
      beep();
      this.systemNotify(`tradingdesk — ${title}`, text);
    },

    // Android Chrome only allows notifications through the service worker; desktop accepts both
    async systemNotify(title, body) {
      if (navigator.vibrate) navigator.vibrate([200, 100, 200]);
      if (!('Notification' in window) || Notification.permission !== 'granted') return;
      const opts = { body, icon: 'icons/icon-192.png', badge: 'icons/icon-192.png', tag: 'td-' + Date.now(), vibrate: [200, 100, 200] };
      try {
        const reg = navigator.serviceWorker && (await navigator.serviceWorker.getRegistration());
        if (reg && reg.showNotification) { await reg.showNotification(title, opts); return; }
      } catch { /* fall through */ }
      try { new Notification(title, opts); } catch { /* not allowed here */ }
    },

    indLabel(e) {
      const keys = e.def.legendParams || Object.keys(e.ind.params);
      const vals = keys.map((k) => e.ind.params[k]).filter((v) => typeof v !== 'boolean').join(' ');
      return `${e.def.short}${vals ? ' ' + vals : ''}`;
    },

    renderIndicatorLegends() {
      const main = $('#lg-inds-0'), panes = $('#pane-legends');
      main.innerHTML = ''; panes.innerHTML = '';
      const paneBoxes = {};
      for (const e of this.indEntries) {
        const off = e.ind.visible === false;
        const row = h(`<div class="ind-row ${off ? 'off' : ''}" data-id="${e.ind.id}">
          <span class="t">${esc(this.indLabel(e))}</span>
          <span class="v"></span>
          <span class="acts">
            <button data-a="eye" title="${off ? 'Show' : 'Hide'}"><span data-i="${off ? 'eye-off' : 'eye'}"></span></button>
            <button data-a="set" title="Settings"><span data-i="gear"></span></button>
            <button data-a="rm" title="Remove"><span data-i="close-sm"></span></button>
          </span></div>`);
        row.querySelector('[data-a=eye]').onclick = () => this.toggleIndicator(e.ind.id);
        row.querySelector('[data-a=set]').onclick = () => this.openIndicatorSettings(e.ind.id);
        row.querySelector('[data-a=rm]').onclick = () => this.removeIndicator(e.ind.id);
        row.querySelector('.t').ondblclick = () => this.openIndicatorSettings(e.ind.id);
        e.valueEl = row.querySelector('.v');
        if (e.paneIdx === 0) main.appendChild(row);
        else {
          if (!paneBoxes[e.paneIdx]) { paneBoxes[e.paneIdx] = h(`<div class="pane-legend" data-pane="${e.paneIdx}"></div>`); panes.appendChild(paneBoxes[e.paneIdx]); }
          paneBoxes[e.paneIdx].appendChild(row);
        }
      }
      this.updateIndicatorValues();
      requestAnimationFrame(() => this.positionPaneLegends());
    },

    positionPaneLegends() {
      if (!this.chart) return;
      const hostR = this.chartHost.getBoundingClientRect();
      const panes = this.chart.panes();
      $$('#pane-legends .pane-legend').forEach((el) => {
        const p = panes[+el.dataset.pane];
        const pe = p && p.getHTMLElement();
        if (!pe) { el.style.display = 'none'; return; }
        el.style.display = '';
        el.style.top = pe.getBoundingClientRect().top - hostR.top + 4 + 'px';
      });
      const p0 = panes[0] && panes[0].getHTMLElement();
      if (p0) {
        const bottom = p0.getBoundingClientRect().bottom - hostR.top;
        $('#brand-mark').style.top = Math.max(40, bottom - 40) + 'px';
        $('#brand-mark').style.bottom = 'auto';
      }
      this.drawings && this.drawings.dirty();
    },

    updateIndicatorValues(idx) {
      for (const e of this.indEntries) {
        if (!e.valueEl) continue;
        if (!e.res) { e.valueEl.innerHTML = ''; continue; }
        if (e.def.shapes) { e.valueEl.innerHTML = e.res.note ? `<span style="color:var(--muted)">${esc(e.res.note)}</span>` : ''; continue; }
        const i = idx != null ? idx : this.displayBars.length - 1;
        const precision = e.def.overlay || ['atr', 'macd', 'mom', 'stdev'].includes(e.ind.type) ? this.decimals() : 2;
        e.valueEl.innerHTML = e.plots.map((p) => {
          const v = e.res[p.pl.key] && e.res[p.pl.key][i];
          const col = p.pl.colorKey && e.res[p.pl.colorKey] && e.res[p.pl.colorKey][i] ? e.res[p.pl.colorKey][i] : p.color;
          return `<span style="color:${col}">${v == null || !isFinite(v) ? '∅' : fmtNum(v, precision)}</span>`;
        }).join(' ');
      }
    },

    /* ---------- legend ---------- */
    updateLegendHeader() {
      const m = this.meta();
      $('#lg-ico').innerHTML = this.symIcon(this.state.symbol, 20);
      $('#lg-name').textContent = `${m.name} · ${this.iv().short === 'D' ? '1D' : this.iv().short} · ${this.exch()}`;
      const st = $('#lg-status');
      st.textContent = m.open ? 'Market open' : 'Closed';
      st.className = 'lg-status ' + (m.open ? 'open' : 'closed');
      $('#lg-trade').classList.toggle('hidden', !this.state.settings.showBidAsk);
      this.updateQuoteLegend();
    },

    updateLegend(idx) {
      const bars = this.displayBars;
      if (!bars.length) { $('#lg-ohlc').innerHTML = ''; return; }
      const i = idx != null && bars[idx] ? idx : bars.length - 1;
      const b = bars[i], prev = bars[i - 1];
      const d = this.decimals();
      const ch = prev ? b.close - prev.close : b.close - b.open;
      const pct = prev ? (ch / prev.close) * 100 : (ch / b.open) * 100;
      const c = cls(ch) || 'up';
      if (this.iv().tick) $('#lg-ohlc').innerHTML = `<span>Price <b class="${c}">${fmtNum(b.close, d)}</b></span><span class="${c}">${fmtSigned(ch, d)} (${fmtPct(pct)})</span>`;
      else $('#lg-ohlc').innerHTML = `<span>O<b class="${c}">${fmtNum(b.open, d)}</b></span><span>H<b class="${c}">${fmtNum(b.high, d)}</b></span><span>L<b class="${c}">${fmtNum(b.low, d)}</b></span><span>C<b class="${c}">${fmtNum(b.close, d)}</b></span><span class="${c}">${fmtSigned(ch, d)} (${fmtPct(pct)})</span>`;
    },

    updateQuoteLegend() {
      const q = this.quotes.get(this.state.symbol), d = this.decimals();
      const bid = q && (q.bid ?? q.last), ask = q && (q.ask ?? q.last);
      const sup = (v) => { if (v == null) return '—'; const s = fmtNum(v, d); return d >= 3 ? `${s.slice(0, -1)}<sup>${s.slice(-1)}</sup>` : s; };
      $('#lg-bid').innerHTML = sup(bid);
      $('#lg-ask').innerHTML = sup(ask);
      $('#lg-spread').textContent = bid != null && ask != null ? ((ask - bid) / this.pipSize() / (d >= 3 ? 10 : 1)).toFixed(1) : '';
    },

    onCrosshair(p) {
      const xh = !!(p && p.point && p.logical != null);
      if (xh !== this._xh) { this._xh = xh; $('#app').classList.toggle('xhair', xh); }
      if (this.mobile) this.placeCrosshairPlus(p);
      if (this.replay.selecting) this.moveReplayLine(p.point ? p.point.x : null);
      if (!p || p.logical == null || !p.point) {
        this.crosshairIdx = null; this.updateLegend(); this.updateIndicatorValues(); return;
      }
      const idx = Math.round(p.logical);
      this.crosshairIdx = idx >= 0 && idx < this.displayBars.length ? idx : null;
      this.updateLegend(this.crosshairIdx);
      this.updateIndicatorValues(this.crosshairIdx);
      if (this.mobile) $('#m-ohlc').innerHTML = $('#lg-ohlc').innerHTML;
    },

    // TradingView-style "+" on the price scale while the crosshair is out (mobile)
    placeCrosshairPlus(p) {
      const btn = $('#m-xh-add');
      if (!btn) return;
      clearTimeout(this._xhHide);
      if (p && p.point && this.mainSeries) {
        const price = this.mainSeries.coordinateToPrice(p.point.y);
        if (price == null) return;
        this._xhPrice = price;
        const hostTop = this.chartHost.offsetTop, W = this.chart.timeScale().width();
        btn.style.left = W - 34 + 'px';
        btn.style.top = hostTop + p.point.y - 14 + 'px';
        btn.classList.remove('hidden');
      } else {
        this._xhHide = setTimeout(() => btn.classList.add('hidden'), 3500);   // keep it tappable for a moment
      }
    },

    // Alerts sheet (mobile): list, toggle, delete, create
    openAlertsSheet() {
      this.openSheet((sheet, close) => {
        sheet.appendChild(h('<h2>Alerts</h2>'));
        const tabs = h('<div class="tabs"></div>'), body = h('<div class="scroll"></div>');
        sheet.append(tabs, body);
        let tab = 'alerts';
        const draw = () => {
          tabs.innerHTML = '';
          [['alerts', `Alerts (${this.state.alerts.filter((a) => a.active).length})`], ['log', 'Log']].forEach(([id, name]) => { const b = h(`<button class="${id === tab ? 'on' : ''}">${name}</button>`); b.onclick = () => { tab = id; draw(); }; tabs.appendChild(b); });
          const add = h(`<button>+ Alert on ${esc(shortCode(this.state.symbol))}</button>`); add.onclick = () => { close(); this.openAlertDialog(); }; tabs.appendChild(add);
          body.innerHTML = '';
          if (tab === 'alerts') {
            if (!this.state.alerts.length) body.appendChild(h(`<div class="empty" style="padding:14px 4px">No alerts yet.<br/><br/>Tap “+ Alert”, or hold the chart and tap <b>+</b> on the price scale to set one at that price.<br/><br/>Zone alerts: open FVG / Order Blocks / Breaker Blocks settings and tick <b>Alert On Touch</b>.</div>`));
            for (const a of this.state.alerts.slice().reverse()) {
              const d = this.decimals(a.symbol);
              const row = h(`<div class="mwl-row"><span class="ic">${this.symIcon(a.symbol, 32)}</span>
                <div class="mid"><b>${esc(shortCode(a.symbol))} · ${esc(this.condLabel(a.cond))} ${fmtNum(a.price, d)}</b><small>${esc(a.message || '')}${a.trigger === 'every' ? ' · every time' : ''}</small></div>
                <div class="rt"><button class="tg mini-btn" style="color:${a.active ? '#22ab94' : '#9e9e9e'};border-color:#3a3a3a">${a.active ? 'Active' : a.firedAt ? 'Triggered' : 'Stopped'}</button></div>
                <button class="rm" title="Delete" style="width:36px;height:36px;color:#9e9e9e;display:flex;align-items:center;justify-content:center"><span data-i="trash"></span></button></div>`);
              row.querySelector('.tg').onclick = (e) => { e.stopPropagation(); a.active = !a.active; if (a.active) a.firedAt = null; this.saveState(); this.syncTickSubs(); this.refreshPriceLines(); this.updateAlertBadge(); draw(); };
              row.querySelector('.rm').onclick = (e) => { e.stopPropagation(); this.state.alerts = this.state.alerts.filter((x) => x !== a); this.saveState(); this.syncTickSubs(); this.refreshPriceLines(); this.updateAlertBadge(); draw(); };
              row.onclick = () => { close(); this.loadSymbol(a.symbol); };
              body.appendChild(row);
            }
          } else {
            const log = this.state.alertLog.slice().reverse();
            if (!log.length) body.appendChild(h('<div class="empty" style="padding:14px 4px">Triggered alerts will appear here.</div>'));
            log.forEach((l) => body.appendChild(h(`<div class="mwl-row"><span class="ic" style="color:#ff9800"><span data-i="${l.kind === 'order' ? 'trade' : 'alarm'}"></span></span><div class="mid"><b style="font-size:15px">${esc(l.title)}</b><small>${esc(l.text || '')} · ${fmtTime(l.time)}</small></div></div>`)));
          }
          if (!('Notification' in window) || Notification.permission !== 'granted') {
            const n = h('<button class="foot" style="font-size:14px;font-weight:600;color:#2962ff"><span data-i="bell"></span>Turn on notifications</button>');
            n.onclick = async () => { if ('Notification' in window) { const r = await Notification.requestPermission(); toast(r === 'granted' ? 'Notifications on' : 'Notifications blocked — allow them in your browser settings', r === 'granted' ? '' : 'err'); draw(); } else toast('This browser cannot show notifications', 'err'); };
            body.appendChild(n);
          }
          TD.hydrateIcons(sheet);
        };
        draw();
      });
    },

    updateAlertBadge() {
      const el = $('#m-alert-count');
      if (!el) return;
      const n = this.state.alerts.filter((a) => a.active).length;
      el.textContent = n; el.classList.toggle('hidden', !n);
    },

    onChartClick(p) {
      if (this.replay.selecting && p && p.logical != null) {
        const idx = Math.max(1, Math.min(this.full.length - 1, Math.round(p.logical) + 1));
        this.startReplayAt(idx);
      }
    },

    /* ---------- symbols ---------- */
    symIcon(sym, size = 18) {
      const m = this.meta(sym);
      const code = shortCode(sym);
      if (m.source === 'binance' || String(sym).startsWith('BINANCE:')) {
        const base = m.base || code.replace(/(USDT|USDC|FDUSD|BTC|ETH|BNB|EUR|TRY)$/, '');
        const COIN = { BTC: '#f7931a', ETH: '#627eea', BNB: '#f3ba2f', SOL: '#9945ff', XRP: '#23292f', DOGE: '#c2a633', ADA: '#0033ad', TRX: '#ff060a', TON: '#0098ea', LINK: '#2a5ada', DOT: '#e6007a', AVAX: '#e84142', LTC: '#345d9d', SHIB: '#ffa409', PEPE: '#3d8130', POL: '#8247e5', SUI: '#4da2ff', USDC: '#2775ca', FDUSD: '#1d9e74', NEAR: '#00c08b', UNI: '#ff007a', ATOM: '#2e3148', APT: '#06d6a0', ARB: '#28a0f0', OP: '#ff0420' };
        let hsh = 0; for (const ch of base) hsh = (hsh * 31 + ch.charCodeAt(0)) >>> 0;
        const bg = COIN[base] || `hsl(${hsh % 360} 55% 45%)`;
        const label = base === 'BTC' ? '₿' : base === 'ETH' ? 'Ξ' : base.slice(0, base.length > 3 ? 2 : 3);
        const fs = label.length >= 3 ? size * 0.34 : label.length === 2 ? size * 0.42 : size * 0.52;
        return `<span class="sym-ico-c" title="${esc(m.exchange || 'Binance')}" style="background:${bg};width:${size}px;height:${size}px;flex-basis:${size}px;font-size:${fs}px">${esc(label)}</span>`;
      }
      if ((m.market === 'forex' || m.market === 'commodities' || m.market === 'cryptocurrency') && code.length === 6) {
        const a = CUR[code.slice(0, 3)] || [code[0], '#607d8b'], b = CUR[code.slice(3)] || [code[3], '#607d8b'];
        if (m.market === 'commodities' || m.market === 'cryptocurrency') return `<span class="sym-ico-c" style="background:${a[1]};width:${size}px;height:${size}px;flex-basis:${size}px;font-size:${size * 0.45}px">${a[0]}</span>`;
        return `<span class="sym-ico-pair" style="transform:scale(${size / 18})"><i style="background:${a[1]}">${a[0]}</i><i style="background:${b[1]}">${b[0]}</i></span>`;
      }
      const colors = { indices: '#2962ff', synthetic_index: '#7e57c2' };
      let label = code.replace(/^(1HZ|R_|stpRNG|BOOM|CRASH|JD|RB|WLD|RD)/, '');
      if (m.market === 'indices') label = ({ DJI: '30', SPC: '500', NDX: '100', GDAXI: 'DE', FTSE: 'UK', FCHI: 'FR', N225: 'JP', HSI: 'HK', AS51: 'AU', AEX: 'NL', SSMI: 'CH', SX5E: 'EU' })[code] || code.slice(0, 2);
      else if (/^BOOM/.test(code)) label = '↑';
      else if (/^CRASH/.test(code)) label = '↓';
      else if (/^stp/.test(code)) label = 'S';
      else if (/^JD/.test(code)) label = 'J';
      else if (/^WLD/.test(code)) label = code.slice(3, 4);
      else if (/^RB/.test(code)) label = 'RB';
      else if (/^RD/.test(code)) label = code === 'RDBULL' ? '🐂' : '🐻';
      else label = label.replace('V', '').slice(0, 3);
      const bg = /^BOOM/.test(code) ? '#089981' : /^CRASH/.test(code) ? '#f23645' : colors[m.market] || '#607d8b';
      const fs = label.length >= 3 ? size * 0.38 : size * 0.48;
      return `<span class="sym-ico-c" style="background:${bg};width:${size}px;height:${size}px;flex-basis:${size}px;font-size:${fs}px">${esc(label)}</span>`;
    },

    openSymbolSearch({ mode = 'change', initial = '' } = {}) {
      const titles = { change: 'Symbol Search', compare: 'Compare symbol', watch: 'Add symbol', alert: 'Symbol' };
      const body = h(`<div style="display:flex;flex-direction:column;min-height:0;flex:1">
        <div class="search-box"><button class="m-back" title="Back"><span data-i="arrow-left"></span></button><span data-i="search-sm"></span><input placeholder="Search" spellcheck="false" autocomplete="off"/></div>
        <div class="search-tabs"><select class="src-filter" title="Data source"><option value="all">All sources</option>${this.sources.map((x) => `<option value="${x.id}">${x.name}</option>`).join('')}</select></div>
        <div class="search-list"></div>
        <div class="search-foot">Simply start typing while on the chart to pull up this search box · Data: ${this.sources.map((x) => x.name).join(' & ')} public APIs</div>
      </div>`);
      let market = this.state.searchMarket || 'all', source = this.state.searchSource || 'all', kb = 0, rows = [], vol = null;
      const input = body.querySelector('input'), list = body.querySelector('.search-list'), tabs = body.querySelector('.search-tabs');
      const srcSel = tabs.querySelector('.src-filter');
      srcSel.value = source;
      srcSel.onchange = () => { source = srcSel.value; this.state.searchSource = source; render(); input.focus(); };
      // Binance pairs sort by 24h quote volume (most traded first), like TradingView
      const bn = this.sources.find((x) => x.id === 'binance');
      if (bn) bn.tickers24h().then((m) => { vol = m; render(); }).catch(() => {});
      MARKETS.forEach((mk) => {
        const b = h(`<button class="${mk.id === market ? 'active' : ''}">${mk.name}</button>`);
        b.onclick = () => { market = mk.id; this.state.searchMarket = market; $$('button', tabs).forEach((x) => x.classList.remove('active')); b.classList.add('active'); render(); input.focus(); };
        tabs.insertBefore(b, srcSel);
        if (mk.id === market) $$('button', tabs).forEach((x) => x.classList.toggle('active', x === b));
      });
      const pick = (sym) => {
        modal.close();
        if (mode === 'compare') this.addCompare(sym);
        else if (mode === 'watch') this.addToWatchlist(sym);
        else this.loadSymbol(sym);
      };
      const render = () => {
        const q = input.value.trim().toUpperCase();
        const qn = q.replace(/[\s/:-]/g, '');
        const srcOf = (s) => s.source || 'deriv';
        rows = Array.from(this.symbols.values()).filter((s) => (market === 'all' || s.market === market) && (source === 'all' || srcOf(s) === source)
          && (!q || shortCode(s.symbol).toUpperCase().includes(qn) || s.name.toUpperCase().includes(q) || s.name.toUpperCase().replace(/[\s/]/g, '').includes(qn) || s.symbol.toUpperCase().includes(q)));
        const usd = (s) => (vol && vol.get(s.symbol) ? vol.get(s.symbol).qv * (['USDT', 'USDC', 'FDUSD', 'USD1', 'U'].includes(s.quote) ? 1 : 0.0001) : 0);
        const score = (s) => { const c = shortCode(s.symbol).toUpperCase(); return !qn ? 1 : c === qn ? 0 : c.startsWith(qn) ? 1 : (s.base || '') === qn ? 1 : 2; };
        rows.sort((a, b) => {
          const sa = score(a), sb = score(b);
          if (sa !== sb) return sa - sb;
          const ma = MARKETS.findIndex((m) => m.id === a.market), mb = MARKETS.findIndex((m) => m.id === b.market);
          if (ma !== mb) return ma - mb;
          if (srcOf(a) !== srcOf(b)) return srcOf(a) === 'deriv' ? -1 : 1;   // Deriv's few crypto CFDs first, then Binance
          if (srcOf(a) === 'binance') return usd(b) - usd(a) || shortCode(a.symbol).localeCompare(shortCode(b.symbol));
          return shortCode(a.symbol).localeCompare(shortCode(b.symbol));
        });
        kb = 0;
        list.innerHTML = '';
        if (!rows.length) { list.appendChild(h(`<div class="empty">${this.symbols.size ? 'No symbols match your criteria' : 'Loading symbols…'}</div>`)); return; }
        const total = rows.length;
        rows = rows.slice(0, 250);
        rows.forEach((s, i) => {
          const code = shortCode(s.symbol);
          const hl = q ? code.replace(new RegExp(q.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i'), (m) => `<mark>${m}</mark>`) : code;
          const r = h(`<div class="sr-row ${i === 0 ? 'kb' : ''}">${this.symIcon(s.symbol, 22)}<span class="code">${hl}</span><span class="desc">${esc(s.name)}</span><span class="mkt">${esc(s.source === 'binance' ? s.submarket : titleCase(s.submarket))}</span><span class="ex">${esc(s.exchange || 'Deriv')}</span></div>`);
          r.onclick = () => pick(s.symbol);
          list.appendChild(r);
        });
        if (total > rows.length) list.appendChild(h(`<div class="empty">Showing ${rows.length} of ${total} symbols — type to narrow the list</div>`));
      };
      input.addEventListener('input', render);
      input.addEventListener('keydown', (e) => {
        const items = $$('.sr-row', list);
        if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
          e.preventDefault();
          items[kb] && items[kb].classList.remove('kb');
          kb = Math.max(0, Math.min(items.length - 1, kb + (e.key === 'ArrowDown' ? 1 : -1)));
          items[kb] && (items[kb].classList.add('kb'), items[kb].scrollIntoView({ block: 'nearest' }));
        } else if (e.key === 'Enter' && rows[kb]) pick(rows[kb].symbol);
      });
      const modal = openModal({ title: titles[mode], body });
      modal.el.style.height = '80vh';
      modal.el.classList.add('search-modal');
      body.querySelector('.m-back').onclick = () => modal.close();
      input.value = initial;
      render();
      input.focus();
    },

    /* ---------- topbar ---------- */
    updateTopbar() {
      this.renderFavIntervals();
      this.updateMobileBar();
      $('#top-symbol').textContent = shortCode(this.state.symbol);
      // like TradingView: if the current interval is a favourite it is highlighted in the quick list and the dropdown shows ▾
      const isFav = this.favIntervals().includes(this.state.interval);
      $('#top-interval').innerHTML = isFav ? TD.ICONS['chev-down'] : esc(this.iv().short);
      $('#btn-interval').classList.toggle('icon', isFav);
      const ct = $('#top-charttype');
      ct.dataset.i = 'ct-' + this.state.chartType; delete ct.dataset.iDone; TD.hydrateIcons($('#btn-charttype'));
      $('#layout-name').textContent = this.state.layoutName;
      this.updateLegendHeader();
      $$('#ranges .bb-btn').forEach((b) => b.classList.remove('on'));
      this.applyWatermark();
    },

    bindTopbar() {
      $('#btn-symbol').onclick = () => this.openSymbolSearch();
      $('#lg-name').onclick = () => this.openSymbolSearch();
      $('#btn-compare').onclick = () => this.openSymbolSearch({ mode: 'compare' });
      $('#btn-interval').onclick = (e) => this.openIntervalMenu(e.currentTarget);
      $('#btn-charttype').onclick = (e) => {
        openMenu(e.currentTarget, CHART_TYPES.map((t) => (t.sep ? { sep: true } : { label: t.name, icon: 'ct-' + t.id, active: this.state.chartType === t.id, onClick: () => this.setChartType(t.id) })));
      };
      $('#btn-indicators').onclick = () => this.openIndicators();
      $('#btn-templates').onclick = (e) => this.openTemplatesMenu(e.currentTarget);
      $('#btn-alert').onclick = () => this.openAlertDialog();
      $('#btn-replay').onclick = () => (this.replay.active || this.replay.selecting ? this.exitReplay() : this.enterReplaySelect());
      $('#btn-undo').onclick = () => this.drawings.undo();
      $('#btn-redo').onclick = () => this.drawings.redo();
      $('#btn-save').onclick = () => this.saveLayout();
      $('#btn-save-menu').onclick = (e) => openMenu(e.currentTarget, [
        { label: 'Save layout', icon: 'watchlist', key: 'Ctrl + S', onClick: () => this.saveLayout() },
        { label: 'Rename…', icon: 'edit', onClick: () => { const n = prompt('Layout name', this.state.layoutName); if (n) { this.state.layoutName = n.slice(0, 40); this.updateTopbar(); this.saveState(); } } },
        { sep: true },
        { label: 'Export layout (JSON)', icon: 'external', onClick: () => this.exportLayout() },
        { label: 'Import layout (JSON)…', icon: 'plus', onClick: () => this.importLayout() },
        { sep: true },
        { label: 'Reset everything', icon: 'trash', onClick: () => { if (confirm('Reset all tradingdesk data (layout, drawings, alerts, paper trades)?')) { localStorage.removeItem(STORE_KEY); location.reload(); } } },
      ], { align: 'right' });
      $('#btn-layout').onclick = (e) => openMenu(e.currentTarget, [
        { title: 'Panels' },
        { label: 'Right panel', active: this.state.rightOpen, onClick: () => this.toggleRight() },
        { label: 'Trading panel', active: this.state.bottomOpen, onClick: () => this.toggleBottom() },
        { label: 'Drawing toolbar', active: !$('#lefttools').classList.contains('hidden'), onClick: () => $('#lefttools').classList.toggle('hidden') },
      ], { align: 'right' });
      $('#btn-quicksearch').onclick = () => this.openQuickSearch();
      $('#btn-settings').onclick = () => this.openSettings();
      $('#btn-fullscreen').onclick = () => { if (document.fullscreenElement) document.exitFullscreen(); else document.documentElement.requestFullscreen().catch(() => {}); };
      $('#btn-snapshot').onclick = (e) => openMenu(e.currentTarget, [
        { label: 'Download image', icon: 'camera', key: 'Ctrl + Alt + S', onClick: () => this.snapshot('download') },
        { label: 'Copy image', icon: 'clone', key: 'Ctrl + Shift + S', onClick: () => this.snapshot('copy') },
        { label: 'Open in new tab', icon: 'external', onClick: () => this.snapshot('open') },
      ], { align: 'right' });
      $('#btn-theme').onclick = () => { this.state.theme = this.state.theme === 'dark' ? 'light' : 'dark'; this.applyTheme(); this.saveState(); };
      $('#btn-trade').onclick = () => this.toggleBottom(true);
      $('#btn-publish').onclick = () => toast(`Live data: Deriv (${this.api.status}) · Binance (${(this.sources.find((x) => x.id === 'binance') || {}).stream ? this.sources.find((x) => x.id === 'binance').stream.status : 'n/a'})`);
      $('#btn-menu').onclick = (e) => openMenu(e.currentTarget, [
        { el: h(`<div style="display:flex;align-items:center;gap:8px;padding:10px 16px 12px;font-size:18px;font-weight:700"><span data-i="logo" style="color:var(--text)"></span>tradingdesk</div>`) },
        { sep: true },
        { label: 'Symbol search', icon: 'search-sm', onClick: () => this.openSymbolSearch() },
        { label: 'Indicators', icon: 'indicators', key: '/', onClick: () => this.openIndicators() },
        { label: 'Create alert', icon: 'alarm', key: 'Alt + A', onClick: () => this.openAlertDialog() },
        { label: 'Paper trading', icon: 'trade', onClick: () => this.toggleBottom(true) },
        { sep: true },
        { label: this.state.theme === 'dark' ? 'Light theme' : 'Dark theme', icon: this.state.theme === 'dark' ? 'sun' : 'moon', onClick: () => $('#btn-theme').click() },
        { label: 'Chart settings…', icon: 'gear', onClick: () => this.openSettings() },
        { label: 'Keyboard shortcuts', icon: 'help', key: '?', onClick: () => this.openHelp() },
        { sep: true },
        { label: 'Install app', icon: 'plus-circle', onClick: () => this.installApp() },
        { label: 'About tradingdesk', icon: 'flag', onClick: () => this.openAbout() },
      ], { width: 260 });
      $('#lg-sell').onclick = () => this.placeOrder('sell');
      $('#lg-buy').onclick = () => this.placeOrder('buy');
      $('#lg-collapse').onclick = () => { $('#legend').classList.toggle('inds-collapsed'); $('#lg-collapse').classList.toggle('collapsed'); };
    },

    favIntervals() {
      const order = INTERVALS.map((i) => i.id);
      return this.state.favIntervals.filter((id) => IVMAP[id]).sort((x, y) => order.indexOf(x) - order.indexOf(y));
    },
    toggleFavInterval(id) {
      const f = this.state.favIntervals, i = f.indexOf(id);
      if (i >= 0) f.splice(i, 1); else f.push(id);
      this.renderFavIntervals(); this.updateMobileBar(); this.saveState();
    },
    renderFavIntervals() {
      const box = $('#fav-ivs');
      if (!box) return;
      box.innerHTML = '';
      this.favIntervals().forEach((id) => {
        const iv = IVMAP[id];
        const b = h(`<button class="${id === this.state.interval ? 'on' : ''}" title="${esc(iv.label)}">${esc(iv.short)}</button>`);
        b.onclick = () => this.setInterval(id);
        box.appendChild(b);
      });
    },
    // interval list with ★ favourites (desktop dropdown and mobile bottom sheet)
    openIntervalMenu(anchor) {
      const el = h('<div class="iv-sheet"></div>');
      const draw = () => {
        el.innerHTML = '';
        const favs = this.favIntervals();
        if (favs.length) {
          el.appendChild(h('<div class="iv-title">Favorites</div>'));
          const row = h('<div class="iv-favs"></div>');
          favs.forEach((id) => { const b = h(`<button class="${id === this.state.interval ? 'on' : ''}">${esc(IVMAP[id].short)}</button>`); b.onclick = () => { closeMenus(); this.setInterval(id); }; row.appendChild(b); });
          el.appendChild(row);
        }
        let g = null;
        for (const iv of INTERVALS) {
          if (iv.group !== g) { g = iv.group; el.appendChild(h(`<div class="iv-title">${esc(g)}</div>`)); }
          const fav = this.state.favIntervals.includes(iv.id);
          const r = h(`<div class="iv-row ${iv.id === this.state.interval ? 'on' : ''}"><span>${esc(iv.label)}</span><span class="star" title="${fav ? 'Remove from favorites' : 'Add to favorites'}"><span data-i="${fav ? 'star-on' : 'star-off'}"></span></span></div>`);
          r.onclick = (e) => {
            if (e.target.closest('.star')) { e.stopPropagation(); this.toggleFavInterval(iv.id); draw(); return; }
            closeMenus(); this.setInterval(iv.id);
          };
          el.appendChild(r);
        }
        TD.hydrateIcons(el);
      };
      draw();
      openMenu(anchor, [{ el }], { width: 240 });
    },


    openIntervalInput(first) {
      const body = h(`<div class="modal-body"><input id="iv-in" style="width:100%;font-size:22px;text-align:center" value="${esc(first)}"/><div style="margin-top:8px;color:var(--muted);font-size:12px;text-align:center">e.g. 1, 5, 15, 60, 240, 1D, 1W, 1M, 1T</div></div>`);
      const m = openModal({ title: 'Change interval', body, size: 'sm' });
      const inp = body.querySelector('input');
      setTimeout(() => { inp.focus(); inp.setSelectionRange(inp.value.length, inp.value.length); }, 0);
      inp.onkeydown = (e) => {
        if (e.key !== 'Enter') return;
        const v = inp.value.trim().toUpperCase();
        let id = null;
        if (/^\d+$/.test(v)) id = v; else if (/^\d*H$/.test(v)) id = String((parseInt(v) || 1) * 60);
        else if (/^1?D$/.test(v)) id = 'D'; else if (/^1?W$/.test(v)) id = 'W'; else if (/^1?M$/.test(v)) id = 'M'; else if (/^1?T$/.test(v)) id = '1T';
        m.close();
        if (id && IVMAP[id]) this.setInterval(id); else toast('Unsupported interval. Supported: 1T, 1, 2, 3, 5, 10, 15, 30, 60, 120, 240, 480 minutes, D, W, M.', 'err', 5000);
      };
    },

    openTemplatesMenu(anchor) {
      const tpl = (list) => () => { this.state.indicators = list.map((t) => ({ id: uid(), type: t, params: { ...DEFS[t].params }, colors: {}, visible: true })); this.rebuildIndicators(); this.saveState(); this.renderRightPanel(); };
      openMenu(anchor, [
        { title: 'Indicator templates' },
        { label: 'Trend: EMA 21 + MA Ribbon', onClick: tpl(['ema', 'ma_ribbon']) },
        { label: 'Momentum: RSI + MACD', onClick: tpl(['rsi', 'macd']) },
        { label: 'Volatility: Bollinger + ATR', onClick: tpl(['bb', 'atr']) },
        { label: 'Swing: Supertrend + Stoch RSI', onClick: tpl(['supertrend', 'stochrsi']) },
        { label: 'Trend strength: SAR + DMI', onClick: tpl(['psar', 'adx']) },
        { sep: true },
        { label: 'Remove all indicators', icon: 'trash', onClick: tpl([]) },
      ], { width: 260 });
    },

    openIndicators() {
      const cats = ['All', 'Trend', 'Oscillators', 'Volatility', 'Smart Money', 'Sessions'];
      const body = h(`<div style="display:flex;flex-direction:column;min-height:0;flex:1">
        <div class="search-box"><span data-i="search-sm"></span><input placeholder="Search" style="text-transform:none" /></div>
        <div class="ind-modal"><div class="ind-side"></div><div class="ind-list"></div></div></div>`);
      let cat = 'All';
      const input = body.querySelector('input'), side = body.querySelector('.ind-side'), list = body.querySelector('.ind-list');
      cats.forEach((c) => {
        const b = h(`<button class="${c === cat ? 'active' : ''}">${c === 'All' ? 'Technicals' : c}</button>`);
        b.onclick = () => { cat = c; $$('button', side).forEach((x) => x.classList.remove('active')); b.classList.add('active'); render(); };
        side.appendChild(b);
      });
      const render = () => {
        const q = input.value.trim().toLowerCase();
        list.innerHTML = '';
        Object.entries(DEFS).filter(([, d]) => (cat === 'All' || d.category === cat) && (!q || d.name.toLowerCase().includes(q) || d.short.toLowerCase().includes(q)))
          .sort((a, b) => a[1].name.localeCompare(b[1].name))
          .forEach(([k, d]) => {
            const n = this.state.indicators.filter((i) => i.type === k).length;
            const r = h(`<div class="ind-item"><span>${esc(d.name)}</span>${n ? `<span class="added">✓ ${n}</span>` : ''}<span class="cat">${d.overlay ? 'on chart' : 'new pane'} · ${d.category}</span></div>`);
            r.onclick = () => { this.addIndicator(k); render(); };
            list.appendChild(r);
          });
      };
      input.oninput = render;
      const m = openModal({ title: 'Indicators, metrics & strategies', body });
      m.el.style.height = '70vh';
      render();
      setTimeout(() => input.focus(), 0);
    },

    openIndicatorSettings(id) {
      const ind = this.state.indicators.find((i) => i.id === id);
      if (!ind) return;
      const def = DEFS[ind.type];
      const body = h('<div class="modal-body"><div class="form-grid"></div></div>');
      const g = body.querySelector('.form-grid');
      g.appendChild(h('<div class="form-sec">Inputs</div>'));
      const inputs = {};
      for (const [k, v] of Object.entries(def.params)) {
        g.appendChild(h(`<label>${esc(k.replace(/([A-Z])/g, ' $1').replace(/^./, (c) => c.toUpperCase()))}</label>`));
        let el;
        const opts = (def.paramOptions && def.paramOptions[k]) || (k === 'source' ? SOURCES : null);
        if (opts) el = h(`<select>${opts.map((o) => `<option ${o === ind.params[k] ? 'selected' : ''}>${o}</option>`).join('')}</select>`);
        else if (typeof v === 'boolean') el = h(`<input type="checkbox" ${ind.params[k] ? 'checked' : ''}/>`);
        else if (typeof v === 'string') el = h(`<input type="text" value="${esc(ind.params[k])}" placeholder="${esc(v)}"/>`);
        else el = h(`<input type="number" step="${String(v).includes('.') ? '0.01' : '1'}" value="${ind.params[k]}"/>`);
        inputs[k] = el; g.appendChild(el);
      }
      if (def.normalize) {
        const shared = ['mode', 'alertOnTouch', 'showBroken', 'showInvalidated', 'showBullish',
          'showBearish', 'extendUntilFilled', 'hideFilled', 'minSizePct'];
        if (ind.type !== 'fvg') shared.push('swingLength');
        const updateMode = () => {
          const all = inputs.mode.value === 'All';
          for (const [key, el] of Object.entries(inputs)) {
            const legacy = ['maxShown', 'allMaxBullish', 'allMaxBearish'].includes(key);
            const hide = !shared.includes(key) && legacy !== all;
            el.style.display = el.previousElementSibling.style.display = hide ? 'none' : '';
          }
        };
        inputs.mode.onchange = updateMode;
        updateMode();
      }
      g.appendChild(h('<div class="form-sec">Style</div>'));
      const colors = {};
      for (const p of def.plots) {
        g.appendChild(h(`<label>${esc(p.title)}</label>`));
        const el = h(`<input type="color" value="${(ind.colors && ind.colors[p.key]) || p.color}"/>`);
        colors[p.key] = el; g.appendChild(el);
      }
      openModal({
        title: def.name, body, size: 'sm',
        footer: [
          { label: 'Defaults', onClick: (m) => { ind.params = { ...def.params }; ind.colors = {}; m.close(); this.rebuildIndicators(); this.saveState(); } },
          { label: 'Cancel', onClick: (m) => m.close() },
          { label: 'Ok', cls: 'primary', onClick: (m) => {
            for (const [k, el] of Object.entries(inputs)) { const dv = def.params[k]; ind.params[k] = el.tagName === 'SELECT' ? el.value : typeof dv === 'boolean' ? el.checked : typeof dv === 'string' ? (el.value.trim() || dv) : el.value === '' || !isFinite(+el.value) ? dv : dv > 0 && +el.value <= 0 && !(def.normalize && /max(Bullish|Bearish)/i.test(k)) ? dv : Math.max(+el.value, 0); }
            ind.colors = Object.fromEntries(Object.entries(colors).map(([k, el]) => [k, el.value]));
            if ((ind.params.alertOnTouch || ind.params.alertOnSweep || ind.params.alertOnCRT || ind.params.alertOnSignal) && 'Notification' in window && Notification.permission === 'default') Notification.requestPermission();
            m.close(); this.rebuildIndicators(); this.saveState(); this.renderRightPanel();
          } },
        ],
      });
    },

    openSettings() {
      const st = this.state.settings;
      const body = h(`<div class="modal-body"><div class="form-grid">
        <div class="form-sec">Appearance</div>
        <label>Theme</label><div class="seg" id="s-theme"><button data-v="light">Light</button><button data-v="dark">Dark</button></div>
        <label>Up color</label><input type="color" id="s-up" value="${st.upColor}"/>
        <label>Down color</label><input type="color" id="s-down" value="${st.downColor}"/>
        <label>Grid lines</label><input type="checkbox" id="s-grid" ${st.grid ? 'checked' : ''}/>
        <label>Symbol watermark</label><input type="checkbox" id="s-wm" ${st.watermark ? 'checked' : ''}/>
        <label>tradingdesk logo</label><input type="checkbox" id="s-brand" ${st.brand ? 'checked' : ''}/>
        <label>Buy/Sell buttons</label><input type="checkbox" id="s-ba" ${st.showBidAsk ? 'checked' : ''}/>
        <div class="form-sec">Scales</div>
        <label>Price scale</label><div class="seg" id="s-scale"><button data-v="0">Regular</button><button data-v="1">Logarithmic</button><button data-v="2">Percent</button></div>
        <label>Crosshair</label><div class="seg" id="s-cross"><button data-v="cross">Cross</button><button data-v="dot">Dot</button><button data-v="arrow">Arrow</button></div>
      </div></div>`);
      const seg = (id, val, fn) => { const el = body.querySelector(id); $$('button', el).forEach((b) => { b.classList.toggle('active', b.dataset.v === String(val)); b.onclick = () => { $$('button', el).forEach((x) => x.classList.remove('active')); b.classList.add('active'); fn(b.dataset.v); }; }); };
      let theme = this.state.theme, scale = st.scaleMode, cross = st.crosshair;
      seg('#s-theme', theme, (v) => (theme = v));
      seg('#s-scale', scale, (v) => (scale = +v));
      seg('#s-cross', cross, (v) => (cross = v));
      openModal({
        title: 'Chart settings', body, size: 'md',
        footer: [
          { label: 'Cancel', onClick: (m) => m.close() },
          { label: 'Ok', cls: 'primary', onClick: (m) => {
            Object.assign(st, {
              upColor: $('#s-up', body).value, downColor: $('#s-down', body).value, grid: $('#s-grid', body).checked,
              watermark: $('#s-wm', body).checked, brand: $('#s-brand', body).checked, showBidAsk: $('#s-ba', body).checked, scaleMode: scale,
            });
            this.state.theme = theme;
            m.close();
            this.setCursorMode(cross);
            this.applyTheme();
            this.createMainSeries();
            this.fullRender(false);
            this.updateScaleButtons();
            this.updateLegendHeader();
            this.saveState();
          } },
        ],
      });
    },

    openQuickSearch() {
      const cmds = [
        ...INTERVALS.map((i) => ({ label: `Interval: ${i.label}`, run: () => this.setInterval(i.id) })),
        ...CHART_TYPES.filter((c) => !c.sep).map((c) => ({ label: `Chart type: ${c.name}`, run: () => this.setChartType(c.id) })),
        ...Object.entries(DEFS).map(([k, d]) => ({ label: `Add indicator: ${d.name}`, run: () => this.addIndicator(k) })),
        ...Object.entries(TD.TOOLS).filter(([, t]) => t.kind !== 'cursor').map(([k, t]) => ({ label: `Drawing: ${t.name}`, run: () => this.setTool(k) })),
        { label: 'Toggle dark theme', run: () => $('#btn-theme').click() },
        { label: 'Create alert', run: () => this.openAlertDialog() },
        { label: 'Bar replay', run: () => this.enterReplaySelect() },
        { label: 'Take snapshot', run: () => this.snapshot('download') },
        { label: 'Remove all drawings', run: () => this.drawings.removeAll() },
        { label: 'Reset chart view', run: () => this.resetView() },
      ];
      const body = h(`<div style="display:flex;flex-direction:column;min-height:0;flex:1"><div class="search-box"><span data-i="zoom-search"></span><input placeholder="Search for tools, functions, settings" style="text-transform:none"/></div><div class="search-list"></div></div>`);
      const input = body.querySelector('input'), list = body.querySelector('.search-list');
      let shown = [];
      const render = () => {
        const q = input.value.toLowerCase();
        shown = cmds.filter((c) => c.label.toLowerCase().includes(q)).slice(0, 60);
        list.innerHTML = '';
        shown.forEach((c, i) => { const r = h(`<div class="sr-row ${i ? '' : 'kb'}"><span class="desc">${esc(c.label)}</span></div>`); r.onclick = () => { m.close(); c.run(); }; list.appendChild(r); });
      };
      input.oninput = render;
      input.onkeydown = (e) => { if (e.key === 'Enter' && shown[0]) { m.close(); shown[0].run(); } };
      const m = openModal({ title: 'Quick search', body });
      m.el.style.height = '70vh';
      render(); setTimeout(() => input.focus(), 0);
    },

    openHelp() {
      const rows = [
        ['Symbol search', 'Start typing on chart'], ['Change interval', 'Type a number, Enter'], ['Indicators', '/'],
        ['Create alert', 'Alt + A'], ['Trend line', 'Alt + T'], ['Horizontal line', 'Alt + H'], ['Vertical line', 'Alt + V'],
        ['Fib retracement', 'Alt + F'], ['Rectangle', 'Alt + Shift + R'], ['Cross line / Horizontal ray', 'Alt + C / Alt + J'], ['Info line / Pitchfork', 'Alt + I / Alt + P'],
        ['Long / Short position', 'Alt + L / Alt + S'], ['Brush / Text', 'Alt + B / Alt + N'], ['Measure', 'Shift + click & drag'], ['Snap angle 0°/45°/90°', 'Shift (while drawing)'],
        ['Toggle magnet temporarily', 'Ctrl (hold)'], ['Copy / Paste / Clone drawing', 'Ctrl + C / Ctrl + V / Ctrl + D'], ['Nudge selected drawing', '←  →  ↑  ↓'], ['Finish path / polyline', 'Double-click / Enter'], ['Reset chart', 'Alt + R'],
        ['Undo / Redo', 'Ctrl + Z / Ctrl + Y'], ['Delete drawing', 'Delete'], ['Cancel drawing', 'Esc'], ['Save layout', 'Ctrl + S'],
        ['Replay step', 'Shift + →'], ['Replay play/pause', 'Shift + ↓'], ['Snapshot', 'Ctrl + Alt + S'],
      ];
      openModal({ title: 'Keyboard shortcuts', size: 'md', body: `<div class="kbd-list">${rows.map(([a, b]) => `<span>${a}</span><span>${b.split(' / ').map((x) => x.split(' + ').map((k) => `<kbd>${k}</kbd>`).join(' + ')).join(' / ')}</span>`).join('')}</div>` });
    },

    openAbout() {
      openModal({
        title: 'About tradingdesk', size: 'md',
        body: `<p style="margin-top:0;line-height:1.55"><b>tradingdesk</b> is an open, browser-based charting workstation. Prices stream live from the <b>Deriv</b> public WebSocket API (forex, indices, commodities, crypto and synthetic indices) and <b>Binance</b> public market data (every Binance spot crypto pair) — no account or API key needed.</p>
        <p style="line-height:1.55;color:var(--text2)">Charts render with TradingView Lightweight Charts™ (Apache-2.0). Drawings, indicators, alerts, watchlists and paper trades are stored only in this browser (localStorage).</p>
        <p style="line-height:1.55;color:var(--text2)">Paper trading is simulated — no real orders are sent anywhere. Not investment advice.</p>
        <p style="color:var(--muted);font-size:12px">Connection: ${esc(this.api.status)} · ${this.symbols.size} symbols loaded</p>`,
      });
    },

    saveLayout() {
      this.saveState();
      $('#save-sub').textContent = 'Saved';
      toast('Layout saved');
      setTimeout(() => ($('#save-sub').textContent = 'Save'), 2000);
    },

    exportLayout() {
      const blob = new Blob([JSON.stringify(this.state, null, 2)], { type: 'application/json' });
      const a = document.createElement('a');
      a.href = URL.createObjectURL(blob); a.download = `tradingdesk-${this.state.layoutName.replace(/\W+/g, '_')}.json`; a.click();
      setTimeout(() => URL.revokeObjectURL(a.href), 1000);
    },
    importLayout() {
      const inp = document.createElement('input');
      inp.type = 'file'; inp.accept = 'application/json,.json';
      inp.onchange = async () => {
        try {
          const s = JSON.parse(await inp.files[0].text());
          if (!s || typeof s !== 'object' || !s.symbol) throw new Error('bad file');
          localStorage.setItem(STORE_KEY, JSON.stringify(s));
          location.reload();
        } catch { toast('Could not import that file', 'err'); }
      };
      inp.click();
    },

    snapshot(mode) {
      const src = this.chart.takeScreenshot();
      const c = document.createElement('canvas');
      c.width = src.width; c.height = src.height;
      const ctx = c.getContext('2d');
      ctx.drawImage(src, 0, 0);
      const ov = this.drawings.canvas;
      if (ov.width) ctx.drawImage(ov, 0, 0);
      const dpr = window.devicePixelRatio || 1;
      ctx.scale(dpr, dpr);
      ctx.font = '600 15px -apple-system, Roboto, sans-serif';
      ctx.fillStyle = this.colors().text;
      const last = this.displayBars[this.displayBars.length - 1];
      ctx.fillText(`${this.meta().name} · ${this.iv().short} · ${this.exch()}${last ? '   C ' + this.formatPrice(last.close) : ''}`, 12, 22);
      ctx.font = '12px -apple-system, Roboto, sans-serif'; ctx.fillStyle = this.colors().sub;
      ctx.fillText(`tradingdesk · ${new Date().toUTCString()}`, 12, 40);
      const name = `tradingdesk_${shortCode(this.state.symbol)}_${new Date().toISOString().slice(0, 19).replace(/[:T]/g, '-')}.png`;
      if (mode === 'copy' && navigator.clipboard && window.ClipboardItem) {
        c.toBlob((b) => navigator.clipboard.write([new ClipboardItem({ 'image/png': b })]).then(() => toast('Chart image copied to clipboard'), () => toast('Clipboard not available', 'err')));
      } else if (mode === 'open') {
        c.toBlob((b) => window.open(URL.createObjectURL(b), '_blank'));
      } else {
        const a = document.createElement('a'); a.href = c.toDataURL('image/png'); a.download = name; a.click();
        toast('Snapshot saved');
      }
    },

    /* ---------- left toolbar ---------- */
    toolGroupOf(id) {
      for (const g of TD.TOOL_GROUPS) for (const sec of g.sections) if (sec.items.includes(id)) return g;
      return null;
    },
    cursorToolId(mode) { return ({ cross: 'cross', dot: 'dot', arrow: 'arrowcur', demo: 'demo' })[mode] || 'cross'; },
    toolTitle(id) { const t = TD.TOOLS[id]; return t ? t.name + (t.hotkey ? ` (${t.hotkey})` : '') : id; },

    setGroupIcon(btn, id) {
      if (!btn) return;
      btn.dataset.tool = id;
      btn.title = this.toolTitle(id);
      const sp = btn.querySelector('span');
      sp.dataset.i = id; delete sp.dataset.iDone; sp.innerHTML = '';
      TD.hydrateIcons(btn);
    },

    buildLeftToolbar() {
      const nav = $('#lefttools');
      nav.innerHTML = '';
      this.groupBtns = {};
      this.cursorMode = this.state.cursorMode || this.state.settings.crosshair || 'cross';
      const addWrap = (el) => { const w = h('<div class="lt-group"></div>'); el.forEach((x) => w.appendChild(x)); nav.appendChild(w); return w; };

      for (const g of TD.TOOL_GROUPS) {
        const first = g.sections[0].items[0];
        const mem = g.id === 'cursor' ? this.cursorToolId(this.cursorMode) : this.state.toolMemory[g.id] || first;
        const btn = h('<button class="lt-btn"><span></span></button>');
        btn.dataset.group = g.id;
        this.setGroupIcon(btn, g.emoji ? 'emoji' : mem);
        const multi = g.sections.reduce((n, sct) => n + sct.items.length, 0) > 1;
        btn.onclick = () => (g.emoji || (this.mobile && multi) ? this.openToolFlyout(g, btn) : this.setTool(btn.dataset.tool));
        const more = h('<button class="lt-more" title="More tools"><span data-i="chev-down"></span></button>');
        more.onclick = (e) => { e.stopPropagation(); this.openToolFlyout(g, btn); };
        this.groupBtns[g.id] = btn;
        addWrap([btn, more]);
      }
      nav.appendChild(h('<div class="lt-sep"></div>'));
      for (const id of ['measure', 'zoom']) {
        const b = h(`<button class="lt-btn" title="${esc(this.toolTitle(id))}"><span data-i="${id}"></span></button>`);
        b.onclick = () => this.setTool(id);
        this.groupBtns[id] = b;
        addWrap([b]);
      }
      nav.appendChild(h('<div class="lt-sep"></div>'));

      const toggle = (key, icon, title, onClick, flyout) => {
        const b = h(`<button class="lt-btn" title="${esc(title)}"><span data-i="${icon}"></span></button>`);
        b.onclick = () => onClick(b);
        const parts = [b];
        if (flyout) { const more = h('<button class="lt-more" title="Options"><span data-i="chev-down"></span></button>'); more.onclick = (e) => { e.stopPropagation(); flyout(b); }; parts.push(more); }
        this.groupBtns[key] = b;
        addWrap(parts);
        return b;
      };
      toggle('magnet', 'magnet', 'Magnet Mode snaps drawings to OHLC (hold Ctrl to toggle temporarily)', () => {
        const d = this.drawings;
        this.setMagnet(d.magnet === 'off' ? this.state.lastMagnet || 'weak' : 'off');
      }, (b) => this.openFlyoutList(b, 'Magnet', [
        { id: 'weak', icon: 'magnet-weak', label: 'Weak Magnet', active: this.drawings.magnet === 'weak', run: () => this.setMagnet('weak') },
        { id: 'strong', icon: 'magnet-strong', label: 'Strong Magnet', active: this.drawings.magnet === 'strong', run: () => this.setMagnet('strong') },
      ]));
      toggle('stay', 'stay', 'Stay in Drawing Mode', () => { this.drawings.stayInDrawing = !this.drawings.stayInDrawing; this.state.drawFlags.stay = this.drawings.stayInDrawing; this.updateToggleButtons(); this.saveState(); });
      toggle('lock', 'lock', 'Lock All Drawings', () => { this.drawings.locked = !this.drawings.locked; this.state.drawFlags.lock = this.drawings.locked; this.updateToggleButtons(); this.drawings.dirty(); this.saveState(); toast(this.drawings.locked ? 'All drawings locked' : 'Drawings unlocked', '', 1500); });
      toggle('hide', 'hide-draw', 'Hide All Drawings', () => this.setHidden('drawings'), (b) => this.openFlyoutList(b, 'Hide', [
        { icon: 'hide-draw', label: 'Hide drawings', active: this.drawings.hidden, run: () => this.setHidden('drawings') },
        { icon: 'hide-ind', label: 'Hide indicators', active: !!this.state.hideInd, run: () => this.setHidden('indicators') },
        { icon: 'trade', label: 'Hide positions & orders', active: !!this.state.hidePos, run: () => this.setHidden('positions') },
        { icon: 'eye-off', label: 'Hide all', active: this.drawings.hidden && this.state.hideInd && this.state.hidePos, run: () => this.setHidden('all') },
      ]));
      nav.appendChild(h('<div class="lt-sep"></div>'));
      toggle('trash', 'trash', 'Remove objects', (b) => this.openFlyoutList(b, 'Remove', this.removeItems()), (b) => this.openFlyoutList(b, 'Remove', this.removeItems()));
      nav.appendChild(h('<div class="lt-spacer"></div>'));
      toggle('favbar', 'star', 'Show Favorite Drawing Tools Toolbar', () => { const c = this.mobile ? this.state.mFavBar : this.state.favBar; c.show = !c.show; this.renderFavBar(); this.updateToggleButtons(); this.saveState(); });
      TD.hydrateIcons(nav);

      this.setCursorMode(this.cursorMode, false);
      this.updateToggleButtons();
      this.renderFavBar();
      const last = this.state.lastTool || 'cursor';
      this.setTool(TD.TOOLS[last] || last === 'cursor' ? last : 'cursor');
    },

    removeItems() {
      return [
        { icon: 'trash', label: `Remove ${this.currentDrawings().length} drawing(s)`, run: () => this.drawings.removeAll() },
        { icon: 'indicators', label: `Remove ${this.state.indicators.length} indicator(s)`, run: () => { this.state.indicators = []; this.rebuildIndicators(); this.saveState(); this.renderRightPanel(); } },
        { icon: 'close', label: 'Remove drawings & indicators', run: () => { this.drawings.removeAll(); this.state.indicators = []; this.rebuildIndicators(); this.saveState(); this.renderRightPanel(); } },
      ];
    },

    setMagnet(mode) {
      this.drawings.magnet = mode;
      this.state.magnet = mode;
      if (mode !== 'off') this.state.lastMagnet = mode;
      this.chart.applyOptions({ crosshair: { mode: mode === 'strong' ? LW.CrosshairMode.Magnet : LW.CrosshairMode.Normal } });
      this.updateToggleButtons();
      this.saveState();
      toast(mode === 'off' ? 'Magnet off' : `${mode === 'weak' ? 'Weak' : 'Strong'} magnet on`, '', 1300);
    },

    setHidden(what) {
      const d = this.drawings;
      if (what === 'drawings') d.hidden = !d.hidden;
      if (what === 'indicators') this.state.hideInd = !this.state.hideInd;
      if (what === 'positions') this.state.hidePos = !this.state.hidePos;
      if (what === 'all') { const v = !(d.hidden && this.state.hideInd && this.state.hidePos); d.hidden = v; this.state.hideInd = v; this.state.hidePos = v; }
      this.state.drawFlags.hide = d.hidden;
      if (d.hidden) { d.selectedId = null; this.onSelectDrawing(null); }
      if (what === 'indicators' || what === 'all') this.rebuildIndicators();
      if (what === 'positions' || what === 'all') this.refreshPriceLines();
      d.dirty();
      this.updateToggleButtons();
      this.saveState();
    },

    updateToggleButtons() {
      const b = this.groupBtns || {}, d = this.drawings;
      if (b.magnet) { b.magnet.classList.toggle('active', d.magnet !== 'off'); this.setGroupIcon(b.magnet, d.magnet === 'strong' ? 'magnet-strong' : d.magnet === 'weak' ? 'magnet-weak' : 'magnet'); b.magnet.title = 'Magnet Mode (hold Ctrl to toggle temporarily)'; }
      if (b.stay) b.stay.classList.toggle('active', d.stayInDrawing);
      if (b.lock) { b.lock.classList.toggle('active', d.locked); this.setGroupIcon(b.lock, d.locked ? 'lock' : 'unlock'); b.lock.title = d.locked ? 'Unlock All Drawings' : 'Lock All Drawings'; }
      if (b.hide) { const any = d.hidden || this.state.hideInd || this.state.hidePos; b.hide.classList.toggle('active', any); this.setGroupIcon(b.hide, any ? 'eye-off' : 'hide-draw'); b.hide.title = 'Hide objects'; }
      if (b.favbar) { const fs = (this.mobile ? this.state.mFavBar : this.state.favBar).show; b.favbar.classList.toggle('active', !!fs); this.setGroupIcon(b.favbar, fs ? 'star-on' : 'star'); b.favbar.title = 'Favorite Drawing Tools Toolbar'; }
    },

    placeFlyout(f, btn) {
      document.getElementById('app').appendChild(f);
      const r = btn.getBoundingClientRect();
      f.style.left = r.right + 8 + 'px';
      f.style.top = Math.max(8, Math.min(r.top, window.innerHeight - f.offsetHeight - 8)) + 'px';
    },

    openFlyoutList(btn, title, items) {
      closeMenus();
      const f = h(`<div class="flyout">${title ? `<div class="fo-title">${esc(title)}</div>` : ''}</div>`);
      items.forEach((it) => {
        const el = h(`<button class="fo-item ${it.active ? 'active' : ''}"><span data-i="${it.icon}"></span><span>${esc(it.label)}</span></button>`);
        el.onclick = () => { f.remove(); it.run(); };
        f.appendChild(el);
      });
      TD.hydrateIcons(f);
      this.placeFlyout(f, btn);
    },

    openToolFlyout(g, btn) {
      closeMenus();
      const f = h('<div class="flyout tools-flyout"></div>');
      if (g.emoji) {
        const tabs = h('<div class="emoji-tabs"></div>'), grid = h('<div class="emoji-grid"></div>');
        const sets = Object.keys(TD.EMOJI_SETS);
        let cur = this.state.emojiTab || sets[0];
        const draw = () => {
          tabs.innerHTML = ''; grid.innerHTML = '';
          sets.forEach((k) => { const t = h(`<button class="${k === cur ? 'active' : ''}">${k}</button>`); t.onclick = (e) => { e.stopPropagation(); cur = k; this.state.emojiTab = k; draw(); }; tabs.appendChild(t); });
          TD.EMOJI_SETS[cur].forEach((em) => { const b = h(`<button title="${em}">${em}</button>`); b.onclick = () => { f.remove(); this.drawings.emoji = em; this.state.lastEmoji = em; this.setTool('emoji'); }; grid.appendChild(b); });
        };
        draw();
        f.appendChild(h('<div class="fo-title">Icons</div>')); f.appendChild(tabs); f.appendChild(grid);
        this.placeFlyout(f, btn);
        return;
      }
      for (const sec of g.sections) {
        if (sec.title) f.appendChild(h(`<div class="fo-title">${esc(sec.title)}</div>`));
        for (const id of sec.items) {
          const t = TD.TOOLS[id];
          const isCur = g.id === 'cursor';
          const fav = this.state.favTools.includes(id);
          const active = isCur ? (id === 'eraser' ? this.drawings.tool === 'eraser' : this.cursorToolId(this.cursorMode) === id && this.drawings.tool === 'cursor') : this.drawings.tool === id;
          const el = h(`<button class="fo-item ${active ? 'active' : ''}"><span data-i="${id}"></span><span>${esc(t.name)}</span>${t.hotkey ? `<span class="k">${esc(t.hotkey)}</span>` : ''}${isCur ? '' : `<span class="star ${fav ? 'on' : ''}" title="${fav ? 'Remove from favorites' : 'Add to favorites'}"><span data-i="${fav ? 'star-on' : 'star-off'}"></span></span>`}</button>`);
          el.onclick = (e) => {
            if (e.target.closest('.star')) { e.stopPropagation(); this.toggleFavorite(id); f.remove(); this.openToolFlyout(g, btn); return; }
            f.remove(); this.setTool(id);
          };
          f.appendChild(el);
        }
      }
      TD.hydrateIcons(f);
      this.placeFlyout(f, btn);
    },

    toggleFavorite(id) {
      const favs = this.state.favTools;
      const i = favs.indexOf(id);
      if (i >= 0) favs.splice(i, 1); else { favs.push(id); (this.mobile ? this.state.mFavBar : this.state.favBar).show = true; }
      this.renderFavBar(); this.updateToggleButtons(); this.saveState();
    },

    renderFavBar() {
      let bar = $('#fav-bar');
      const cfg = this.mobile ? this.state.mFavBar : this.state.favBar;
      if (!cfg.show || !this.state.favTools.length) { if (bar) bar.remove(); return; }
      if (!bar) { bar = h('<div class="fav-bar" id="fav-bar"></div>'); $('#chart-wrap').appendChild(bar); }
      bar.innerHTML = '<span class="dt-grip" data-i="grip" title="Drag"></span>';
      this.state.favTools.forEach((id) => {
        if (!TD.TOOLS[id]) return;
        const b = h(`<button data-tool="${id}" title="${esc(this.toolTitle(id))}"><span data-i="${id}"></span></button>`);
        b.onclick = () => this.setTool(id);
        b.classList.toggle('active', this.drawings.tool === id);
        bar.appendChild(b);
      });
      if (this.mobile) {
        const more = h('<button class="fav-more" title="All drawing tools"><span data-i="dots"></span></button>');
        more.onclick = () => { if (!this.state.mDrawOpen) $('#btn-draw-toggle').click(); this.updateMobileBar(); };
        bar.appendChild(more);
      }
      TD.hydrateIcons(bar);
      const pos = cfg;
      bar.style.left = bar.style.top = bar.style.transform = '';
      if (pos.x != null) { bar.style.left = pos.x + 'px'; bar.style.top = pos.y + 'px'; bar.style.right = 'auto'; bar.style.transform = 'none'; }
      // drag by the grip — works with mouse and touch (pointer events)
      const grip = bar.querySelector('.dt-grip');
      grip.onpointerdown = (e) => {
        e.preventDefault(); e.stopPropagation();
        grip.setPointerCapture(e.pointerId);
        const r = bar.getBoundingClientRect(), pr = bar.parentElement.getBoundingClientRect(), ox = e.clientX - r.left, oy = e.clientY - r.top;
        grip.onpointermove = (ev) => {
          pos.x = Math.max(0, Math.min(pr.width - r.width, ev.clientX - pr.left - ox)); pos.y = Math.max(0, Math.min(pr.height - r.height, ev.clientY - pr.top - oy));
          bar.style.transform = 'none'; bar.style.right = 'auto'; bar.style.left = pos.x + 'px'; bar.style.top = pos.y + 'px';
        };
        grip.onpointerup = () => { grip.onpointermove = null; this.saveState(); };
      };
    },

    setCursorMode(mode, save = true) {
      this.cursorMode = mode;
      this.state.cursorMode = mode;
      this.state.settings.crosshair = mode;
      const host = this.chartHost;
      host.classList.toggle('cursor-dot', mode === 'dot');
      host.classList.toggle('cursor-arrow', mode === 'arrow');
      host.classList.toggle('cursor-demo', mode === 'demo');
      if (this.chart) {
        const vis = mode === 'cross';
        this.chart.applyOptions({ crosshair: { vertLine: { visible: vis, labelVisible: true }, horzLine: { visible: vis, labelVisible: true } } });
      }
      if (save) this.saveState();
    },

    setTool(id, keepTemp) {
      closeMenus();
      if (id !== 'cursor' && this.noteDrawing) this.tradeNotesFor(null);
      if (id === 'cursor') id = this.cursorToolId(this.cursorMode);
      const def = TD.TOOLS[id];
      if (!def) return;
      let dtool = id;
      if (['cross', 'dot', 'arrowcur', 'demo'].includes(id)) { this.setCursorMode(id === 'arrowcur' ? 'arrow' : id); dtool = 'cursor'; }
      if (keepTemp && dtool === 'cursor') { this.drawings.tool = 'cursor'; this.chartHost.classList.remove('drawing-mode', 'eraser-mode'); }
      else this.drawings.setTool(dtool);
      if (id === 'emoji' && this.state.lastEmoji) this.drawings.emoji = this.state.lastEmoji;
      const g = this.toolGroupOf(id);
      if (g && !g.emoji) { if (g.id !== 'cursor') this.state.toolMemory[g.id] = id; this.setGroupIcon(this.groupBtns[g.id], id); }
      $$('#lefttools .lt-btn').forEach((b) => b.classList.remove('active'));
      const ab = g ? this.groupBtns[g.id] : this.groupBtns[id];
      if (ab) ab.classList.add('active');
      this.updateToggleButtons();
      $$('#fav-bar button[data-tool]').forEach((b) => b.classList.toggle('active', b.dataset.tool === id));
      this.state.lastTool = dtool === 'cursor' ? 'cursor' : id;
      if (this.mobile && this.state.mDrawOpen && dtool !== 'cursor' && def.kind !== 'cursor') {
        this.state.mDrawOpen = false; $('#app').classList.remove('draw-open');
        if (this.state.favTools.length) { this.state.mFavBar.show = true; this.renderFavBar(); }
        this.updateMobileBar();
      }
      this.saveState();
    },

    /* drawings integration */
    currentDrawings() {
      const k = this.state.symbol;
      if (!this.state.drawings[k]) this.state.drawings[k] = [];
      return this.state.drawings[k];
    },
    onDrawingsChanged() {
      if (this.noteDrawing) this.tradeNotesFor(this.drawings.selected());
      if (this.state.rightPanel === 'objects' && this.state.rightOpen) this.renderRightPanel();
    },

    rememberStyle(d) {
      if (!d) return;
      if (!this.state.toolDefaults) this.state.toolDefaults = {};
      this.state.toolDefaults[d.type] = this.drawings.styleOf(d);
      this.saveState();
    },

    // A journal entry belongs to one chart drawing and travels with layout exports.
    tradeNotesFor(d) {
      const panel = $('#trade-notes');
      if (!d || !['longpos', 'shortpos'].includes(d.type) || d.visible === false) {
        panel.classList.add('hidden');
        this.noteDrawing = null;
        return;
      }
      const [entry, target, stop] = d.pts;
      const long = d.type === 'longpos';
      $('#tn-symbol').textContent = shortCode(this.state.symbol);
      $('#tn-side').textContent = long ? 'Long' : 'Short';
      $('#tn-side').className = long ? 'up' : 'down';
      $('#tn-time').textContent = fmtTime(entry.t) + ' UTC';
      $('#tn-entry').textContent = this.formatPrice(entry.p);
      $('#tn-stop').textContent = this.formatPrice(stop?.p);
      $('#tn-target').textContent = this.formatPrice(target?.p);
      if (this.noteDrawing === d) return;
      this.noteDrawing = d;
      const reason = $('#tn-reason'), search = $('#tn-search'), options = $('#tn-options');
      const selected = new Set(Array.isArray(d.journal?.tags) ? d.journal.tags.filter(t => typeof t === 'string') : []);
      const tags = new Map();
      const add = (name, group, aliases = '') => {
        if (!tags.has(name)) tags.set(name, { group, match: (name + ' ' + aliases).toLowerCase() });
      };
      const indicator = (key, group) => {
        const def = DEFS[key];
        if (def) add(def.name, group, def.short);
      };
      for (const ind of this.state.indicators) if (ind.visible !== false) indicator(ind.type, 'On this chart');
      for (const key of ['sweep', 'cisd', 'ifvg', 'mss', 'smt', 'crt', 'orderblocks', 'breakers',
        'fvg', 'engineeredLiquidity', 'supportResistance', 'trendlines']) indicator(key, 'Price action');
      for (const name of ['Higher timeframe bias', 'Break of structure', 'Change of character',
        'Premium / discount', 'Session timing', 'Retest', 'Rejection candle']) add(name, 'Other confluences');
      for (const key of Object.keys(DEFS)) indicator(key, 'Indicators');
      for (const name of selected) add(name, 'Custom');
      reason.value = d.journal?.text || '';
      search.value = '';
      const close = () => this.tradeNotesFor(null);
      $('#tn-close').onclick = $('#tn-done').onclick = close;
      panel.onkeydown = e => {
        e.stopPropagation();
        if (e.key === 'Escape') { e.preventDefault(); close(); }
        if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 's') { e.preventDefault(); this.saveNow(); }
      };

      // Group consecutive keystrokes into one chart undo operation.
      let typing = false;
      const save = textEdit => {
        if (this.noteDrawing !== d || this.drawings.selected() !== d) return;
        if (!textEdit || !typing) this.drawings.snapshot();
        typing = textEdit;
        d.journal = { text: reason.value, tags: [...selected] };
        this.saveState();
      };
      reason.oninput = () => save(true);
      reason.onblur = () => { typing = false; };
      const renderSelected = () => {
        $('#tn-count').textContent = selected.size ? '(' + selected.size + ')' : '';
        const list = $('#tn-selected');
        list.replaceChildren();
        for (const tag of selected) {
          const chip = document.createElement('button');
          chip.textContent = tag + ' ×';
          chip.setAttribute('aria-label', 'Remove ' + tag);
          chip.onclick = () => { selected.delete(tag); save(false); renderSelected(); renderOptions(); };
          list.appendChild(chip);
        }
      };
      const renderOptions = () => {
        const value = search.value.trim(), query = value.toLowerCase();
        options.replaceChildren();
        let group;
        for (const [name, item] of tags) {
          if (!item.match.includes(query)) continue;
          if (item.group !== group) {
            group = item.group;
            const title = document.createElement('h3');
            title.textContent = group;
            options.appendChild(title);
          }
          const label = h('<label class="tn-option"><input type="checkbox"></label>');
          const input = label.firstChild;
          input.checked = selected.has(name);
          input.onchange = () => {
            if (input.checked) selected.add(name); else selected.delete(name);
            save(false); renderSelected();
          };
          label.append(name);
          options.appendChild(label);
        }
        if (value && ![...tags.keys()].some(name => name.toLowerCase() === query)) {
          const custom = h('<button class="tn-option"></button>');
          custom.textContent = '+ Add “' + value + '”';
          custom.onclick = () => {
            add(value, 'Custom'); selected.add(value); save(false);
            search.value = ''; renderSelected(); renderOptions(); search.focus();
          };
          options.appendChild(custom);
        }
      };
      search.oninput = renderOptions;
      search.onkeydown = e => {
        if (e.key !== 'Enter' || e.isComposing || !search.value.trim()) return;
        e.preventDefault();
        const inputs = $$('input', options);
        const match = inputs.find(x => x.parentElement.textContent.toLowerCase() === search.value.trim().toLowerCase());
        (match || (inputs.length === 1 ? inputs[0] : $('button', options)))?.click();
      };
      renderSelected();
      renderOptions();
      panel.classList.remove('hidden');
      $('.tn-scroll', panel).scrollTop = 0;
    },

    onSelectDrawing(d) {
      this.tradeNotesFor(d);
      const tb = $('#draw-toolbar');
      if (!d) { tb.classList.add('hidden'); return; }
      const def = TD.TOOLS[d.type] || { props: [] };
      const pr = def.props || [];
      tb.classList.remove('hidden');
      const showLine = pr.includes('line') || pr.includes('levels');
      const showFill = pr.includes('fill');
      const showText = pr.includes('text') || pr.includes('textBox') || pr.includes('note');
      $('#dt-line-wrap').classList.toggle('hidden', !showLine);
      $('#dt-fill-wrap').classList.toggle('hidden', !showFill);
      $('#dt-text-wrap').classList.toggle('hidden', !showText);
      $('#dt-width').classList.toggle('hidden', !pr.includes('line'));
      $('#dt-dash').classList.toggle('hidden', !pr.includes('line'));
      $('#dt-font').classList.toggle('hidden', !showText && d.type !== 'emoji');
      $('#dt-text').classList.toggle('hidden', !pr.includes('text'));
      $('#dt-alert').classList.toggle('hidden', !['hline', 'hray', 'crossline', 'trend', 'ray', 'extended'].includes(d.type));
      const hex = (c, fb) => (c && /^#[0-9a-f]{6}/i.test(c) ? c.slice(0, 7) : fb);
      $('#dt-color').value = hex(d.color, '#2962ff');
      $('#dt-color-sw').style.background = d.color;
      $('#dt-fill').value = hex(d.bg || d.color, '#2962ff');
      $('#dt-fill-wrap').style.setProperty('--fc', d.fill ? (d.bg || d.color) : 'transparent');
      $('#dt-tcolor').value = hex(d.textColor || d.color, '#131722');
      $('#dt-text-wrap').style.setProperty('--tc', d.textColor || d.color);
      $('#dt-width').value = String(Math.max(1, Math.min(4, d.width || 1)));
      $('#dt-dash').value = String(d.dash || 0);
      $('#dt-font').value = String(d.fontSize || 14);
      const lk = $('#dt-lock'); lk.classList.toggle('on', !!d.locked); this.setGroupIcon(lk, d.locked ? 'lock' : 'unlock'); lk.title = d.locked ? 'Unlock' : 'Lock';
    },

    bindDrawToolbar() {
      const sel = () => this.drawings.selected();
      const change = (fn) => { const d = sel(); if (!d) return; this.drawings.snapshot(); fn(d); this.drawings.commit(); this.rememberStyle(d); this.onSelectDrawing(d); };
      const live = (fn) => (e) => { const d = sel(); if (d) { fn(d, e.target.value); this.drawings.dirty(); this.onSelectDrawing(d); } };
      $('#dt-color').onfocus = $('#dt-fill').onfocus = $('#dt-tcolor').onfocus = () => this.drawings.snapshot();
      $('#dt-color').oninput = live((d, v) => { d.color = v; });
      $('#dt-fill').oninput = live((d, v) => { d.bg = v; d.fill = true; });
      $('#dt-tcolor').oninput = live((d, v) => { d.textColor = v; });
      ['#dt-color', '#dt-fill', '#dt-tcolor'].forEach((id) => ($(id).onchange = () => { const d = sel(); if (d) { this.drawings.commit(); this.rememberStyle(d); } }));
      $('#dt-width').onchange = (e) => change((d) => (d.width = +e.target.value));
      $('#dt-dash').onchange = (e) => change((d) => (d.dash = +e.target.value));
      $('#dt-font').onchange = (e) => change((d) => (d.fontSize = +e.target.value));
      $('#dt-text').onclick = () => { const d = sel(); if (!d) return; if (['text', 'anchoredtext', 'note', 'anchorednote', 'callout', 'comment', 'signpost', 'pricelabel', 'pricenote'].includes(d.type)) this.drawings.editText(d); else this.openDrawingSettings(d, 'text'); };
      $('#dt-lock').onclick = () => change((d) => (d.locked = !d.locked));
      $('#dt-alert').onclick = () => { const d = sel(); if (d) this.openAlertDialog(d.pts[d.pts.length - 1].p); };
      $('#dt-more').onclick = (e) => { const d = sel(); if (d) { const r = e.currentTarget.getBoundingClientRect(); this.openDrawingMenu(d, r.left, r.bottom + 4); } };
      $('#dt-delete').onclick = () => this.drawings.removeSelected();
      $('#dt-settings').onclick = () => { const d = sel(); if (d) this.openDrawingSettings(d); };
      const tb = $('#draw-toolbar');
      tb.querySelector('.dt-grip').onmousedown = (e) => {
        e.preventDefault();
        const r = tb.getBoundingClientRect(), pr = tb.parentElement.getBoundingClientRect();
        const ox = e.clientX - r.left, oy = e.clientY - r.top;
        const mv = (ev) => { tb.style.transform = 'none'; tb.style.left = ev.clientX - pr.left - ox + 'px'; tb.style.top = ev.clientY - pr.top - oy + 'px'; };
        const up = () => { window.removeEventListener('mousemove', mv); window.removeEventListener('mouseup', up); };
        window.addEventListener('mousemove', mv); window.addEventListener('mouseup', up);
      };
    },

    openDrawingMenu(d, x, y) {
      const def = TD.TOOLS[d.type] || {};
      const dr = this.drawings;
      const anchor = { getBoundingClientRect: () => ({ left: x, right: x, top: y, bottom: y }) };
      const items = [
        { title: def.name || d.type },
        { label: 'Settings…', icon: 'gear', onClick: () => this.openDrawingSettings(d) },
        { label: 'Clone', icon: 'clone', key: 'Ctrl + D', onClick: () => dr.cloneSelected() },
        { label: 'Copy', icon: 'copy', key: 'Ctrl + C', onClick: () => dr.copySelected() },
      ];
      if (dr.clipboard) items.push({ label: 'Paste', icon: 'copy', key: 'Ctrl + V', onClick: () => dr.paste() });
      items.push({ sep: true },
        { label: 'Bring to front', icon: 'bring-front', onClick: () => dr.reorder('front') },
        { label: 'Send to back', icon: 'send-back', onClick: () => dr.reorder('back') },
        { label: 'Bring forward', icon: 'bring-front', onClick: () => dr.reorder('forward') },
        { label: 'Send backward', icon: 'send-back', onClick: () => dr.reorder('backward') },
        { sep: true },
        { label: d.locked ? 'Unlock' : 'Lock', icon: d.locked ? 'unlock' : 'lock', onClick: () => { dr.snapshot(); d.locked = !d.locked; dr.commit(); this.onSelectDrawing(d); } },
        { label: 'Hide', icon: 'eye-off', onClick: () => { dr.snapshot(); d.visible = false; dr.selectedId = null; this.onSelectDrawing(null); dr.commit(); toast('Drawing hidden — show it again from the Object Tree', '', 2500); } });
      if (['hline', 'hray', 'crossline', 'trend', 'ray', 'extended'].includes(d.type)) items.push({ label: `Add alert at ${this.formatPrice(d.pts[d.pts.length - 1].p)}`, icon: 'alarm', onClick: () => this.openAlertDialog(d.pts[d.pts.length - 1].p) });
      items.push({ label: 'Save style as default', icon: 'star', onClick: () => { this.rememberStyle(d); toast(`Default style saved for ${def.name}`, '', 1800); } },
        { sep: true },
        { label: 'Remove', icon: 'trash', key: 'Del', onClick: () => dr.removeSelected() });
      openMenu(anchor, items, { width: 230 });
    },

    openChartMenu(x, y, pt) {
      const anchor = { getBoundingClientRect: () => ({ left: x, right: x, top: y, bottom: y }) };
      const dr = this.drawings;
      const price = pt ? pt.p : null;
      const items = [
        { label: 'Reset chart view', icon: 'replay', key: 'Alt + R', onClick: () => this.resetView() },
      ];
      if (price != null) {
        items.push({ label: `Add alert at ${this.formatPrice(price)}`, icon: 'alarm', onClick: () => this.openAlertDialog(price) });
        items.push({ label: `Draw horizontal line at ${this.formatPrice(price)}`, icon: 'hline', onClick: () => { dr.snapshot(); const d = dr.newDrawing('hline', { t: pt.t, p: price }); this.currentDrawings().push(d); dr.selectedId = d.id; dr.commit(); this.onSelectDrawing(d); } });
        items.push({ label: 'Buy (paper) at market', icon: 'trade', onClick: () => this.placeOrder('buy') }, { label: 'Sell (paper) at market', icon: 'trade', onClick: () => this.placeOrder('sell') });
      }
      if (dr.clipboard) items.push({ label: 'Paste drawing', icon: 'copy', key: 'Ctrl + V', onClick: () => dr.paste() });
      items.push({ sep: true },
        { label: dr.hidden ? 'Show drawings' : 'Hide drawings', icon: 'hide-draw', onClick: () => this.setHidden('drawings') },
        { label: `Remove ${this.currentDrawings().length} drawing(s)`, icon: 'trash', onClick: () => dr.removeAll() },
        { sep: true },
        { label: 'Object Tree', icon: 'layers', onClick: () => { this.state.rightPanel = 'objects'; this.toggleRight(true); } },
        { label: 'Chart settings…', icon: 'gear', onClick: () => this.openSettings() });
      openMenu(anchor, items, { width: 250 });
    },

    openDrawingSettings(d, startTab) {
      const def = TD.TOOLS[d.type] || { props: [], name: d.type };
      const pr = def.props || [];
      const dr = this.drawings;
      const backup = JSON.stringify(d);
      dr.snapshot();
      const hex = (c, fb = '#2962ff') => (c && /^#[0-9a-f]{6}/i.test(c) ? c.slice(0, 7) : fb);
      const hasText = pr.includes('text') || pr.includes('textBox') || pr.includes('note') || pr.includes('emoji');
      const tabs = ['Style'].concat(hasText ? ['Text'] : [], def.screen ? [] : ['Coordinates'], ['Visibility']);
      const body = h(`<div style="display:flex;flex-direction:column;min-height:0;flex:1"><div class="m-tabs"></div><div class="modal-body"></div></div>`);
      const tabBar = body.querySelector('.m-tabs'), pane = body.querySelector('.modal-body');
      const upd = () => { dr.dirty(); this.onSelectDrawing(d); };
      const row = (label, el) => { const g = pane.querySelector('.form-grid'); g.appendChild(h(`<label>${esc(label)}</label>`)); g.appendChild(el); return el; };
      const color = (label, key, fb) => { const el = h(`<input type="color" value="${hex(d[key], fb)}"/>`); el.oninput = () => { d[key] = el.value; upd(); }; return row(label, el); };
      const check = (label, key, dflt = false) => { const el = h(`<input type="checkbox" ${(d[key] ?? dflt) ? 'checked' : ''}/>`); el.onchange = () => { d[key] = el.checked; upd(); }; return row(label, el); };
      const num = (label, key, opts = {}) => { const el = h(`<input type="number" step="${opts.step || 1}" min="${opts.min ?? ''}" max="${opts.max ?? ''}" value="${d[key] ?? opts.def ?? ''}"/>`); el.oninput = () => { const v = parseFloat(el.value); if (isFinite(v)) { d[key] = v; upd(); } }; return row(label, el); };
      const select = (label, key, options) => { const el = h(`<select>${options.map(([v, t]) => `<option value="${v}" ${String(d[key]) === String(v) ? 'selected' : ''}>${esc(t)}</option>`).join('')}</select>`); el.onchange = () => { const v = el.value; d[key] = /^-?\d+(\.\d+)?$/.test(v) ? +v : v; upd(); }; return row(label, el); };
      const sec = (t) => pane.querySelector('.form-grid').appendChild(h(`<div class="form-sec">${esc(t)}</div>`));

      const renderTab = (t) => {
        $$('button', tabBar).forEach((b) => b.classList.toggle('active', b.dataset.t === t));
        pane.innerHTML = '<div class="form-grid"></div>';
        if (t === 'Style') {
          if (pr.includes('line') || pr.includes('levels')) {
            color(pr.includes('levels') ? 'Trend line' : 'Line color', 'color');
            if (pr.includes('line')) {
              select('Line width', 'width', [[1, '1px'], [2, '2px'], [3, '3px'], [4, '4px']]);
              select('Line style', 'dash', [[0, 'Solid'], [1, 'Dashed'], [2, 'Dotted']]);
            }
          }
          if (pr.includes('ext')) { check('Extend left', 'extLeft'); check('Extend right', 'extRight'); }
          if (pr.includes('extH')) { check('Extend left', 'extLeft'); check('Extend right', 'extRight'); check('Middle line', 'middle'); }
          if (pr.includes('stats')) check('Show stats', 'showStats');
          if (pr.includes('priceLabel')) check('Show price/time label', 'showPrice', true);
          if (d.type === 'channel') check('Middle line', 'middle', true);
          if (d.type === 'regression') num('Deviation', 'dev', { step: 0.1, min: 0.1, def: 2 });
          if (d.type === 'gannbox') check('Angles', 'angles');
          if (d.type === 'anchoredvwap') check('Show ±1σ bands', 'bands', true);
          if (d.type === 'fixedrangevp') { num('Row count', 'rows', { min: 4, max: 100, def: 24 }); num('Value area %', 'va', { min: 10, max: 100, def: 70 }); }
          if (d.type === 'barspattern') { select('Mode', 'mode', [['hl', 'Candles'], ['line', 'Line (close)']]); check('Mirrored', 'mirror'); check('Flipped', 'flip'); }
          if (pr.includes('fill')) {
            sec('Background');
            check('Background', 'fill', true);
            if (!pr.includes('levels')) color('Color', 'bg', d.color);
            const op = h(`<input type="range" min="0" max="1" step="0.02" value="${d.bgAlpha ?? 0.15}"/>`); op.oninput = () => { d.bgAlpha = +op.value; upd(); }; row('Opacity', op);
          }
          if (pr.includes('levels')) {
            sec('Levels');
            if (d.levels) {
              const g = h('<div class="lv-grid"></div>');
              d.levels.forEach((lv, i) => {
                const c = h(`<div class="lv"><input type="checkbox" ${lv.on !== false ? 'checked' : ''}/><input type="number" step="any" value="${lv.v}"/><input type="color" value="${hex(lv.c, '#787b86')}"/></div>`);
                const [cb, vi, ci] = c.querySelectorAll('input');
                cb.onchange = () => { lv.on = cb.checked; upd(); };
                vi.oninput = () => { const v = parseFloat(vi.value); if (isFinite(v)) { lv.v = v; upd(); } };
                ci.oninput = () => { lv.c = ci.value; upd(); };
                g.appendChild(c); void i;
              });
              const add = h('<button class="mini-btn">+ Add level</button>');
              add.onclick = () => { d.levels.push({ v: 1.272, c: '#2962FF', on: true }); upd(); renderTab('Style'); };
              pane.querySelector('.form-grid').appendChild(g);
              pane.querySelector('.form-grid').appendChild(add);
            }
            if ('showLabels' in d) check('Show labels', 'showLabels', true);
            if ('showPrices' in d) check('Show prices', 'showPrices', true);
            if (d.type === 'fib') check('Reverse', 'reverse');
          }
          if (pr.includes('position')) {
            sec('Inputs');
            num('Account size', 'account', { step: 'any', min: 0 });
            select('Risk mode', 'riskMode', [['percent', '% of account'], ['cash', 'Cash amount']]);
            num(d.riskMode === 'cash' ? 'Risk (cash)' : 'Risk (%)', 'risk', { step: 'any', min: 0 });
            const ep = h(`<input type="number" step="any" value="${d.pts[0].p}"/>`); ep.oninput = () => { const v = parseFloat(ep.value); if (isFinite(v)) { const dp = v - d.pts[0].p; d.pts.forEach((p) => (p.p += dp)); upd(); } }; row('Entry price', ep);
            if (d.pts[1]) { const tp = h(`<input type="number" step="any" value="${d.pts[1].p}"/>`); tp.oninput = () => { const v = parseFloat(tp.value); if (isFinite(v)) { d.pts[1].p = v; upd(); } }; row('Profit level', tp); }
            if (d.pts[2]) { const sp = h(`<input type="number" step="any" value="${d.pts[2].p}"/>`); sp.oninput = () => { const v = parseFloat(sp.value); if (isFinite(v)) { d.pts[2].p = v; upd(); } }; row('Stop level', sp); }
          }
          if (pr.includes('textBox')) { sec('Box'); check('Background', 'bgOn'); color('Background color', 'bg', '#2962ff'); check('Border', 'borderOn'); color('Border color', 'color'); }
          if (pr.includes('note')) { color('Pin color', 'color'); check('Always show text', 'alwaysShow'); }
          if (pane.querySelector('.form-grid').children.length === 0) pane.querySelector('.form-grid').appendChild(h('<div class="form-sec">No style options for this tool</div>'));
        } else if (t === 'Text') {
          const ta = h(`<textarea rows="4" style="grid-column:1/-1;width:100%;resize:vertical" placeholder="Add text">${esc(d.text || '')}</textarea>`);
          ta.oninput = () => { d.text = ta.value; upd(); };
          pane.querySelector('.form-grid').appendChild(ta);
          if (d.type === 'emoji') { const g = h('<div class="emoji-grid" style="grid-column:1/-1"></div>'); Object.values(TD.EMOJI_SETS).flat().forEach((em) => { const b = h(`<button>${em}</button>`); b.onclick = () => { d.text = em; ta.value = em; upd(); }; g.appendChild(b); }); pane.querySelector('.form-grid').appendChild(g); }
          select('Font size', 'fontSize', [10, 11, 12, 14, 16, 20, 24, 28, 32, 40, 48, 64].map((v) => [v, v + 'px']));
          if (d.type !== 'emoji') {
            color('Text color', 'textColor', d.color);
            check('Bold', 'bold'); check('Italic', 'italic');
            if (['trend', 'ray', 'extended', 'infoline', 'trendangle', 'arrow', 'hline', 'hray'].includes(d.type)) select('Text position', 'textPos', [['left', 'Left'], ['center', 'Center'], ['right', 'Right']]);
          }
        } else if (t === 'Coordinates') {
          const names = ['#1', '#2', '#3', '#4', '#5', '#6', '#7'];
          d.pts.forEach((p, i) => {
            if (p.sx != null) return;
            sec(`Point ${names[i] || i + 1}`);
            const pin = h(`<input type="number" step="any" value="${+p.p.toFixed(this.decimals())}"/>`);
            pin.oninput = () => { const v = parseFloat(pin.value); if (isFinite(v)) { p.p = v; upd(); } };
            row('Price', pin);
            const dt = new Date(p.t * 1000).toISOString().slice(0, 16);
            const tin = h(`<input type="datetime-local" value="${dt}"/>`);
            tin.onchange = () => { const v = Date.parse(tin.value + ':00Z'); if (isFinite(v)) { p.t = Math.round(v / 1000); upd(); } };
            row('Date (UTC)', tin);
          });
        } else if (t === 'Visibility') {
          const cats = [['ticks', 'Ticks'], ['minutes', 'Minutes'], ['hours', 'Hours'], ['days', 'Days'], ['weeks', 'Weeks'], ['months', 'Months']];
          pane.querySelector('.form-grid').appendChild(h('<div class="form-sec">Show this drawing on intervals</div>'));
          cats.forEach(([k, label]) => {
            const el = h(`<input type="checkbox" ${!(d.hideOn && d.hideOn[k]) ? 'checked' : ''}/>`);
            el.onchange = () => { d.hideOn = d.hideOn || {}; d.hideOn[k] = !el.checked; upd(); };
            row(label, el);
          });
          check('Locked', 'locked');
        }
      };
      tabs.forEach((t) => { const b = h(`<button class="m-tab" data-t="${t}">${t}</button>`); b.onclick = () => renderTab(t); tabBar.appendChild(b); });
      let done = false;
      const m = openModal({
        title: def.name, body, size: 'md',
        onClose: () => { if (!done) { Object.keys(d).forEach((k) => delete d[k]); Object.assign(d, JSON.parse(backup)); dr.hist().u.pop(); dr.dirty(); this.onSelectDrawing(dr.selected()); } },
        footer: [
          { label: 'Template ▾', onClick: (mm) => {
            const btn = mm.el.querySelector('.modal-foot .btn');
            openMenu(btn, [
              { label: 'Save as default', icon: 'star', onClick: () => { this.rememberStyle(d); toast(`Default style saved for ${def.name}`, '', 1800); } },
              { label: 'Apply default', icon: 'replay', onClick: () => { Object.assign(d, JSON.parse(JSON.stringify((this.state.toolDefaults || {})[d.type] || def.defaults || {}))); upd(); renderTab('Style'); } },
              { label: 'Reset to factory settings', icon: 'close', onClick: () => { Object.assign(d, JSON.parse(JSON.stringify(def.defaults || {}))); if (this.state.toolDefaults) delete this.state.toolDefaults[d.type]; upd(); renderTab('Style'); } },
            ]);
          } },
          { label: 'Cancel', onClick: (mm) => mm.close() },
          { label: 'Ok', cls: 'primary', onClick: (mm) => { done = true; mm.close(); dr.commit(); this.rememberStyle(d); this.onSelectDrawing(d); } },
        ],
      });
      m.el.querySelector('.modal-foot .btn').style.marginRight = 'auto';
      renderTab(startTab === 'text' && tabs.includes('Text') ? 'Text' : 'Style');
    },

    /* ---------- bottom bar ---------- */
    renderRanges() {
      const box = $('#ranges');
      RANGES.forEach((r) => {
        const b = h(`<button class="bb-btn" title="${esc(r.title)}">${r.id}</button>`);
        b.onclick = async () => {
          await this.setInterval(r.iv);
          const bars = this.displayBars;
          if (!bars.length) return;
          const last = bars[bars.length - 1].time;
          let from;
          if (r.ytd) from = Date.UTC(new Date().getUTCFullYear(), 0, 1) / 1000;
          else if (r.days) from = last - r.days * 86400;
          if (r.all || from == null) { this.chart.timeScale().fitContent(); }
          else {
            await this.ensureHistory(from);
            const bs = this.displayBars;
            let i = bs.findIndex((x) => x.time >= from);
            if (i < 0) i = 0;
            this.chart.timeScale().setVisibleLogicalRange({ from: i, to: bs.length + 3 });
          }
          $$('#ranges .bb-btn').forEach((x) => x.classList.remove('on'));
          b.classList.add('on');
        };
        box.appendChild(b);
      });
    },

    bindBottom() {
      $('#btn-goto').onclick = () => this.openGoTo();
      $('#btn-pct').onclick = () => { this.state.settings.scaleMode = this.state.settings.scaleMode === 2 ? 0 : 2; this.applyScale(); };
      $('#btn-log').onclick = () => { this.state.settings.scaleMode = this.state.settings.scaleMode === 1 ? 0 : 1; this.applyScale(); };
      $('#btn-auto').onclick = () => { this.state.settings.autoScale = !this.state.settings.autoScale; this.applyScale(); };
      $('#bp-toggle').onclick = () => this.toggleBottom();
      $$('.bp-tab').forEach((t) => (t.onclick = () => { this.state.bottomTab = t.dataset.tab; if (!this.state.bottomOpen) this.toggleBottom(true); else this.renderBottomPanel(); }));
      this.updateScaleButtons();
      $('#bottom-panel').classList.toggle('collapsed', !this.state.bottomOpen);
    },

    applyScale() {
      this.chart.applyOptions({ rightPriceScale: { mode: this.effectiveScaleMode(), autoScale: this.state.settings.autoScale } });
      this.updateScaleButtons();
      this.saveState();
      this.drawings.dirty();
    },
    updateScaleButtons() {
      const st = this.state.settings;
      $('#btn-pct').classList.toggle('on', st.scaleMode === 2);
      $('#btn-log').classList.toggle('on', st.scaleMode === 1);
      $('#btn-auto').classList.toggle('on', !!st.autoScale);
    },

    resetView() {
      this.state.settings.autoScale = true; this.applyScale();
      const n = this.displayBars.length;
      this.chart.timeScale().setVisibleLogicalRange({ from: Math.max(-5, n - 220), to: n + 8 });
      this.chart.priceScale('right').applyOptions({ autoScale: true });
    },

    openGoTo() {
      const last = this.displayBars[this.displayBars.length - 1];
      const def = last ? fmtTime(last.time, false) : '';
      const body = h(`<div class="modal-body"><div class="form-grid"><label>Date</label><input type="date" id="gt-date" value="${def}"/><label>Time (UTC)</label><input type="time" id="gt-time" value="00:00"/></div></div>`);
      openModal({
        title: 'Go to', body, size: 'sm',
        footer: [{ label: 'Cancel', onClick: (m) => m.close() }, { label: 'Go to', cls: 'primary', onClick: async (m) => {
          const v = $('#gt-date', body).value, tm = $('#gt-time', body).value || '00:00';
          m.close();
          if (!v) return;
          const t = Date.parse(`${v}T${tm}:00Z`) / 1000;
          await this.ensureHistory(t);
          const bars = this.displayBars;
          let i = bars.findIndex((b) => b.time >= t);
          if (i < 0) i = bars.length - 1;
          if (bars[0] && t < bars[0].time) toast(`Earliest available data shown — ${this.exch()} history is limited for this interval.`, '', 4000);
          const span = 60;
          this.chart.timeScale().setVisibleLogicalRange({ from: i - span, to: i + span });
        } }],
      });
    },

    /* ---------- candle close countdown (under the last-price label, like TradingView) ---------- */
    startCountdown() {
      this.timeOffset = 0;
      const sync = () => this.api.request({ time: 1 }).then((r) => { this.timeOffset = r.time * 1000 - Date.now(); }).catch(() => {});
      sync(); setInterval(sync, 10 * 60 * 1000);
      this.timerEl = h('<div class="candle-timer hidden"></div>');
      this.chartHost.appendChild(this.timerEl);
      setInterval(() => this.updateCountdown(), 1000);
    },

    nextBarTime(last) {
      const iv = this.iv();
      if (iv.agg === 'W') return last.time + 7 * 86400;
      if (iv.agg === 'M') { const d = new Date(last.time * 1000); return Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 1) / 1000; }
      return last.time + iv.sec;
    },

    updateCountdown() {
      const el = this.timerEl;
      if (!el || !this.mainSeries) return;
      const hide = () => el.classList.add('hidden');
      const iv = this.iv(), bars = this.displayBars, last = bars[bars.length - 1];
      if (!last || iv.tick || this.replay.active) return hide();
      const q = this.quotes.get(this.state.symbol);
      if (q && q.closed) return hide();
      const now = (Date.now() + (this.timeOffset || 0)) / 1000;
      const next = this.nextBarTime(last), rem = Math.floor(next - now);
      if (rem <= 0 || rem > next - last.time) return hide();   // stale / market closed
      let y, W, H, sw;
      try { y = this.mainSeries.priceToCoordinate(last.close); W = this.chart.timeScale().width(); H = this.chart.panes()[0].getHeight(); sw = this.chart.priceScale('right').width(); } catch { return hide(); }
      if (y == null || y < 0 || y > H - 20) return hide();
      const p2 = (n) => String(n).padStart(2, '0');
      const d = Math.floor(rem / 86400), hh = Math.floor((rem % 86400) / 3600), mm = Math.floor((rem % 3600) / 60), ss = rem % 60;
      el.textContent = d > 0 ? `${d}d ${hh}h` : hh > 0 ? `${p2(hh)}:${p2(mm)}:${p2(ss)}` : `${p2(mm)}:${p2(ss)}`;
      const t = this.effectiveType(), st = this.state.settings;
      el.style.background = ['line', 'linemarkers', 'step', 'area'].includes(t) ? '#2962FF' : last.close >= last.open ? st.upColor : st.downColor;
      el.style.left = W + 1 + 'px';
      el.style.width = Math.max(40, sw - 1) + 'px';
      el.style.top = Math.round(y + 9) + 'px';
      el.classList.remove('hidden');
    },

    startClock() {
      const tick = () => {
        const d = new Date();
        $('#clock').textContent = `${pad(d.getUTCHours())}:${pad(d.getUTCMinutes())}:${pad(d.getUTCSeconds())} UTC`;
      };
      tick(); setInterval(tick, 1000);
    },

    /* ---------- tick hub / quotes ---------- */
    neededSymbols() {
      const s = new Set([this.state.symbol]);
      this.state.watchlist.forEach((w) => typeof w === 'string' && s.add(w));
      this.state.alerts.forEach((a) => a.active && s.add(a.symbol));
      this.state.positions.forEach((p) => s.add(p.symbol));
      return s;
    },

    syncTickSubs() {
      const need = this.neededSymbols();
      for (const [sym, sub] of this.tickSubs) if (!need.has(sym)) { sub.unsubscribe(); this.tickSubs.delete(sym); }
      for (const sym of need) {
        if (this.tickSubs.has(sym)) continue;
        if (!this.quotes.has(sym)) this.quotes.set(sym, { symbol: sym });
        this.fetchDaily(sym);
        this.tickSubs.set(sym, this.src(sym).subscribeQuote(sym, (q) => this.onTick(sym, q), (err) => this.onTick(sym, { error: err })));
      }
    },

    async fetchDaily(sym) {
      try {
        const cs = await this.src(sym).candles(sym, 86400, { count: 10 });
        const q = this.quotes.get(sym) || { symbol: sym };
        if (cs.length) {
          const last = cs[cs.length - 1], prev = cs[cs.length - 2];
          q.prevClose = prev ? prev.close : last.open;
          q.dayStart = last.time; q.dayOpen = last.open;
          q.high = Math.max(q.high ?? -Infinity, last.high); q.low = Math.min(q.low ?? Infinity, last.low);
          if (q.last == null) { q.last = last.close; q.epoch = last.time; }
        }
        this.quotes.set(sym, q);
        this.onQuote(sym, q, null);
      } catch { /* ignore */ }
    },

    // m: normalised quote from a source: {price, bid, ask, epoch, dayOpen?, high?, low?, dayStart?} or {error}
    onTick(sym, m) {
      const q = this.quotes.get(sym) || { symbol: sym };
      this.quotes.set(sym, q);
      if (m.error) { q.closed = m.error.code === 'MarketIsClosed'; q.error = m.error.message; this.onQuote(sym, q, null); return; }
      const p = m.price, day = m.dayStart != null ? m.dayStart : m.epoch - (m.epoch % 86400);
      q.closed = false;
      if (q.dayStart != null && day > q.dayStart) { q.prevClose = q.last; q.dayOpen = m.dayOpen ?? p; q.high = p; q.low = p; q.dayStart = day; }
      const prevPrice = q.last;
      q.last = p; q.bid = m.bid; q.ask = m.ask; q.epoch = m.epoch;
      if (m.dayOpen != null) q.dayOpen = m.dayOpen;
      q.high = Math.max(q.high ?? p, m.high ?? p, p); q.low = Math.min(q.low ?? p, m.low ?? p, p);
      this.onQuote(sym, q, prevPrice);
    },

    onQuote(sym, q, prevPrice) {
      this.updateWatchRow(sym, q, prevPrice);
      if (sym === this.state.symbol) { this.updateQuoteLegend(); this.updateDetailsLive(); if (this.mobile && q.closed !== this._lastClosed) { this._lastClosed = q.closed; this.updateMobileBar(); } }
      if (prevPrice != null) this.checkAlerts(sym, prevPrice, q.last);
      if (this.state.positions.some((p) => p.symbol === sym)) { this.checkStops(sym, q); this.updatePositionsLive(); if (sym === this.state.symbol) this.updatePositionLines(); }
    },

    /* ---------- PWA (installable app on desktop and mobile) ---------- */
    setupPWA() {
      if ('serviceWorker' in navigator && location.protocol !== 'file:') {
        navigator.serviceWorker.register('sw.js').catch(() => {});
      }
      window.addEventListener('beforeinstallprompt', (e) => { e.preventDefault(); this.installPrompt = e; if (this.installWaiting) this.showInstallPop(); });
      window.addEventListener('appinstalled', () => { this.installPrompt = null; localStorage.setItem('td.installed', '1'); $$('.install-pop').forEach((x) => x.remove()); toast('tradingdesk installed'); });
      // already running as an installed app? never ask again
      if (this.isStandalone()) { localStorage.setItem('td.installed', '1'); return; }
      if (location.protocol === 'file:') return;
      setTimeout(() => this.maybeShowInstall(), 2000);
    },
    isStandalone() { return window.matchMedia('(display-mode: standalone)').matches || window.matchMedia('(display-mode: window-controls-overlay)').matches || window.navigator.standalone === true; },
    maybeShowInstall() {
      if (localStorage.getItem('td.installed')) return;
      const dismissed = +localStorage.getItem('td.installDismissed') || 0;
      if (Date.now() - dismissed < 3 * 86400e3) return;               // "Not now" = ask again in 3 days
      if (this.installPrompt || this.isIOS()) { this.showInstallPop(); return; }
      // Chromium only fires beforeinstallprompt when the app is NOT installed — wait for it a little longer
      if ('onbeforeinstallprompt' in window) { this.installWaiting = true; setTimeout(() => { this.installWaiting = false; }, 15000); }
    },
    showInstallPop() {
      this.installWaiting = false;
      if ($('.install-pop') || localStorage.getItem('td.installed')) return;
      const ios = this.isIOS();
      const pop = h(`<div class="install-pop" role="dialog"><img src="icons/icon-192.png" alt=""/>
        <div class="tx"><b>Install tradingdesk</b><span>${ios ? 'Add it to your Home Screen for full-screen charts.' : 'Add it to your home screen — opens full screen, like an app.'}</span></div>
        <div class="act"><button class="go">${ios ? 'How?' : 'Install'}</button><button class="no">Not now</button></div></div>`);
      pop.querySelector('.go').onclick = async () => { pop.remove(); await this.installApp(); };
      pop.querySelector('.no').onclick = () => { pop.remove(); localStorage.setItem('td.installDismissed', String(Date.now())); };
      document.getElementById('app').appendChild(pop);
    },
    isIOS() { return /iphone|ipad|ipod/i.test(navigator.userAgent) && !window.navigator.standalone; },
    async installApp() {
      if (this.installPrompt) {
        this.installPrompt.prompt();
        try { const r = await this.installPrompt.userChoice; if (r && r.outcome === 'accepted') localStorage.setItem('td.installed', '1'); else localStorage.setItem('td.installDismissed', String(Date.now())); } catch { /* */ }
        this.installPrompt = null;
      } else if (this.isIOS()) {
        openModal({ title: 'Install tradingdesk', size: 'sm', body: '<p style="line-height:1.6;margin-top:0">On iPhone / iPad: tap the <b>Share</b> button in Safari, then <b>Add to Home Screen</b>.</p>' });
      } else {
        toast('Use your browser menu → "Install app" / "Add to Home screen"', '', 4000);
      }
    },

    /* ---------- mobile ---------- */
    bindMobile() {
      const mq = window.matchMedia('(max-width: 768px), (max-height: 500px) and (pointer: coarse)');
      const apply = () => {
        const was = this.mobile;
        this.mobile = mq.matches;
        $('#app').classList.toggle('is-mobile', this.mobile);
        $('#app').classList.toggle('draw-open', this.mobile && !!this.state.mDrawOpen);
        if (this.mobile && !was) {
          this.state.rightOpen = false; this.state.bottomOpen = false;
          $('#bottom-panel').classList.add('collapsed');
          this.renderRightPanel();
        }
        this.updateMobileNav();
        if (was !== this.mobile && this.drawings) this.renderFavBar();
        this.updateMobileBar();
        setTimeout(() => this.positionPaneLegends(), 60);
      };
      mq.addEventListener ? mq.addEventListener('change', apply) : mq.addListener(apply);
      apply();
      $$('#mobile-nav button').forEach((b) => (b.onclick = () => this.setMobileTab(b.dataset.tab)));
      this.bindMobileChartBar();
      $('#btn-draw-toggle').onclick = () => {
        this.state.mDrawOpen = !this.state.mDrawOpen;
        $('#app').classList.toggle('draw-open', this.state.mDrawOpen);
        if (!this.state.mDrawOpen) { closeMenus(); this.setTool('cursor'); }
        this.saveState();
      };
      $('#btn-m-undo').onclick = () => this.drawings.undo();
      $('#btn-more').onclick = (e) => openMenu(e.currentTarget, [
        { label: 'Compare symbol', icon: 'plus-circle', onClick: () => this.openSymbolSearch({ mode: 'compare' }) },
        { label: 'Indicator templates', icon: 'indicators', onClick: () => this.openTemplatesMenu($('#btn-more')) },
        { label: 'Bar replay', icon: 'replay', onClick: () => (this.replay.active || this.replay.selecting ? this.exitReplay() : this.enterReplaySelect()) },
        { label: 'Redo', icon: 'redo', onClick: () => this.drawings.redo() },
        { sep: true },
        { label: 'Object tree', icon: 'layers', onClick: () => { this.state.rightPanel = 'objects'; this.state.bottomOpen = false; this.toggleRight(true); } },
        { label: 'Notifications', icon: 'bell', onClick: () => { this.state.rightPanel = 'notifications'; this.state.bottomOpen = false; this.toggleRight(true); } },
        { label: 'Take snapshot', icon: 'camera', onClick: () => this.snapshot('download') },
        { label: 'Save layout', icon: 'watchlist', onClick: () => this.saveLayout() },
        { sep: true },
        { label: this.state.theme === 'dark' ? 'Light theme' : 'Dark theme', icon: this.state.theme === 'dark' ? 'sun' : 'moon', onClick: () => $('#btn-theme').click() },
        { label: 'Chart settings', icon: 'gear', onClick: () => this.openSettings() },
        { label: 'Fullscreen', icon: 'fullscreen', onClick: () => $('#btn-fullscreen').click() },
        { label: 'About tradingdesk', icon: 'flag', onClick: () => this.openAbout() },
      ], { align: 'right' });
    },

    setMobileTab(tab) {
      if (tab === 'menu') { this.openMobileMenu(); return; }
      if (tab === 'chart') { this.state.rightOpen = false; this.state.bottomOpen = false; }
      else if (tab === 'trade') { this.state.rightOpen = false; this.state.bottomOpen = true; }
      else { this.state.rightPanel = tab; this.state.rightOpen = true; this.state.bottomOpen = false; }
      closeMenus();
      $('#bottom-panel').classList.toggle('collapsed', !this.state.bottomOpen);
      this.renderRightPanel();
      this.renderBottomPanel();
      this.updateMobileNav();
      this.saveState();
    },

    updateMobileNav() {
      this.updateAlertBadge();
      const nav = $('#mobile-nav');
      if (!nav) return;
      const active = this.state.bottomOpen ? 'trade' : this.state.rightOpen ? (['watchlist', 'hotlist'].includes(this.state.rightPanel) ? this.state.rightPanel : 'menu') : 'chart';
      $$('button', nav).forEach((b) => b.classList.toggle('active', b.dataset.tab === active));
    },

    // symbols the symbol wheel cycles through: the watchlist (or the default list)
    wheelSymbols() {
      const w = this.state.watchlist.filter((x) => typeof x === 'string');
      return w.length ? w : DEFAULT_STATE.watchlist.filter((x) => typeof x === 'string');
    },
    updateMobileBar() {
      if (!$('#m-chartbar')) return;
      const sym = this.state.symbol, m = this.meta(sym), q = this.quotes.get(sym);
      $('#m-code').textContent = shortCode(sym);
      const open = m.open && !(q && q.closed);
      $('#m-pill').classList.toggle('open', !!open);
      $('#m-pill').title = open ? 'Market open' : 'Market closed';
      $('#m-cur-txt').textContent = this.quoteCurrency(sym);
      const list = this.wheelSymbols(), i = list.indexOf(sym), n = list.length;
      const sw = $('#m-sym-wheel');
      sw.querySelector('.w-cur').textContent = shortCode(sym);
      sw.querySelector('.w-prev').textContent = n ? shortCode(list[(i < 0 ? n - 1 : i - 1 + n) % n]) : '';
      sw.querySelector('.w-next').textContent = n ? shortCode(list[(i < 0 ? 0 : i + 1) % n]) : '';
      $('#m-iv-wheel .w-cur').textContent = this.iv().short === 'D' ? '1D' : this.iv().short;
      if (this.mobile) this.applyWatermark();
    },

    /* Smooth wheel picker: the list follows the finger continuously, keeps momentum on release,
       then eases onto the nearest item. A plain tap opens the full pairs / timeframe sheet. */
    makeWheel(el, { items, current, render, commit, tap }) {
      const pop = $('#m-wheel-pop'), IH = 30, PX = 26;  // item height in the list / finger pixels per item
      let st = null;
      const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
      const build = () => {
        pop.innerHTML = '<div class="fade t"></div><div class="lens"></div><div class="track"></div><div class="fade b"></div>';
        st.track = pop.querySelector('.track');
        st.rows = st.list.map((x) => { const r = h(`<div class="it">${render(x)}</div>`); st.track.appendChild(r); return r; });
        pop.classList.remove('hidden');
      };
      const paint = () => {
        const c = pop.clientHeight / 2 - IH / 2;
        st.track.style.transform = `translate3d(0, ${(c - st.pos * IH).toFixed(1)}px, 0)`;
        st.rows.forEach((r, i) => {
          const d = Math.abs(i - st.pos);
          if (d > 4) { r.style.opacity = 0; return; }
          r.style.opacity = Math.max(0.12, 1 - d * 0.3).toFixed(2);
          r.style.transform = `scale(${(1 - Math.min(d, 3) * 0.05).toFixed(3)})`;
          r.style.color = d < 0.5 ? '#fff' : 'rgba(255,255,255,.75)';
        });
        const idx = clamp(Math.round(st.pos), 0, st.list.length - 1);
        if (idx !== st.shown) { st.shown = idx; el.querySelector('.w-cur').textContent = render(st.list[idx], true); if (navigator.vibrate) navigator.vibrate(3); }
      };
      const finish = () => {
        const idx = clamp(Math.round(st.pos), 0, st.list.length - 1), pick = st.list[idx];
        setTimeout(() => pop.classList.add('hidden'), 220);
        const was = current(); st = null;
        if (pick !== was) commit(pick); else this.updateMobileBar();
      };
      const snap = () => {
        const from = st.pos, to = clamp(Math.round(st.pos), 0, st.list.length - 1), t0 = performance.now(), dur = 180;
        const step = (now) => {
          if (!st) return;
          const k = Math.min(1, (now - t0) / dur), e = 1 - Math.pow(1 - k, 3);
          st.pos = from + (to - from) * e; paint();
          if (k < 1) st.raf = requestAnimationFrame(step); else finish();
        };
        st.raf = requestAnimationFrame(step);
      };
      const glide = () => {
        let last = performance.now();
        const step = (now) => {
          if (!st) return;
          const dt = Math.min(40, now - last); last = now;
          st.pos += st.vel * dt;
          st.vel *= Math.pow(0.94, dt / 16);
          const n = st.list.length - 1;
          if (st.pos < -0.3 || st.pos > n + 0.3) { st.pos = clamp(st.pos, -0.3, n + 0.3); st.vel = 0; }
          paint();
          if (Math.abs(st.vel) > 0.0025) st.raf = requestAnimationFrame(step); else snap();
        };
        st.raf = requestAnimationFrame(step);
      };
      el.addEventListener('pointerdown', (e) => {
        if (st && st.raf) cancelAnimationFrame(st.raf);
        const list = items();
        st = { list, pos: Math.max(0, list.indexOf(current())), y: e.clientY, x0: e.clientX, t: performance.now(), vel: 0, moved: false, dist: 0, shown: null };
        el.setPointerCapture(e.pointerId);
      });
      el.addEventListener('pointermove', (e) => {
        if (!st || st.done) return;
        const dy = e.clientY - st.y, now = performance.now(), dt = Math.max(1, now - st.t);
        st.y = e.clientY; st.t = now; st.dist += Math.abs(dy);
        if (!st.moved && st.dist > 6 && st.list.length) { st.moved = true; build(); }
        if (!st.moved) return;
        const n = st.list.length - 1;
        let next = st.pos - dy / PX;
        if (next < 0 || next > n) next = st.pos - dy / PX / 3;          // rubber-band past the ends
        st.pos = clamp(next, -0.6, n + 0.6);
        st.vel = st.vel * 0.6 + (-dy / PX / dt) * 0.4;                   // items per ms, smoothed
        paint();
      });
      let tapOk = false;
      const up = () => {
        if (!st) return;
        // a tap is handled by the 'click' that follows, so the sheet doesn't catch that click itself
        if (!st.moved) { st = null; tapOk = true; return; }
        st.done = true;
        if (Math.abs(st.vel) > 0.004) glide(); else snap();
      };
      el.addEventListener('pointerup', up);
      el.addEventListener('click', () => { if (tapOk) { tapOk = false; tap(); } });
      el.addEventListener('pointercancel', () => { tapOk = false; if (st && st.moved) { st.done = true; snap(); } else st = null; });
      el.addEventListener('wheel', (e) => {
        e.preventDefault(); const list = items(); if (!list.length) return;
        const j = Math.max(0, list.indexOf(current()));
        commit(list[(j + (e.deltaY > 0 ? 1 : -1) + list.length) % list.length]);
      }, { passive: false });
    },

    bindMobileChartBar() {
      this.makeWheel($('#m-sym-wheel'), {
        items: () => this.wheelSymbols(),
        current: () => this.state.symbol,
        render: (sym, plain) => (plain ? shortCode(sym) : `${this.symIcon(sym, 20)}<span>${esc(shortCode(sym))}</span>`),
        commit: (sym) => this.loadSymbol(sym),
        tap: () => this.openPairsSheet(),
      });
      this.makeWheel($('#m-iv-wheel'), {
        items: () => this.favIntervals(),
        current: () => this.state.interval,
        render: (id) => (IVMAP[id].short === 'D' ? '1D' : IVMAP[id].short),
        commit: (id) => this.setInterval(id),
        tap: () => this.openTimeframeSheet(),
      });
      $('#m-title').onclick = () => { $('#m-title').classList.add('focus'); setTimeout(() => $('#m-title').classList.remove('focus'), 600); this.openSymbolSearch(); };
      $('#m-cur').onclick = () => this.openSymbolSheet();
      $('#m-draw').onclick = () => this.openDrawingsSheet();
      $('#m-trade').onclick = () => this.setMobileTab('trade');
      $('#m-alert').onclick = () => this.openAlertsSheet();
      $('#m-xh-add').onclick = () => {
        const price = this._xhPrice; if (price == null) return;
        $('#m-xh-add').classList.add('hidden');
        openMenu($('#m-xh-add'), [
          { title: this.formatPrice(price) },
          { label: `Add alert at ${this.formatPrice(price)}`, icon: 'alarm', onClick: () => this.openAlertDialog(price) },
          { label: 'Draw horizontal line here', icon: 'hline', onClick: () => { const dr = this.drawings; dr.snapshot(); const d = dr.newDrawing('hline', { t: this.displayBars.length ? this.displayBars[this.displayBars.length - 1].time : 0, p: price }); this.currentDrawings().push(d); dr.selectedId = d.id; dr.commit(); this.onSelectDrawing(d); } },
        ]);
      };
      $('#m-chart-more').onclick = () => this.openHubSheet();
      $('#m-undo').onclick = () => this.drawings.undo();
      $('#m-redo').onclick = () => this.drawings.redo();
      $('#m-full').onclick = () => $('#btn-fullscreen').click();
      $('#m-share').onclick = async () => {
        const url = location.href;
        try { if (navigator.share) await navigator.share({ title: `${shortCode(this.state.symbol)} · tradingdesk`, url }); else { await navigator.clipboard.writeText(url); toast('Chart link copied'); } } catch { /* cancelled */ }
      };
    },

    /* ---------- TradingView-style bottom sheets ---------- */
    openSheet(build) {
      closeMenus();
      $$('.tv-sheet, .tv-sheet-back').forEach((x) => x.remove());
      const back = h('<div class="tv-sheet-back"></div>'), sheet = h('<div class="tv-sheet"><div class="grab"></div></div>');
      const close = () => { back.remove(); sheet.remove(); document.removeEventListener('keydown', onKey, true); };
      const onKey = (e) => { if (e.key === 'Escape') { e.stopPropagation(); close(); } };
      document.addEventListener('keydown', onKey, true);
      const openedAt = performance.now();
      back.onclick = () => { if (performance.now() - openedAt > 350) close(); };
      // drag the grabber down to dismiss
      const grab = sheet.querySelector('.grab'); let gy = null;
      grab.onpointerdown = (e) => { gy = e.clientY; grab.setPointerCapture(e.pointerId); };
      grab.onpointermove = (e) => { if (gy != null) sheet.style.transform = `translateY(${Math.max(0, e.clientY - gy)}px)`; };
      grab.onpointerup = (e) => { if (gy != null && e.clientY - gy > 80) close(); else sheet.style.transform = ''; gy = null; };
      build(sheet, close);
      TD.hydrateIcons(sheet);
      $('#overlay-root').append(back, sheet);
      return { sheet, close };
    },
    tile(icon, label, onClick, cls = '') {
      const t = h(`<button class="tile ${cls}"><span data-i="${icon}"></span><span>${esc(label)}</span></button>`);
      t.onclick = onClick;
      return t;
    },

    openPairsSheet() {
      let tab = this.state.mPairsTab || 'watchlist';
      this.openSheet((sheet, close) => {
        sheet.appendChild(h('<h2>Symbols</h2>'));
        const search = h('<div class="search fake"><span data-i="search-sm"></span><input placeholder="Search all markets" readonly /></div>');
        search.onclick = () => { close(); this.openSymbolSearch(); };
        const tabs = h('<div class="tabs"></div>'), body = h('<div class="scroll pair-list"></div>');
        sheet.append(search, tabs, body);
        const row = (sym) => {
          const m = this.meta(sym), q = this.quotes.get(sym) || {}, d = this.decimals(sym);
          const ch = q.prevClose != null && q.last != null ? q.last - q.prevClose : null;
          const r = h(`<div class="mwl-row ${sym === this.state.symbol ? 'cur' : ''}"><span class="ic">${this.symIcon(sym, 34)}</span>
            <div class="mid"><b>${esc(shortCode(sym))}</b><small>${esc(m.name)}${m.source === 'binance' ? ' · Binance' : ''}</small></div>
            <div class="rt"><b>${q.last != null ? fmtNum(q.last, d) : '—'}</b><small class="${cls(ch)}">${ch == null ? '' : `${fmtSigned(ch, d)} ${fmtPct((ch / q.prevClose) * 100)}`}</small></div></div>`);
          r.onclick = () => { close(); this.loadSymbol(sym); };
          return r;
        };
        const draw = () => {
          tabs.innerHTML = '';
          [['watchlist', 'Watchlist'], ['recent', 'Recent']].forEach(([id, name]) => { const b = h(`<button class="${id === tab ? 'on' : ''}">${name}</button>`); b.onclick = () => { tab = id; this.state.mPairsTab = id; draw(); }; tabs.appendChild(b); });
          const add = h('<button>+ Add symbol</button>'); add.onclick = () => { close(); this.openSymbolSearch({ mode: 'watch' }); }; tabs.appendChild(add);
          body.innerHTML = '';
          if (tab === 'recent') {
            const rec = (this.state.recentSyms || []).filter((x) => x);
            rec.forEach((sym) => body.appendChild(row(sym)));
            if (!rec.length) body.appendChild(h('<div class="empty" style="padding:16px 4px">No recent symbols yet.</div>'));
          } else {
            let collapsed = false;
            this.state.watchlist.forEach((it) => {
              if (typeof it === 'object') { collapsed = !!it.collapsed; body.appendChild(h(`<div class="sec" style="font-size:13px;margin:14px 4px 4px">${esc(it.section)}</div>`)); return; }
              if (!collapsed) body.appendChild(row(it));
            });
          }
          TD.hydrateIcons(sheet);
          const cur = body.querySelector('.cur'); if (cur) cur.scrollIntoView({ block: 'center' });
        };
        draw();
      });
    },

    openTimeframeSheet() {
      this.openSheet((sheet, close) => {
        sheet.appendChild(h('<h2>Timeframe</h2>'));
        const body = h('<div class="scroll"></div>');
        sheet.appendChild(body);
        const draw = () => {
          body.innerHTML = '';
          const favs = this.favIntervals();
          body.appendChild(h('<div class="sec" style="margin-top:0">Favorites</div>'));
          const fr = h('<div class="fav-row"></div>');
          favs.forEach((id) => { const b = h(`<button class="${id === this.state.interval ? 'on' : ''}">${esc(IVMAP[id].short === 'D' ? '1D' : IVMAP[id].short)}</button>`); b.onclick = () => { close(); this.setInterval(id); }; fr.appendChild(b); });
          if (!favs.length) fr.appendChild(h('<span class="empty">Tap ☆ on a timeframe below to add it.</span>'));
          body.appendChild(fr);
          let g = null, grid = null;
          for (const iv of INTERVALS) {
            if (iv.group !== g) { g = iv.group; body.appendChild(h(`<div class="sec">${esc(g)}</div>`)); grid = h('<div class="grid tf"></div>'); body.appendChild(grid); }
            const fav = this.state.favIntervals.includes(iv.id);
            const t = h(`<button class="tile ${iv.id === this.state.interval ? 'on' : ''}"><span>${esc(iv.short === 'D' ? '1D' : iv.short)}</span><span class="fav" style="color:${fav ? '#ffb300' : '#6d6d6d'}"><span data-i="${fav ? 'star-on' : 'star-off'}"></span></span></button>`);
            t.onclick = (e) => {
              if (e.target.closest('.fav')) { e.stopPropagation(); this.toggleFavInterval(iv.id); draw(); return; }
              close(); this.setInterval(iv.id);
            };
            grid.appendChild(t);
          }
          body.appendChild(h('<div class="hint">★ favorites are what the timeframe wheel scrolls through.</div>'));
          TD.hydrateIcons(body);
        };
        draw();
      });
    },

    openDrawingsSheet() {
      const names = { lines: 'Trend tools', fib: 'Gann and Fib', patterns: 'Patterns', forecast: 'Forecasting', shapes: 'Geometric shapes', annotation: 'Annotation' };
      const tabs = [
        { id: 'fav', name: 'Favorites', items: () => this.state.favTools.filter((x) => TD.TOOLS[x]) },
        { id: 'tools', name: 'Tools', items: () => ['cross', 'dot', 'arrowcur', 'demo', 'eraser', 'measure', 'zoom'] },
        ...TD.TOOL_GROUPS.filter((g) => names[g.id]).map((g) => ({ id: g.id, name: names[g.id], items: () => g.sections.flatMap((x) => x.items) })),
        { id: 'visuals', name: 'Visuals', emoji: true },
      ];
      let cur = this.state.mDrawTab || 'fav';
      if (!tabs.find((t) => t.id === cur)) cur = 'fav';
      this.openSheet((sheet, close) => {
        sheet.appendChild(h('<h2>Drawings</h2>'));
        const search = h('<label class="search"><span data-i="search-sm"></span><input placeholder="Search" /></label>');
        const tabBar = h('<div class="tabs"></div>'), body = h('<div class="scroll"></div>');
        sheet.append(search, tabBar, body);
        const input = search.querySelector('input');
        const pick = (id) => { close(); this.setTool(id); };
        const toolTile = (id) => {
          const t = TD.TOOLS[id], fav = this.state.favTools.includes(id);
          const active = ['cross', 'dot', 'arrowcur', 'demo'].includes(id) ? this.drawings.tool === 'cursor' && this.cursorToolId(this.cursorMode) === id : this.drawings.tool === id;
          const el = this.tile(id, t.name, () => { if (!el._long) pick(id); }, active ? 'on' : '');
          if (fav && t.kind !== 'cursor') el.appendChild(h('<span class="fav"><span data-i="star-on"></span></span>'));
          // long-press adds / removes a favourite (shown in the floating strip)
          let timer;
          el.addEventListener('pointerdown', () => { el._long = false; timer = setTimeout(() => { if (t.kind === 'cursor' || t.kind === 'temp') return; el._long = true; if (navigator.vibrate) navigator.vibrate(15); this.toggleFavorite(id); toast(this.state.favTools.includes(id) ? `★ ${t.name} added to favorites` : `${t.name} removed from favorites`, '', 1500); draw(); }, 500); });
          ['pointerup', 'pointerleave', 'pointercancel'].forEach((ev) => el.addEventListener(ev, () => clearTimeout(timer)));
          return el;
        };
        const draw = () => {
          tabBar.innerHTML = '';
          const q = input.value.trim().toLowerCase();
          tabs.forEach((tb) => { const b = h(`<button class="${tb.id === cur && !q ? 'on' : ''}">${esc(tb.name)}</button>`); b.onclick = () => { cur = tb.id; this.state.mDrawTab = cur; input.value = ''; draw(); }; tabBar.appendChild(b); });
          body.innerHTML = '';
          const grid = h('<div class="grid"></div>');
          if (q) {
            Object.entries(TD.TOOLS).filter(([, t]) => t.name.toLowerCase().includes(q)).forEach(([id]) => grid.appendChild(toolTile(id)));
            body.appendChild(grid.children.length ? grid : h('<div class="empty">No drawing tools found</div>'));
          } else {
            const tb = tabs.find((x) => x.id === cur);
            if (tb.emoji) {
              for (const [setName, list] of Object.entries(TD.EMOJI_SETS)) {
                body.appendChild(h(`<div class="sec">${esc(setName)}</div>`));
                const g = h('<div class="grid" style="grid-template-columns:repeat(6,1fr)"></div>');
                list.forEach((em) => { const b = h(`<button class="tile" style="min-height:52px;font-size:26px">${em}</button>`); b.onclick = () => { this.drawings.emoji = em; this.state.lastEmoji = em; close(); this.setTool('emoji'); }; g.appendChild(b); });
                body.appendChild(g);
              }
            } else {
              const ids = tb.items();
              ids.forEach((id) => grid.appendChild(toolTile(id)));
              if (!ids.length) body.appendChild(h('<div class="empty" style="padding:8px 4px 14px">No favorites yet — long-press any tool to add it here.</div>'));
              body.appendChild(grid);
              if (tb.id === 'tools' || tb.id === 'fav') {
                const d = this.drawings, tg = h('<div class="toggles"></div>');
                const add = (icon, label, on, fn) => { const b = h(`<button class="${on ? 'on' : ''}"><span data-i="${icon}"></span>${esc(label)}</button>`); b.onclick = () => { fn(); draw(); TD.hydrateIcons(sheet); }; tg.appendChild(b); };
                add(d.magnet === 'strong' ? 'magnet-strong' : 'magnet-weak', `Magnet: ${d.magnet}`, d.magnet !== 'off', () => this.setMagnet(d.magnet === 'off' ? 'weak' : d.magnet === 'weak' ? 'strong' : 'off'));
                add('stay', 'Stay in drawing mode', d.stayInDrawing, () => { d.stayInDrawing = !d.stayInDrawing; this.state.drawFlags.stay = d.stayInDrawing; this.saveState(); });
                add(d.locked ? 'lock' : 'unlock', 'Lock all', d.locked, () => { d.locked = !d.locked; this.state.drawFlags.lock = d.locked; this.saveState(); });
                add('eye-off', 'Hide all', d.hidden, () => this.setHidden('drawings'));
                add('star', 'Favorites toolbar', this.state.mFavBar.show, () => { this.state.mFavBar.show = !this.state.mFavBar.show; this.renderFavBar(); this.saveState(); });
                add('trash', `Remove ${this.currentDrawings().length} drawings`, false, () => { if (this.currentDrawings().length && confirm('Remove all drawings on this chart?')) d.removeAll(); });
                body.appendChild(tg);
              }
            }
          }
          TD.hydrateIcons(sheet);
        };
        input.oninput = draw;
        draw();
      });
    },

    openHubSheet() {
      this.openSheet((sheet, close) => {
        sheet.appendChild(h('<h2>Analysis hub</h2>'));
        const body = h('<div class="scroll"></div>');
        sheet.appendChild(body);
        const go = (fn) => () => { close(); fn(); };
        const grid = (cls, tiles) => { const g = h(`<div class="grid ${cls}"></div>`); tiles.forEach((t) => g.appendChild(t)); body.appendChild(g); return g; };
        grid('', [
          this.tile('hub-layout', 'Layout setup', go(() => this.openSettings()), 'outline'),
          this.tile('hub-manage', 'Manage layouts', go(() => openMenu($('#m-chart-more'), [{ label: 'Rename layout…', icon: 'edit', onClick: () => { const n = prompt('Layout name', this.state.layoutName); if (n) { this.state.layoutName = n.slice(0, 40); this.saveState(); } } }, { label: 'Export layout (JSON)', icon: 'external', onClick: () => this.exportLayout() }, { label: 'Import layout (JSON)…', icon: 'plus', onClick: () => this.importLayout() }])), 'outline'),
          this.tile('hub-settings', 'Chart settings', go(() => this.openSettings()), 'outline'),
          this.tile('hub-new', 'New', go(() => { if (confirm('Start a clean chart? This removes the drawings and indicators on this chart.')) { this.drawings.removeAll(); this.state.indicators = []; this.rebuildIndicators(); this.saveState(); } }), 'outline'),
          this.tile('hub-save', 'Save', go(() => this.saveLayout()), 'outline'),
          this.tile('hub-open', 'Open', go(() => this.importLayout()), 'outline'),
        ]);
        body.appendChild(h('<div class="divider"></div>'));
        grid('', [this.tile('broker', 'Trade with your broker (paper trading)', go(() => this.setMobileTab('trade')), 'wide')]);
        body.appendChild(h('<div class="sec">Tools</div>'));
        grid('two', [
          this.tile('hub-indicators', 'Indicators', go(() => this.openIndicators())),
          this.tile('plus-circle', 'Compare', go(() => this.openSymbolSearch({ mode: 'compare' }))),
          this.tile('alarm', 'Alerts', go(() => { this.state.rightPanel = 'alerts'; this.state.bottomOpen = false; this.toggleRight(true); })),
          this.tile('hub-replay', this.replay.active || this.replay.selecting ? 'Exit Bar Replay' : 'Bar Replay', go(() => (this.replay.active || this.replay.selecting ? this.exitReplay() : this.enterReplaySelect()))),
        ]).style.marginBottom = '8px';
        grid('', [
          this.tile('hub-templates', 'Indicator templates', go(() => this.openTemplatesMenu($('#m-chart-more')))),
          this.tile('ct-' + this.state.chartType, 'Chart type', go(() => openMenu($('#m-chart-more'), CHART_TYPES.map((t) => (t.sep ? { sep: true } : { label: t.name, icon: 'ct-' + t.id, active: this.state.chartType === t.id, onClick: () => this.setChartType(t.id) }))))),
          this.tile('layers', 'Object Tree', go(() => { this.state.rightPanel = 'objects'; this.state.bottomOpen = false; this.toggleRight(true); })),
        ]);
        body.appendChild(h('<div class="sec">Info</div>'));
        grid('two', [
          this.tile('info', 'Symbol details', go(() => this.openSymbolSheet())),
          this.tile('gauge', 'Hotlists', go(() => this.setMobileTab('hotlist'))),
          this.tile('calendar-goto', 'Go to date', go(() => this.openGoTo())),
          this.tile('camera', 'Snapshot', go(() => this.snapshot('download'))),
        ]);
        body.appendChild(h('<div class="sec">More</div>'));
        grid('two', [
          this.tile('bulb', 'Install app', go(() => this.installApp())),
          this.tile('hub-pine', this.state.theme === 'dark' ? 'Light theme' : 'Dark theme', go(() => $('#btn-theme').click())),
        ]);
        const foot = h('<button class="foot"><span data-i="help"></span>Help Center</button>');
        foot.onclick = go(() => this.openHelp());
        body.appendChild(foot);
      });
    },

    openSymbolSheet() {
      this.openSheet((sheet) => {
        const d = this.renderDetails();
        d.style.cssText = 'border-top:0;max-height:none;overflow:auto;padding:0 16px 20px;--bg:#1f1f1f;--text:#f0f0f0;--text2:#9e9e9e;--muted:#7a7a7a;--tag-bg:#2d2d2d;--border:#3a3a3a;color:#f0f0f0';
        sheet.appendChild(d);
      });
    },

    openMobileMenu() {
      const anchor = $('#mobile-nav [data-tab=menu]');
      $('#m-menu-badge').classList.add('hidden');
      const goPanel = (p) => { this.state.rightPanel = p; this.state.rightOpen = true; this.state.bottomOpen = false; $('#bottom-panel').classList.add('collapsed'); this.renderRightPanel(); this.updateMobileNav(); this.saveState(); };
      const items = [
        { el: h(`<div style="display:flex;align-items:center;gap:8px;padding:8px 16px 10px;font-size:18px;font-weight:700"><span data-i="logo" style="color:var(--text)"></span>tradingdesk</div>`) },
        { label: 'Alerts', icon: 'alarm', onClick: () => goPanel('alerts') },
        { label: 'Notifications', icon: 'bell', onClick: () => goPanel('notifications') },
        { label: 'Object tree', icon: 'layers', onClick: () => goPanel('objects') },
        { label: 'Paper trading', icon: 'trade', onClick: () => this.setMobileTab('trade') },
        { sep: true },
        { label: this.state.theme === 'dark' ? 'Light theme' : 'Dark theme', icon: this.state.theme === 'dark' ? 'sun' : 'moon', onClick: () => $('#btn-theme').click() },
        { label: 'Chart settings', icon: 'gear', onClick: () => this.openSettings() },
        { label: 'Save layout', icon: 'watchlist', onClick: () => this.saveLayout() },
        { label: 'Export / import layout', icon: 'external', onClick: () => openMenu(anchor, [{ label: 'Export layout (JSON)', icon: 'external', onClick: () => this.exportLayout() }, { label: 'Import layout (JSON)…', icon: 'plus', onClick: () => this.importLayout() }]) },
      ];
      if (this.installPrompt || this.isIOS()) items.push({ label: 'Install app', icon: 'plus-circle', onClick: () => this.installApp() });
      items.push({ label: 'Fullscreen', icon: 'fullscreen', onClick: () => $('#btn-fullscreen').click() }, { label: 'About tradingdesk', icon: 'flag', onClick: () => this.openAbout() });
      openMenu(anchor, items, { align: 'right' });
    },

    // on mobile, picking a symbol from a list jumps back to the chart (like the TradingView app)
    pickSymbol(sym) {
      this.loadSymbol(sym);
      if (this.mobile) this.setMobileTab('chart');
    },

    /* ---------- right panel ---------- */
    bindRightIcons() {
      $$('#righticons [data-panel]').forEach((b) => (b.onclick = () => {
        if (this.state.rightPanel === b.dataset.panel && this.state.rightOpen) this.toggleRight(false);
        else { this.state.rightPanel = b.dataset.panel; this.toggleRight(true); }
      }));
      $('#righticons [data-action=trade]').onclick = () => this.toggleBottom();
      $('#righticons [data-action=help]').onclick = () => this.openHelp();
    },

    toggleRight(open) {
      this.state.rightOpen = open == null ? !this.state.rightOpen : open;
      this.renderRightPanel();
      this.saveState();
    },

    toggleBottom(open) {
      this.state.bottomOpen = open == null ? !this.state.bottomOpen : open;
      $('#bottom-panel').classList.toggle('collapsed', !this.state.bottomOpen);
      if (this.mobile && this.state.bottomOpen) this.state.rightOpen = false, this.renderRightPanel();
      this.renderBottomPanel();
      this.updateMobileNav();
      this.saveState();
      setTimeout(() => this.positionPaneLegends(), 50);
    },

    renderRightPanel() {
      const rp = $('#rightpanel');
      rp.classList.toggle('closed', !this.state.rightOpen);
      $$('#righticons [data-panel]').forEach((b) => b.classList.toggle('active', this.state.rightOpen && b.dataset.panel === this.state.rightPanel));
      this.updateMobileNav();
      if (!this.state.rightOpen) return;
      rp.innerHTML = '';
      this.watchCells = new Map();
      const p = this.state.rightPanel;
      if (p === 'watchlist') this.renderWatchlist(rp);
      else if (p === 'alerts') this.renderAlertsPanel(rp);
      else if (p === 'objects') this.renderObjectsPanel(rp);
      else if (p === 'hotlist') this.renderHotlist(rp);
      else if (p === 'notifications') this.renderNotifications(rp);
      TD.hydrateIcons(rp);
    },

    renderWatchlist(rp) {
      if (this.mobile) return this.renderMobileWatchlist(rp);
      const wl = h(`<div class="wl">
        <div class="rp-head"><h3>Watchlist <span data-i="chev-down" style="width:20px"></span></h3><div class="spacer"></div>
          <button class="tb-btn icon" data-a="add" title="Add symbol"><span data-i="plus"></span></button>
          <button class="tb-btn icon" data-a="adv" title="Advanced view"><span data-i="expand"></span></button>
          <button class="tb-btn icon" data-a="more" title="More"><span data-i="dots"></span></button></div>
        <div class="wl-cols"><span>Symbol</span><span>Last</span><span>Chg</span><span>Chg%</span></div>
        <div class="wl-list"></div></div>`);
      wl.querySelector('[data-a=add]').onclick = () => this.openSymbolSearch({ mode: 'watch' });
      wl.querySelector('[data-a=adv]').onclick = () => { this.state.rightPanel = 'hotlist'; this.renderRightPanel(); };
      wl.querySelector('[data-a=more]').onclick = (e) => openMenu(e.currentTarget, [
        { label: 'Add section', icon: 'plus', onClick: () => { const n = prompt('Section name'); if (n) { this.state.watchlist.push({ section: n.slice(0, 30) }); this.saveState(); this.renderRightPanel(); } } },
        { label: 'Sort by change %', icon: 'indicators', onClick: () => this.sortWatchlist('pct') },
        { label: 'Sort by symbol', icon: 'watchlist', onClick: () => this.sortWatchlist('sym') },
        { sep: true },
        { label: 'Reset to default list', icon: 'replay', onClick: () => { this.state.watchlist = JSON.parse(JSON.stringify(DEFAULT_STATE.watchlist)); this.saveState(); this.renderRightPanel(); this.syncTickSubs(); } },
        { label: 'Clear list', icon: 'trash', onClick: () => { if (confirm('Clear the watchlist?')) { this.state.watchlist = []; this.saveState(); this.renderRightPanel(); this.syncTickSubs(); } } },
      ], { align: 'right' });
      const list = wl.querySelector('.wl-list');
      let collapsed = false;
      this.state.watchlist.forEach((item, idx) => {
        if (typeof item === 'object') {
          collapsed = !!item.collapsed;
          const sec = h(`<div class="wl-sec ${collapsed ? 'collapsed' : ''}"><span data-i="chev-down"></span>${esc(item.section)}<span class="acts"><button title="Remove section" class="tb-btn icon" style="height:22px;min-width:22px"><span data-i="close-sm"></span></button></span></div>`);
          sec.onclick = (e) => {
            if (e.target.closest('button')) { this.state.watchlist.splice(idx, 1); this.saveState(); this.renderRightPanel(); return; }
            item.collapsed = !item.collapsed; this.saveState(); this.renderRightPanel();
          };
          list.appendChild(sec);
          return;
        }
        if (collapsed) return;
        const sym = item, m = this.meta(sym);
        const row = h(`<div class="wl-row ${sym === this.state.symbol ? 'sel' : ''}" title="${esc(m.name)}">
          <span class="s">${this.symIcon(sym, 18)}<span class="n">${esc(shortCode(sym))}</span><i class="mk ${m.open ? 'open' : ''}"></i></span>
          <span class="l">—</span><span class="c">—</span><span class="p">—</span>
          <button class="rm" title="Remove from watchlist"><span data-i="close-sm"></span></button></div>`);
        row.onclick = (e) => {
          if (e.target.closest('.rm')) { this.state.watchlist.splice(idx, 1); this.saveState(); this.renderRightPanel(); this.syncTickSubs(); return; }
          this.pickSymbol(sym);
        };
        list.appendChild(row);
        this.watchCells.set(sym, { row, l: row.querySelector('.l'), c: row.querySelector('.c'), p: row.querySelector('.p') });
        const q = this.quotes.get(sym);
        if (q) this.updateWatchRow(sym, q, null);
      });
      if (!this.state.watchlist.length) list.appendChild(h('<div class="empty">Your watchlist is empty.<br/>Click + to add symbols.</div>'));
      rp.appendChild(wl);
      rp.appendChild(this.renderDetails());
    },

    // TradingView app watchlist: big icon, bold symbol + description, price + coloured change
    renderMobileWatchlist(rp) {
      const box = h(`<div style="display:flex;flex-direction:column;flex:1;min-height:0">
        <div class="mwl-top"><button data-a="menu" title="Menu"><span data-i="menu"></span></button><span class="ttl">Watchlist</span><button class="addl" data-a="add">+ Add symbol</button><div class="spacer"></div><button data-a="search" title="Search"><span data-i="search-sm"></span></button></div>
        <div class="panel-list"></div></div>`);
      box.querySelector('[data-a=menu]').onclick = () => openMenu(box.querySelector('[data-a=menu]'), [
        { label: 'Add section', icon: 'plus', onClick: () => { const n = prompt('Section name'); if (n) { this.state.watchlist.push({ section: n.slice(0, 30) }); this.saveState(); this.renderRightPanel(); } } },
        { label: 'Sort by change %', icon: 'indicators', onClick: () => this.sortWatchlist('pct') },
        { label: 'Sort by symbol', icon: 'watchlist', onClick: () => this.sortWatchlist('sym') },
        { label: 'Reset to default list', icon: 'replay', onClick: () => { this.state.watchlist = JSON.parse(JSON.stringify(DEFAULT_STATE.watchlist)); this.saveState(); this.renderRightPanel(); this.syncTickSubs(); } },
      ]);
      box.querySelector('[data-a=add]').onclick = () => this.openSymbolSearch({ mode: 'watch' });
      box.querySelector('[data-a=search]').onclick = () => this.openSymbolSearch();
      const list = box.querySelector('.panel-list');
      let collapsed = false;
      this.state.watchlist.forEach((item, idx) => {
        if (typeof item === 'object') {
          collapsed = !!item.collapsed;
          const sec = h(`<div class="mwl-sec ${collapsed ? 'collapsed' : ''}"><span data-i="chev-down"></span>${esc(item.section)}</div>`);
          sec.onclick = () => { item.collapsed = !item.collapsed; this.saveState(); this.renderRightPanel(); };
          list.appendChild(sec);
          return;
        }
        if (collapsed) return;
        const sym = item, m = this.meta(sym);
        const row = h(`<div class="mwl-row"><span class="ic">${this.symIcon(sym, 36)}</span>
          <div class="mid"><b>${esc(shortCode(sym))}</b><small>${esc(m.name)}${m.source === 'binance' ? ' · Binance' : ''}</small></div>
          <div class="rt"><b class="l">—</b><small><span class="c">—</span> <span class="p">—</span></small></div></div>`);
        row.onclick = () => this.pickSymbol(sym);
        // long-press (context menu) to remove / reorder
        row.addEventListener('contextmenu', (e) => {
          e.preventDefault();
          openMenu(row, [
            { title: shortCode(sym) },
            { label: 'Move to top', icon: 'chev-up', onClick: () => { this.state.watchlist.splice(idx, 1); this.state.watchlist.splice(this.state.watchlist.findIndex((x) => typeof x === 'string'), 0, sym); this.saveState(); this.renderRightPanel(); } },
            { label: 'Remove from watchlist', icon: 'trash', onClick: () => { this.state.watchlist.splice(idx, 1); this.saveState(); this.renderRightPanel(); this.syncTickSubs(); } },
          ]);
        });
        list.appendChild(row);
        this.watchCells.set(sym, { row, l: row.querySelector('.l'), c: row.querySelector('.c'), p: row.querySelector('.p') });
        const q = this.quotes.get(sym);
        if (q) this.updateWatchRow(sym, q, null);
      });
      if (!this.state.watchlist.length) list.appendChild(h('<div class="empty">Your watchlist is empty. Tap “+ Add symbol”.</div>'));
      rp.appendChild(box);
    },

    sortWatchlist(by) {
      const syms = this.state.watchlist.filter((w) => typeof w === 'string');
      const pct = (s) => { const q = this.quotes.get(s); return q && q.prevClose ? (q.last - q.prevClose) / q.prevClose : -Infinity; };
      syms.sort(by === 'pct' ? (a, b) => pct(b) - pct(a) : (a, b) => shortCode(a).localeCompare(shortCode(b)));
      this.state.watchlist = syms;
      this.saveState(); this.renderRightPanel();
    },

    addToWatchlist(sym) {
      if (this.state.watchlist.includes(sym)) { toast(`${shortCode(sym)} is already in the watchlist`); return; }
      this.state.watchlist.push(sym);
      this.saveState(); this.syncTickSubs();
      if (this.state.rightPanel !== 'watchlist') this.state.rightPanel = 'watchlist';
      this.toggleRight(true);
    },

    updateWatchRow(sym, q, prevPrice) {
      const c = this.watchCells && this.watchCells.get(sym);
      if (!c || q.last == null) return;
      const d = this.decimals(sym);
      const ch = q.prevClose != null ? q.last - q.prevClose : null;
      const pct = ch != null && q.prevClose ? (ch / q.prevClose) * 100 : null;
      c.l.textContent = fmtNum(q.last, d);
      c.c.textContent = ch == null ? '—' : fmtSigned(ch, d);
      c.p.textContent = fmtPct(pct);
      c.c.className = 'c ' + cls(ch); c.p.className = 'p ' + cls(ch);
      if (prevPrice != null && prevPrice !== q.last) {
        const k = q.last > prevPrice ? 'flash-up' : 'flash-down';
        c.l.classList.remove('flash-up', 'flash-down'); void c.l.offsetWidth; c.l.classList.add(k);
      }
      const mk = c.row.querySelector('.mk');
      if (mk) mk.classList.toggle('open', !q.closed && this.meta(sym).open);
    },

    renderDetails() {
      const sym = this.state.symbol, m = this.meta(sym);
      const el = h(`<div class="details">
        <div class="dt-head"><span class="nm">${this.symIcon(sym, 24)}${esc(shortCode(sym))}</span>
          <button class="tb-btn icon" data-a="alert" title="Add alert"><span data-i="alarm"></span></button>
          <button class="tb-btn icon" data-a="more" title="More"><span data-i="dots"></span></button></div>
        <div class="dt-sub"><a href="#" data-a="search">${esc(m.name)}</a> · <span>${esc(this.exch(sym))}</span></div>
        <div class="dt-sub2">${esc(titleCase(m.market))}: ${esc(titleCase(m.submarket))}</div>
        <div class="dt-price"><span class="p" id="dt-p">—</span><span class="cur">${esc(this.quoteCurrency(sym))}</span><span class="ch" id="dt-ch"></span></div>
        <div class="dt-status" id="dt-status"></div>
        <div class="dt-upd" id="dt-upd"></div>
        <div class="dt-stats" id="dt-stats"></div>
        <div class="perf" id="dt-perf"></div>
        <div class="news-card"><span class="tag">Data</span> · <span style="color:var(--text2)">${esc(this.exch(sym))} public feed</span><p>${m.source === 'binance' ? `${esc(m.name)} spot prices stream live from Binance. Crypto trades 24/7.` : `${esc(m.name)} quotes stream in real time over WebSocket. Synthetic indices trade 24/7; forex, indices and commodities follow market hours.`}</p></div>
      </div>`);
      el.querySelector('[data-a=search]').onclick = (e) => { e.preventDefault(); this.openSymbolSearch(); };
      el.querySelector('[data-a=alert]').onclick = () => this.openAlertDialog();
      el.querySelector('[data-a=more]').onclick = (e) => openMenu(e.currentTarget, [
        { label: 'Add to watchlist', icon: 'plus', onClick: () => this.addToWatchlist(sym) },
        { label: 'Compare with…', icon: 'plus-circle', onClick: () => this.openSymbolSearch({ mode: 'compare' }) },
        { label: 'Buy (paper)', icon: 'trade', onClick: () => this.placeOrder('buy') },
        { label: 'Sell (paper)', icon: 'trade', onClick: () => this.placeOrder('sell') },
      ], { align: 'right' });
      setTimeout(() => { this.updateDetailsLive(); this.renderDailyStats(); }, 0);
      return el;
    },

    quoteCurrency(sym) {
      const m = this.meta(sym), code = shortCode(sym);
      if (m.source === 'binance') return m.quote || 'USDT';
      if ((m.market === 'forex' || m.market === 'commodities' || m.market === 'cryptocurrency') && code.length === 6) return code.slice(3);
      if (m.market === 'indices') return ({ GDAXI: 'EUR', FCHI: 'EUR', AEX: 'EUR', SX5E: 'EUR', FTSE: 'GBP', N225: 'JPY', HSI: 'HKD', AS51: 'AUD', SSMI: 'CHF' })[code] || 'USD';
      return 'USD';
    },

    updateDetailsLive() {
      const pEl = $('#dt-p');
      if (!pEl) return;
      const sym = this.state.symbol, q = this.quotes.get(sym) || {}, m = this.meta(sym), d = this.decimals(sym);
      if (q.last != null) {
        const s = fmtNum(q.last, d);
        pEl.innerHTML = d >= 3 && m.market === 'forex' ? `${s.slice(0, -1)}<sup style="font-size:.55em">${s.slice(-1)}</sup>` : s;
        const ch = q.prevClose != null ? q.last - q.prevClose : null;
        $('#dt-ch').innerHTML = ch == null ? '' : `<span class="${cls(ch)}">${fmtSigned(ch, d)} ${fmtPct((ch / q.prevClose) * 100)}</span>`;
      }
      const open = m.open && !q.closed;
      $('#dt-status').innerHTML = `<i class="${open ? 'open' : ''}"></i>${open ? 'Market open' : 'Market closed'}`;
      $('#dt-upd').textContent = q.epoch ? `Last update at ${new Date(q.epoch * 1000).toUTCString().replace(' GMT', ' UTC')}` : '';
    },

    async loadDailyStats(sym) {
      if (this.dailyCache.has(sym) && Date.now() - this.dailyCache.get(sym).at < 10 * 60 * 1000) { this.renderDailyStats(); return; }
      try {
        const bars = await this.src(sym).candles(sym, 86400, { count: 400 });
        this.dailyCache.set(sym, { at: Date.now(), bars });
        if (sym === this.state.symbol) this.renderDailyStats();
      } catch { /* ignore */ }
    },

    renderDailyStats() {
      const box = $('#dt-stats'), perf = $('#dt-perf');
      if (!box) return;
      const sym = this.state.symbol, c = this.dailyCache.get(sym), d = this.decimals(sym);
      if (!c || !c.bars.length) { box.innerHTML = '<div class="k" style="grid-column:1/-1">Loading key stats…</div>'; perf.innerHTML = ''; return; }
      const bars = c.bars, last = bars[bars.length - 1], prev = bars[bars.length - 2];
      const yr = bars.filter((b) => b.time >= last.time - 365 * 86400);
      const hi52 = Math.max(...yr.map((b) => b.high)), lo52 = Math.min(...yr.map((b) => b.low));
      const q = this.quotes.get(sym) || {};
      const price = q.last ?? last.close;
      const dayHi = Math.max(last.high, q.high ?? -Infinity), dayLo = Math.min(last.low, q.low ?? Infinity);
      const rangeBar = (lo, hi, label) => {
        const pos = hi > lo ? ((price - lo) / (hi - lo)) * 100 : 50;
        return `<div class="range-bar"><div class="k">${label}</div><div class="track"><div class="fill" style="left:0;width:${Math.max(0, Math.min(100, pos))}%"></div><div class="mark" style="left:${Math.max(0, Math.min(100, pos))}%"></div></div><div class="ends"><span>${fmtNum(lo, d)}</span><span>${fmtNum(hi, d)}</span></div></div>`;
      };
      box.innerHTML = `
        <div><div class="k">Open</div><div class="v">${fmtNum(last.open, d)}</div></div>
        <div class="r"><div class="k">Previous close</div><div class="v">${prev ? fmtNum(prev.close, d) : '—'}</div></div>
        ${rangeBar(dayLo, dayHi, "Day's range")}
        ${rangeBar(lo52, hi52, '52 week range')}`;
      const perfOf = (days) => {
        const t = last.time - days * 86400;
        const ref = bars.find((b) => b.time >= t);
        if (!ref || ref === last || bars[0].time > t + 3 * 86400) return null;
        return ((price - ref.close) / ref.close) * 100;
      };
      const ytdRef = bars.find((b) => b.time >= Date.UTC(new Date(last.time * 1000).getUTCFullYear(), 0, 1) / 1000);
      const items = [['1W', perfOf(7)], ['1M', perfOf(30)], ['3M', perfOf(91)], ['6M', perfOf(182)], ['YTD', ytdRef ? ((price - ytdRef.open) / ytdRef.open) * 100 : null], ['1Y', perfOf(364)]];
      perf.innerHTML = `<h4>Performance</h4><div class="perf-grid">${items.map(([k, v]) => `<div class="${v == null ? 'na' : v >= 0 ? 'pos' : 'neg'}">${fmtPct(v)}<small>${k}</small></div>`).join('')}</div>`;
    },

    renderAlertsPanel(rp) {
      const box = h(`<div style="display:flex;flex-direction:column;flex:1;min-height:0">
        <div class="rp-head"><h3>Alerts</h3><div class="spacer"></div><button class="tb-btn icon" data-a="add" title="Create alert"><span data-i="plus"></span></button></div>
        <div class="panel-list"></div></div>`);
      box.querySelector('[data-a=add]').onclick = () => this.openAlertDialog();
      const list = box.querySelector('.panel-list');
      if (!this.state.alerts.length) list.appendChild(h('<div class="empty">No alerts yet.<br/><br/><button class="mini-btn primary">Create alert</button></div>'));
      const b = list.querySelector('.mini-btn'); if (b) b.onclick = () => this.openAlertDialog();
      for (const a of this.state.alerts) {
        const it = h(`<div class="pl-item">${this.symIcon(a.symbol, 22)}<div class="main"><b>${esc(shortCode(a.symbol))} ${esc(this.condLabel(a.cond))} ${fmtNum(a.price, this.decimals(a.symbol))}</b><small>${esc(a.message || '')} · ${a.trigger === 'every' ? 'Every time' : 'Once'}</small></div>
          <span class="tag-pill ${a.active ? 'on' : 'off'}">${a.active ? 'Active' : a.firedAt ? 'Triggered' : 'Stopped'}</span>
          <span class="acts"><button data-a="tg" title="${a.active ? 'Stop' : 'Restart'}"><span data-i="${a.active ? 'pause' : 'play'}"></span></button><button data-a="rm" title="Delete"><span data-i="trash"></span></button></span></div>`);
        it.querySelector('[data-a=tg]').onclick = () => { a.active = !a.active; a.firedAt = a.active ? null : a.firedAt; this.saveState(); this.syncTickSubs(); this.renderRightPanel(); this.refreshPriceLines(); };
        it.querySelector('[data-a=rm]').onclick = () => { this.state.alerts = this.state.alerts.filter((x) => x !== a); this.saveState(); this.syncTickSubs(); this.renderRightPanel(); this.refreshPriceLines(); };
        it.querySelector('.main').onclick = () => this.pickSymbol(a.symbol);
        list.appendChild(it);
      }
      rp.appendChild(box);
    },

    renderObjectsPanel(rp) {
      const box = h(`<div style="display:flex;flex-direction:column;flex:1;min-height:0"><div class="rp-head"><h3>Object Tree</h3></div><div class="panel-list"></div></div>`);
      const list = box.querySelector('.panel-list');
      list.appendChild(h(`<div class="pl-group">${esc(shortCode(this.state.symbol))} · Main chart</div>`));
      for (const ind of this.state.indicators) {
        const def = DEFS[ind.type];
        const it = h(`<div class="pl-item"><span data-i="indicators"></span><div class="main"><b>${esc(def.name)}</b><small>${esc(Object.values(ind.params).join(', '))}</small></div><span class="acts"><button data-a="eye"><span data-i="${ind.visible === false ? 'eye-off' : 'eye'}"></span></button><button data-a="set"><span data-i="gear"></span></button><button data-a="rm"><span data-i="trash"></span></button></span></div>`);
        it.querySelector('[data-a=eye]').onclick = () => this.toggleIndicator(ind.id);
        it.querySelector('[data-a=set]').onclick = () => this.openIndicatorSettings(ind.id);
        it.querySelector('[data-a=rm]').onclick = () => this.removeIndicator(ind.id);
        list.appendChild(it);
      }
      const dr = this.currentDrawings();
      list.appendChild(h(`<div class="pl-group">Drawings (${dr.length})</div>`));
      for (const d of dr) {
        const it = h(`<div class="pl-item" style="${d.id === this.drawings.selectedId ? 'background:var(--selected-row)' : ''}"><span data-i="${d.type}" style="color:${esc(d.color)}"></span><div class="main"><b>${esc((TD.TOOLS[d.type] || {}).name || d.type)}${d.text && d.type === 'text' ? ' — ' + esc(d.text) : ''}</b><small>${fmtTime(d.pts[0].t)} · ${this.formatPrice(d.pts[0].p)}</small></div><span class="acts"><button data-a="eye"><span data-i="${d.visible === false ? 'eye-off' : 'eye'}"></span></button><button data-a="lock"><span data-i="${d.locked ? 'lock' : 'unlock'}"></span></button><button data-a="rm"><span data-i="trash"></span></button></span></div>`);
        it.querySelector('[data-a=eye]').onclick = (e) => { e.stopPropagation(); d.visible = d.visible === false; this.drawings.commit(); };
        it.querySelector('[data-a=lock]').onclick = (e) => { e.stopPropagation(); d.locked = !d.locked; this.drawings.commit(); };
        it.querySelector('[data-a=rm]').onclick = (e) => { e.stopPropagation(); this.drawings.selectedId = d.id; this.drawings.removeSelected(); };
        it.onclick = () => {
          this.drawings.selectedId = d.id; this.onSelectDrawing(d); this.drawings.dirty();
          const x = this.drawings.timeToX(d.pts[0].t), w = this.chart.timeScale().width();
          if (x == null || x < 0 || x > w) {
            const l = this.chart.timeScale().coordinateToLogical(x ?? 0);
            if (l != null) { const r = this.chart.timeScale().getVisibleLogicalRange(); const span = r.to - r.from; this.chart.timeScale().setVisibleLogicalRange({ from: l - span / 2, to: l + span / 2 }); }
          }
          this.renderRightPanel();
        };
        list.appendChild(it);
      }
      if (!dr.length) list.appendChild(h('<div class="empty">No drawings on this symbol yet.</div>'));
      rp.appendChild(box);
    },

    renderNotifications(rp) {
      $('#notif-badge').classList.add('hidden');
      const box = h(`<div style="display:flex;flex-direction:column;flex:1;min-height:0"><div class="rp-head"><h3>Notifications</h3><div class="spacer"></div><button class="tb-btn icon" title="Clear"><span data-i="trash"></span></button></div><div class="panel-list"></div></div>`);
      box.querySelector('.rp-head button').onclick = () => { this.state.alertLog = []; this.saveState(); this.renderRightPanel(); };
      const list = box.querySelector('.panel-list');
      const log = this.state.alertLog.slice().reverse();
      if (!log.length) list.appendChild(h('<div class="empty">Triggered alerts and order fills will appear here.</div>'));
      log.forEach((l) => list.appendChild(h(`<div class="pl-item"><span data-i="${l.kind === 'order' ? 'trade' : 'alarm'}"></span><div class="main"><b>${esc(l.title)}</b><small>${esc(l.text || '')} · ${fmtTime(l.time)}</small></div></div>`)));
      rp.appendChild(box);
    },

    async renderHotlist(rp) {
      const box = h(`<div style="display:flex;flex-direction:column;flex:1;min-height:0"><div class="rp-head"><h3>Hotlists</h3><div class="spacer"></div><button class="tb-btn icon" title="Refresh"><span data-i="refresh"></span></button></div>
        <div class="hot-tabs"><button data-k="gain" class="active">Gainers</button><button data-k="lose">Losers</button><button data-k="vol">Most volatile</button></div>
        <div class="hot-mkt hot-tabs" style="flex-wrap:wrap"></div><div class="panel-list"></div></div>`);
      rp.appendChild(box);
      TD.hydrateIcons(box);
      this.hotKind = this.hotKind || 'gain'; this.hotMarket = this.hotMarket || 'all';
      $$('.hot-tabs:first-of-type button', box).forEach((b) => { b.classList.toggle('active', b.dataset.k === this.hotKind); b.onclick = () => { this.hotKind = b.dataset.k; this.renderRightPanel(); }; });
      const mk = box.querySelector('.hot-mkt');
      MARKETS.forEach((m) => { const b = h(`<button class="${m.id === this.hotMarket ? 'active' : ''}">${m.name}</button>`); b.onclick = () => { this.hotMarket = m.id; this.renderRightPanel(); }; mk.appendChild(b); });
      box.querySelector('.rp-head button').onclick = () => { this.hotData = null; this.renderRightPanel(); };
      const list = box.querySelector('.panel-list');
      if (!this.hotData || Date.now() - this.hotData.at > 5 * 60 * 1000) {
        list.innerHTML = `<div class="empty"><span class="spinner" style="display:inline-block"></span><br/>Scanning ${this.sources.map((x) => x.name).join(' & ')} markets…</div>`;
        if (!this.hotLoading) {
          this.hotLoading = true;
          const rows = [];
          // Binance: one request returns 24h stats for every pair (liquid USD-quoted pairs only)
          const bn = this.sources.find((x) => x.id === 'binance');
          if (bn) {
            try {
              const m = await bn.tickers24h();
              for (const [sym, t] of m) {
                const meta = this.symbols.get(sym);
                if (!meta || !['USDT', 'USDC', 'FDUSD'].includes(meta.quote) || t.qv < 2e6 || !t.low) continue;
                rows.push({ sym, last: t.last, pct: t.pct, vol: ((t.high - t.low) / t.low) * 100 });
              }
            } catch { /* ignore */ }
          }
          const syms = Array.from(this.symbols.keys()).filter((k) => this.src(k).id === 'deriv');
          for (let i = 0; i < syms.length; i += 12) {
            await Promise.all(syms.slice(i, i + 12).map(async (s) => {
              try {
                const cs = await this.src(s).candles(s, 86400, { count: 10 });
                if (cs.length < 2) return;
                const l = cs[cs.length - 1], p = cs[cs.length - 2];
                rows.push({ sym: s, last: l.close, pct: ((l.close - p.close) / p.close) * 100, vol: ((l.high - l.low) / l.low) * 100 });
              } catch { /* ignore */ }
            }));
          }
          this.hotData = { at: Date.now(), rows };
          this.hotLoading = false;
          if (this.state.rightPanel === 'hotlist') this.renderRightPanel();
        }
        return;
      }
      let rows = this.hotData.rows.filter((r) => this.hotMarket === 'all' || this.meta(r.sym).market === this.hotMarket);
      rows = rows.sort((a, b) => (this.hotKind === 'gain' ? b.pct - a.pct : this.hotKind === 'lose' ? a.pct - b.pct : b.vol - a.vol)).slice(0, 30);
      list.innerHTML = '';
      rows.forEach((r) => {
        const it = h(`<div class="wl-row" style="grid-template-columns:1fr 96px 70px">${''}<span class="s">${this.symIcon(r.sym, 18)}<span class="n">${esc(shortCode(r.sym))}</span></span><span>${fmtNum(r.last, this.decimals(r.sym))}</span><span class="${this.hotKind === 'vol' ? '' : cls(r.pct)}">${this.hotKind === 'vol' ? r.vol.toFixed(2) + '%' : fmtPct(r.pct)}</span></div>`);
        it.onclick = () => this.pickSymbol(r.sym);
        it.title = this.meta(r.sym).name;
        list.appendChild(it);
      });
      if (!rows.length) list.appendChild(h('<div class="empty">Nothing to show.</div>'));
    },

    /* ---------- alerts ---------- */
    condLabel(c) { return ({ cross: 'Crossing', up: 'Crossing Up', down: 'Crossing Down', gt: 'Greater Than', lt: 'Less Than' })[c] || c; },

    openAlertDialog(price) {
      const sym = this.state.symbol, q = this.quotes.get(sym), d = this.decimals();
      const last = this.displayBars[this.displayBars.length - 1];
      const p = price ?? (q && q.last) ?? (last && last.close) ?? 0;
      const body = h(`<div class="modal-body"><div class="form-grid">
        <label>Symbol</label><div style="display:flex;align-items:center;gap:8px">${this.symIcon(sym, 20)}<b>${esc(shortCode(sym))}</b><span style="color:var(--text2)">${esc(this.meta().name)}</span></div>
        <label>Condition</label><select id="al-cond"><option value="cross">Crossing</option><option value="up">Crossing Up</option><option value="down">Crossing Down</option><option value="gt">Greater Than</option><option value="lt">Less Than</option></select>
        <label>Value</label><input type="number" step="any" id="al-price" value="${p.toFixed(d)}"/>
        <label>Trigger</label><div class="seg" id="al-trig"><button data-v="once" class="active">Only once</button><button data-v="every">Every time</button></div>
        <label>Message</label><input id="al-msg" value="${esc(shortCode(sym))} Crossing ${p.toFixed(d)}"/>
        <label>Notifications</label><div style="display:flex;gap:16px;align-items:center"><label style="display:flex;gap:6px;align-items:center;color:var(--text)"><input type="checkbox" id="al-pop" checked/> Popup</label><label style="display:flex;gap:6px;align-items:center;color:var(--text)"><input type="checkbox" id="al-snd" checked/> Sound</label><label style="display:flex;gap:6px;align-items:center;color:var(--text)"><input type="checkbox" id="al-push" ${('Notification' in window && Notification.permission !== 'denied') ? 'checked' : ''}/> Browser</label></div>
      </div></div>`);
      let trig = 'once';
      $$('#al-trig button', body).forEach((b) => (b.onclick = () => { $$('#al-trig button', body).forEach((x) => x.classList.remove('active')); b.classList.add('active'); trig = b.dataset.v; }));
      const syncMsg = () => { $('#al-msg', body).value = `${shortCode(sym)} ${this.condLabel($('#al-cond', body).value)} ${(+$('#al-price', body).value).toFixed(d)}`; };
      $('#al-cond', body).onchange = syncMsg; $('#al-price', body).oninput = syncMsg;
      openModal({
        title: `Create alert on ${shortCode(sym)}`, body, size: 'md',
        footer: [{ label: 'Cancel', onClick: (m) => m.close() }, { label: 'Create', cls: 'primary', onClick: (m) => {
          const price = parseFloat($('#al-price', body).value);
          if (!isFinite(price)) { toast('Enter a valid price', 'err'); return; }
          const push = $('#al-push', body).checked;
          if (push && 'Notification' in window && Notification.permission === 'default') Notification.requestPermission();
          this.state.alerts.push({ id: uid(), symbol: sym, cond: $('#al-cond', body).value, price, trigger: trig, message: $('#al-msg', body).value, popup: $('#al-pop', body).checked, sound: $('#al-snd', body).checked, push, active: true, created: Math.floor(Date.now() / 1000) });
          m.close();
          this.saveState(); this.syncTickSubs(); this.refreshPriceLines(); this.updateAlertBadge();
          if (this.state.rightPanel === 'alerts') this.renderRightPanel();
          toast(`Alert created on ${shortCode(sym)}`);
        } }],
      });
    },

    checkAlerts(sym, prev, cur) {
      let changed = false;
      for (const a of this.state.alerts) {
        if (!a.active || a.symbol !== sym) continue;
        const v = a.price;
        let hit = false;
        if (a.cond === 'cross') hit = (prev < v && cur >= v) || (prev > v && cur <= v);
        else if (a.cond === 'up') hit = prev < v && cur >= v;
        else if (a.cond === 'down') hit = prev > v && cur <= v;
        else if (a.cond === 'gt') hit = cur > v;
        else if (a.cond === 'lt') hit = cur < v;
        if (!hit) continue;
        const now = Date.now();
        if (a.lastFire && now - a.lastFire < 60000 && (a.cond === 'gt' || a.cond === 'lt')) continue;
        a.lastFire = now;
        a.firedAt = Math.floor(now / 1000);
        if (a.trigger !== 'every') a.active = false;
        changed = true;
        const text = `${a.message || ''} (price ${fmtNum(cur, this.decimals(sym))})`;
        this.log('alert', `Alert: ${shortCode(sym)} ${this.condLabel(a.cond)} ${fmtNum(v, this.decimals(sym))}`, text);
        if (a.popup !== false) toast(`⏰ <b>${esc(shortCode(sym))}</b>&nbsp;${esc(text)}`, 'alert', 8000);
        if (a.sound !== false) beep();
        if (a.push) this.systemNotify(`tradingdesk alert — ${shortCode(sym)}`, text); else if (navigator.vibrate) navigator.vibrate([200, 100, 200]);
      }
      if (changed) {
        this.saveState(); this.refreshPriceLines(); this.syncTickSubs(); this.updateAlertBadge();
        if (this.state.rightPanel === 'alerts') this.renderRightPanel();
      }
    },

    log(kind, title, text) {
      this.state.alertLog.push({ kind, title, text, time: Math.floor(Date.now() / 1000) });
      if (this.state.alertLog.length > 200) this.state.alertLog.shift();
      if (!(this.state.rightOpen && this.state.rightPanel === 'notifications')) { $('#notif-badge').classList.remove('hidden'); $('#m-menu-badge').classList.remove('hidden'); }
      else this.renderRightPanel();
      if (this.state.bottomOpen && this.state.bottomTab === 'alertlog') this.renderBottomPanel();
      this.saveState();
    },

    /* ---------- price lines (alerts + positions) ---------- */
    refreshPriceLines() {
      if (!this.mainSeries) return;
      for (const pl of this.priceLines) { try { pl.series.removePriceLine(pl.line); } catch { /* */ } }
      this.priceLines = [];
      const sym = this.state.symbol;
      if (this.state.hidePos) return;
      for (const a of this.state.alerts) {
        if (a.symbol !== sym || !a.active) continue;
        const line = this.mainSeries.createPriceLine({ price: a.price, color: '#FF9800', lineWidth: 1, lineStyle: LW.LineStyle.Dashed, axisLabelVisible: true, title: '⏰ ' + this.condLabel(a.cond) });
        this.priceLines.push({ series: this.mainSeries, line, kind: 'alert' });
      }
      for (const p of this.state.positions) {
        if (p.symbol !== sym) continue;
        const color = p.side === 'buy' ? '#2962FF' : '#F23645';
        const line = this.mainSeries.createPriceLine({ price: p.entry, color, lineWidth: 1, lineStyle: LW.LineStyle.Solid, axisLabelVisible: true, title: '' });
        this.priceLines.push({ series: this.mainSeries, line, kind: 'pos', pos: p });
        if (p.sl) this.priceLines.push({ series: this.mainSeries, kind: 'sl', line: this.mainSeries.createPriceLine({ price: p.sl, color: '#F23645', lineWidth: 1, lineStyle: LW.LineStyle.Dotted, axisLabelVisible: true, title: 'SL' }) });
        if (p.tp) this.priceLines.push({ series: this.mainSeries, kind: 'tp', line: this.mainSeries.createPriceLine({ price: p.tp, color: '#089981', lineWidth: 1, lineStyle: LW.LineStyle.Dotted, axisLabelVisible: true, title: 'TP' }) });
      }
      this.updatePositionLines();
    },

    updatePositionLines() {
      for (const pl of this.priceLines) {
        if (pl.kind !== 'pos') continue;
        const pnl = this.pnl(pl.pos);
        pl.line.applyOptions({ title: `${pl.pos.side.toUpperCase()} ${pl.pos.qty}  ${pnl == null ? '' : (pnl >= 0 ? '+' : '') + pnl.toFixed(2)}` });
      }
    },

    /* ---------- paper trading ---------- */
    pnl(p, price) {
      const q = this.quotes.get(p.symbol) || {};
      const px = price ?? (p.side === 'buy' ? q.bid ?? q.last : q.ask ?? q.last);
      if (px == null) return null;
      return (px - p.entry) * p.qty * (p.side === 'buy' ? 1 : -1);
    },

    placeOrder(side, opts = {}) {
      const sym = opts.symbol || this.state.symbol;
      const q = this.quotes.get(sym) || {};
      const m = this.meta(sym);
      if (q.closed || (!m.open && !q.bid)) { toast(`${shortCode(sym)}: market is closed — order rejected`, 'err'); return; }
      const price = side === 'buy' ? q.ask ?? q.last : q.bid ?? q.last;
      if (price == null) { toast('No live price yet — try again in a moment', 'err'); return; }
      const qty = +(opts.qty || this.state.orderQty || 1);
      const pos = { id: uid(), symbol: sym, side, qty, entry: price, time: Math.floor(Date.now() / 1000), sl: opts.sl || null, tp: opts.tp || null };
      this.state.positions.push(pos);
      this.state.orders.push({ ...pos, action: 'open' });
      this.log('order', `${side === 'buy' ? 'Bought' : 'Sold'} ${qty} ${shortCode(sym)}`, `@ ${fmtNum(price, this.decimals(sym))}`);
      toast(`${side === 'buy' ? 'Buy' : 'Sell'} ${qty} ${esc(shortCode(sym))} @ ${fmtNum(price, this.decimals(sym))} (paper)`);
      this.saveState(); this.syncTickSubs(); this.refreshPriceLines(); this.renderBottomPanel();
      if (!this.state.bottomOpen) this.toggleBottom(true);
    },

    closePosition(id, reason = 'Closed') {
      const p = this.state.positions.find((x) => x.id === id);
      if (!p) return;
      const q = this.quotes.get(p.symbol) || {};
      const exit = p.side === 'buy' ? q.bid ?? q.last : q.ask ?? q.last;
      if (exit == null) { toast('No price available', 'err'); return; }
      const pnl = this.pnl(p, exit);
      this.state.balance += pnl;
      this.state.positions = this.state.positions.filter((x) => x.id !== id);
      this.state.orders.push({ ...p, action: 'close', exit, pnl, closeTime: Math.floor(Date.now() / 1000), reason });
      this.log('order', `${reason}: ${p.side.toUpperCase()} ${p.qty} ${shortCode(p.symbol)}`, `P&L ${pnl >= 0 ? '+' : ''}${pnl.toFixed(2)}`);
      toast(`${reason} ${shortCode(p.symbol)} · P&L ${pnl >= 0 ? '+' : ''}${pnl.toFixed(2)}`, pnl < 0 ? 'err' : '');
      this.saveState(); this.syncTickSubs(); this.refreshPriceLines(); this.renderBottomPanel();
    },

    checkStops(sym, q) {
      for (const p of this.state.positions.slice()) {
        if (p.symbol !== sym) continue;
        const px = p.side === 'buy' ? q.bid ?? q.last : q.ask ?? q.last;
        if (p.sl && (p.side === 'buy' ? px <= p.sl : px >= p.sl)) this.closePosition(p.id, 'Stop loss');
        else if (p.tp && (p.side === 'buy' ? px >= p.tp : px <= p.tp)) this.closePosition(p.id, 'Take profit');
      }
    },

    renderBottomPanel() {
      $$('.bp-tab').forEach((t) => t.classList.toggle('active', t.dataset.tab === this.state.bottomTab));
      const body = $('#bp-body');
      if (!this.state.bottomOpen) return;
      const tab = this.state.bottomTab;
      if (tab === 'trading') {
        const sym = this.state.symbol;
        body.innerHTML = '';
        const wrap = h(`<div class="tp-wrap">
          <div class="tp-order">
            <div class="tp-acct"><div>Balance<b id="tp-bal"></b></div><div>Equity<b id="tp-eq"></b></div><div>Unrealized<b id="tp-un"></b></div></div>
            <div class="tp-row"><label>Symbol</label><b>${esc(shortCode(sym))}</b></div>
            <div class="tp-row"><label>Quantity</label><input type="number" id="tp-qty" min="0" step="any" value="${this.state.orderQty}"/></div>
            <div class="tp-row"><label>Stop loss</label><input type="number" id="tp-sl" step="any" placeholder="optional price"/></div>
            <div class="tp-row"><label>Take profit</label><input type="number" id="tp-tp" step="any" placeholder="optional price"/></div>
            <div class="tp-btns"><button class="btn-sell" id="tp-sell">Sell</button><button class="btn-buy" id="tp-buy">Buy</button></div>
          </div>
          <div class="tp-positions"><table class="grid"><thead><tr><th>Symbol</th><th>Side</th><th class="num">Qty</th><th class="num">Avg fill price</th><th class="num">Last</th><th class="num">SL</th><th class="num">TP</th><th class="num">Unrealized P&amp;L</th><th></th></tr></thead><tbody id="tp-body"></tbody></table></div>
        </div>`);
        body.appendChild(wrap);
        const read = () => ({ qty: +$('#tp-qty').value || 1, sl: parseFloat($('#tp-sl').value) || null, tp: parseFloat($('#tp-tp').value) || null });
        $('#tp-qty').onchange = () => { this.state.orderQty = +$('#tp-qty').value || 1; this.saveState(); };
        $('#tp-buy').onclick = () => this.placeOrder('buy', read());
        $('#tp-sell').onclick = () => this.placeOrder('sell', read());
        this.updatePositionsLive(true);
      } else if (tab === 'history') {
        const rows = this.state.orders.slice().reverse();
        body.innerHTML = rows.length ? `<table class="grid"><thead><tr><th>Time (UTC)</th><th>Symbol</th><th>Action</th><th>Side</th><th class="num">Qty</th><th class="num">Price</th><th class="num">Realized P&amp;L</th><th>Note</th></tr></thead><tbody>${rows.map((o) => `<tr><td>${fmtTime(o.closeTime || o.time)}</td><td>${esc(shortCode(o.symbol))}</td><td>${o.action === 'open' ? 'Open' : 'Close'}</td><td class="${o.side === 'buy' ? 'up' : 'down'}">${o.side.toUpperCase()}</td><td class="num">${o.qty}</td><td class="num">${fmtNum(o.action === 'open' ? o.entry : o.exit, this.decimals(o.symbol))}</td><td class="num ${o.pnl != null ? cls(o.pnl) : ''}">${o.pnl != null ? (o.pnl >= 0 ? '+' : '') + o.pnl.toFixed(2) : ''}</td><td>${esc(o.reason || '')}</td></tr>`).join('')}</tbody></table>` : '<div class="empty">No orders yet. Paper trades are simulated with live bid/ask prices from each symbol&#39;s exchange.</div>';
      } else {
        const rows = this.state.alertLog.slice().reverse();
        body.innerHTML = rows.length ? `<table class="grid"><thead><tr><th>Time (UTC)</th><th>Type</th><th>Event</th><th>Details</th></tr></thead><tbody>${rows.map((l) => `<tr><td>${fmtTime(l.time)}</td><td>${l.kind === 'order' ? 'Order' : 'Alert'}</td><td>${esc(l.title)}</td><td>${esc(l.text || '')}</td></tr>`).join('')}</tbody></table>` : '<div class="empty">No log entries yet.</div>';
      }
    },

    updatePositionsLive(rebuild) {
      const tb = $('#tp-body');
      if (!tb) return;
      let unreal = 0;
      if (rebuild || tb.children.length !== Math.max(1, this.state.positions.length)) {
        tb.innerHTML = '';
        if (!this.state.positions.length) tb.appendChild(h('<tr><td colspan="9" class="empty">No open positions — use Buy / Sell to open a paper trade.</td></tr>'));
        for (const p of this.state.positions) {
          const d = this.decimals(p.symbol);
          const tr = h(`<tr data-id="${p.id}"><td style="cursor:pointer">${esc(shortCode(p.symbol))}</td><td class="${p.side === 'buy' ? 'up' : 'down'}">${p.side.toUpperCase()}</td><td class="num">${p.qty}</td><td class="num">${fmtNum(p.entry, d)}</td><td class="num l"></td><td class="num">${p.sl ? fmtNum(p.sl, d) : '—'}</td><td class="num">${p.tp ? fmtNum(p.tp, d) : '—'}</td><td class="num pnl"></td><td><button class="mini-btn">Close</button></td></tr>`);
          tr.querySelector('button').onclick = () => this.closePosition(p.id);
          tr.firstElementChild.onclick = () => this.loadSymbol(p.symbol);
          tb.appendChild(tr);
        }
      }
      for (const p of this.state.positions) {
        const tr = tb.querySelector(`tr[data-id="${p.id}"]`);
        const q = this.quotes.get(p.symbol) || {};
        const pnl = this.pnl(p);
        if (pnl != null) unreal += pnl;
        if (!tr) continue;
        tr.querySelector('.l').textContent = fmtNum(q.last, this.decimals(p.symbol));
        const pe = tr.querySelector('.pnl');
        pe.textContent = pnl == null ? '—' : (pnl >= 0 ? '+' : '') + pnl.toFixed(2);
        pe.className = 'num pnl ' + cls(pnl);
      }
      const bal = this.state.balance;
      $('#tp-bal').textContent = fmtNum(bal, 2);
      $('#tp-eq').textContent = fmtNum(bal + unreal, 2);
      const un = $('#tp-un'); un.textContent = (unreal >= 0 ? '+' : '') + fmtNum(unreal, 2); un.className = cls(unreal);
    },

    /* ---------- replay ---------- */
    bindReplay() {
      $('#rp-select').onclick = () => this.enterReplaySelect();
      $('#rp-play').onclick = () => this.toggleReplayPlay();
      $('#rp-step').onclick = () => this.replayStep();
      $('#rp-speed').onchange = (e) => { this.replay.speed = +e.target.value; if (this.replay.playing) { this.toggleReplayPlay(); this.toggleReplayPlay(); } };
      $('#rp-realtime').onclick = () => this.exitReplay();
      $('#rp-exit').onclick = () => this.exitReplay();
      this.replayLine = h('<div class="replay-line hidden"></div>');
      $('#chart-wrap').appendChild(this.replayLine);
    },

    enterReplaySelect() {
      if (this.iv().tick) { toast('Bar replay is not available on tick charts', 'err'); return; }
      if (!this.full.length) return;
      this.replay.selecting = true;
      this.stopReplayTimer();
      $('#replay-bar').classList.remove('hidden');
      $('#btn-replay').classList.add('active');
      $('#rp-select').classList.add('active');
      this.chartHost.classList.add('replay-select');
      $('#rp-info').textContent = 'Click on the chart to choose a starting bar';
      this.setTool('cursor');
    },

    moveReplayLine(x) {
      if (x == null) { this.replayLine.classList.add('hidden'); return; }
      this.replayLine.classList.remove('hidden');
      this.replayLine.style.left = x + 'px';
    },

    startReplayAt(idx) {
      this.replay.selecting = false;
      this.replay.active = true;
      this.replay.idx = idx;
      this.chartHost.classList.remove('replay-select');
      $('#rp-select').classList.remove('active');
      this.replayLine.classList.add('hidden');
      this.fullRender(false);
    },

    updateReplayInfo() {
      const b = this.displayBars[this.displayBars.length - 1];
      $('#rp-info').textContent = b ? `${fmtTime(b.time, !['D', 'W', 'M'].includes(this.state.interval))} · ${this.replay.idx}/${this.full.length}` : '';
    },

    replayStep() {
      if (!this.replay.active) return;
      if (this.replay.idx >= this.full.length) { this.stopReplayTimer(); toast('Replay reached real-time'); return; }
      this.replay.idx++;
      this.displayBars = this.full.slice(0, this.replay.idx);
      const data = this.toSeriesData(this.effectiveType() === 'heikin' ? this.displayBars : [this.displayBars[this.displayBars.length - 1]]);
      try { this.mainSeries.update(data[data.length - 1]); } catch { this.fullRender(false); return; }
      this.computeIndicators(false);
      this.updateLegend();
      this.updateReplayInfo();
      this.drawings.dirty();
    },

    toggleReplayPlay() {
      if (!this.replay.active) return;
      if (this.replay.playing) { this.stopReplayTimer(); return; }
      this.replay.playing = true;
      const sp = $('#rp-play span'); sp.dataset.i = 'pause'; delete sp.dataset.iDone; TD.hydrateIcons($('#rp-play'));
      this.replay.timer = setInterval(() => this.replayStep(), Math.max(60, 1000 / (this.replay.speed || 1)));
    },

    stopReplayTimer() {
      this.replay.playing = false;
      clearInterval(this.replay.timer);
      const sp = $('#rp-play span'); if (sp) { sp.dataset.i = 'play'; delete sp.dataset.iDone; TD.hydrateIcons($('#rp-play')); }
    },

    exitReplay(silent) {
      const was = this.replay.active;
      this.stopReplayTimer();
      this.replay.active = false; this.replay.selecting = false;
      $('#replay-bar').classList.add('hidden');
      $('#btn-replay').classList.remove('active');
      this.chartHost.classList.remove('replay-select');
      this.replayLine && this.replayLine.classList.add('hidden');
      if (was && !silent) this.fullRender(false);
    },

    /* ---------- keyboard ---------- */
    bindKeyboard() {
      window.addEventListener('keydown', (e) => {
        const tag = document.activeElement && document.activeElement.tagName;
        if (/INPUT|TEXTAREA|SELECT/.test(tag) || $('.modal-back')) return;
        const k = e.key;
        if (k === 'Escape') { closeMenus(); if (this.replay.selecting) this.exitReplay(); return; }
        if ((e.ctrlKey || e.metaKey) && k.toLowerCase() === 's') {
          e.preventDefault();
          if (e.altKey) this.snapshot('download'); else if (e.shiftKey) this.snapshot('copy'); else this.saveLayout();
          return;
        }
        if (e.altKey && !e.ctrlKey) {
          const map = { t: 'trend', h: 'hline', v: 'vline', f: 'fib', c: 'crossline', j: 'hray', i: 'infoline', p: 'pitchfork', l: 'longpos', s: 'shortpos', b: 'brush', n: 'text' };
          const kk = k.toLowerCase();
          if (e.shiftKey && kk === 'r') { e.preventDefault(); this.setTool('rect'); return; }
          if (map[kk]) { e.preventDefault(); this.setTool(map[kk]); return; }
          if (kk === 'a') { e.preventDefault(); this.openAlertDialog(); return; }
          if (kk === 'r') { e.preventDefault(); this.resetView(); return; }
          return;
        }
        if (e.shiftKey && k === 'ArrowRight' && this.replay.active) { e.preventDefault(); this.replayStep(); return; }
        if (e.shiftKey && k === 'ArrowDown' && this.replay.active) { e.preventDefault(); this.toggleReplayPlay(); return; }
        if (e.ctrlKey || e.metaKey) return;
        if (k === '/') { e.preventDefault(); this.openIndicators(); return; }
        if (k === '?') { e.preventDefault(); this.openHelp(); return; }
        if (/^[0-9]$/.test(k)) { e.preventDefault(); this.openIntervalInput(k); return; }
        if (/^[a-zA-Z]$/.test(k) && !e.altKey) { e.preventDefault(); this.openSymbolSearch({ initial: k.toUpperCase() }); }
      });
      // Shift + drag = quick measure
      this.chartHost.addEventListener('mousedown', (e) => {
        if (e.shiftKey && this.drawings.tool === 'cursor' && e.button === 0 && !this.drawings.hitTest(...this.drawings.localPos(e))) {
          this.drawings.setTool('measure');
          this.drawings.onDown(e);
        }
      }, true);
    },
  };

  App.closeMenus = closeMenus;
  window.TD.app = App;
  document.addEventListener('DOMContentLoaded', () => App.init());
  if (document.readyState !== 'loading') App.init();
})();
