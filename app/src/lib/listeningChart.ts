const steps = [1, 2, 5, 10, 15, 20, 30, 60, 120, 180, 300, 600, 900, 1200, 1800, 3600, 7200, 10800, 14400, 21600, 28800, 43200, 86400];

export function listeningScale(max: number) {
  const step = steps.find(value => value >= max / 4) ?? Math.ceil(max / (4 * 86400)) * 86400;
  const count = Math.max(1, Math.ceil(max / step));
  return Array.from({ length: count + 1 }, (_, i) => (count - i) * step);
}

export function listeningCurve(seconds: readonly number[], ceiling: number) {
  const dx = 100 / Math.max(1, seconds.length - 1);
  const points = seconds.map((value, index) => ({
    x: index * dx,
    y: 100 * (1 - value / Math.max(1, ceiling)),
  }));
  const slopes = points.map((p, i) => {
    if (!i) return (points[1]?.y ?? p.y) - p.y;
    const before = p.y - points[i - 1].y;
    if (i === points.length - 1) return before;
    const after = points[i + 1].y - p.y;
    return before * after > 0 ? 2 * before * after / (before + after) : 0;
  });
  const xy = (x: number, y: number) => +x.toFixed(3) + ' ' + +y.toFixed(3);
  const path = points.map((p, i) => {
    if (!i) return 'M' + xy(p.x, p.y);
    const prev = points[i - 1];
    const start = xy(prev.x + dx / 3, prev.y + slopes[i - 1] / 3);
    const end = xy(p.x - dx / 3, p.y - slopes[i] / 3);
    return 'C' + start + ' ' + end + ' ' + xy(p.x, p.y);
  }).join('');
  return { path, points };
}
