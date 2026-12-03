import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import ts from 'typescript';

const file = new URL('../src/components/home/waveDynamics.ts', import.meta.url);
const { outputText } = ts.transpileModule(await readFile(file, 'utf8'), {
  compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.ESNext },
});
const { createBassResponse, createWaveInput, waveBand } = await import('data:text/javascript;base64,' + Buffer.from(outputText).toString('base64'));

test('the same track produces the same visual input at quiet listening volumes', () => {
  const measure = (volume) => {
    const input = createWaveInput();
    for (let i = 0; i < 120; i++) input.update(.04 * volume, volume, 1 / 60);
    const db = Float32Array.from([-28, -39, -54, -Infinity], value => value + 20 * Math.log10(volume));
    return [input.level, waveBand(db, 50, 0, 200, input.gainDb)];
  };
  const normal = measure(1);
  for (const volume of [.1, .02, .01]) {
    measure(volume).forEach((value, i) => assert.ok(Math.abs(value - normal[i]) < .00001));
  }
});

test('a quiet recording keeps its beats while silence and noise stay still', () => {
  const input = createWaveInput();
  for (let i = 0; i < 240; i++) input.update(.003, 1, 1 / 60);
  const quiet = input.level;
  input.update(.008, 1, 1 / 60);
  assert.ok(quiet > .035 && input.level > quiet * 2);
  for (const [rms, volume] of [[0, 0], [.0001, 1], [0, .01]]) {
    input.update(rms, volume, 1 / 60);
    assert.equal(input.level, 0);
    assert.equal(waveBand(new Float32Array([-90]), 50, 0, 50, input.gainDb), 0);
  }
});

for (const fps of [30, 60, 120]) {
  test(`wave motion follows bass attacks and settles on a sustained note at ${fps} Hz`, () => {
    const response = createBassResponse();
    const dt = 1 / fps;
    for (let frame = 0; frame < fps; frame++) response.update(0, 0, dt);
    assert.equal(response.kick, 0);
    assert.equal(response.pace, 0);

    for (let frame = 0; frame < 8 * fps; frame++) response.update(.77, .22, dt);
    const sustainedPace = response.pace;
    assert.ok(response.kick < .01);
    assert.ok(sustainedPace < .3);

    let peak = 0;
    for (let frame = 0; frame < 5 * fps; frame++) {
      const beatAge = (frame % (fps / 2)) * dt;
      const pulse = Math.exp(-12 * beatAge);
      response.update(.16 + .74 * pulse, .04 + .23 * pulse, dt);
      if (frame >= 3 * fps) peak = Math.max(peak, response.kick);
    }
    assert.ok(peak > .75);
    assert.ok(response.pace > sustainedPace + .4);

    for (let frame = 0; frame < 5 * fps; frame++) response.update(0, 0, dt);
    assert.ok(response.kick < .001);
    assert.ok(response.pace < .03);
  });
}
