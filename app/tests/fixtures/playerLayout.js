import { createApp, h, nextTick } from 'vue';
import { createPinia } from 'pinia';
import { createMemoryHistory, createRouter } from 'vue-router';
import { Quasar, QMenu, QDialog, QSlider, QSpinner, QTooltip, ClosePopup } from 'quasar';
import 'quasar/dist/quasar.prod.css';
import '@/css/app.scss';
import PlayerBar from '@/components/PlayerBar.vue';
import PlayerSection from '@/components/settings/sections/PlayerSection.vue';
import ClipLyricsSettings from '@/components/lyrics/ClipLyricsSettings.vue';
import { useLibraryStore } from '@/stores/library';
import { usePlayerStore } from '@/stores/player';
import { useUiStore } from '@/stores/ui';

const app = createApp({ render: () => [
  h('div', { class: 'settings-content', style: 'width:calc(100% - 260px)' }, [h(PlayerSection), h(ClipLyricsSettings)]),
  h('div', { class: 'lyrics-settings', style: 'width:320px' }, [h('div', { class: 'lset-body' }, [h(ClipLyricsSettings, { compact: true })])]),
  h('footer', { style: 'position:fixed;inset:auto 0 0' }, [h(PlayerBar)]),
] });
app.use(createPinia());
app.use(Quasar, { components: { QMenu, QDialog, QSlider, QSpinner, QTooltip }, directives: { ClosePopup } });
app.use(createRouter({ history: createMemoryHistory(), routes: [{ path: '/', component: PlayerBar }] }));
const ui = useUiStore();
const player = usePlayerStore();
const library = useLibraryStore();
library.init = player.bind = () => {};
player.current = { id: 'local:test', title: 'Незнакомое название '.repeat(12), artists: [{ id: 'local:artist', name: 'Artist' }] };
player.duration = 180;
Object.assign(ui.settings, { playerLayout: 'classic', animations: false, playerVisualizer: false });
ui.apply();

function node(selector) {
  const el = document.querySelector(selector);
  if (!el) throw Error('missing ' + selector);
  return el;
}

function checkRow() {
  const bar = node('.player-bar.player-strip');
  const rect = bar.getBoundingClientRect();
  if (bar.scrollWidth > bar.clientWidth + 1) throw Error('player overflow ' + (bar.scrollWidth - bar.clientWidth));
  const items = [...bar.querySelectorAll('.player-cover, .player-meta, .pe-item, .player-progress')];
  let right = rect.left;
  for (const el of items) {
    const box = el.getBoundingClientRect();
    if (!box.width && el.dataset.playerButton) throw Error('hidden ' + el.dataset.playerButton);
    if (!box.width) continue;
    if (box.left < right - .1 || box.right > rect.right + .1 || box.top < rect.top || box.bottom > rect.bottom)
      throw Error('clip ' + (el.dataset.playerButton || el.className) + ' ' + [right, box.left, box.right].join('/'));
    right = box.right;
  }
  if (node('.player-timeline').getBoundingClientRect().width < 38) throw Error('no track');
}

async function drag(selector, destination) {
  const el = node(selector);
  const zone = node(destination);
  const dataTransfer = new DataTransfer();
  const clientX = zone.getBoundingClientRect().left;
  for (const [target, type] of [[el, 'dragstart'], [zone, 'dragenter'], [zone, 'dragover'], [zone, 'drop'], [el, 'dragend']]) {
    const accepted = !target.dispatchEvent(new DragEvent(type, { dataTransfer, clientX, bubbles: true, cancelable: true }));
    if (type === 'dragenter' && !accepted) throw Error('fast drop rejected at ' + destination);
    await nextTick();
  }
}

async function check() {
  app.mount('#q-app');
  await nextTick();
  await document.fonts.ready;
  node('.player-view-choice button:last-child').click();
  await nextTick();
  checkRow();
  node('#settings-player .settings-reset-button').click();
  await nextTick();
  node('.player-strip.player-edit .pe-panel');
  checkRow();
  await drag('[data-player-button="like"]', '.player-right');
  node('.player-right [data-player-button="like"]');
  await drag('[data-player-button="volume"]', '.pe-tray');
  if (document.querySelector('[data-player-button="volume"]')) throw Error('could not hide volume');
  await drag('.pe-tray .pe-chip', '.player-controls');
  node('.player-controls [data-player-button="volume"]');
  node('.pe-panel .pe-act.accent').click();
  await nextTick();
  checkRow();
  node('.player-right [data-player-button="like"]');
  node('.player-bar').dispatchEvent(new MouseEvent('contextmenu', { bubbles: true, cancelable: true }));
  await nextTick();
  await drag('[data-player-button="like"]', '.player-zone-left');
  window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', cancelable: true }));
  await nextTick();
  node('.player-right [data-player-button="like"]');
  ui.togglePlayerEdit(true);
  Object.assign(ui.settings, { playerIconSize: 28, playerCoverSize: 80, playerSidePadding: 48, playerGap: 20, playerHeight: 140, playerMetaWidth: 400, textScale: 125 });
  ui.apply();
  await nextTick();
  for (const chip of document.querySelectorAll('.pe-chip')) {
    chip.click();
    await nextTick();
  }
  checkRow();
  for (const zone of ['left', 'center', 'right']) {
    for (const id of ui.playerOrderList()) {
      if (id !== 'play') ui.movePlayerButton(id, zone, 0);
    }
    await nextTick();
    checkRow();
  }
  ui.finishEdit();
  await nextTick();
  checkRow();
  node('.settings-content .clip-choice button[title="С засечками"]').click();
  node('.lyrics-settings .clip-choice button[title="Снизу"]').click();
  await nextTick();
  node('.lyrics-settings .clip-choice button.on[title="С засечками"]');
  node('.settings-content .clip-choice button.on[title="Снизу"]');
  for (const el of document.querySelectorAll('.clip-lyrics-options button, .clip-lyrics-options')) {
    if (el.scrollWidth > el.clientWidth + 1) throw Error('clip options overflow ' + el.textContent.trim() + ' ' + [el.scrollWidth, el.clientWidth]);
  }
  frameElement.dataset.check = 'ok';
}
check().catch(error => { frameElement.dataset.check = error.message; });
