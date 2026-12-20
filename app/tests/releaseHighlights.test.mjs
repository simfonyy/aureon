import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import ts from 'typescript';
import { releaseBases, releaseBadgePlugin } from '../scripts/build/release-bases.mjs';

const source = await readFile(new URL('../src/lib/releaseHighlights.ts', import.meta.url), 'utf8');
const { outputText } = ts.transpileModule(source, { compilerOptions: {
  target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.ESNext,
} });
async function highlights(bases) {
  const define = bases ? 'const __AUREON_RELEASE_BASES__ = ' + JSON.stringify(bases) + ';\n' : '';
  return import('data:text/javascript;base64,' + Buffer.from(define + outputText).toString('base64'));
}

const release = (version, day, fields) => ({
  tag_name: 'v' + version, published_at: new Date(2026, 11, day).toISOString(), ...fields,
});

test('a badge covers the launch and one subsequent public release, including a patch', async () => {
  const history = [release('2.2.0', 19), release('2.1.0', 17), release('2.0.1', 5)];
  const first = await highlights(releaseBases(history, '2.2.5'));
  assert.equal(first.isNewFeature('inlineEditor'), true);
  assert.equal(first.isNewFeature('economy'), true);
  history.push(release('2.2.5', 23));
  const second = await highlights(releaseBases(history, '2.2.6'));
  assert.equal(second.isNewFeature('inlineEditor'), true);
  assert.equal(second.isNewFeature('economy'), false);
  history.push(release('2.2.6', 26));
  const third = await highlights(releaseBases(history, '3.0.0'));
  assert.equal(third.isNewFeature('inlineEditor'), false);
  assert.equal((await highlights(releaseBases(history, '2.2.5'))).isNewFeature('inlineEditor'), true);
});

test('tags, previews, repeated local builds and duplicates cannot advance the public window', async () => {
  const history = [
    release('2.2.0', 19), release('2.2.0', 19), release('2.1.0', 17), release('2.1.0', 22),
    release('2.2.1', 20, { draft: true }), release('2.3.0', 21, { prerelease: true }),
    release('2.2.2', 21, { published_at: null }), release('2.3.1-rc.1', 22), release('preview', 22),
  ];
  for (const v of ['2.2.1', '2.2.99', '2.2.99', '3.0.0']) {
    assert.deepEqual(releaseBases(history, v), ['2.2.0', '2.1.0']);
  }
  const local = await highlights();
  assert.equal(local.isNewFeature('lyricMotion'), true);
  assert.equal(local.isNewFeature('inlinePlayer'), true);
});

test('only official packaging reads GitHub, and a network failure allows an offline build', async t => {
  const saved = { GITHUB_ACTIONS: process.env.GITHUB_ACTIONS, GITHUB_REPOSITORY: process.env.GITHUB_REPOSITORY };
  t.after(() => {
    for (const [key, value] of Object.entries(saved)) {
      if (value === undefined) delete process.env[key];
      else process.env[key] = value;
    }
  });
  process.env.GITHUB_REPOSITORY = 'simfonyy/aureon';
  delete process.env.GITHUB_ACTIONS;
  const get = t.mock.method(globalThis, 'fetch', async () => ({
    ok: true, json: async () => [release('2.2.0', 19), release('2.1.0', 17)],
  }));
  const plugin = releaseBadgePlugin('2.2.1');
  assert.equal(await plugin.config(), undefined);
  assert.equal(get.mock.callCount(), 0);
  process.env.GITHUB_ACTIONS = 'true';
  const config = await plugin.config();
  assert.deepEqual(JSON.parse(config.define.__AUREON_RELEASE_BASES__), ['2.2.0', '2.1.0']);
  get.mock.mockImplementation(async () => { throw Error('offline'); });
  t.mock.method(console, 'warn', () => {});
  const offline = await plugin.config();
  const fallback = await highlights(JSON.parse(offline.define.__AUREON_RELEASE_BASES__));
  assert.equal(fallback.isNewFeature('inlineEditor'), true);
  assert.equal(fallback.isNewFeature('economy'), true);
  const rebuilt = await releaseBadgePlugin('2.2.0').config();
  const previous = await highlights(JSON.parse(rebuilt.define.__AUREON_RELEASE_BASES__));
  assert.equal(previous.isNewFeature('inlineEditor'), false);
  assert.equal(previous.isNewFeature('economy'), true);
});
