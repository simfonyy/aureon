<template>
  <section id="settings-mini" class="settings-group">
    <CreativePreferences />
    <SettingToggle :model-value="ui.settings.miniPinned"
      label="Поверх всех окон"
      description="Режим можно переключить булавкой на мини-плеере."
      @update:model-value="ui.set('miniPinned', $event)" />
    <SettingToggle :model-value="ui.settings.miniLyricsVisible" label="Строка песни"
      description="Показывать синхронную строку вместо имени исполнителя."
      @update:model-value="ui.set('miniLyricsVisible', $event)" />
    <div v-if="creative.miniSkin==='cassette'" class="cassette-preview"><CassetteMiniPlayer preview/></div>
    <MiniLayoutEditor v-else />

    <div v-if="creative.miniSkin === 'cassette'" class="setting-row">
      <div class="setting-copy">
        <b>Сбросить вид мини-плеера</b>
        <span>Размер окна, отступы и прозрачность вернутся к исходным.</span>
      </div>
      <button
        class="settings-reset-button"
        type="button"
        @click="ui.resetMiniLayout()"
      >
        Сбросить
      </button>
    </div>
  </section>
</template>

<script setup lang="ts">
import MiniLayoutEditor from "@/components/player/MiniLayoutEditor.vue";
import SettingToggle from "@/components/settings/SettingToggle.vue";
import CreativePreferences from '@/components/creative/CreativePreferences.vue';
import CassetteMiniPlayer from '@/components/creative/CassetteMiniPlayer.vue';
import {useCreativeStore} from '@/stores/creative';
import { useUiStore } from "@/stores/ui/index";

const ui = useUiStore();
const creative=useCreativeStore();
</script>
<style scoped>.cassette-preview{width:min(100%,460px);margin:24px 0;border-radius:12px;overflow:hidden}</style>
