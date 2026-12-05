<template>
  <button type="button" data-no-drag :disabled="panels.pinBusy" :aria-label="label"
    :aria-pressed="panels.miniPinned" :title="label" @dblclick.stop @click.stop="panels.toggleMiniPin()">
    <Icon :name="panels.miniPinned ? 'pin' : 'pinOff'" :size="15" />
  </button>
</template>

<script setup lang="ts">
import { computed } from "vue";
import Icon from "@/components/Icon.vue";
import { usePanelsStore } from "@/stores/panels";

const panels = usePanelsStore();
const label = computed(() => panels.miniPinned ? "Снять закрепление" : "Поверх всех окон");
</script>
