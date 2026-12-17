<template>
  <nav class="listening-tabs" aria-label="Разделы плеера" data-no-drag>
    <button type="button" :aria-current="!lyrics ? 'page' : undefined" @click="!lyrics || player.openFullscreen()">
      <i v-if="!lyrics" class="listening-indicator" aria-hidden="true" />
      <Icon name="album" :size="17" /><span>Плеер</span>
    </button>
    <button type="button" aria-label="Текст трека" :aria-current="lyrics ? 'page' : undefined" @click="lyrics || player.openLyricsFullscreen()">
      <i v-if="lyrics" class="listening-indicator" aria-hidden="true" />
      <q-spinner v-if="player.lyricsLoading && !lyrics" size="16px" />
      <Icon v-else name="lyrics" :size="17" /><span>Текст</span>
    </button>
    <button type="button" aria-label="Очередь" :aria-pressed="queue" @click="emit('toggleQueue')">
      <Icon name="queue" :size="17" /><span>Очередь</span>
    </button>
  </nav>
</template>

<script setup lang="ts">
import Icon from '@/components/Icon.vue';
import { usePlayerStore } from '@/stores/player';
defineProps<{ lyrics?: boolean; queue: boolean }>();
const emit = defineEmits<{ toggleQueue: [] }>();
const player = usePlayerStore();
</script>
