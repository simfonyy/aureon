<template>
  <section v-if="release || recent.items.length" class="home-spotlight">
    <article v-if="release" class="spot-release" @mouseenter="hovered = true" @mouseleave="hovered = false"
      @focusin="focused = true" @focusout="onFocusOut">
      <img v-if="release.cover_url" class="spot-atmosphere" :src="release.cover_url" alt="" />
      <div class="spot-info">
        <div class="spot-meta">
          <span>Новый релиз</span>
          <time v-if="releaseDateLabel(release.release_date)" :datetime="release.release_date || undefined">{{ releaseDateLabel(release.release_date) }}</time>
        </div>
        <div :key="release.id" class="spot-copy">
          <h2><router-link :to="'/album/' + release.id">{{ release.title }}</router-link></h2>
          <p>{{ artistNames(release.artists) }}</p>
        </div>
        <div class="spot-controls">
          <button class="spot-play" type="button" :aria-label="'Слушать ' + release.title" :disabled="loadingAlbum === release.id" @click="emit('play', release)">
            <q-spinner v-if="loadingAlbum === release.id" size="17px" /><Icon v-else name="play" :size="17" />Слушать
          </button>
          <div v-if="releases.length > 1" class="spot-nav" role="group" aria-label="Выбор релиза">
            <button type="button" aria-label="Предыдущий релиз" @click="advance(-1)"><Icon name="chevronLeft" :size="16" /></button>
            <span>{{ index + 1 }} / {{ releases.length }}</span>
            <button type="button" aria-label="Следующий релиз" @click="advance(1)"><Icon name="chevronRight" :size="16" /></button>
          </div>
        </div>
      </div>
      <router-link class="spot-art" :to="'/album/' + release.id" :aria-label="'Открыть альбом ' + release.title">
        <img v-if="release.cover_url" :key="release.id" :src="release.cover_url" alt="" />
        <Icon v-else name="album" :size="56" />
      </router-link>
    </article>
    <section v-if="recent.items.length" class="spot-recent">
      <h2>Недавно слушали</h2>
      <div class="recent-grid">
        <router-link v-for="row in recent.items" :key="row.kind + row.id" :to="(row.kind === 'album' ? '/album/' : '/playlists/') + row.id">
          <img v-if="row.cover" :src="row.cover" alt="" /><Icon v-else :name="row.kind === 'album' ? 'album' : 'queue'" :size="26" />
          <span><strong>{{ row.title }}</strong><small>{{ row.kind === 'album' ? 'Альбом' : 'Плейлист' }}</small></span>
        </router-link>
      </div>
    </section>
  </section>
</template>
<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, watchEffect } from 'vue';
import { releaseDateLabel } from '@/lib/homeDiscovery';
import Icon from '@/components/Icon.vue';
import type { DiscoveryAlbum } from '@/api/types';
import { artistNames } from '@/lib/format';
import { useRecentMusicStore } from '@/stores/recentMusic';

const props = defineProps<{ releases: DiscoveryAlbum[]; loadingAlbum: string }>();
const selectedId = ref('');
const hovered = ref(false);
const focused = ref(false);
const visible = ref(false);
const index = computed(() => Math.max(0, props.releases.findIndex(album => album.id === selectedId.value)));
const release = computed(() => props.releases[index.value]);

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
</script>
<style scoped>
.home-spotlight { display: grid; gap: 24px; margin-bottom: 22px; }
.spot-release {
  position: relative;
  isolation: isolate;
  overflow: hidden;
  display: grid;
  grid-template-columns: minmax(0, 1fr) clamp(116px, 15cqw, 190px);
  align-items: center;
  gap: clamp(16px, 5cqw, 70px);
  padding: clamp(16px, 2.2cqw, 28px);
  border-radius: 16px;
  background: #242327;
  color: white;
}
.spot-atmosphere { position: absolute; inset: -10%; width: 120%; height: 120%; object-fit: cover; filter: blur(34px); opacity: .67; z-index: -2; }
.spot-release::before { content: ''; position: absolute; inset: 0; background: linear-gradient(100deg, #101014ce, #10101490 55%, #10101428); z-index: -1; }
.spot-info { display: flex; flex-direction: column; align-items: flex-start; align-self: stretch; justify-content: space-between; gap: 20px; min-width: 0; }
.spot-meta, .spot-controls, .spot-nav { display: flex; align-items: center; }
.spot-meta { flex-wrap: wrap; gap: 10px; font-size: 12px; }
.spot-meta time { border-inline-start: 1px solid #ffffff50; padding-inline-start: 10px; color: #ffffffbd; }
.spot-copy h2 { margin: 0; font-size: clamp(27px, 3.5cqw, 48px); line-height: 1.02; letter-spacing: -.055em; font-weight: 700; overflow-wrap: anywhere; }
.spot-copy a { color: inherit; text-decoration: none; }
.spot-copy p { margin: 9px 0 0; font-size: clamp(15px, 1.7cqw, 23px); color: #ffffffce; }
.spot-controls { flex-wrap: wrap; gap: 16px; }
.spot-play, .spot-nav button { display: inline-flex; align-items: center; justify-content: center; border: 0; cursor: pointer; }
.spot-play { background: white; color: #121216; border-radius: 999px; gap: 8px; padding: 11px 20px; font: inherit; font-weight: 650; }
.spot-nav button { background: transparent; color: white; width: 30px; height: 32px; border-radius: 50%; }
.spot-nav button:hover { background: #ffffff22; }
.spot-nav span { font-size: 12px; font-variant-numeric: tabular-nums; }
.spot-art { display: grid; place-items: center; aspect-ratio: 1; overflow: hidden; border-radius: 6px; background: #ffffff10; color: white; box-shadow: 0 12px 32px #0005; }
.spot-art img { width: 100%; height: 100%; object-fit: contain; }
.spot-recent h2 { margin: 0 0 10px; font-size: 19px; line-height: 1.3; font-weight: 650; }
.recent-grid { display: grid; grid-template-columns: repeat(auto-fit, minmax(min(195px, 100%), 1fr)); gap: 8px; }
.recent-grid a { display: grid; grid-template-columns: 44px minmax(0, 1fr); align-items: center; gap: 12px; min-width: 0; padding: 6px; background: var(--surface); border-radius: 8px; color: var(--fg); text-decoration: none; }
.recent-grid a:hover { background: var(--hover); }
.recent-grid img { width: 44px; height: 44px; object-fit: cover; border-radius: 4px; }
.recent-grid strong, .recent-grid small { display: block; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.recent-grid small { color: var(--fg-dim); }
@container home-content (max-width: 560px) {
  .spot-release { grid-template-columns: minmax(0, 1fr) 30%; padding: 18px; }
  .spot-controls { gap: 4px; }
  .spot-copy h2 { font-size: 31px; }
}
@media (prefers-reduced-motion: no-preference) {
  :global(html:not(.no-motion)) .spot-copy, :global(html:not(.no-motion)) .spot-art img { animation: spot-arrive .24s ease-out; }
}
@keyframes spot-arrive { from { opacity: .4; transform: translateY(3px); } }
</style>
