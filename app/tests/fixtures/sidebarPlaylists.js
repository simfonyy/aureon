import { createApp, h, nextTick } from 'vue';
import { createPinia } from 'pinia';
import { createMemoryHistory, createRouter } from 'vue-router';
import { Quasar, QLayout, QHeader, QFooter, QPageContainer, QDrawer, QMenu, QScrollArea, QDialog, QSlider, QSpinner, QTooltip, ClosePopup, Notify } from 'quasar';
import 'quasar/dist/quasar.prod.css';
import '@/css/app.scss';
import MainLayout from '@/layouts/MainLayout.vue';
import { useLibraryStore } from '@/stores/library';
import { usePlayerStore } from '@/stores/player';
import { usePlaylistFoldersStore } from '@/stores/playlistFolders';
import { useTogetherStore } from '@/stores/together';
import { useUiStore } from '@/stores/ui';

const app = createApp(MainLayout);
app.use(createPinia());
app.use(Quasar, { components: { QLayout, QHeader, QFooter, QPageContainer, QDrawer, QMenu, QScrollArea, QDialog, QSlider, QSpinner, QTooltip }, directives: { ClosePopup }, plugins: { Notify } });
const router = createRouter({ history: createMemoryHistory(), routes: [{ path: '/:pathMatch(.*)*', component: { render: () => h('main') } }] });
app.use(router);
const ui = useUiStore();
const player = usePlayerStore();
const library = useLibraryStore();
const folders = usePlaylistFoldersStore();
useTogetherStore().init = library.init = player.bind = player.syncPresence = () => {};
library.playlists = [
  { kind: 112, title: 'Jazz', track_count: 5 },
  { kind: 115, title: 'Rock', track_count: 1 },
];
library.pinned = [112];
library.hidden = [];
folders.items = [];
Object.assign(ui.settings, { resumeLastSession: false, animations: false, economyMode: true });
ui.apply();

const wait = ms => new Promise(resolve => setTimeout(resolve, ms));

function find(selector) {
  const el = document.querySelector(selector);
  if (!el) throw Error('missing ' + selector);
  return el;
}

async function enter() {
  find('.sidebar-shell').dispatchEvent(new PointerEvent('pointerenter', { pointerType: 'mouse' }));
  await wait(160);
  find('.sidebar-shell.expanded');
}

async function leave() {
  find('.sidebar-shell').dispatchEvent(new PointerEvent('pointerleave', { pointerType: 'mouse' }));
  await nextTick();
}

async function menuAction(label) {
  await enter();
  find('.side-item').dispatchEvent(new MouseEvent('contextmenu', {
    bubbles: true, cancelable: true, button: 2, clientX: 200, clientY: 480,
  }));
  await nextTick();
  await leave();
  const item = [...document.querySelectorAll('.q-menu .menu-item')].find(el => el.textContent.trim() === label);
  if (!item) throw Error('missing ' + label);
  item.click();
  await wait(410);
  if (document.querySelector('.sidebar-shell.expanded, .q-menu')) throw Error('stuck after ' + label);
}

async function check() {
  await router.isReady();
  app.mount('#q-app');
  await nextTick();
  await enter();
  find('.folders-manage').click();
  await nextTick();
  await leave();
  const input = find('.folder-name input');
  input.value = 'В дорогу';
  input.dispatchEvent(new Event('input', { bubbles: true }));
  find('.folder-choices label:last-child input').click();
  await nextTick();
  find('.folder-dialog .btn-solid').click();
  await wait(420);
  if (folders.items[0]?.name !== 'В дорогу' || !folders.contains(115)) throw Error('folder not saved');
  if (document.querySelector('.folder-dialog')) throw Error('dialog did not close');
  await menuAction('Открепить');
  if (library.isPinned(112)) throw Error('still pinned');
  await menuAction('Открыть плейлист');
  if (router.currentRoute.value.path !== '/playlists/112') throw Error('playlist not opened');
  await menuAction('Скрыть плейлист');
  if (!library.isHidden(112)) throw Error('still visible');
  frameElement.dataset.check = 'ok';
}

check().catch(error => { frameElement.dataset.check = error.message; });
