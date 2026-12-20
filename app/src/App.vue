<template>
  <router-view />
  <UpdateNotice v-if="mainWindow" />
</template>

<script setup lang="ts">
import { watch } from 'vue';
import { monitorWebviewActivity } from '@/lib/webviewActivity';
import { api } from '@/api/client';
import { setCacheEconomy } from '@/lib/cache';
import { releaseCoverPalettes } from '@/lib/coverPalette';
import { isTauri } from '@tauri-apps/api/core';
import { getCurrentWindow } from '@tauri-apps/api/window';
import UpdateNotice from '@/components/UpdateNotice.vue';
import { phoneLayout } from '@/lib/phoneLayout';
import { useUiStore } from '@/stores/ui';
import { applyInterfaceSettings } from '@/stores/ui/apply';

const mainWindow = !phoneLayout && (!isTauri() || getCurrentWindow().label === 'main');
document.documentElement.classList.toggle('phone-layout', phoneLayout);
const ui = useUiStore();
applyInterfaceSettings(ui.settings);
watch(() => ui.settings.economyMode, enabled => {
  setCacheEconomy(enabled);
  if (enabled) releaseCoverPalettes();
}, { immediate: true });

if (mainWindow && isTauri()) {
  document.documentElement.toggleAttribute('data-aureon-frame', /Windows/i.test(navigator.userAgent));
  watch(() => ui.settings.economyMode, (enabled, _, cleanup) => {
    const update = (idle: boolean) => { void api.setResourceMode(enabled, idle).catch(console.warn); };
    if (enabled) cleanup(monitorWebviewActivity(update));
    else update(false);
  }, { immediate: true });
}
</script>
