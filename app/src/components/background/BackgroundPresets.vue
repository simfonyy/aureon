<template>
  <div class="preset-grid" role="group" :aria-label="live ? 'Рисунок' : 'Цвет фона'"
    @pointerleave="emit('preview', null)" @focusout="emit('preview', null)">
    <button v-for="item in presets" :key="item.id" type="button" class="preset-button"
      :aria-pressed="item.id === selected" :title="item.label"
      @pointerenter="emit('preview', item.palette)" @focus="emit('preview', item.palette)"
      @click="choose(item.id)">
      <span v-if="item.palette" class="preset-chip" aria-hidden="true"
        :style="{ background: 'linear-gradient(135deg, ' + item.palette.background + ' 50%, ' + item.palette.hover + ' 50%)' }" />
      <span v-else class="preset-chip is-metal" :style="{ '--sample': item.accent }" aria-hidden="true" />
      <span class="preset-label">{{ item.label }}</span>
      <Icon v-if="selected === item.id" name="check" :size="14" :width="2.5" />
    </button>
    <button v-if="!live" class="preset-button" type="button" :aria-pressed="selected === 'custom'"
      @pointerenter="emit('preview', custom)" @focus="emit('preview', custom)" @click="choose('custom')">
      <span class="preset-chip custom" aria-hidden="true"><Icon name="tune" :size="15" /></span>
      <span class="preset-label">Своя</span>
      <Icon v-if="selected === 'custom'" name="check" :size="14" :width="2.5" />
    </button>
  </div>
</template>

<script setup lang="ts">
import { computed } from "vue";
import Icon from "@/components/Icon.vue";
import { useBackgroundStore } from "@/stores/background";
import { useUiStore } from "@/stores/ui";
import { proceduralPresets } from "@/stores/ui/proceduralPresets";
import { themeNames, themePalettes, type Palette } from "@/stores/ui/themes";

const emit = defineEmits<{ preview: [palette: Palette | null] }>();
const bg = useBackgroundStore();
const ui = useUiStore();
const live = computed(() => bg.mode === "beauty");
const selected = computed(() => {
  const s = ui.settings;
  if (!live.value) return s.theme;
  return proceduralPresets.find(p => p.accent === s.metalAccent && p.reflection === s.liquidIntensity &&
    p.contrast === s.metalContrast && p.depth === s.metalDepth && p.speed === s.metalSpeed && p.seed === s.metalSeed)?.name;
});
const custom = computed<Palette>(() => ({
  background: ui.settings.customBackground,
  surface: ui.settings.customSurface,
  surface2: ui.settings.customSurface2,
  hover: ui.settings.customSurface2,
  text: ui.settings.customText,
}));
const presets = computed(() => live.value
  ? proceduralPresets.map(p => ({ id: p.name, label: p.name, accent: p.accent, palette: null }))
  : themeNames.filter(p => p.value !== "matte").map(p => ({
      id: p.value, label: p.label, accent: "", palette: themePalettes[p.value],
    })));

function choose(id: string) {
  emit("preview", null);
  if (selected.value === id) return;
  if (id === "custom") ui.useCustomTheme();
  else bg.selectPreset(id);
}
</script>

<style scoped lang="scss">
.preset-grid {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 7px;
  align-content: start;
}
.preset-button {
  display: flex;
  align-items: center;
  gap: 9px;
  min-width: 0;
  min-height: 48px;
  padding: 8px 10px;
  background: transparent;
  color: var(--fg);
  border: 1px solid var(--line);
  border-radius: var(--pref-corner);
  font-size: calc(13px * var(--text-scale, 1));
  font-weight: 500;
  line-height: 1.25;
  letter-spacing: -.016em;
  text-align: left;
  cursor: pointer;
  transition: background-color .16s ease, border-color .16s ease;
  &:hover { background: var(--pref-tint); border-color: var(--fg-faint); }
  &[aria-pressed=true] {
    background: color-mix(in srgb, var(--accent) 9%, var(--bg));
    border-color: var(--pref-accent);
  }
  > .ic { margin-left: auto; color: var(--pref-accent); }
}
.preset-label { min-width: 0; overflow-wrap: anywhere; }
.preset-chip {
  flex: none;
  width: 24px;
  height: 24px;
  border-radius: 50%;
  box-shadow: inset 0 0 0 1px color-mix(in srgb, var(--fg) 18%, transparent);
  &.is-metal {
    background: linear-gradient(138deg, #06070b 10%, var(--sample) 37%, #fcf8ff 42%, var(--sample) 45%, #0b0a11 62%, var(--sample));
  }
  &.custom { display: grid; place-items: center; color: var(--fg); }
}
@container settings-body (max-width: 770px) {
  .preset-button { gap: 6px; padding-inline: 7px; font-size: calc(12px * var(--text-scale, 1)); }
  .preset-chip { width: 21px; height: 21px; }
}
@container settings-body (max-width: 438px) {
  .preset-grid { grid-template-columns: repeat(2, minmax(0, 1fr)); }
}
</style>
