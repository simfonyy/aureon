import { defineStore } from "pinia";
import { restoreSettings, restorePlayerLayout, restoreBackgroundMode } from './persistence';
import { themePalettes } from './themes';
import { metalTints } from './appearancePresets';
import { upgradeMetalPreset } from './proceduralPresets';
import { applyInterfaceSettings } from "./apply";
import type { InterfaceSettings } from "./defaults";
import {
  DEFAULT_DISCORD_CLIENT_ID,
  MAX_MUSIC_VIDEO_BLUR,
  defaultInterfaceSettings,
  lyricsToolOrder,
} from "./defaults";
import type {
  MiniButtonId,
  PlayerButtonId,
  PlayerZone,
} from "./playerButtons";
import {
  defaultMiniButtons,
  defaultPlayerButtonSlots,
  miniButtonOrder,
  playerButtonOrder,
} from "./playerButtons";

export type {
  MiniButtonId,
  MiniButtonSlots,
  PlayerButtonId,
  PlayerButtonSlots,
  PlayerZone,
} from "./playerButtons";
export {
  defaultMiniButtons,
  defaultPlayerButtonSlots,
  miniButtonCatalog,
  miniButtonOrder,
  playerButtonCatalog,
  playerButtonOrder,
} from "./playerButtons";

export type { CoverStyle, Density, InterfaceSettings } from "./defaults";
export {
  DEFAULT_DISCORD_CLIENT_ID,
  defaultInterfaceSettings,
} from "./defaults";
export type { Palette, ThemeName } from "./themes";
export { accentColors, themeNames, themePalettes } from "./themes";

const STORAGE_KEY = "mashiro.interface";

const lockedMiniButtons = new Set<MiniButtonId>(["prev", "play", "next"]);

function sanitizeOrder<T extends string>(
  saved: unknown,
  canonical: readonly T[],
): T[] {
  const known = new Set<string>(canonical);
  const seen = new Set<string>();
  const out: T[] = [];

  if (Array.isArray(saved)) {
    for (const id of saved) {
      if (typeof id === "string" && known.has(id) && !seen.has(id)) {
        seen.add(id);
        out.push(id as T);
      }
    }
  }
  for (const id of canonical) {
    if (!seen.has(id)) out.push(id);
  }
  return out;
}

function restorePlayerSlots(saved: unknown) {
  const slots = restoreSettings(defaultPlayerButtonSlots, saved);
  for (const id of playerButtonOrder) {
    if (!["left", "center", "right", "off"].includes(slots[id])) slots[id] = defaultPlayerButtonSlots[id];
  }
  slots.play = "center";
  return slots;
}

function buttonKeys(layout: InterfaceSettings["playerLayout"]) {
  return layout === "inline"
    ? { slots: "playerInlineButtons", order: "playerInlineOrder" } as const
    : { slots: "playerButtons", order: "playerOrder" } as const;
}

function load(): InterfaceSettings {
  try {
    const saved = JSON.parse(
      localStorage.getItem(STORAGE_KEY) || "{}",
    ) as Partial<InterfaceSettings>;
    const merged = restoreSettings(defaultInterfaceSettings, saved);
    const colorKeys = ['waveEdgeColor', 'waveFoldColor', 'waveCoreColor'] as const;
    for (const key of colorKeys) {
      if (!/^#[a-f0-9]{6}$/i.test(merged[key])) merged[key] = defaultInterfaceSettings[key];
    }
    if (typeof saved.waveCoverColors !== 'boolean' && colorKeys.some(key =>
      merged[key].toLowerCase() !== defaultInterfaceSettings[key].toLowerCase())) merged.waveCoverColors = false;
    merged.backgroundMode = restoreBackgroundMode(saved);
    if (!["top", "middle", "bottom"].includes(merged.clipLyricsPosition)) merged.clipLyricsPosition = "middle";
    if (!["inherit", "sans", "serif", "mono"].includes(merged.clipLyricsFont)) merged.clipLyricsFont = "inherit";
    merged.clipLyricsSize = Math.min(60, Math.max(16, Math.round(merged.clipLyricsSize)));
    if (merged.theme !== 'custom' && !Object.hasOwn(themePalettes, merged.theme)) merged.theme = defaultInterfaceSettings.theme;
    if (!['css','webgl'].includes(merged.metalRenderer)) merged.metalRenderer='css';
    if (!['maximum','balanced','optimized'].includes(merged.metalQuality)) merged.metalQuality='balanced';
    if (!/^#[\da-f]{6}$/i.test(merged.metalAccent)) merged.metalAccent='#8b7cff';
    for (const [key,min,max] of [['metalContrast',50,220],['metalSpeed',5,100],['metalDepth',20,250],['metalGrain',0,100],['metalSeed',0,99999]] as const) {
      merged[key]=typeof merged[key]==='number'&&Number.isFinite(merged[key])?Math.max(min,Math.min(max,Math.round(merged[key]))):defaultInterfaceSettings[key];
    }
    if (!Object.hasOwn(metalTints, merged.liquidTint)) merged.liquidTint = defaultInterfaceSettings.liquidTint;
    for (const key of ["liquidMetal", "liquidMotion", "liquidParallax"] as const) {
      if (typeof merged[key] !== "boolean") merged[key] = defaultInterfaceSettings[key];
    }
    for (const [key, min, max] of [["liquidIntensity", 15, 100], ["liquidSpeed", 25, 45]] as const) {
      merged[key] = typeof merged[key] === "number" && Number.isFinite(merged[key])
        ? Math.max(min, Math.min(max, merged[key])) : defaultInterfaceSettings[key];
    }
    merged.playerButtons = restorePlayerSlots(merged.playerButtons);
    merged.playerInlineButtons = restorePlayerSlots(saved.playerInlineButtons ?? merged.playerButtons);
    if (merged.playerLayout !== "inline") merged.playerLayout = "classic";
    if (merged.miniLayout !== "cover") merged.miniLayout = "classic";
    for (const [key, min, max] of [
      ["miniWidth", 300, 720], ["miniHeight", 120, 420], ["miniOpacity", 40, 100],
      ["miniCoverSize", 24, 72], ["miniIconSize", 11, 24], ["miniPadding", 2, 26], ["miniGap", 0, 18],
    ] as const) {
      merged[key] = Math.min(max, Math.max(min, Math.round(merged[key])));
    }
    merged.miniButtons = restoreSettings(defaultMiniButtons, merged.miniButtons);
    merged.playerOrder = sanitizeOrder(merged.playerOrder, playerButtonOrder);
    merged.miniOrder = sanitizeOrder(merged.miniOrder, miniButtonOrder);
    if (saved.miniLayout === undefined) {
      merged.miniOrder.sort((a, b) => Number(lockedMiniButtons.has(b)) - Number(lockedMiniButtons.has(a)));
    }
    merged.lyricsToolOrder = sanitizeOrder(merged.lyricsToolOrder, lyricsToolOrder);
    merged.playerEditMode = false;
    merged.playerInlineOrder = sanitizeOrder(saved.playerInlineOrder ?? merged.playerOrder, playerButtonOrder);
    merged.miniButtons.play = true;
    merged.miniButtons.prev = true;
    merged.miniButtons.next = true;
    if (["", "1532382113821753354", "1552613649515020348"].includes(merged.discordClientId.trim())) {
      merged.discordClientId = DEFAULT_DISCORD_CLIENT_ID;
    }
    if (!["track", "artist", "app"].includes(merged.discordStatusTitle)) {
      merged.discordStatusTitle = defaultInterfaceSettings.discordStatusTitle;
    }
    merged.musicVideoBlur = Math.round(Math.min(MAX_MUSIC_VIDEO_BLUR, Math.max(0, merged.musicVideoBlur)));
    upgradeMetalPreset(merged);
    return merged;
  } catch {
    return structuredClone(defaultInterfaceSettings);
  }
}

export const useUiStore = defineStore("ui", {
  state: () => ({
    settings: load(),
    snapshot: null as InterfaceSettings | null,
  }),

  getters: {
    motionEnabled: ({ settings }) => settings.animations && !settings.economyMode,
    videoBackgroundEnabled: ({ settings }) => settings.musicVideoBackground && !settings.economyMode,
  },

  actions: {
    apply() {
      applyInterfaceSettings(this.settings);
      try {
        const persisted = { ...this.settings };
        if (this.snapshot && this.settings.playerEditMode) restorePlayerLayout(persisted, this.snapshot);
        localStorage.setItem(STORAGE_KEY, JSON.stringify(persisted));
      } catch {}
    },

    set<K extends keyof InterfaceSettings>(
      key: K,
      value: InterfaceSettings[K],
    ) {
      this.settings[key] = value;
      this.apply();
    },

    beginEdit() {
      this.snapshot = JSON.parse(
        JSON.stringify(this.settings),
      ) as InterfaceSettings;
    },

    finishEdit() {
      this.snapshot = null;
      this.settings.playerEditMode = false;
      this.apply();
    },

    cancelEdit() {
      if (this.snapshot) restorePlayerLayout(this.settings, this.snapshot);
      this.snapshot = null;
      this.settings.playerEditMode = false;
      this.apply();
    },

    togglePlayerEdit(on?: boolean) {
      const next = on ?? !this.settings.playerEditMode;
      if (!next) {
        this.finishEdit();
        return;
      }
      if (this.settings.playerEditMode) return;
      this.beginEdit();
      this.settings.playerEditMode = true;
      this.apply();
    },

    playerZone(id: PlayerButtonId): PlayerZone {
      if (id === "play") return "center";
      return this.settings[buttonKeys(this.settings.playerLayout).slots][id] ?? "off";
    },

    playerZoneButtons(zone: PlayerZone): PlayerButtonId[] {
      return this.playerOrderList().filter(
        (id) => this.playerZone(id) === zone,
      );
    },

    playerOrderList(): PlayerButtonId[] {
      return sanitizeOrder(this.settings[buttonKeys(this.settings.playerLayout).order], playerButtonOrder);
    },

    miniOrderList(): MiniButtonId[] {
      return sanitizeOrder(this.settings.miniOrder, miniButtonOrder);
    },

    movePlayerButton(id: PlayerButtonId, zone: PlayerZone, index: number) {
      if (!playerButtonOrder.includes(id) || (id === "play" && zone !== "center")) return;
      const keys = buttonKeys(this.settings.playerLayout);

      const wasIn = this.playerZone(id);
      const order = this.playerOrderList().filter((x) => x !== id);

      const inZone = order.filter((x) => this.playerZone(x) === zone);
      const raw = Number.isFinite(index) ? Math.round(index) : inZone.length;
      const clamped = Math.max(0, Math.min(raw, inZone.length));

      let at: number;
      if (!inZone.length) {
        at = order.length;
      } else if (clamped < inZone.length) {
        at = order.indexOf(inZone[clamped]);
      } else {
        at = order.indexOf(inZone[inZone.length - 1]) + 1;
      }

      order.splice(at, 0, id);

      if (wasIn !== zone) this.settings[keys.slots][id] = zone;
      this.settings[keys.order] = order;
      this.apply();
    },

    moveMiniButton(id: MiniButtonId, index: number) {
      const order = this.miniOrderList().filter((x) => x !== id);
      const raw = Number.isFinite(index) ? Math.round(index) : order.length;
      const clamped = Math.max(0, Math.min(raw, order.length));
      order.splice(clamped, 0, id);
      this.settings.miniOrder = order;
      this.apply();
    },

    setPlayerZone(id: PlayerButtonId, zone: PlayerZone) {
      if (id === "play" || !playerButtonOrder.includes(id)) return;
      this.settings[buttonKeys(this.settings.playerLayout).slots][id] = zone;
      this.apply();
    },

    activeMiniButtons(): MiniButtonId[] {
      return this.miniOrderList().filter(
        (id) => lockedMiniButtons.has(id) || this.settings.miniButtons[id],
      );
    },

    setMiniButton(id: MiniButtonId, on: boolean) {
      if (lockedMiniButtons.has(id)) return;
      this.settings.miniButtons = { ...this.settings.miniButtons, [id]: on };
      this.apply();
    },

    resetPlayerButtons() {
      const keys = buttonKeys(this.settings.playerLayout);
      this.settings[keys.slots] = { ...defaultPlayerButtonSlots };
      this.settings[keys.order] = [...playerButtonOrder];
      this.apply();
    },

    resetPlayerLayout(includeButtons = false) {
      const d = defaultInterfaceSettings;
      this.settings.playerHeight = d.playerHeight;
      this.settings.playerCoverSize = d.playerCoverSize;
      this.settings.playerIconSize = d.playerIconSize;
      this.settings.playerGap = d.playerGap;
      this.settings.playerSidePadding = d.playerSidePadding;
      this.settings.playerProgressWidth = d.playerProgressWidth;
      this.settings.playerProgressThickness = d.playerProgressThickness;
      this.settings.playerShowTimes = d.playerShowTimes;
      this.settings.playerMetaWidth = d.playerMetaWidth;
      if (includeButtons) {
        this.settings.showPlayerArtwork = d.showPlayerArtwork;
        this.resetPlayerButtons();
      } else {
        this.apply();
      }
    },

    resetMiniLayout() {
      const d = defaultInterfaceSettings;
      this.settings.miniLayout = d.miniLayout;
      this.settings.miniButtons = { ...defaultMiniButtons };
      this.settings.miniOrder = [...miniButtonOrder];
      this.settings.miniOpacity = d.miniOpacity;
      this.settings.miniCoverSize = d.miniCoverSize;
      this.settings.miniIconSize = d.miniIconSize;
      this.settings.miniGap = d.miniGap;
      this.settings.miniPadding = d.miniPadding;
      this.settings.miniVolumeSlider = d.miniVolumeSlider;
      this.settings.miniShowTime = d.miniShowTime;
      this.settings.miniVisualizer = d.miniVisualizer;
      this.settings.miniHoverControls = d.miniHoverControls;
      this.settings.miniWidth = d.miniWidth;
      this.settings.miniPinned = d.miniPinned;
      this.settings.miniLyricsVisible = d.miniLyricsVisible;
      this.settings.miniHeight = d.miniHeight;
      this.apply();
    },

    useCustomTheme() {
      this.settings.theme = "custom";
      this.apply();
    },

    reset() {
      this.settings = { ...defaultInterfaceSettings };
      this.apply();
    },

    resetLyrics() {
      const d = defaultInterfaceSettings;
      this.settings.lyricsFontSize = d.lyricsFontSize;
      this.settings.lyricsLineHeight = d.lyricsLineHeight;
      this.settings.lyricsWeight = d.lyricsWeight;
      this.settings.lyricsFont = d.lyricsFont;
      this.settings.lyricsBackgroundBlur = d.lyricsBackgroundBlur;
      this.settings.lyricsBackgroundOpacity = d.lyricsBackgroundOpacity;
      this.settings.lyricsLineBlur = d.lyricsLineBlur;
      this.settings.lyricsInactive = d.lyricsInactive;
      this.settings.lyricsAlign = d.lyricsAlign;
      this.settings.lyricsBackdrop = d.lyricsBackdrop;
      this.settings.lyricsHighlight = d.lyricsHighlight;
      this.settings.lyricsGlow = d.lyricsGlow;
      this.settings.lyricsShowArtwork = d.lyricsShowArtwork;
      this.settings.lyricsToolsInline = d.lyricsToolsInline;
      this.settings.lyricsToolOrder = [...lyricsToolOrder];
      this.settings.lyricsShowSourcePicker = d.lyricsShowSourcePicker;
      this.settings.clipLyricsPosition = d.clipLyricsPosition;
      this.settings.clipLyricsSize = d.clipLyricsSize;
      this.settings.clipLyricsFont = d.clipLyricsFont;
      this.settings.lyricsMotion = d.lyricsMotion;
      this.settings.lyricsFxEnabled = d.lyricsFxEnabled;
      this.settings.lyricsShowCredits = d.lyricsShowCredits;
      this.settings.lyricsShowOrigin = d.lyricsShowOrigin;
      this.settings.lyricsAnnotations = d.lyricsAnnotations;
      this.settings.lyricsAnnotationMark = d.lyricsAnnotationMark;
      this.settings.lyricsSource = d.lyricsSource;
      this.apply();
    },
  },
});
