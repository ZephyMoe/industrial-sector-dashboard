(() => {
  // Fixed references chosen for this layout (also stated in the notes at the foot of the page).
  const WATCH = 0.95;                // a KPI within 5% of target is "Watch"
  const GROUP_GREEN = 99, GROUP_AMBER = 95;   // pillar and factory attainment bands, %
  const PILLARS = ['Productivity', 'Quality', 'Cost', 'Delivery', 'Safety', 'Morale', 'Lean'];
  const CLS = {'On target': 'isd-ok', 'Watch': 'isd-warn', 'Off target': 'isd-bad', 'No data': 'isd-none'};

  const parseM = d3.utcParse('%Y-%m'), fmtM = d3.utcFormat('%B %Y'), fmtMon = d3.utcFormat('%b');
  const parseDay = d3.utcParse('%Y-%m-%d'), fmtDay = d3.utcFormat('%-d %b %Y');
  const num = d3.format(',.2~f');
  const has = (v) => v !== null && v !== undefined && v !== '';
  const r2 = (v) => (v == null || isNaN(v) ? null : +(+v).toFixed(2));
  const monthName = (m) => { const d = m ? parseM(m) : null; return d ? fmtM(d) : '—'; };
  const withUnit = (v, unit) => v == null ? '—' : num(v) + (unit === '%' ? '%' : unit === 'days' ? ' days' : unit === 'turns' ? '×' : '');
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

  // One row per KPI and month for a factory (or all): averages for rates, sums for counts.
  function monthly(kpis, factory) {
    const rows = kpis.filter((r) => !factory || r.factory === factory);
    return d3.rollups(rows, (g) => {
      const k = g[0], reported = g.filter((r) => has(r.actual));
      const f = k.agg === 'sum' ? d3.sum : d3.mean;
      return {kpi_id: k.kpi_id, kpi: k.kpi, pillar: k.pillar, department: k.department, unit: k.unit, direction: k.direction, month: k.month,
        target: r2(f(reported.length ? reported : g, (r) => +r.target)),
        actual: reported.length ? r2(f(reported, (r) => +r.actual)) : null};
    }, (r) => r.kpi_id, (r) => r.month).flatMap(([, byMonth]) => byMonth.map(([, v]) => v));
  }
  // The chosen month's KPIs with gap and status.
  function scored(kpis, factory, month, previousMonth) {
    const all = monthly(kpis, factory);
    return all.filter((r) => r.month === month).map((r) => {
      const a = attainment(r.target, r.actual, r.direction);
      const prev = all.find((x) => x.kpi_id === r.kpi_id && x.month === previousMonth);
      return {...r, previous: prev ? prev.actual : null, attain: a,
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

  dash.calc('scorecard', {inputs: ['kpis'], title: 'KPI scorecard for the selected month',
    description: 'Each KPI for the chosen month and factory: target, actual, previous month, gap to target as a share of target, and status.',
    fn: (kpis) => {
      const p = dash.params(), months = monthsOf(kpis), month = pickMonth(months, p.month);
      return scored(kpis, p.factory, month, months[months.indexOf(month) - 1])
        .map(({kpi_id, kpi, pillar, department, unit, target, actual, previous, gap_pct, status}) => ({kpi_id, kpi, pillar, department, unit, target, actual, previous, gap_pct, status}));
    }});
  dash.calc('pillars', {inputs: ['kpis'], title: 'Pillar attainment',
    description: 'For each PQCDSM and Lean pillar: KPIs on target, on watch and off target, and average attainment against target capped at 100%.',
    fn: (kpis) => {
      const p = dash.params(), months = monthsOf(kpis), month = pickMonth(months, p.month);
      return byPillar(scored(kpis, p.factory, month));
    }});
  dash.calc('factories', {inputs: ['kpis'], title: 'Attainment by factory and pillar',
    description: 'Average attainment against target, capped at 100%, for each factory and pillar in the chosen month.',
    fn: (kpis) => {
      const p = dash.params(), months = monthsOf(kpis), month = pickMonth(months, p.month);
      return [...new Set(kpis.map((r) => r.factory))].sort().map((factory) => {
        const rows = scored(kpis, factory, month), row = {factory};
        byPillar(rows).forEach((x) => { row[x.pillar] = x.score; });
        const rated = rows.filter((r) => r.attain != null);
        row.overall = rated.length ? Math.round(d3.mean(rated, (r) => Math.min(r.attain, 1)) * 100) : null;
        return row;
      });
    }});
  dash.calc('trend', {inputs: ['kpis'], title: 'Monthly KPI trend',
    description: 'Target and actual for each KPI and month, for the chosen factory or all factories together.',
    fn: (kpis) => monthly(kpis, dash.params().factory).map(({kpi_id, month, target, actual}) => ({kpi_id, month, target, actual}))});
  dash.calc('summary', {inputs: ['kpis', 'actions'], title: 'Headline figures',
    description: 'Coverage of submissions, KPIs by status with change on the previous month, the weakest pillar, and open and overdue actions, for the chosen filters.',
    fn: (kpis, actions) => {
      const p = dash.params(), months = monthsOf(kpis), month = pickMonth(months, p.month), previous = months[months.indexOf(month) - 1] || null;
      const inPillar = (r) => !p.pillar || r.pillar === p.pillar;
      const tally = (m) => {
        if (!m) return null;
        const rows = scored(kpis, p.factory, m).filter(inPillar);
        const expected = kpis.filter((r) => r.month === m && (!p.factory || r.factory === p.factory) && inPillar(r));
        const reported = expected.filter((r) => has(r.actual)).length;
        return {kpis: rows.length, expected: expected.length, reported, coverage: expected.length ? Math.round(reported / expected.length * 100) : null,
          on_target: rows.filter((r) => r.status === 'On target').length, off_target: rows.filter((r) => r.status === 'Off target').length};
      };
      const now = tally(month), was = tally(previous);
      const worst = byPillar(scored(kpis, p.factory, month)).filter((x) => x.score != null && inPillar(x)).sort((a, b) => a.score - b.score)[0];
      const open = actions.filter((a) => (!p.factory || a.factory === p.factory) && inPillar(a) && a.status !== 'Closed');
      return [{month, previous_month: previous, ...now,
        coverage_change: was && was.coverage != null ? now.coverage - was.coverage : null,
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
  const note = (text) => el('p', 'isd-note', text);
  const noteRow = (text, span) => { const tr = el('tr'), td = el('td', 'isd-note', text); td.colSpan = span; tr.append(td); return tr; };
  const mark = (node, source, field, where) => { node.dataset.source = source; node.dataset.field = field; if (where) node.dataset.where = where; return node; };
  const inFilter = (rows) => { const p = dash.params(); return rows.filter((r) => !p.pillar || r.pillar === p.pillar); };
  function selected() {
    const all = rowsOf('scorecard'); if (!all) return null;
    const rows = inFilter(all), p = dash.params();
    return rows.find((r) => r.kpi_id === p.kpi) || rows.filter((r) => r.gap_pct != null).sort((a, b) => a.gap_pct - b.gap_pct)[0] || rows[0] || null;
  }
  const pick = (kpi_id) => dash.setParams({kpi: kpi_id});
  function setPills(node, status) { node.classList.remove('isd-ok', 'isd-warn', 'isd-bad', 'isd-none', 'isd-done'); if (CLS[status]) node.classList.add(CLS[status]); }

  // ---------- headline numbers ----------
  dash.draw('s', (node) => {
    if (loading('summary')) return;
    node.classList.remove('dash-skeleton');
    const rows = rowsOf('summary'), v = rows && rows[0] ? rows[0][node.dataset.field] : null, fmt = node.dataset.fmt;
    node.textContent = v == null ? '—' : fmt === 'pct' ? num(v) + '%' : fmt === 'month' ? monthName(v) : fmt === 'text' ? String(v)
      : fmt === 'delta' ? signed(v) : fmt === 'deltapts' ? signed(v, ' pts') : num(v);
    const good = node.dataset.good;
    if (good) {
      const ok = v != null && (good === 'up' ? v > 0 : good === 'down' ? v < 0 : v === 0);
      const bad = v != null && (good === 'up' ? v < 0 : good === 'down' ? v > 0 : v > 0);
      node.classList.toggle('isd-t-ok', ok && good !== 'zero'); node.classList.toggle('isd-t-bad', bad);
    }
  });

  // ---------- filters ----------
  dash.draw('month', (sel) => {
    const rows = rowsOf('kpis') || [], months = monthsOf(rows).reverse();
    sel.replaceChildren(...months.map((m) => new Option(monthName(m), m)));
    sel.value = pickMonth([...months].reverse(), dash.params().month) || '';
    sel.onchange = () => dash.setParams({month: sel.value, kpi: ''});
  });
  dash.draw('factory', (sel) => {
    const rows = rowsOf('kpis') || [];
    sel.replaceChildren(new Option('All factories', ''), ...[...new Set(rows.map((r) => r.factory))].sort().map((f) => new Option(f)));
    sel.value = dash.params().factory || '';
    sel.onchange = () => dash.setParams({factory: sel.value, kpi: ''});
  });
  document.querySelectorAll('.isd [data-set-pillar]').forEach((b) => b.addEventListener('click', () => {
    const want = b.dataset.setPillar;
    dash.setParams({pillar: dash.params().pillar === want ? '' : want, kpi: ''});
  }));
  document.querySelectorAll('.isd #f-reset').forEach((b) => b.addEventListener('click', () => dash.resetParams()));
  dash.onData(() => {
    const p = dash.params(), pillars = rowsOf('pillars') || [];
    document.querySelectorAll('.isd [data-set-pillar]').forEach((b) => {
      b.setAttribute('aria-pressed', String((p.pillar || '') === b.dataset.setPillar));
      if (b.classList.contains('isd-pcard')) {
        const row = pillars.find((x) => x.pillar === b.dataset.setPillar);
        b.classList.remove('isd-ok', 'isd-warn', 'isd-bad');
        if (row && row.score != null) b.classList.add(groupClass(row.score));
      }
    });
    document.querySelectorAll('.isd #f-reset').forEach((b) => { b.hidden = !(p.factory || p.pillar || p.kpi); });
  });

  // ---------- pillar cards ----------
  const pillarRow = (node) => (rowsOf('pillars') || []).find((x) => x.pillar === node.dataset.pillar);
  dash.draw('p', (node) => {
    if (loading('pillars')) return;
    node.classList.remove('dash-skeleton');
    const row = pillarRow(node), v = row ? row[node.dataset.field] : null;
    node.textContent = v == null ? '—' : num(v) + (node.dataset.fmt === 'pct' ? '%' : '');
  });
  dash.draw('p-status', (node) => {
    if (loading('pillars')) return;
    const row = pillarRow(node);
    node.textContent = row ? row.status : '—'; setPills(node, row ? row.status : '');
  });
  dash.draw('p-dots', (node) => {
    const rows = (rowsOf('scorecard') || []).filter((r) => r.pillar === node.dataset.pillar);
    node.replaceChildren(...rows.map((r) => { const i = el('i', CLS[r.status]); i.title = r.kpi + ': ' + r.status; return i; }));
  });

  // ---------- factory heat table ----------
  dash.draw('heat', (tb) => {
    if (loading('factories')) return;
    const rows = rowsOf('factories');
    if (!rows) { tb.replaceChildren(noteRow(failed('factories') ? 'This table could not load.' : '—', 9)); return; }
    const p = dash.params();
    tb.replaceChildren(...rows.map((r) => {
      const tr = el('tr', r.factory === p.factory ? 'isd-on' : ''); tr.dataset.key = encodeURIComponent(r.factory);
      const th = el('th'); th.scope = 'row';
      const b = el('button', 'isd-rowbtn', r.factory); b.type = 'button'; b.setAttribute('aria-pressed', String(r.factory === p.factory));
      b.onclick = () => dash.setParams({factory: p.factory === r.factory ? '' : r.factory, kpi: ''});
      th.append(b); tr.append(th);
      [...PILLARS, 'overall'].forEach((c) => { const td = el('td', groupClass(r[c])); td.append(el('span', '', r[c] == null ? '—' : num(r[c]))); tr.append(td); });
      return tr;
    }));
  });

  // ---------- top negative variances ----------
  dash.draw('gaps', (box) => {
    if (loading('scorecard')) return;
    box.classList.remove('dash-skeleton');
    const all = rowsOf('scorecard');
    if (!all) { box.replaceChildren(note(failed('scorecard') ? 'This chart could not load.' : '—')); return; }
    const rows = inFilter(all).filter((r) => r.gap_pct != null && r.gap_pct < 0).sort((a, b) => a.gap_pct - b.gap_pct).slice(0, 6);
    if (!rows.length) { box.replaceChildren(note('Every KPI in this selection is on target.')); return; }
    const max = Math.max(...rows.map((r) => -r.gap_pct)), sel = selected();
    box.replaceChildren(...rows.map((r) => {
      const b = el('button', 'isd-gap' + (sel && sel.kpi_id === r.kpi_id ? ' isd-on' : '')); b.type = 'button'; b.onclick = () => pick(r.kpi_id);
      const name = el('span'); name.append(el('span', '', r.kpi + ' '), el('small', '', r.pillar + ' · ' + withUnit(r.actual, r.unit) + ' vs ' + withUnit(r.target, r.unit)));
      const val = mark(el('span', 'isd-val', signed(r.gap_pct, '%')), 'scorecard', 'gap_pct', 'kpi_id=' + encodeURIComponent(r.kpi_id));
      const track = el('span', 'isd-track'), bar = el('i', r.status === 'Off target' ? 'isd-bad' : ''); bar.style.width = Math.max(3, (-r.gap_pct / max) * 100) + '%'; track.append(bar);
      b.append(name, val, track); return b;
    }));
  });

  // ---------- KPI table ----------
  function spark(points, status) {
    const W = 76, H = 22, pts = points.filter((d) => d.actual != null);
    const svg = d3.create('svg').attr('width', W).attr('height', H).attr('viewBox', `0 0 ${W} ${H}`).attr('role', 'img').attr('aria-label', 'Six-month trend');
    if (pts.length < 2) return svg.node();
    const x = d3.scalePoint(points.map((d) => d.month), [4, W - 6]);
    const [lo, hi] = d3.extent(pts, (d) => d.actual), y = d3.scaleLinear([lo, hi === lo ? lo + 1 : hi], [H - 4, 4]);
    svg.append('path').attr('d', d3.line().x((d) => x(d.month)).y((d) => y(d.actual))(pts)).attr('fill', 'none').attr('stroke-width', 1.5).style('stroke', 'var(--cds-chart-muted)');
    const last = pts[pts.length - 1];
    svg.append('circle').attr('cx', x(last.month)).attr('cy', y(last.actual)).attr('r', 3)
      .style('fill', status === 'On target' ? 'var(--color-ok)' : status === 'Watch' ? 'var(--color-warn)' : status === 'Off target' ? 'var(--color-bad)' : 'var(--cds-chart-muted)');
    return svg.node();
  }
  dash.draw('kpirows', (tb) => {
    if (loading('scorecard', 'trend')) return;
    const all = rowsOf('scorecard'), trend = rowsOf('trend') || [];
    if (!all) { tb.replaceChildren(noteRow(failed('scorecard') ? 'This table could not load.' : '—', 8)); return; }
    const rows = inFilter(all), sel = selected();
    if (!rows.length) { tb.replaceChildren(noteRow('No KPIs match these filters.', 8)); return; }
    tb.replaceChildren(...rows.map((r) => {
      const tr = el('tr', sel && sel.kpi_id === r.kpi_id ? 'isd-on' : ''); tr.dataset.key = encodeURIComponent(r.kpi_id);
      const th = el('th'); th.scope = 'row'; const b = el('button', 'isd-rowbtn', r.kpi); b.type = 'button'; b.onclick = () => pick(r.kpi_id); th.append(b);
      const gap = el('td', 'isd-num' + (r.status === 'Off target' ? ' isd-t-bad' : ''), signed(r.gap_pct, '%'));
      const tdSpark = el('td'); tdSpark.dataset.source = 'trend'; tdSpark.append(spark(trend.filter((t) => t.kpi_id === r.kpi_id).sort((a, c) => d3.ascending(a.month, c.month)), r.status));
      const st = el('td'), pill = el('span', 'isd-pill', r.status); setPills(pill, r.status); st.append(pill);
      tr.append(th, el('td', '', r.pillar), el('td', 'isd-num', withUnit(r.target, r.unit)), el('td', 'isd-num', withUnit(r.actual, r.unit)), el('td', 'isd-num', withUnit(r.previous, r.unit)), gap, tdSpark, st);
      return tr;
    }));
  });

  // ---------- drill-down ----------
  dash.draw('sel', (node) => {
    if (loading('scorecard')) return;
    const k = selected(), f = node.dataset.f;
    if (!k) { node.textContent = '—'; return; }
    const text = f === 'target' || f === 'actual' ? withUnit(k[f], k.unit) : f === 'gap_pct' ? signed(k.gap_pct, '%') : String(k[f] ?? '—');
    node.replaceChildren(mark(el('span', f === 'gap_pct' && k.status === 'Off target' ? 'isd-t-bad' : '', text), 'scorecard', f, 'kpi_id=' + encodeURIComponent(k.kpi_id)));
  });
  dash.draw('trendchart', (box) => {
    if (loading('trend', 'scorecard')) return;
    box.classList.remove('dash-skeleton');
    const trend = rowsOf('trend'), k = trend ? selected() : null;
    if (!k) { box.replaceChildren(note(failed('trend', 'scorecard') ? 'This chart could not load.' : 'No KPI matches these filters.')); return; }
    const pts = trend.filter((r) => r.kpi_id === k.kpi_id).sort((a, b) => d3.ascending(a.month, b.month));
    const W = Math.max(240, box.clientWidth), H = 230;
    const vals = pts.flatMap((r) => [r.actual, r.target]).filter((v) => v != null);
    let [lo, hi] = d3.extent(vals); const pad = (hi - lo || Math.abs(hi) || 1) * 0.3;
    const y = d3.scaleLinear([lo >= 0 ? Math.max(0, lo - pad) : lo - pad, hi + pad], [0, 1]).nice(4);
    const ticks = y.ticks(4), labels = ticks.map((t) => num(t));
    const m = {top: 12, right: 14, bottom: 26, left: 12 + d3.max(labels, (s) => s.length) * 7};
    y.range([H - m.bottom, m.top]);
    const x = d3.scalePoint(pts.map((r) => r.month), [m.left, W - m.right]).padding(0.5);
    const svg = d3.create('svg').attr('width', W).attr('height', H).attr('viewBox', `0 0 ${W} ${H}`).attr('role', 'img')
      .attr('aria-label', `${k.kpi}: monthly actual against target, ${monthName(pts[0].month)} to ${monthName(pts[pts.length - 1].month)}`);
    const g = svg.append('g');
    g.selectAll('line').data(ticks).join('line').attr('x1', m.left).attr('x2', W - m.right).attr('y1', (t) => y(t)).attr('y2', (t) => y(t)).style('stroke', 'var(--cds-chart-grid)');
    g.selectAll('text.y').data(ticks).join('text').attr('class', 'isd-tick y').attr('x', m.left - 6).attr('y', (t) => y(t)).attr('dy', '0.32em').attr('text-anchor', 'end').text((t) => num(t));
    g.selectAll('text.x').data(pts).join('text').attr('class', 'isd-tick x').attr('x', (r) => x(r.month)).attr('y', H - 8).attr('text-anchor', 'middle').text((r) => fmtMon(parseM(r.month)));
    svg.append('path').attr('d', d3.line().defined((r) => r.target != null).x((r) => x(r.month)).y((r) => y(r.target))(pts))
      .attr('fill', 'none').attr('stroke-width', 1.5).attr('stroke-dasharray', '5 4').style('stroke', 'var(--cds-chart-reference)');
    const actual = pts.filter((r) => r.actual != null);
    svg.append('path').attr('d', d3.line().x((r) => x(r.month)).y((r) => y(r.actual))(actual)).attr('fill', 'none').attr('stroke-width', 2).style('stroke', dash.colors[0]);
    svg.selectAll('circle.pt').data(actual).join('circle').attr('class', 'pt').attr('cx', (r) => x(r.month)).attr('cy', (r) => y(r.actual))
      .attr('r', (r, i) => (i === actual.length - 1 ? 5 : 3)).style('fill', dash.colors[0]);
    const focus = svg.append('line').attr('y1', m.top).attr('y2', H - m.bottom).style('stroke', 'var(--cds-chart-axis)').attr('visibility', 'hidden');
    const tip = el('div', 'isd-tip'); tip.hidden = true;
    const show = (event) => {
      const px = d3.pointer(event, svg.node())[0] * (W / (svg.node().getBoundingClientRect().width || W));
      const r = d3.least(pts, (d) => Math.abs(x(d.month) - px)); if (!r) return;
      focus.attr('x1', x(r.month)).attr('x2', x(r.month)).attr('visibility', 'visible');
      const head = el('b', '', monthName(r.month)), a = el('div'), t = el('div');
      a.append(el('span', '', 'Actual '), document.createTextNode(withUnit(r.actual, k.unit)));
      t.append(el('span', '', 'Target '), document.createTextNode(withUnit(r.target, k.unit)));
      tip.replaceChildren(head, a, t); tip.hidden = false;
      const tw = tip.offsetWidth, th = tip.offsetHeight, cy = y(r.actual != null ? r.actual : r.target);
      tip.style.left = Math.max(0, Math.min(box.clientWidth - tw, x(r.month) - tw / 2)) + 'px';
      tip.style.top = Math.max(0, cy - th - 12) + 'px';
    };
    svg.on('pointermove', show).on('pointerdown', show).on('pointerleave', () => { tip.hidden = true; focus.attr('visibility', 'hidden'); });
    box.replaceChildren(svg.node(), tip);
  });

  // ---------- actions ----------
  dash.draw('actrows', (tb) => {
    if (loading('actions')) return;
    const all = rowsOf('actions');
    if (!all) { tb.replaceChildren(noteRow(failed('actions') ? 'This table could not load.' : '—', 7)); return; }
    const p = dash.params(), order = {Overdue: 0, Open: 1, Closed: 2};
    const rows = inFilter(all).filter((a) => !p.factory || a.factory === p.factory)
      .sort((a, b) => d3.ascending(order[a.status] ?? 1, order[b.status] ?? 1) || d3.ascending(a.due_date, b.due_date));
    if (!rows.length) { tb.replaceChildren(noteRow('No actions are logged for this selection.', 7)); return; }
    tb.replaceChildren(...rows.map((a) => {
      const tr = el('tr', a.status === 'Closed' ? 'isd-closed' : ''); tr.dataset.key = encodeURIComponent(a.id);
      const th = el('th', '', a.kpi); th.scope = 'row';
      const due = parseDay(a.due_date), st = el('td'), pill = el('span', 'isd-pill', a.status);
      pill.classList.add(a.status === 'Overdue' ? 'isd-bad' : a.status === 'Closed' ? 'isd-done' : 'isd-warn'); st.append(pill);
      const tdDue = el('td', a.status === 'Overdue' ? 'isd-t-bad' : '', due ? fmtDay(due) : a.due_date); tdDue.style.whiteSpace = 'nowrap';
      const tdF = el('td', '', a.factory); tdF.style.whiteSpace = 'nowrap';
      tr.append(th, tdF, el('td', 'isd-wrapcell', a.root_cause), el('td', 'isd-wrapcell', a.action), el('td', '', a.owner), tdDue, st);
      return tr;
    }));
  });
})();
