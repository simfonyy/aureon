<template>
  <img :src="source" alt="" decoding="async" @error="retry" />
</template>

<script setup lang="ts">
import { computed, ref } from 'vue';
import { thumbnailUrl } from '@/lib/coverArtwork';
import { useUiStore } from '@/stores/ui';

const props = defineProps<{ src: string; limit?: 100 | 200 | 400 }>();
const emit = defineEmits<{ error: [event: Event] }>();
const ui = useUiStore();
const failed = ref('');
const source = computed(() => {
  if (!ui.settings.economyMode || failed.value === props.src) return props.src;
  return thumbnailUrl(props.src, props.limit);
});

function retry(event: Event) {
  if ((event.currentTarget as HTMLImageElement).getAttribute('src') !== source.value) return;
  if (source.value !== props.src) failed.value = props.src;
  else emit('error', event);
}
</script>
