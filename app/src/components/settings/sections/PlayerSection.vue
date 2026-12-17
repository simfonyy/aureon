<template>
  <section id="settings-player" class="settings-group">
    <div class="settings-subgroup">
      <div class="settings-subgroup-head"><h3>Нижняя панель</h3></div>
      <div class="setting-row">
        <div class="setting-copy">
          <b>Кнопки и размеры</b>
          <span>В редакторе можно перетаскивать кнопки и менять размер плеера.</span>
        </div>
        <button class="settings-reset-button" type="button" @click="ui.togglePlayerEdit(true)">
          <Icon name="layout" :size="15" />Расположение кнопок
        </button>
      </div>
      <SettingToggle
        label="Визуализатор"
        description="Показывать звуковую волну над полосой прогресса."
        :model-value="ui.settings.playerVisualizer"
        @update:model-value="ui.set('playerVisualizer', $event)"
      />

      <SettingToggle
        label="Время воспроизведения"
        description="Текущее время и длительность по краям полосы прогресса."
        :model-value="ui.settings.playerShowTimes"
        @update:model-value="ui.set('playerShowTimes', $event)"
      />
      <SettingToggle
        :model-value="ui.settings.showPlayerArtwork"
        label="Обложка трека в нижней панели"
        description="Нажатие открывает плеер, правая кнопка — альбом."
        @update:model-value="ui.set('showPlayerArtwork', $event)"
      />
    </div>

    <div class="settings-subgroup">
      <div class="settings-subgroup-head"><h3>Полноэкранный плеер</h3></div>
      <SettingToggle
        :model-value="ui.settings.musicVideoBackground"
        label="Клип на фоне плеера"
        description="В большой обложке и за текстом песни. Звук остаётся от трека."
        @update:model-value="ui.set('musicVideoBackground', $event)"
      />
      <SettingSlider
        v-if="ui.settings.musicVideoBackground"
        label="Размытие клипа"
        description="Для полноэкранного плеера и экрана текста."
        :model-value="ui.settings.musicVideoBlur"
        :min="0"
        :max="MAX_MUSIC_VIDEO_BLUR"
        :step="1"
        suffix=" px"
        @update:model-value="ui.set('musicVideoBlur', $event)"
      />
    </div>
    <div class="settings-subgroup">
      <div class="settings-subgroup-head">
        <h3>Очередь</h3>
      </div>

      <SettingToggle
        :model-value="ui.settings.autoSkipDisliked"
        label="Пропускать треки с дизлайком"
        description="Не включать треки с отметкой «Не нравится»."
        @update:model-value="ui.set('autoSkipDisliked', $event)"
      />
      <SettingToggle
        :model-value="ui.settings.trimSilence"
        label="Пропускать тишину в конце трека"
        description="Переходить к следующему треку, если в конце осталась тишина."
        @update:model-value="ui.set('trimSilence', $event)"
      />
      <div class="setting-row setting-row-column">
        <div class="setting-copy">
          <b>Когда очередь закончилась</b>
        </div>
        <div class="settings-choice">
          <button type="button"
            :class="{ on: queueEnd === 'stop' }"
            @click="setQueueEnd('stop')"
          >
            Остановиться
          </button>
          <button type="button"
            :class="{ on: queueEnd === 'repeat' }"
            @click="setQueueEnd('repeat')"
          >
            Повтор плейлиста
          </button>
          <button type="button"
            :class="{ on: queueEnd === 'wave' }"
            @click="setQueueEnd('wave')"
          >
            Волна по плейлисту
          </button>
        </div>
      </div>
    </div>

    <div class="settings-subgroup">
      <div class="settings-subgroup-head"><h3>Сброс</h3></div>
      <div class="setting-row">
        <div class="setting-copy">
          <b>Сбросить размеры плеера</b>
          <span>Высота, отступы и пропорции вернутся к исходным.</span>
        </div>
        <button
          class="settings-reset-button"
          type="button"
          @click="ui.resetPlayerLayout()"
        >
          Сбросить
        </button>
      </div>

      <div class="setting-row">
        <div class="setting-copy">
          <b>Сбросить раскладку кнопок</b>
          <span>Кнопки плеера и мини-плеера вернутся на свои места.</span>
        </div>
        <button
          class="settings-reset-button"
          type="button"
          @click="ui.resetPlayerButtons()"
        >
          Сбросить
        </button>
      </div>
    </div>
  </section>
</template>

<script setup lang="ts">
import Icon from "@/components/Icon.vue";
import { computed } from "vue";
import { MAX_MUSIC_VIDEO_BLUR } from "@/stores/ui/defaults";
import SettingSlider from "@/components/settings/SettingSlider.vue";
import SettingToggle from "@/components/settings/SettingToggle.vue";
import { useUiStore } from "@/stores/ui/index";

const ui = useUiStore();

type QueueEnd = "stop" | "repeat" | "wave";

const queueEnd = computed<QueueEnd>(() => {
  if (ui.settings.repeatPlaylistAlways) return "repeat";
  return ui.settings.autoWaveOnQueueEnd ? "wave" : "stop";
});

function setQueueEnd(mode: QueueEnd) {
  ui.set("repeatPlaylistAlways", mode === "repeat");
  ui.set("autoWaveOnQueueEnd", mode === "wave");
  if (mode === "wave") ui.set("autoWaveSource", "playlist");
}
</script>
