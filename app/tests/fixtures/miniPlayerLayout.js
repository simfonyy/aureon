import { createApp, h, nextTick, ref } from 'vue';
import { createPinia } from 'pinia';
import { createMemoryHistory, createRouter } from 'vue-router';
import { Quasar, QMenu, QDialog, QSpinner, QTooltip, ClosePopup } from 'quasar';
import 'quasar/dist/quasar.prod.css';
import '@/css/app.scss';
import MiniPlayer from '@/components/MiniPlayer.vue';
import { usePlayerStore } from '@/stores/player';
import { useUiStore } from '@/stores/ui';
import { applyInterfaceSettings } from '@/stores/ui/apply';

const version = ref(0);
const lyric = ref('');
const app = createApp({ render: () => h(MiniPlayer, { key: version.value, lyric: lyric.value }) });
app.use(createPinia());
app.use(Quasar, { components: { QMenu, QDialog, QSpinner, QTooltip }, directives: { ClosePopup } });
app.use(createRouter({ history: createMemoryHistory(), routes: [{ path: '/', component: MiniPlayer }] }));
const player = usePlayerStore();
const { settings } = useUiStore();
Object.assign(settings, { animations: false, miniVisualizer: false, textScale: 125 });
applyInterfaceSettings(settings);
player.duration = 181;

async function measure(title, artist) {
  player.current = { id: 'local:test', title, artists: [{ id: 'local:artist', name: artist }] };
  version.value++;
  if (version.value === 1) app.mount('#q-app');
  await nextTick();
  await document.fonts.ready;
  const buttons = [...document.querySelectorAll('.mini-actions button, .mini-toolbar button, .player-volume-range')]
    .map(el => el.getBoundingClientRect()).filter(rect => rect.width);
  const label = document.querySelector('.mini-title .ellipsis');
  const text = label.getBoundingClientRect();
  if (label.textContent !== title || (title.length > 20 && text.width < 40)) throw Error('title hidden');
  if (title.length > 20 && label.scrollWidth > label.clientWidth && getComputedStyle(label).textOverflow !== 'ellipsis') throw Error('title not truncated');
  if (buttons.length < 5) throw Error('missing controls');
  for (const rect of buttons) {
    if (rect.left < 0 || rect.top < 0 || rect.right > innerWidth || rect.bottom > innerHeight) throw Error('button clipped');
    if (rect.left < text.right && rect.right > text.left && rect.top < text.bottom && rect.bottom > text.top) throw Error('overlap');
  }
  if (settings.miniLayout === 'classic' && innerHeight >= 120) {
    const detail = document.querySelector(lyric.value ? '.mini-lyric' : '.mini-artist');
    const row = detail.getBoundingClientRect();
    const seek = document.querySelector('.mini-seek').getBoundingClientRect();
    if (Math.abs(row.right - seek.right) > 1 || Math.abs(row.left - seek.left) > 1) throw Error('unused lyric space');
    if (row.top < document.querySelector('.mini-actions').getBoundingClientRect().bottom - .1) throw Error('actions overlap lyrics: ' + [row.top, document.querySelector('.mini-actions').getBoundingClientRect().bottom, settings.miniPadding, settings.miniShowTime, seek.bottom, document.querySelector('.mini-toolbar').getBoundingClientRect().top].join('/'));
    if (row.bottom > seek.top + .1 || seek.bottom > document.querySelector('.mini-toolbar').getBoundingClientRect().top + .1) throw Error('lyrics overlap controls');
    if (lyric.value && detail.scrollWidth > detail.clientWidth && getComputedStyle(detail).textOverflow !== 'ellipsis') throw Error('missing lyric overflow');
  }
  return JSON.stringify(buttons);
}

async function check() {
  for (const layout of ['classic', 'cover']) {
    settings.miniLayout = layout;
    const before = await measure('OK', 'A');
    for (const title of ['Drowning Love - Chasing Kou', 'ОченьДлинноеНазвание'.repeat(40)]) {
      const after = await measure(title, 'Penguin Piano'.repeat(15));
      if (before !== after) throw Error('controls moved');
    }
  }
  if (innerHeight >= 120) {
    settings.miniLayout = 'classic';
    settings.miniLyricsVisible = true;
    for (const padding of [2, 10, 26]) {
      for (const showTime of [false, true]) {
        Object.assign(settings, { miniPadding: padding, miniIconSize: padding === 10 ? 15 : 24, miniShowTime: showTime });
        applyInterfaceSettings(settings);
        lyric.value = '';
        const before = await measure('Short', 'Artist');
        for (const line of ['В эту строку помещается больше слов', 'ДлинноеСлово'.repeat(30)]) {
          lyric.value = line;
          const after = await measure('Short', 'Artist');
          if (after !== before) throw Error('lyric moved controls');
        }
      }
    }
  }
  frameElement.dataset.check = 'ok';
}
check().catch(error => { frameElement.dataset.check = settings.miniLayout + ' ' + error.message; });
