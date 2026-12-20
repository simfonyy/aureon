export const addedAfter = {
  inlinePlayer: '2.1.0',
  miniCover: '2.1.0',
  economy: '2.1.0',
  inlineEditor: '2.2.0',
  lyricMotion: '2.2.0',
  clipTypography: '2.2.0',
} as const;

export type NewFeature = keyof typeof addedAfter;

declare const __AUREON_RELEASE_BASES__: string[] | string | undefined;

const lastPublished = ['2.2.0', '2.1.0', '2.0.1'];
const build = typeof __AUREON_RELEASE_BASES__ === 'undefined' ? undefined : __AUREON_RELEASE_BASES__;

function publicBases(): string[] {
  if (build === undefined) return lastPublished;
  if (Array.isArray(build)) return build;
  const offset = lastPublished.indexOf(build) + 1;
  return lastPublished.slice(offset, offset + 2);
}

const visible = new Set(publicBases());

export function isNewFeature(feature: NewFeature): boolean {
  return visible.has(addedAfter[feature]);
}
