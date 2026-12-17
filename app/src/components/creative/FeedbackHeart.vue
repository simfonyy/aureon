<template>
  <motion.span :key="active ? 'liked' : 'plain'" style="display:inline-flex" :initial="active && creative.motionAllowed ? { scale: .7 } : false" :animate="{ scale: 1 }" :transition="{ type: 'spring', stiffness: 440, damping: 18 }">
    <Icon :name="active ? 'heartFilled' : 'heart'" :size="size" />
  </motion.span>
</template>
<script setup lang="ts">
import Icon from '@/components/Icon.vue';
import { motion } from 'motion-v';
import { useCreativeStore } from '@/stores/creative';
withDefaults(defineProps<{ active: boolean; size?: number }>(), { size: 18 });
const creative = useCreativeStore();
</script>
