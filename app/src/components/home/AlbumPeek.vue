<template>
  <button class="album-peek" type="button" :aria-label="'Треки альбома ' + album.title"
    :aria-expanded="open" aria-haspopup="menu" title="Список треков" @click.stop="toggle">
    <Icon name="queue" :size="17" />
    <q-menu v-if="mounted" ref="popup" v-model="open" no-parent-event @hide="afterHide"
      :anchor="above ? 'bottom right' : 'center right'" :self="above ? 'bottom left' : 'center left'"
      :offset="[12, 0]" class="release-menu" transition-show="jump-up" transition-hide="fade" :transition-duration="145">
      <div class="release-peek" :style="palette" @click.stop>
        <header>
          <router-link :to="'/album/' + album.id" class="peek-link" @click="open = false">
            <img v-if="album.cover_url" :src="album.cover_url" alt="" />
            <span>
              <strong>{{ album.title }}</strong>
              <small>{{ byline }}</small>
            </span>
          </router-link>
          <button type="button" class="icon-btn" aria-label="Закрыть" @click="open = false"><Icon name="close" :size="17" /></button>
        </header>
        <div v-if="loading" class="peek-status" role="status"><q-spinner size="18px" /> Загружаем треки</div>
        <div v-else-if="failed" class="peek-status" role="status">Не удалось загрузить <button type="button" @click="load">Повторить</button></div>
        <div v-else-if="!songs.length" class="peek-status" role="status">Нет доступных треков</div>
        <div v-else class="peek-tracks">
          <div v-for="(song, i) in songs.slice(0, 8)" :key="song.id + ':' + i"
            class="peek-row" :class="{ current: song.id === player.current?.id }">
            <button type="button" class="peek-listen" :disabled="together.isGuest" @click="listen(i)"
              :aria-label="(playing(song) ? 'Пауза, ' : 'Слушать ') + song.title">
              <span class="peek-index"><span>{{ i + 1 }}</span><Icon :name="playing(song) ? 'pause' : 'play'" :size="14" /></span>
              <span class="peek-name" :title="song.title">{{ song.title }}</span>
              <small>{{ formatDuration(song.duration_ms) }}</small>
            </button>
            <button v-if="!together.isGuest && player.current" type="button" class="icon-btn peek-next" title="Играть следующим"
              :aria-label="'Играть следующим, ' + song.title" @click="queue(song)">
              <Icon :name="queued === song.id ? 'check' : 'playNext'" :size="16" />
            </button>
          </div>
        </div>
        <router-link class="peek-open" :to="'/album/' + album.id" @click="open = false">
          Открыть альбом <Icon name="chevronRight" :size="14" />
        </router-link>
      </div>
    </q-menu>
  </button>
</template>

<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, ref, shallowRef, watch } from 'vue';
import type { QMenu } from 'quasar';
import { api } from '@/api/client';
import type { AlbumPage, DiscoveryAlbum, Track } from '@/api/types';
import { usePlayerStore } from '@/stores/player';
import { useTogetherStore } from '@/stores/together';
import { useAuthStore } from '@/stores/auth';
import { useCoverPalette } from '@/composables/useCoverPalette';
import { readCache } from '@/lib/cache';
import { formatDuration, artistNames, plural } from '@/lib/format';
import Icon from '@/components/Icon.vue';

const props = defineProps<{ album: DiscoveryAlbum }>();
const emit = defineEmits<{ preview: [open: boolean] }>();
const auth = useAuthStore();
const player = usePlayerStore();
const together = useTogetherStore();
const popup = ref<QMenu>();
const open = ref(false);
const mounted = ref(false);
const above = ref(false);
const loading = ref(false);
const failed = ref(false);
const queued = ref('');
const songs = shallowRef<Track[]>([]);
const { style: palette } = useCoverPalette(() => mounted.value ? props.album.cover_url : null);
const byline = computed(() => [
  artistNames(props.album.artists),
  songs.value.length ? plural(songs.value.length, 'трек', 'трека', 'треков') : '',
].filter(Boolean).join(' · '));

let revision = 0;
let confirmation: ReturnType<typeof setTimeout> | undefined;
function toggle(event: MouseEvent) {
  if (!open.value && event.currentTarget instanceof HTMLElement) {
    const bottom = event.currentTarget.getBoundingClientRect().bottom;
    above.value = bottom > Math.min(window.innerHeight * .74, 486) + 16;
    mounted.value = true;
  }
  open.value = !open.value;
}
function playing(song: Track) {
  return player.current?.id === song.id && player.playRequested;
}
function listen(i: number) {
  if (together.isGuest || !songs.value[i]) return;
  if (songs.value[i].id === player.current?.id) player.toggle();
  else void player.playQueue(songs.value, i);
  open.value = false;
}
function queue(song: Track) {
  if (queued.value === song.id || together.isGuest) return;
  player.playNext(song);
  queued.value = song.id;
  clearTimeout(confirmation);
  confirmation = setTimeout(() => { queued.value = ''; }, 1200);
}
async function load() {
  const id = ++revision;
  loading.value = true;
  failed.value = false;
  try {
    const album = readCache<AlbumPage>('album.' + props.album.id) ?? await api.album(props.album.id);
    if (id === revision && open.value) songs.value = album.tracks.filter(track => track.available !== false);
  } catch {
    if (id === revision) failed.value = true;
  } finally {
    if (id === revision) {
      loading.value = false;
      await nextTick();
      popup.value?.updatePosition();
    }
  }
}
function afterHide() {
  if (open.value) return;
  mounted.value = false;
  reset();
}
function reset() {
  ++revision;
  clearTimeout(confirmation);
  queued.value = '';
  songs.value = [];
}
watch(open, value => {
  emit('preview', value);
  if (value) void load();
  else ++revision;
});
watch([() => auth.profile?.uid, () => props.album.id], () => { open.value = false; reset(); });
onBeforeUnmount(() => {
  if (open.value) emit('preview', false);
  reset();
});
</script>

<style scoped>
.album-peek {
  position: absolute; inset: auto auto 10px 10px; z-index: 1; display: grid; place-items: center;
  height: 34px; width: 34px; padding: 0; border-radius: 50%; color: #fff; background: #101014cc;
  border: 1px solid #ffffff1a; cursor: pointer;
}
.album-peek:focus-visible { outline: 2px solid white; outline-offset: 2px; }
.album-peek:hover, .album-peek[aria-expanded="true"] { background: #151517; }
@media (hover:hover) {
  .album-peek { opacity: 0; pointer-events: none; }
  :is(.home-card-art, .sleeve):is(:hover,:focus-within) .album-peek, .album-peek[aria-expanded="true"] {
    opacity: 1; pointer-events: auto;
  }
}
@media (prefers-reduced-motion: no-preference) {
  .album-peek { transition: opacity 150ms ease, background 140ms; }
}
:global(.q-menu.release-menu) {
  border-radius: var(--radius); overflow: hidden auto; overscroll-behavior: contain;
  color: var(--fg); background: var(--surface-2); border: 1px solid var(--line); box-shadow: 0 14px 48px #0005;
}
.release-peek {
  display: flex; flex-direction: column; width: min(354px, 86vw); max-height: min(74vh, 486px);
  background: linear-gradient(155deg, color-mix(in srgb, var(--cover-accent, var(--fg)) 13%, transparent), transparent 155px);
}
.release-peek header, .peek-link, .peek-row, .peek-open, .peek-status { display: flex; align-items: center; gap: 10px; }
.release-peek header, .peek-open { flex: none; }
.release-peek header { padding: 14px 12px 14px 16px; border-bottom: 1px solid var(--line); }
.peek-link { flex: 1; min-width: 0; color: inherit; text-decoration: none; }
.peek-link img { width: 46px; height: 46px; border-radius: 7px; object-fit: cover; }
.peek-link span { min-width: 0; display: grid; gap: 3px; }
.peek-link strong, .peek-link small, .peek-name { overflow: hidden; white-space: nowrap; text-overflow: ellipsis; }
.peek-link strong { font-size: calc(15px * var(--text-scale, 1)); font-weight: 650; }
.peek-link:hover strong { text-decoration: underline; }
.release-peek small, .peek-index { color: var(--fg-dim); font-variant-numeric: tabular-nums; font-size: .81rem; }
.peek-status { min-height: 78px; justify-content: center; color: var(--fg-dim); font-size: .9rem; }
.peek-status button { border: 0; background: none; color: var(--fg); cursor: pointer; }
.peek-tracks { padding: 6px; overflow-y: auto; overscroll-behavior: contain; min-height: 0; }
.peek-row { gap: 4px; border-radius: var(--row-radius); }
.peek-row:is(:hover,:focus-within) { background: var(--hover); }
.peek-row.current { color: var(--accent-ink); }
.peek-listen {
  display: grid; grid-template-columns: 26px minmax(0, 1fr) auto; align-items: center;
  gap: 8px; text-align: left; min-width: 0; flex: 1; padding: 5px; min-height: 39px;
  border: 0; color: inherit; cursor: pointer; background: none; font-size: calc(13px * var(--text-scale, 1));
}
.peek-index { display: grid; place-items: center; }
.peek-index > :last-child, .peek-row:is(:hover,:focus-within,.current) .peek-index span:first-child { display: none; }
.peek-row:is(:hover,:focus-within,.current) .peek-index > :last-child { display: block; color: var(--fg); }
.peek-open { justify-content: space-between; padding: 12px 16px; color: var(--fg); font-size: .88rem; text-decoration: none; border-top: 1px solid var(--line); }
.peek-open:hover { background: var(--hover); }
</style>
