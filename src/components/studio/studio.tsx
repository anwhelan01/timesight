import { useMemo, useState } from "react";
import {
  Activity,
  Bitcoin,
  Loader2,
  Radio,
  Store,
  Upload,
  Zap,
} from "lucide-react";
import { toast, Toaster } from "sonner";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "@/components/ui/tooltip";
import { ForecastChart } from "@/components/studio/forecast-chart";
import { briefForecast, type BriefResult } from "@/lib/forecast/brief";
import { parseCsv, SAMPLE_CSV } from "@/lib/forecast/csv";
import { applyScenario, DATASETS, DOMAIN_ORDER } from "@/lib/forecast/datasets";
import { forecastSeries, toChartRows } from "@/lib/forecast/engine";
import {
  defaultHorizon,
  formatPct,
  formatUnitValue,
  formatWhen,
  HORIZONS,
  horizonLabel,
} from "@/lib/forecast/format";
import { cn } from "@/lib/utils";
import type { DomainId, ForecastMode, Frequency, Scenario, SeriesPoint } from "@/lib/forecast/types";

const DOMAIN_ICONS = {
  sales: Store,
  prices: Bitcoin,
  traffic: Radio,
  energy: Zap,
} as const;

const SCENARIOS: { id: Scenario; label: string }[] = [
  { id: "baseline", label: "Baseline" },
  { id: "promo", label: "Promo lift" },
  { id: "shock", label: "Demand shock" },
  { id: "outage", label: "Outage" },
];

type BriefState = Extract<BriefResult, { ok: true }> | null;

function Segmented<T extends string>({
  value,
  onChange,
  options,
  ariaLabel,
}: {
  value: T;
  onChange: (v: T) => void;
  options: { id: T; label: string }[];
  ariaLabel: string;
}) {
  return (
    <div
      role="radiogroup"
      aria-label={ariaLabel}
      className="flex rounded-lg bg-muted p-1"
    >
      {options.map((o) => {
        const active = o.id === value;
        return (
          <button
            key={o.id}
            type="button"
            role="radio"
            aria-checked={active}
            onClick={() => onChange(o.id)}
            className={cn(
              "h-9 min-h-9 flex-1 rounded-md px-2 text-xs font-medium transition-[background-color,color,box-shadow] duration-150 ease-[var(--ease-out)]",
              active
                ? "bg-background text-foreground shadow-[0_0_0_1px_rgba(255,255,255,0.08)]"
                : "text-muted-foreground hover:text-foreground",
            )}
          >
            {o.label}
          </button>
        );
      })}
    </div>
  );
}

function Metric({
  label,
  value,
  hint,
  tone = "neutral",
}: {
  label: string;
  value: string;
  hint?: string;
  tone?: "neutral" | "up" | "down";
}) {
  return (
    <div className="stagger-in rounded-lg bg-muted/60 px-4 py-3">
      <p className="text-[11px] font-medium uppercase tracking-[0.14em] text-muted-foreground">{label}</p>
      <p
        className={cn(
          "mt-1.5 font-mono text-lg tabular-nums tracking-tight md:text-xl",
          tone === "up" && "text-up",
          tone === "down" && "text-down",
          tone === "neutral" && "text-foreground",
        )}
      >
        {value}
      </p>
      {hint ? <p className="mt-1 text-xs text-muted-foreground">{hint}</p> : null}
    </div>
  );
}

export function Studio() {
  const [domain, setDomain] = useState<Exclude<DomainId, "custom">>("energy");
  const [customPoints, setCustomPoints] = useState<SeriesPoint[] | null>(null);
  const [customFreq, setCustomFreq] = useState<Frequency>("daily");
  const [mode, setMode] = useState<ForecastMode>("forward");
  const [scenario, setScenario] = useState<Scenario>("baseline");
  const [horizon, setHorizon] = useState(48);
  const [pasteOpen, setPasteOpen] = useState(false);
  const [csvText, setCsvText] = useState("");
  const [brief, setBrief] = useState<BriefState>(null);
  const [briefing, setBriefing] = useState(false);

  const sample = DATASETS[domain];
  const isCustom = customPoints != null;
  const frequency: Frequency = isCustom ? customFreq : sample.frequency;
  const unitPrefix = isCustom ? "" : sample.unitPrefix;
  const unit = isCustom ? "" : sample.unit;
  const name = isCustom ? "Custom series" : sample.name;
  const description = isCustom
    ? `${customPoints.length} points · ${customFreq}`
    : sample.description;

  const series = useMemo(() => {
    const base = isCustom ? customPoints : sample.points;
    return applyScenario(base, isCustom ? "baseline" : scenario, frequency);
  }, [isCustom, customPoints, sample.points, scenario, frequency]);

  const result = useMemo(() => {
    try {
      return forecastSeries({
        points: series,
        horizon,
        frequency,
        mode,
        allowNegative: domain === "prices" && !isCustom,
      });
    } catch (err) {
      return null;
    }
  }, [series, horizon, frequency, mode, domain, isCustom]);

  const rows = useMemo(() => (result ? toChartRows(result) : []), [result]);

  function switchDomain(id: Exclude<DomainId, "custom">) {
    setDomain(id);
    setCustomPoints(null);
    setHorizon(defaultHorizon(DATASETS[id].frequency));
    setScenario("baseline");
    setBrief(null);
  }

  function applyCsv() {
    try {
      const parsed = parseCsv(csvText);
      setCustomPoints(parsed.points);
      setCustomFreq(parsed.frequency);
      setHorizon(defaultHorizon(parsed.frequency));
      setScenario("baseline");
      setBrief(null);
      setPasteOpen(false);
      toast.success(`Loaded ${parsed.points.length} ${parsed.frequency} observations`);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Could not parse CSV");
    }
  }

  async function runBrief() {
    if (!result) return;
    setBriefing(true);
    try {
      const payload = {
        domain: isCustom ? "custom" : domain,
        name,
        unit: unitPrefix || unit,
        frequency,
        horizonLabel: horizonLabel(horizon, frequency),
        lastValue: result.metrics.lastValue,
        horizonEnd: result.metrics.horizonEnd,
        peak: { when: formatWhen(result.metrics.peak.t, frequency), y: result.metrics.peak.y },
        trough: { when: formatWhen(result.metrics.trough.t, frequency), y: result.metrics.trough.y },
        mape: result.metrics.mape,
        trendPct: result.metrics.trendPct,
        seasonality: result.metrics.seasonality,
        nextChangePct: result.metrics.nextChangePct,
        bandWidthPct: result.metrics.bandWidthPct,
        scenario: isCustom ? "baseline" : scenario,
        mode,
      };
      const out = await briefForecast({ data: payload });
      if (out.ok) setBrief(out);
      else toast.error(out.error);
    } catch {
      toast.error("Briefing failed.");
    } finally {
      setBriefing(false);
    }
  }

  const mapeTone =
    result?.metrics.mape == null ? "neutral" : result.metrics.mape < 8 ? "up" : result.metrics.mape > 18 ? "down" : "neutral";
  const nextTone =
    result && result.metrics.nextChangePct > 0.4 ? "up" : result && result.metrics.nextChangePct < -0.4 ? "down" : "neutral";

  return (
    <TooltipProvider>
      <div className="min-h-dvh bg-background text-foreground">
        <Toaster theme="dark" position="bottom-center" />
        <header className="border-b border-border pt-[env(safe-area-inset-top)]">
          <div className="mx-auto flex max-w-[1280px] flex-col gap-4 px-4 py-4 md:flex-row md:items-center md:justify-between md:px-6">
            <div className="flex items-baseline gap-3">
              <div className="flex items-center gap-2.5">
                <Activity className="size-4 text-chart-forecast" strokeWidth={1.75} />
                <span className="font-serif text-2xl leading-none tracking-tight">Timesight</span>
              </div>
              <span className="hidden text-xs text-muted-foreground sm:inline">Zero-shot forecasting</span>
            </div>
            <nav aria-label="Domains" className="grid grid-cols-4 gap-1 md:flex md:w-auto">
              {DOMAIN_ORDER.map((id) => {
                const Icon = DOMAIN_ICONS[id];
                const active = !isCustom && domain === id;
                return (
                  <button
                    key={id}
                    type="button"
                    onClick={() => switchDomain(id)}
                    className={cn(
                      "flex h-11 min-h-11 items-center justify-center gap-1.5 rounded-md px-2 text-xs font-medium transition-[background-color,color] duration-150 md:px-3",
                      active
                        ? "bg-primary text-primary-foreground"
                        : "text-muted-foreground hover:bg-muted hover:text-foreground",
                    )}
                  >
                    <Icon className="size-3.5" strokeWidth={1.75} />
                    <span>{DATASETS[id].shortName}</span>
                  </button>
                );
              })}
            </nav>
            <Button
              variant={pasteOpen ? "secondary" : "outline"}
              size="sm"
              className="hidden md:inline-flex"
              onClick={() => setPasteOpen((v) => !v)}
            >
              <Upload className="size-3.5" />
              Paste series
            </Button>
          </div>
        </header>

        {pasteOpen && (
          <div className="border-b border-border bg-card">
            <div className="mx-auto max-w-[1280px] px-4 py-4 md:px-6">
              <div className="flex flex-col gap-3 md:flex-row md:items-start">
                <div className="min-w-0 flex-1">
                  <p className="mb-2 text-xs text-muted-foreground">
                    Two columns — date then value. ISO dates or timestamps. Header row optional.
                  </p>
                  <Textarea
                    value={csvText}
                    onChange={(e) => setCsvText(e.target.value)}
                    placeholder={SAMPLE_CSV}
                    className="min-h-36 font-mono text-xs"
                    spellCheck={false}
                  />
                </div>
                <div className="flex shrink-0 flex-row gap-2 md:w-40 md:flex-col">
                  <Button onClick={applyCsv} className="flex-1">
                    Use series
                  </Button>
                  <Button
                    variant="outline"
                    className="flex-1"
                    onClick={() => {
                      setCustomPoints(null);
                      setCsvText("");
                      setPasteOpen(false);
                      toast.message("Restored sample");
                    }}
                  >
                    Restore sample
                  </Button>
                </div>
              </div>
            </div>
          </div>
        )}

        <main className="mx-auto max-w-[1280px] px-4 py-6 md:px-6 md:py-8">
          <div className="flex flex-col gap-5 md:flex-row md:items-end md:justify-between">
            <div className="max-w-2xl">
              <p className="font-mono text-[11px] uppercase tracking-[0.18em] text-muted-foreground">
                {isCustom ? "Custom" : sample.shortName} · {frequency} · {mode === "backtest" ? "Holdout" : "Forward"}
              </p>
              <h1 className="mt-2 font-serif text-[2rem] leading-[1.1] tracking-tight md:text-4xl">{name}</h1>
              <p className="mt-2 max-w-xl text-sm text-muted-foreground">{description}</p>
            </div>
            <div className="flex w-full flex-col gap-3 md:w-auto md:min-w-[320px]">
              <Segmented
                ariaLabel="Forecast horizon"
                value={String(horizon)}
                onChange={(v) => {
                  setHorizon(Number(v));
                  setBrief(null);
                }}
                options={HORIZONS[frequency].map((h) => ({
                  id: String(h),
                  label: horizonLabel(h, frequency).replace(" hours", "h").replace(" days", "d"),
                }))}
              />
              <div className="flex gap-2">
                <div className="flex-1">
                  <Segmented
                    ariaLabel="Forecast mode"
                    value={mode}
                    onChange={(v) => {
                      setMode(v);
                      setBrief(null);
                    }}
                    options={[
                      { id: "forward", label: "Forward" },
                      { id: "backtest", label: "Backtest" },
                    ]}
                  />
                </div>
                <Button
                  variant="outline"
                  size="sm"
                  className="md:hidden"
                  onClick={() => setPasteOpen((v) => !v)}
                >
                  <Upload className="size-3.5" />
                  Paste
                </Button>
              </div>
            </div>
          </div>

          <section className="mt-6 rounded-2xl bg-card p-3 shadow-[0_0_0_1px_rgba(255,255,255,0.07)] md:p-5">
            <div className="mb-2 flex items-center justify-between px-1">
              <div className="flex items-center gap-4 text-[11px] font-medium uppercase tracking-[0.14em] text-muted-foreground">
                <span className="inline-flex items-center gap-1.5">
                  <span className="inline-block size-1.5 rounded-full bg-chart-history" />
                  Observed
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span className="inline-block h-px w-3 bg-chart-forecast" />
                  Forecast
                </span>
                <span className="hidden sm:inline-flex items-center gap-1.5">
                  <span className="inline-block size-2 bg-chart-forecast/30" />
                  10–90 band
                </span>
                {mode === "backtest" && (
                  <span className="hidden sm:inline-flex items-center gap-1.5">
                    <span className="inline-block h-px w-3 bg-foreground/50" />
                    Actual
                  </span>
                )}
              </div>
              {result && (
                <p className="font-mono text-[11px] tabular-nums text-muted-foreground">
                  now {formatWhen(result.now, frequency)}
                </p>
              )}
            </div>
            {result ? (
              <ForecastChart
                rows={rows}
                frequency={frequency}
                unitPrefix={unitPrefix}
                unit={unit}
                now={result.now}
                animateKey={`${isCustom ? "custom" : domain}-${horizon}-${mode}-${scenario}`}
              />
            ) : (
              <div className="flex h-[260px] items-center justify-center text-sm text-muted-foreground md:h-[420px]">
                Not enough observations to forecast.
              </div>
            )}
          </section>

          {result && (
            <div className="mt-5 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
              <Metric
                label="Next step"
                value={formatPct(result.metrics.nextChangePct)}
                hint={`${formatUnitValue(result.metrics.lastValue, unitPrefix, unit)} → ${formatUnitValue(result.forecast[0].p50, unitPrefix, unit)}`}
                tone={nextTone}
              />
              <Metric
                label="Horizon peak"
                value={formatUnitValue(result.metrics.peak.y, unitPrefix, unit)}
                hint={formatWhen(result.metrics.peak.t, frequency)}
              />
              <Metric
                label={mode === "backtest" ? "Holdout MAPE" : "In-sample MAPE"}
                value={result.metrics.mape == null ? "—" : `${result.metrics.mape.toFixed(1)}%`}
                hint={mode === "backtest" ? "Zero-shot vs hidden actuals" : "One-step fit on context"}
                tone={mapeTone}
              />
              <Metric
                label="Uncertainty"
                value={`${result.metrics.bandWidthPct.toFixed(0)}%`}
                hint="p90 − p10 at horizon end"
              />
            </div>
          )}

          <div className="mt-5 grid gap-4 lg:grid-cols-[1fr_1.1fr_0.9fr]">
            <section className="rounded-xl bg-card p-4 shadow-[0_0_0_1px_rgba(255,255,255,0.07)] md:p-5">
              <p className="text-[11px] font-medium uppercase tracking-[0.14em] text-muted-foreground">Scenario</p>
              <p className="mt-1 text-sm text-muted-foreground">
                {isCustom ? "Scenarios apply to sample domains only." : "Perturb the recent window, then re-forecast."}
              </p>
              <div className="mt-3 grid grid-cols-2 gap-1.5">
                {SCENARIOS.map((s) => (
                  <button
                    key={s.id}
                    type="button"
                    disabled={isCustom && s.id !== "baseline"}
                    onClick={() => {
                      setScenario(s.id);
                      setBrief(null);
                    }}
                    className={cn(
                      "h-11 rounded-md px-3 text-left text-sm transition-[background-color,color] duration-150 disabled:opacity-40",
                      scenario === s.id
                        ? "bg-primary text-primary-foreground"
                        : "bg-muted text-muted-foreground hover:text-foreground",
                    )}
                  >
                    {s.label}
                  </button>
                ))}
              </div>
            </section>

            <section className="rounded-xl bg-card p-4 shadow-[0_0_0_1px_rgba(255,255,255,0.07)] md:p-5">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <p className="text-[11px] font-medium uppercase tracking-[0.14em] text-muted-foreground">Briefing</p>
                  <p className="mt-1 text-sm text-muted-foreground">A short read of this run. User-initiated.</p>
                </div>
                <Button size="sm" onClick={runBrief} disabled={briefing || !result}>
                  {briefing ? <Loader2 className="size-3.5 animate-spin" /> : null}
                  {briefing ? "Writing" : brief ? "Refresh" : "Write brief"}
                </Button>
              </div>
              {brief ? (
                <div className="mt-4">
                  <h2 className="font-serif text-xl leading-snug tracking-tight">{brief.headline}</h2>
                  <ul className="mt-3 space-y-1.5 text-sm text-muted-foreground">
                    {brief.bullets.map((b) => (
                      <li key={b} className="pl-0">
                        {b}
                      </li>
                    ))}
                  </ul>
                  {brief.watch ? (
                    <p className="mt-3 border-t border-border pt-3 text-sm text-foreground/85">{brief.watch}</p>
                  ) : null}
                </div>
              ) : (
                <p className="mt-6 text-sm text-muted-foreground">
                  Peak, trough, and the band — turned into a few sentences.
                </p>
              )}
            </section>

            <section className="rounded-xl bg-card p-4 shadow-[0_0_0_1px_rgba(255,255,255,0.07)] md:p-5">
              <p className="text-[11px] font-medium uppercase tracking-[0.14em] text-muted-foreground">Model</p>
              <h2 className="mt-2 font-serif text-xl tracking-tight">Timesight FM</h2>
              <p className="mt-1 text-sm text-muted-foreground">
                Local zero-shot engine. Damped Holt–Winters, quantile bands from residual scale. Inspired by Google TimesFM — not the hosted weights.
              </p>
              {result && (
                <dl className="mt-4 grid grid-cols-2 gap-x-3 gap-y-2 font-mono text-xs tabular-nums">
                  <dt className="text-muted-foreground">Context</dt>
                  <dd>{result.metrics.contextPoints} pts</dd>
                  <dt className="text-muted-foreground">Season</dt>
                  <dd>{result.model.seasonalPeriod === 1 ? "none" : result.model.seasonalPeriod}</dd>
                  <dt className="text-muted-foreground">Form</dt>
                  <dd>{result.model.method}</dd>
                  <dt className="text-muted-foreground">Horizon</dt>
                  <dd>{horizon}</dd>
                </dl>
              )}
              <Tooltip>
                <TooltipTrigger asChild>
                  <p className="mt-4 cursor-default text-xs text-muted-foreground">
                    Sales · prices · traffic · energy. Paste your own to go further.
                  </p>
                </TooltipTrigger>
                <TooltipContent>No fine-tuning. The same engine on every series.</TooltipContent>
              </Tooltip>
            </section>
          </div>
        </main>
      </div>
    </TooltipProvider>
  );
}
