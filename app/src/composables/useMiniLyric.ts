import { computed, ref, watch } from "vue";
import { usePlayerStore } from "@/stores/player";
import { lyricAtPosition, readLyricsOffset } from "@/lib/lyricsTiming";

export function useMiniLyric(enabled: () => boolean) {
  const player = usePlayerStore();
  const offset = ref(0);
  watch(() => enabled() ? player.current?.id : null, id => {
    if (!id) return;
    offset.value = readLyricsOffset(id);
    if (!player.lyricsLoading) void player.loadLyrics();
  }, { immediate: true });
  return computed(() => {
    if (!enabled() || !player.current) return "";
    return lyricAtPosition(player.lyrics, player.current.id, player.progress * 1000 - offset.value);
  });
}
