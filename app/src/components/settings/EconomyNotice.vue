<template>
  <div v-if="ui.settings.economyMode" class="economy-notice">
    <Icon name="leaf" :size="17" />
    <span><slot /></span>
    <button type="button" @click="ui.set('economyMode', false)">Выключить экономрежим</button>
  </div>
</template>

<script setup lang="ts">
import Icon from '@/components/Icon.vue';
import { useUiStore } from '@/stores/ui';

const ui = useUiStore();
</script>

<style scoped>
.economy-notice {
  display: flex; flex-wrap: wrap; align-items: center;
  gap: 7px 10px; margin: 8px 0 18px; font-size: 12px; line-height: 1.45;
}
.economy-notice > span { flex: 1 1 172px; color: inherit; opacity: .78; }
.economy-notice > svg { color: var(--accent); }
.economy-notice button {
  background: transparent; border: 0; color: inherit; cursor: pointer;
  padding: 4px 0; font: inherit; font-weight: 600;
}
.economy-notice button:hover { text-decoration: underline; text-underline-offset: 3px; }
</style>
