import { useEffect, useMemo, useState } from "react";
import {
  Area,
  CartesianGrid,
  ComposedChart,
  Line,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import type { ChartRow, Frequency } from "@/lib/forecast/types";
import { formatAxisTick, formatTick, formatUnitValue, formatWhen } from "@/lib/forecast/format";

type Props = {
  rows: ChartRow[];
  frequency: Frequency;
  unitPrefix: string;
  unit: string;
  now: number;
  animateKey: string;
};

function YTick({
  x,
  y,
  payload,
  prefix,
}: {
  x?: number;
  y?: number;
  payload?: { value: number };
  prefix?: string;
}) {
  if (x == null || y == null || payload == null) return null;
  return (
    <text
      x={x}
      y={y}
      dy={4}
      textAnchor="end"
      fill="var(--color-muted-foreground)"
      fontSize={11}
      fontFamily="IBM Plex Mono, ui-monospace, monospace"
    >
      {formatAxisTick(payload.value, prefix ?? "")}
    </text>
  );
}

function ChartTooltip({
  active,
  payload,
  frequency,
  unitPrefix,
  unit,
}: {
  active?: boolean;
  payload?: Array<{ payload: ChartRow }>;
  frequency: Frequency;
  unitPrefix: string;
  unit: string;
}) {
  if (!active || !payload?.length) return null;
  const row = payload[0]?.payload;
  if (!row) return null;
  const observed = row.observed;
  const p50 = row.p50;
  const holdout = row.holdout;
  const isForecast = observed == null && p50 != null;
  return (
    <div className="rounded-md border border-border bg-card px-3 py-2.5 text-xs shadow-[0_0_0_1px_rgba(255,255,255,0.06)]">
      <p className="mb-1.5 font-mono text-xs text-muted-foreground">{formatWhen(row.t, frequency)}</p>
      {observed != null && (
        <p className="tabular-nums text-foreground">
          Observed · {formatUnitValue(observed, unitPrefix, unit, false)}
        </p>
      )}
      {isForecast && p50 != null && (
        <>
          <p className="tabular-nums text-chart-forecast">
            Forecast · {formatUnitValue(p50, unitPrefix, unit, false)}
          </p>
          {row.p10 != null && row.p90 != null && (
            <p className="mt-0.5 tabular-nums text-muted-foreground">
              10–90 · {formatUnitValue(row.p10, unitPrefix, unit)} – {formatUnitValue(row.p90, unitPrefix, unit)}
            </p>
          )}
        </>
      )}
      {holdout != null && isForecast && (
        <p className="mt-0.5 tabular-nums text-foreground/80">
          Actual · {formatUnitValue(holdout, unitPrefix, unit, false)}
        </p>
      )}
    </div>
  );
}

export function ForecastChart({ rows, frequency, unitPrefix, unit, now, animateKey }: Props) {
  const [mounted, setMounted] = useState(false);
  useEffect(() => setMounted(true), []);

  const domain = useMemo(() => {
    let lo = Infinity;
    let hi = -Infinity;
    for (const r of rows) {
      for (const v of [r.observed, r.holdout, r.p10, r.p50, r.p90]) {
        if (v == null || !Number.isFinite(v)) continue;
        if (v < lo) lo = v;
        if (v > hi) hi = v;
      }
    }
    if (!Number.isFinite(lo) || !Number.isFinite(hi)) return [0, 1] as [number, number];
    const pad = (hi - lo) * 0.08 || Math.abs(hi) * 0.08 || 1;
    return [lo - pad, hi + pad] as [number, number];
  }, [rows]);

  if (!mounted) {
    return <div className="h-64 w-full md:h-[26rem]" aria-hidden />;
  }

  return (
    <div className="h-64 w-full md:h-[26rem]">
      <ResponsiveContainer width="100%" height="100%">
        <ComposedChart key={animateKey} data={rows} margin={{ top: 12, right: 8, left: 0, bottom: 4 }}>
          <defs>
            <linearGradient id="obsFill" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="var(--color-chart-history)" stopOpacity={0.16} />
              <stop offset="100%" stopColor="var(--color-chart-history)" stopOpacity={0} />
            </linearGradient>
            <linearGradient id="bandFill" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="var(--color-chart-forecast)" stopOpacity={0.28} />
              <stop offset="100%" stopColor="var(--color-chart-forecast)" stopOpacity={0.08} />
            </linearGradient>
          </defs>
          <CartesianGrid stroke="var(--color-border)" vertical={false} strokeDasharray="0" />
          <XAxis
            dataKey="t"
            type="number"
            domain={["dataMin", "dataMax"]}
            tickFormatter={(v) => formatTick(Number(v), frequency)}
            tick={{ fill: "var(--color-muted-foreground)", fontSize: 11, fontFamily: "IBM Plex Mono, monospace" }}
            tickLine={false}
            axisLine={false}
            minTickGap={48}
          />
          <YAxis
            type="number"
            domain={domain}
            width={44}
            tickLine={false}
            axisLine={false}
            tick={<YTick prefix={unitPrefix} />}
          />
          <Tooltip
            cursor={{ stroke: "var(--color-muted-foreground)", strokeDasharray: "3 4", strokeWidth: 1 }}
            content={<ChartTooltip frequency={frequency} unitPrefix={unitPrefix} unit={unit} />}
          />
          <ReferenceLine
            x={now}
            stroke="var(--color-muted-foreground)"
            strokeDasharray="2 5"
            strokeWidth={1}
          />
          <Area
            type="monotone"
            dataKey="bandBase"
            stackId="band"
            stroke="none"
            fill="transparent"
            isAnimationActive={false}
            connectNulls
          />
          <Area
            type="monotone"
            dataKey="bandWidth"
            stackId="band"
            stroke="none"
            fill="url(#bandFill)"
            fillOpacity={1}
            isAnimationActive
            animationDuration={700}
            animationEasing="ease-out"
            connectNulls
          />
          <Area
            type="monotone"
            dataKey="observed"
            stroke="var(--color-chart-history)"
            strokeWidth={1.75}
            fill="url(#obsFill)"
            dot={false}
            isAnimationActive
            animationDuration={650}
            animationEasing="ease-out"
            connectNulls={false}
          />
          <Line
            type="monotone"
            dataKey="p50"
            stroke="var(--color-chart-forecast)"
            strokeWidth={2}
            strokeDasharray="5 4"
            dot={false}
            isAnimationActive
            animationDuration={800}
            animationEasing="ease-out"
            connectNulls
          />
          <Line
            type="monotone"
            dataKey="holdout"
            stroke="var(--color-foreground)"
            strokeWidth={1.25}
            strokeOpacity={0.55}
            dot={false}
            isAnimationActive={false}
            connectNulls={false}
          />
        </ComposedChart>
      </ResponsiveContainer>
    </div>
  );
}
