<template>
  <Transition name="pb-cover">
    <CoverThumb v-if="src && !failed" :key="src" :src="src" :limit="limit"
      draggable="false" @error="onError" />
    <img v-else class="player-art-fallback" src="/icons/aureon-256.png" alt="" draggable="false" />
  </Transition>
</template>

<script setup lang="ts">
import { ref, watch } from "vue";
import CoverThumb from "@/components/CoverThumb.vue";

const props = defineProps<{ src?: string | null; limit?: 100 | 200 | 400 }>();
const failed = ref(false);
watch(() => props.src, () => { failed.value = false; });
function onError(event: Event) {
  if ((event.target as HTMLImageElement).getAttribute("src") === props.src) failed.value = true;
}
</script>

<style scoped>
img.player-art-fallback {
  box-sizing: border-box;
  object-fit: contain !important;
  padding: 12%;
}
</style>
