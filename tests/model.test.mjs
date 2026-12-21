import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { compare, normalize, periodLabel, rateChange } from '../web/model.mjs';

const rows = [[1, 'Big Registrar', 1000000, 200], [20, 'Small Provider', 5000, 100]].map(normalize);
test('compare uses a same-period portfolio denominator and parses ID searches exactly', () => {
  assert.equal(compare(rows, '', 'rate')[0].id, 20);
  assert.equal(compare(rows, '', 'domains')[0].id, 1);
  assert.equal(compare(rows, ' small ', 'name')[0].rate, 200);
  assert.deepEqual(compare(rows, '2', 'domains'), []);
  assert.equal(compare(rows, '20', 'domains')[0].id, 20);
});
test('each bundled period has source, coverage and unique registrar IDs', () => {
  const base = new URL('../web/data/', import.meta.url);
  const read = file => JSON.parse(readFileSync(new URL(file + '.json', base)));
  const index = read('index');
  assert.ok(index.quarters.length >= 6);
  for (const start of index.quarters) {
    const quarter = read(start);
    assert.equal(quarter.start, start);
    assert.match(periodLabel(quarter), /20[0-9]{2}/);
    assert.match(quarter.source, /^https:\/\/www\.cybercrimeinfocenter\.org\/s\//);
    const ids = new Set();
    for (const row of quarter.rows.map(normalize)) {
      assert.ok(row.portfolio > 0 && row.domains >= 0 && Number.isFinite(row.rate));
      assert.ok(!ids.has(row.id) && row.id !== 9999 && row.id !== 9998);
      ids.add(row.id);
    }
  }
});
test('expanded history includes paired examples and keeps absent observations absent', () => {
  const read = file => JSON.parse(readFileSync(new URL('../web/data/' + file + '.json', import.meta.url)));
  const periods = read('index').quarters.map(read);
  const ids = new Set(periods.flatMap(period => period.rows.map(row => row[0])));
  assert.equal(ids.size, 40);
  for (const id of [69, 469, 146, 1068, 1910, 1861]) assert.ok(ids.has(id));
  assert.ok(periods.every(period => period.rows.length <= period.publishedRows));
  assert.ok(periods.some(period => period.rows.length < ids.size));
});

test('rate change uses each quarter’s portfolio and requires both observations', () => {
  const latest = normalize([3, 'New', 20000, 20]);
  const previous = normalize([3, 'Former', 10000, 15]);
  assert.equal(rateChange(latest, previous), -5);
  assert.equal(rateChange(latest, latest), 0);
  assert.equal(rateChange(latest, undefined), null);
  assert.equal(rateChange(undefined, previous), null);
  assert.equal(rateChange(latest, {...previous, portfolio: 0}), null);
  assert.equal(rateChange(latest, {...previous, id: 17}), null);
});
