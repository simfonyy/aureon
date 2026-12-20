import { createApp, h, nextTick } from 'vue';
import { createPinia } from 'pinia';
import { createMemoryHistory, createRouter } from 'vue-router';
import { Quasar, QMenu, QScrollArea, QDialog, QSlider, QSpinner, QTooltip, ClosePopup } from 'quasar';
import 'quasar/dist/quasar.prod.css';
import '@/css/app.scss';
import LyricsPanel from '@/components/LyricsPanel.vue';
import { useLibraryStore } from '@/stores/library';
import { usePlayerStore } from '@/stores/player';
import { useUiStore } from '@/stores/ui';

const app = createApp(LyricsPanel);
app.use(createPinia());
app.use(Quasar, { components: { QMenu, QScrollArea, QDialog, QSlider, QSpinner, QTooltip }, directives: { ClosePopup } });
const router = createRouter({ history: createMemoryHistory(), routes: [{ path: '/', component: LyricsPanel }] });
app.use(router);
const ui = useUiStore();
const player = usePlayerStore();
const library = useLibraryStore();
library.init = player.bind = () => {};
player.current = { id: 'local:test', title: 'Старая станция', artists: [{ id: 'local:artist', name: 'Демо' }] };
player.duration = 36;
player.showLyrics = true;
player.lyricsFullscreen = true;
player.isPlaying = false;
player.progress = 5.5;
player.lyrics = { synced: true, lines: [
  { time_ms: 0, text: 'Ветер на платформе' },
  { time_ms: 4000, text: '<00:04.00>Тихо <00:05.00>гаснут <00:06.00>огни' },
  { time_ms: 8000, text: 'Между двух станций' },
] };
Object.assign(ui.settings, { musicVideoBackground: false, animations: true, lyricsMotion: true, lyricsShowArtwork: false, lyricsFxEnabled: false, lyricsHighlight: 'karaoke', lyricsGlow: true });
ui.apply();

function checkWord(id, percent, lift) {
  const words = document.querySelectorAll('.word-singing');
  const word = words[0];
  if (words.length !== 1 || word.dataset.wordId !== id || !word.closest('.lyric-line.on')) throw Error('desynced at ' + id);
  if (parseFloat(word.style.getPropertyValue('--word-fill')) !== percent) throw Error('incorrect progress at ' + id + ' ' + word.style.getPropertyValue('--word-fill'));
  if (Boolean(word.style.transform) !== lift) throw Error('incorrect motion');
  if (document.querySelector('.lyric-line:not(.on) :is(.word-sung, .word-singing)')) throw Error('stale highlight');
}

async function check() {
  await router.isReady();
  app.mount('#q-app');
  await nextTick();
  const motion = !matchMedia('(prefers-reduced-motion: reduce)').matches;
  checkWord('l1-w1', 50, motion);
  player.progress = 7;
  await nextTick();
  checkWord('l1-w2', 50, motion);
  player.progress = 1;
  await nextTick();
  checkWord('l0-w0', 80, motion);
  player.progress = 4.7;
  await nextTick();
  checkWord('l1-w0', 70, motion);
  ui.settings.lyricsMotion = false;
  await nextTick();
  checkWord('l1-w0', 70, false);
  ui.settings.economyMode = true;
  await nextTick();
  if (document.querySelector('.lyric-word') || document.querySelector('.lyric-line.on').textContent.trim() !== 'Тихо гаснут огни') {
    throw Error('economy mode must show only plain text');
  }
  ui.settings.economyMode = false;
  ui.settings.lyricsMotion = true;
  await nextTick();
  checkWord('l1-w0', 70, motion);
  ui.settings.lyricsHighlight = 'accent';
  await nextTick();
  if (document.querySelector('.word-singing, .word-sung, .lyric-word[style*="transform"]')) throw Error('stale karaoke');
  frameElement.dataset.check = 'ok';
}
check().catch(error => { frameElement.dataset.check = error.message; });
