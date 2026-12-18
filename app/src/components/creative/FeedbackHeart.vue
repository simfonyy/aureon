<template>
  <span class="feedback-heart" :class="{ pulse: active && creative.motionAllowed }">
    <Icon :name="active ? 'heartFilled' : 'heart'" :size="size" />
  </span>
</template>
<script setup lang="ts">
import Icon from '@/components/Icon.vue';
import { useCreativeStore } from '@/stores/creative';
withDefaults(defineProps<{ active: boolean; size?: number }>(), { size: 18 });
const creative = useCreativeStore();
</script>
<style scoped>
.feedback-heart { display: inline-flex; }
@media (prefers-reduced-motion: no-preference) {
  .feedback-heart.pulse { animation: heart-press 350ms cubic-bezier(.2,.7,.22,1); }
}
@keyframes heart-press {
  0% { transform: scale(.72); }
  46% { transform: scale(1.13); }
  73% { transform: scale(.975); }
  100% { transform: scale(1); }
}
</style>
