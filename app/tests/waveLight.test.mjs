import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import ts from 'typescript';

const source = await readFile(new URL('../src/components/home/waveLight.ts', import.meta.url), 'utf8');
const { outputText } = ts.transpileModule(source, {
  compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.ESNext },
});
const { coverDyes, trackShape } = await import('data:text/javascript;base64,' + Buffer.from(outputText).toString('base64'));

test('cover accents respect hue, muted art and the fallback palette', () => {
  const base = ['#884cde', '#e34491', '#ffc674'];
  for (const color of [null, '#000000', '#ffffff', '#454048', 'invalid']) {
    assert.equal(coverDyes(color, base), base);
  }
  for (const [primary, channel] of [['#ff1100', 0], ['#00FF00', 1], ['#0000FF', 2]]) {
    const palette = coverDyes(primary, base);
    for (const value of palette) assert.match(value, /^#[a-f0-9]{6}$/);
    const mid = palette[1].slice(1).match(/../g).map(value => parseInt(value, 16));
    assert.equal(mid[channel], Math.max(...mid));
  }
});

test('each track has a stable bounded shape', () => {
  assert.deepEqual(trackShape(''), [0, 0]);
  assert.deepEqual(trackShape('local:песня'), trackShape('local:песня'));
  assert.notDeepEqual(trackShape('1423'), trackShape('1424'));
  for (let i = 0; i < 100; i++) assert.ok(trackShape(String(i)).every(x => Math.abs(x) <= 1));
});
