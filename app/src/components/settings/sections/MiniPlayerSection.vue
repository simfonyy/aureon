<template>
  <section id="settings-mini" class="settings-group">
    <div class="settings-group-head">
      <h2>Мини-плеер</h2>
      <p>Размер окна, закрепление и кнопки плеера.</p>
    </div>

    <CreativePreferences />
    <SettingToggle v-if="windowPinSupported" :model-value="ui.settings.miniPinAllWindows"
      label="Закреплять поверх всех окон"
      :description="ui.settings.miniPinAllWindows
        ? 'Нажми булавку в мини-плеере, чтобы он оставался на экране при переключении приложений.'
        : 'Перетащи мини-плеер на нужное окно и нажми булавку. Он будет двигаться и сворачиваться вместе с этим окном.'"
      @update:model-value="ui.set('miniPinAllWindows', $event)" />
    <SettingToggle :model-value="ui.settings.miniLyricsVisible" label="Строка песни"
      description="Показывать текущую строку на месте имени исполнителя, когда у песни есть текст с синхронизацией."
      @update:model-value="ui.set('miniLyricsVisible', $event)" />
    <div v-if="creative.miniSkin==='cassette'" class="cassette-preview"><CassetteMiniPlayer preview/></div>
    <MiniLayoutEditor v-else />

    <div class="setting-row">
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
import { windowPinSupported } from "@/stores/panels";

const ui = useUiStore();
const creative=useCreativeStore();
</script>
<style scoped>.cassette-preview{width:min(100%,460px);margin:24px 0;border-radius:12px;overflow:hidden}</style>
