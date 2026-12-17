<template>
  <q-slider
    class="playback-slider"
    :class="{ 'seek-gliding': playing && gliding }"
    :model-value="modelValue"
    :max="max"
    :label-value="formatDuration(modelValue * 1000)"
    :style="{ '--seek-ratio': ratio, '--buffer-paint': bufferPaint }"
    @update:model-value="emit('update:modelValue', $event)"
    @change="emit('change', $event)"
  />
</template>

<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue';
import { audio, playbackEvents } from '@/lib/audio';
import { bufferedTrackPaint } from '@/lib/bufferedTrack';
import { formatDuration } from '@/lib/format';

const props = defineProps<{ modelValue: number; max: number; playing: boolean }>();
const emit = defineEmits<{
  'update:modelValue': [value: number | null];
  change: [value: number | null];
}>();

const ratio = computed(() => props.max > 0 ? Math.min(1, Math.max(0, props.modelValue / props.max)) : 0);
const gliding = ref(false);
const bufferPaint = ref('none');
const bufferEvents = ['progress', 'loadedmetadata', 'emptied', 'playing', 'seeked'] as const;

function syncBuffer() {
  bufferPaint.value = audio.readyState && audio.buffered ? bufferedTrackPaint(audio.buffered, props.max) : 'none';
}

onMounted(() => {
  syncBuffer();
  for (const event of bufferEvents) playbackEvents.addEventListener(event, syncBuffer);
});
onBeforeUnmount(() => {
  for (const event of bufferEvents) playbackEvents.removeEventListener(event, syncBuffer);
});
watch(() => props.max, syncBuffer);

watch(() => props.modelValue, (value, previous) => {
  gliding.value = value > previous && value - previous <= 1;
});
</script>

<style lang="scss">
.playback-slider.q-slider .q-slider__track::before {
  content: "";
  position: absolute;
  inset: 0;
  --buffer-ink: color-mix(in srgb, currentColor 19%, transparent);
  background-image: var(--buffer-paint, none);
  pointer-events: none;
  border-radius: inherit;
}

@supports (width: 1cqw) {
  .playback-slider.q-slider {
    container-type: inline-size;

    .q-slider__selection,
    .q-slider__thumb {
      transition: none;
      will-change: auto;
    }

    .q-slider__selection {
      width: 100% !important;
      transform-origin: left center;
      transform: scaleX(var(--seek-ratio));
    }

    .q-slider__thumb--h-ltr {
      left: 0 !important;
      transform: translate(calc(100cqw * var(--seek-ratio) - 50%), -50%);
    }

    .q-slider__thumb--h-rtl {
      right: 0 !important;
      transform: translate(calc(50% - 100cqw * var(--seek-ratio)), -50%);
    }

    &:dir(rtl) .q-slider__selection {
      transform-origin: right center;
    }
  }

  @media (prefers-reduced-motion: no-preference) {
    html:not(.no-motion) .playback-slider.q-slider--inactive.seek-gliding :is(.q-slider__thumb, .q-slider__selection) {
      transition: transform 245ms linear;
    }
  }
}
</style>
