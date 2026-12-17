import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import ts from 'typescript';
const source = await readFile(new URL('../src/stores/player/session.ts', import.meta.url), 'utf8');
const code = ts.transpileModule(source, { compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.ESNext } }).outputText;
const { saveSession, loadSession } = await import(`data:text/javascript;base64,${Buffer.from(code).toString('base64')}`);
test('long shuffled session retains the current track and original order of retained tracks', () => {
  let saved;
  globalThis.localStorage = { setItem: (_, value) => { saved = value; }, getItem: () => saved };
  const original = Array.from({ length: 400 }, (_, id) => ({ id: String(id) }));
  const shuffled = [...original].reverse();
  saveSession({ queue: shuffled, sourceQueue: original, index: 40, shuffle: true, progress: 12 });
  const session = loadSession();
  assert.equal(session.queue[session.index].id, '359');
  assert.ok(session.sourceQueue.some(track => track.id === '359'));
  assert.equal(session.sourceQueue.length, 150);
  assert.deepEqual(session.sourceQueue.map(track => Number(track.id)), session.sourceQueue.map(track => Number(track.id)).sort((a,b) => a-b));
  assert.deepEqual(new Set(session.sourceQueue.map(track => track.id)), new Set(session.queue.map(track => track.id)));
});

test('changing the live queue does not rewrite an earlier bookmark', () => {
  const queue = [{ id: '1' }, { id: '2' }];
  const saved = saveSession({ queue, sourceQueue: queue, index: 0, shuffle: false, progress: 34 });
  queue.splice(0, 2, { id: '3' });
  assert.deepEqual(saved.queue.map(track => track.id), ['1', '2']);
});

test('unshuffled sessions store the queue once and restore both lists', t => {
  let stored;
  const previous = Object.getOwnPropertyDescriptor(globalThis, 'localStorage');
  Object.defineProperty(globalThis, 'localStorage', { configurable: true, value: {
    setItem: (key, value) => { stored = value; },
    getItem: () => stored,
  } });
  t.after(() => {
    if (previous) Object.defineProperty(globalThis, 'localStorage', previous);
    else delete globalThis.localStorage;
  });
  const queue = [{ id: 'a' }, { id: 'b' }];
  const payload = saveSession({ queue, sourceQueue: queue, index: 1, shuffle: false, progress: 85 });
  assert.equal(JSON.parse(stored).sourceQueue, undefined);
  assert.deepEqual(payload.sourceQueue, queue);
  const restored = loadSession();
  assert.deepEqual(restored.sourceQueue, queue);
  assert.equal(restored.progress, 85);
  assert.equal(restored.index, 1);
});
