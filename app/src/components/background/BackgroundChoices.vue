<template>
  <div class="settings-tabs" role="group" aria-label="Тип фона">
    <button v-for="mode in modes" :key="mode.id" type="button"
      :aria-pressed="bg.mode === mode.id" :data-setting="mode.id === 'beauty' ? 'Живой фон' : 'Матовая тема'"
      @click="bg.mode !== mode.id && bg.setMode(mode.id)">
      {{ mode.title }}
    </button>
  </div>
</template>

<script setup lang="ts">
import { useBackgroundStore } from "@/stores/background";

const bg = useBackgroundStore();
const modes = [
  { id: "optimized", title: "Матовый" },
  { id: "beauty", title: "Живой" },
] as const;
</script>
