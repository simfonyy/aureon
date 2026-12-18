<template>
  <button type="button" class="recent-play" :style="style" :disabled="loading || disabled">
    <span class="recent-art">
      <CoverThumb v-if="cover" :src="cover" />
      <Icon v-else :name="fallback" :size="23" />
      <i v-if="progress > 0" :style="{ transform: 'scaleX(' + Math.min(1, progress) + ')' }" />
    </span>
    <span class="recent-copy">
      <strong :title="title">{{ title }}</strong>
      <small :title="subtitle">{{ subtitle }}</small>
    </span>
    <span class="recent-action">
      <q-spinner v-if="loading" size="15px" />
      <Icon v-else name="play" :size="15" />
    </span>
  </button>
</template>

<script setup lang="ts">
import CoverThumb from '@/components/CoverThumb.vue';
import Icon from '@/components/Icon.vue';
import { useCoverPalette } from '@/composables/useCoverPalette';

const props = defineProps<{
  title: string;
  subtitle: string;
  cover?: string | null;
  fallback: 'album' | 'queue' | 'wave';
  progress: number;
  disabled: boolean;
  loading: boolean;
}>();
const { style } = useCoverPalette(() => props.cover);
</script>

<style scoped>
.recent-play {
  position: relative; display: grid; grid-template-columns: auto minmax(0,1fr) auto;
  text-align: left; font: inherit; cursor: pointer; align-items: center; gap: 12px;
  min-width: 0; padding: 0 6px 0 0; border: 0; border-radius: var(--radius,12px);
  color: var(--fg); background: transparent;
}
.recent-play:is(:hover,:focus-visible) { background: color-mix(in srgb, var(--cover-accent, var(--fg)) 10%, transparent); }
.recent-play:focus-visible { outline: 2px solid var(--accent); outline-offset: 2px; }
.recent-play:disabled { opacity: .6; cursor: default; }
.recent-art {
  position: relative; display: grid; place-items: center; width: clamp(48px,5.2cqw,68px); aspect-ratio: 1;
  border-radius: 8px; overflow: hidden; background: var(--surface-2);
}
.recent-art img { width: 100%; height: 100%; object-fit: cover; }
.recent-art i { position: absolute; inset: auto 0 0; height: 3px; background: white; box-shadow: 0 0 6px #000b; transform-origin: left; }
.recent-copy { min-width: 0; display: grid; gap: 4px; }
.recent-copy > * { white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.recent-copy strong { font-size: calc(15px * var(--text-scale,1)); font-weight: 640; letter-spacing: -.023em; }
.recent-copy small { font-size: calc(12.5px * var(--text-scale,1)); color: var(--fg-dim); }
.recent-action { display: grid; place-items: center; width: 30px; height: 30px; border-radius: 50%; color: var(--fg-dim); }
.recent-play:is(:hover,:focus-visible) .recent-action { background: var(--fg); color: var(--bg); }
@media (prefers-reduced-motion:no-preference) {
  .recent-action { transition: background-color 160ms, color 160ms, transform 180ms ease-out; }
  .recent-art img { transition: transform 320ms cubic-bezier(.2,.7,.2,1); }
  .recent-play:hover img { transform: scale(1.075); }
  .recent-play:active .recent-action { transform: scale(.9); }
}
@container home-content (max-width: 940px) {
  .recent-play { gap: 9px; padding: 0; }
  .recent-art { width: 44px; }
  .recent-copy strong { font-size: 13px; }
  .recent-copy small { font-size: 11px; }
}
@container home-content (max-width: 659px) {
  .recent-play { grid-template-columns: auto minmax(0,1fr); }
  .recent-action { display: none; }
}
</style>
