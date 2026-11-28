/* tradingdesk — Deriv public WebSocket client
 * Endpoint: Deriv's public market-data socket (no auth / no token needed).
 */
(function () {
  const ENDPOINTS = [
    'wss://api.derivws.com/trading/v1/options/ws/public',
    'wss://ws.derivws.com/websockets/v3?app_id=1089', // legacy fallback
  ];

  class DerivAPI {
    constructor() {
      this.reqId = 0;
      this.pending = new Map();   // req_id -> {resolve, reject, timer}
      this.subs = new Map();      // req_id -> {req, cb, subId}
      this.cancelled = new Set(); // req_ids unsubscribed before the subscription id arrived
      this.queue = [];
      this.status = 'connecting';
      this.statusListeners = new Set();
      this.endpointIdx = 0;
      this.retry = 0;
      this.connect();
    }

    onStatus(fn) { this.statusListeners.add(fn); fn(this.status); }
    setStatus(s) { this.status = s; this.statusListeners.forEach((fn) => fn(s)); }

    connect() {
      const url = ENDPOINTS[this.endpointIdx % ENDPOINTS.length];
      let opened = false;
      this.setStatus('connecting');
      const ws = (this.ws = new WebSocket(url));
      ws.onopen = () => {
        opened = true;
        this.retry = 0;
        this.setStatus('open');
        const q = this.queue; this.queue = [];
        q.forEach((m) => ws.send(m));
        // resubscribe everything that is still active
        for (const [id, s] of this.subs) {
          s.subId = null;
          ws.send(JSON.stringify({ ...s.req, subscribe: 1, req_id: id }));
        }
        clearInterval(this.pingTimer);
        this.pingTimer = setInterval(() => this.send({ ping: 1 }), 25000);
      };
      ws.onmessage = (e) => this.handle(JSON.parse(e.data));
      ws.onclose = () => {
        clearInterval(this.pingTimer);
        this.setStatus('closed');
        for (const [, p] of this.pending) { clearTimeout(p.timer); p.reject({ code: 'Disconnected', message: 'Connection lost' }); }
        this.pending.clear();
        if (!opened) this.endpointIdx++; // try the other endpoint next time
        const delay = Math.min(15000, 800 * 2 ** this.retry++);
        setTimeout(() => this.connect(), delay);
      };
      ws.onerror = () => {};
    }

    send(obj) {
      const msg = JSON.stringify(obj);
      if (this.ws && this.ws.readyState === 1) this.ws.send(msg);
      else this.queue.push(msg);
    }

    handle(d) {
      const id = d.req_id;
      if (id == null) return;
      if (this.subs.has(id)) {
        const s = this.subs.get(id);
        if (d.subscription && d.subscription.id) s.subId = d.subscription.id;
        try { s.cb(d); } catch (err) { console.error(err); }
        return;
      }
      if (this.cancelled.has(id)) {
        if (d.subscription && d.subscription.id) this.send({ forget: d.subscription.id });
        this.cancelled.delete(id);
        return;
      }
      const p = this.pending.get(id);
      if (!p) return;
      this.pending.delete(id);
      clearTimeout(p.timer);
      if (d.error) p.reject(d.error); else p.resolve(d);
    }

    request(obj, timeout = 20000) {
      return new Promise((resolve, reject) => {
        const id = ++this.reqId;
        const timer = setTimeout(() => {
          if (this.pending.has(id)) { this.pending.delete(id); reject({ code: 'Timeout', message: 'Request timed out' }); }
        }, timeout);
        this.pending.set(id, { resolve, reject, timer });
        this.send({ ...obj, req_id: id });
      });
    }

    /** Subscribe; cb receives every message (first response + stream). */
    subscribe(obj, cb) {
      const id = ++this.reqId;
      const s = { req: obj, cb, subId: null };
      this.subs.set(id, s);
      this.send({ ...obj, subscribe: 1, req_id: id });
      return {
        unsubscribe: () => {
          if (!this.subs.has(id)) return;
          this.subs.delete(id);
          if (s.subId) this.send({ forget: s.subId });
          else this.cancelled.add(id);
        },
      };
    }

    activeSymbols() { return this.request({ active_symbols: 'brief' }); }

    candles(symbol, granularity, { count = 1000, end = 'latest', start } = {}) {
      const req = { ticks_history: symbol, style: 'candles', granularity, count, end };
      if (start) req.start = start;
      return this.request(req);
    }
  }

  window.TD = window.TD || {};
  window.TD.DerivAPI = DerivAPI;
})();
