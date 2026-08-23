# CSV input

Paste is in the studio header (**Paste series**). Parser: [`src/lib/forecast/csv.ts`](../src/lib/forecast/csv.ts).

## Shape

```text
date,value
2026-06-28,839
2026-06-29,1085
```

- Column 1 = time, column 2 = numeric value. Extra columns are ignored.
- Separators: comma, semicolon, or tab.
- Header row is optional. If the first row is not a date + number, it is skipped.
- Quotes around cells are stripped. Thousands separators in numbers (`1,840`) are stripped.

## Time

Accepted:

- ISO date `YYYY-MM-DD` (UTC midnight)
- ISO datetime `YYYY-MM-DDTHH:mm:ssZ` (or any string `Date.parse` accepts)
- Unix **seconds** (10 digits) or **milliseconds** (13 digits)

Rows sort by `t`. Duplicate timestamps keep the **last** value.

## Frequency

Median gap across the first ~40 steps:

| Median Δt | Frequency | Default season | Default horizon |
| --- | --- | --- | --- |
| < 3 hours | `hourly` | 24 | 48 |
| otherwise | `daily` | 7 | 14 |

## Limits

| Rule | Value |
| --- | --- |
| Minimum observations | 8 |
| Maximum observations | 2,000 (older points dropped) |
| Empty / unparsable lines | skipped |

Under 8 valid rows the UI toasts an error and keeps the previous series.

## Example

[`docs/examples/dummy-sales.csv`](examples/dummy-sales.csv) — 56 daily dummy shop sales, weekend peaks, a two-day promo around 19–20 July.

## Scenarios

Promo / shock / outage only apply to the **built-in samples**. A pasted custom series always forecasts the numbers you gave (Baseline).
