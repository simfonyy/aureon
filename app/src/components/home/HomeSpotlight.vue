<template>
  <section v-if="release || bookmarks.length || resumeTrack" class="home-spotlight">
    <section v-if="bookmarks.length || resumeTrack" class="spot-recent">
      <h2>{{ resumeTrack || bookmarks.some(row => row.session) ? 'Продолжить слушать' : 'Недавно слушали' }}</h2>
      <div class="recent-grid" :class="{ 'recent-four': resumeTrack && bookmarks.length === 3 }">
        <RecentPlayButton v-if="resumeTrack" :title="resumeTrack.title" :cover="resumeTrack.cover_url"
          :subtitle="[artistNames(resumeTrack.artists), player.progress > 0 ? formatDuration(player.progress * 1000) : ''].filter(Boolean).join(' · ')"
          fallback="album" :progress="player.duration ? player.progress / player.duration : 0"
          :loading="player.loading" :disabled="together.isGuest" @click="player.setPlaying(true)" />
        <RecentPlayButton v-for="row in bookmarks" :key="row.kind + row.id"
          :title="bookmarkTitle(row)" :cover="row.cover" :subtitle="bookmarkLabel(row)" :progress="progress(row)"
          :fallback="row.kind === 'wave' ? 'wave' : row.kind === 'playlist' ? 'queue' : 'album'"
          :disabled="together.isGuest" :loading="opening === row" @click="resume(row)" />
      </div>
    </section>
    <section v-if="release" class="spot-release" :class="{ single: releases.length === 1 }" @mouseenter="hovered = true" @mouseleave="hovered = false"
      @focusin="focused = true" @focusout="onFocusOut">
      <header><h2>Вышло у твоих артистов</h2>
        <div v-if="releases.length > rack.length" class="spot-nav" role="group" aria-label="Листать релизы"
          aria-keyshortcuts="ArrowLeft ArrowRight" @keydown.left.exact.prevent.stop="advance(-1)" @keydown.right.exact.prevent.stop="advance(1)">
          <span class="spot-index" aria-hidden="true">{{ index + 1 }} / {{ releases.length }}</span>
          <button type="button" aria-label="Предыдущий релиз" @click="advance(-1)"><Icon name="chevronLeft" :size="16" /></button>
          <button type="button" aria-label="Следующий релиз" @click="advance(1)"><Icon name="chevronRight" :size="16" /></button>
        </div>
      </header>
      <TransitionGroup tag="div" name="rack" class="release-rack" :css="ui.motionEnabled" :class="{ 'rack-back': backwards }"
        @touchstart.passive="beginSwipe" @touchcancel="touch = null" @touchend="endSwipe">
        <article v-for="album in rack" :key="album.id">
          <div class="sleeve" :data-home-album-cover="album.id">
            <router-link class="spot-art" :to="'/album/' + album.id" :aria-label="'Открыть альбом ' + album.title">
              <CoverThumb :limit="200" v-if="album.cover_url" :src="album.cover_url" draggable="false" /><Icon v-else name="album" :size="36" />
            </router-link>
            <AlbumPeek :album="album" @preview="previewing = $event" />
            <button class="spot-play" type="button" :disabled="loadingAlbum === album.id" :aria-label="'Слушать ' + album.title" @click="emit('play', album)">
              <q-spinner v-if="loadingAlbum === album.id" size="16px" /><Icon v-else name="play" :size="16" />
            </button>
          </div>
          <router-link class="release-name" :to="'/album/' + album.id">{{ album.title }}</router-link>
          <small :title="artistNames(album.artists)">
            <template v-for="(artist, position) in album.artists" :key="artist.id || position">
              <span v-if="position">, </span>
              <router-link v-if="artist.id" :to="'/artist/' + artist.id">{{ artist.name }}</router-link>
              <span v-else>{{ artist.name }}</span>
            </template>
          </small>
          <time v-if="album.release_date" :datetime="album.release_date">{{ releaseDateLabel(album.release_date) }}</time>
        </article>
      </TransitionGroup>
    </section>

  </section>
  <slot v-else />
</template>
<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, watchEffect } from 'vue';
import AlbumPeek from './AlbumPeek.vue';
import RecentPlayButton from './RecentPlayButton.vue';
import { releaseDateLabel } from '@/lib/homeDiscovery';
import CoverThumb from '@/components/CoverThumb.vue';
import Icon from '@/components/Icon.vue';
import type { DiscoveryAlbum } from '@/api/types';
import { artistNames, formatDuration } from '@/lib/format';
import { Notify } from 'quasar';
import { api } from '@/api/client';
import { usePlayerStore } from '@/stores/player/index';
import { useTogetherStore } from '@/stores/together/index';
import { useRecentMusicStore, type RecentMusic } from '@/stores/recentMusic';
import { useUiStore } from '@/stores/ui';

const props = defineProps<{ releases: DiscoveryAlbum[]; loadingAlbum: string }>();
const selectedId = ref('');
const backwards = ref(false);
const touch = ref<{ x: number; y: number } | null>(null);
const hovered = ref(false);
const focused = ref(false);
const previewing = ref(false);
const visible = ref(false);
const index = computed(() => Math.max(0, props.releases.findIndex(album => album.id === selectedId.value)));
const release = computed(() => props.releases[index.value]);

const rack = computed(() => {
  const count = props.releases.length;
  return Array.from({ length: Math.min(3, count) }, (_, offset) => props.releases[(index.value + offset) % count]);
});

function beginSwipe(event: TouchEvent) {
  const first = event.touches[0];
  touch.value = props.releases.length > rack.value.length && event.touches.length === 1
    ? { x: first.clientX, y: first.clientY } : null;
}

function endSwipe(event: TouchEvent) {
  const origin = touch.value;
  touch.value = null;
  const last = event.changedTouches[0];
  if (!origin || !last || event.touches.length) return;
  const dx = last.clientX - origin.x;
  if (Math.abs(dx) < 42 || Math.abs(dx) < Math.abs(last.clientY - origin.y) * 1.5) return;
  if (event.cancelable) event.preventDefault();
  advance(dx > 0 ? -1 : 1);
}

function advance(direction: number) {
  const count = props.releases.length;
  if (count <= rack.value.length) return;
  backwards.value = direction < 0;
  selectedId.value = props.releases[(index.value + direction + count) % count].id;
}

function onFocusOut(event: FocusEvent) {
  focused.value = event.currentTarget instanceof HTMLElement
    && event.relatedTarget instanceof Node
    && event.currentTarget.contains(event.relatedTarget);
}

function syncVisibility() {
  visible.value = !document.hidden;
}

onMounted(() => {
  syncVisibility();
  document.addEventListener('visibilitychange', syncVisibility);
});
onBeforeUnmount(() => document.removeEventListener('visibilitychange', syncVisibility));

const emit = defineEmits<{ play: [album: DiscoveryAlbum] }>();

const recent = useRecentMusicStore();
const ui = useUiStore();
const player = usePlayerStore();
const together = useTogetherStore();

watchEffect(onCleanup => {
  if (ui.settings.economyMode || !visible.value || player.fullscreen || player.showLyrics || touch.value ||
    props.releases.length <= rack.value.length || !release.value || hovered.value || focused.value || previewing.value || props.loadingAlbum) return;
  const timer = window.setTimeout(() => advance(1), 60_000);
  onCleanup(() => clearTimeout(timer));
});

const bookmarks = computed(() => recent.items.filter(row => {
  if (!ui.settings.homeWavePinned || !player.isWave || player.pendingResume || row.kind !== 'wave') return true;
  return row.id !== 'user:onyourwave' || row.session?.queue[row.session.index]?.id !== player.current?.id;
}));

const resumeTrack = computed(() => {
  const track = player.current;
  if (!track || !player.pendingResume || recent.items.some(row =>
    row.session?.queue[row.session.index]?.id === track.id || (row.kind === 'track' && row.id === track.id))) return null;
  return track;
});

function progress(row: RecentMusic) {
  const session = row.session;
  if (!session?.progress) return 0;
  const duration = session.queue[session.index]?.duration_ms;
  return duration ? Math.min(1, session.progress * 1000 / duration) : 0;
}

function bookmarkTitle(row: RecentMusic) {
  const session = row.session;
  if (ui.settings.homeWavePinned && row.kind === 'wave' && row.id === 'user:onyourwave' &&
      session && !session.stationSeeds?.some(seed => seed !== row.id)) {
    return session.queue[session.index]?.title || row.title;
  }
  return row.title;
}

function bookmarkLabel(row: RecentMusic) {
  const session = row.session;
  if (!session) return { album: 'Альбом', playlist: 'Плейлист', wave: 'Станция', track: 'Трек' }[row.kind];
  const track = session.queue[session.index];
  return [track?.title === bookmarkTitle(row) ? artistNames(track.artists) : track?.title, formatDuration(session.progress * 1000)].filter(Boolean).join(' · ');
}

const opening = ref<RecentMusic | null>(null);
async function resume(row: RecentMusic) {
  opening.value = null;
  if (row.session) {
    await player.restoreSession(true, row.session);
    return;
  }
  opening.value = row;
  const account = recent.accountKey;
  const current = player.reservePlayback();
  try {
    const playlist = row.kind === 'playlist' ? { kind: Number(row.id), title: row.title, cover_url: row.cover } : undefined;
    const tracks = playlist ? await api.playlistTracks(playlist.kind) : (await api.album(row.id)).tracks;
    if (opening.value !== row || account !== recent.accountKey || together.isGuest || !current()) return;
    if (tracks.length) await player.playQueue(tracks, 0, { playlist });
    else Notify.create({ message: 'Здесь пока нет треков' });
  } catch {
    if (opening.value === row && current() && account === recent.accountKey) Notify.create({ message: 'Не удалось загрузить треки' });
  } finally {
    if (opening.value === row) opening.value = null;
  }
}
onBeforeUnmount(() => { opening.value = null; });
</script>
<style scoped>
.home-spotlight { display:grid; gap:var(--home-section-space); grid-template-columns:minmax(0,1fr); }

.spot-release { min-width:0; }
.spot-release header { display:flex; align-items:center; justify-content:space-between; margin-bottom:14px; min-height:29px; }
.spot-release h2 { font-weight:680; letter-spacing:-.03em; font-size:20px; line-height:1.3; margin:0; }
.spot-nav { display:flex; align-items:center; flex: none; }
.spot-index { color: var(--fg-dim); font-variant-numeric: tabular-nums; font-size: 11px; margin-right: 6px; }
.release-rack small a { text-decoration: none; color: inherit; }
.release-rack small a:hover { color: var(--fg); text-decoration: underline; text-underline-offset: 2px; }
@container home-content (max-width: 800px) { .spot-index { display: none; } }
.spot-nav button,.spot-play { display:grid; place-items:center; border:0; cursor:pointer; }
.spot-nav button { background:transparent; color:var(--fg); width:28px; height:26px; }
.release-rack { touch-action: pan-y pinch-zoom; display:grid; grid-template-columns:repeat(auto-fit,minmax(0,1fr)); gap:clamp(8px,1.5cqw,20px); }
.release-rack article { min-width:0; max-width:380px; }
.sleeve { position:relative; border-radius:var(--radius,12px); }
.spot-art { display:grid; place-items:center; aspect-ratio:1; background:var(--surface-2); color:var(--fg-dim); border-radius:var(--radius,12px); overflow:hidden; }
.spot-art img { width:100%; height:100%; object-fit:cover; }
.spot-play { position:absolute; right:10px; bottom:10px; width:38px; height:38px; border-radius:50%; background:#fffe; color:#131316; }
.release-name,.release-rack small,.release-rack time { display:block; overflow:hidden; text-overflow:ellipsis; white-space:nowrap; }
.release-name { margin-top:9px; font-weight:650; text-decoration:none; color:var(--fg); }
.release-rack small,.release-rack time { color:var(--fg-dim); }
.release-rack time { margin-top:4px; font-size:10px; }
.spot-recent { min-width: 0; }
.spot-recent h2 { margin: 0 0 14px; font-size: 20px; letter-spacing: -.03em; line-height: 1.3; font-weight: 680; }
.recent-grid { display: grid; grid-template-columns: repeat(auto-fit, minmax(min(100%,200px), 1fr)); gap: 12px; }
.spot-nav button { border-radius: 50%; }
.spot-nav button:hover { background: var(--hover); }
@media (hover:hover) {
  .spot-play { opacity: 0; }
  .sleeve:is(:hover,:focus-within) .spot-play { opacity: 1; }
}
@media (prefers-reduced-motion:no-preference) {
  .spot-play { transition: opacity 160ms, transform 210ms var(--ui-ease); }
  .spot-nav button { transition: transform 150ms ease-out, background-color 160ms; }
  .spot-nav button:active, .spot-play:active { transform: scale(.91); }
  .spot-art img { transition: transform 340ms cubic-bezier(.2,.7,.2,1); }
  .sleeve:is(:hover,:focus-within) .spot-art img { transform: scale(1.04); }
  .rack-move, .rack-enter-active { transition: transform 340ms cubic-bezier(.2,.78,.22,1), opacity 220ms; }
  .rack-enter-from { transform: translateX(10%) scale(.97); opacity: 0; }
  .rack-back .rack-enter-from { transform: translateX(-10%) scale(.97); }
  .rack-leave-active { display: none; }
}
@container home-content (max-width: 860px) {
  .recent-grid { gap: 8px; }
  .recent-grid.recent-four { grid-template-columns: repeat(4, minmax(0,1fr)); }
}
@container home-content (max-width: 720px) { .recent-grid.recent-four { grid-template-columns: repeat(2, minmax(0,1fr)); } }
@container home-content (max-width: 480px) { .recent-grid, .recent-grid.recent-four { grid-template-columns: 1fr; } }

</style>
