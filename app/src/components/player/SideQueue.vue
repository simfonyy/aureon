<template>
  <section class="side-queue" aria-label="Очередь воспроизведения" @keydown.esc="emit('close')">
    <header>
      <h2>Очередь</h2>
      <span v-if="player.queue.length" class="counter">{{ Math.max(0, player.index + 1) }} / {{ player.queue.length }}</span>
      <QueuePlaylistButton />
      <button class="icon-btn round" type="button" aria-label="Закрыть очередь" @click="emit('close')"><Icon name="close" :size="16" /></button>
    </header>
    <div v-if="player.current" class="queue-playing">
      <button type="button" class="cover" aria-label="Открыть большой плеер" @click="player.openFullscreen()">
        <CoverThumb v-if="player.current.cover_url" :src="player.current.cover_url" />
        <Icon v-else name="note" :size="24" />
        <Icon name="expand" :size="16" class="expand" />
      </button>
      <div class="queue-copy">
        <small>{{ player.isPlaying ? 'Сейчас играет' : 'На паузе' }}</small>
        <strong class="ellipsis" :title="player.current.title">{{ player.current.title }}</strong>
        <span class="ellipsis"><ArtistsLine :artists="player.current.artists" :limit="2" /></span>
      </div>
      <button type="button" class="icon-btn round" aria-label="Перейти к текущему треку" title="К текущему треку" @click="locate">
        <Icon name="queue" :size="17" />
      </button>
    </div>
    <q-virtual-scroll v-if="player.queue.length" ref="list" class="queue-scroll"
      :items="player.queue" :virtual-scroll-item-size="rowHeight" :virtual-scroll-slice-size="14"
      @scroll.passive="trackScroll">
      <template #default="{ item: track, index }">
        <div :key="index + ':' + track.id" class="queue-song" :class="{ current: index === player.index, played: index < player.index }">
          <button type="button" class="queue-start" :aria-label="index === player.index && player.isPlaying ? 'Пауза' : 'Включить ' + track.title"
            :aria-current="index === player.index ? 'true' : undefined" @click="jump(index)">
            <span class="cover">
              <CoverThumb v-if="track.cover_url" :src="track.cover_url" />
              <Icon v-else name="note" :size="15" />
              <span class="queue-action"><Icon :name="index === player.index && player.isPlaying ? 'pause' : 'play'" :size="16" /></span>
            </span>
            <span class="queue-copy">
              <strong class="ellipsis" :title="track.title">{{ track.title }}</strong>
              <span class="ellipsis" :title="artistNames(track.artists)">{{ artistNames(track.artists) }}</span>
            </span>
            <span class="queue-time">{{ formatDuration(track.duration_ms) }}</span>
          </button>
          <button type="button" class="icon-btn icon-sm" :aria-label="'Меню трека ' + track.title">
            <Icon name="more" :size="16" /><TrackMenu :track="track" />
          </button>
          <TrackMenu context-menu :track="track" />
        </div>
      </template>
    </q-virtual-scroll>
    <div v-else class="queue-placeholder"><Icon name="queue" :size="30" /><b>Очередь пуста</b><span>Выбери трек или включи «Мою волну»</span></div>
  </section>
</template>

<script setup lang="ts">
import { ref, watch } from 'vue';
import type { QVirtualScroll } from 'quasar';
import { usePlayerStore } from '@/stores/player/index';
import { artistNames, formatDuration } from '@/lib/format';
import CoverThumb from '@/components/CoverThumb.vue';
import Icon from '@/components/Icon.vue';
import ArtistsLine from '@/components/ArtistsLine.vue';
import TrackMenu from '@/components/TrackMenu.vue';
import QueuePlaylistButton from '@/components/QueuePlaylistButton.vue';

const emit = defineEmits<{close: []}>();
const player = usePlayerStore();
const rowHeight = 54;
const list = ref<QVirtualScroll>();
let follow = true;
function trackScroll(event: Event) {
  const node = event.currentTarget as HTMLElement;
  const top = player.index * rowHeight - node.scrollTop;
  follow = top > -rowHeight && top < node.clientHeight;
}
function locate() {
  follow = true;
  if (player.index >= 0) list.value?.scrollTo(player.index, 'center');
}
function jump(index: number) {
  if (player.index === index) { void player.toggle(); return; }
  if (!player.queue[index]) return;
  follow = true;
  player.index = index;
  void player.loadCurrent();
}
watch(list, (view, _, cleanup) => {
  if (!view) return;
  follow = true;
  const observer = new ResizeObserver(() => { if (follow) locate(); });
  observer.observe(view.$el);
  cleanup(() => observer.disconnect());
}, { flush: 'post' });
watch(() => player.index, () => { if (follow) locate(); }, { flush: 'post' });
</script>

<style scoped lang="scss">
.side-queue {
  display: flex;
  flex-direction: column;
  height: 100%;
  overflow: hidden;
  color: var(--fg);
  font-size: calc(13px * var(--text-scale, 1));
}
header {
  display: flex;
  align-items: center;
  gap: 4px;
  padding: 14px 12px 12px 18px;
  h2 { margin: 0 auto 0 0; font: 700 1.48em/1.2 var(--font-creative); letter-spacing: -.04em; }
}
.counter, .queue-time {
  font-variant-numeric: tabular-nums;
  white-space: nowrap;
  color: var(--fg-dim);
  font-size: .84em;
}
.counter { padding-right: 6px; }
.queue-playing {
  display: flex;
  gap: 12px;
  align-items: center;
  padding: 10px;
  margin: 0 10px 10px;
  background: color-mix(in srgb, var(--fg) 6%, transparent);
  border-radius: calc(var(--radius) + 3px);
  .cover {
    position: relative;
    width: clamp(50px, 9vh, 80px);
    aspect-ratio: 1;
    padding: 0;
    border: 0;
    cursor: pointer;
    .expand { position: absolute; opacity: 0; color: white; }
    &:is(:hover,:focus-visible) { img { filter: brightness(.58); } .expand { opacity: 1; } }
  }
  .icon-btn { flex: none; }
  strong { font-size: 1.1em; }
  small { color: var(--accent-ink); font-size: .81em; font-weight: 590; }
}
.queue-copy {
  display: grid;
  min-width: 0;
  flex: 1;
  gap: 3px;
  line-height: 1.25;
  span { color: var(--fg-dim); font-size: .89em; }
  strong { font-weight: 620; letter-spacing: -.014em; }
}
.side-queue .queue-scroll {
  min-height: 0;
  flex: 1;
  padding: 0 8px;
  overscroll-behavior: contain;
  scrollbar-width: thin;
  border-top: 1px solid var(--line);
}
.queue-song {
  display: flex;
  align-items: center;
  height: 54px;
  padding: 0 5px 0 8px;
  border-radius: var(--radius);
  &:is(:hover,:focus-within) { background: var(--hover); }
  &.current { color: var(--accent-ink); background: var(--accent-wash); }
  &.played:not(:hover) strong { color: var(--fg-dim); }
  .icon-btn { flex: none; }
}
.queue-start {
  display: flex;
  align-items: center;
  flex: 1;
  min-width: 0;
  color: inherit;
  gap: 10px;
  padding: 0 6px 0 0;
  height: 100%;
  background: none;
  border: 0;
  text-align: left;
  cursor: pointer;
  .cover { width: 37px; height: 37px; position: relative; }
}
.queue-action { display: grid; position: absolute; inset: 0; place-items: center; color: #fff; background: #0008; opacity: 0; }
.current, .queue-start:is(:hover,:focus-visible) { .queue-action { opacity: 1; } }
.queue-placeholder { margin: auto 16px; display: grid; justify-items: center; gap: 9px; text-align: center; color: var(--fg-dim); b { color: var(--fg); } }
</style>
