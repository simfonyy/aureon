<template>
  <button type="button" data-no-drag :disabled="panels.pinBusy" :aria-label="label"
    :aria-pressed="panels.miniPinned" :title="label" @dblclick.stop @click.stop="panels.toggleMiniPin()">
    <Icon :name="panels.miniPinned ? 'pin' : 'pinOff'" :size="15" />
  </button>
</template>

<script setup lang="ts">
import { computed } from "vue";
import Icon from "@/components/Icon.vue";
import { usePanelsStore, windowPinSupported } from "@/stores/panels";
import { useUiStore } from "@/stores/ui";

const panels = usePanelsStore();
const ui = useUiStore();
const label = computed(() => {
  if (windowPinSupported && !ui.settings.miniPinAllWindows) return panels.miniPinned ? "Открепить от окна" : "Закрепить за окном под плеером";
  return panels.miniPinned ? "Открепить от переднего плана" : "Закрепить поверх окон";
});
</script>
