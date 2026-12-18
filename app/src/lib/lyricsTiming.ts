export const timingLimitMs = 30_000;

export function readLyricsOffset(trackId: string): number {
  try {
    const offset = Number(localStorage.getItem(`aureon.lyricsTiming.${trackId}`));
    return Number.isInteger(offset) && Math.abs(offset) <= timingLimitMs ? offset : 0;
  } catch {
    return 0;
  }
}

export function activeLyricIndex(lines: ReadonlyArray<{ time_ms: number }>, clockMs: number): number {
  let low = 0, high = lines.length;
  while (low < high) {
    const middle = (low + high) >>> 1;
    if (lines[middle]!.time_ms <= clockMs) low = middle + 1;
    else high = middle;
  }
  return low - 1;
}

export function plainLyricLine(text: string): string {
  return text.replace(/<\d+:\d{1,2}(?:[.,:]\d+)?>/g, '').replace(/\s+/g, ' ').trim();
}

export function lyricAtPosition(
  lyrics: import('@/api/types').Lyrics | null | undefined, trackId: string, clockMs: number,
): string {
  if (!lyrics?.synced || lyrics.track_id !== trackId || !Array.isArray(lyrics.lines) || !Number.isFinite(clockMs)) return '';
  const index = activeLyricIndex(lyrics.lines, clockMs);
  const line = lyrics.lines[index];
  if (!line || typeof line.text !== 'string') return '';
  if (!lyrics.lines[index + 1] && clockMs - line.time_ms > 12_000) return '';
  const text = plainLyricLine(line.text);
  return /^\[[^\]]+\]$/.test(text) ? '' : text;
}
