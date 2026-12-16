# Engineered Liquidity on XAGUSD 15m

The replay used Deriv frxXAGUSD candles and the indicator's default settings in each mode. January through June 2026 informed the return-toward-level filter. July 1 through December 15, 2026 UTC was reserved for evaluating this indicator. Those later prices were previously used for a separate trendline study. There were 10,787 candles in the evaluation period.

| Mode | Crossed within 40 bars | Equally distant opposite level crossed | Pool crossed first | Reversal after a confirmed sweep |
|---|---:|---:|---:|---:|
| Balanced | 107/164 (65.2%) | 64.0% | 47.6% | 19/48 (39.6%) |
| High Quality | 78/107 (72.9%) | 68.2% | 51.4% | 12/34 (35.3%) |
| Strict | 7/9 (77.8%) | 55.6% | 44.4% | 0/2 (0%) |

High Quality displayed a level on 1,503 of 10,747 eligible candles. The small difference from the opposite level and the weak sweep reversal results give limited evidence of directional value. Strict had too few observations to rank confidently. A high crossing rate can simply reflect a level close to price. Neither crossing nor reversal rates estimate trading profitability.

## Definitions

- Recompute the chart before each bar with only closed candles. Count each first display by side, level and confirmation timestamp. Count a crossing when the high exceeds BSL or the low falls below SSL within the next 40 trading candles, even if the chart later replaces the level. Gaps through count. Reserve the final 40 bars for follow-up.
- Compare with a level the same distance on the other side of the previous close. Both can be reached. For the first-crossing column, the opposite level touching first or in the same candle and neither crossing all count as misses.
- Separately, evaluate each confirmed sweep alert. A reversal requires price to move one ATR away from the swept side from the sweep close before moving one ATR in the other direction, within the next 20 bars. Ties and timeouts count as misses. Sweep alerts are evaluated independently of the 40-bar target window.
- Events can overlap. Strict and High Quality also select different distances and numbers of levels. The rates do not establish a reliable improvement or measure the presence of actual orders.

Run with a chronological array of Deriv candles containing epoch in seconds and open, high, low and close. Include 254 warm-up bars. Split request-boundary candles are merged by 15-minute bucket.

```sh
node tests/liquidity-backtest.js /tmp/td-xag-year.json 2026-07-01 2026-12-16
node --test tests/*.test.js
```

The local input file has SHA-256 437ec6d434505ab7be8985aed52fec1f7fe955c4661fbc46d37141d8b64a15e5.
