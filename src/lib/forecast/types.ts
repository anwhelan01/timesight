export type Frequency = "hourly" | "daily";

export type DomainId = "sales" | "prices" | "traffic" | "energy" | "custom";

export type ForecastMode = "forward" | "backtest";

export type Scenario = "baseline" | "promo" | "shock" | "outage";

export type SeriesPoint = {
  t: number;
  y: number;
};

export type ForecastPoint = {
  t: number;
  p10: number;
  p50: number;
  p90: number;
  actual?: number;
};

export type Dataset = {
  id: DomainId;
  name: string;
  shortName: string;
  unit: string;
  unitPrefix: string;
  frequency: Frequency;
  description: string;
  contextLabel: string;
  points: SeriesPoint[];
};

export type ForecastMetrics = {
  mape: number | null;
  smape: number | null;
  trendPct: number;
  seasonality: number;
  peak: { t: number; y: number };
  trough: { t: number; y: number };
  nextChangePct: number;
  lastValue: number;
  horizonEnd: number;
  bandWidthPct: number;
  contextPoints: number;
};

export type ForecastModel = {
  name: string;
  seasonalPeriod: number;
  method: "additive" | "multiplicative";
  latencyMs: number;
  damped: boolean;
};

export type ForecastResult = {
  history: SeriesPoint[];
  forecast: ForecastPoint[];
  now: number;
  metrics: ForecastMetrics;
  model: ForecastModel;
};

export type ChartRow = {
  t: number;
  observed: number | null;
  holdout: number | null;
  p10: number | null;
  p50: number | null;
  p90: number | null;
  bandBase: number | null;
  bandWidth: number | null;
};
