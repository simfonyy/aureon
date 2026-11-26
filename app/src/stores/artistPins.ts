import { ref, watch } from "vue";
import { defineStore } from "pinia";
import { Notify } from "quasar";
import type { Artist } from "@/api/types";
import { useAuthStore } from "./auth";

export const useArtistPins = defineStore("artistPins", () => {
  const auth = useAuthStore();
  const artists = ref<Artist[]>([]);
  const key = () => auth.profile ? `aureon.artistPins.${auth.profile.uid}` : null;

  watch(key, value => {
    artists.value = [];
    if (!value) return;
    try {
      const saved = JSON.parse(localStorage.getItem(value) || "[]");
      if (Array.isArray(saved)) artists.value = saved.filter(row =>
        row && typeof row.id === "string" && typeof row.name === "string");
    } catch {}
  }, { immediate: true, flush: "sync" });

  function has(id: string) {
    return artists.value.some(artist => artist.id === id);
  }

  function toggle(artist: Artist) {
    const storageKey = key();
    if (!storageKey) return;
    const next = has(artist.id)
      ? artists.value.filter(row => row.id !== artist.id)
      : [{ id: artist.id, name: artist.name, cover_url: artist.cover_url }, ...artists.value];
    try {
      localStorage.setItem(storageKey, JSON.stringify(next));
      artists.value = next;
    } catch {
      Notify.create({ message: "Не удалось сохранить закреплённых артистов" });
    }
  }

  return { artists, has, toggle };
});
