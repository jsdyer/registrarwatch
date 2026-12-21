import { PAGE_SIZE, rateChange, compare, normalize, periodLabel, parseSource } from './model.mjs';

import { showEndings } from './endings.mjs';
let edition;
const el = id => document.getElementById(id);
const fmt = new Intl.NumberFormat('en-CA');
const score = new Intl.NumberFormat('en-CA', { maximumFractionDigits: 2 });
const initial = new URLSearchParams(location.search);
let periods = [];
let page = 0;
let selectedId = null;
let peerId = null;

function cell(row, value) {
  const td = row.insertCell();
  td.textContent = value;
  td.dataset.label = row.closest('table').tHead.rows[0].cells[td.cellIndex].textContent;
  return td;
}

function syncUrl() {
  const url = new URL(location.href);
  for (const [key, value] of Object.entries({ period: el('period').value, registrar: selectedId, compare: peerId })) {
    if (value) url.searchParams.set(key, value);
    else url.searchParams.delete(key);
  }
  history.replaceState(null, '', url);
  el('share').href = url.href;
}

function choices() {
  const labels = new Map();
  for (const period of periods) {
    for (const row of period.rows) if (!labels.has(row.id)) labels.set(row.id, row.name);
  }
  return [...labels].sort((a, b) => a[1].localeCompare(b[1]) || a[0] - b[0]);
}

function renderSnapshot(active, names, current, earlier) {
  const box = el('readouts');
  box.replaceChildren();
  active.forEach((key, i) => {
    const row = current.rows[i];
    const change = rateChange(row, earlier?.rows[i]);
    const card = document.createElement('div');
    const title = document.createElement('span');
    title.textContent = row?.name || names.get(key);
    const value = document.createElement('strong');
    value.textContent = !row ? 'No row' : row.rate > 0 && row.rate < 0.01 ? '<0.01' : score.format(row.rate);
    const note = document.createElement('span');
    if (change === null) note.textContent = earlier ? 'No comparable pair of rows' : 'First period in this archive';
    else if (change === 0) note.textContent = 'Unchanged';
    else {
      const delta = Math.abs(change);
      note.textContent = (delta < 0.01 ? '<0.01' : score.format(delta)) +
        (change < 0 ? ' lower' : ' higher') + ' per 10,000';
    }
    card.append(title, value, note);
    box.append(card);
  });
  el('basis').textContent = periodLabel(current.period) +
    (earlier ? ' · Change from ' + periodLabel(earlier.period) : '') +
    '. Report rates alone cannot establish site safety or response speed.';
}

function renderHistory(id, focus = false, peer = peerId) {
  const options = choices();
  const ids = new Set(options.map(([key]) => key));
  selectedId = ids.has(id) ? id : null;
  peerId = selectedId && ids.has(peer) && peer !== selectedId ? peer : null;
  for (const key of ['primary', 'peer']) {
    const select = el(key);
    select.replaceChildren(new Option(key === 'primary' ? 'Choose a registrar' : 'One registrar only', ''));
    select.disabled = key === 'peer' && !selectedId;
    for (const [value, name] of options) {
      if (key !== 'peer' || value !== selectedId) select.add(new Option(name + ' · ' + value, value));
    }
    select.value = String((key === 'primary' ? selectedId : peerId) || '');
  }
  el('history').hidden = !selectedId;
  if (!selectedId) return;
  const active = [selectedId, peerId].filter(Boolean);
  const names = new Map(options);
  if (edition !== undefined) showEndings(edition, active, names);
  const values = periods.map(period => ({
    period, rows: active.map(key => period.rows.find(row => row.id === key)),
  }));
  const maxRate = Math.max(0, ...values.flatMap(item => item.rows.map(row => row?.rate || 0)));
  el('history-name').textContent = active.map(key => names.get(key) + ' · IANA ' + key).join(' and ');
  const current = values.find(item => item.period.start === el('period').value);
  renderSnapshot(active, names, current, values[values.indexOf(current) + 1]);
  el('reading').textContent = periodLabel(current.period) + ' · ' + current.rows.map((row, i) =>
    (row?.name || names.get(active[i])) + (row ? ' had ' + score.format(row.rate) + ' reported phishing domains per 10,000.' : ' has no row in this selection.')
  ).join(' ');
  const [a, b] = current.rows;
  if (a && b && Math.sign(a.domains - b.domains) * Math.sign(a.rate - b.rate) === -1) {
    const larger = a.domains > b.domains ? a : b;
    el('reading').textContent += ' ' + larger.name + ' had more reported domains overall, but a lower rate after accounting for portfolio size.';
  }
  const table = el('periods');
  table.replaceChildren();
  for (const { period, rows } of values) {
    const heading = document.createElement('th');
    heading.colSpan = 4;
    const source = document.createElement('a');
    source.href = period.source;
    source.textContent = periodLabel(period) + ' · source CSV';
    heading.append(source);
    if (period === current.period) heading.append(' · selected');
    table.insertRow().append(heading);
    rows.forEach((row, i) => {
      const tr = table.insertRow();
      tr.className = i ? 'second observation' : 'observation';
      cell(tr, (row?.name || names.get(active[i])) + ' · ' + active[i]);
      if (!row) {
        cell(tr, period.full || periods.some(item => item.bundled.has(active[i])) ? 'No published row' : 'No loaded row').colSpan = 3;
        return;
      }
      const value = cell(tr, score.format(row.rate));
      const bar = document.createElement('span');
      bar.className = 'trend';
      bar.setAttribute('aria-hidden', 'true');
      const fill = document.createElement('i');
      fill.style.width = (maxRate ? row.rate / maxRate * 100 : 0) + '%';
      bar.append(fill);
      value.append(bar);
      cell(tr, fmt.format(row.domains));
      cell(tr, fmt.format(row.portfolio));
    });
  }
  const bundled = active.every(key => periods.some(period => period.bundled.has(key)));
  el('share').hidden = !bundled || periods.some(period => period.full);
  if (focus) el('history').focus();
}

function render() {
  const period = periods.find(item => item.start === el('period').value);
  el('older').disabled = el('period').selectedIndex >= periods.length - 1;
  el('newer').disabled = el('period').selectedIndex <= 0;
  const matches = compare(period.rows, el('query').value, el('sort').value);
  const pages = Math.max(1, Math.ceil(matches.length / PAGE_SIZE));
  page = Math.max(0, Math.min(page, pages - 1));
  el('registrars').textContent = fmt.format(period.rows.length);
  el('domains').textContent = fmt.format(period.rows.reduce((n, r) => n + r.domains, 0));
  el('portfolio').textContent = fmt.format(period.rows.reduce((n, r) => n + r.portfolio, 0));
  el('csv').href = period.source;
  el('coverage').textContent = 'Loaded ' + period.rows.length + ' of ' + period.publishedRows + ' registrar rows for this quarter.';

  el('count').textContent = matches.length
    ? fmt.format(matches.length) + ' matching registrars · page ' + (page + 1) + ' of ' + pages + '. Select a registrar to see its history.'
    : 'No matching registrar in this quarter. Try another period or IANA ID.';
  const table = el('rows');
  table.replaceChildren();
  for (const row of matches.slice(page * PAGE_SIZE, (page + 1) * PAGE_SIZE)) {
    const tr = table.insertRow();
    const show = document.createElement('button');
    show.type = 'button';
    show.textContent = row.name;
    show.dataset.id = String(row.id);
    show.addEventListener('click', () => {
      renderHistory(row.id, true);
      syncUrl();
    });
    tr.className = 'listed';
    tr.insertCell().append(show);
    cell(tr, row.id);
    cell(tr, fmt.format(row.portfolio));
    cell(tr, fmt.format(row.domains));
    cell(tr, score.format(row.rate));
  }
  el('prev').disabled = page === 0;
  el('next').disabled = page === pages - 1;
}

async function data(path) {
  const response = await fetch('./data/' + path + '.json');
  if (!response.ok) throw new Error('Snapshot unavailable');
  return response.json();
}

async function importQuarter() {
  const file = el('file').files[0];
  if (!file) return;
  try {
    if (file.size > 6000000) throw new Error('The file exceeds the source size limit.');
    const bytes = await file.arrayBuffer();
    const digest = new Uint8Array(await crypto.subtle.digest('SHA-256', bytes));
    const hash = Array.from(digest, n => n.toString(16).padStart(2, '0')).join('');
    const period = periods.find(p => p.sha256 === hash);
    if (!period) throw new Error('This file does not match an archived source. Download a CSV from the selected quarter’s source link.');
    const rows = parseSource(new TextDecoder().decode(bytes));
    if (rows.length !== period.publishedRows) throw new Error('The row count does not match the published snapshot.');
    period.rows = rows;
    period.full = true;
    el('period').value = period.start;
    page = 0;
    render();
    renderHistory(selectedId);
    syncUrl();
    el('import-status').textContent = 'Loaded ' + rows.length + ' registrar rows for ' + periodLabel(period) + '. Reloading clears the file.';
  } catch (error) {
    el('import-status').textContent = error.message;
  } finally {
    el('file').value = '';
  }
}

async function init() {
  const index = await data('index');
  periods = await Promise.all(index.quarters.map(async date => {
    const period = await data(date);
    return { ...period, bundled: new Set(period.rows.map(row => row[0])), rows: period.rows.map(normalize) };
  }));
  const select = el('period');
  for (const period of periods) select.add(new Option(periodLabel(period), period.start));
  if (index.quarters.includes(initial.get('period'))) select.value = initial.get('period');
  el('updated').textContent = 'Data changed ' + index.updated + ' · source checked ' + index.checked_at.slice(0, 10) + ' UTC.';
  select.disabled = false;
  for (const [control, event] of [['period', 'change'], ['sort', 'change'], ['query', 'input']]) {
    el(control).addEventListener(event, () => {
      page = 0;
      render();
      if (control === 'period') { renderHistory(selectedId); syncUrl(); }
    });
  }
  for (const [key, step] of [['older', 1], ['newer', -1]]) {
    el(key).addEventListener('click', () => {
      const wanted = select.selectedIndex + step;
      if (!periods[wanted]) return;
      select.selectedIndex = wanted;
      select.dispatchEvent(new Event('change'));
      if (el(key).disabled) select.focus({preventScroll:true});
    });
  }
  for (const control of ['primary', 'peer']) {
    el(control).addEventListener('change', () => {
      renderHistory(Number(el('primary').value), false, Number(el('peer').value));
      syncUrl();
    });
  }
  for (const button of document.querySelectorAll('[data-pair]')) {
    const [first, other] = button.dataset.pair.split(',').map(Number);
    button.addEventListener('click', () => {
      renderHistory(first, false, other);
      syncUrl();
    });
  }
  el('file').addEventListener('change', importQuarter);
  for (const [control, change] of [['prev', -1], ['next', 1]]) {
    el(control).addEventListener('click', () => { page += change; render(); });
  }
  el('close').addEventListener('click', () => {
    renderHistory(null);
    syncUrl();
    el('primary').focus();
  });
  render();
  const example = !initial.has('registrar') && !initial.has('period');
  renderHistory(example ? 69 : Number(initial.get('registrar')), false, example ? 469 : Number(initial.get('compare')));
  data('portfolio').catch(() => null).then(result => {
    edition = result;
    if (selectedId) showEndings(edition, [selectedId,peerId].filter(Boolean), new Map(choices()));
  });
  syncUrl();
  el('status').textContent = '';
  el('explorer').hidden = false;
}

init().catch(() => {
  el('status').textContent = 'The registrar snapshot could not be loaded. Reload the page or use the Interisle source below.';
});
