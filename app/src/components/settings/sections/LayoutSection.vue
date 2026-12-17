<template>
  <section id="settings-layout" class="settings-group">
    <div v-if="!phoneLayout" class="wave-designer" :class="{ active: ui.settings.homeWavePinned }">
      <div v-if="ui.settings.homeWavePinned" class="wave-preview"
        @pointerenter="preview = true" @pointerleave="preview = false">
        <WaveArtwork :animated="ui.settings.animations && preview" :playing="player.isPlaying"
          :suspended="player.fullscreen || player.showLyrics" :track="trackKey" :palette="colors" />
      </div>
      <div class="wave-options">
        <SettingToggle label="Моя волна на главной" description="Закрепить станцию над новыми релизами."
          :model-value="ui.settings.homeWavePinned" @update:model-value="ui.set('homeWavePinned', $event)" />
        <SettingToggle v-if="ui.settings.homeWavePinned" label="Цвета обложки"
          description="Подбирать оттенки сферы по обложке трека. Ручной выбор цвета отключит подбор."
          :model-value="ui.settings.waveCoverColors" @update:model-value="ui.set('waveCoverColors', $event)" />
        <div v-if="ui.settings.homeWavePinned" class="wave-swatches" role="group" aria-label="Свои цвета" data-setting="Свои цвета">
          <ColorField v-for="field in waveColors" :key="field.key" :label="field.label"
            :value="ui.settings[field.key]" @change="setWaveColor(field.key, $event)" />
        </div>
      </div>
    </div>

    <div class="settings-subgroup">
      <div class="settings-subgroup-head"><h3>Размеры и отступы</h3></div>
      <SettingSlider
        v-for="item in sliders"
        :key="item.key"
        :label="item.label"
        :description="item.description"
        :model-value="ui.settings[item.key]"
        :min="item.min"
        :max="item.max"
        :step="item.step"
        :suffix="item.suffix"
        @update:model-value="ui.set(item.key, $event)"
      />
    </div>

    <div class="settings-subgroup">
      <div class="settings-subgroup-head"><h3>Списки и обложки</h3></div>
      <div class="setting-row">
        <div class="setting-copy">
          <b>Плотность списков</b><span>Высота строк с треками.</span>
        </div>
        <div class="settings-choice">
          <button
            v-for="option in densities"
            :key="option.value"
            :class="{ on: ui.settings.density === option.value }"
            @click="ui.set('density', option.value)"
          >
            {{ option.label }}
          </button>
        </div>
      </div>

      <div class="setting-row">
        <div class="setting-copy">
          <b>Форма обложек</b><span>Отдельно от общего скругления интерфейса.</span>
        </div>
        <div class="settings-choice">
          <button
            v-for="option in coverStyles"
            :key="option.value"
            :class="{ on: ui.settings.coverStyle === option.value }"
            @click="ui.set('coverStyle', option.value)"
          >
            {{ option.label }}
          </button>
        </div>
      </div>
      <SettingToggle
        :model-value="ui.settings.showPlaylistCovers"
        label="Обложки плейлистов в боковой панели"
        description="Рядом с названием каждого плейлиста показывается его миниатюра."
        @update:model-value="ui.set('showPlaylistCovers', $event)"
      />
    </div>
    <div class="settings-subgroup">
      <div class="settings-subgroup-head"><h3>Движение</h3></div>
      <SettingToggle
        :model-value="ui.settings.animations"
        label="Анимации интерфейса"
        description="Плавное появление меню и переходы между страницами."
        @update:model-value="ui.set('animations', $event)"
      />
    </div>
  </section>
</template>

<script setup lang="ts">
import { useWavePalette } from "@/components/home/useWavePalette";
import { usePlayerStore } from "@/stores/player";
import { ref } from "vue";
import { phoneLayout } from "@/lib/phoneLayout";
import SettingToggle from "../SettingToggle.vue";
import SettingSlider from "@/components/settings/SettingSlider.vue";
import type { CoverStyle, Density } from "@/stores/ui/index";
import { useUiStore } from "@/stores/ui/index";

import WaveArtwork from '@/components/home/WaveArtwork.vue';
import ColorField from '../ColorField.vue';

const waveColors = [
  { key: 'waveEdgeColor', label: 'Край' },
  { key: 'waveFoldColor', label: 'Складки' },
  { key: 'waveCoreColor', label: 'Центр' },
] as const;
const ui = useUiStore();
const player = usePlayerStore();
const { colors, trackKey } = useWavePalette();
const preview = ref(false);

function setWaveColor(key: typeof waveColors[number]['key'], value: string) {
  ui.set('waveCoverColors', false);
  ui.set(key, value);
}

type SliderKey =
  | "textScale"
  | "radius"
  | "pagePadding"
  | "cardSize"
  | "sidebarWidth"
  | "searchWidth";

const sliders: Array<{
  key: SliderKey;
  label: string;
  description: string;
  min: number;
  max: number;
  step: number;
  suffix: string;
}> = [
  {
    key: "textScale",
    label: "Масштаб текста",
    description: "Текст в навигации, меню, плеере и на страницах.",
    min: 85,
    max: 125,
    step: 1,
    suffix: "%",
  },
  {
    key: "radius",
    label: "Скругление",
    description: "Карточки, меню, кнопки, поля и переключатели.",
    min: 0,
    max: 24,
    step: 1,
    suffix: " px",
  },
  {
    key: "pagePadding",
    label: "Отступы страниц",
    description: "Расстояние между содержимым и краями окна.",
    min: 16,
    max: 64,
    step: 2,
    suffix: " px",
  },
  {
    key: "cardSize",
    label: "Размер карточек",
    description: "Обложки на главной странице и в подборках.",
    min: 120,
    max: 210,
    step: 2,
    suffix: " px",
  },
  {
    key: "sidebarWidth",
    label: "Ширина боковой панели",
    description: "Навигация и список плейлистов.",
    min: 200,
    max: 320,
    step: 2,
    suffix: " px",
  },
  {
    key: "searchWidth",
    label: "Ширина поиска",
    description: "Поисковая строка в верхней панели.",
    min: 240,
    max: 540,
    step: 10,
    suffix: " px",
  },
];

const densities: Array<{ value: Density; label: string }> = [
  { value: "compact", label: "Плотно" },
  { value: "comfortable", label: "Обычно" },
  { value: "spacious", label: "Свободно" },
];

const coverStyles: Array<{ value: CoverStyle; label: string }> = [
  { value: "square", label: "Строго" },
  { value: "soft", label: "Мягко" },
  { value: "rounded", label: "Круглее" },
];
</script>

<style scoped lang="scss">
.wave-designer.active {
  display: grid;
  grid-template-columns: minmax(0, 1fr) clamp(160px, 28cqi, 232px);
  column-gap: clamp(16px, 3cqi, 26px);
}
.wave-preview {
  grid-area: 1 / 2;
  position: relative;
  min-height: 184px;
  border-radius: calc(var(--pref-corner) * 1.35);
  background: var(--surface);
  overflow: hidden;
}
.wave-options {
  min-width: 0;
  :deep(.setting-row:first-child) { padding-top: 2px; }
}
.wave-swatches {
  display: flex;
  gap: 8px;
  flex-wrap: wrap;
  :deep(.color-field) { flex: 1 1 145px; }
}
@container settings-body (max-width: 570px) {
  .wave-designer.active { grid-template-columns: minmax(0, 1fr); row-gap: 16px; }
  .wave-preview { grid-area: 1 / 1; min-height: 148px; }
}
</style>
