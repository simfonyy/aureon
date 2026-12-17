import { defineStore } from "pinia";
import { toRaw } from "vue";
import { isPlayEvent, MIN_PLAY_SECONDS, type PlayEvent } from "@/lib/listeningReport";
import type { Track } from "@/api/types";
import { artistNames } from "@/lib/format";

export type { PlayEvent, RankRow } from "@/lib/listeningReport";

const KEY = "mashiro.stats";
const LIMIT = 4000;

function load(): PlayEvent[] {
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return [];
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.slice(-LIMIT).filter(isPlayEvent);
  } catch {
    return [];
  }
}

let saveTimer: number | null = null;

export const useStatsStore = defineStore("stats", {
  state: () => ({
    events: load(),
    activeId: "" as string,
  }),

  getters: {
    latestCounted: state => (state.events.at(-1)?.seconds ?? 0) >= MIN_PLAY_SECONDS,
    countedEvents(): PlayEvent[] {
      const limit = this.events.length - (this.latestCounted ? 0 : 1);
      const events = toRaw(this.events);
      const result: PlayEvent[] = [];
      for (let i = 0; i < limit; i++) {
        if (events[i].seconds >= MIN_PLAY_SECONDS) result.push(events[i]);
      }
      return result;
    },
  },

  actions: {
    persist(force = false) {
      if (saveTimer !== null && !force) return;
      const write = () => {
        saveTimer = null;
        try {
          localStorage.setItem(KEY, JSON.stringify(toRaw(this.events)));
        } catch {
          this.events = this.events.slice(-1000);
        }
      };
      if (force) {
        if (saveTimer !== null) window.clearTimeout(saveTimer);
        write();
        return;
      }
      saveTimer = window.setTimeout(write, 4000);
    },

    begin(track: Track) {
      const last = this.events[this.events.length - 1];
      if (last && last.id === track.id && Date.now() - last.at < 4000) {
        this.activeId = track.id;
        return;
      }
      this.events.push({
        id: track.id,
        title: track.title,
        artist: artistNames(track.artists),
        artistId: track.artists[0]?.id ?? "",
        cover: track.cover_url,
        at: Date.now(),
        seconds: 0,
      });
      if (this.events.length > LIMIT)
        this.events = this.events.slice(-Math.floor(LIMIT * 0.8));
      this.activeId = track.id;
      this.persist(true);
    },

    tick(seconds: number) {
      if (!(seconds > 0) || seconds > 6) return;
      const last = this.events[this.events.length - 1];
      if (!last || (this.activeId && last.id !== this.activeId)) return;
      last.seconds += seconds;
      this.persist();
    },

    clear() {
      this.events = [];
      this.activeId = "";
      this.persist(true);
    },
  },
});
