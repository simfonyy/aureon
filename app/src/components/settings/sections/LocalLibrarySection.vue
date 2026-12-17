<template>
  <div id="settings-local" class="settings-subgroup">
    <div class="settings-subgroup-head"><h3>Локальная музыка</h3></div>
    <div class="setting-row">
      <div class="setting-copy">
        <b>Файлы на компьютере</b>
        <span>Папки, теги, дубликаты и умные плейлисты.</span>
      </div>
      <button class="settings-reset-button" type="button" @click="tools.open = 'library'">
        <Icon name="library" :size="15" />Открыть библиотеку
      </button>
    </div>
  </div>
</template>

<script setup lang="ts">
import Icon from "@/components/Icon.vue";
import { useWorkspaceToolsStore } from "@/stores/workspaceTools";

const tools = useWorkspaceToolsStore();
</script>
