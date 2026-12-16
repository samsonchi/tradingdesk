# tradingdesk

A browser-based charting workstation modeled on TradingView's layout and colors. Live prices come from the **Deriv public WebSocket API** (`wss://api.derivws.com/trading/v1/options/ws/public`), which needs no account or API key.

## Run

It's plain static files with no build step:

```bash
cd tradingdesk
python3 -m http.server 8765
# open http://localhost:8765
```

(Opening `index.html` directly from disk also works.)

## Features

- **Charts**: Bars, Candles, Hollow candles, Heikin Ashi, Line, Line with markers, Step, Area, Baseline, Columns
- **Intervals**: 1 tick, 1m, 2m, 3m, 5m, 10m, 15m, 30m, 1h, 2h, 4h, 8h, 1D, 1W, 1M. Older history loads as you scroll left
- **Ranges**: 1D, 5D, 1M, 3M, 6M, YTD, 1Y, 5Y, All. Also go-to-date, %, log and auto scale
- **Indicators** (20): MA, EMA, WMA, MA Ribbon, Bollinger, Keltner, Donchian, Parabolic SAR, Supertrend, RSI, MACD, Stochastic, Stoch RSI, CCI, Williams %R, Momentum, ROC, ATR, DMI/ADX, StDev. Each has editable inputs and colors, and oscillators open in their own resizable panes
- **Drawing tools**: 84 TradingView-style tools in the same groups:
  - *Cursors*: cross, dot, arrow, demonstration (laser trail), eraser
  - *Lines*: trend line, ray, info line, extended line, trend angle, horizontal line/ray, vertical line, cross line
  - *Channels*: parallel channel, regression trend, flat top/bottom, disjoint channel
  - *Pitchforks*: pitchfork, Schiff, modified Schiff, inside pitchfork
  - *Fibonacci*: retracement, trend-based extension, channel, time zone, speed resistance fan, trend-based time, circles, spiral, speed resistance arcs, wedge, pitchfan
  - *Gann*: box, square fixed, square, fan
  - *Patterns*: XABCD, Cypher, head and shoulders, ABCD, triangle, three drives
  - *Elliott waves*: impulse, correction, triangle, double combo, triple combo
  - *Cycles*: cyclic lines, time cycles, sine line
  - *Forecasting*: long/short position (live outcome from the bars, risk/reward, quantity, P&L), forecast, bars pattern, ghost feed, projection, anchored VWAP, fixed range profile
  - *Measurers*: price range, date range, date and price range
  - *Shapes*: brush, highlighter, arrow marker, arrow, arrow up/down marks, rectangle, rotated rectangle, path, circle, ellipse, polyline, triangle, arc, curve, double curve
  - *Annotation*: text, anchored text, note, anchored note, signpost, callout, comment, price label, price note, flag mark, and 80 emojis/icons
  - *Also*: measure, zoom, weak/strong magnet, stay-in-drawing mode, lock, hide (drawings/indicators/positions), remove, and a draggable favorites toolbar
- **Drawing editing**:
  - you can click-click or click-drag to create, drag handles or move the whole drawing, and hold Shift to snap the angle
  - a floating style toolbar, a right-click menu, and a properties dialog with Style, Text, Coordinates and Visibility-per-interval tabs
  - editable Fib/Gann levels, text written inline on the chart, copy/paste/clone, z-order, and price/time labels on the axes for the selected drawing
- **Persistence**: drawings, the per-symbol undo/redo history, the last-used tool in each group, the active tool, the last style used for each tool, favorites and magnet/lock/hide states all reload automatically
- **Watchlist** with sections and live flashing quotes, plus a symbol details panel (day and 52-week range, performance)
- **Hotlists** that scan every Deriv market for gainers, losers and the most volatile
- **Price alerts**: crossing, up, down, greater than, less than. They notify by popup, sound and browser notification
- **Bar Replay** with play/pause, step and speed controls
- **Paper trading** that fills at live bid/ask, with SL/TP, P&L, order history and balance/equity
- **Compare** overlays (percent scale), snapshots (download, copy, open), light/dark themes, layout save, export and import
- **Keyboard shortcuts**: type a letter for symbol search, type a number for the interval, `/` for indicators, `Alt+T/H/V/F` for drawing tools, `Alt+A` for an alert, `Ctrl+Z/Y`, `Ctrl+S`. Press `?` for the full list

All state (layout, drawings, alerts, watchlist, paper trades) is stored in `localStorage`.

## Files

```
index.html
css/style.css
js/deriv.js        WebSocket client (request/subscribe, auto-reconnect, resubscribe)
js/indicators.js   indicator math
js/drawings.js     canvas drawing-tool engine
js/icons.js        SVG icon set
js/app.js          application
vendor/lightweight-charts.js   TradingView Lightweight Charts v5.3 (Apache-2.0)
```

## Notes about the data

- Deriv only serves about **one year of daily history** and a limited window of intraday data, so 5Y and All show whatever exists.
- Forex, OTC indices and metals close on weekends. History still loads, but live streaming starts when the market reopens. Synthetic indices and crypto trade 24/7.
- Deriv candles have no volume, so there are no volume-based indicators.

## Order blocks, breaker blocks and fair value gaps

Open an indicator's settings to choose **High Quality** (default, 75/100), Balanced (60), Strict (85) or All (original detection and separate limits). Filtered modes rank active zones by score, then recency. The defaults allow two order blocks, one breaker and two gaps per direction. Overlap removal keeps the stronger zone when two same-direction zones of the same indicator overlap by at least 60% of the narrower zone.

New signals use closed candles. Once confirmed, order blocks extend back to their source candle, breakers to the original order block candle, and gaps to the middle candle of the three-candle pattern. Touches count only from the bar after confirmation. Alert On Touch watches the live candle against confirmed zones. Fresh Only excludes any touched zone. Hide Mitigated excludes zones penetrated halfway. Further settings control score labels, liquidity sweeps, displacement and agreement with completed 4× timeframe swings.

Displacement defaults to a directional body at least 0.8 times the prior 14-bar mean true range (ATR) and 60% of candle range. Gaps must span at least 0.15 ATR. Order blocks use the last opposing candle before a swing break. Breakers require a parent scoring at least 75, a close at least 0.15 ATR through it and an opposing swing break in the same reversal. Scores reflect confluence and freshness. See the [backtest results and reproduction steps](tests/zone-results.md).

## Auto Trendlines

Choose **Indicators → Trend → Auto Trendlines**. It draws at most one rising support line and one falling resistance line. High Quality requires two confirmed swings at least ten bars apart by default, each followed by a close at least one ATR away from the wick within five bars. Balanced lowers the reaction requirement to half an ATR. Strict requires three aligned swings and a 1.25 ATR reaction.

The newest qualifying second swing wins. Additional touches break ties. Lines disappear after a confirmed break beyond the buffer, deep wick penetration, or when the latest anchor is too old or too far from price. The default projection runs 12 bars past the current candle. Use Show Touches to see how many confirmed swings align with each line. Lines appear only after confirmation and draw back to the first anchor.

## Engineered Liquidity

Open **Indicators → Smart Money → Engineered Liquidity**. Orange BSL marks potential buy-side liquidity above repeated highs. Teal SSL marks potential sell-side liquidity below repeated lows. The number beside a line counts confirmed tests. Candles cannot identify actual resting orders or establish intent.

High Quality is the default. It requires two confirmed swings within 0.2 ATR of one another, at least eight candles apart, with a one-ATR pullback between them and a one-ATR retreat by confirmation. Price must then move back toward the level compared with four candles earlier and come within two ATR. Balanced uses half-ATR reactions and skips the return requirement. Strict requires three swings and 1.25 ATR reactions. ATR uses the previous 14 closed bars.

The nearest eligible pool on each side is drawn back to its first swing after confirmation. A wick through the outer edge retires it when the candle closes. A sweep label requires that the level was visible before the candle, the open was on the original side or at the outer edge, and the close came back through the entire cluster. A breakout alone triggers no sweep alert. Enable Alert On Sweep for notifications. Each side retains its most recent sweep for up to 12 candles by default.

See the [XAGUSD 15-minute replay](tests/liquidity-results.md) for level crossings, reversal rates and limitations.
