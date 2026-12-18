import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import ts from 'typescript';

const source = await readFile(new URL('../src/lib/audio.ts', import.meta.url), 'utf8');
const compiled = ts.transpileModule(source, { compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.ESNext } }).outputText;
globalThis.window = globalThis;
globalThis.requestAnimationFrame = callback => setTimeout(() => callback(performance.now()), 16);
globalThis.cancelAnimationFrame = clearTimeout;
globalThis.Audio = class { volume = 1; paused = false; play() { return Promise.resolve(); } };
const audio = await import(`data:text/javascript;base64,${Buffer.from(compiled).toString('base64')}`);
const sleep = ms => new Promise(resolve => setTimeout(resolve, ms));
async function settles(promise) {
  const result = await Promise.race([promise.then(() => true), sleep(250).then(() => false)]);
  assert.equal(result, true, 'cancelled fade must resolve, releasing track navigation');
}

test('volume change during fade-out releases the waiting track load', async () => {
  const fade = audio.fadeOut(5000);
  await sleep(30);
  const volume = audio.fadeTo(.4, 30);
  await settles(fade);
  await settles(volume);
  assert.equal(audio.audio.volume, .4);
});

test('rapid navigation cancels fade-in without stranding its promise', async () => {
  const fade = audio.fadeIn(.8, 5000);
  audio.cancelFade(.2);
  await settles(fade);
  assert.equal(audio.audio.volume, .2);
});

test('a newer source invalidates the previous source immediately', () => {
  const old = audio.nextSourceToken();
  const current = audio.nextSourceToken();
  assert.equal(audio.isCurrentToken(old), false);
  assert.equal(audio.isCurrentToken(current), true);
});

async function withDecks(check) {
  const items = [];
  class Deck extends EventTarget {
    currentTime = 0;
    playbackRate = 1;
    duration = NaN;
    readyState = 0;
    loads = 0;
    constructor() { super(); items.push(this); }
    load() { this.loads++; this.readyState = this.src ? 2 : 0; }
    pause() {}
    removeAttribute() { this.src = ''; }
    at(seconds) { this.currentTime = seconds; this.dispatchEvent(new Event('timeupdate')); }
  }
  const previous = globalThis.Audio;
  globalThis.Audio = Deck;
  try {
    const module = await import(`data:text/javascript;base64,${Buffer.from(compiled).toString('base64')}#${crypto.randomUUID()}`);
    check(module, items);
  } finally { globalThis.Audio = previous; }
}

test('eco buffers only the last 20 real-time seconds, avoids repeated loads and follows the active deck', async () => {
  await withDecks((a, items) => {
    a.setAudioEconomy(true);
    a.primeAudio('two');
    assert.equal(items.length, 1);
    a.audio.duration = 160;
    a.audio.playbackRate = 2;
    a.audio.at(119);
    assert.equal(items.length, 1);
    a.audio.at(120);
    assert.equal(items[1].src, 'two');
    a.audio.at(118);
    a.audio.at(122);
    assert.equal(items[1].loads, 1);
    a.nextSourceToken();
    assert.equal(a.usePrimedAudio('two'), true);
    assert.equal(a.audio, items[1]);
    a.audio.duration = 100;
    a.primeAudio('three');
    items[0].at(159);
    assert.equal(items[0].src, '');
    a.audio.at(81);
    assert.equal(items[0].src, 'three');
    a.audio.at(10);
    assert.equal(items[0].src, '');
  });
});

test('disabling eco primes immediately and releasing the queue prevents old tracks being reloaded', async () => {
  await withDecks((a, items) => {
    a.audio.duration = 185;
    a.primeAudio('two');
    assert.equal(items[1].src, 'two');
    a.setAudioEconomy(true);
    assert.equal(items[1].src, '');
    a.setAudioEconomy(false);
    assert.equal(items[1].src, 'two');
    a.setAudioEconomy(true);
    a.primeAudio('discard');
    a.nextSourceToken();
    a.audio.at(184);
    assert.equal(items[1].src, '');
    a.primeAudio('next');
    assert.equal(items[1].src, 'next');
    a.primeAudio(null);
    a.audio.at(184);
    assert.equal(items[1].src, '');
  });
});
