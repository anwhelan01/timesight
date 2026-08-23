# Architecture

Timesight is a single-page studio. Forecasts run in the browser. The only server call is the optional Grok briefing.

```mermaid
flowchart LR
  subgraph ui [Studio]
    Domains[Domain picker]
    Controls[Horizon / mode / scenario]
    Paste[CSV paste]
    Chart[Quantile chart]
    Metrics[MAPE / peak / band]
    BriefBtn[Write brief]
  end

  subgraph core [Client engine]
    CSV[parseCsv]
    Data[Sample datasets]
    Scen[applyScenario]
    FM[forecastSeries]
    Rows[toChartRows]
  end

  subgraph server [Server]
    Brief[briefForecast]
    XAI[xAI chat completions]
  end

  Domains --> Data
  Paste --> CSV
  Data --> Scen
  CSV --> Scen
  Controls --> Scen
  Scen --> FM
  FM --> Rows --> Chart
  FM --> Metrics
  BriefBtn --> Brief --> XAI
```

## Source map

| Path | Role |
| --- | --- |
| `src/routes/index.tsx` | `/` → `<Studio />` |
| `src/routes/__root.tsx` | Document shell, fonts, favicon |
| `src/components/studio/studio.tsx` | State, layout, paste, briefing |
| `src/components/studio/forecast-chart.tsx` | Recharts composed chart |
| `src/lib/forecast/engine.ts` | Holt–Winters + quantiles |
| `src/lib/forecast/datasets.ts` | Four seeded sample series |
| `src/lib/forecast/csv.ts` | Paste parser + frequency detect |
| `src/lib/forecast/format.ts` | Compact numbers, UTC ticks |
| `src/lib/forecast/types.ts` | Shared types |
| `src/lib/forecast/brief.ts` | `createServerFn` → Grok |
| `src/styles.css` | Design tokens |
| `src/lib/og/site.json` | Share-card title |
| `public/og.jpg` | 1200×630 card |
| `public/favicon.svg` | Tab icon |

Auth and Postgres helpers exist under `src/lib/auth` and `src/lib/db` as platform wiring. **This app does not use accounts or a database.** Series never leave the tab except as compact stats when you click Write brief.

## Data flow

1. Pick a domain *or* parse CSV → `SeriesPoint[]`.
2. `applyScenario` mutates a copy of the recent window (samples only).
3. `forecastSeries({ points, horizon, frequency, mode })` returns history, forecast, metrics, model card.
4. `toChartRows` stitches observed + p10/p50/p90 + optional holdout actuals for Recharts.
5. Changing horizon, mode, scenario, or domain recomputes in `useMemo`. There is no “run” button for the engine.

## Modes

**Forward** — context is the full series (capped at 512). Forecast extends past the last timestamp.

**Backtest** — the last `min(horizon, 25% of n, 90)` points are held out. The engine never sees them. The chart overlays actuals on the forecast window. MAPE is computed on that tail.

## Design

Dark near-black field, one cool silver accent, Instrument Serif + IBM Plex Sans / Mono. Tokens in `@theme` (`src/styles.css`). Chart colours:

- `--color-chart-history` — observed
- `--color-chart-forecast` — p50 + band

No accounts, no persisted custom series. Refresh restores the samples.

## Environment

| Variable | Where | Used for |
| --- | --- | --- |
| `XAI_API_KEY` | server | Briefing only |

Do not expose it as `VITE_*`. See `.env.example`.
