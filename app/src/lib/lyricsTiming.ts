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
