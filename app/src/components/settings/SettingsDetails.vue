<template>
  <details class="pref-fold">
    <summary><span>{{ label }}<NewBadge v-if="feature" :feature="feature" /></span><Icon name="chevronDown" :size="16" /></summary>
    <div class="fold-body"><slot /></div>
  </details>
</template>

<script setup lang="ts">
import NewBadge from "@/components/NewBadge.vue";
import Icon from "@/components/Icon.vue";

import type { NewFeature } from '@/lib/releaseHighlights';

defineProps<{ label: string; feature?: NewFeature }>();
</script>

<style scoped>
.pref-fold {
  border-top: 1px solid var(--line);
  scroll-margin: 8px;
}
summary {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  min-height: 56px;
  font-size: calc(15px * var(--text-scale, 1));
  font-weight: 600;
  letter-spacing: -.02em;
  list-style: none;
  cursor: pointer;
  color: var(--fg);
}
summary::-webkit-details-marker { display: none; }
summary svg { color: var(--pref-muted); transition: transform .16s ease; }
summary:hover svg { color: var(--fg); }
summary:focus-visible { outline: 2px solid var(--accent); }
details[open] summary svg { transform: rotate(-180deg); }
details[open] .fold-body { animation: preferences-in .16s ease-out; padding-bottom: 16px; }
details[open]:has(.fold-body .release-badge) summary :deep(.release-badge) { display: none; }
</style>
