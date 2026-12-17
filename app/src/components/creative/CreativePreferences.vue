<template>
  <div class="setting-row">
    <div class="setting-copy"><b>Вид мини-плеера</b></div>
    <div class="settings-choice" role="group" aria-label="Вид мини-плеера">
      <button v-for="skin in skins" :key="skin.id" type="button" :class="{ on: creative.miniSkin === skin.id }"
        :aria-pressed="creative.miniSkin === skin.id" @click="creative.miniSkin = skin.id">{{ skin.title }}</button>
    </div>
  </div>
  <SettingToggle v-model="creative.motion" label="Анимации отклика"
    :description="creative.reducedMotion ? 'Анимации отключены настройкой системы.' : ''" />
</template>

<script setup lang="ts">
import SettingToggle from "@/components/settings/SettingToggle.vue";
import { useCreativeStore } from "@/stores/creative";

const creative = useCreativeStore();
const skins = [
  { id: "classic", title: "Обычный" },
  { id: "cassette", title: "Кассета" },
] as const;
</script>
