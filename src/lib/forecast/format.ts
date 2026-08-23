import type { Frequency } from "./types";

export function formatValue(n: number, compact = true): string {
  const abs = Math.abs(n);
  const sign = n < 0 ? "-" : "";
  if (!Number.isFinite(n)) return "—";
  if (compact) {
    if (abs >= 1_000_000) return `${sign}${(abs / 1_000_000).toFixed(abs >= 10_000_000 ? 1 : 2)}M`;
    if (abs >= 10_000) return `${sign}${(abs / 1_000).toFixed(abs >= 100_000 ? 0 : 1)}k`;
    if (abs >= 1000) return `${sign}${abs.toLocaleString("en-US", { maximumFractionDigits: 0 })}`;
    if (abs >= 100) return `${sign}${abs.toFixed(0)}`;
    if (abs >= 10) return `${sign}${abs.toFixed(1)}`;
    return `${sign}${abs.toFixed(2)}`;
  }
  if (abs >= 100) return `${sign}${abs.toLocaleString("en-US", { maximumFractionDigits: 0 })}`;
  return `${sign}${abs.toLocaleString("en-US", { maximumFractionDigits: 2 })}`;
}

export function formatUnitValue(n: number, prefix: string, unit: string, compact = true): string {
  const core = formatValue(n, compact);
  if (prefix) return `${prefix}${core}`;
  if (unit) return `${core} ${unit}`;
  return core;
}

export function formatAxisTick(n: number, prefix = ""): string {
  if (!Number.isFinite(n)) return "";
  const abs = Math.abs(n);
  const sign = n < 0 ? "-" : "";
  if (abs >= 1_000_000) return `${sign}${prefix}${(abs / 1_000_000).toFixed(1)}M`;
  if (abs >= 10_000) return `${sign}${prefix}${Math.round(abs / 1_000)}k`;
  if (abs >= 1_000) return `${sign}${prefix}${(abs / 1_000).toFixed(1)}k`;
  return `${sign}${prefix}${Math.round(abs)}`;
}

export function formatPct(n: number, digits = 1): string {
  if (!Number.isFinite(n)) return "—";
  const sign = n > 0 ? "+" : "";
  return `${sign}${n.toFixed(digits)}%`;
}

const DOW = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
const MON = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

function pad2(n: number): string {
  return n < 10 ? `0${n}` : String(n);
}

export function formatTick(t: number, frequency: Frequency): string {
  const d = new Date(t);
  if (frequency === "hourly") return `${DOW[d.getUTCDay()]} ${pad2(d.getUTCHours())}:00`;
  return `${d.getUTCDate()} ${MON[d.getUTCMonth()]}`;
}

export function formatWhen(t: number, frequency: Frequency): string {
  const d = new Date(t);
  if (frequency === "hourly") {
    return `${DOW[d.getUTCDay()]} ${d.getUTCDate()} ${MON[d.getUTCMonth()]}, ${pad2(d.getUTCHours())}:00`;
  }
  return `${DOW[d.getUTCDay()]} ${d.getUTCDate()} ${MON[d.getUTCMonth()]}`;
}

export function horizonLabel(steps: number, frequency: Frequency): string {
  if (frequency === "hourly") {
    if (steps === 24) return "24 hours";
    if (steps === 48) return "48 hours";
    if (steps === 72) return "3 days";
    if (steps === 168) return "7 days";
    if (steps % 24 === 0) return `${steps / 24} days`;
    return `${steps} hours`;
  }
  if (steps === 7) return "7 days";
  if (steps === 14) return "14 days";
  if (steps === 30) return "30 days";
  if (steps === 90) return "90 days";
  return `${steps} days`;
}

export const HORIZONS: Record<Frequency, number[]> = {
  hourly: [24, 48, 72, 168],
  daily: [7, 14, 30, 90],
};

export function defaultHorizon(frequency: Frequency): number {
  return frequency === "hourly" ? 48 : 14;
}
