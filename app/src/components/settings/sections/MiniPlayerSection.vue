<template>
  <section id="settings-mini" class="settings-group">
    <div class="setting-row" data-setting="Вид мини-плеера">
      <div class="setting-copy"><b>Вид мини-плеера<NewBadge feature="miniCover" /></b></div>
      <div class="settings-choice player-view-choice mini-choice" role="group" aria-label="Вид мини-плеера">
        <button v-for="item in layouts" :key="item.id" type="button"
          :class="{ on: ui.settings.miniLayout === item.id }" :aria-pressed="ui.settings.miniLayout === item.id"
          @click="ui.set('miniLayout', item.id)">
          <Icon :name="item.icon" :size="18" />{{ item.name }}
        </button>
      </div>
    </div>
    <MiniLayoutEditor>
      <SettingToggle v-model="creative.motion" label="Анимации отклика"
        :description="creative.reducedMotion ? 'Анимации отключены настройкой системы.' : ''" />
      <SettingToggle :model-value="ui.settings.miniPinned"
        label="Поверх всех окон"
        description="Режим можно переключить булавкой на мини-плеере."
        @update:model-value="ui.set('miniPinned', $event)" />
      <SettingToggle :model-value="ui.settings.miniLyricsVisible" label="Строка песни"
        description="Показывать синхронную строку вместо имени исполнителя."
        @update:model-value="ui.set('miniLyricsVisible', $event)" />
    </MiniLayoutEditor>
  </section>
</template>

<script setup lang="ts">
import NewBadge from "@/components/NewBadge.vue";
import Icon from "@/components/Icon.vue";
import MiniLayoutEditor from "@/components/player/MiniLayoutEditor.vue";
import SettingToggle from "@/components/settings/SettingToggle.vue";
import { useCreativeStore } from '@/stores/creative';
import { useUiStore } from "@/stores/ui/index";

const layouts = [
  { id: "classic", name: "Классика", icon: "miniClassic" },
  { id: "cover", name: "Обложка", icon: "miniCover" },
] as const;
const ui = useUiStore();
const creative = useCreativeStore();
</script>
