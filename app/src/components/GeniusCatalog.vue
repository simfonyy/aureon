<template>
  <q-page class="scroll-page catalog-page genius-catalog" :style="paletteStyle">
    <div v-if="!genius.ready" class="catalog-scroll genius-off">
      <h1 class="h1">Genius</h1>
      <p>Включи Genius и добавь токен, чтобы открыть страницу артиста.</p>
      <router-link class="btn" to="/settings?section=genius">Настроить Genius</router-link>
    </div>
    <div v-else-if="!person && loading" class="flex flex-center" style="height: 300px">
      <q-spinner size="26px" color="primary" />
    </div>
    <div v-else-if="!person" class="catalog-scroll genius-off">
      <p>{{ error || "Не удалось загрузить страницу" }}</p>
      <button class="btn" type="button" @click="load(true)">Повторить</button>
    </div>
    <q-virtual-scroll
      v-else
      :key="person.id"
      class="catalog-scroll track-virtual"
      :items="shown"
      :virtual-scroll-item-size="60"
      :virtual-scroll-slice-size="24"
    >
      <template #before>
        <header class="page-head artist-head" :class="{ 'has-portrait': portrait }">
          <button
            v-if="portrait"
            type="button"
            class="catalog-portrait"
            :aria-label="'Открыть фото ' + person.name"
            @click="viewerOpen = true"
          >
            <img decoding="async" :src="portrait" alt="" @error="portraitIndex++" />
            <span class="catalog-zoom">
              <Icon name="maximize" :size="15" />
              <span v-if="photos.length > 1">{{ photos.length }}</span>
            </span>
          </button>
          <div class="head-info">
            <div class="head-kind">
              <button type="button" class="more-link" @click="goBack">
                <Icon name="chevronLeft" :size="14" /> Назад
              </button>
              <span class="genius-wordmark">Genius</span>
              <span v-if="roleLabel">{{ roleLabel }}</span>
            </div>
            <h1 class="head-title" :style="{ '--title-units': person.name?.length || 1 }" :title="person.name">
              {{ person.name }}<span v-if="person.verified" class="genius-check" title="Подтверждённый аккаунт">
                <Icon name="check" :size="14" :width="3" />
              </span>
            </h1>
            <div class="head-meta">
              <span v-if="person.followers">
                {{ person.followers.toLocaleString("ru-RU") }}
                {{ pluralWord(person.followers, "подписчик", "подписчика", "подписчиков") }}
              </span>
              <span v-if="person.iq">{{ person.iq.toLocaleString("ru-RU") }} IQ</span>
              <span v-if="person.songs.length">{{ plural(person.songs.length, "трек", "трека", "треков") }}</span>
            </div>
            <button
              v-if="person.description"
              class="artist-about"
              type="button"
              :class="{ expanded: showBio }"
              :aria-expanded="showBio"
              :title="showBio ? 'Свернуть' : 'Читать дальше'"
              @click="showBio = !showBio"
            >{{ person.description }}</button>
            <div class="head-actions">
              <button class="btn-solid" type="button" @click="open(person.url)">
                <Icon name="globe" :size="16" /> <span>На Genius</span>
              </button>
              <button class="icon-btn" type="button" title="Скопировать ссылку" @click="copyLink">
                <Icon name="copy" :size="18" />
              </button>
              <button class="icon-btn" type="button" title="Обновить" :disabled="loading" @click="load(true)">
                <q-spinner v-if="loading" size="17px" />
                <Icon v-else name="repeat" :size="18" />
              </button>
              <button v-if="person.socials.length || person.alternate_names.length || photos.length" class="icon-btn" type="button" title="Ещё">
                <Icon name="moreH" :size="18" />
                <q-menu class="menu" anchor="bottom left" self="top left">
                  <div class="menu-body links-menu">
                    <button v-if="photos.length" class="menu-item" type="button" v-close-popup @click="viewerOpen = true">
                      <Icon name="maximize" :size="16" /> Открыть фото
                    </button>
                    <div v-if="person.socials.length" class="menu-label">Соцсети</div>
                    <button
                      v-for="social in person.socials"
                      :key="social.url"
                      class="menu-item"
                      type="button"
                      :title="social.url"
                      v-close-popup
                      @click="open(social.url)"
                    >
                      <Icon :name="iconFor(social.kind)" :size="16" />
                      <span class="col ellipsis">{{ social.handle || social.kind }}</span>
                    </button>
                    <div v-if="person.alternate_names.length" class="menu-label">Другие имена</div>
                    <div v-for="name in person.alternate_names" :key="name" class="menu-item">
                      <span class="col ellipsis">{{ name }}</span>
                    </div>
                  </div>
                </q-menu>
              </button>
            </div>
          </div>
        </header>
        <p v-if="error" role="alert" class="t-13 dim">{{ error }}</p>
        <div class="section-head">
          <h2 class="h2">{{ all ? "Все треки" : "Треки" }}</h2>
          <div v-if="all" class="section-head-actions">
            <label class="field genius-filter">
              <Icon name="search" :size="15" />
              <input v-model="query" type="search" placeholder="Найти трек" aria-label="Найти трек" />
            </label>
            <button class="more-link" type="button" @click="byTitle = !byTitle">
              <Icon name="filter" :size="15" />
              {{ byTitle ? "По названию" : "По популярности" }}
            </button>
          </div>
          <button v-else-if="person.songs.length > previewSize" class="more-link" type="button" @click="openAllSongs">
            Все треки <Icon name="chevronRight" :size="15" />
          </button>
        </div>
        <p v-if="!person.songs.length" class="dim t-13">На Genius пока нет треков этого артиста.</p>
        <p v-else-if="!shown.length" class="dim t-13">Ничего не нашлось по запросу «{{ query }}».</p>
      </template>
      <template #default="{ item, index }">
        <div :key="item.id" class="genius-track">
          <span class="genius-index">{{ index + 1 }}</span>
          <button class="genius-song" type="button" :title="'Открыть на Genius · ' + item.title" @click="open(item.url)">
            <span class="cover">
              <img v-if="item.art" :src="item.art" alt="" loading="lazy" decoding="async" />
              <Icon v-else name="note" :size="18" />
            </span>
            <span class="genius-song-info">
              <strong class="ellipsis">{{ item.title }}</strong>
              <span class="dim ellipsis">{{ item.artist }}</span>
            </span>
          </button>
          <button type="button" class="icon-btn" title="Найти в Яндекс Музыке" @click="searchInApp(item)">
            <Icon name="search" :size="16" />
          </button>
          <button type="button" class="icon-btn" title="Открыть разбор на Genius" @click="open(item.url)">
            <Icon name="globe" :size="16" />
          </button>
          <q-menu context-menu touch-position class="menu">
            <div class="menu-body">
              <button type="button" class="menu-item" v-close-popup @click="open(item.url)">
                <Icon name="globe" :size="17" /> Открыть разбор на Genius
              </button>
              <button type="button" class="menu-item" v-close-popup @click="searchInApp(item)">
                <Icon name="search" :size="17" /> Найти в Яндекс Музыке
              </button>
            </div>
          </q-menu>
        </div>
      </template>
    </q-virtual-scroll>
    <ImageViewer v-if="person" v-model:open="viewerOpen" :images="photos" :title="person.name" />
  </q-page>
</template>

<script setup lang="ts">
import { computed, ref, watch } from "vue";
import { useRoute, useRouter } from "vue-router";
import { Notify } from "quasar";
import Icon from "@/components/Icon.vue";
import ImageViewer from "@/components/ImageViewer.vue";
import { api } from "@/api/client";
import type { GeniusArtist, GeniusHit } from "@/api/types";
import { plural, pluralWord } from "@/lib/format";
import { useGeniusStore } from "@/stores/genius";

import { useCoverPalette } from "@/composables/useCoverPalette";

const props = defineProps<{ all: boolean }>();
const route = useRoute();
const router = useRouter();
const genius = useGeniusStore();

const person = ref<GeniusArtist | null>(null);
const loading = ref(false);
const error = ref("");
const viewerOpen = ref(false);
const previewSize = 10;
const showBio = ref(false);
const query = ref("");
const byTitle = ref(false);
const id = computed(() => Number(route.params.id) || 0);
const roleLabel = computed(() => String(route.query.role || ""));
const photos = computed(() => [...new Set(
  [person.value?.image, person.value?.header].filter((src): src is string => Boolean(src)),
)]);
const portraitIndex = ref(0);
const portrait = computed(() => photos.value[portraitIndex.value]);
const { style: paletteStyle } = useCoverPalette(portrait);
const collator = new Intl.Collator("ru", { numeric: true, sensitivity: "base" });
const shown = computed(() => {
  const songs = person.value?.songs ?? [];
  if (!props.all) return songs.slice(0, previewSize);
  const needle = query.value.trim().toLowerCase();
  const list = needle ? songs.filter(song => (song.title + " " + song.artist).toLowerCase().includes(needle)) : songs;
  return byTitle.value ? [...list].sort((a, b) => collator.compare(a.title, b.title)) : list;
});

const SOCIAL_ICONS: Record<string, string> = {
  instagram: "instagram",
  twitter: "twitter",
  x: "twitter",
  facebook: "facebook",
  youtube: "youtube",
  soundcloud: "soundcloud",
  spotify: "spotify",
  vk: "vk",
  telegram: "telegram",
  tiktok: "tiktok",
};

function iconFor(kind: string): string {
  return SOCIAL_ICONS[kind.toLowerCase()] ?? "globe";
}

let request = 0;
async function load(force = false) {
  const current = ++request;
  const key = id.value;
  if (!force) {
    person.value = null;
    viewerOpen.value = false;
    query.value = "";
    showBio.value = false;
  }
  loading.value = false;
  error.value = "";
  if (!genius.ready || !key) return;
  loading.value = true;
  try {
    const data = await api.geniusArtist(genius.token.trim(), key, force);
    if (request === current) {
      person.value = data;
      portraitIndex.value = 0;
    }
  } catch (cause) {
    if (request === current) error.value = cause instanceof Error ? cause.message : String(cause);
  } finally {
    if (request === current) loading.value = false;
  }
}

function open(url: string) {
  if (url) void api.openExternal(url);
}

async function copyLink() {
  const url = person.value?.url;
  if (!url) return;
  try {
    await navigator.clipboard.writeText(url);
    Notify.create({ message: "Ссылка скопирована" });
  } catch {
    Notify.create({ type: "negative", message: "Не вышло скопировать" });
  }
}

function searchInApp(song: GeniusHit) {
  const query = [song.title, song.artist].filter(Boolean).join(" ");
  void router.push({ path: "/search", query: { q: query } });
}

function openAllSongs() {
  void router.push({
    name: "genius-songs",
    params: { id: String(id.value) },
    query: route.query.role ? { role: String(route.query.role) } : {},
  });
}

function goBack() {
  if (window.history.length > 1) router.back();
  else void router.push("/");
}

watch([id, () => genius.ready, () => genius.token], () => void load(), { immediate: true });
</script>

<style scoped>
.genius-off { overflow-wrap: anywhere; }
.genius-off .btn { text-decoration: none; }
.genius-wordmark { color: var(--fg); font-weight: 680; }
.genius-check {
  display: inline-grid;
  margin-left: 9px;
  width: 22px;
  height: 22px;
  place-items: center;
  background: #fff366;
  border-radius: 50%;
  color: #171717;
  vertical-align: middle;
}
.genius-catalog .artist-about {
  border: 0;
  padding: 0;
  background: transparent;
  cursor: pointer;
  text-align: left;
  overflow-wrap: anywhere;
}
.genius-catalog .artist-about.expanded { display: block; white-space: pre-line; }
.genius-catalog .h2 { margin: 0; }
.genius-filter { width: min(220px, 100%); min-width: 0; height: 34px; }
.genius-filter input { min-width: 0; }
.genius-track, .genius-song { display: flex; align-items: center; min-width: 0; }
.genius-track {
  height: 60px;
  gap: 8px;
  padding: 0 8px;
  border-radius: var(--radius);
}
.genius-track:is(:hover, :focus-within) { background: var(--surface); }
.genius-track .icon-btn { flex-shrink: 0; }
.genius-index {
  flex: 0 0 32px;
  text-align: center;
  color: var(--fg-dim);
  font-size: 12px;
  font-variant-numeric: tabular-nums;
}
.genius-song {
  flex: 1;
  gap: 14px;
  text-align: left;
  padding: 0;
  border: 0;
  background: transparent;
  cursor: pointer;
}
.genius-song .cover { width: 42px; height: 42px; }
.genius-song-info { display: grid; gap: 4px; min-width: 0; font-size: calc(12px * var(--text-scale, 1)); }
.genius-song-info strong { font-size: calc(14px * var(--text-scale, 1)); font-weight: 600; }
@container catalog (max-width: 500px) {
  .genius-index { display: none; }
  .genius-song { gap: 9px; }
  .genius-track { gap: 3px; padding-inline: 0; }
}
</style>
