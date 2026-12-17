<template>
  <section id="settings-behavior" class="settings-group">
    <div class="settings-subgroup">
      <div class="settings-subgroup-head">
        <h3>Окно и запуск</h3>
      </div>

      <SettingToggle
        :model-value="ui.settings.minimizeToTray"
        label="Закрытие сворачивает в трей"
        description="Музыка продолжит играть. Выйти из Aureon можно через меню в трее."
        @update:model-value="ui.set('minimizeToTray', $event)"
      />
      <SettingToggle
        :model-value="ui.settings.resumeLastSession"
        label="Восстанавливать очередь после запуска"
        description="Сохранять очередь, текущий трек и место остановки."
        @update:model-value="ui.set('resumeLastSession', $event)"
      />
      <SettingToggle
        v-if="ui.settings.resumeLastSession"
        :model-value="ui.settings.resumeAutoplay"
        label="Сразу продолжать воспроизведение"
        description="Музыка включится при запуске Aureon."
        @update:model-value="ui.set('resumeAutoplay', $event)"
      />
    </div>

    <div class="settings-subgroup">
      <div class="settings-subgroup-head">
        <h3>Фильтры контента</h3>
      </div>

      <SettingToggle
        :model-value="ui.settings.censorBypass"
        label="Обход цензуры"
        description="Включать версию без цензуры, если она есть в базе FckCensorData."
        @update:model-value="ui.set('censorBypass', $event)"
      />
      <SettingToggle
        v-if="ui.settings.censorBypass"
        :model-value="ui.settings.censorBadge"
        label="Показывать пометку о подмене"
        description="Метка «без цензуры» рядом с названием заменённого трека."
        @update:model-value="ui.set('censorBadge', $event)"
      />
      <SettingToggle
        :model-value="ui.settings.skipAiTracks"
        label="Не воспроизводить AI-треки"
        description="Пропускать треки из базы Slopless без отметки «Не нравится»."
        @update:model-value="ui.set('skipAiTracks', $event)"
      />
      <SettingToggle
        :model-value="ui.settings.autoDislikeAi"
        label="Автодизлайк AI-треков"
        description="Ставить «Не нравится» трекам, отмеченным в Slopless, и пропускать их."
        @update:model-value="ui.set('autoDislikeAi', $event)"
      />
    </div>
  </section>
</template>

<script setup lang="ts">
import SettingToggle from "@/components/settings/SettingToggle.vue";
import { useUiStore } from "@/stores/ui";

const ui = useUiStore();
</script>
