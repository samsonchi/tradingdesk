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

## Trade notes

Draw a Long Position or Short Position, or select an existing one, to open **Trade notes** on the left. The timestamp refers to the entry point in UTC. Write the rationale and select any combination of indicators and other confluences. Visible indicators appear first. Search by name or abbreviation, or type a custom reason and choose **Add**. Remove a selection with its × button.

Edits autosave in this browser with the drawing. **Done** closes the panel. Layout JSON exports include the notes and tags, so review them before sharing. Duplicating or pasting a position starts a blank note. Deleting the drawing also removes its note, and undo restores both. Paper trading orders are separate from these chart drawings.

## Order blocks, breaker blocks and fair value gaps

Open an indicator's settings to choose **High Quality** (default, 75/100), Balanced (60), Strict (85) or All (original detection and separate limits). Filtered modes rank active zones by score, then recency. The defaults allow two order blocks, one breaker and two gaps per direction. Overlap removal keeps the stronger zone when two same-direction zones of the same indicator overlap by at least 60% of the narrower zone.

New signals use closed candles. Once confirmed, order blocks extend back to their source candle, breakers to the original order block candle, and gaps to the middle candle of the three-candle pattern. Touches count only from the bar after confirmation. Alert On Touch watches the live candle against confirmed zones. Fresh Only excludes any touched zone. Hide Mitigated excludes zones penetrated halfway. Further settings control score labels, liquidity sweeps, displacement and agreement with completed 4× timeframe swings.

Displacement defaults to a directional body at least 0.8 times the prior 14-bar mean true range (ATR) and 60% of candle range. Gaps must span at least 0.15 ATR. Order blocks use the last opposing candle before a swing break. Breakers require a parent scoring at least 75, a close at least 0.15 ATR through it and an opposing swing break in the same reversal. Scores reflect confluence and freshness. See the [backtest results and reproduction steps](tests/zone-results.md).

## Support & Resistance

Choose **Indicators → Trend → Support & Resistance**. Horizontal levels start at the original swing after confirmation. The label counts distinct qualifying reactions. The band spans half the 14-bar average true range (ATR) at the original swing. It stays fixed until a close through the far edge invalidates it. Alert On Touch can notify you when live price enters the band.

High Quality defaults to two confirmed swings at least eight bars apart, each followed by a close at least 1.25 ATR away within four bars. Balanced requires one reaction of one ATR. Strict requires three reactions of 1.5 ATR each. The indicator ranks levels by reaction count, strength, recency and distance, suppresses neighboring levels and allows up to two per side by default. Hide the shading or labels, adjust the limits or switch off either side independently.

For the XAGUSD 15-minute replay from January 2 through December 15, 2026, run `node tests/support-resistance-backtest.js /tmp/td-xag-year.json` with the local Deriv history including 414 warm-up bars. The first visible retest after confirmation had to move one ATR from the near edge within 20 more bars before a close through the far edge. Earlier hidden touches disqualified a retest. Only the close counted for favorable movement on the touch bar. Breaks took priority on ambiguous bars. Balanced recorded 708/1,453 hits, High Quality 123/264 and Strict 12/28. The spacing rule was refined on this sample. These descriptive results measure reactions, not profitability.

## Auto Trendlines

Choose **Indicators → Trend → Auto Trendlines**. It draws at most one rising support line and one falling resistance line. High Quality requires two confirmed swings at least ten bars apart by default, each followed by a close at least one ATR away from the wick within five bars. Balanced lowers the reaction requirement to half an ATR. Strict requires three aligned swings and a 1.25 ATR reaction.

The newest qualifying second swing wins. Additional touches break ties. Lines disappear after a confirmed break beyond the buffer, deep wick penetration, or when the latest anchor is too old or too far from price. The default projection runs 12 bars past the current candle. Use Show Touches to see how many confirmed swings align with each line. Lines appear only after confirmation and draw back to the first anchor.

## Engineered Liquidity

Open **Indicators → Smart Money → Engineered Liquidity**. Orange BSL marks potential buy-side liquidity above repeated highs. Teal SSL marks potential sell-side liquidity below repeated lows. The number beside a line counts confirmed tests. Candles cannot identify actual resting orders or establish intent.

High Quality is the default. It requires two confirmed swings within 0.2 ATR of one another, at least eight candles apart, with a one-ATR pullback between them and a one-ATR retreat by confirmation. Price must then move back toward the level compared with four candles earlier and come within two ATR. Balanced uses half-ATR reactions and skips the return requirement. Strict requires three swings and 1.25 ATR reactions. ATR uses the previous 14 closed bars.

The nearest eligible pool on each side is drawn back to its first swing after confirmation. A wick through the outer edge retires it when the candle closes. A sweep label requires that the level was visible before the candle, the open was on the original side or at the outer edge, and the close came back through the entire cluster. A breakout alone triggers no sweep alert. Enable Alert On Sweep for notifications. Each side retains its most recent sweep for up to 12 candles by default.

See the [XAGUSD 15-minute replay](tests/liquidity-results.md) for level crossings, reversal rates and limitations.

## Independent ICT confirmations

Open **Indicators → Smart Money** and search by abbreviation. Add any combination and use each row's eye to toggle it. Each indicator has its own bullish and bearish visibility, colors, maximum displayed signals (four by default), and optional Alert On Signal. Signals use closed candles. Lines and boxes draw back to the source after confirmation. Replay does not issue alerts.

- **CISD** tracks the first open of a run of at least two consecutive up or down candles. A close across that price in the opposite direction within six bars confirms the shift. Require Sweep optionally checks that the run exceeded the preceding range.
- **IFVG** starts with a three-candle imbalance at least 0.15 ATR wide. Its first close through the opposite edge must have a directional body of at least 0.5 ATR within 80 bars. The box begins at the middle candle. A close back through the other side retires it.
- **SMT Divergence** compares consecutive confirmed highs or lows against the other market's extremes in matching windows. Opposite moves across the two swings qualify. Both windows and the intervening bars must have matching timestamps. The default four-bar swing length requires four more closed bars after the second pivot. Use candle intervals. Auto pairs XAGUSD with XAUUSD, EURUSD with GBPUSD, and Binance BTCUSDT with ETHUSDT in either direction. For other markets set Comparison Symbol to a feed symbol such as `frxXAUUSD` or `BINANCE:ETHUSDT`. No Compare overlay is needed.
- **MSS with Displacement** requires the first close through a confirmed swing against the prevailing direction, inferred from swing structure or a prior break. The default break margin is 0.1 ATR. The body must span at least 0.8 ATR and 60% of the candle range. Continuation breaks do not qualify.

ATR uses the previous 14 completed candles. These rules identify chart patterns and have no calibrated probability of success.

## Candle Range Theory (CRT)

Under **Indicators → Smart Money**, choose **Candle Range Theory (CRT)**. The default uses four-hour ranges aligned to UTC. Set Timeframe to Chart to use the chart candles directly. On a 1h or smaller chart, use New York 5pm to build 4h, daily or weekly candles around the New York trading day, including daylight saving changes. Four-hour candles then begin at 01, 05, 09, 13, 17 and 21 local time.

1. **C1** sets the full wick-to-wick range. CRH and CRL are its high and low.
2. **C2** must trade past just one edge and close strictly inside C1. A low sweep gives a bullish setup, a high sweep a bearish one. The label points back to the sweep extreme. Confirmation and optional alerts wait for C2 to close.
3. **C3** tracks expansion toward the midpoint and opposite range edge. A midpoint already passed at the C2 close gets no fresh credit. A wick beyond C2's extreme invalidates the setup. If both extremes are crossed in one chart bar, order is ambiguous. A setup still unresolved at the C3 close expires by default. Select Until resolved to follow it longer.

The chart shows fewer labels when the range spans fewer than eight chart bars. The legend reports the latest displayed outcome. This version always requires a close inside, including on layouts that used the old optional setting. Earlier saved display limits are preserved. Use Defaults to reset to three recent setups.
