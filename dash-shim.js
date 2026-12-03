// Minimal data layer for the standalone page: loads the CSV files, runs the
// calculations declared in app.js, and redraws when a filter or the width changes.
(() => {
  const DEFAULTS = {month: '2026-11', factory: '', pillar: '', kpi: ''};
  const FILES = {kpis: 'data/kpis.csv', actions: 'data/actions.csv'};
  let params = {...DEFAULTS};
  const sets = {}, calcs = {}, draws = [], listeners = [];
  let cache = {}, queued = false;

  function render() {
    queued = false; cache = {};
    listeners.forEach((fn) => { try { fn(); } catch (e) { console.error(e); } });
    draws.forEach(([name, fn]) => document.querySelectorAll('[data-draw="' + name + '"]').forEach((node) => {
      try { fn(node); } catch (e) { console.error(name, e); }
    }));
  }
  const schedule = () => { if (!queued) { queued = true; requestAnimationFrame(render); } };

  window.dash = {
    colors: ['var(--series-1)', 'var(--series-2)'],
    data(id) {
      if (!calcs[id]) return sets[id] || {status: 'missing', data: []};
      if (cache[id]) return cache[id];
      const inputs = calcs[id].inputs.map((i) => dash.data(i));
      let out;
      if (inputs.some((d) => d.status === 'error')) out = {status: 'error', data: null};
      else if (inputs.some((d) => d.status !== 'ok')) out = {status: 'loading', data: null};
      else {
        try { out = {status: 'ok', data: calcs[id].fn(...inputs.map((d) => d.data))}; }
        catch (e) { console.error(id, e); out = {status: 'error', data: null, message: String(e)}; }
      }
      return (cache[id] = out);
    },
    calc(id, def) { calcs[id] = def; },
    draw(name, fn) { if (fn) draws.push([name, fn]); else schedule(); },
    onData(fn) { listeners.push(fn); },
    params: () => ({...params}),
    setParams(next) { params = {...params, ...next}; schedule(); },
    resetParams() { params = {...DEFAULTS}; schedule(); },
    refresh() {}, setLink() {},
  };

  Object.entries(FILES).forEach(([id, url]) => {
    sets[id] = {status: 'loading', data: []};
    d3.csv(url).then(
      (rows) => { sets[id] = {status: 'ok', data: rows}; schedule(); },
      (err) => { console.error(err); sets[id] = {status: 'error', data: [], message: String(err)}; schedule(); });
  });
  let timer;
  window.addEventListener('resize', () => { clearTimeout(timer); timer = setTimeout(schedule, 120); });
  document.addEventListener('DOMContentLoaded', schedule);
})();
