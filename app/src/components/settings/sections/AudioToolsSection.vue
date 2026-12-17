<template>
  <section id="settings-audio" class="settings-group">
    <div class="settings-subgroup">
      <div class="settings-subgroup-head"><h3>Качество воспроизведения</h3></div>
      <div class="quality-picker" role="group" aria-label="Качество воспроизведения">
        <button v-for="(option, i) in qualities" :key="option.value" type="button"
          :aria-pressed="player.quality === option.value" @click="player.setQuality(option.value)">
          <span class="quality-meter" aria-hidden="true">
            <i v-for="n in 4" :key="n" :class="{ filled: n <= i + 1 }" :style="{ height: (4 + n * 3) + 'px' }" />
          </span>
          <span>{{ option.label }}</span>
          <Icon v-if="player.quality === option.value" name="check" :size="15" :width="2.5" />
        </button>
      </div>
      <p class="quality-note">Доступное качество зависит от трека и подписки.</p>
    </div>

    <div class="settings-subgroup">
      <div class="settings-subgroup-head"><h3>Смена трека</h3></div>
      <SettingToggle
        :model-value="ui.settings.crossfadeEnabled"
        label="Плавные переходы"
        description="Снижать громкость в конце трека и плавно возвращать её в начале следующего."
        @update:model-value="ui.set('crossfadeEnabled', $event)"
      />

      <SettingSlider
        v-if="ui.settings.crossfadeEnabled"
        :model-value="ui.settings.crossfadeSeconds"
        label="Длительность перехода"
        :min="0.5"
        :max="8"
        :step="0.5"
        suffix=" с"
        @update:model-value="ui.set('crossfadeSeconds', $event)"
      />
    </div>

    <div class="settings-subgroup">
      <div class="settings-subgroup-head"><h3>Звук и запись</h3></div>
      <div class="setting-row">
        <div class="setting-copy">
          <b>Звуковая панель</b>
          <span>Темп, тональность, устройство вывода и микрофон.</span>
        </div>
        <button class="settings-reset-button" type="button" @click="tools.open = 'audio'">
          <Icon name="tune" :size="15" />Открыть панель
        </button>
      </div>
    </div>
  </section>
</template>

<script setup lang="ts">
import Icon from "@/components/Icon.vue";
import { useWorkspaceToolsStore } from "@/stores/workspaceTools";
import type { Quality } from "@/api/types";
import SettingSlider from "@/components/settings/SettingSlider.vue";
import SettingToggle from "@/components/settings/SettingToggle.vue";
import { usePlayerStore } from "@/stores/player/index";
import { useUiStore } from "@/stores/ui/index";

const ui = useUiStore();
const player = usePlayerStore();

const tools = useWorkspaceToolsStore();
const qualities: Array<{ value: Quality; label: string }> = [
  { value: "low", label: "Экономное" },
  { value: "normal", label: "Стандартное" },
  { value: "high", label: "Высокое" },
  { value: "lossless", label: "Максимальное" },
];
</script>

<style scoped lang="scss">
.quality-picker {
  display: grid;
  grid-template-columns: repeat(4, minmax(0, 1fr));
  gap: 8px;
  margin: 16px 0 10px;
  button {
    position: relative;
    display: flex;
    flex-direction: column;
    align-items: flex-start;
    gap: 12px;
    border: 1px solid var(--line);
    border-radius: var(--pref-corner);
    padding: 14px;
    background: transparent;
    text-align: left;
    color: var(--fg);
    font: inherit;
    font-size: calc(13px * var(--text-scale, 1));
    font-weight: 540;
    overflow-wrap: anywhere;
    cursor: pointer;
    transition: border-color .16s ease, background-color .16s ease;
    &:hover { background: var(--pref-tint); }
    &[aria-pressed=true] {
      background: color-mix(in srgb, var(--accent) 9%, var(--bg));
      border-color: var(--pref-accent);
      .quality-meter { color: var(--pref-accent); }
    }
    .ic { position: absolute; top: 15px; right: 14px; color: var(--pref-accent); }
  }
}
.quality-meter {
  display: flex;
  align-items: flex-end;
  gap: 3px;
  color: var(--pref-muted);
  i { width: 3px; background: var(--line); border-radius: 2px; }
  .filled { background: currentColor; }
}
.quality-note { margin: 0; color: var(--pref-muted); font-size: calc(12.5px * var(--text-scale, 1)); }
@container settings-body (max-width: 665px) {
  .quality-picker { grid-template-columns: repeat(2, minmax(0, 1fr)); }
}
</style>
