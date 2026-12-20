import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import ts from 'typescript';
const source = await readFile(new URL('../src/lib/smoothScroll.ts', import.meta.url), 'utf8');
const code = ts.transpileModule(source, { compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.ESNext } }).outputText;
const { createScrollFollower } = await import(`data:text/javascript;base64,${Buffer.from(code).toString('base64')}`);
test('rapid lyric changes retarget one animation without jumps or competing frames', () => {
  let next = 0, position = 0;
  const frames = new Map();
  globalThis.requestAnimationFrame = fn => { frames.set(++next, fn); return next; };
  globalThis.cancelAnimationFrame = id => frames.delete(id);
  const tick = time => { const entries = [...frames]; frames.clear(); entries.forEach(([,fn]) => fn(time)); };
  const scroll = createScrollFollower(() => position, value => { position = value; });
  scroll.move(400, true); tick(16);
  const before = position;
  scroll.move(700, true); scroll.move(900, true);
  assert.equal(position, before);
  assert.equal(frames.size, 1);
  tick(32);
  assert.ok(position > before && position < 900);
  for (let i = 3; i < 100; i++) tick(i * 16);
  assert.equal(position, 900);
  assert.equal(frames.size, 0);
  scroll.move(1200, true); scroll.stop();
  assert.equal(frames.size, 0);
  scroll.move(200, false);
  assert.equal(position, 200);
  assert.equal(frames.size, 0);
});

test('fractional targets settle on rounded WebView scroll positions at high refresh rates', () => {
  for (const hz of [60, 120, 180, 240]) {
    let position = 300;
    let frame = null;
    globalThis.requestAnimationFrame = fn => { frame = fn; return 1; };
    globalThis.cancelAnimationFrame = () => { frame = null; };
    const scroll = createScrollFollower(() => position, value => { position = Math.round(value); });
    for (const target of [120.3, 888.9, 0]) {
      scroll.move(target, true);
      for (let i = 1; frame && i <= hz * 2; i++) {
        const step = frame;
        frame = null;
        step(i * 1000 / hz);
      }
      assert.equal(position, Math.round(target));
      assert.equal(frame, null);
    }
  }
});

test('lyrics ease in, reverse direction immediately and do not overshoot a closer target', () => {
  let y = 0, frame;
  globalThis.requestAnimationFrame = fn => { frame = fn; return 1; };
  globalThis.cancelAnimationFrame = () => { frame = null; };
  const scroll = createScrollFollower(() => y, value => { y = value; });
  scroll.move(100, true);
  frame(16);
  assert.ok(y > 0 && y < 5);
  const first = y;
  frame(32);
  assert.ok(y - first > first);
  frame(48);
  const peak = y;
  scroll.move(0, true);
  frame(64);
  assert.ok(y > 0 && y < peak);
  scroll.move(900, true);
  frame(80);
  const closer = y + 2;
  scroll.move(closer, true);
  frame(96);
  assert.equal(y, closer);
  assert.equal(frame, null);
});
