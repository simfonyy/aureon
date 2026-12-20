<template>
  <span v-if="isNewFeature(feature)" class="release-badge">Новое</span>
</template>

<script setup lang="ts">
import { isNewFeature, type NewFeature } from '@/lib/releaseHighlights';

defineProps<{ feature: NewFeature }>();
</script>

<style scoped>
span.release-badge {
  display: inline-flex;
  align-items: center;
  flex: none;
  vertical-align: .12em;
  margin-inline-start: 7px;
  padding: 3px 7px;
  border-radius: 6px;
  background: color-mix(in srgb, var(--accent) 16%, transparent);
  color: color-mix(in srgb, var(--accent-ink, var(--accent)) 64%, var(--fg));
  font-family: var(--font-creative);
  font-size: clamp(10px, calc(10.5px * var(--text-scale, 1)), 12px);
  font-weight: 670;
  letter-spacing: .01em;
  line-height: 1.1;
  white-space: nowrap;
}
.lyrics-settings .release-badge {
  color: #ffdaec;
  background: #edb6d41a;
}
</style>
