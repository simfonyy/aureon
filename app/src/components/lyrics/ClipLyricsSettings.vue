<template>
  <fieldset class="clip-lyrics-options">
    <legend>Текст поверх клипа</legend>
    <label class="clip-size">
      <span>Размер</span>
      <output aria-hidden="true">{{ ui.settings.clipLyricsSize }} px</output>
      <input type="range" min="16" max="60" step="1" :value="ui.settings.clipLyricsSize"
        :aria-valuetext="`${ui.settings.clipLyricsSize} пикселей`" :style="{ '--clip-size-fill': sizeFill }"
        @input="ui.set('clipLyricsSize', Number(($event.target as HTMLInputElement).value))" />
    </label>
    <label class="clip-choice">
      <span>Шрифт</span>
      <span class="clip-select">
        <select v-model="font">
          <option value="inherit">Как в тексте песни</option>
          <option value="sans">Без засечек</option>
          <option value="serif">С засечками</option>
          <option value="mono">Моноширинный</option>
        </select>
        <Icon name="chevronDown" :size="13" aria-hidden="true" />
      </span>
    </label>
    <label class="clip-choice">
      <span>Положение</span>
      <span class="clip-select">
        <select v-model="position">
          <option value="top">Сверху</option>
          <option value="middle">Посередине</option>
          <option value="bottom">Снизу</option>
        </select>
        <Icon name="chevronDown" :size="13" aria-hidden="true" />
      </span>
    </label>
  </fieldset>
</template>

<script setup lang="ts">
import { computed } from "vue";
import Icon from "@/components/Icon.vue";
import { useUiStore } from "@/stores/ui";

const ui = useUiStore();
const sizeFill = computed(() => `${((ui.settings.clipLyricsSize - 16) / 44) * 100}%`);
const position = computed({ get: () => ui.settings.clipLyricsPosition, set: value => ui.set("clipLyricsPosition", value) });
const font = computed({ get: () => ui.settings.clipLyricsFont, set: value => ui.set("clipLyricsFont", value) });
</script>

<style scoped>
.clip-lyrics-options {
  display: grid;
  gap: 8px;
  min-width: 0;
  margin: var(--clip-options-margin, 14px 0);
  padding: 10px 12px 12px;
  border: 1px solid var(--clip-control-line, var(--line));
  border-radius: 12px;
}

legend {
  padding: 0 5px;
  font-size: 12px;
  font-weight: 650;
}

.clip-choice,
.clip-size {
  display: grid;
  grid-template-columns: minmax(0, 1fr) minmax(0, 59%);
  align-items: center;
  gap: 6px 10px;
  font-size: 12px;
}

output {
  justify-self: end;
  color: var(--clip-control-dim, var(--fg-dim));
  font-variant-numeric: tabular-nums;
}

.clip-select {
  position: relative;
  color: var(--clip-control-dim, var(--fg-dim));
}

.clip-select :deep(svg) {
  position: absolute;
  inset-inline-end: 9px;
  top: 50%;
  transform: translateY(-50%);
  pointer-events: none;
}

select {
  width: 100%;
  min-height: 32px;
  padding: 4px 27px 4px 9px;
  border: 1px solid var(--clip-control-line, var(--line));
  border-radius: 8px;
  background: var(--clip-control-surface, var(--surface-2));
  color: var(--clip-control-fg, var(--fg));
  font: inherit;
  text-overflow: ellipsis;
  appearance: none;
  cursor: pointer;
}

select:hover {
  border-color: var(--clip-control-dim, var(--fg-dim));
}

input {
  grid-column: 1 / -1;
  width: 100%;
  height: 20px;
  margin: 0;
  appearance: none;
  background: transparent;
  cursor: pointer;
}

input::-webkit-slider-runnable-track {
  height: 3px;
  border-radius: 999px;
  background: linear-gradient(to right, var(--accent) var(--clip-size-fill), var(--clip-slider-track, var(--line)) 0);
}

input::-webkit-slider-thumb {
  width: 12px;
  height: 12px;
  margin-top: -4.5px;
  border: 0;
  border-radius: 50%;
  appearance: none;
  background: var(--clip-control-fg, var(--fg));
}

input::-moz-range-track { height: 3px; border-radius: 999px; background: var(--clip-slider-track, var(--line)); }
input::-moz-range-progress { height: 3px; border-radius: 999px; background: var(--accent); }
input::-moz-range-thumb { width: 12px; height: 12px; border: 0; background: var(--clip-control-fg, var(--fg)); }

input:focus-visible,
select:focus-visible {
  outline: 2px solid var(--accent);
  outline-offset: 2px;
}

</style>
