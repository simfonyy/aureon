<template>
  <details class="lyrics-tool-order">
    <summary>Порядок кнопок</summary>
    <ol>
      <li v-for="(id, index) in order" :key="id">
        <span>{{ lyricsToolLabels[id] }}</span>
        <button type="button" :disabled="index === 0" :aria-label="lyricsToolLabels[id] + ' левее'" @click="move(index, -1)">
          <Icon name="chevronLeft" :size="14" />
        </button>
        <button type="button" :disabled="index === order.length - 1" :aria-label="lyricsToolLabels[id] + ' правее'" @click="move(index, 1)">
          <Icon name="chevronRight" :size="14" />
        </button>
      </li>
    </ol>
  </details>
</template>

<script setup lang="ts">
import { computed } from 'vue';
import Icon from '@/components/Icon.vue';
import { useUiStore } from '@/stores/ui';
import { lyricsToolLabels } from '@/stores/ui/defaults';

const ui = useUiStore();
const order = computed(() => ui.settings.lyricsToolOrder);
function move(index: number, step: -1 | 1) {
  const next = [...order.value];
  const neighbor = index + step;
  if (neighbor < 0 || neighbor >= next.length) return;
  [next[index], next[neighbor]] = [next[neighbor], next[index]];
  ui.set('lyricsToolOrder', next);
}
</script>

<style scoped>
.lyrics-tool-order { margin-block: 8px; }
summary { padding-block: 7px; font-weight: 600; cursor: pointer; }
ol { list-style: none; margin: 2px 0; padding: 0; }
li { display: flex; align-items: center; gap: 4px; padding-block: 3px; }
li span { margin-inline-end: auto; }
button { display: grid; place-items: center; width: 30px; height: 28px; border: 1px solid var(--line); border-radius: 6px; color: inherit; background: transparent; cursor: pointer; }
button:hover:enabled { background: var(--surface-2); }
button:disabled { opacity: .25; cursor: default; }
</style>
