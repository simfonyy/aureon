<template>
  <button v-if="duration > 0" type="button" class="time-toggle" :aria-label="label" :title="label"
    :aria-pressed="remaining" @click.stop="ui.set('playerRemainingTime', !remaining)">
    {{ value }}
  </button>
  <span v-else>0:00</span>
</template>

<script setup lang="ts">
import { computed } from 'vue';
import { formatDuration } from '@/lib/format';
import { useUiStore } from '@/stores/ui';

const props = defineProps<{ duration: number; position: number }>();
const ui = useUiStore();
const remaining = computed(() => ui.settings.playerRemainingTime);
const label = computed(() => remaining.value ? 'Показать длительность трека' : 'Показать оставшееся время');
const value = computed(() => {
  if (!remaining.value) return formatDuration(props.duration * 1000);
  const left = Math.max(0, Math.ceil(props.duration - Math.max(0, props.position)));
  return (left ? '−' : '') + formatDuration(left * 1000);
});
</script>

<style scoped>
.time-toggle {
  padding: 3px 0; margin: -3px 0; display: inline-block;
  font: inherit; color: inherit; line-height: inherit; font-variant-numeric: tabular-nums;
  background: none; border: 0; border-radius: 3px; cursor: pointer; white-space: nowrap;
}
.time-toggle:hover { text-decoration: underline; text-underline-offset: 3px; }
.time-toggle:focus-visible { outline: 2px solid currentColor; outline-offset: 2px; }
</style>
