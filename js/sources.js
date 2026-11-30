/* tradingdesk — market data sources
 * Every source exposes the same interface so the chart, watchlist, alerts and drawings
 * work identically whichever exchange a symbol comes from:
 *   owns(sym)                                  -> bool
 *   symbols()                                  -> [meta]
 *   candles(sym, gran, {count, end, start})    -> [{time, open, high, low, close}]  (gran in seconds)
 *   ticks(sym, count)                          -> bars built from individual trades/ticks
 *   subscribeCandles(sym, gran, onBar)         -> {unsubscribe}
 *   subscribeTicks(sym, onTick)                -> {unsubscribe}   onTick({price, epoch})
 *   subscribeQuote(sym, onQuote, onError)      -> {unsubscribe}   onQuote({price, bid, ask, epoch, dayOpen?, high?, low?, dayStart?})
 * Symbol ids: Deriv symbols are bare (frxEURUSD, R_100, cryBTCUSD); other sources are prefixed (BINANCE:BTCUSDT).
 */
(function () {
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

  // group finer bars into buckets of `gran` seconds
  function bucket(bars, gran) {
    const out = [];
    for (const b of bars) {
      const t = b.time - (b.time % gran), last = out[out.length - 1];
      if (last && last.time === t) { last.high = Math.max(last.high, b.high); last.low = Math.min(last.low, b.low); last.close = b.close; if (b.volume != null) last.volume = (last.volume || 0) + b.volume; }
      else out.push({ ...b, time: t });
    }
    return out;
  }

  /* ============================== Deriv ============================== */
  const TRANSIENT = new Set(['RequestTimeout', 'Timeout', 'Disconnected', 'RateLimit', 'InternalServerError', 'ServiceUnavailable']);
  const isTransient = (err) => !!err && TRANSIENT.has(err.code);

  function DerivSource(api) {
    // re-subscribe with back-off when Deriv's feed times out, instead of going silent
    function resilient(req, onMsg, onTrouble) {
      let sub = null, stopped = false, tries = 0, timer = null;
      const start = () => {
        if (stopped) return;
        sub = api.subscribe(req, (m) => {
          if (m.error && isTransient(m.error)) {
            onTrouble && onTrouble(m.error);
            sub && sub.unsubscribe();
            const wait = Math.min(30000, 3000 * 2 ** tries++);
            clearTimeout(timer); timer = setTimeout(start, wait);
            return;
          }
          if (!m.error) tries = 0;
          onMsg(m);
        });
      };
      start();
      return { unsubscribe() { stopped = true; clearTimeout(timer); sub && sub.unsubscribe(); } };
    }
    // retry one-off requests a few times on transient errors
    async function retry(fn, attempts = 3) {
      let last;
      for (let i = 0; i < attempts; i++) {
        try { return await fn(); } catch (e) { last = e; if (!isTransient(e)) throw e; await new Promise((r) => setTimeout(r, 1500 * (i + 1))); }
      }
      throw last;
    }
    return {
      id: 'deriv', name: 'Deriv', exchange: 'Deriv', api,
      owns: (sym) => !String(sym).includes(':'),
      async symbols() {
        const r = await api.activeSymbols();
        return r.active_symbols.map((s) => {
          const pip = +s.pip_size || 0.01;
          return {
            symbol: s.underlying_symbol, name: s.underlying_symbol_name, market: s.market, submarket: s.submarket, subgroup: s.subgroup,
            pip, decimals: Math.max(0, Math.round(-Math.log10(pip))), open: !!s.exchange_is_open, suspended: !!s.is_trading_suspended,
            source: 'deriv', exchange: 'Deriv',
          };
        });
      },
      isTransient,
      async candles(sym, gran, { count = 1000, end = 'latest', start } = {}) {
        const r = await retry(() => api.candles(sym, gran, { count, end, start }));
        return normCandles(r.candles, gran);
      },
      async ticks(sym, count = 1000) {
        const r = await retry(() => api.request({ ticks_history: sym, style: 'ticks', count, end: 'latest' }));
        const { prices = [], times = [] } = r.history || {};
        return times.map((t, i) => ({ time: t, open: +prices[i], high: +prices[i], low: +prices[i], close: +prices[i] }));
      },
      subscribeCandles(sym, gran, onBar) {
        return resilient({ ticks_history: sym, style: 'candles', granularity: gran, count: 1, end: 'latest' }, (m) => {
          if (m.error) return; // e.g. MarketIsClosed — history is already on screen
          if (m.candles) normCandles(m.candles, gran).forEach(onBar);
          if (m.ohlc) { const o = m.ohlc; onBar({ time: +o.open_time, open: +o.open, high: +o.high, low: +o.low, close: +o.close }); }
        });
      },
      subscribeTicks(sym, onTick) {
        return resilient({ ticks: sym }, (m) => { if (m.tick) onTick({ price: +m.tick.quote, epoch: m.tick.epoch }); });
      },
      subscribeQuote(sym, onQuote, onError) {
        return resilient({ ticks: sym }, (m) => {
          if (m.error) { onError && onError(m.error); return; }
          if (!m.tick) return;
          const t = m.tick;
          onQuote({ price: +t.quote, bid: t.bid != null ? +t.bid : undefined, ask: t.ask != null ? +t.ask : undefined, epoch: t.epoch });
        });
      },
    };
  }

  /* ============================== Binance ============================== */
  const REST = ['https://data-api.binance.vision', 'https://api.binance.com'];
  const WSS = ['wss://data-stream.binance.vision/ws', 'wss://stream.binance.com:9443/ws'];
  const KLINE = { 60: ['1m', 1], 120: ['1m', 2], 180: ['3m', 1], 300: ['5m', 1], 600: ['5m', 2], 900: ['15m', 1], 1800: ['30m', 1], 3600: ['1h', 1], 7200: ['2h', 1], 14400: ['4h', 1], 28800: ['8h', 1], 86400: ['1d', 1] };
  const QUOTE_RANK = ['USDT', 'USDC', 'FDUSD', 'BTC', 'ETH', 'BNB', 'EUR', 'TRY', 'BRL', 'JPY'];

  // One shared WebSocket; streams are ref-counted and (un)subscribed in batches.
  class BinanceStream {
    constructor() {
      this.handlers = new Map(); // stream -> Set(fn)
      this.pendingSub = new Set(); this.pendingUnsub = new Set();
      this.idx = 0; this.retry = 0; this.reqId = 0;
      this.status = 'idle';
    }
    ensure() {
      if (this.ws && this.ws.readyState <= 1) return;
      const url = WSS[this.idx % WSS.length];
      let opened = false;
      const ws = (this.ws = new WebSocket(url));
      this.status = 'connecting';
      ws.onopen = () => {
        opened = true; this.retry = 0; this.status = 'open';
        this.pendingUnsub.clear();
        this.pendingSub = new Set(this.handlers.keys());
        this.flush();
      };
      ws.onmessage = (e) => {
        let d; try { d = JSON.parse(e.data); } catch { return; }
        if (d.result !== undefined && d.id) return;
        const s = d.s && d.s.toLowerCase();
        if (!s) return;
        let key;
        if (d.e === 'kline') key = `${s}@kline_${d.k.i}`;
        else if (d.e === 'aggTrade') key = `${s}@aggTrade`;
        else if (d.b !== undefined && d.a !== undefined && d.u !== undefined) key = `${s}@bookTicker`;
        const hs = key && this.handlers.get(key);
        if (hs) hs.forEach((fn) => { try { fn(d); } catch (err) { console.error(err); } });
      };
      ws.onclose = () => {
        this.status = 'closed';
        if (!opened) this.idx++;
        if (!this.handlers.size) return;
        setTimeout(() => this.ensure(), Math.min(15000, 800 * 2 ** this.retry++));
      };
      ws.onerror = () => {};
    }
    flush() {
      clearTimeout(this.flushT);
      this.flushT = setTimeout(() => {
        if (!this.ws || this.ws.readyState !== 1) return;
        const send = (method, set) => {
          const arr = Array.from(set); set.clear();
          for (let i = 0; i < arr.length; i += 150) this.ws.send(JSON.stringify({ method, params: arr.slice(i, i + 150), id: ++this.reqId }));
        };
        if (this.pendingUnsub.size) send('UNSUBSCRIBE', this.pendingUnsub);
        if (this.pendingSub.size) send('SUBSCRIBE', this.pendingSub);
      }, 120);
    }
    on(stream, fn) {
      let hs = this.handlers.get(stream);
      if (!hs) { hs = new Set(); this.handlers.set(stream, hs); this.pendingUnsub.delete(stream); this.pendingSub.add(stream); }
      hs.add(fn);
      this.ensure(); this.flush();
      return {
        unsubscribe: () => {
          const set = this.handlers.get(stream); if (!set) return;
          set.delete(fn);
          if (!set.size) { this.handlers.delete(stream); this.pendingSub.delete(stream); this.pendingUnsub.add(stream); this.flush(); }
        },
      };
    }
  }

  function BinanceSource() {
    const PREFIX = 'BINANCE:';
    const raw = (sym) => String(sym).slice(PREFIX.length);
    const ws = new BinanceStream();
    let restIdx = 0;
    let tickerCache = null;

    async function get(path) {
      let lastErr;
      for (let i = 0; i < REST.length; i++) {
        const base = REST[(restIdx + i) % REST.length];
        try {
          const r = await fetch(base + path);
          if (r.status === 451 || r.status === 403) throw new Error('Binance is not available from this region');
          const j = await r.json();
          if (!r.ok) throw new Error(j.msg || `Binance error ${r.status}`);
          restIdx = (restIdx + i) % REST.length;
          return j;
        } catch (e) { lastErr = e; }
      }
      throw lastErr || new Error('Binance unavailable');
    }
    const kbar = (k) => ({ time: Math.floor(k[0] / 1000), open: +k[1], high: +k[2], low: +k[3], close: +k[4], volume: +k[5] });

    const src = {
      id: 'binance', name: 'Binance', exchange: 'Binance', prefix: PREFIX, stream: ws,
      owns: (sym) => String(sym).startsWith(PREFIX),

      async symbols() {
        const KEY = 'tradingdesk.binance.symbols.v1';
        let list;
        try { const c = JSON.parse(localStorage.getItem(KEY)); if (c && Date.now() - c.at < 24 * 3600e3) list = c.list; } catch { /* */ }
        if (!list) {
          const j = await get('/api/v3/exchangeInfo?symbolStatus=TRADING&showPermissionSets=false');
          list = j.symbols.filter((s) => s.status === 'TRADING' && s.isSpotTradingAllowed !== false).map((s) => {
            const pf = s.filters.find((f) => f.filterType === 'PRICE_FILTER');
            const tick = pf ? parseFloat(pf.tickSize) : 0.01;
            return [s.symbol, s.baseAsset, s.quoteAsset, tick];
          });
          try { localStorage.setItem(KEY, JSON.stringify({ at: Date.now(), list })); } catch { /* quota */ }
        }
        return list.map(([s, base, quote, tick]) => ({
          symbol: PREFIX + s, code: s, name: `${base} / ${quote}`, base, quote, market: 'cryptocurrency', submarket: `${quote} pairs`,
          pip: tick, decimals: Math.max(0, Math.min(10, Math.round(-Math.log10(tick)))), open: true, source: 'binance', exchange: 'Binance',
        }));
      },

      async candles(sym, gran, { count = 1000, end = 'latest', start } = {}) {
        const [iv, f] = KLINE[gran] || ['1d', 1];
        const limit = Math.min(1000, Math.max(1, count * f));
        let q = `/api/v3/klines?symbol=${raw(sym)}&interval=${iv}&limit=${limit}`;
        if (end && end !== 'latest') q += `&endTime=${end * 1000 + 999}`;
        if (start && (!end || end === 'latest')) q += `&startTime=${start * 1000}`;
        const rows = await get(q);
        const bars = rows.map(kbar);
        return f > 1 ? bucket(bars, gran) : bars;
      },

      async ticks(sym, count = 1000) {
        const rows = await get(`/api/v3/aggTrades?symbol=${raw(sym)}&limit=${Math.min(1000, count)}`);
        return bucket(rows.map((t) => { const p = +t.p; return { time: Math.floor(t.T / 1000), open: p, high: p, low: p, close: p }; }), 1);
      },

      subscribeCandles(sym, gran, onBar) {
        const [iv, f] = KLINE[gran] || ['1d', 1];
        return ws.on(`${raw(sym).toLowerCase()}@kline_${iv}`, (d) => {
          const k = d.k, t = Math.floor(k.t / 1000);
          // for 2m / 10m we stream 1m / 5m bars and merge them into the bucket
          onBar({ time: t - (t % gran), open: +k.o, high: +k.h, low: +k.l, close: +k.c, merge: f > 1 && t % gran !== 0 });
        });
      },

      subscribeTicks(sym, onTick) {
        return ws.on(`${raw(sym).toLowerCase()}@aggTrade`, (d) => onTick({ price: +d.p, epoch: Math.floor(d.T / 1000) }));
      },

      subscribeQuote(sym, onQuote) {
        const s = raw(sym).toLowerCase();
        const st = { price: null, bid: undefined, ask: undefined, lastEmit: 0 };
        const emit = (extra) => {
          if (st.price == null) return;
          onQuote({ price: st.price, bid: st.bid, ask: st.ask, epoch: Math.floor(Date.now() / 1000), ...extra });
          st.lastEmit = Date.now();
        };
        const a = ws.on(`${s}@kline_1d`, (d) => {
          const k = d.k; st.price = +k.c;
          emit({ dayOpen: +k.o, high: +k.h, low: +k.l, dayStart: Math.floor(k.t / 1000) });
        });
        const b = ws.on(`${s}@bookTicker`, (d) => {
          st.bid = +d.b; st.ask = +d.a;
          if (st.price == null) st.price = (st.bid + st.ask) / 2;
          if (Date.now() - st.lastEmit > 400) emit();   // bid/ask can update dozens of times a second
        });
        return { unsubscribe() { a.unsubscribe(); b.unsubscribe(); } };
      },

      // 24h stats for every pair (one request) — used for popularity sorting and hotlists
      async tickers24h() {
        if (tickerCache && Date.now() - tickerCache.at < 5 * 60e3) return tickerCache.map;
        const rows = await get('/api/v3/ticker/24hr');
        const map = new Map();
        rows.forEach((r) => map.set(PREFIX + r.symbol, { last: +r.lastPrice, pct: +r.priceChangePercent, high: +r.highPrice, low: +r.lowPrice, qv: +r.quoteVolume, open: +r.openPrice }));
        tickerCache = { at: Date.now(), map };
        return map;
      },
      quoteRank: (q) => { const i = QUOTE_RANK.indexOf(q); return i < 0 ? QUOTE_RANK.length : i; },
    };
    return src;
  }

  window.TD = window.TD || {};
  window.TD.Sources = { DerivSource, BinanceSource, normCandles, bucket };
})();
