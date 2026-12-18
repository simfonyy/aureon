import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import ts from 'typescript';

const source = await readFile(new URL('../src/lib/webviewActivity.ts', import.meta.url), 'utf8');
const code = ts.transpileModule(source, {
  compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.ESNext },
}).outputText;
const { WEBVIEW_IDLE_MS, monitorWebviewActivity } = await import('data:text/javascript;base64,' + Buffer.from(code).toString('base64'));

function fixture(t, focused = true) {
  let now = 0;
  let seq = 0;
  const reports = [];
  const tasks = new Map();
  const win = Object.assign(new EventTarget(), {
    setTimeout(fn, ms) { tasks.set(++seq, { at: now + ms, fn }); return seq; },
    clearTimeout(id) { tasks.delete(id); },
  });
  const doc = Object.assign(new EventTarget(), { hidden: false, hasFocus: () => focused });
  globalThis.window = win;
  globalThis.document = doc;
  t.mock.method(performance, 'now', () => now);
  const stop = monitorWebviewActivity(idle => reports.push(idle));
  t.after(() => { stop(); delete globalThis.document; delete globalThis.window; });
  return {
    stop, reports, tasks,
    tick(ms) {
      now += ms;
      for (const [id, task] of tasks) {
        if (task.at > now) continue;
        tasks.delete(id);
        task.fn();
      }
    },
    input(type) { win.dispatchEvent(new Event(type)); },
    visibility(hidden) { doc.hidden = hidden; doc.dispatchEvent(new Event('visibilitychange')); },
    focus(value) { focused = value; win.dispatchEvent(new Event(value ? 'focus' : 'blur')); },
  };
}

test('listening goes idle once after the last interaction with a single timer', t => {
  const f = fixture(t);
  f.tick(WEBVIEW_IDLE_MS - 1);
  for (let i = 0; i < 2000; i++) f.input('pointermove');
  f.tick(WEBVIEW_IDLE_MS - 1);
  assert.equal(f.tasks.size, 1);
  assert.deepEqual(f.reports, [false]);
  f.tick(1);
  assert.equal(f.tasks.size, 0);
  f.tick(120000);
  assert.deepEqual(f.reports, [false, true]);
  for (const type of ['pointerdown', 'wheel', 'keydown', 'input']) {
    f.input(type);
    assert.equal(f.reports.at(-1), false);
    f.tick(WEBVIEW_IDLE_MS);
    assert.equal(f.reports.at(-1), true);
  }
});

test('a background window stays light until restored or interacted with', t => {
  const f = fixture(t, false);
  f.input('pointermove');
  f.visibility(true);
  f.input('pointerdown');
  f.visibility(false);
  assert.deepEqual(f.reports, [true]);
  f.focus(true);
  f.focus(false);
  f.visibility(true);
  f.focus(true);
  assert.equal(f.tasks.size, 0);
  f.visibility(false);
  assert.deepEqual(f.reports, [true, false, true, false]);
});

test('leaving economy mode stops timers and every activity listener', t => {
  const f = fixture(t);
  f.stop();
  f.tick(WEBVIEW_IDLE_MS + 10);
  f.focus(false);
  f.visibility(true);
  f.focus(true);
  f.visibility(false);
  f.input('keydown');
  assert.equal(f.tasks.size, 0);
  assert.deepEqual(f.reports, [false]);
});
