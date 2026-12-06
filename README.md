# Industrial Sector Management Dashboard

A single-page executive dashboard for monthly industrial performance, organised by the PQCDSM pillars (Productivity, Quality, Cost, Delivery, Safety, Morale) plus Lean.

**All figures are sample data.** The targets, owners and results are illustrative placeholders that show the layout. Replace the two files in `data/` with real monthly submissions.

## What it shows

Everything sits in one table, grouped by pillar in the order P, Q, C, D, S, M, then Lean:

- A header row per pillar with its status and attainment against target
- One row per KPI: target, actual, previous month, gap, six-month trend and status
- The open corrective action for that KPI: root cause, action, owner and due date

Above the table: KPI coverage, green, amber and red counts, and open and overdue actions. Pick the reporting month at the top right.

## Data

| File | One row per | Columns |
| --- | --- | --- |
| `data/kpis.csv` | month and KPI | `month, department, pillar, kpi_id, kpi, unit, direction, agg, target, actual` |
| `data/actions.csv` | corrective action | `id, department, pillar, kpi_id, kpi, root_cause, action, owner, due_date, status` |

`direction` is `higher` or `lower` (which way is better). `agg` is not used by the single-factory layout. Leave `actual` empty for a submission that has not arrived. `status` is `Open`, `Overdue` or `Closed`.

## Status rules

- A KPI is green at or better than target, amber within 5% of target, red beyond that.
- A pillar is green from 99% attainment, amber from 95%, red below.

## Run locally

The page loads its CSV files over HTTP, so serve the folder rather than opening the file directly:

```
python -m http.server 8000
```

Then open http://localhost:8000.
