<template>
  <fieldset class="clip-lyrics-options" aria-label="Текст поверх клипа">
    <legend v-if="compact">Текст поверх клипа<NewBadge feature="clipTypography" /></legend>
    <SettingSlider
      label="Размер"
      :model-value="ui.settings.clipLyricsSize"
      :min="16"
      :max="60"
      :step="1"
      suffix=" px"
      @update:model-value="ui.set('clipLyricsSize', $event)"
    />
    <div class="setting-row clip-choice">
      <div class="setting-copy">
        <b>Шрифт</b>
        <span>{{ fonts[ui.settings.clipLyricsFont] }}</span>
      </div>
      <div class="settings-choice" role="group" aria-label="Шрифт текста поверх клипа">
        <button
          v-for="(label, value) in fonts" :key="value" type="button"
          :class="{ on: ui.settings.clipLyricsFont === value }"
          :aria-pressed="ui.settings.clipLyricsFont === value"
          :aria-label="label" :title="label"
          @click="ui.set('clipLyricsFont', value)"
        >
          <span aria-hidden="true" :class="'sample-' + value">Аа</span>
          <span class="clip-caption">{{ value === 'inherit' ? 'Из текста' : value === 'mono' ? 'Моно' : label }}</span>
        </button>
      </div>
    </div>
    <div class="setting-row clip-choice">
      <div class="setting-copy">
        <b>Положение</b>
        <span>{{ positions[ui.settings.clipLyricsPosition] }}</span>
      </div>
      <div class="settings-choice" role="group" aria-label="Положение текста поверх клипа">
        <button
          v-for="(label, value) in positions" :key="value" type="button"
          :class="{ on: ui.settings.clipLyricsPosition === value }"
          :aria-pressed="ui.settings.clipLyricsPosition === value"
          :aria-label="label" :title="label"
          @click="ui.set('clipLyricsPosition', value)"
        >
          <span aria-hidden="true" class="clip-frame" :class="value"></span>
          <span class="clip-caption">{{ label }}</span>
        </button>
      </div>
    </div>
  </fieldset>
</template>

<script setup lang="ts">
import NewBadge from "@/components/NewBadge.vue";
import SettingSlider from "@/components/settings/SettingSlider.vue";
import { useUiStore } from "@/stores/ui";

defineProps<{ compact?: boolean }>();
const ui = useUiStore();
const fonts = { inherit: "Как в тексте песни", sans: "Без засечек", serif: "С засечками", mono: "Моноширинный" };
const positions = { top: "Сверху", middle: "Посередине", bottom: "Снизу" };
</script>

<style scoped>
.clip-lyrics-options {
  container: clip-options / inline-size;
  min-width: 0;
  margin: 0;
  padding: 0;
  border: 0;
}
legend {
  padding: 0;
  font-size: 13px;
  font-weight: 650;
}
.clip-choice .setting-copy span { display: none; }
.clip-choice .settings-choice {
  display: grid;
  grid-auto-flow: column;
  grid-auto-columns: 1fr;
  width: min(73%, 548px);
}
.clip-lyrics-options .clip-choice .settings-choice button {
  display: flex;
  gap: 7px;
  justify-content: center;
  align-items: center;
  white-space: nowrap;
  min-width: 0;
  padding: 7px 4px;
}
.clip-choice button:focus-visible { outline: 2px solid var(--accent); outline-offset: 2px; }
.clip-choice button:hover:not(.on) { background: color-mix(in srgb, currentColor 7%, transparent); }
.clip-choice [class^="sample-"] { font-size: 17px; font-weight: 580; line-height: 1.15; }
.sample-inherit { font-family: var(--lyrics-font, inherit); }
.sample-sans { font-family: "Segoe UI", sans-serif; }
.sample-serif { font-family: Georgia, serif; }
.sample-mono { font-family: Consolas, monospace; }
.clip-frame {
  width: 21px;
  height: 16px;
  border: 1.4px solid currentColor;
  border-radius: 4px;
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 2px;
}
.clip-frame.top { align-items: start; }
.clip-frame.bottom { align-items: end; }
.clip-frame::before { content: ""; width: 11px; height: 2px; border-radius: 2px; background: currentColor; }
@container clip-options (max-width: 810px) {
  .clip-choice .settings-choice { width: min(52%, 310px); }
  .clip-choice .setting-copy span { display: block; }
  .clip-choice .settings-choice .clip-caption { display: none; }
}
@container clip-options (max-width: 465px) {
  .clip-lyrics-options .clip-choice { display: grid; grid-template-columns: minmax(0, 1fr); gap: 6px; }
  .clip-choice .setting-copy { display: flex; align-items: baseline; justify-content: space-between; gap: 8px; }
  .clip-choice .setting-copy span { text-align: right; }
  .clip-choice .settings-choice { width: 100%; }
}
</style>
