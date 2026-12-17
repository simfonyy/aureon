import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import ts from 'typescript';

const source = await readFile(new URL('../src/lib/listeningReport.ts', import.meta.url), 'utf8');
const code = ts.transpileModule(source, { compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.ESNext } }).outputText;
const { listeningReport, isPlayEvent } = await import('data:text/javascript;base64,' + Buffer.from(code).toString('base64'));

const stamp = (month, day, hour = 12) => new Date(2026, month - 1, day, hour).getTime();
const now = stamp(3, 3);
const played = (id, at, seconds) => ({ id, at, title: id, artist: 'nova', artistId: '12', cover: null, seconds });
const events = [
  played('out', stamp(2, 24, 23), 120),
  played('a', stamp(2, 25, 0), 19),
  played('b', stamp(3, 1, 0), 20),
  played('a', stamp(3, 2, 23), 125),
  { ...played('a', stamp(3, 3, 1), 55), cover: 'cover' },
  played('new', now, 0),
  played('future', now + 1, 40),
];

test('statistics include partial listening time while counting plays from 20 seconds', () => {
  const report = listeningReport(events, 7, '', now);
  assert.deepEqual(report.daily.map(row => row.seconds), [19, 0, 0, 0, 20, 125, 55]);
  assert.deepEqual([report.activeDays, report.plays, report.unique, report.seconds], [4, 3, 2, 219]);
  assert.deepEqual(report.tracks.map(row => [row.key, row.seconds, row.plays]), [['a', 199, 2], ['b', 20, 1]]);
  assert.equal(report.artists[0].cover, 'cover');
  assert.deepEqual(report.history.map(row => row.at), events.slice(1,5).reverse().map(row => row.at));
});

test('filtering one day or month keeps the timeline and period totals intact', () => {
  const single = listeningReport(events, 7, '2026-03-02', now);
  const month = listeningReport(events, 7, '2026-02', now);
  assert.deepEqual(single.daily, month.daily);
  assert.deepEqual(single.history, [events[3]]);
  assert.deepEqual(month.history, [events[1]]);
  assert.equal(month.artists[0].plays, 0);
  assert.equal(single.seconds, 219);
  assert.equal(single.tracks[0].seconds, 125);
});

test('consecutive local midnights survive daylight saving changes and a year boundary', () => {
  const previous = process.env.TZ;
  try {
    process.env.TZ = 'America/New_York';
    for (const [month, day] of [[3, 10], [11, 3], [1, 2]]) {
      const rows = listeningReport([], 7, '', stamp(month, day)).daily;
      assert.equal(new Set(rows.map(row => row.day)).size, 7);
      const actual = rows.map(row => Date.parse(row.day));
      assert.ok(actual.slice(1).every((time, i) => time - actual[i] === 86400000));
    }
  } finally {
    if (previous === undefined) delete process.env.TZ;
    else process.env.TZ = previous;
  }
});

test('unusable saved plays cannot break history or inflate totals', () => {
  const invalid = [null, 0, {}, played('', now, 40), played('id', NaN, 42), played('id', now, -33),
    played('id', now, Infinity), played('x', Number.MAX_VALUE, 20)];
  assert.deepEqual([...invalid, ...events].filter(isPlayEvent), events);
  assert.equal(listeningReport(invalid.filter(isPlayEvent), 7, '', now).seconds, 0);
});
