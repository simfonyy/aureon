import type { Density } from '@/stores/ui/defaults';

export function trackRowHeight(density: Density, phone = false) {
  if (density === 'compact') return phone ? 50 : 44;
  return density === 'spacious' ? 58 : 52;
}
