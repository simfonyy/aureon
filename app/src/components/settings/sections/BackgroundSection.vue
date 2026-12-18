<template>
  <section class="settings-group background-settings">
    <EconomyNotice v-if="live">Живой фон приостановлен. Выбранный рисунок сохранится.</EconomyNotice>
    <div v-if="!live || !ui.settings.economyMode" class="palette-studio">
      <div class="studio-options">
        <h3 class="setting-heading">{{ live ? 'Рисунок' : 'Цвет фона' }}</h3>
        <BackgroundPresets @preview="palette = $event" />
      </div>
      <BackgroundPreview :palette="palette" :accent="accent || ui.settings.accent" :live="live" />
    </div>
    <AppearanceSection @preview="accent = $event" />
    <div v-if="live && !ui.settings.economyMode" class="settings-subgroup">
      <div class="settings-subgroup-head"><h3>Отражения и движение</h3></div>
      <div class="setting-row">
        <ColorField label="Цвет отражений" :value="ui.settings.metalAccent" @change="ui.set('metalAccent', $event)" />
        <div class="background-seed">
          <label>Номер рисунка
            <input type="number" min="0" max="99999" :value="ui.settings.metalSeed"
              @change="seed(($event.target as HTMLInputElement).value)" />
          </label>
          <button class="settings-reset-button" type="button" @click="randomize">Другой рисунок</button>
        </div>
      </div>
      <SettingSlider v-for="item in sliders" :key="item.key" :label="item.label"
        :model-value="ui.settings[item.key]" :min="item.min" :max="item.max" :step="item.key === 'metalSpeed' ? 1 : 5" suffix="%"
        @update:model-value="ui.set(item.key, $event)" />
      <SettingToggle label="Реакция на курсор" description="Фон немного смещается за курсором."
        :model-value="ui.settings.liquidParallax" @update:model-value="ui.set('liquidParallax', $event)" />
      <SettingToggle label="Движение фона" description="Работает, когда анимации включены в приложении и системе."
        :model-value="ui.settings.liquidMotion" @update:model-value="ui.set('liquidMotion', $event)" />
      <SettingToggle
        :model-value="ui.settings.glass"
        label="Размытие панелей"
        description="Размывать фон за полупрозрачными панелями."
        @update:model-value="ui.set('glass', $event)"
      />
      <SettingSlider
        v-if="ui.settings.glass"
        label="Сила размытия"
        :model-value="ui.settings.glassBlur"
        :min="0"
        :max="40"
        :step="2"
        suffix=" px"
        @update:model-value="ui.set('glassBlur', $event)"
      />
    </div>
    <p v-if="bg.error" role="alert" class="setup-error">{{ bg.error }}</p>
  </section>
</template>

<script setup lang="ts">
import { computed, ref, watch } from "vue";
import { useBackgroundStore } from "@/stores/background";
import { useUiStore } from "@/stores/ui";
import type { Palette } from "@/stores/ui/themes";
import EconomyNotice from "../EconomyNotice.vue";
import AppearanceSection from "./AppearanceSection.vue";
import BackgroundPreview from "@/components/background/BackgroundPreview.vue";
import BackgroundPresets from "@/components/background/BackgroundPresets.vue";
import SettingSlider from "../SettingSlider.vue";
import SettingToggle from "../SettingToggle.vue";
import ColorField from "../ColorField.vue";

const bg = useBackgroundStore();
const ui = useUiStore();
const live = computed(() => bg.mode === "beauty");
const palette = ref<Palette | null>(null);
const accent = ref<string | null>(null);
const sliders = [
  { key: "metalContrast", label: "Контраст", min: 50, max: 220 },
  { key: "metalSpeed", label: "Скорость движения", min: 5, max: 100 },
  { key: "metalDepth", label: "Глубина", min: 20, max: 250 },
  { key: "liquidIntensity", label: "Яркость отражений", min: 15, max: 100 },
  { key: "metalGrain", label: "Зернистость", min: 0, max: 100 },
] as const;

watch(live, () => { palette.value = null; });

function seed(raw: string) {
  const n = Number(raw);
  ui.set("metalSeed", Number.isFinite(n) ? Math.round(Math.max(0, Math.min(99999, n))) : 42);
}

function randomize() {
  ui.set("metalSeed", crypto.getRandomValues(new Uint32Array(1))[0] % 100000);
}
</script>

<style scoped lang="scss">
.palette-studio {
  display: grid;
  grid-template-columns: minmax(0, 1.9fr) minmax(208px, 1fr);
  align-items: stretch;
  gap: clamp(20px, 4cqi, 36px);
}
.studio-options {
  min-width: 0;
  .setting-heading { margin: 2px 0 15px; }
}
.background-settings .background-seed {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 12px;
  margin: 0;
  label { display: flex; align-items: center; gap: 10px; font-size: 13px; flex-wrap: wrap; }
}
@container settings-body (max-width: 679px) {
  .palette-studio { grid-template-columns: minmax(0, 1fr); gap: 18px; }
  .studio-options { order: 1; }
}
</style>
