import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import ts from 'typescript';

const file = new URL('../src/components/home/waveDynamics.ts', import.meta.url);
const { outputText } = ts.transpileModule(await readFile(file, 'utf8'), {
  compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.ESNext },
});
const { createBassResponse, createWaveDrag, createWaveInput, waveBand } = await import('data:text/javascript;base64,' + Buffer.from(outputText).toString('base64'));

test('a released drag recoils continuously and settles at the same rate across frame rates', () => {
  const sample = (hz) => {
    const drag = createWaveDrag();
    drag.pull(0.7, -1.1);
    for (let i = 0; i < hz / 2; i++) drag.update(1 / hz);
    const held = [...drag.offset];
    assert.ok(held[0] > 0 && held[1] < 0);
    drag.release();
    assert.deepEqual(drag.offset, held);
    for (let i = 0; i < hz / 5; i++) drag.update(1 / hz);
    const rebound = [...drag.offset];
    assert.ok(rebound[0] < 0 && rebound[1] > 0);
    for (let i = 0; i < hz * 2; i++) drag.update(1 / hz);
    assert.ok(Math.hypot(...drag.offset) < .0001);
    return rebound;
  };
  const baseline = sample(30);
  for (const hz of [60, 120]) sample(hz).forEach((x, i) => assert.ok(Math.abs(x - baseline[i]) < .00001));
});

test('strong drags never leave the surface bounds and suspension clears momentum', () => {
  const drag = createWaveDrag();
  for (let i = 0; i < 80; i++) {
    drag.pull(i % 4 ? 5 : -10, -7);
    if (i % 3 === 0) drag.release();
    drag.update(i % 2 ? .016 : .04);
    assert.ok(Math.hypot(...drag.offset) < 1);
  }
  drag.reset();
  drag.update(.04);
  assert.deepEqual(drag.offset, [0, 0]);
});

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
    assert.ok(response.afterglow < .001 && Math.abs(response.sway) < .001);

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
    assert.ok(response.afterglow < .001 && Math.abs(response.sway) < .001);
  });

  test(`compressed beats drive alternating swells without turning slow changes into hits at ${fps} Hz`, () => {
    const response = createBassResponse();
    const dt = 1 / fps;
    for (let i = 0; i < 6 * fps; i++) {
      response.update(.7 + .03 * Math.sin(i * dt * 2), .19, dt);
      if (i > 3 * fps) {
        assert.ok(response.kick < .01 && response.afterglow < .01);
        assert.ok(Math.abs(response.sway) < .01);
      }
    }
    let previous = 0;
    for (let beat = 0; beat < 6; beat++) {
      for (let frame = 0; frame < fps / 10; frame++) response.update(.78, .19, dt);
      assert.ok(response.kick > .38 && response.afterglow > .68);
      assert.ok(Math.abs(response.sway) > .55);
      if (beat) assert.ok(response.sway * previous < 0);
      previous = response.sway;
      for (let frame = 0; frame < .4 * fps; frame++) response.update(.70, .19, dt);
      assert.ok(response.afterglow < .6);
    }
  });
}

test('one hit rebounds and fades on the same timeline at fixed and uneven frame rates', () => {
  function capture(steps) {
    const response = createBassResponse();
    const frames = [];
    for (let tenth = 0; tenth < 12; tenth++) {
      for (const dt of steps) response.update(tenth ? 0 : .92, tenth ? 0 : .22, dt);
      frames.push([response.afterglow, response.sway]);
    }
    return frames;
  }
  const reference = capture(Array(6).fill(1 / 60));
  assert.ok(reference[0][0] > .75 && reference[0][1] > .70);
  assert.ok(reference[3][0] > .45 && reference[3][1] < -.2);
  assert.ok(reference.at(-1)[0] < .05 && Math.abs(reference.at(-1)[1]) < .02);
  for (const steps of [Array(3).fill(1 / 30), Array(12).fill(1 / 120), [.012, .04, .031, .017]]) {
    capture(steps).forEach((frame, i) => {
      frame.forEach((value, j) => assert.ok(Math.abs(value - reference[i][j]) < .001));
    });
  }
});

test('dense rapid hits stay bounded and a zero-duration frame cannot add energy', () => {
  const response = createBassResponse();
  response.update(1, 1, 0);
  assert.equal(response.kick, 0);
  for (let i = 0; i < 1800; i++) {
    response.update(i % 3 ? .15 : 1, .3, 1 / 60);
    assert.ok(response.afterglow >= 0 && response.afterglow <= 1);
    assert.ok(Math.abs(response.sway) <= 1);
  }
});
