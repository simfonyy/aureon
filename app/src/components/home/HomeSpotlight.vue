<template>
  <section v-if="release || recent.items.length" class="home-spotlight">
    <section v-if="recent.items.length" class="spot-recent">
      <h2>{{ recent.items.some(row => row.session) ? 'Продолжить слушать' : 'Недавно слушали' }}</h2>
      <div class="recent-grid">
        <button v-for="row in recent.items" :key="row.kind + row.id" type="button"
          :disabled="together.isGuest || opening === row" @click="resume(row)">
          <img v-if="row.cover" :src="row.cover" alt="" />
          <Icon v-else :name="row.kind === 'album' ? 'album' : 'queue'" :size="26" />
          <span><strong>{{ row.title }}</strong><small>{{ bookmarkLabel(row) }}</small></span>
          <q-spinner v-if="opening === row" size="15px" /><Icon v-else name="play" :size="15" />
        </button>
      </div>
    </section>
    <section v-if="release" class="spot-release" @mouseenter="hovered = true" @mouseleave="hovered = false"
      @focusin="focused = true" @focusout="onFocusOut">
      <header><h2>Вышло у твоих артистов</h2>
        <div v-if="releases.length > 1" class="spot-nav">
          <button type="button" aria-label="Предыдущий релиз" @click="advance(-1)"><Icon name="chevronLeft" :size="16" /></button>
          <button type="button" aria-label="Следующий релиз" @click="advance(1)"><Icon name="chevronRight" :size="16" /></button>
        </div>
      </header>
      <div class="release-rack">
        <article v-for="album in rack" :key="album.id">
          <div class="sleeve">
            <router-link class="spot-art" :to="'/album/' + album.id" :aria-label="'Открыть альбом ' + album.title">
              <img v-if="album.cover_url" :src="album.cover_url" alt="" /><Icon v-else name="album" :size="36" />
            </router-link>
            <button class="spot-play" type="button" :disabled="loadingAlbum === album.id" :aria-label="'Слушать ' + album.title" @click="emit('play', album)">
              <q-spinner v-if="loadingAlbum === album.id" size="16px" /><Icon v-else name="play" :size="16" />
            </button>
          </div>
          <router-link class="release-name" :to="'/album/' + album.id">{{ album.title }}</router-link>
          <small>{{ artistNames(album.artists) }}</small>
          <time v-if="album.release_date" :datetime="album.release_date">{{ releaseDateLabel(album.release_date) }}</time>
        </article>
      </div>
    </section>

  </section>
</template>
<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, watchEffect } from 'vue';
import { releaseDateLabel } from '@/lib/homeDiscovery';
import Icon from '@/components/Icon.vue';
import type { DiscoveryAlbum } from '@/api/types';
import { artistNames, formatDuration } from '@/lib/format';
import { Notify } from 'quasar';
import { api } from '@/api/client';
import { usePlayerStore } from '@/stores/player/index';
import { useTogetherStore } from '@/stores/together/index';
import { useRecentMusicStore, type RecentMusic } from '@/stores/recentMusic';

const props = defineProps<{ releases: DiscoveryAlbum[]; loadingAlbum: string }>();
const selectedId = ref('');
const hovered = ref(false);
const focused = ref(false);
const visible = ref(false);
const index = computed(() => Math.max(0, props.releases.findIndex(album => album.id === selectedId.value)));
const release = computed(() => props.releases[index.value]);

const rack = computed(() => [...props.releases.slice(index.value), ...props.releases.slice(0, index.value)].slice(0, 3));

function advance(direction: number) {
  const count = props.releases.length;
  if (count > 1) selectedId.value = props.releases[(index.value + direction + count) % count].id;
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

watchEffect(onCleanup => {
  if (props.releases.length < 2 || !release.value || !visible.value || hovered.value || focused.value || props.loadingAlbum) return;
  const timer = window.setTimeout(() => advance(1), 60_000);
  onCleanup(() => clearTimeout(timer));
});
const emit = defineEmits<{ play: [album: DiscoveryAlbum] }>();

const recent = useRecentMusicStore();
const player = usePlayerStore();
const together = useTogetherStore();

function bookmarkLabel(row: RecentMusic) {
  const session = row.session;
  if (!session) return (row.kind === 'album' ? 'Альбом' : 'Плейлист') + ' · С начала';
  const track = session.queue[session.index];
  return [track?.title === row.title ? artistNames(track.artists) : track?.title, formatDuration(session.progress * 1000)].filter(Boolean).join(' · ');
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
  try {
    const playlist = row.kind === 'playlist' ? { kind: Number(row.id), title: row.title, cover_url: row.cover } : undefined;
    const tracks = playlist ? await api.playlistTracks(playlist.kind) : (await api.album(row.id)).tracks;
    if (opening.value !== row || account !== recent.accountKey || together.isGuest) return;
    if (tracks.length) await player.playQueue(tracks, 0, { playlist });
    else Notify.create({ message: 'Здесь пока нет треков' });
  } catch {
    if (opening.value === row) Notify.create({ message: 'Не удалось загрузить треки' });
  } finally {
    if (opening.value === row) opening.value = null;
  }
}
onBeforeUnmount(() => { opening.value = null; });
</script>
<style scoped>
.home-spotlight { display:grid; gap:22px 32px; margin-bottom:22px; }

.spot-release { min-width:0; }
.spot-release header { display:flex; align-items:center; justify-content:space-between; margin-bottom:10px; }
.spot-release h2 { font-size:19px; line-height:1.3; margin:0; }
.spot-nav { display:flex; }
.spot-nav button,.spot-play { display:grid; place-items:center; border:0; cursor:pointer; }
.spot-nav button { background:transparent; color:var(--fg); width:28px; height:26px; }
.release-rack { display:grid; grid-template-columns:repeat(auto-fit,minmax(0,1fr)); gap:clamp(8px,1.5cqw,20px); }
.release-rack article { min-width:0; max-width:280px; }
.sleeve { position:relative; }
.spot-art { display:grid; place-items:center; aspect-ratio:1; background:var(--surface-2); color:var(--fg-dim); border-radius:6px; overflow:hidden; }
.spot-art img { width:100%; height:100%; object-fit:cover; }
.spot-play { position:absolute; right:8px; bottom:8px; width:30px; height:30px; border-radius:50%; background:#111e; color:white; }
.release-name,.release-rack small,.release-rack time { display:block; overflow:hidden; text-overflow:ellipsis; white-space:nowrap; }
.release-name { margin-top:9px; font-weight:650; text-decoration:none; color:var(--fg); }
.release-rack small,.release-rack time { color:var(--fg-dim); }
.release-rack time { margin-top:4px; font-size:10px; }
.spot-recent h2 { margin: 0 0 10px; font-size: 19px; line-height: 1.3; font-weight: 650; }
.recent-grid { display: grid; grid-template-columns: minmax(0,1fr); gap: 8px; }
.recent-grid button { display: grid; grid-template-columns: 44px minmax(0, 1fr) 22px; text-align: left; font: inherit; border: 0; cursor: pointer; align-items: center; gap: 12px; min-width: 0; padding: 6px; background: var(--surface); border-radius: 8px; color: var(--fg); text-decoration: none; }
.recent-grid button:hover { background: var(--hover); }
.recent-grid img { width: 44px; height: 44px; object-fit: cover; border-radius: 4px; }
.recent-grid strong, .recent-grid small { display: block; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.recent-grid small { color: var(--fg-dim); }
@container home-content (min-width: 700px) { .recent-grid { grid-template-columns: repeat(3, minmax(0, 1fr)); } }
</style>
