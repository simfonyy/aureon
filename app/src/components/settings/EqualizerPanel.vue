<template>
  <div class="eq-panel">
    <SettingToggle class="eq-power" :model-value="eq.enabled" label="Эквалайзер"
      :description="eq.enabled ? 'Десять полос от 32 Гц до 16 кГц.' : 'Включится при выборе пресета.'"
      @update:model-value="eq.toggle($event)" />
    <div class="eq-head">
      <div class="eq-presets" data-setting="Пресеты" role="group" aria-label="Пресеты">
        <button v-for="preset in eqPresets" :key="preset.id" type="button"
          :aria-pressed="eq.activePreset === preset.id" @click="eq.usePreset(preset.id)">
          {{ preset.label }}
        </button>
      </div>
      <button class="eq-reset" type="button" @click="eq.reset()">
        <Icon name="reset" :size="14" />Сбросить
      </button>
    </div>

    <div class="eq-bands" :class="{ off: !eq.enabled }" data-setting="Полосы частот" role="group" aria-label="Полосы частот">
      <div class="eq-plot" aria-hidden="true">
        <svg :viewBox="'0 0 ' + eq.bands.length * 100 + ' 240'" preserveAspectRatio="none">
          <defs>
            <linearGradient id="eq-fade" x2="0" y2="1">
              <stop offset="0" stop-color="currentColor" stop-opacity=".24" />
              <stop offset="1" stop-color="currentColor" stop-opacity="0" />
            </linearGradient>
          </defs>
          <path :d="curve + ' V240 H0 Z'" fill="url(#eq-fade)" />
          <path :d="curve" fill="none" stroke="currentColor" stroke-width="2" vector-effect="non-scaling-stroke" />
        </svg>
      </div>
      <div v-for="(band, index) in eq.bands" :key="band" class="eq-band">
        <span class="eq-gain">{{ formatGain(eq.gains[index] ?? 0) }}</span>
        <q-slider
          :aria-label="band + ' Гц'" :aria-valuetext="formatGain(eq.gains[index] ?? 0) + ' дБ'"
          :model-value="eq.gains[index] ?? 0" :min="-12" :max="12" :step="0.5"
          vertical reverse dense track-size="2px" thumb-size="15px"
          @update:model-value="eq.setBand(index, Number($event ?? 0))" />
        <span class="eq-freq">{{ formatFreq(band) }}</span>
      </div>
    </div>
    <div class="eq-units" aria-hidden="true"><span>Частота, Гц</span><span>Усиление, дБ</span></div>

    <SettingSlider label="Предусиление" :model-value="eq.preamp" :min="-12" :max="12" :step="0.5" suffix=" дБ"
      @update:model-value="eq.setPreamp($event)" />
    <p v-if="eq.unsupported" class="eq-warning" role="status">
      Эквалайзер недоступен для текущего потока. Попробуй перезапустить трек.
    </p>
  </div>
</template>

<script setup lang="ts">
import { computed } from "vue";
import Icon from "@/components/Icon.vue";
import SettingSlider from "./SettingSlider.vue";
import SettingToggle from "./SettingToggle.vue";
import { eqPresets, useEqualizerStore } from "@/stores/equalizer";

const eq = useEqualizerStore();
const curve = computed(() => {
  const levels = eq.gains.map(gain => (12 - gain) * 10);
  let path = `M0 ${levels[0]} H50`;
  for (let i = 1; i < levels.length; i++) {
    const x = i * 100;
    path += ` C${x} ${levels[i-1]} ${x} ${levels[i]} ${x+50} ${levels[i]}`;
  }
  return path + ` H${levels.length * 100}`;
});

function formatFreq(value: number): string {
  return value >= 1000 ? `${value / 1000}k` : `${value}`;
}

function formatGain(value: number): string {
  const rounded = Math.round(value * 10) / 10;
  return `${rounded > 0 ? "+" : ""}${rounded}`;
}
</script>
