import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import ts from 'typescript';

async function load(name) {
  const source = await readFile(new URL('../src/lib/' + name + '.ts', import.meta.url), 'utf8');
  const code = ts.transpileModule(source, { compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.ESNext } }).outputText;
  return import('data:text/javascript;base64,' + Buffer.from(code).toString('base64'));
}
const { lyricAtPosition, plainLyricLine } = await load('lyricsTiming');
const { bufferedTrackPaint } = await load('bufferedTrack');

const lyrics = { synced: true, track_id: 'a', lines: [
  { time_ms: 4000, text: '[Verse 1]' },
  { time_ms: 7200, text: '<00:07.20>Ночь  <00:08.31>пришла' },
  { time_ms: 11000, text: ' ' },
  { time_ms: 12000, text: 'Последняя строка' },
] };

test('line-only lyrics remove both LRC time formats without dropping actual words', () => {
  assert.equal(plainLyricLine('Там <00:02,700>где   <00:03.24>город'), 'Там где город');
  assert.equal(plainLyricLine('<00:20>Я <3 музыку'), 'Я <3 музыку');
  assert.equal(plainLyricLine('[Припев]'), '[Припев]');
});

test('seek preview selects the matching line without time tags or section labels', () => {
  assert.equal(lyricAtPosition(lyrics, 'a', 200), '');
  assert.equal(lyricAtPosition(lyrics, 'a', 6500), '');
  assert.equal(lyricAtPosition(lyrics, 'a', 7200), 'Ночь пришла');
  assert.equal(lyricAtPosition(lyrics, 'a', 11000), '');
  assert.equal(lyricAtPosition(lyrics, 'a', 12000), 'Последняя строка');
  assert.equal(lyricAtPosition(lyrics, 'a', 25000), '');
});

test('no lyric from the previous track, plain text or a missing cache is shown', () => {
  assert.equal(lyricAtPosition(lyrics, 'b', 7200), '');
  assert.equal(lyricAtPosition({ ...lyrics, synced: false }, 'a', 7200), '');
  assert.equal(lyricAtPosition(null, 'a', 7200), '');
  assert.equal(lyricAtPosition(lyrics, 'a', NaN), '');
});

test('buffer display preserves discontinuities after a seek and clamps to the song', () => {
  const ranges = { length: 2, start: i => [-0.2, 50][i], end: i => [8, 81][i] };
  const paint = bufferedTrackPaint(ranges, 80);
  assert.match(paint, /0% 10%, transparent 10%, transparent 62\.5%, var\(--buffer-ink\) 62\.5% 100%/);
  assert.equal(bufferedTrackPaint(ranges, 0), 'none');
  assert.equal(bufferedTrackPaint(ranges, Infinity), 'none');
  assert.equal(bufferedTrackPaint({ length: 0 }, 80), 'none');
});
