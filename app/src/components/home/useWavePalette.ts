import { computed, ref, watch } from "vue";
import { useCoverPalette } from "@/composables/useCoverPalette";
import { usePlayerStore } from "@/stores/player";
import { useUiStore } from "@/stores/ui";
import { coverDyes } from "./waveLight";

export function useWavePalette() {
  const ui = useUiStore();
  const player = usePlayerStore();
  const trackKey = computed(() => player.pendingResume ? '' : String(player.current?.id ?? ''));
  const { palette, pending } = useCoverPalette(() =>
    ui.settings.waveCoverColors && ui.settings.homeWavePinned && trackKey.value ? player.current?.cover_url : null);
  const dye = ref<string | null>(null);
  watch([palette, pending], ([next, loading]) => {
    if (!loading) dye.value = next?.accent ?? null;
  });
  const colors = computed(() => coverDyes(ui.settings.waveCoverColors ? dye.value : null,
    [ui.settings.waveEdgeColor, ui.settings.waveFoldColor, ui.settings.waveCoreColor]));
  return { colors, trackKey };
}
