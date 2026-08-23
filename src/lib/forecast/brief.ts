import { createServerFn } from "@tanstack/react-start";

export type BriefPayload = {
  domain: string;
  name: string;
  unit: string;
  frequency: string;
  horizonLabel: string;
  lastValue: number;
  horizonEnd: number;
  peak: { when: string; y: number };
  trough: { when: string; y: number };
  mape: number | null;
  trendPct: number;
  seasonality: number;
  nextChangePct: number;
  bandWidthPct: number;
  scenario: string;
  mode: string;
};

export type BriefResult =
  | { ok: true; headline: string; bullets: string[]; watch: string }
  | { ok: false; error: string };

export const briefForecast = createServerFn({ method: "POST" })
  .validator((input: BriefPayload) => input)
  .handler(async ({ data }): Promise<BriefResult> => {
    const apiKey = process.env.XAI_API_KEY;
    if (!apiKey) return { ok: false, error: "Briefing is unavailable in this environment." };

    const res = await fetch("https://api.x.ai/v1/chat/completions", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${apiKey}`,
      },
      body: JSON.stringify({
        model: "grok-4.5",
        max_tokens: 420,
        temperature: 0.4,
        messages: [
          {
            role: "system",
            content:
              "You are a concise forecasting analyst. Reply with JSON only, no markdown. Shape: {\"headline\": string (max 12 words), \"bullets\": [3 short strings], \"watch\": one sentence risk}. No emoji. No hype. Concrete numbers from the payload.",
          },
          {
            role: "user",
            content: JSON.stringify(data),
          },
        ],
      }),
    });

    if (!res.ok) return { ok: false, error: `Briefing failed (${res.status}).` };

    const body = (await res.json()) as {
      choices?: { message?: { content?: string } }[];
    };
    const text = body.choices?.[0]?.message?.content ?? "";
    const start = text.indexOf("{");
    const end = text.lastIndexOf("}");
    if (start < 0 || end <= start) return { ok: false, error: "Could not read the briefing." };
    try {
      const parsed = JSON.parse(text.slice(start, end + 1)) as {
        headline?: string;
        bullets?: string[];
        watch?: string;
      };
      const bullets = (parsed.bullets ?? []).map((b) => String(b)).filter(Boolean).slice(0, 4);
      return {
        ok: true,
        headline: String(parsed.headline ?? "Forecast briefing").slice(0, 90),
        bullets: bullets.length ? bullets : ["No additional points."],
        watch: String(parsed.watch ?? "").slice(0, 220),
      };
    } catch {
      return { ok: false, error: "Could not parse the briefing." };
    }
  });
