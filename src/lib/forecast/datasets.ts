import type { Dataset, DomainId, Frequency, Scenario, SeriesPoint } from "./types";

function mulberry32(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function randn(rng: () => number): number {
  let u = 0;
  let v = 0;
  while (u === 0) u = rng();
  while (v === 0) v = rng();
  return Math.sqrt(-2.0 * Math.log(u)) * Math.cos(2.0 * Math.PI * v);
}

const END_DAILY = Date.UTC(2026, 7, 22, 12, 0, 0);
const END_HOURLY = Date.UTC(2026, 7, 22, 23, 0, 0);
const DAY = 86400000;
const HOUR = 3600000;

function dailySeries(n: number, seed: number, fn: (i: number, dow: number, rng: () => number) => number): SeriesPoint[] {
  const rng = mulberry32(seed);
  const start = END_DAILY - (n - 1) * DAY;
  const points: SeriesPoint[] = [];
  for (let i = 0; i < n; i++) {
    const t = start + i * DAY;
    const dow = new Date(t).getUTCDay();
    points.push({ t, y: fn(i, dow, rng) });
  }
  return points;
}

function hourlySeries(
  days: number,
  seed: number,
  fn: (i: number, hour: number, dow: number, rng: () => number) => number,
): SeriesPoint[] {
  const rng = mulberry32(seed);
  const n = days * 24;
  const start = END_HOURLY - (n - 1) * HOUR;
  const points: SeriesPoint[] = [];
  for (let i = 0; i < n; i++) {
    const t = start + i * HOUR;
    const d = new Date(t);
    points.push({ t, y: fn(i, d.getUTCHours(), d.getUTCDay(), rng) });
  }
  return points;
}

const HOUR_TRAFFIC = [
  0.22, 0.18, 0.16, 0.15, 0.17, 0.28, 0.55, 0.82, 1.05, 1.12, 1.08, 1.02, 0.98, 1.06, 1.14,
  1.18, 1.08, 0.88, 0.62, 0.48, 0.4, 0.34, 0.28, 0.24,
];

const HOUR_LOAD = [
  0.68, 0.64, 0.62, 0.61, 0.63, 0.7, 0.82, 0.92, 0.9, 0.86, 0.84, 0.85, 0.87, 0.88, 0.9, 0.93,
  0.97, 1.0, 0.99, 0.94, 0.88, 0.82, 0.76, 0.72,
];

function buildSales(): SeriesPoint[] {
  const weekly = [0.72, 0.84, 0.9, 0.94, 1.02, 1.32, 1.2];
  return dailySeries(182, 42, (i, dow, rng) => {
    const trend = 1 + 0.00115 * i;
    const promo = i % 28 === 18 || i % 28 === 19 ? 1.48 : 1;
    const season = 1 + 0.09 * Math.sin((i / 182) * Math.PI);
    const noise = 1 + (rng() * 2 - 1) * 0.065;
    return Math.round(18420 * weekly[dow] * trend * promo * season * noise);
  });
}

function buildPrices(): SeriesPoint[] {
  const rng = mulberry32(77);
  let p = 96840;
  const n = 182;
  const start = END_DAILY - (n - 1) * DAY;
  const points: SeriesPoint[] = [];
  for (let i = 0; i < n; i++) {
    const t = start + i * DAY;
    const vol = 0.016 + 0.014 * Math.abs(Math.sin(i / 13));
    const shock = rng() < 0.025 ? (rng() < 0.45 ? -0.055 : 0.048) : 0;
    p *= Math.exp(0.00035 - (vol * vol) / 2 + vol * randn(rng)) * (1 + shock);
    points.push({ t, y: Math.round(p * 100) / 100 });
  }
  return points;
}

function buildTraffic(): SeriesPoint[] {
  const nHours = 21 * 24;
  return hourlySeries(21, 19, (i, hour, dow, rng) => {
    const weekend = dow === 0 || dow === 6 ? 0.6 : 1;
    const fridayEve = dow === 5 && hour >= 17 ? 0.82 : 1;
    const launch = i >= nHours - 86 && i <= nHours - 52 ? 1.38 : 1;
    const trend = 1 + i * 0.00018;
    const noise = 1 + (rng() * 2 - 1) * 0.055;
    return Math.round(92000 * HOUR_TRAFFIC[hour] * weekend * fridayEve * launch * trend * noise);
  });
}

function buildEnergy(): SeriesPoint[] {
  return hourlySeries(21, 11, (i, hour, dow, rng) => {
    const weekend = dow === 0 || dow === 6 ? 0.87 : 1;
    const heat = 1 + 0.055 * Math.sin(((i / 24 - 5) / 21) * Math.PI);
    const noise = 1 + randn(rng) * 0.018;
    return Math.round(25120 * HOUR_LOAD[hour] * weekend * heat * noise);
  });
}

export const DATASETS: Record<Exclude<DomainId, "custom">, Dataset> = {
  sales: {
    id: "sales",
    name: "Flagship SKU revenue",
    shortName: "Sales",
    unit: "",
    unitPrefix: "$",
    frequency: "daily",
    description: "Daily GMV on a hero retail SKU. Weekend peaks, a promo every four weeks, a slow climb into the season.",
    contextLabel: "182 days · daily",
    points: buildSales(),
  },
  prices: {
    id: "prices",
    name: "Bitcoin",
    shortName: "Prices",
    unit: "",
    unitPrefix: "$",
    frequency: "daily",
    description: "BTC-USD daily close. Drift and clustered volatility — little weekly season to lean on.",
    contextLabel: "182 days · daily",
    points: buildPrices(),
  },
  traffic: {
    id: "traffic",
    name: "Product traffic",
    shortName: "Traffic",
    unit: "req/h",
    unitPrefix: "",
    frequency: "hourly",
    description: "Hourly edge requests. Office-hour ramps, quiet weekends, a launch bump last week.",
    contextLabel: "21 days · hourly",
    points: buildTraffic(),
  },
  energy: {
    id: "energy",
    name: "North grid load",
    shortName: "Energy",
    unit: "MW",
    unitPrefix: "",
    frequency: "hourly",
    description: "Regional demand in megawatts. Evening peaks, Sunday troughs, a mild mid-period heat lift.",
    contextLabel: "21 days · hourly",
    points: buildEnergy(),
  },
};

export const DOMAIN_ORDER: Exclude<DomainId, "custom">[] = ["sales", "prices", "traffic", "energy"];

export function applyScenario(
  points: SeriesPoint[],
  scenario: Scenario,
  frequency: Frequency,
): SeriesPoint[] {
  if (scenario === "baseline") return points;
  const copy = points.map((p) => ({ ...p }));
  const n = copy.length;
  if (scenario === "promo") {
    const k = frequency === "hourly" ? 48 : 5;
    for (let i = Math.max(0, n - k); i < n; i++) copy[i].y *= 1.38;
  } else if (scenario === "shock") {
    const k = frequency === "hourly" ? 36 : 4;
    for (let i = Math.max(0, n - k); i < n; i++) copy[i].y *= 0.72;
  } else if (scenario === "outage") {
    const k = frequency === "hourly" ? 10 : 2;
    for (let i = Math.max(0, n - k); i < n; i++) copy[i].y *= 0.18;
  }
  return copy;
}
