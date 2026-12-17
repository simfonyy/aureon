import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import ts from 'typescript';

const source = await readFile(new URL('../src/lib/listeningChart.ts', import.meta.url), 'utf8');
const code = ts.transpileModule(source, { compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.ESNext } }).outputText;
const { listeningCurve, listeningScale } = await import('data:text/javascript;base64,' + Buffer.from(code).toString('base64'));

test('listening scales cover the peak with legible intervals down to the second', () => {
  assert.deepEqual(listeningScale(117 * 60), [7200, 5400, 3600, 1800, 0]);
  assert.deepEqual(listeningScale(44 * 60), [2700, 1800, 900, 0]);
  assert.deepEqual(listeningScale(12), [15, 10, 5, 0]);
  for (const max of [0, .5, 1, 58, 61, 125, 4628, 86055, 586321, 31 * 86400]) {
    const ticks = listeningScale(max);
    assert.ok(ticks.length >= 2 && ticks.length <= 5);
    assert.ok(ticks[0] >= max && ticks[0] > 0);
    assert.equal(ticks.at(-1), 0);
    assert.ok(ticks.slice(1).every((tick, i) => ticks[i] - tick === ticks.at(-2)));
  }
});

test('smooth chart tangents keep peaks, flat sections and empty days faithful to the data', () => {
  for (const values of [
    [0, 130, 7020, 155, 0, 2570, 130],
    [0, 60, 60, 60, 80, 60, 0],
    [0, 0, 0, 0, 0, 0, 60],
    Array.from({ length: 30 }, (_, i) => i % 3 ? 100 + i : 0),
    Array.from({ length: 13 }, (_, i) => (12 - i) ** 4),
  ]) {
    const [top] = listeningScale(Math.max(...values));
    const { path, points } = listeningCurve(values, top);
    assert.equal(points.length, values.length);
    const sections = path.split('C');
    assert.equal(sections.length, values.length);
    points.forEach((p, i) => {
      assert.ok(Math.abs(p.x - 100 * i / (values.length - 1)) < 1e-8);
      assert.ok(Math.abs((100 - p.y) * top / 100 - values[i]) < 1e-8);
      if (i === 0) return;
      const [x1, y1, x2, y2, x, y] = sections[i].split(' ').map(Number);
      const prev = points[i - 1];
      assert.ok(x1 > prev.x && x2 > x1 && x > x2);
      assert.ok(Math.abs(x - p.x) < .001 && Math.abs(y - p.y) < .001);
      const min = Math.min(prev.y, p.y) - .001, max = Math.max(prev.y, p.y) + .001;
      assert.ok(y1 >= min && y1 <= max && y2 >= min && y2 <= max);
    });
  }
});
