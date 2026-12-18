<template>
  <q-dialog :model-value="modelValue" position="top" @update:model-value="emit('update:modelValue', $event)">
    <div class="command-palette" @keydown.down.prevent="move(1)" @keydown.up.prevent="move(-1)">
      <label class="command-search">
        <Icon name="search" :size="20" />
        <input ref="input" v-model="query" autofocus aria-label="Поиск музыки и команд"
          placeholder="Трек, артист, плейлист или команда" autocomplete="off" spellcheck="false"
          @keydown.enter.prevent="run(selected, $event)" />
        <button type="button" aria-label="Закрыть" @click.prevent="emit('update:modelValue', false)"><kbd>Esc</kbd></button>
      </label>
      <div class="command-results" role="listbox" aria-label="Результаты поиска">
        <button v-for="(item, i) in results" :key="item.id" role="option" :aria-selected="i === selected"
          :class="{ on: i === selected }" @pointermove="selected = i" @click="run(i, $event)">
          <span class="command-icon" :class="{ round: item.icon === 'artist' }">
            <img v-if="item.art" :src="item.art" loading="lazy" decoding="async" alt="" />
            <Icon v-else :name="item.icon" :size="17" />
          </span>
          <span class="command-title ellipsis">{{ item.label }}</span>
          <small class="ellipsis">{{ item.group }}</small>
          <Icon v-if="item.musical" name="play" :size="13" class="command-play" />
        </button>
        <p v-if="!results.length">Ничего не найдено</p>
      </div>
      <footer>
        <span><kbd>↑</kbd><kbd>↓</kbd> Выбрать</span>
        <span><kbd>Enter</kbd> {{ results[selected]?.musical ? 'Слушать' : 'Открыть' }}</span>
        <span v-if="results[selected]?.track"><kbd>Shift</kbd> + <kbd>Enter</kbd> Следующим</span>
      </footer>
    </div>
  </q-dialog>
</template>

<script setup lang="ts">
import { computed, nextTick, ref, watch } from 'vue';
import { useRouter } from 'vue-router';
import { Notify } from 'quasar';
import type { Track, Artist, Playlist } from '@/api/types';
import { api } from '@/api/client';
import Icon from '@/components/Icon.vue';
import { commandRanker, normalizeCommand } from '@/lib/commandSearch';
import { artistNames } from '@/lib/format';
import { useWorkspaceToolsStore, type WorkspaceTool } from '@/stores/workspaceTools';
import { usePlayerStore } from '@/stores/player/index';
import { useLibraryStore } from '@/stores/library';
import { useSleepStore } from '@/stores/sleep';

interface Command {
  id: string;
  label: string;
  group: string;
  icon: string;
  art?: string | null;
  keywords?: string;
  musical?: boolean;
  track?: Track;
  action: () => unknown;
}

const props = defineProps<{ modelValue: boolean }>();
const emit = defineEmits<{ 'update:modelValue': [value: boolean] }>();
const router = useRouter(), tools = useWorkspaceToolsStore(), player = usePlayerStore();
const library = useLibraryStore(), sleep = useSleepStore();
const query = ref(''), selected = ref(0), input = ref<HTMLInputElement | null>(null);
const catalog = ref<Command[]>([]);
const route = (path: string, section?: string) => () => router.push({ path, query: section ? { section } : {} });
const tool = (name: WorkspaceTool) => () => { tools.open = name; };

const commands = computed<Command[]>(() => [
 {id:'play',label:player.isPlaying?'Пауза':'Воспроизвести',group:'Плеер',icon:player.isPlaying?'pause':'play',keywords:'play pause стоп',action:()=>player.toggle()},
 {id:'lyrics',label:'Текст песни',group:'Плеер',icon:'lyrics',action:()=>player.fullscreen ? player.openLyricsFullscreen() : player.toggleLyrics()},
 {id:'audio',label:'Темп, тональность и микрофон',group:'Звук',icon:'tune',keywords:'звук выход устройство запись',action:tool('audio')},
 {id:'local',label:'Локальная библиотека',group:'Музыка',icon:'library',keywords:'дубли теги умные плейлисты bpm энергия файлы',action:tool('library')},
 {id:'ocr',label:'Поиск по скриншоту',group:'Поиск',icon:'search',keywords:'изображение текст распознать',action:tool('ocr')},
 {id:'home',label:'Главное',group:'Разделы',icon:'home',action:route('/')},
 {id:'liked',label:'Мне нравится',group:'Разделы',icon:'heart',action:route('/liked')},
 {id:'stats',label:'Статистика',group:'Разделы',icon:'stats',action:route('/stats')},
 {id:'sleep30',label:'Таймер сна на 30 минут',group:'Плеер',icon:'clock',action:()=>sleep.start(30)},
 ...(sleep.active?[{id:'sleepCancel',label:'Выключить таймер сна',group:'Плеер',icon:'clock',action:()=>sleep.cancel()}]:[]),
 {id:'eq',label:'Эквалайзер',group:'Настройки',icon:'tune',action:route('/settings','equalizer')},
 {id:'background',label:'Фон и тема',group:'Настройки',icon:'display',action:route('/settings','backgrounds')},
 {id:'mini',label:'Настроить мини-плеер',group:'Настройки',icon:'mini',keywords:'размер кнопки закрепить',action:route('/settings','mini')},
 {id:'listenbrainz',label:'ListenBrainz',group:'Настройки',icon:'stats',keywords:'история синхронизация',action:route('/settings','listenbrainz')},
]);

async function playList(load: Promise<Track[]>, playlist?: Playlist) {
  const tracks = (await load).filter(track => track.available);
  if (!tracks.length) return Notify.create({ message: 'Нет доступных треков' });
  await player.playQueue(tracks, 0, { playlist });
}

function trackResult(track: Track): Command {
  return {
    id: 'track:' + track.id, label: track.title, group: artistNames(track.artists), icon: 'note', art: track.cover_url, track, musical: true,
    action: () => {
      const index = player.queue.findIndex(row => row.id === track.id);
      if (index < 0) return player.playQueue([track], 0);
      player.index = index;
      return player.loadCurrent();
    },
  };
}

function artistResult(artist: Artist): Command {
  return { id: 'artist:' + artist.id, label: artist.name, group: 'Артист', icon: 'artist', art: artist.cover_url, musical: true,
    action: () => playList(api.artistTracks(artist.id)) };
}

watch([query, () => props.modelValue], ([text, open], _, onCleanup) => {
  selected.value = 0;
  catalog.value = [];
  if (!open || text.trim().length < 2) return;
  let active = true;
  const timer = window.setTimeout(async () => {
    try {
      const data = await api.search(text.trim());
      if (active) catalog.value = [
        ...data.tracks.filter(t => t.available).slice(0, 12).map(trackResult),
        ...data.artists.slice(0, 4).map(artistResult),
      ];
    } catch {}
  }, 200);
  onCleanup(() => { active = false; window.clearTimeout(timer); });
});

function indexCommand(item: Command) {
  return { item, text: normalizeCommand([item.label, item.keywords, item.group].join(' ')) };
}

function playlistResult(p: Playlist): Command {
  return { id: 'playlist:' + p.kind, label: p.title, group: 'Плейлист', art: p.cover_url,
    icon: 'queue', musical: true, action: () => playList(api.playlistTracks(p.kind), p) };
}

const libraryIndex = computed(() => library.playlists.map(p => indexCommand(playlistResult(p))));
const queueIndex = computed(() => player.queue.map(track => indexCommand(trackResult(track))));
const results = computed(() => {
  const text = query.value.trim();
  const unique = new Map<string, Command>();
  const take = (item: Command) => {
    if (!unique.has(item.id)) unique.set(item.id, item);
    return unique.size === 35;
  };
  if (!text) {
    commands.value.some(take);
    if (unique.size < 35) library.playlists.some(p => take(playlistResult(p)));
    if (unique.size < 35) player.queue.some(t => take(trackResult(t)));
  } else {
    const rank = commandRanker(text);
    const groups = new Map<number, Map<string, Command>>();
    const collect = (row: ReturnType<typeof indexCommand>, fallback = 0) => {
      const score = rank(row.text) || fallback;
      if (!score) return;
      let bucket = groups.get(score);
      if (!bucket) groups.set(score, bucket = new Map());
      if (bucket.size < 35 && !bucket.has(row.item.id)) bucket.set(row.item.id, row.item);
    };
    for (const item of commands.value) collect(indexCommand(item));
    for (const row of libraryIndex.value) collect(row);
    for (const row of queueIndex.value) collect(row);
    for (const item of catalog.value) collect(indexCommand(item), 1);
    for (const score of [...groups.keys()].sort((a, b) => b - a)) {
      for (const item of groups.get(score)!.values()) if (take(item)) break;
      if (unique.size === 35) break;
    }
  }
  const list = [...unique.values()];
  if (text.length >= 2) list.push({ id: 'search', label: 'Искать музыку: ' + text, group: 'Поиск', icon: 'search',
    action: () => router.push({ path: '/search', query: { q: text } }) });
  return list;
});
watch(results, (rows, previous) => {
  const current = previous?.[selected.value];
  if (current && selected.value > 0) selected.value = Math.max(0, rows.findIndex(item => item.id === current.id));
});

function move(delta: number) {
  if (!results.value.length) return;
  selected.value = (selected.value + delta + results.value.length) % results.value.length;
  void nextTick(() => document.querySelector('.command-results [aria-selected=true]')?.scrollIntoView({ block: 'nearest' }));
}

async function run(index: number, event: KeyboardEvent | MouseEvent) {
  const item = results.value[index];
  if (!item || (event.shiftKey && !item.track)) return;
  emit('update:modelValue', false);
  await nextTick();
  try {
    if (event.shiftKey && item.track) player.playNext(item.track);
    else await item.action();
  } catch { Notify.create({ message: 'Не удалось выполнить команду' }); }
}

watch(() => props.modelValue, async open => {
  if (open) { query.value = ''; selected.value = 0; await nextTick(); input.value?.focus(); }
});
</script>
<style scoped lang="scss">
.command-palette {
  margin-top: min(11vh, 92px);
  width: min(610px, calc(100vw - 32px));
  max-height: 84vh;
  display: flex;
  flex-direction: column;
  color: var(--fg);
  background: var(--raised);
  border: 1px solid var(--line);
  border-radius: calc(var(--radius) + 5px);
  box-shadow: 0 22px 80px -10px var(--shadow-strong);
  overflow: hidden;
}
.command-search {
  display: flex;
  gap: 12px;
  align-items: center;
  padding: 17px 20px;
  border-bottom: 1px solid var(--line);
  color: var(--fg-dim);
  input { flex: 1; min-width: 0; background: none; border: 0; color: var(--fg); outline: 0; font: 540 1.02rem/1.4 var(--font-creative); }
  button { border: 0; background: transparent; padding: 0; cursor: pointer; }
}
.command-results {
  max-height: min(57vh, 474px);
  overflow-y: auto;
  padding: 7px;
  scrollbar-width: thin;
  overscroll-behavior: contain;
  button {
    display: flex; width: 100%; align-items: center; gap: 12px;
    padding: 6px 11px 6px 7px;
    border: 0; border-radius: var(--row-radius);
    background: transparent; text-align: left; cursor: pointer;
    color: var(--fg); font: 540 .865rem/1.35 var(--font-creative);
    &.on { background: var(--accent-wash); .command-icon, .command-play { color: var(--accent-ink); } }
  }
  small { color: var(--fg-dim); font-size: .76rem; max-width: 36%; }
  p { margin: 24px 12px; color: var(--fg-dim); }
}
.command-title { flex: 1; min-width: 0; }
.command-icon {
  width: 34px; height: 34px; flex: none; display: grid; place-items: center;
  border-radius: 7px; overflow: hidden; background: var(--quiet); color: var(--fg-dim);
  &.round { border-radius: 50%; }
  img { width: 100%; height: 100%; object-fit: cover; }
}
.command-play { color: var(--fg-faint); flex: none; }
kbd { padding: 2px 5px; font: 520 .685rem/1.35 var(--font-creative); background: var(--quiet); border: 1px solid var(--line); border-radius: 5px; color: var(--fg-dim); }
footer {
  display: flex; align-items: center; flex-wrap: wrap; gap: 8px 16px; font-size: .72rem;
  color: var(--fg-dim); padding: 10px 16px; border-top: 1px solid var(--line);
  span { display: inline-flex; align-items: center; gap: 4px; }
}
</style>
