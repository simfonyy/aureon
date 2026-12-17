<template>
  <section class="library-hint" role="status">
    <div class="hint-mark"><Icon :name="icon" :size="25" :width="1.6" /></div>
    <h2>{{ heading }}</h2>
    <p v-if="description">{{ description }}</p>
    <div class="hint-actions"><slot /></div>
  </section>
</template>

<script setup lang="ts">
import Icon from '@/components/Icon.vue';

defineProps<{ icon: string; heading: string; description?: string }>();
</script>

<style scoped>
.library-hint {
  display: flex; flex-direction: column; align-items: center;
  width: 100%; text-align: center; grid-column: 1 / -1;
  padding: clamp(18px, 8vh, 96px) 12px 30px; color: var(--fg);
}
.hint-mark { display: grid; place-items: center; color: var(--fg-dim); margin-bottom: 15px; }
.library-hint h2 {
  margin: 0; font: 660 calc(19px * var(--text-scale, 1))/1.25 var(--font-creative);
  letter-spacing: -.035em; text-wrap: balance;
}
.library-hint p { max-width: 43ch; text-wrap: balance; line-height: 1.5; margin: 7px 0 0; color: var(--fg-dim); font-size: calc(13px * var(--text-scale, 1)); }
.hint-actions { display: flex; gap: 10px; flex-wrap: wrap; justify-content: center; }
.hint-actions:not(:empty) { margin-top: 18px; }
.hint-actions :deep(a) { text-decoration: none; }
@media (max-height: 620px) {
  .library-hint { padding-block: 18px; }
  .hint-mark { margin-bottom: 9px; }
}
</style>
