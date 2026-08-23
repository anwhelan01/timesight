import type { Frequency, SeriesPoint } from "./types";

export type ParsedSeries = {
  points: SeriesPoint[];
  frequency: Frequency;
};

function parseCellDate(raw: string): number | null {
  const s = raw.trim().replace(/^["']|["']$/g, "");
  if (!s) return null;
  if (/^\d{10,13}$/.test(s)) {
    const n = Number(s);
    return s.length <= 10 ? n * 1000 : n;
  }
  const t = Date.parse(s);
  return Number.isFinite(t) ? t : null;
}

function parseCellNum(raw: string): number | null {
  const s = raw.trim().replace(/^["']|["']$/g, "").replace(/,/g, "");
  if (!s) return null;
  const n = Number(s);
  return Number.isFinite(n) ? n : null;
}

export function parseCsv(text: string): ParsedSeries {
  const lines = text
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter((l) => l.length > 0);
  if (lines.length < 8) throw new Error("Need at least 8 rows of date, value.");

  const points: SeriesPoint[] = [];
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    const parts = line.includes("\t") ? line.split("\t") : line.split(/,|;/);
    if (parts.length < 2) continue;
    const t = parseCellDate(parts[0] ?? "");
    const y = parseCellNum(parts[1] ?? "");
    if (t === null || y === null) {
      if (i === 0) continue;
      continue;
    }
    points.push({ t, y });
  }

  points.sort((a, b) => a.t - b.t);
  const dedup = new Map<number, number>();
  for (const p of points) dedup.set(p.t, p.y);
  const unique = [...dedup.entries()].map(([t, y]) => ({ t, y }));
  if (unique.length < 8) throw new Error("Need at least 8 numeric observations.");
  if (unique.length > 2000) unique.splice(0, unique.length - 2000);

  const dts: number[] = [];
  for (let i = 1; i < Math.min(unique.length, 40); i++) dts.push(unique[i].t - unique[i - 1].t);
  dts.sort((a, b) => a - b);
  const med = dts[Math.floor(dts.length / 2)] ?? 86400000;
  const frequency: Frequency = med < 3 * 3600000 ? "hourly" : "daily";

  return { points: unique, frequency };
}

export const SAMPLE_CSV = `date,value
2026-07-01,18420
2026-07-02,19110
2026-07-03,17640
2026-07-04,16880
2026-07-05,20110
2026-07-06,22440
2026-07-07,21890
2026-07-08,18720`;
