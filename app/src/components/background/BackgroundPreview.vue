<template>
  <div ref="root" class="palette-preview" :class="{ 'is-live': live }" :style="colors" role="group" aria-label="Предпросмотр оформления">
    <LiquidMetalBackground v-if="live && !ui.settings.economyMode" :suspended="!visible || player.fullscreen || player.showLyrics" />
    <img class="demo-art" :src="cover" alt="" decoding="async" @error="failed = true" />
    <div class="demo-track">
      <div class="demo-meta">
        <b>{{ player.current?.title || "Aureon" }}</b>
        <span>{{ player.current ? artistNames(player.current.artists) : 'Моя волна' }}</span>
      </div>
      <button v-if="player.current" type="button" :aria-label="player.isPlaying ? 'Пауза' : 'Продолжить'"
        :style="{ color: isLightColor(accent) ? '#101015' : '#fff' }" @click="player.toggle()">
        <Icon :name="player.isPlaying ? 'pause' : 'play'" :size="18" />
      </button>
      <Icon v-else name="wave" :size="22" />
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, watch } from "vue";
import { useUiStore } from "@/stores/ui";
import Icon from "@/components/Icon.vue";
import LiquidMetalBackground from "@/components/LiquidMetalBackground.vue";
import { useBackgroundStore } from "@/stores/background";
import { usePlayerStore } from "@/stores/player";
import { artistNames } from "@/lib/format";
import { type Palette, isLightColor } from "@/stores/ui/themes";

const props = defineProps<{ palette: Palette | null; accent: string; live: boolean }>();
const root = ref<HTMLElement | null>(null);
const ui = useUiStore();
const player = usePlayerStore();
const bg = useBackgroundStore();
const failed = ref(false);
const visible = ref(false);
const cover = computed(() => !failed.value && player.current?.cover_url || "/icons/aureon-256.png");
const colors = computed(() => ({
  "--sample-base": props.palette?.surface || "var(--surface)",
  "--sample-bg": props.palette?.background || "var(--bg)",
  "--sample-ink": props.palette?.text || "var(--fg)",
  "--sample-accent": props.accent,
}));

watch(() => player.current?.cover_url, () => { failed.value = false; });

let observer: IntersectionObserver | undefined;
onMounted(() => {
  bg.previewCount++;
  observer = new IntersectionObserver(([entry]) => { visible.value = entry.isIntersecting; });
  if (root.value) observer.observe(root.value);
});
onBeforeUnmount(() => {
  observer?.disconnect();
  bg.previewCount = Math.max(0, bg.previewCount - 1);
});
</script>

<style scoped lang="scss">
.palette-preview {
  container: palette / inline-size;
  display: flex;
  position: relative;
  isolation: isolate;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 18px;
  overflow: hidden;
  padding: 20px;
  min-width: 0;
  border-radius: calc(var(--pref-corner) * 1.4);
  background: var(--sample-base);
  color: var(--sample-ink);
  box-shadow: inset 0 0 0 1px color-mix(in srgb, var(--sample-ink) 7%, transparent);
  transition: color .18s ease, background-color .18s ease;
  &.is-live { color: #fff; }
  :deep(.liquid-metal) { position: absolute; z-index: -1; }
  &.is-live::after {
    content: "";
    position: absolute;
    z-index: -1;
    inset: 0;
    background: linear-gradient(transparent 30%, rgb(0 0 0 / .86));
  }
}
.demo-art {
  display: block;
  width: clamp(122px, 62cqi, 166px);
  aspect-ratio: 1;
  object-fit: cover;
  flex: none;
  border-radius: var(--pref-corner);
  box-shadow: 0 10px 18px -10px rgb(0 0 0 / .45), 0 0 0 1px rgb(128 128 128 / .09);
}
.demo-track {
  width: 100%;
  display: flex;
  align-items: center;
  gap: 12px;
  > .ic { color: var(--sample-accent); }
}
.demo-meta {
  min-width: 0;
  flex: 1;
  b, span { display: block; overflow: hidden; white-space: nowrap; text-overflow: ellipsis; }
  b { font-size: calc(16px * var(--text-scale, 1)); font-weight: 680; letter-spacing: -.025em; line-height: 1.25; }
  span { font-size: calc(12px * var(--text-scale, 1)); opacity: .68; margin-top: 3px; }
}
.demo-track button {
  flex: none;
  display: grid;
  place-items: center;
  width: 36px;
  aspect-ratio: 1;
  border: 0;
  border-radius: 50%;
  background: var(--sample-accent);
  cursor: pointer;
  transition: background-color .17s ease, transform .16s ease;
  &:hover { transform: scale(1.06); }
  &:active { transform: scale(.96); }
}
@container settings-body (max-width: 679px) {
  .palette-preview { flex-direction: row; padding: 14px; gap: 14px; }
  .demo-art { width: clamp(70px, 20cqi, 102px); }
  .demo-track { min-width: 0; }
  .palette-preview.is-live::after { background: rgb(0 0 0 / .48); }
}
</style>
