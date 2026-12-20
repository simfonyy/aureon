import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { createPinia } from 'pinia';
import ts from 'typescript';

// Exercise the real store and persistence; only its browser CSS adapter is replaced.
const modules = new Map();
async function moduleUrl(file) {
  if (modules.has(file.href)) return modules.get(file.href);
  const pending = (async () => {
    if (file.pathname.endsWith('/apply.ts')) return 'data:text/javascript,export function applyInterfaceSettings() {}';
    let code = ts.transpileModule(await readFile(file, 'utf8'), {
      compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.ESNext },
    }).outputText;
    const imports = [...code.matchAll(/\bfrom\s+(['"])([^'"]+)\1/g)];
    for (const match of imports) {
      const specifier = match[2];
      const url = specifier.startsWith('.')
        ? await moduleUrl(new URL(specifier + '.ts', file))
        : import.meta.resolve(specifier);
      code = code.replaceAll(match[0], match[0].replace(specifier, url));
    }
    return 'data:text/javascript;base64,' + Buffer.from(code).toString('base64');
  })();
  modules.set(file.href, pending);
  return pending;
}
const { useUiStore } = await import(await moduleUrl(new URL('../src/stores/ui/index.ts', import.meta.url)));
const key = 'mashiro.interface';

function storedSettings(t, initial) {
  const previous = Object.getOwnPropertyDescriptor(globalThis, 'localStorage');
  const values = new Map([[key, JSON.stringify(initial)]]);
  Object.defineProperty(globalThis, 'localStorage', {
    configurable: true,
    value: { getItem: k => values.get(k) ?? null, setItem: (k, v) => values.set(k, v) },
  });
  t.after(() => {
    if (previous) Object.defineProperty(globalThis, 'localStorage', previous);
    else delete globalThis.localStorage;
  });
  return values;
}

test('word accents are enabled for old settings without changing other preferences', t => {
  storedSettings(t, { theme: 'plum', animations: false });
  const ui = useUiStore(createPinia());
  assert.equal(ui.settings.lyricsFxEnabled, true);
  assert.equal(ui.settings.theme, 'plum');
  assert.equal(ui.settings.animations, false);
});

test('disabling word accents persists across a fresh store', t => {
  const saved = storedSettings(t, { theme: 'graphite' });
  const ui = useUiStore(createPinia());
  ui.set('lyricsFxEnabled', false);
  assert.equal(JSON.parse(saved.get(key)).lyricsFxEnabled, false);
  const restarted = useUiStore(createPinia());
  assert.equal(restarted.settings.lyricsFxEnabled, false);
  assert.equal(restarted.settings.theme, 'graphite');
});

test('damaged effect flag uses its default while valid fields survive', t => {
  storedSettings(t, { lyricsFxEnabled: 'false', theme: 'forest', lyricsMotion: false });
  const ui = useUiStore(createPinia());
  assert.equal(ui.settings.lyricsFxEnabled, true);
  assert.equal(ui.settings.theme, 'forest');
  assert.equal(ui.settings.lyricsMotion, false);
});

test('resetting lyrics restores the effect flag without resetting appearance', t => {
  const saved = storedSettings(t, { lyricsFxEnabled: false, theme: 'midnight', animations: false });
  const ui = useUiStore(createPinia());
  ui.resetLyrics();
  assert.equal(ui.settings.lyricsFxEnabled, true);
  assert.equal(JSON.parse(saved.get(key)).lyricsFxEnabled, true);
  assert.equal(ui.settings.theme, 'midnight');
  assert.equal(ui.settings.animations, false);
});

test('remaining time is opt-in and keeps the same setting for every player', t => {
  storedSettings(t, {});
  const ui = useUiStore(createPinia());
  assert.equal(ui.settings.playerRemainingTime, false);
  ui.set('playerRemainingTime', true);
  ui.resetLyrics();
  assert.equal(useUiStore(createPinia()).settings.playerRemainingTime, true);
});

test('economy is opt-in and is reversible across restarts without changing playback preferences', t => {
  const saved = storedSettings(t, { animations: true, musicVideoBackground: true, theme: 'plum' });
  const ui = useUiStore(createPinia());
  assert.equal(ui.settings.economyMode, false);
  assert.equal(ui.motionEnabled, true);
  assert.equal(ui.videoBackgroundEnabled, true);
  ui.set('economyMode', true);
  const restored = useUiStore(createPinia());
  assert.equal(restored.motionEnabled, false);
  assert.equal(restored.videoBackgroundEnabled, false);
  assert.equal(restored.settings.animations, true);
  assert.equal(restored.settings.musicVideoBackground, true);
  assert.equal(restored.settings.theme, 'plum');
  restored.set('economyMode', false);
  assert.equal(restored.motionEnabled, true);
  assert.equal(restored.videoBackgroundEnabled, true);
  assert.equal(JSON.parse(saved.get(key)).economyMode, false);
});

test('turning off economy respects features the user already disabled', t => {
  storedSettings(t, { economyMode: true, animations: false, musicVideoBackground: false });
  const ui = useUiStore(createPinia());
  ui.set('economyMode', false);
  assert.equal(ui.motionEnabled, false);
  assert.equal(ui.videoBackgroundEnabled, false);
});

test('economy drops cold objects and keeps persisted cache entries readable', async t => {
  const saved = storedSettings(t, {});
  const cache = await import(await moduleUrl(new URL('../src/lib/cache.ts', import.meta.url)));
  t.after(() => { cache.setCacheEconomy(false); cache.releaseMemoryCache(); });
  const first = { title: 'first' };
  const last = { title: 'last' };
  cache.writeCache('first', first);
  cache.writeCache('last', last);
  cache.setCacheEconomy(true);
  assert.equal(cache.readCache('last'), last);
  const restored = cache.readCache('first');
  assert.deepEqual(restored, first);
  assert.notEqual(restored, first);
  assert.ok(saved.has('mashiro.cache.last'));
  cache.setCacheEconomy(false);
  cache.writeCache('second', {});
  assert.equal(cache.readCache('first'), restored);
});

test('mini layout preserves the old transport, then remembers the edited order in either view', t => {
  storedSettings(t, {
    miniOrder: ['like', 'shuffle', 'prev', 'play', 'next', 'repeat', 'dislike', 'lyrics'],
    miniButtons: { play: false, like: true, repeat: true },
    miniWidth: 320,
  });
  const ui = useUiStore(createPinia());
  assert.equal(ui.settings.miniLayout, 'classic');
  assert.deepEqual(ui.activeMiniButtons(), ['prev', 'play', 'next', 'like', 'repeat']);
  ui.moveMiniButton('like', 0);
  ui.set('miniLayout', 'cover');
  const restored = useUiStore(createPinia());
  assert.equal(restored.settings.miniLayout, 'cover');
  assert.equal(restored.settings.miniWidth, 320);
  assert.deepEqual(restored.activeMiniButtons(), ['like', 'prev', 'play', 'next', 'repeat']);
  restored.resetPlayerButtons();
  assert.equal(restored.activeMiniButtons()[0], 'like');
  restored.resetMiniLayout();
  assert.equal(useUiStore(createPinia()).settings.miniLayout, 'classic');
  assert.deepEqual(restored.activeMiniButtons(), ['prev', 'play', 'next', 'like']);
});

test('invalid mini layout falls back to classic without clearing window preferences', t => {
  storedSettings(t, { miniLayout: 'unknown', miniPinned: true, miniShowTime: false });
  const ui = useUiStore(createPinia());
  assert.equal(ui.settings.miniLayout, 'classic');
  assert.equal(ui.settings.miniPinned, true);
  assert.equal(ui.settings.miniShowTime, false);
});

test('inline player and cover mini are independent, persist on restart and ignore invalid layout names', t => {
  storedSettings(t, { playerLayout: 'unknown', miniLayout: 'cover', playerRemainingTime: true });
  const ui = useUiStore(createPinia());
  assert.equal(ui.settings.playerLayout, 'classic');
  ui.set('playerLayout', 'inline');
  assert.equal(useUiStore(createPinia()).settings.miniLayout, 'cover');
  ui.resetMiniLayout();
  assert.equal(useUiStore(createPinia()).settings.playerLayout, 'inline');
  assert.equal(ui.settings.playerRemainingTime, true);
});

test('old window dimensions are constrained to the native mini player limits', t => {
  storedSettings(t, { miniWidth: 240, miniHeight: 60, miniPadding: 100, miniOpacity: 0 });
  const ui = useUiStore(createPinia());
  assert.deepEqual([ui.settings.miniWidth, ui.settings.miniHeight], [300, 120]);
  assert.equal(ui.settings.miniPadding, 26);
  assert.equal(ui.settings.miniOpacity, 40);
});

test('inline editor imports the existing order once and keeps both layouts independent', t => {
  storedSettings(t, {
    playerLayout: 'inline',
    playerButtons: { like: 'right', speed: 'left', play: 'off', volume: 'bad' },
    playerOrder: ['speed', 'like', 'prev', 'play', 'next', 'like', 'obsolete'],
  });
  const ui = useUiStore(createPinia());
  assert.deepEqual(ui.playerZoneButtons('left'), ['speed', 'dislike']);
  assert.equal(ui.playerZone('play'), 'center');
  assert.equal(ui.playerZone('volume'), 'right');
  ui.togglePlayerEdit(true);
  ui.movePlayerButton('speed', 'center', 1);
  ui.movePlayerButton('like', 'off', 0);
  ui.movePlayerButton('play', 'off', 0);
  ui.movePlayerButton('unknown', 'center', 0);
  ui.movePlayerButton('next', 'center', 0);
  assert.equal(useUiStore(createPinia()).playerZone('like'), 'right');
  ui.finishEdit();
  const fresh = useUiStore(createPinia());
  assert.deepEqual(fresh.playerZoneButtons('center'), ['next', 'prev', 'speed', 'play', 'shuffle', 'repeat']);
  assert.equal(fresh.playerZone('like'), 'off');
  assert.equal(fresh.playerOrderList().includes('unknown'), false);
  fresh.resetPlayerLayout();
  assert.equal(fresh.playerZone('speed'), 'center');
  fresh.set('playerLayout', 'classic');
  assert.deepEqual(fresh.playerZoneButtons('left'), ['speed', 'dislike']);
  assert.equal(fresh.playerZone('like'), 'right');
  fresh.setPlayerZone('like', 'center');
  fresh.set('playerLayout', 'inline');
  assert.equal(fresh.playerZone('like'), 'off');
  fresh.togglePlayerEdit(true);
  fresh.resetPlayerLayout(true);
  assert.equal(fresh.playerZone('speed'), 'off');
  fresh.cancelEdit();
  assert.equal(fresh.playerZone('speed'), 'center');
  fresh.togglePlayerEdit(true);
  fresh.resetPlayerLayout(true);
  fresh.finishEdit();
  const restored = useUiStore(createPinia());
  assert.equal(restored.settings.playerLayout, 'inline');
  assert.deepEqual(restored.playerZoneButtons('center'), ['shuffle', 'prev', 'play', 'next', 'repeat']);
  restored.set('playerLayout', 'classic');
  assert.equal(restored.playerZone('like'), 'center');
  assert.equal(restored.playerZone('speed'), 'left');
});

test('cancel restores the initial button layout when the editor is opened twice', t => {
  storedSettings(t, { playerLayout: 'inline', playerInlineButtons: { play: 'off', sleep: 'right' } });
  const ui = useUiStore(createPinia());
  ui.togglePlayerEdit(true);
  ui.movePlayerButton('sleep', 'left', 0);
  ui.togglePlayerEdit(true);
  ui.cancelEdit();
  assert.equal(useUiStore(createPinia()).playerZone('sleep'), 'right');
  assert.equal(ui.playerZone('play'), 'center');
});
