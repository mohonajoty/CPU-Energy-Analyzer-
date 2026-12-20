/* script.js - user interface only.
 * All power / energy / time formulas live in src/cpu_simulator.c (WebAssembly).
 * This file reads inputs, calls the exported C functions, and draws the results. */
(() => {
'use strict';

/* Set this if the site is not hosted on github.io (it is auto-detected there). */
const REPO_FALLBACK = 'https://github.com/YOUR-USERNAME/CPU-Energy-Analyzer';
const BRANCH = 'main';

/* Labels only. Index order matches the C arrays. */
const WORKLOADS = [
  { name: 'Web Browsing', desc: 'Light, bursty page rendering and scripts.',
    icon: '<circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3c3 3 3 15 0 18M12 3c-3 3-3 15 0 18"/>' },
  { name: 'Data Processing', desc: 'Sorting, filtering and number crunching.',
    icon: '<ellipse cx="12" cy="6" rx="8" ry="3"/><path d="M4 6v6c0 1.7 3.6 3 8 3s8-1.3 8-3V6M4 12v6c0 1.7 3.6 3 8 3s8-1.3 8-3v-6"/>' },
  { name: 'Video Processing', desc: 'Sustained, heavy frame encoding.',
    icon: '<rect x="3" y="5" width="18" height="14" rx="2"/><path d="M10 9.5v5l4.5-2.5z"/>' },
  { name: 'File Compression', desc: 'Steady, CPU-bound packing of data.',
    icon: '<path d="M4 8l8-4 8 4v8l-8 4-8-4zM4 8l8 4 8-4M12 12v8"/>' }
];
const INTENSITIES = ['Low', 'Medium', 'High'];
const CPUS = ['CPU A', 'CPU B', 'CPU C'];
const CPU_COLORS = ['#00E599', '#F5B942', '#00B981'];
/* Field ids shared with cpu_simulator.c */
const F = { UTIL: 0, ACT: 1, DYN: 2, STAT: 3, TOTAL: 4, TIME: 5, ENERGY: 6, INSTR: 7 };
const FN_DOCS = {
  calculate_dynamic_power: 'Pdynamic = α × C × V² × f. Power spent when transistors switch.',
  calculate_total_power: 'Ptotal = Pdynamic + Pstatic. Adds leakage power.',
  estimate_execution_time: 'Time = instructions ÷ (f × performance coefficient).',
  calculate_energy: 'Energy = Ptotal × Time, in joules.',
  calculate_cpu_utilization: 'Workload base utilization × intensity factor, capped at 100%.',
  simulate: 'Internal helper: runs the full model for one workload, intensity and CPU.',
  run_simulation: 'Entry point called from JavaScript. Stores one complete result.',
  compare_processors: 'Runs CPU A, B and C under identical conditions and finds the lowest power, fastest time and lowest energy.',
  sim_result: 'Getter: reads one field of the latest simulation.',
  cmp_result: 'Getter: reads one field of one CPU from the comparison.',
  cmp_best: 'Getter: index of the best CPU for power, time or energy.'
};

const $ = id => document.getElementById(id);
let eng = null;
const sel = { w: null, i: 1, c: 0 };
const charts = {};
let state = null;           /* latest data from the C engine */

/* ---------- Helpers ---------- */
const fmt = (x, d = 2) => Number(x).toFixed(d);
const sci = x => Number(x).toExponential(1).replace('e+', 'e');
function chip(id, kind, text) {
  const el = $(id);
  el.querySelector('.dot').className = 'dot ' + kind;
  el.querySelector('span:last-child').textContent = text;
}
function repoUrl() {
  const h = location.hostname;
  if (h.endsWith('.github.io')) {
    const repo = location.pathname.split('/')[1];
    if (repo) return `https://github.com/${h.split('.')[0]}/${repo}`;
  }
  return REPO_FALLBACK;
}

/* ---------- Load the C engine (WebAssembly) ---------- */
async function loadEngine() {
  if (window.__wasmLoadFailed || typeof createCpuModule !== 'function') {
    throw new Error('wasm/cpu_simulator.js was not found. It is generated from the C source by the GitHub Actions build (or build.sh locally).');
  }
  const m = await createCpuModule({ locateFile: f => 'wasm/' + f });
  const n = 'number';
  return {
    run: m.cwrap('run_simulation', n, [n, n, n]),
    compare: m.cwrap('compare_processors', n, [n, n]),
    sim: m.cwrap('sim_result', n, [n]),
    cmp: m.cwrap('cmp_result', n, [n, n]),
    best: m.cwrap('cmp_best', n, [n]),
    cpu: m.cwrap('cpu_param', n, [n, n]),
    wl: m.cwrap('workload_param', n, [n, n]),
    it: m.cwrap('intensity_param', n, [n, n])
  };
}

/* ---------- Read results out of C ---------- */
const readSim = () => ({
  util: eng.sim(F.UTIL), act: eng.sim(F.ACT), dyn: eng.sim(F.DYN), stat: eng.sim(F.STAT),
  total: eng.sim(F.TOTAL), time: eng.sim(F.TIME), energy: eng.sim(F.ENERGY), instr: eng.sim(F.INSTR)
});
const readCmp = c => ({
  total: eng.cmp(c, F.TOTAL), time: eng.cmp(c, F.TIME), energy: eng.cmp(c, F.ENERGY)
});

function runAll() {
  const { w, i, c } = sel;
  if (w === null) throw new Error('Select a workload first.');
  if (![w, i, c].every(Number.isInteger)) throw new Error('Invalid selection.');
  if (eng.run(w, i, c) !== 0) throw new Error('The C engine rejected these inputs.');
  const main = readSim();
  if (eng.compare(w, i) !== 0) throw new Error('The C engine could not compare processors.');
  const cmp = CPUS.map((_, k) => readCmp(k));
  const best = { power: eng.best(0), time: eng.best(1), energy: eng.best(2) };
  const sweep = WORKLOADS.map((_, k) => { eng.run(k, i, c); return readSim(); });
  eng.run(w, i, c);   /* leave the selected simulation as the engine's latest */
  state = { w, i, c, main, cmp, best, sweep };
}

/* ---------- Rendering ---------- */
function renderResults() {
  const s = state, m = s.main;
  $('mUtil').textContent = fmt(m.util * 100, 1);
  $('mPower').textContent = fmt(m.total);
  $('mTime').textContent = fmt(m.time);
  $('mEnergy').textContent = fmt(m.energy);
  document.querySelectorAll('.card').forEach(c => { c.classList.remove('pop'); void c.offsetWidth; c.classList.add('pop'); });
  $('rWork').textContent = WORKLOADS[s.w].name;
  $('rInt').textContent = INTENSITIES[s.i];
  $('rCpu').textContent = CPUS[s.c];
  $('rStatus').textContent = 'Simulation complete';
  $('analysis').textContent =
    `${CPUS[s.c]} completed the ${WORKLOADS[s.w].name} workload at ${INTENSITIES[s.i]} intensity with an estimated power consumption of ${fmt(m.total)} W ` +
    `and energy consumption of ${fmt(m.energy)} J. It ran for ${fmt(m.time)} s at ${fmt(m.util * 100, 1)}% CPU utilization.`;
  chip('chipSim', 'ok', 'Simulation: complete');
  chip('chipWork', 'ok', `Workload: ${WORKLOADS[s.w].name}`);

  /* Comparison table */
  const b = s.best;
  const rows = s.cmp.map((r, k) =>
    `<tr><td>${CPUS[k]}</td><td class="num ${b.power === k ? 'best' : ''}">${fmt(r.total)} W</td>` +
    `<td class="num ${b.time === k ? 'best' : ''}">${fmt(r.time)} s</td>` +
    `<td class="num ${b.energy === k ? 'best' : ''}">${fmt(r.energy)} J</td></tr>`).join('');
  $('cmpTable').innerHTML = '<thead><tr><th>Processor</th><th>Power</th><th>Execution time</th><th>Energy</th></tr></thead><tbody>' + rows + '</tbody>';
  $('cmpNote').textContent = `${WORKLOADS[s.w].name}, ${INTENSITIES[s.i]} intensity. All three processors ran the same workload in the C engine.`;
  let text = `${CPUS[b.energy]} has the lowest energy consumption (${fmt(s.cmp[b.energy].energy)} J), ` +
    `${CPUS[b.power]} the lowest power (${fmt(s.cmp[b.power].total)} W), and ${CPUS[b.time]} the fastest execution (${fmt(s.cmp[b.time].time)} s).`;
  if (b.power !== b.energy) text += ` Lowest power is not lowest energy here: ${CPUS[b.energy]} wins on energy because power and time together decide it.`;
  $('cmpAnalysis').textContent = text + ` Most energy-efficient for this task: ${CPUS[b.energy]}.`;

  /* Calculation trace (numbers read from C) */
  const p = k => eng.cpu(s.c, k);
  $('trace').textContent =
`Utilization U = ${fmt(m.util * 100, 1)} %
α = base activity × U = ${fmt(p(3))} × ${fmt(m.util, 3)} = ${fmt(m.act, 3)}
Pdynamic = α × C × V² × f
         = ${fmt(m.act, 3)} × ${sci(p(2))} F × (${fmt(p(1))} V)² × ${sci(p(0))} Hz = ${fmt(m.dyn)} W
Ptotal = Pdynamic + Pstatic = ${fmt(m.dyn)} + ${fmt(m.stat)} = ${fmt(m.total)} W
Time = instructions ÷ (f × coefficient)
     = ${sci(m.instr)} ÷ (${sci(p(0))} × ${fmt(p(5), 1)}) = ${fmt(m.time)} s
Energy = Ptotal × Time = ${fmt(m.total)} × ${fmt(m.time)} = ${fmt(m.energy)} J`;
  $('wlChartNote').textContent = `${CPUS[s.c]}, ${INTENSITIES[s.i]} intensity: dynamic and static power for every workload.`;
  renderCharts();
}

function upsert(key, canvasId, type, labels, datasets, unit, stacked) {
  if (!window.Chart) return;
  if (charts[key]) { charts[key].data.labels = labels; charts[key].data.datasets = datasets; charts[key].update(); return; }
  charts[key] = new Chart($(canvasId), {
    type, data: { labels, datasets },
    options: { responsive: true, maintainAspectRatio: false,
      plugins: { legend: { display: datasets.length > 1 } },
      scales: { x: { stacked, grid: { display: false } },
                y: { stacked, beginAtZero: true, grid: { color: '#26352E' }, title: { display: true, text: unit } } } }
  });
}
function renderCharts() {
  const s = state;
  const one = (label, vals) => [{ label, data: vals, backgroundColor: CPU_COLORS, borderRadius: 4 }];
  upsert('power', 'chPower', 'bar', CPUS, one('Power (W)', s.cmp.map(r => r.total)), 'Watts');
  upsert('time', 'chTime', 'bar', CPUS, one('Time (s)', s.cmp.map(r => r.time)), 'Seconds');
  upsert('energy', 'chEnergy', 'bar', CPUS, one('Energy (J)', s.cmp.map(r => r.energy)), 'Joules');
  upsert('wl', 'chWorkload', 'bar', WORKLOADS.map(x => x.name), [
    { label: 'Dynamic (W)', data: s.sweep.map(r => r.dyn), backgroundColor: '#00E599' },
    { label: 'Static (W)', data: s.sweep.map(r => r.stat), backgroundColor: '#26352E' }
  ], 'Watts', true);
}

function resetAll() {
  state = null;
  sel.w = null; sel.i = 1; sel.c = 0;
  ['mUtil', 'mPower', 'mTime', 'mEnergy'].forEach(id => $(id).textContent = '--');
  ['rWork', 'rInt', 'rCpu'].forEach(id => $(id).textContent = '--');
  $('rStatus').textContent = 'Not run yet';
  $('analysis').textContent = 'Choose a workload, intensity and processor, then select Start simulation.';
  $('cmpTable').innerHTML = ''; $('cmpAnalysis').textContent = '';
  $('cmpNote').textContent = 'Select Compare all CPUs on the dashboard to fill this table.';
  $('trace').textContent = 'Run a simulation to see the trace.';
  $('wlChartNote').textContent = 'Run a simulation to see all four workloads on the selected processor and intensity.';
  $('formError').textContent = '';
  Object.keys(charts).forEach(k => { charts[k].destroy(); delete charts[k]; });
  chip('chipSim', 'idle', 'Simulation: idle');
  chip('chipWork', 'idle', 'Workload: none');
  buildPickers();
}

/* ---------- Controls ---------- */
function buildPickers() {
  $('workloadPicker').innerHTML = WORKLOADS.map((w, k) =>
    `<button class="wl ${sel.w === k ? 'on' : ''}" data-k="${k}" aria-pressed="${sel.w === k}">
       <svg viewBox="0 0 24 24" aria-hidden="true">${w.icon}</svg><b>${w.name}</b><span>${w.desc}</span></button>`).join('');
  const seg = (arr, cur) => arr.map((n, k) => `<button data-k="${k}" class="${cur === k ? 'on' : ''}" aria-pressed="${cur === k}">${n}</button>`).join('');
  $('intensityPicker').innerHTML = seg(INTENSITIES, sel.i);
  $('cpuPicker').innerHTML = seg(CPUS, sel.c);
}
function bindPickers() {
  const bind = (id, key) => $(id).addEventListener('click', e => {
    const b = e.target.closest('button'); if (!b) return;
    sel[key] = Number(b.dataset.k); $('formError').textContent = '';
    buildPickers();
    if (key === 'w') chip('chipWork', 'idle', `Workload: ${WORKLOADS[sel.w].name} (selected)`);
  });
  bind('workloadPicker', 'w'); bind('intensityPicker', 'i'); bind('cpuPicker', 'c');
}
function act(goCompare) {
  try {
    chip('chipSim', 'wait', 'Simulation: running');
    runAll(); renderResults();
    if (goCompare) location.hash = '#comparison';
  } catch (err) {
    chip('chipSim', 'fail', 'Simulation: error');
    $('formError').textContent = err.message;
  }
}

/* ---------- Static tables filled from C ---------- */
function buildTables() {
  const wlRows = WORKLOADS.map((w, k) =>
    `<tr><td>${w.name}</td><td>${w.desc}</td><td class="num">${fmt(eng.wl(k, 0), 0)} G</td><td class="num">${fmt(eng.wl(k, 1) * 100, 0)}%</td></tr>`).join('');
  $('workloadTable').innerHTML = '<thead><tr><th>Workload</th><th>Description</th><th>Instructions (Medium)</th><th>Base utilization</th></tr></thead><tbody>' + wlRows + '</tbody>';
  const iw = INTENSITIES.map((n, k) => `${n}: ${fmt(eng.it(k, 0), 2)}× size, ${fmt(eng.it(k, 1), 2)}× utilization`).join(' | ');
  $('workloadTable').parentElement.insertAdjacentHTML('afterend', `<p class="muted">Intensity factors: ${iw}</p>`);
  const prm = [['Frequency (Hz)', 0, sci], ['Voltage (V)', 1, v => fmt(v)], ['Capacitance (F)', 2, sci],
    ['Base activity factor', 3, v => fmt(v)], ['Static power (W)', 4, v => fmt(v, 1)], ['Performance coefficient', 5, v => fmt(v, 1)]];
  $('cpuTable').innerHTML = '<thead><tr><th>Parameter</th>' + CPUS.map(c => `<th>${c}</th>`).join('') + '</tr></thead><tbody>' +
    prm.map(([n, p, f]) => `<tr><td>${n}</td>${CPUS.map((_, c) => `<td class="num">${f(eng.cpu(c, p))}</td>`).join('')}</tr>`).join('') + '</tbody>';
}

/* ---------- Source code explorer ---------- */
const esc = s => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
const wrap = (cls, text) => text.split('\n').map(l => `<span class="${cls}">${esc(l)}</span>`).join('\n');
const KW_C = /^(if|else|for|while|return|switch|case|break|static|const|double|int|void|char|struct|typedef|enum|define|include|ifdef|endif|sizeof)$/;
const KW_JS = /^(const|let|var|function|return|if|else|for|while|async|await|new|throw|try|catch|typeof|null|true|false|of|in|switch|case|break|continue|class)$/;
const RE_C = /(\/\*[\s\S]*?\*\/|\/\/[^\n]*)|("(?:\\.|[^"\\\n])*"|'(?:\\.|[^'\\\n])*'|<[\w.\/]+\.h>)|(^[ \t]*#[ \t]*\w+)|(\b\d[\d.]*(?:e[+-]?\d+)?[fFuUlL]*\b)|([A-Za-z_]\w*)(?=\s*\()|(\b[A-Za-z_]\w*\b)/gm;
const RE_JS = /(\/\*[\s\S]*?\*\/|\/\/[^\n]*)|("(?:\\.|[^"\\\n])*"|'(?:\\.|[^'\\\n])*'|\x60(?:\\.|[^\x60\\])*\x60)|(^\0)|(\b\d[\d.]*\b)|([A-Za-z_$][\w$]*)(?=\s*\()|(\b[A-Za-z_$][\w$]*\b)/gm;
const RE_CSS = /(\/\*[\s\S]*?\*\/)|("[^"\n]*"|'[^'\n]*')|(#[0-9a-fA-F]{3,8}\b)|((?<![\w-])\d*\.?\d+(?:px|rem|em|%|vh|vw|s|deg|ms)?)|([\w-]+)(?=\s*:)|(@[\w-]+)/g;

function highlight(code, lang) {
  let html;
  if (lang === 'html') {
    html = esc(code).split(/(&lt;!--[\s\S]*?--&gt;)/).map((part, k) => k % 2
      ? part.split('\n').map(l => `<span class="t-c">${l}</span>`).join('\n')
      : part
          .replace(/(\s)([\w:-]+)(=)("[^"\n]*")/g, '$1<span class="t-a">$2</span>$3<span class="t-s">$4</span>')
          .replace(/(&lt;\/?)([\w-]+)/g, '$1<span class="t-k">$2</span>')).join('');
  } else {
    const kw = lang === 'c' ? KW_C : KW_JS;
    const re = lang === 'c' ? RE_C : lang === 'js' ? RE_JS : RE_CSS;
    let out = '', last = 0, m;
    re.lastIndex = 0;
    while ((m = re.exec(code))) {
      out += esc(code.slice(last, m.index));
      last = re.lastIndex;
      const t = m[0];
      if (m[1] !== undefined) out += wrap('t-c', t);
      else if (m[2] !== undefined) out += wrap(lang === 'css' ? 't-s' : 't-s', t);
      else if (lang === 'css') out += m[3] ? wrap('t-n', t) : m[4] ? wrap('t-n', t) : m[5] ? wrap('t-k', t) : wrap('t-p', t);
      else if (m[3] !== undefined && lang === 'c') out += wrap('t-p', t);
      else if (m[4] !== undefined) out += wrap('t-n', t);
      else if (m[5] !== undefined) out += kw.test(t) ? wrap('t-k', t) : wrap('t-f', t);
      else out += kw.test(t) ? wrap('t-k', t) : esc(t);
    }
    html = out + esc(code.slice(last));
  }
  return html.split('\n').map((l, n) => `<span class="ln" data-n="${n + 1}">${l || ' '}</span>`).join('');
}

const srcCache = {};
let srcTab = { file: 'src/cpu_simulator.c', lang: 'c' };
async function showSource(file, lang, jumpTo) {
  srcTab = { file, lang };
  document.querySelectorAll('#srcTabs button').forEach(b => b.classList.toggle('on', b.dataset.file === file));
  $('srcName').textContent = file;
  const view = $('srcView');
  try {
    if (!srcCache[file]) {
      view.innerHTML = '<code>Loading...</code>';
      const r = await fetch(file, { cache: 'no-store' });
      if (!r.ok) throw new Error(`HTTP ${r.status}`);
      srcCache[file] = await r.text();
    }
    const code = srcCache[file];
    view.innerHTML = '<code>' + highlight(code, lang) + '</code>';
    $('srcInfo').textContent = `${code.split('\n').length} lines`;
    if (jumpTo) {
      const el = view.querySelector(`.ln[data-n="${jumpTo}"]`);
      if (el) { el.classList.add('hl'); view.scrollTop = el.offsetTop - 60; }
    }
  } catch (err) {
    view.innerHTML = `<code>Could not load ${esc(file)} (${esc(err.message)}). If you opened index.html from disk, serve the folder with: python3 -m http.server</code>`;
  }
}
async function buildFnList() {
  try {
    const r = await fetch('src/cpu_simulator.c', { cache: 'no-store' });
    srcCache['src/cpu_simulator.c'] = await r.text();
    const re = /^(?:EXPORT\s+)?(?:static\s+)?(?:double|int|void|SimResult)\s+(\w+)\s*\(/;
    const items = [];
    srcCache['src/cpu_simulator.c'].split('\n').forEach((line, n) => {
      const m = re.exec(line);
      if (m && FN_DOCS[m[1]]) items.push(`<div class="fn"><button data-line="${n + 1}">${m[1]}()</button><span>${FN_DOCS[m[1]]} (line ${n + 1})</span></div>`);
    });
    $('fnList').innerHTML = items.join('');
  } catch (e) { $('fnList').textContent = 'Function list unavailable: source file could not be loaded.'; }
}
function bindSource() {
  const repo = repoUrl();
  $('lnkRepo').href = repo;
  $('lnkC').href = `${repo}/blob/${BRANCH}/src/cpu_simulator.c`;
  $('srcTabs').addEventListener('click', e => { const b = e.target.closest('button'); if (b) showSource(b.dataset.file, b.dataset.lang); });
  $('btnViewC').addEventListener('click', () => { showSource('src/cpu_simulator.c', 'c'); $('srcView').scrollIntoView({ behavior: 'smooth' }); });
  $('fnList').addEventListener('click', async e => {
    const b = e.target.closest('button'); if (!b) return;
    await showSource('src/cpu_simulator.c', 'c', Number(b.dataset.line));
    $('srcView').scrollIntoView({ behavior: 'smooth', block: 'center' });
  });
}

/* ---------- Navigation ---------- */
function route() {
  const page = (location.hash || '#dashboard').slice(1);
  const id = document.getElementById('page-' + page) ? page : 'dashboard';
  document.querySelectorAll('.page').forEach(p => p.hidden = p.id !== 'page-' + id);
  document.querySelectorAll('#nav a').forEach(a => a.classList.toggle('on', a.dataset.page === id));
  if (id === 'source' && !$('srcView').dataset.ready) { $('srcView').dataset.ready = '1'; showSource(srcTab.file, srcTab.lang); }
  window.scrollTo(0, 0);
}

/* ---------- Start ---------- */
async function init() {
  buildPickers(); bindPickers(); bindSource(); buildFnList();
  window.addEventListener('hashchange', route); route();
  $('btnStart').addEventListener('click', () => act(false));
  $('btnCompare').addEventListener('click', () => act(true));
  $('btnCompare2').addEventListener('click', () => act(false));
  $('btnReset').addEventListener('click', resetAll);
  if (!window.Chart) document.querySelectorAll('.chart').forEach(c => c.textContent = 'Charts unavailable: Chart.js could not be loaded (check your internet connection).');
  try {
    eng = await loadEngine();
    buildTables();
    chip('chipWasm', 'ok', 'WASM engine: ready (C)');
    ['btnStart', 'btnCompare', 'btnCompare2'].forEach(id => $(id).disabled = false);
  } catch (err) {
    chip('chipWasm', 'fail', 'WASM engine: failed to load');
    const box = $('wasmError'); box.hidden = false;
    box.textContent = 'The C engine could not start. ' + err.message + ' Simulation is disabled. You can still read the source code in the Source Code page.';
  }
}
init();
})();
