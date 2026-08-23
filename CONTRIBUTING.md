# Contributing

## Dev

```bash
npm install
npm run dev
```

`npm run typecheck` and `npm run build` should stay green.

## Layout of changes

- Engine behaviour → `src/lib/forecast/engine.ts` plus [docs/forecast-engine.md](docs/forecast-engine.md)
- Samples → `src/lib/forecast/datasets.ts`
- CSV rules → `src/lib/forecast/csv.ts` plus [docs/csv.md](docs/csv.md)
- Studio chrome → `src/components/studio/` and tokens in `src/styles.css`

Keep the engine univariate and zero-shot. Do not add a training loop or hide MAPE.

## Commit style

Short imperative subject. Example: `Widen hourly band with horizon`.
