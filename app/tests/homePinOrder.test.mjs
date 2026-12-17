import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { createPinia } from 'pinia';
import ts from 'typescript';

// Use the real store; requests and notifications are browser adapters only.
const bridge = { uid: 1, api: { playlistDelete: async () => {} }, notifications: [] };
globalThis.__homePinStoreBridge = bridge;
const ratingsSource=await readFile(new URL('../src/lib/localRatings.ts',import.meta.url),'utf8');
const ratingsCode=ts.transpileModule(ratingsSource,{compilerOptions:{target:ts.ScriptTarget.ES2022,module:ts.ModuleKind.ESNext}}).outputText;
const ratingsUrl='data:text/javascript;base64,'+Buffer.from(ratingsCode).toString('base64');
let source = await readFile(new URL('../src/stores/library.ts', import.meta.url), 'utf8');
const clipsSource = await readFile(new URL('../src/lib/musicClips.ts', import.meta.url), 'utf8');
const clipsCode = ts.transpileModule(clipsSource, { compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.ESNext } }).outputText;
const clipsUrl = 'data:text/javascript;base64,' + Buffer.from(clipsCode).toString('base64');
const cacheSource = await readFile(new URL('../src/lib/cache.ts', import.meta.url), 'utf8');
const cacheCode = ts.transpileModule(cacheSource, { compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.ESNext } }).outputText;
const cacheUrl = 'data:text/javascript;base64,' + Buffer.from(cacheCode).toString('base64');
source = source
  .replace('"@/lib/cache"', JSON.stringify(cacheUrl))
  .replace("'@/lib/localRatings'",JSON.stringify(ratingsUrl))
  .replace('import { Notify } from "quasar";', 'const Notify = { create: (notice: unknown) => globalThis.__homePinStoreBridge.notifications.push(notice) };')
  .replace('import { askText } from "@/lib/dialogs";', 'const askText = options => globalThis.__homePinStoreBridge.askText(options);')
  .replace('import { useAuthStore } from "./auth";', 'const useAuthStore = () => ({ get profile() { return { uid: globalThis.__homePinStoreBridge.uid }; } });')
  .replace('"@/lib/musicClips"', JSON.stringify(clipsUrl))
  .replace('import { api } from "@/api/client";', 'const api = globalThis.__homePinStoreBridge.api;');
const code = ts.transpileModule(source, {
  compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.ESNext },
}).outputText.replace('from "pinia"', `from ${JSON.stringify(import.meta.resolve('pinia'))}`);
const { useLibraryStore } = await import('data:text/javascript;base64,' + Buffer.from(code).toString('base64'));

const pinKey = 'mashiro.pinned';
const homeKey = 'mashiro.homePinnedOrder';
const hideKey = 'mashiro.hiddenPlaylists';
const playlists = [30, 20, 10].map(kind => ({
  kind, title: `Плейлист ${kind}`, track_count: kind, cover_url: null, owner_uid: 1,
}));

function storedLibrary(t, homeOrder = [], hidden = []) {
  const previous = Object.getOwnPropertyDescriptor(globalThis, 'localStorage');
  const values = new Map([
    [pinKey, JSON.stringify([10, 20, 30])],
    [homeKey, JSON.stringify(homeOrder)],
    [hideKey, JSON.stringify(hidden)],
  ]);
  let rejectHomeWrite = false;
  bridge.notifications.length = 0;
  Object.defineProperty(globalThis, 'localStorage', {
    configurable: true,
    value: {
      getItem: key => values.get(key) ?? null,
      setItem: (key, value) => {
        if (rejectHomeWrite && key === homeKey) throw new Error('Storage full');
        values.set(key, value);
      },
    },
  });
  t.after(() => {
    if (previous) Object.defineProperty(globalThis, 'localStorage', previous);
    else delete globalThis.localStorage;
  });
  const store = useLibraryStore(createPinia());
  store.playlists = structuredClone(playlists);
  return { store, values, rejectHomeWrites: () => { rejectHomeWrite = true; } };
}

test('home order survives restart without changing sidebar or service playlist order', t => {
  const { store, values } = storedLibrary(t);
  assert.equal(store.setHomePinOrder([30, 10, 20]), true);
  assert.deepEqual(store.homePinOrder, [30, 10, 20]);
  assert.deepEqual(JSON.parse(values.get(homeKey)), [30, 10, 20]);
  assert.deepEqual(store.pinned, [10, 20, 30]);
  assert.deepEqual(store.sortedPlaylists.map(item => item.kind), [10, 20, 30]);
  assert.deepEqual(store.playlists.map(item => item.kind), [30, 20, 10]);
  const restarted = useLibraryStore(createPinia());
  assert.deepEqual(restarted.homePinOrder, [30, 10, 20]);
  assert.deepEqual(restarted.pinned, [10, 20, 30]);
});

test('damaged saved order and unpinned identifiers cannot add phantom shortcuts', t => {
  const { store } = storedLibrary(t, [30, 30, '20', null, true, -1, 1.5, Number.MAX_SAFE_INTEGER + 1, 20]);
  assert.deepEqual(store.homePinOrder, [30, 20]);
  assert.equal(store.setHomePinOrder([20, 20, 999, -4, NaN, Infinity, 1.5, null, true]), true);
  assert.deepEqual(store.homePinOrder, [20, 30, 10]);
  assert.deepEqual(store.pinned, [10, 20, 30]);
});

test('partial home data keeps remaining pins while excluding hidden playlists', t => {
  const { store } = storedLibrary(t, [10, 30, 20], [20]);
  assert.equal(store.setHomePinOrder([30]), true);
  assert.deepEqual(store.homePinOrder, [30, 10]);
  assert.deepEqual(store.hidden, [20]);
  assert.deepEqual(store.pinned, [10, 20, 30]);
});

test('unpinning forgets the old home position and repinning appends it', t => {
  const { store, values } = storedLibrary(t, [30, 10, 20]);
  store.togglePin(10);
  assert.deepEqual(store.homePinOrder, [30, 20]);
  assert.deepEqual(JSON.parse(values.get(homeKey)), [30, 20]);
  store.togglePin(10);
  assert.deepEqual(store.pinned, [20, 30, 10]);
  store.setHomePinOrder([]);
  assert.deepEqual(store.homePinOrder, [30, 20, 10]);
});

test('hiding and deleting playlists remove their home positions', async t => {
  const { store, values } = storedLibrary(t, [30, 10, 20]);
  store.toggleHidden(10);
  assert.deepEqual(store.pinned, [20, 30]);
  assert.deepEqual(store.homePinOrder, [30, 20]);
  assert.equal(await store.deletePlaylist(30), true);
  assert.deepEqual(store.homePinOrder, [20]);
  assert.deepEqual(JSON.parse(values.get(homeKey)), [20]);
  assert.deepEqual(store.playlists.map(item => item.kind), [20, 10]);
});

test('failed persistence leaves the last home order intact', t => {
  const { store, values, rejectHomeWrites } = storedLibrary(t, [10, 20, 30]);
  rejectHomeWrites();
  assert.equal(store.setHomePinOrder([30, 20, 10]), false);
  assert.deepEqual(store.homePinOrder, [10, 20, 30]);
  assert.deepEqual(JSON.parse(values.get(homeKey)), [10, 20, 30]);
  assert.equal(bridge.notifications.length, 1);
  assert.equal(bridge.notifications[0].type, 'negative');
});

test('saving a mixed queue preserves service track order and retries the existing private playlist', async t => {
  const { store } = storedLibrary(t);
  const created = { kind: 47, title: 'Сет', track_count: 0, cover_url: null, owner_uid: 1 };
  const calls = [], prompts = [];
  let insertions = 0;
  bridge.askText = async options => { prompts.push(options); return created.title; };
  bridge.api.playlistCreate = async (...args) => { calls.push(args); return created; };
  bridge.api.playlistFillFromQueue = async (kind, tracks) => {
    calls.push([kind, tracks]);
    if (++insertions === 1) throw new Error('Ответ не получен');
  };
  const queue = [
    { id: '22:6', album_id: null },
    { id: 'local:one', album_id: null },
    { id: '19', album_id: '31' },
    { id: '22:6', album_id: null },
  ];
  const batch = [47, [{ id: '22', albumId: '6' }, { id: '19', albumId: '31' }, { id: '22', albumId: '6' }]];
  await store.saveQueueAsPlaylist(queue);
  assert.equal(store.queuePlaylistBusy, false);
  assert.match(prompts[0].message, /3 из 4 треков/);
  assert.equal(bridge.notifications.at(-1).type, 'negative');
  await store.saveQueueAsPlaylist(queue);
  assert.deepEqual(calls, [['Сет', false], batch, batch]);
  assert.deepEqual(store.playlists[0], { ...created, track_count: 3 });
  assert.deepEqual(store.membership[47], ['22', '19']);
  assert.equal(store.queuePlaylistDraft, null);
  assert.equal(queue.length, 4);
});

test('ratings survive partial and offline refreshes; authoritative empty likes clear the account', async t => {
  bridge.uid = 901;
  const { store } = storedLibrary(t);
  const offline = async () => { throw Error('offline'); };
  Object.assign(bridge.api, { likedIds: async () => ['7'], dislikedIds: async () => ['8'], playlists: async () => [] });
  await store.init();
  Object.assign(bridge.api, { likedIds: offline, dislikedIds: async () => ['9'] });
  const restarted = useLibraryStore(createPinia());
  await restarted.init();
  assert.equal(restarted.liked('7:100'), true);
  assert.deepEqual(restarted.dislikedIds, ['9']);
  bridge.api.likedIds = async () => [];
  await restarted.init();
  assert.deepEqual(restarted.likedIds, []);
});

test('ratings refresh preserves a newer vote and discards old account responses', async t => {
  const { store } = storedLibrary(t);
  bridge.uid = 902;
  let reply;
  Object.assign(bridge.api, { likedIds: () => new Promise(resolve => { reply = resolve; }),
    dislikedIds: async () => [], playlists: async () => [], setLike: async () => true });
  const first = store.init();
  await store.toggleLike({ id: '12:45' });
  reply(['11']);
  await first;
  assert.deepEqual(new Set(store.likedIds), new Set(['11','12']));
  const stale = store.init();
  bridge.uid = 903;
  Object.assign(bridge.api, { likedIds: async () => ['90'] });
  await store.init();
  reply(['11','12','13']);
  await stale;
  assert.deepEqual(store.likedIds, ['90']);
  assert.equal(store.loading, false);
});

test('a concurrent library visit waits for the same playlist and rating requests', async t => {
  const { store } = storedLibrary(t);
  bridge.uid = 904;
  let reply, count = 0, finished = false;
  Object.assign(bridge.api, {
    likedIds: async () => ['55'],
    dislikedIds: async () => [],
    playlists: () => new Promise(resolve => { count++; reply = resolve; }),
  });
  const first = store.init();
  const pending = store.init().then(() => { finished = true; });
  const direct = store.requestPlaylists();
  await new Promise(resolve => setImmediate(resolve));
  assert.equal(finished, false);
  assert.equal(count, 1);
  reply(playlists);
  await Promise.all([first, pending]);
  assert.deepEqual(await direct, playlists);
  assert.deepEqual(store.playlists, playlists);
  assert.equal(store.loading, false);
});

test('an offline playlist cache stays with the account that loaded it', async t => {
  const { store } = storedLibrary(t);
  bridge.uid = 905;
  Object.assign(bridge.api, {
    likedIds: async () => [],
    dislikedIds: async () => [],
    playlists: async () => playlists,
  });
  await store.init();
  bridge.api.playlists = async () => { throw new Error('Offline'); };
  bridge.uid = 906;
  await store.init();
  assert.deepEqual(store.playlists, []);
  bridge.uid = 905;
  await store.init();
  assert.deepEqual(store.playlists, playlists);
  const { libraryCacheKeys } = await import(cacheUrl);
  const here = libraryCacheKeys(905), there = libraryCacheKeys(906);
  assert.notEqual(here.wheel, there.wheel);
  assert.notEqual(here.tracks(14), there.tracks(14));
  assert.equal(here.tracks(14), here.tracks('14'));
});
