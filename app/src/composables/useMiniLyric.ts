import { computed, ref, watch } from "vue";
import { usePlayerStore } from "@/stores/player";
import { activeLyricIndex, readLyricsOffset } from "@/lib/lyricsTiming";

export function useMiniLyric(enabled: () => boolean) {
  const player = usePlayerStore();
  const offset = ref(0);
  watch(() => enabled() ? player.current?.id : null, id => {
    if (!id) return;
    offset.value = readLyricsOffset(id);
    if (!player.lyricsLoading) void player.loadLyrics();
  }, { immediate: true });
  return computed(() => {
    if (!enabled() || !player.lyrics?.synced || player.current?.id !== player.lyrics.track_id) return "";
    const lines = player.lyrics.lines;
    const index = activeLyricIndex(lines, player.progress * 1000 - offset.value);
    return lines[index]?.text.trim() ?? "";
  });
}
