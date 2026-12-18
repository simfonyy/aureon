import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import ts from 'typescript';

const source = await readFile(new URL('../src/lib/settings-catalog.ts', import.meta.url), 'utf8');
const code = ts.transpileModule(source, { compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.ESNext } }).outputText;
const { SETTINGS_CATALOG, settingsCatalog, normalizeSetting } = await import('data:text/javascript;base64,' + Buffer.from(code).toString('base64'));

test('desktop settings keep every deep link, including the embedded panels', () => {
  const { groups, resolve } = settingsCatalog(false);
  const sections = groups.flatMap(g => g.items.map(item => item.id));
  assert.deepEqual([...sections].sort(), Object.keys(SETTINGS_CATALOG).sort());
  for (const id of sections) {
    const target = resolve(id);
    assert.equal(target.id, id);
    assert.ok(target.group.tabs.some(tab => tab.id === target.page));
  }
  assert.equal(resolve('theme').page, 'backgrounds');
  assert.equal(resolve('local').page, 'downloads');
  assert.equal(resolve('cache').page, 'downloads');
  assert.equal(resolve(['untrusted']).id, sections[0]);
});

test('mobile search and navigation only resolve available sections', () => {
  const { groups, resolve, search } = settingsCatalog(true);
  const ids = groups.flatMap(g => g.tabs.map(item => item.id));
  assert.deepEqual(ids.sort(), ['about', 'cache', 'equalizer', 'genius', 'listenbrainz', 'player', 'playlists', 'theme']);
  for (const id of ids) assert.equal(resolve(id).page, id);
  assert.ok(ids.includes(resolve('mini').id));
  assert.deepEqual(search('Application ID'), []);
});

test('search finds specific controls, including aliases and embedded options', () => {
  const { search } = settingsCatalog(false);
  assert.deepEqual(search('   '), []);
  assert.deepEqual(search('несуществующаянастройка'), []);
  assert.equal(normalizeSetting('  ТЁМНО‐СИНИЙ  '), 'темно синий');
  for (const [query, id, label] of [
    ['экономия памяти', 'layout', 'Экономрежим'],
    ['ram', 'layout', 'Экономрежим'],
    ['БИТРЕЙТ', 'audio', 'Качество воспроизведения'],
    ['кроссфейд', 'audio', 'Плавные переходы'],
    ['цвет выделения', 'theme', 'Цвет выделения'],
    ['очистить кэш', 'cache', 'Очистить кеш'],
    ['яркость фона', 'lyrics', 'Яркость фона'],
    ['application id', 'discord', 'Application ID'],
    ['поверх всех окон', 'mini', 'Поверх всех окон'],
  ]) {
    const [best] = search(query);
    assert.equal(best.id, id, query);
    assert.equal(best.hits[0], label, query);
  }
});
