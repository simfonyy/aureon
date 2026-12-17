export function bufferedTrackPaint(ranges: TimeRanges, duration: number): string {
  if (!ranges.length || !Number.isFinite(duration) || duration <= 0) return 'none';
  const percent = (value: number) => Math.min(100, Math.max(0, Math.round(value / duration * 1000) / 10));
  const stops: string[] = [];
  for (let i = 0; i < ranges.length; i++) {
    const start = percent(ranges.start(i));
    const end = percent(ranges.end(i));
    if (!(end > start)) continue;
    stops.push('transparent ' + start + '%, var(--buffer-ink) ' + start + '% ' + end + '%, transparent ' + end + '%');
  }
  return stops.length ? 'linear-gradient(to right, ' + stops.join(', ') + ')' : 'none';
}
