# Industrial Sector Management Dashboard

A single-page executive dashboard for monthly industrial performance, organised by the PQCDSM pillars (Productivity, Quality, Cost, Delivery, Safety, Morale) plus Lean.

**All figures are sample data.** The factories, targets, owners and results are illustrative placeholders that show the layout. Replace the two files in `data/` with real monthly submissions.

## What it shows

- KPI coverage, green and red KPI counts, and open actions
- A scorecard per pillar, with attainment against target
- Attainment by factory and pillar
- The KPIs furthest from target, ranked
- A KPI table with a six-month trend and drill-down chart
- Corrective actions with root cause, owner, due date and status

Filter by reporting month, factory and pillar.

## Data

| File | One row per | Columns |
| --- | --- | --- |
| `data/kpis.csv` | month, factory and KPI | `month, factory, department, pillar, kpi_id, kpi, unit, direction, agg, target, actual` |
| `data/actions.csv` | corrective action | `id, factory, department, pillar, kpi_id, kpi, root_cause, action, owner, due_date, status` |

`direction` is `higher` or `lower` (which way is better). `agg` is `mean` or `sum` (how the KPI is combined across factories). Leave `actual` empty for a submission that has not arrived. `status` is `Open`, `Overdue` or `Closed`.

## Status rules

- A KPI is green at or better than target, amber within 5% of target, red beyond that.
- A pillar or factory cell is green from 99% attainment, amber from 95%, red below.

## Run locally

The page loads its CSV files over HTTP, so serve the folder rather than opening the file directly:

```
python -m http.server 8000
```

Then open http://localhost:8000.
