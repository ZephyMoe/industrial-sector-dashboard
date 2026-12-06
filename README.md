# Industrial Sector Dashboard

A single-page dashboard for monthly industrial performance, organised by the PQCDSM pillars (Productivity, Quality, Cost, Delivery, Safety, Morale) plus Lean.

**Results are sample data.** Actuals, trends, root causes, actions, owners and dates are illustrative placeholders. Replace the two files in `data/` with real monthly submissions.

## What it shows

- Headline counts: KPI coverage, green, amber and red KPIs, open and overdue actions
- One table of 37 KPIs grouped P, Q, C, D, S, M, then Lean: target, actual, previous month, gap, six-month trend and status
- Proposed Actions and Escalation: each off-target or on-watch KPI with its root cause, proposed action, owner, due date and escalation level
- When to escalate: the trigger, timing and expected response for each of the three levels

Pick the reporting month at the top right.

## Data

| File | One row per | Columns |
| --- | --- | --- |
| `data/kpis.csv` | month and KPI | `month, pillar, kpi_id, kpi, unit, direction, target, actual` |
| `data/actions.csv` | proposed action | `id, pillar, kpi_id, kpi, root_cause, action, owner, due_date, status` |

`unit` is `%`, `count`, `days`, `turns`, `sigma` or `M`. `direction` is `higher` or `lower` (which way is better). Leave `actual` empty for a submission that has not arrived. `status` is `Open`, `Overdue` or `Closed`. Avoid commas inside text cells.

## Status and escalation rules

- A KPI is green at or better than target, amber within 5% of target, red beyond that.
- A pillar is green from 99% attainment, amber from 95%, red below.
- Level 1, Function Manager: KPI on watch.
- Level 2, General Manager: KPI off target.
- Level 3, VP: any safety incident, or an off-target KPI whose action is overdue.

## Run locally

The page loads its CSV files over HTTP, so serve the folder rather than opening the file directly:

```
python -m http.server 8000
```

Then open http://localhost:8000.
