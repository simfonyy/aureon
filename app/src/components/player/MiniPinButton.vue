<template>
  <button type="button" data-no-drag :disabled="panels.pinBusy" :aria-label="label"
    :aria-pressed="pinned" :title="label" @dblclick.stop @click.stop="panels.toggleMiniPin()">
    <Icon :name="pinned ? 'pin' : 'pinOff'" :size="15" />
  </button>
</template>

<script setup lang="ts">
import { computed } from "vue";
import Icon from "@/components/Icon.vue";
import { usePanelsStore } from "@/stores/panels";

const props = withDefaults(defineProps<{ previewPinned?: boolean }>(), { previewPinned: undefined });
const panels = usePanelsStore();
const pinned = computed(() => props.previewPinned ?? panels.miniPinned);
const label = computed(() => pinned.value ? "Снять закрепление" : "Поверх всех окон");
</script>
