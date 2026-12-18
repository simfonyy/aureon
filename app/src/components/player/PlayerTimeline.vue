<template>
  <div class="player-progress">
    <div class="faint t-11 player-time">
      {{ formatDuration(seekValue * 1000) }}
    </div>
    <div v-seek-preview="player.duration" class="player-timeline">
      <div v-if="showSpectrum" class="player-spectrum" aria-hidden="true">
        <canvas ref="vizCanvas" class="player-visualizer" />
      </div>
      <PlaybackSlider :playing="player.isPlaying && scrubbing === null"
        class="col"
        track-size="var(--player-progress-thickness, 4px)"
        :disable="!player.duration"
        aria-label="Позиция воспроизведения"
        :model-value="seekValue"
        :min="0"
        :max="Math.max(player.duration, 1)"
        :step="0.1"
        dense
        color="primary"
        @update:model-value="onSeekInput"
        @change="onSeekCommit"
      />
    </div>
    <div class="faint t-11 player-time">
      <DurationToggle :position="seekValue" :duration="player.duration" />
    </div>
  </div>
</template>

<script setup lang="ts">
import PlaybackSlider from "@/components/player/PlaybackSlider.vue";
import DurationToggle from "@/components/player/DurationToggle.vue";
import { computed, ref, watch } from 'vue';
import { useVisualizer } from "@/composables/useVisualizer";
import { formatDuration } from "@/lib/format";
import { vSeekPreview } from "@/components/player/seekPreview";
import { usePlayerStore } from "@/stores/player/index";
import { useUiStore } from "@/stores/ui/index";

const props = defineProps<{ strip?: boolean }>();
const player = usePlayerStore();
const ui = useUiStore();
const vizCanvas = ref<HTMLCanvasElement | null>(null);
const showSpectrum = computed(() =>
  Boolean(player.current && ui.settings.playerVisualizer && ui.motionEnabled && !ui.settings.playerEditMode && !player.fullscreen && !player.showLyrics),
);

const scrubbing = ref<number | null>(null);
const seekValue = computed<number>((previous) => {
  if (previous !== undefined && (player.fullscreen || player.showLyrics)) return previous;
  return scrubbing.value ?? player.progress;
});

useVisualizer(vizCanvas, () => showSpectrum.value, props.strip ? {
  bars: 80,
  mode: "signal",
  progress: () => player.duration > 0 ? seekValue.value / player.duration : 0,
} : { bars: 52, mode: "trace" });

function onSeekInput(value: number | null) {
  scrubbing.value = Number(value ?? 0);
}

function onSeekCommit(value: number | null) {
  const target = Number(value ?? 0);
  scrubbing.value = null;
  player.seek(target);
}

watch(() => player.current?.id, () => { scrubbing.value = null; });
</script>
