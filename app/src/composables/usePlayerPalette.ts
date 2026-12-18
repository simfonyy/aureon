import { shallowRef, watch } from "vue";
import { getCoverPalette, type CoverPalette } from "@/lib/coverPalette";
import { useUiStore } from "@/stores/ui";

export function usePlayerPalette(source: () => string | null | undefined) {
  const ui = useUiStore();
  const palette = shallowRef<CoverPalette | null>(null);
  watch(() => ui.settings.economyMode ? null : source(), async (cover, _, cleanup) => {
    if (!cover) {
      palette.value = null;
      return;
    }
    let current = true;
    cleanup(() => { current = false; });
    const next = await getCoverPalette(cover);
    if (current) palette.value = next;
  }, { immediate: true });
  return palette;
}
