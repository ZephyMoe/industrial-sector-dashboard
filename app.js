(() => {
  // Fixed references chosen for this layout (also stated in the notes at the foot of the page).
  const WATCH = 0.95;                         // a KPI within 5% of target is "Watch"
  const GROUP_GREEN = 99, GROUP_AMBER = 95;   // pillar attainment bands, %
  const PILLARS = ['Productivity', 'Quality', 'Cost', 'Delivery', 'Safety', 'Morale', 'Lean'];
  const CLS = {'On target': 'isd-ok', 'Watch': 'isd-warn', 'Off target': 'isd-bad', 'No data': 'isd-none'};

  const parseM = d3.utcParse('%Y-%m'), fmtM = d3.utcFormat('%B %Y');
  const parseDay = d3.utcParse('%Y-%m-%d'), fmtDay = d3.utcFormat('%-d %b %Y');
  const num = d3.format(',.4~f');
  const has = (v) => v !== null && v !== undefined && v !== '';
  const monthName = (m) => { const d = m ? parseM(m) : null; return d ? fmtM(d) : '—'; };
  const withUnit = (v, unit) => v == null ? '—' : num(v) + (unit === '%' ? '%' : unit === 'days' ? ' days' : unit === 'turns' ? '×' : unit === 'sigma' ? 'σ' : unit === 'M' ? 'M' : '');
  const signed = (v, suffix) => v == null ? '—' : (v > 0 ? '+' : v < 0 ? '\u2212' : '±') + num(Math.abs(v)) + (suffix || '');
  const groupClass = (score) => score == null ? 'isd-none' : score >= GROUP_GREEN ? 'isd-ok' : score >= GROUP_AMBER ? 'isd-warn' : 'isd-bad';
  const groupStatus = (score) => score == null ? 'No data' : score >= GROUP_GREEN ? 'On target' : score >= GROUP_AMBER ? 'Watch' : 'Off target';

  // Share of target achieved: 1 = exactly on target, above 1 = better than target.
  function attainment(target, actual, direction) {
    if (actual == null) return null;
    if (target === 0) return direction === 'lower' ? (actual <= 0 ? 1 : 0) : 1;
    if (direction === 'higher') return actual / target;
    return actual <= 0 ? 1.1 : target / actual;
  }
  const monthsOf = (kpis) => [...new Set(kpis.map((r) => r.month))].sort();
  const pickMonth = (months, wanted) => (months.includes(wanted) ? wanted : months[months.length - 1]);
  const value = (v) => (has(v) ? +v : null);

  // The chosen month's KPIs with previous month, gap and status.
  function scored(kpis, month, previousMonth) {
    return kpis.filter((r) => r.month === month).map((r) => {
      const target = +r.target, actual = value(r.actual), a = attainment(target, actual, r.direction);
      const prev = kpis.find((x) => x.kpi_id === r.kpi_id && x.month === previousMonth);
      return {kpi_id: r.kpi_id, kpi: r.kpi, pillar: r.pillar, unit: r.unit, target, actual,
        previous: prev ? value(prev.actual) : null, attain: a,
        gap_pct: a == null ? null : +((a - 1) * 100).toFixed(1),
        status: a == null ? 'No data' : a >= 1 ? 'On target' : a >= WATCH ? 'Watch' : 'Off target'};
    });
  }
  function byPillar(rows) {
    return PILLARS.map((pillar) => {
      const g = rows.filter((r) => r.pillar === pillar), rated = g.filter((r) => r.attain != null);
      const score = rated.length ? Math.round(d3.mean(rated, (r) => Math.min(r.attain, 1)) * 100) : null;
      return {pillar, kpis: g.length, on_target: g.filter((r) => r.status === 'On target').length, watch: g.filter((r) => r.status === 'Watch').length,
        off_target: g.filter((r) => r.status === 'Off target').length, score, status: groupStatus(score)};
    });
  }
  const openFirst = (actions) => actions.filter((a) => a.status !== 'Closed')
    .sort((a, b) => d3.descending(a.status === 'Overdue', b.status === 'Overdue') || d3.ascending(a.due_date, b.due_date));

  dash.calc('scorecard', {inputs: ['kpis', 'actions'], title: 'KPI scorecard for the selected month',
    description: 'Each KPI for the chosen month: target, actual, previous month, gap to target as a share of target, status, and the open corrective action logged against it.',
    fn: (kpis, actions) => {
      const months = monthsOf(kpis), month = pickMonth(months, dash.params().month), open = openFirst(actions);
      return scored(kpis, month, months[months.indexOf(month) - 1]).map(({attain, ...r}) => {
        const a = open.find((x) => x.kpi_id === r.kpi_id);
        return {...r, root_cause: a ? a.root_cause : null, action: a ? a.action : null, owner: a ? a.owner : null,
          due_date: a ? a.due_date : null, action_status: a ? a.status : null};
      });
    }});
  dash.calc('pillars', {inputs: ['kpis'], title: 'Pillar attainment',
    description: 'For each PQCDSM and Lean pillar: KPIs on target, on watch and off target, and average attainment against target capped at 100%.',
    fn: (kpis) => { const months = monthsOf(kpis); return byPillar(scored(kpis, pickMonth(months, dash.params().month))); }});
  dash.calc('trend', {inputs: ['kpis'], title: 'Monthly KPI trend',
    description: 'Actual result for each KPI and month.',
    fn: (kpis) => kpis.map((r) => ({kpi_id: r.kpi_id, month: r.month, actual: value(r.actual)}))});
  dash.calc('summary', {inputs: ['kpis', 'actions'], title: 'Headline figures',
    description: 'Coverage of submissions, KPIs by status with change on the previous month, the weakest pillar, and open and overdue actions.',
    fn: (kpis, actions) => {
      const months = monthsOf(kpis), month = pickMonth(months, dash.params().month), previous = months[months.indexOf(month) - 1] || null;
      const tally = (m) => {
        if (!m) return null;
        const rows = scored(kpis, m), reported = rows.filter((r) => r.actual != null).length;
        return {kpis: rows.length, expected: rows.length, reported, coverage: rows.length ? Math.round(reported / rows.length * 100) : null,
          on_target: rows.filter((r) => r.status === 'On target').length, watch: rows.filter((r) => r.status === 'Watch').length,
          off_target: rows.filter((r) => r.status === 'Off target').length};
      };
      const now = tally(month), was = tally(previous), open = openFirst(actions);
      const worst = byPillar(scored(kpis, month)).filter((x) => x.score != null).sort((a, b) => a.score - b.score)[0];
      return [{month, previous_month: previous, ...now,
        on_target_change: was ? now.on_target - was.on_target : null,
        off_target_change: was ? now.off_target - was.off_target : null,
        worst_pillar: worst ? worst.pillar : null, worst_score: worst ? worst.score : null,
        open_actions: open.length, overdue_actions: open.filter((a) => a.status === 'Overdue').length}];
    }});

  // ---------- helpers for drawings ----------
  const rowsOf = (id) => { const d = dash.data(id); return d.status === 'ok' && Array.isArray(d.data) ? d.data : null; };
  const failed = (...ids) => ids.some((id) => dash.data(id).status === 'error');
  const loading = (...ids) => ids.some((id) => dash.data(id).status === 'loading');
  const el = (tag, cls, text) => { const n = document.createElement(tag); if (cls) n.className = cls; if (text != null) n.textContent = text; return n; };
  const noteRow = (text, span) => { const tr = el('tr'), td = el('td', 'isd-note', text); td.colSpan = span; tr.append(td); return tr; };
  function setPill(node, status) { node.classList.remove('isd-ok', 'isd-warn', 'isd-bad', 'isd-none'); if (CLS[status]) node.classList.add(CLS[status]); }

  // ---------- headline ----------
  dash.draw('s', (node) => {
    if (loading('summary')) return;
    node.classList.remove('dash-skeleton');
    const rows = rowsOf('summary'), v = rows && rows[0] ? rows[0][node.dataset.field] : null, fmt = node.dataset.fmt;
    node.textContent = v == null ? '—' : fmt === 'pct' ? num(v) + '%' : fmt === 'month' ? monthName(v) : fmt === 'text' ? String(v)
      : fmt === 'delta' ? signed(v) : num(v);
    const good = node.dataset.good;
    if (good) {
      const ok = v != null && (good === 'up' ? v > 0 : good === 'down' ? v < 0 : false);
      const bad = v != null && (good === 'up' ? v < 0 : v > 0);
      node.classList.toggle('isd-t-ok', ok); node.classList.toggle('isd-t-bad', bad);
    }
  });
  dash.draw('month', (sel) => {
    const months = monthsOf(rowsOf('kpis') || []);
    sel.replaceChildren(...[...months].reverse().map((m) => new Option(monthName(m), m)));
    sel.value = pickMonth(months, dash.params().month) || '';
    sel.onchange = () => dash.setParams({month: sel.value});
  });

  // ---------- pillar header rows ----------
  const pillarRow = (node) => (rowsOf('pillars') || []).find((x) => x.pillar === node.dataset.pillar);
  dash.draw('p', (node) => {
    if (loading('pillars')) return;
    const row = pillarRow(node), v = row ? row[node.dataset.field] : null;
    node.textContent = v == null ? '—' : num(v) + (node.dataset.fmt === 'pct' ? '%' : '');
  });
  dash.draw('p-status', (node) => {
    if (loading('pillars')) return;
    const row = pillarRow(node);
    node.textContent = row ? row.status : '—'; setPill(node, row ? row.status : '');
  });
  dash.onData(() => {
    const pillars = rowsOf('pillars') || [];
    document.querySelectorAll('.isd .isd-group[data-pillar]').forEach((g) => {
      const row = pillars.find((x) => x.pillar === g.dataset.pillar);
      g.classList.remove('isd-ok', 'isd-warn', 'isd-bad');
      if (row && row.score != null) g.classList.add(groupClass(row.score));
    });
  });

  // ---------- KPI rows ----------
  function spark(points, status) {
    const W = 72, H = 20, pts = points.filter((d) => d.actual != null);
    const svg = d3.create('svg').attr('width', W).attr('height', H).attr('viewBox', `0 0 ${W} ${H}`).attr('role', 'img').attr('aria-label', 'Six-month trend');
    if (pts.length < 2) return svg.node();
    const x = d3.scalePoint(points.map((d) => d.month), [4, W - 6]);
    const [lo, hi] = d3.extent(pts, (d) => d.actual), y = d3.scaleLinear([lo, hi === lo ? lo + 1 : hi], [H - 4, 4]);
    svg.append('path').attr('d', d3.line().x((d) => x(d.month)).y((d) => y(d.actual))(pts)).attr('fill', 'none').attr('stroke-width', 1.5).style('stroke', 'var(--cds-chart-muted)');
    const last = pts[pts.length - 1];
    svg.append('circle').attr('cx', x(last.month)).attr('cy', y(last.actual)).attr('r', 3)
      .style('fill', status === 'On target' ? 'var(--color-ok)' : status === 'Watch' ? 'var(--color-warn)' : status === 'Off target' ? 'var(--color-bad)' : 'var(--cds-chart-muted)');
    const tip = svg.append('title'); tip.text(pts.map((d) => monthName(d.month) + ': ' + num(d.actual)).join('\n'));
    return svg.node();
  }
  dash.draw('rows', (tb) => {
    if (loading('scorecard', 'trend')) return;
    const all = rowsOf('scorecard'), trend = rowsOf('trend') || [];
    if (!all) { tb.replaceChildren(noteRow(failed('scorecard') ? 'These rows could not load.' : '—', 7)); return; }
    const rows = all.filter((r) => r.pillar === tb.dataset.pillar);
    tb.replaceChildren(...rows.map((r) => {
      const tr = el('tr'); tr.dataset.key = encodeURIComponent(r.kpi_id);
      const th = el('th', '', r.kpi); th.scope = 'row';
      const gap = el('td', 'isd-num' + (r.status === 'Off target' ? ' isd-t-bad' : ''), signed(r.gap_pct, '%'));
      const tdSpark = el('td'); tdSpark.dataset.source = 'trend';
      tdSpark.append(spark(trend.filter((t) => t.kpi_id === r.kpi_id).sort((a, c) => d3.ascending(a.month, c.month)), r.status));
      const st = el('td'), pill = el('span', 'isd-pill', r.status); setPill(pill, r.status); st.append(pill);
      tr.append(th, el('td', 'isd-num', withUnit(r.target, r.unit)), el('td', 'isd-num', withUnit(r.actual, r.unit)), el('td', 'isd-num isd-muted', withUnit(r.previous, r.unit)),
        gap, tdSpark, st);
      return tr;
    }));
  });

  // ---------- proposed actions and escalation ----------
  // Level 3: any safety incident, or an off-target KPI whose action is overdue. Level 2: off target. Level 1: on watch.
  function escalation(r) {
    if (r.pillar === 'Safety' || (r.status === 'Off target' && r.action_status === 'Overdue')) return ['isd-bad', 'VP · now'];
    if (r.status === 'Off target') return ['isd-warn', 'GM · monthly review'];
    return ['isd-none', 'Function Manager'];
  }
  dash.draw('esc', (tb) => {
    if (loading('scorecard')) return;
    const all = rowsOf('scorecard');
    if (!all) { tb.replaceChildren(noteRow(failed('scorecard') ? 'These rows could not load.' : '—', 9)); return; }
    const rows = all.filter((r) => r.status === 'Off target' || (r.status === 'Watch' && r.action))
      .sort((a, b) => d3.descending(a.status === 'Off target', b.status === 'Off target') || d3.ascending(a.gap_pct, b.gap_pct));
    if (!rows.length) { tb.replaceChildren(noteRow('No KPI is off target this month.', 9)); return; }
    tb.replaceChildren(...rows.map((r) => {
      const tr = el('tr');
      const th = el('th', 'isd-wrapname'); th.scope = 'row'; th.append(el('span', '', r.kpi), el('small', '', r.pillar));
      const due = r.due_date ? parseDay(r.due_date) : null;
      const tdDue = el('td', r.action_status === 'Overdue' ? 'isd-t-bad' : '', r.due_date ? (due ? fmtDay(due) : r.due_date) : '—'); tdDue.style.whiteSpace = 'nowrap';
      const text = (v, fallback, cls) => el('td', v ? cls : cls + ' isd-muted', v || fallback);
      const [cls, label] = escalation(r), lv = el('td'), pill = el('span', 'isd-pill ' + cls, label); lv.append(pill);
      tr.append(th, el('td', 'isd-num', withUnit(r.target, r.unit)), el('td', 'isd-num', withUnit(r.actual, r.unit)),
        el('td', 'isd-num' + (r.status === 'Off target' ? ' isd-t-bad' : ''), signed(r.gap_pct, '%')),
        text(r.root_cause, 'Root cause under review', 'isd-wrapcell'), text(r.action, 'Action to be proposed by the KPI owner', 'isd-wrapcell'),
        text(r.owner, '—', ''), tdDue, lv);
      return tr;
    }));
  });
})();
