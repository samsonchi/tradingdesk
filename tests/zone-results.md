# Zone filter backtest

The test uses Backtesting.py sample candles for [EUR/USD hourly](https://github.com/kernc/backtesting.py/blob/master/backtesting/test/EURUSD.csv) and [GOOG daily](https://github.com/kernc/backtesting.py/blob/master/backtesting/test/GOOG.csv). I used the first half of each file for calibration and froze the rules before evaluating the second half. EUR/USD has 5,000 bars with evaluation from 2017-09-12 13:00 through 2018-02-07. GOOG has 2,148 bars with evaluation from 2008-11-21 through 2013-03-01. The final 20 bars are reserved for following up earlier signals.

## Held-out results

Each cell shows hits / first touches. The change uses unrounded rates.

| Indicator | Original | High Quality | Change in percentage points |
|---|---:|---:|---:|
| Order blocks | 46/80 (57.5%) | 13/21 (61.9%) | +4.4 |
| Breakers | 34/72 (47.2%) | 4/6 (66.7%) | +19.4 |
| Fair value gaps | 185/791 (23.4%) | 17/31 (54.8%) | +31.5 |
| All touches | 265/943 (28.1%) | 34/58 (58.6%) | +30.5 |

| Market | Indicator | Original | High Quality |
|---|---|---:|---:|
| EUR/USD 1h | OB | 34/57 | 11/16 |
| EUR/USD 1h | BB | 28/51 | 4/6 |
| EUR/USD 1h | FVG | 104/459 | 15/27 |
| GOOG 1d | OB | 12/23 | 2/5 |
| GOOG 1d | BB | 6/21 | No touches |
| GOOG 1d | FVG | 81/332 | 2/4 |

Across all three indicators, the average number of visible zones per chart fell from about 27 to 2. The original sample was 84% gaps, versus 53% after filtering. This change in mix affects the pooled result. The filter also missed many successful reactions. Six breaker touches give little evidence of repeatable performance. GOOG order blocks declined from 52.2% to 40%. These two histories do not establish results on Deriv, other markets or current conditions.

| Mode | Invalidations | Timeouts | Mean favorable move (ATR) | Mean adverse move (ATR) |
|---|---:|---:|---:|---:|
| Original | 671 (71.2%) | 7 | 0.51 | 0.85 |
| High Quality | 24 (41.4%) | 0 | 0.92 | 0.88 |

Scores of 75, 80, 85, 90 and 100 recorded 22/38, 1/2, 6/9, 4/8 and 1/1 hits respectively. Treat scores as counts of weighted confirmations. This sample does not establish a reliable probability at each score.

## Method

- At each step, run the chart code on up to 1,500 preceding closed bars. Count only visible zones on their first subsequent price overlap. Ignore zones previously touched while hidden. All uses the original defaults of three per direction for each block indicator and 30 gaps overall.
- Measure from the near edge using the mean true range of the preceding 14 bars. A hit reaches one ATR in the expected direction before invalidation, by the end of the next 20 bars. The touch candle can qualify only by its close. Later candles use highs and lows. A close through the far edge invalidates a block. A full fill invalidates a gap. Invalidation takes priority when both events occur on one bar. Timeouts count as misses.
- Excursions are candle-based approximations until the event ends, including adverse movement on the terminal candle. Overlapping events can be correlated. This measures price reactions and does not simulate executions, fees, spreads or profit.
- Calibration initially yielded no qualifying breaker touches. The final version permits structure confirmation up to five candles after failure, rejects an intervening retest and weights the qualified parent and reversal more heavily. Gap scoring also rewards width relative to volatility. Calibration results were 273/809 original and 29/49 filtered.

## Reproduce

Supply chronological CSVs with a header and date or UTC datetime, open, high, low, close columns, followed by optional volume. Run with Node.js 22 from the project root.

```sh
node --test tests/zones.test.js
node tests/backtest.js --train EURUSD.csv GOOG.csv
node tests/backtest.js EURUSD.csv GOOG.csv
```

SHA-256 of the local Backtesting.py sample files used

```
81e977905a006cc8fbc034ebdb83c999a8ed6ba00191dc7ea5ef5b386fb74a82  EURUSD.csv
60e961a567490b157f71888df9e6afb36190a34a40a6286aa38988e2343f1b1a  GOOG.csv
```
