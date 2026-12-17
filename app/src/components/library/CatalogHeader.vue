<template>
  <header class="catalog-header">
    <div class="catalog-intro">
      <h1 class="h1">{{ title }}</h1>
      <p v-if="$slots.subtitle"><slot name="subtitle" /></p>
    </div>
    <div v-if="$slots.default" class="catalog-actions"><slot /></div>
  </header>
</template>

<script setup lang="ts">
defineProps<{ title: string }>();
</script>

<style scoped>
.catalog-header,
.catalog-actions {
  display: flex;
  align-items: center;
  gap: 8px;
  flex-wrap: wrap;
}
.catalog-header {
  justify-content: space-between;
  gap: 12px 20px;
  margin: 0 0 22px;
}
.catalog-intro { min-width: 0; }
.catalog-intro h1 { margin: 0; overflow-wrap: anywhere; }
.catalog-intro p {
  margin: 7px 0 0;
  color: var(--fg-dim);
  font-size: calc(13px * var(--text-scale, 1));
  font-variant-numeric: tabular-nums;
  line-height: 1.4;
}
@media (max-height: 650px), (max-width: 600px) {
  .catalog-header { margin-bottom: 14px; }
}
</style>
