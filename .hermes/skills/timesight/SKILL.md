---
name: timesight
description: Forecast a CSV series with damped Holt-Winters and p10/p50/p90 bands. Score holdout MAPE.
version: 1.0.0
metadata:
  hermes:
    tags: [k3ss, timesight]
    category: desk
---

# Timesight

Zero-shot forecasting studio for sales, prices, traffic, and energy.

## When to use

The operator is working in `timesight` or @mentions `timesight`.

## Do

Forecast a CSV series with damped Holt-Winters and p10/p50/p90 bands. Score holdout MAPE.

## Do not

Violate `.hermes/SOUL.md`. Do not commit secrets. Do not invent live market data, checksums, or Sharpes.

## Project

Load `AGENTS.md` at the repo root. Install the Bot with `./scripts/install-hermes-bot.sh`.

Chat: `hermes -p timesight chat`
