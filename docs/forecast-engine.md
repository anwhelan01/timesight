# Forecast engine

Module: [`src/lib/forecast/engine.ts`](../src/lib/forecast/engine.ts)

Timesight FM is a **damped Holt–Winters** smoother with a small hyperparameter grid and residual-scale quantile bands. It is zero-shot: the same procedure on every series, no learned weights.

## Constants

| Name | Value | Meaning |
| --- | --- | --- |
| `MAX_CONTEXT` | 512 | Fit on the most recent points only |
| `PHI` | 0.9 | Trend damping — stops wild linear extrapolation |

## Pipeline

### 1. Clean

- Drop non-finite `t` / `y`
- Sort by time
- Reject series shorter than 8 observations
- Cap horizon at 180 steps

### 2. Split (backtest only)

```text
holdoutN = min(horizon, floor(n * 0.25), 90)
context  = series[0 : n - holdoutN]   // then slice to last 512
holdout  = series[n - holdoutN :]
```

Forward mode uses `holdoutN = 0`.

### 3. Season

| Frequency | Candidate period `m` |
| --- | --- |
| hourly | 24 |
| daily | 7 |

If there are fewer than `2m` points, `m = 1` (Holt, no season).

If `|acf(y, m)| < 0.22`, season is **disabled**. Bitcoin usually falls through here; grid load does not.

### 4. Fit

Holt–Winters with damping φ on the trend. Level / trend / season update each step.

Grid (SSE on post-warmup residuals):

- α ∈ {0.2, 0.35, 0.5, 0.7}
- β ∈ {0.05, 0.15, 0.3}
- γ ∈ {0.05, 0.2, 0.4} when `m > 1`, else `{0}`
- form: multiplicative preferred when all `y > 0` and CV > 0.12; otherwise additive first, multiplicative as fallback if still positive

Initialization uses up to the first four seasons for seasonal indices, and the difference of the first two seasonal means for trend.

### 5. Forecast

For step `h = 1 … H`:

```text
trendPart = trend * φ (1 − φ^h) / (1 − φ)
p50 = multiplicative
        ? (level + trendPart) * season[(n+h-1) mod m]
        :  level + trendPart + season[(n+h-1) mod m]

width = 1.2816 * σ * sqrt(h) * (1 + 0.04 * min(h, 48))
p10 = p50 − width
p90 = p50 + width
```

`1.2816` is the standard-normal 90% one-sided quantile, so p10–p90 is an 80% band under a normal residual assumption. `σ` is the residual standard deviation, floored at 1% of `|mean(y)|`.

Sales, traffic, and energy clip at 0. Prices (`allowNegative`) do not.

### 6. Metrics

| Metric | Forward | Backtest |
| --- | --- | --- |
| MAPE | mean \|y − ŷ\| / \|y\| on in-sample residuals | same, vs holdout actuals |
| sMAPE | — | two-sided, backtest only |
| Next step | (first p50 − last y) / \|last y\| | same |
| Horizon peak / trough | argmax / argmin of p50 | same |
| Band width | (p90 − p10) / \|p50\| at the last step | same |
| Trend % | second-half mean vs first-half mean of context | same |
| Seasonality | clipped \|acf\| at lag m | same |

## Why this, not TimesFM

Google TimesFM is a decoder-only foundation model pretrained on 100B+ time points. It cannot run in this browser tab.

Holt–Winters with damping is the classical method behind a large share of industry short-horizon forecasts. The grid is small enough to feel instant on 500 points and still pick up:

- daily load curves (m = 24)
- weekly retail (m = 7)
- trend without exploding on a random-walk price series (φ = 0.9, season often off)

Treat the numbers as a **workbench**, not a production SLA.

## Extending

- New domain → add a builder in `datasets.ts` and an entry in `DOMAIN_ORDER`.
- New season (e.g. 48 half-hours) → extend `seasonalPeriod`.
- Covariates (promo flags, temperature) are **not** in the engine. TimesFM 2.5’s XReg is the analogue; this engine is univariate.
