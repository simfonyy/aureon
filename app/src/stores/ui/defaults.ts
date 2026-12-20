import type {
  MiniButtonId,
  MiniButtonSlots,
  PlayerButtonId,
  PlayerButtonSlots,
} from "./playerButtons";
import {
  defaultMiniButtons,
  defaultPlayerButtonSlots,
  miniButtonOrder,
  playerButtonOrder,
} from "./playerButtons";
import type { ThemeName } from "./themes";

export type Density = "compact" | "comfortable" | "spacious";
export type CoverStyle = "square" | "soft" | "rounded";
export type AutoWaveSource = "playlist" | "personal";

export type LyricsSource = "auto" | "lrclib" | "netease" | "kugou" | "qqmusic" | "genius" | "yandex";

export type LyricsFont = "sans" | "serif" | "mono" | "custom";
export type LyricsAlign = "left" | "center" | "right";
export type LyricsBackdrop = "cover" | "gradient" | "solid";
export type LyricsHighlight = "white" | "accent" | "karaoke";
export type LyricsAnnotationMark = "off" | "underline" | "dot" | "tint";
export const lyricsToolLabels = {
  clip: "Клип на фоне", refresh: "Обновить текст", menu: "Меню трека",
  settings: "Вид текста", fullscreen: "Полный экран", artwork: "Обложка в тексте", close: "Закрыть текст",
};
export type LyricsToolId = keyof typeof lyricsToolLabels;
export const lyricsToolOrder = Object.keys(lyricsToolLabels) as LyricsToolId[];

export type DiscordStatusTitle = "track" | "artist" | "app";

export const MAX_MUSIC_VIDEO_BLUR = 16;
export const DEFAULT_DISCORD_CLIENT_ID = "1575203322128891924";

export interface InterfaceSettings {
  backgroundMode: 'matte' | 'beauty';
  metalRenderer: 'css' | 'webgl';
  metalQuality: 'maximum' | 'balanced' | 'optimized';
  metalAccent: string;
  metalContrast: number;
  metalSpeed: number;
  metalDepth: number;
  metalGrain: number;
  metalSeed: number;
  liquidTint: import('./appearancePresets').MetalTint;
  liquidMetal: boolean;
  liquidMotion: boolean;
  liquidParallax: boolean;
  liquidIntensity: number;
  liquidSpeed: number;
  theme: ThemeName;
  accent: string;
  customBackground: string;
  customSurface: string;
  customSurface2: string;
  customText: string;
  radius: number;
  density: Density;
  homeWavePinned: boolean;
  waveCoverColors: boolean;
  waveEdgeColor: string;
  waveFoldColor: string;
  waveCoreColor: string;
  sidebarWidth: number;
  searchWidth: number;
  pagePadding: number;
  cardSize: number;
  textScale: number;
  coverStyle: CoverStyle;
  glass: boolean;
  glassBlur: number;
  economyMode: boolean;
  animations: boolean;
  thinScrollbar: boolean;
  showPlaylistCovers: boolean;
  showPlayerArtwork: boolean;
  playerButtons: PlayerButtonSlots;
  playerInlineButtons: PlayerButtonSlots;
  playerInlineOrder: PlayerButtonId[];
  miniButtons: MiniButtonSlots;
  playerOrder: PlayerButtonId[];
  miniOrder: MiniButtonId[];
  playerLayout: "classic" | "inline";
  playerHeight: number;
  playerCoverSize: number;
  playerIconSize: number;
  playerGap: number;
  playerSidePadding: number;
  playerProgressWidth: number;
  playerProgressThickness: number;
  playerShowTimes: boolean;
  playerRemainingTime: boolean;
  playerEditMode: boolean;
  playerMetaWidth: number;
  miniLayout: "classic" | "cover";
  miniShowTime: boolean;
  miniPinned: boolean;
  miniLyricsVisible: boolean;
  miniVisualizer: boolean;
  miniHoverControls: boolean;
  miniOpacity: number;
  miniCoverSize: number;
  miniIconSize: number;
  miniGap: number;
  miniPadding: number;
  miniVolumeSlider: boolean;
  miniWidth: number;
  miniHeight: number;
  playerVisualizer: boolean;
  musicVideoBackground: boolean;
  musicVideoBlur: number;
  lyricsFontSize: number;
  lyricsLineHeight: number;
  lyricsWeight: number;
  lyricsFont: LyricsFont;
  lyricsFontCustom: string;
  lyricsBackgroundBlur: number;
  lyricsBackgroundOpacity: number;
  lyricsLineBlur: number;
  lyricsInactive: number;
  lyricsAlign: LyricsAlign;
  lyricsBackdrop: LyricsBackdrop;
  lyricsHighlight: LyricsHighlight;
  lyricsGlow: boolean;
  lyricsShowArtwork: boolean;
  lyricsToolsInline: boolean;
  lyricsToolOrder: LyricsToolId[];
  lyricsShowSourcePicker: boolean;
  clipLyricsPosition: "top" | "middle" | "bottom";
  clipLyricsSize: number;
  clipLyricsFont: "inherit" | "sans" | "serif" | "mono";
  lyricsMotion: boolean;
  lyricsFxEnabled: boolean;
  lyricsShowCredits: boolean;
  lyricsShowOrigin: boolean;
  lyricsAnnotations: boolean;
  lyricsAnnotationMark: LyricsAnnotationMark;
  lyricsSource: LyricsSource;
  togetherShowDock: boolean;
  discordEnabled: boolean;
  discordClientId: string;
  discordStatusTitle: DiscordStatusTitle;
  discordDetails: string;
  discordState: string;
  discordButtonLabel: string;
  discordDownloadButton: boolean;
  discordShowArtwork: boolean;
  discordShowTime: boolean;
  cacheEnabled: boolean;
  downloadDir: string;
  autoSkipDisliked: boolean;
  preferLocalFiles: boolean;
  crossfadeEnabled: boolean;
  crossfadeSeconds: number;
  trimSilence: boolean;
  autoWaveOnQueueEnd: boolean;
  autoWaveSource: AutoWaveSource;
  repeatPlaylistAlways: boolean;
  censorBypass: boolean;
  censorBadge: boolean;
  minimizeToTray: boolean;
  autoDislikeAi: boolean;
  skipAiTracks: boolean;
  resumeLastSession: boolean;
  resumeAutoplay: boolean;
}

export const defaultInterfaceSettings: InterfaceSettings = {
  backgroundMode: 'matte',
  metalRenderer: 'css',
  metalQuality: 'balanced',
  metalAccent: '#8b7cff',
  metalContrast: 125,
  metalSpeed: 35,
  metalDepth: 95,
  metalGrain: 12,
  metalSeed: 42,
  liquidTint: 'gold',
  liquidMetal: true,
  liquidMotion: true,
  liquidParallax: false,
  liquidIntensity: 55,
  liquidSpeed: 36,
  theme: "oled",
  accent: "#a879ed",
  customBackground: "#09090b",
  customSurface: "#151518",
  customSurface2: "#1c1c20",
  customText: "#f5f5f7",
  radius: 12,
  density: "comfortable",
  homeWavePinned: true,
  waveCoverColors: true,
  waveEdgeColor: '#884cde',
  waveFoldColor: '#e34491',
  waveCoreColor: '#ffc674',
  sidebarWidth: 236,
  searchWidth: 360,
  pagePadding: 40,
  cardSize: 150,
  textScale: 100,
  coverStyle: "soft",
  glass: true,
  glassBlur: 24,
  economyMode: false,
  animations: true,
  thinScrollbar: false,
  showPlaylistCovers: true,
  showPlayerArtwork: true,
  playerButtons: { ...defaultPlayerButtonSlots },
  playerInlineButtons: { ...defaultPlayerButtonSlots },
  playerInlineOrder: [...playerButtonOrder],
  miniButtons: { ...defaultMiniButtons },
  playerOrder: [...playerButtonOrder],
  miniOrder: [...miniButtonOrder],
  playerLayout: "classic",
  playerHeight: 78,
  playerCoverSize: 48,
  playerIconSize: 18,
  playerGap: 6,
  playerSidePadding: 16,
  playerProgressWidth: 100,
  playerProgressThickness: 4,
  playerShowTimes: true,
  playerRemainingTime: false,
  playerEditMode: false,
  playerMetaWidth: 260,
  miniLayout: "classic",
  miniShowTime: true,
  miniPinned: false,
  miniLyricsVisible: false,
  miniVisualizer: true,
  miniHoverControls: true,
  miniOpacity: 100,
  miniCoverSize: 38,
  miniIconSize: 15,
  miniGap: 6,
  miniPadding: 10,
  miniVolumeSlider: true,
  miniWidth: 396,
  miniHeight: 152,
  playerVisualizer: true,
  musicVideoBackground: false,
  musicVideoBlur: 2,
  lyricsFontSize: 36,
  lyricsLineHeight: 1.18,
  lyricsWeight: 700,
  lyricsFont: "sans",
  lyricsFontCustom: "",
  lyricsBackgroundBlur: 38,
  lyricsBackgroundOpacity: 48,
  lyricsLineBlur: 2.5,
  lyricsInactive: 32,
  lyricsAlign: "left",
  lyricsBackdrop: "cover",
  lyricsHighlight: "karaoke",
  lyricsGlow: true,
  lyricsShowArtwork: true,
  lyricsToolsInline: true,
  lyricsToolOrder: [...lyricsToolOrder],
  lyricsShowSourcePicker: true,
  clipLyricsPosition: "middle",
  clipLyricsSize: 26,
  clipLyricsFont: "inherit",
  lyricsMotion: true,
  lyricsFxEnabled: true,
  lyricsShowCredits: true,
  lyricsShowOrigin: true,
  lyricsAnnotations: true,
  lyricsAnnotationMark: "underline",
  lyricsSource: "auto",
  togetherShowDock: true,
  discordEnabled: true,
  discordClientId: DEFAULT_DISCORD_CLIENT_ID,
  discordStatusTitle: "track",
  discordDetails: "{title}",
  discordState: "{artist}",
  discordButtonLabel: "Открыть трек",
  discordDownloadButton: true,
  discordShowArtwork: true,
  discordShowTime: true,
  cacheEnabled: true,
  downloadDir: "",
  autoSkipDisliked: true,
  preferLocalFiles: true,
  crossfadeEnabled: true,
  crossfadeSeconds: 4,
  trimSilence: false,
  autoWaveOnQueueEnd: true,
  autoWaveSource: "playlist",
  repeatPlaylistAlways: false,
  censorBypass: true,
  censorBadge: true,
  minimizeToTray: true,
  autoDislikeAi: false,
  skipAiTracks: false,
  resumeLastSession: true,
  resumeAutoplay: true,
};
