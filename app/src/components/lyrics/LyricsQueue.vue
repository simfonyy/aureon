<template>
  <aside class="lyrics-queue" aria-label="Очередь воспроизведения">
    <header>
      <h2>Очередь</h2>
      <span>{{ player.queue.length }}</span>
      <QueuePlaylistButton />
      <button type="button" class="icon-btn round" aria-label="Скрыть очередь" @click="emit('close')"><Icon name="close" :size="16" /></button>
    </header>
    <q-virtual-scroll v-if="player.queue.length" ref="list" class="lyrics-queue-scroll"
      :style="{ '--queue-digits': Math.max(2, String(player.queue.length).length) + 'ch' }"
      :items="player.queue" :virtual-scroll-item-size="60" :virtual-scroll-slice-size="16">
      <template #default="{ item: track, index }">
        <div :key="index + ':' + track.id" class="lyrics-queue-row" :class="{ current: index === player.index }">
          <button type="button" class="lyrics-queue-select" :aria-label="`Включить ${track.title}`"
            :aria-current="index === player.index ? 'true' : undefined" @click="play(index)">
            <span class="lyrics-queue-number">{{ index + 1 }}</span>
            <CoverThumb v-if="track.cover_url" :src="track.cover_url" />
            <span v-else class="lyrics-queue-placeholder"><Icon name="note" :size="20" /></span>
            <span class="lyrics-queue-meta">
              <b :title="track.title">{{ track.title }}</b>
              <small :title="artistNames(track.artists)">{{ artistNames(track.artists) }}</small>
            </span>
            <span class="lyrics-queue-time">{{ formatDuration(track.duration_ms) }}</span>
          </button>
          <span v-if="index === player.index" class="lyrics-queue-meter" :class="{ playing: player.isPlaying }" aria-hidden="true"><i /><i /><i /><i /></span>
          <button v-else type="button" class="icon-btn round" :aria-label="`Меню трека ${track.title}`">
            <Icon name="more" :size="17" /><TrackMenu :track="track" />
          </button>
        </div>
      </template>
    </q-virtual-scroll>
    <p v-else class="lyrics-queue-empty">Очередь пуста</p>
  </aside>
</template>

<script setup lang="ts">
import { ref, watch } from 'vue';
import type { QVirtualScroll } from 'quasar';
import CoverThumb from '@/components/CoverThumb.vue';
import Icon from '@/components/Icon.vue';
import TrackMenu from '@/components/TrackMenu.vue';
import QueuePlaylistButton from '@/components/QueuePlaylistButton.vue';
import { artistNames, formatDuration } from '@/lib/format';
import { usePlayerStore } from '@/stores/player/index';
const emit = defineEmits<{ close: [] }>();
const player = usePlayerStore();
const list = ref<QVirtualScroll>();
watch(list, (view, _, cleanup) => {
  if (!view) return;
  const observer = new ResizeObserver(() => {
    if (player.index >= 0) view.scrollTo(player.index, 'center');
  });
  observer.observe(view.$el);
  cleanup(() => observer.disconnect());
}, { flush: 'post' });
watch(() => player.index, index => {
  if (index >= 0) list.value?.scrollTo(index, 'center');
}, { flush: 'post' });

function play(index: number) {
  if (!player.queue[index]) return;
  if (index === player.index) { void player.toggle(); return; }
  player.index = index;
  void player.loadCurrent();
}
</script>
