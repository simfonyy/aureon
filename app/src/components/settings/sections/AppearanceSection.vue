<template>
  <section id="settings-theme" class="settings-group">
    <BackgroundPreview v-if="phoneLayout" :palette="null" :accent="accent" :live="false" />
    <div class="accent-picker">
      <h3 class="setting-heading">Цвет выделения</h3>
      <div class="settings-accent-row" role="group" aria-label="Цвет выделения"
        @pointerleave="inspect(null)" @focusout="inspect(null)">
        <button v-for="color in accents" :key="color.value" class="settings-accent" type="button"
          :class="{ on: selected === color.value }" :title="color.label"
          :aria-label="color.label" :aria-pressed="selected === color.value"
          :style="{ backgroundColor: color.value, color: isLightColor(color.value) ? '#101015' : '#fff' }"
          @pointerenter="inspect(color.value)" @focus="inspect(color.value)"
          @click="setAccent(color.value)">
          <Icon v-if="selected === color.value" name="check" :size="15" :width="2.6" />
        </button>
        <ColorField label="Свой" :value="ui.settings.accent" @pointerenter="inspect(null)" @change="setAccent" />
      </div>
    </div>
    <div v-if="tones.length" class="from-art">
      <div class="setting-copy">
        <b>Из обложки</b>
        <span>Выбранный оттенок останется и после смены трека.</span>
      </div>
      <div class="art-tones" role="group" aria-label="Оттенки текущей обложки" @pointerleave="inspect(null)" @focusout="inspect(null)">
        <button v-for="color in tones" :key="color" type="button" :aria-pressed="selected === color"
          :style="{ '--art-tone': color }" @pointerenter="inspect(color)" @focus="inspect(color)" @click="setAccent(color)">
          <i aria-hidden="true" />
          <span>{{ color.toUpperCase() }}</span>
          <Icon v-if="selected === color" name="check" :size="13" />
        </button>
      </div>
    </div>
    <div v-if="ui.settings.theme === 'custom'" class="palette-custom">
      <h3 class="setting-heading">Своя палитра</h3>
      <div class="custom-palette-grid">
        <ColorField v-for="field in customFields" :key="field.key" :label="field.label"
          :value="ui.settings[field.key]" @change="ui.set(field.key, $event)" />
      </div>
    </div>
    <div v-else-if="phoneLayout || ui.settings.backgroundMode === 'beauty'" class="setting-row">
      <div class="setting-copy"><b>Своя палитра</b><span>Фон, панели и текст</span></div>
      <button type="button" class="settings-reset-button" @click="ui.useCustomTheme()">Настроить</button>
    </div>
  </section>
</template>

<script setup lang="ts">
import { computed, ref } from "vue";
import { useCoverPalette } from "@/composables/useCoverPalette";
import { usePlayerStore } from "@/stores/player";
import { phoneLayout } from "@/lib/phoneLayout";
import { isLightColor } from "@/stores/ui/themes";
import { defaultInterfaceSettings } from "@/stores/ui/defaults";
import { accentColors, useUiStore } from "@/stores/ui";
import BackgroundPreview from "@/components/background/BackgroundPreview.vue";
import ColorField from "@/components/settings/ColorField.vue";
import Icon from "@/components/Icon.vue";

const emit = defineEmits<{ preview: [value: string | null] }>();
const ui = useUiStore();
const player = usePlayerStore();
const { palette } = useCoverPalette(() => player.current?.cover_url);
const tones = computed(() => {
  const p = palette.value;
  return p ? [...new Set([p.accent, p.dominant, p.muted, p.light, p.dark])].slice(0, 3) : [];
});
const hovered = ref<string | null>(null);
const accent = computed(() => hovered.value || ui.settings.accent);
const selected = computed(() => ui.settings.accent.toLowerCase());
const accents = [{ label: "Aureon", value: defaultInterfaceSettings.accent }, ...accentColors];
const customFields = [
  { label: "Фон", key: "customBackground" },
  { label: "Панели", key: "customSurface" },
  { label: "Активные панели", key: "customSurface2" },
  { label: "Текст", key: "customText" },
] as const;

function inspect(value: string | null) {
  hovered.value = value;
  emit("preview", value);
}

function setAccent(value: string) {
  inspect(null);
  ui.set("accent", value);
}
</script>

<style scoped lang="scss">
.accent-picker, .palette-custom {
  display: flex;
  flex-direction: column;
  gap: 10px;
  margin-block: 24px 14px;
}
.accent-picker {
  flex-direction: row;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  border-top: 1px solid var(--line);
  padding-top: 22px;
  .setting-heading { margin: 0; }
}
.from-art, .art-tones, .art-tones button {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 8px;
}
.from-art {
  justify-content: space-between;
  row-gap: 12px;
  padding: 14px 0 18px;
}
.art-tones button {
  min-width: 116px;
  padding: 6px 12px 6px 7px;
  font-size: 12px;
  font-variant-numeric: tabular-nums;
  background: var(--pref-tint);
  color: var(--fg);
  cursor: pointer;
  border-radius: calc(var(--pref-corner) * .85);
  border: 1px solid transparent;
  transition: background-color .16s ease, border-color .16s ease;
  &:hover { background: var(--hover); }
  &[aria-pressed=true] { border-color: var(--pref-accent); }
  i {
    width: 23px;
    height: 23px;
    border-radius: 50%;
    background: var(--art-tone);
    box-shadow: inset 0 0 0 1px var(--line);
  }
}
.palette-custom { margin-top: 12px; }
.custom-palette-grid {
  grid-template-columns: repeat(2, minmax(0, 1fr));
  .color-field { flex-wrap: wrap; }
}
.settings-accent-row { padding-inline: 3px; gap: 13px; }
.settings-accent { width: 27px; height: 27px; padding: 0; }
.settings-accent.on { box-shadow: 0 0 0 3px var(--bg), 0 0 0 4.5px var(--accent); }
@container settings-body (max-width: 490px) {
  .custom-palette-grid { grid-template-columns: minmax(0, 1fr); }
  .settings-accent-row { gap: 11px; }
}
</style>
