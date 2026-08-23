import type {
  ChartRow,
  ForecastMode,
  ForecastPoint,
  ForecastResult,
  Frequency,
  SeriesPoint,
} from "./types";

const MAX_CONTEXT = 512;
const PHI = 0.9;

function mean(xs: number[]): number {
  if (xs.length === 0) return 0;
  return xs.reduce((a, b) => a + b, 0) / xs.length;
}

function std(xs: number[]): number {
  if (xs.length < 2) return 0;
  const m = mean(xs);
  const v = xs.reduce((a, x) => a + (x - m) ** 2, 0) / (xs.length - 1);
  return Math.sqrt(Math.max(v, 0));
}

function acf(y: number[], lag: number): number {
  if (y.length <= lag + 2) return 0;
  const m = mean(y);
  let num = 0;
  let den = 0;
  for (let i = 0; i < y.length; i++) den += (y[i] - m) ** 2;
  if (den === 0) return 0;
  for (let i = lag; i < y.length; i++) num += (y[i] - m) * (y[i - lag] - m);
  return num / den;
}

function seasonalPeriod(frequency: Frequency, n: number): number {
  const candidate = frequency === "hourly" ? 24 : 7;
  if (n < candidate * 2) return 1;
  return candidate;
}

type HwFit = {
  fitted: number[];
  resid: number[];
  level: number;
  trend: number;
  seasons: number[];
  sse: number;
  multiplicative: boolean;
};

function fitHoltWinters(
  y: number[],
  m: number,
  alpha: number,
  beta: number,
  gamma: number,
  phi: number,
  multiplicative: boolean,
): HwFit {
  const n = y.length;
  const seasons = new Array<number>(Math.max(m, 1)).fill(multiplicative ? 1 : 0);
  const nSeasons = m > 1 ? Math.floor(n / m) : 0;

  if (m > 1 && nSeasons >= 2) {
    const averages: number[] = [];
    for (let s = 0; s < nSeasons; s++) {
      let sum = 0;
      for (let i = 0; i < m; i++) sum += y[s * m + i];
      averages.push(sum / m);
    }
    const use = Math.min(nSeasons, 4);
    if (multiplicative) {
      for (let i = 0; i < m; i++) {
        let acc = 0;
        for (let s = 0; s < use; s++) {
          acc += y[s * m + i] / Math.max(averages[s], 1e-9);
        }
        seasons[i] = acc / use;
      }
      const sMean = mean(seasons);
      if (sMean !== 0) for (let i = 0; i < m; i++) seasons[i] /= sMean;
    } else {
      for (let i = 0; i < m; i++) {
        let acc = 0;
        for (let s = 0; s < use; s++) acc += y[s * m + i] - averages[s];
        seasons[i] = acc / use;
      }
      const sMean = mean(seasons);
      for (let i = 0; i < m; i++) seasons[i] -= sMean;
    }
  }

  let level = mean(y.slice(0, Math.max(m, 1)));
  let trend = 0;
  if (m > 1 && n >= m * 2) {
    trend = (mean(y.slice(m, m * 2)) - mean(y.slice(0, m))) / m;
  } else if (n >= 4) {
    trend = (y[n - 1] - y[0]) / Math.max(n - 1, 1);
  }

  const fitted = new Array<number>(n);
  const resid: number[] = [];
  let sse = 0;

  for (let t = 0; t < n; t++) {
    const sIdx = m > 1 ? t % m : 0;
    const s = seasons[sIdx] ?? (multiplicative ? 1 : 0);
    const yhat = multiplicative
      ? (level + phi * trend) * Math.max(s, 1e-6)
      : level + phi * trend + s;
    fitted[t] = yhat;
    const e = y[t] - yhat;
    if (t >= Math.max(m, 4)) {
      resid.push(e);
      sse += e * e;
    }

    if (multiplicative) {
      const newLevel =
        alpha * (y[t] / Math.max(s, 1e-6)) + (1 - alpha) * (level + phi * trend);
      const newTrend = beta * (newLevel - level) + (1 - beta) * phi * trend;
      if (m > 1) {
        seasons[sIdx] = gamma * (y[t] / Math.max(newLevel, 1e-6)) + (1 - gamma) * s;
      }
      level = newLevel;
      trend = newTrend;
    } else {
      const newLevel = alpha * (y[t] - s) + (1 - alpha) * (level + phi * trend);
      const newTrend = beta * (newLevel - level) + (1 - beta) * phi * trend;
      if (m > 1) {
        seasons[sIdx] = gamma * (y[t] - newLevel) + (1 - gamma) * s;
      }
      level = newLevel;
      trend = newTrend;
    }
  }

  return { fitted, resid, level, trend, seasons, sse, multiplicative };
}

function searchFit(y: number[], m: number, preferMultiplicative: boolean): HwFit {
  const alphas = [0.2, 0.35, 0.5, 0.7];
  const betas = [0.05, 0.15, 0.3];
  const gammas = m > 1 ? [0.05, 0.2, 0.4] : [0];
  const modes: boolean[] = preferMultiplicative
    ? [true, false]
    : y.every((v) => v > 0)
      ? [false, true]
      : [false];

  let best: HwFit | null = null;
  for (const multi of modes) {
    if (multi && y.some((v) => v <= 0)) continue;
    for (const a of alphas) {
      for (const b of betas) {
        for (const g of gammas) {
          const fit = fitHoltWinters(y, m, a, b, g, PHI, multi);
          if (!best || fit.sse < best.sse) best = fit;
        }
      }
    }
  }
  return best ?? fitHoltWinters(y, m, 0.4, 0.15, 0.2, PHI, false);
}

function stepMs(points: SeriesPoint[], frequency: Frequency): number {
  if (points.length >= 2) {
    const dts: number[] = [];
    for (let i = 1; i < Math.min(points.length, 24); i++) {
      dts.push(points[i].t - points[i - 1].t);
    }
    dts.sort((a, b) => a - b);
    return dts[Math.floor(dts.length / 2)] || (frequency === "hourly" ? 3600000 : 86400000);
  }
  return frequency === "hourly" ? 3600000 : 86400000;
}

function clampNonNegative(y: number, allowNegative: boolean): number {
  if (allowNegative) return y;
  return Math.max(0, y);
}

function dampedSum(phi: number, h: number): number {
  if (Math.abs(1 - phi) < 1e-9) return h;
  return (phi * (1 - phi ** h)) / (1 - phi);
}

export function forecastSeries(opts: {
  points: SeriesPoint[];
  horizon: number;
  frequency: Frequency;
  mode: ForecastMode;
  allowNegative?: boolean;
}): ForecastResult {
  const allowNegative = opts.allowNegative ?? false;
  const step = stepMs(opts.points, opts.frequency);

  const sorted = [...opts.points]
    .filter((p) => Number.isFinite(p.y) && Number.isFinite(p.t))
    .sort((a, b) => a.t - b.t);

  if (sorted.length < 8) {
    throw new Error("Need at least 8 observations to forecast.");
  }

  const horizon = Math.max(1, Math.min(opts.horizon, 180));
  const mode = opts.mode;
  const holdoutN =
    mode === "backtest" ? Math.min(horizon, Math.floor(sorted.length * 0.25), 90) : 0;
  const cut = sorted.length - holdoutN;
  const contextAll = sorted.slice(0, cut);
  const holdout = sorted.slice(cut);
  const context = contextAll.slice(-MAX_CONTEXT);
  const y = context.map((p) => p.y);

  let m = seasonalPeriod(opts.frequency, y.length);
  if (m > 1 && Math.abs(acf(y, m)) < 0.22) m = 1;

  const preferMulti = y.every((v) => v > 0) && std(y) / Math.max(mean(y), 1e-9) > 0.12;
  const fit = searchFit(y, m, preferMulti);

  const sigma = Math.max(std(fit.resid), Math.abs(mean(y)) * 0.01);
  const last = context[context.length - 1];
  const lastY = last.y;

  const forecast: ForecastPoint[] = [];
  for (let h = 1; h <= horizon; h++) {
    const sIdx = m > 1 ? (context.length + h - 1) % m : 0;
    const s = fit.seasons[sIdx] ?? (fit.multiplicative ? 1 : 0);
    const trendPart = fit.trend * dampedSum(PHI, h);
    let p50 = fit.multiplicative
      ? (fit.level + trendPart) * Math.max(s, 1e-6)
      : fit.level + trendPart + s;

    const width = 1.2816 * sigma * Math.sqrt(h) * (1 + 0.04 * Math.min(h, 48));
    let p10 = p50 - width;
    let p90 = p50 + width;
    p50 = clampNonNegative(p50, allowNegative);
    p10 = clampNonNegative(p10, allowNegative);
    p90 = Math.max(p90, p50);

    const t = last.t + h * step;
    const actual = holdout[h - 1]?.y;
    forecast.push({ t, p10, p50, p90, actual });
  }

  let mape: number | null = null;
  let smape: number | null = null;
  if (mode === "backtest" && holdout.length > 0) {
    const pairs = forecast
      .slice(0, holdout.length)
      .map((f, i) => ({ y: holdout[i].y, yhat: f.p50 }))
      .filter((p) => Math.abs(p.y) > 1e-9);
    if (pairs.length) {
      mape = mean(pairs.map((p) => Math.abs(p.y - p.yhat) / Math.abs(p.y))) * 100;
      smape =
        mean(
          pairs.map(
            (p) => (2 * Math.abs(p.y - p.yhat)) / (Math.abs(p.y) + Math.abs(p.yhat) + 1e-9),
          ),
        ) * 100;
    }
  } else if (fit.resid.length > 4) {
    const tail = y.slice(-fit.resid.length);
    const fittedTail = fit.fitted.slice(-fit.resid.length);
    const pairs = tail
      .map((v, i) => ({ y: v, yhat: fittedTail[i] }))
      .filter((p) => Math.abs(p.y) > 1e-9);
    if (pairs.length) {
      mape = mean(pairs.map((p) => Math.abs(p.y - p.yhat) / Math.abs(p.y))) * 100;
    }
  }

  const peak = forecast.reduce((a, p) => (p.p50 > a.y ? { t: p.t, y: p.p50 } : a), {
    t: forecast[0].t,
    y: forecast[0].p50,
  });
  const trough = forecast.reduce((a, p) => (p.p50 < a.y ? { t: p.t, y: p.p50 } : a), {
    t: forecast[0].t,
    y: forecast[0].p50,
  });

  const firstHalf = mean(y.slice(0, Math.max(1, Math.floor(y.length / 2))));
  const secondHalf = mean(y.slice(Math.floor(y.length / 2)));
  const trendPct = firstHalf !== 0 ? ((secondHalf - firstHalf) / Math.abs(firstHalf)) * 100 : 0;
  const seasonality = m > 1 ? Math.min(1, Math.max(0, Math.abs(acf(y, m)))) : 0;
  const end = forecast[forecast.length - 1];

  return {
    history: context,
    forecast,
    now: last.t,
    metrics: {
      mape,
      smape,
      trendPct,
      seasonality,
      peak,
      trough,
      nextChangePct: lastY !== 0 ? ((forecast[0].p50 - lastY) / Math.abs(lastY)) * 100 : 0,
      lastValue: lastY,
      horizonEnd: end.p50,
      bandWidthPct: end.p50 !== 0 ? ((end.p90 - end.p10) / Math.abs(end.p50)) * 100 : 0,
      contextPoints: context.length,
    },
    model: {
      name: "Timesight FM",
      seasonalPeriod: m,
      method: fit.multiplicative ? "multiplicative" : "additive",
      latencyMs: 0,
      damped: true,
    },
  };
}

export function toChartRows(result: ForecastResult): ChartRow[] {
  const rows: ChartRow[] = result.history.map((p) => ({
    t: p.t,
    observed: p.y,
    holdout: null,
    p10: null,
    p50: null,
    p90: null,
    bandBase: null,
    bandWidth: null,
  }));
  const last = result.history[result.history.length - 1];
  if (last) {
    rows[rows.length - 1] = {
      t: last.t,
      observed: last.y,
      holdout: last.y,
      p10: last.y,
      p50: last.y,
      p90: last.y,
      bandBase: last.y,
      bandWidth: 0,
    };
  }
  for (const p of result.forecast) {
    rows.push({
      t: p.t,
      observed: null,
      holdout: p.actual ?? null,
      p10: p.p10,
      p50: p.p50,
      p90: p.p90,
      bandBase: p.p10,
      bandWidth: Math.max(0, p.p90 - p.p10),
    });
  }
  return rows;
}
