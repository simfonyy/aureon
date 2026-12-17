export type WaveColors = readonly [string, string, string];

export function trackShape(id: string) {
  if (!id) return [0, 0] as const;
  let hash = 2166136261;
  for (let i = 0; i < id.length; i++) hash = Math.imul(hash ^ id.charCodeAt(i), 16777619);
  hash = Math.imul(hash ^ (hash >>> 16), 0x45d9f3b);
  hash ^= hash >>> 16;
  return [(hash & 65535) / 32767.5 - 1, (hash >>> 16) / 32767.5 - 1] as const;
}

export function coverDyes(accent: string | null, base: WaveColors): WaveColors {
  if (!accent || !/^#[a-f0-9]{6}$/i.test(accent)) return base;
  const rgb = [1, 3, 5].map(i => parseInt(accent.slice(i, i + 2), 16) / 255);
  const min = Math.min(...rgb), max = Math.max(...rgb);
  const range = max - min;
  if (range < .10) return base;
  const [r,g,b] = rgb;
  const hue = (max === r ? (g-b) : max === g ? (b-r) + 2*range : (r-g) + 4*range) / range;
  const weight = Math.min(.89, (range - .10) * 3.6);
  function tint(index: number, turn: number, saturation: number, value: number) {
    const hex = [5, 3, 1].map((offset, i) => {
      const k = (hue + turn + offset + 12) % 6;
      const shade = value * (1 - saturation * Math.max(0, Math.min(k, 4-k, 1)));
      const from = parseInt(base[index].slice(1+2*i, 3+2*i), 16);
      return Math.round(from + (255*shade - from)*weight).toString(16).padStart(2, '0');
    });
    return '#' + hex.join('');
  }
  return [tint(0, -.98, .79, .93), tint(1, 0, .73, .98), tint(2, .69, .47, 1)];
}
