<template>
  <fieldset class="clip-lyrics-options">
    <legend>Текст поверх клипа</legend>
    <label>
      <span>Размер</span>
      <input type="range" min="16" max="60" step="1" :value="ui.settings.clipLyricsSize"
        :aria-valuetext="`${ui.settings.clipLyricsSize} пикселей`"
        @input="ui.set('clipLyricsSize', Number(($event.target as HTMLInputElement).value))" />
      <output aria-hidden="true">{{ ui.settings.clipLyricsSize }} px</output>
    </label>
    <label>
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
    <label>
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
const position = computed({ get: () => ui.settings.clipLyricsPosition, set: value => ui.set("clipLyricsPosition", value) });
const font = computed({ get: () => ui.settings.clipLyricsFont, set: value => ui.set("clipLyricsFont", value) });
</script>

<style scoped>
.clip-lyrics-options {
  display: grid;
  gap: 8px;
  min-width: 0;
  margin: 10px 0 12px;
  padding: 5px 0 7px;
  border: 0;
}

legend {
  padding: 0;
  font-size: 13px;
  font-weight: 650;
}

label {
  display: flex;
  align-items: center;
  gap: 8px;
  min-height: 28px;
  font-size: 12px;
}

input,
.clip-select {
  margin-inline-start: auto;
}

.clip-select {
  position: relative;
  width: min(156px, 59%);
  color: var(--clip-control-dim, var(--fg-dim));
}

.clip-select :deep(svg) {
  position: absolute;
  inset-inline-end: 8px;
  top: 50%;
  transform: translateY(-50%);
  pointer-events: none;
}

select {
  box-sizing: border-box;
  min-width: 0;
  max-width: 100%;
  width: 100%;
  min-height: 28px;
  padding: 3px 24px 3px 8px;
  border: 1px solid var(--clip-control-line, var(--line));
  border-radius: 7px;
  background: var(--clip-control-surface, var(--surface-2));
  color: var(--clip-control-fg, var(--fg));
  font: inherit;
  text-overflow: ellipsis;
  appearance: none;
  cursor: pointer;
}

input {
  width: min(116px, 43%);
  min-width: 0;
  accent-color: var(--accent);
  cursor: pointer;
}

output {
  min-width: 4ch;
  color: var(--clip-control-dim, var(--fg-dim));
  font-variant-numeric: tabular-nums;
  text-align: right;
}

input:focus-visible,
select:focus-visible {
  outline: 2px solid var(--accent);
  outline-offset: 2px;
}
</style>
