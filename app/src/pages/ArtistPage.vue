<template>
  <q-page class="scroll-page catalog-page artist-page" :style="paletteStyle">
    <q-scroll-area :key="id" class="scroll-page-area">
      <div class="scroll-page-inner">
        <div v-if="loading" class="flex flex-center" style="height: 300px">
          <q-spinner size="26px" color="primary" />
        </div>

        <template v-else-if="artist">
          <header class="page-head artist-head" :class="{ 'has-portrait': portrait }">
            <button
              v-if="portrait"
              class="catalog-portrait"
              type="button"
              :aria-label="'Открыть фото ' + artist.name"
              @click="openViewer"
            >
              <img decoding="async" :src="portrait" alt="" @error="portraitFailed = true" />
              <span class="catalog-zoom">
                <Icon name="maximize" :size="15" />
                <span v-if="coverImages.length > 1">{{ coverImages.length }}</span>
              </span>
            </button>
            <div class="head-info">
              <div class="head-kind">
                <button type="button" class="more-link" @click="infoOpen = true">
                  Об артисте <Icon name="chevronRight" :size="13" />
                </button>
                <button
                  v-if="normalizedLinks.length"
                  class="more-link"
                  type="button"
                >
                  <span>Ссылки и соцсети</span>
                  <Icon name="chevronDown" :size="12" />

                  <q-menu class="menu" anchor="bottom left" self="top left">
                    <div class="menu-body links-menu">
                      <template v-if="officialLinks.length">
                        <div class="menu-label">Официальные</div>
                        <div
                          v-for="link in officialLinks"
                          :key="link.href"
                          class="menu-item"
                          :title="link.href"
                          v-close-popup
                          @click="openLink(link.href)"
                        >
                          <Icon :name="iconForLink(link)" :size="16" />
                          <span class="col ellipsis">{{ link.title }}</span>
                        </div>
                      </template>

                      <template v-if="socialLinks.length">
                        <div class="menu-label">Соцсети</div>
                        <div
                          v-for="link in socialLinks"
                          :key="link.href"
                          class="menu-item"
                          :title="link.href"
                          v-close-popup
                          @click="openLink(link.href)"
                        >
                          <Icon :name="iconForLink(link)" :size="16" />
                          <span class="col ellipsis">{{ link.title }}</span>
                        </div>
                      </template>
                    </div>
                  </q-menu>
                </button>

              </div>
              <h1 class="head-title" :style="{ '--title-units': artist.name?.length || 1 }" :title="artist.name">
                {{ artist.name }}<AiTag :show="isAiArtistPage" />
              </h1>

              <div class="head-meta">
                <span v-if="artist.listeners">
                  {{ formatCount(artist.listeners) }}
                  {{
                    pluralWord(
                      artist.listeners,
                      "слушатель",
                      "слушателя",
                      "слушателей",
                    )
                  }}
                  в месяц
                </span>
                <span v-if="artist.likes">
                  {{ formatCount(artist.likes) }}
                  {{ pluralWord(artist.likes, "лайк", "лайка", "лайков") }}
                </span>
                <span v-if="artist.tracks_count">
                  {{ plural(artist.tracks_count, "трек", "трека", "треков") }}
                </span>
                <span v-if="artist.albums_count">
                  {{
                    plural(artist.albums_count, "альбом", "альбома", "альбомов")
                  }}
                </span>
              </div>

              <p v-if="artist.description" class="artist-about">{{ artist.description }}</p>
              <div class="head-actions">
                <button
                  class="btn-solid"
                  type="button"
                  :disabled="!popular.length"
                  @click="playPopular(0)"
                >
                  <Icon name="play" :size="15" />
                  <span>Слушать</span>
                </button>

                <button class="btn" type="button" title="Волна по артисту" @click="playArtistWave">
                  <Icon name="wave" :size="16" />
                  <span>Волна</span>
                </button>
                <button class="icon-btn" type="button" title="Перемешать" :disabled="!popular.length" @click="shufflePlay">
                  <Icon name="shuffle" :size="18" />
                </button>
                <button class="icon-btn" type="button" :aria-pressed="pins.has(artist.id)" :title="pins.has(artist.id) ? 'Открепить' : 'Закрепить'" @click="pins.toggle(artist)">
                  <Icon :name="pins.has(artist.id) ? 'pinOff' : 'pin'" :size="18" />
                </button>
                <button class="icon-btn" type="button" title="Ещё">
                  <Icon name="moreH" :size="18" />
                  <q-menu class="menu" anchor="bottom left" self="top left">
                    <div class="menu-body" style="min-width: 224px">
                      <div
                        class="menu-item"
                        :class="{ disabled: !popular.length }"
                        v-close-popup
                        @click="enqueuePopular"
                      >
                        <Icon name="addQueue" :size="17" />
                        <span>Популярное в очередь</span>
                      </div>
                      <div
                        class="menu-item"
                        v-close-popup
                        @click="openAllTracks"
                      >
                        <Icon name="library" :size="17" />
                        <span>Все треки артиста</span>
                      </div>
                      <div
                        v-if="coverImages.length"
                        class="menu-item"
                        v-close-popup
                        @click="openViewer"
                      >
                        <Icon name="maximize" :size="17" />
                        <span>{{
                          coverImages.length > 1
                            ? "Все фото артиста"
                            : "Открыть фото"
                        }}</span>
                      </div>
                    </div>
                  </q-menu>
                </button>
              </div>

            </div>
          </header>

          <template v-if="popular.length">
            <div class="section-head">
              <div class="h2">Популярное</div>
              <button class="more-link" type="button" @click="openAllTracks">
                <span>Все треки</span>
                <Icon name="chevronRight" :size="15" />
              </button>
            </div>

            <TrackRow
              v-for="(item, index) in popularPreview"
              :key="item.id + '-' + index"
              :track="item"
              :index="index"
              @play="playPopular(index)"
            />
            <button v-if="popular.length > 5 && !expanded" class="more-link catalog-expand" type="button" @click="expanded = true">
              Ещё популярные <Icon name="chevronDown" :size="15" />
            </button>
            <LazyTracks v-if="expanded" v-slot="{ item, index }" :items="morePopular">
              <TrackRow :track="item" :index="index + 5" @play="playPopular(index + 5)" />
            </LazyTracks>
          </template>

          <template v-if="artist.albums.length">
            <div class="section-head">
              <div class="h2">Альбомы</div>
              <div class="album-tools">
                <button class="btn" type="button" title="Сортировка">
                  <Icon name="filter" :size="14" />
                  <span>{{ albumSortLabel }}</span>
                  <Icon name="chevronDown" :size="12" />
                  <q-menu class="menu" anchor="bottom right" self="top right">
                    <div class="menu-body" style="min-width: 190px">
                      <div
                        v-for="opt in albumSortOptions"
                        :key="opt.id"
                        class="menu-item"
                        v-close-popup
                        @click="albumSort = opt.id"
                      >
                        <Icon
                          :name="albumSort === opt.id ? 'check' : 'name'"
                          :size="16"
                        />
                        <span>{{ opt.label }}</span>
                      </div>
                    </div>
                  </q-menu>
                </button>
                <button
                  class="btn"
                  type="button"
                  :title="albumDir === 'asc' ? 'По возрастанию' : 'По убыванию'"
                  @click="albumDir = albumDir === 'asc' ? 'desc' : 'asc'"
                >
                  <span class="t-13 w-600">{{
                    albumDir === "asc" ? "↑" : "↓"
                  }}</span>
                </button>
              </div>
            </div>

            <div class="catalog-grid">
              <div
                v-for="album in sortedAlbums"
                :key="album.id"
                class="catalog-tile"
              >
                <div
                  class="home-card"
                >
                  <div class="cover home-card-art">
                    <router-link :to="`/album/${album.id}`" class="catalog-open" :aria-label="album.title">
                    <img
                      v-if="album.cover_url"
                      loading="lazy"
                      decoding="async"
                      :src="album.cover_url"
                      alt=""
                    />
                    <Icon v-else name="album" :size="26" class="faint" />

                    </router-link>
                    <div v-if="album.id === latestAlbumId" class="album-latest">
                      Последний релиз
                    </div>

                    <button
                      class="home-card-play"
                      type="button"
                      title="Слушать альбом"
                      @click.stop="playAlbum(album.id)"
                    >
                      <Icon name="play" :size="16" />
                    </button>
                  </div>

                  <router-link :to="`/album/${album.id}`" class="catalog-tile-title ellipsis" :title="album.title">
                    {{ album.title }}
                  </router-link>
                  <div class="home-card-subtitle">{{ album.year || "" }}</div>

                  <q-menu context-menu touch-position class="menu">
                    <div class="menu-body" style="min-width: 200px">
                      <div
                        class="menu-item"
                        v-close-popup
                        @click="playAlbum(album.id)"
                      >
                        <Icon name="play" :size="17" />
                        <span>Слушать альбом</span>
                      </div>
                      <div
                        class="menu-item"
                        v-close-popup
                        @click="router.push(`/album/${album.id}`)"
                      >
                        <Icon name="album" :size="17" />
                        <span>Открыть альбом</span>
                      </div>
                    </div>
                  </q-menu>
                </div>
              </div>
            </div>
          </template>

          <section v-if="artist.clips?.length" class="artist-media">
            <h2 class="h2">Клипы</h2>
            <div class="artist-clips">
              <button v-for="clip in artist.clips" :key="clip.id" type="button" @click="clips.openArtistClip(clip)">
                <span class="artist-clip-frame">
                  <img v-if="clip.thumbnail_url" :src="clip.thumbnail_url" alt="" loading="lazy" />
                  <span class="catalog-play"><Icon name="play" :size="18" /></span>
                </span>
                <strong>{{ clip.title || artist.name }}</strong>
              </button>
            </div>
          </section>

          <section v-if="artist.similar_artists?.length" class="artist-media">
            <h2 class="h2">Похожие артисты</h2>
            <div class="artist-neighbors">
              <router-link v-for="entry in artist.similar_artists" :key="entry.id" :to="'/artist/' + entry.id">
                <img v-if="entry.cover_url" :src="entry.cover_url" alt="" loading="lazy" />
                <Icon v-else name="person" :size="28" />
                <span>{{ entry.name }}</span>
              </router-link>
            </div>
          </section>

          <ImageViewer
            v-model:open="viewerOpen"
            :images="coverImages"
            :title="artist.name"
          />

          <ArtistInfoDialog
            v-model:open="infoOpen"
            :artist="artist"
            :links="normalizedLinks"
          />
        </template>

        <div v-else class="dim t-13">Не удалось загрузить артиста</div>
      </div>
    </q-scroll-area>
  </q-page>
</template>

<script setup lang="ts">
import { computed, onMounted, ref, watch } from "vue";
import { useRouter } from "vue-router";
import { Notify } from "quasar";
import { api } from "@/api/client";

import type { ArtistLink, ArtistPage } from "@/api/types";
import Icon from "@/components/Icon.vue";
import LazyTracks from "@/components/LazyTracks.vue";
import TrackRow from "@/components/TrackRow.vue";
import ImageViewer from "@/components/ImageViewer.vue";
import ArtistInfoDialog from "@/components/ArtistInfoDialog.vue";
import AiTag from "@/components/AiTag.vue";
import { plural, pluralWord } from "@/lib/format";
import { readCache, swr } from "@/lib/cache";
import { recordArtistStats } from "@/lib/artistStats";
import { ensureAiArtists, isAiArtist } from "@/lib/aiTag";
import { usePlayerStore } from "@/stores/player/index";

import { useCoverPalette } from "@/composables/useCoverPalette";
import { useArtistPins } from "@/stores/artistPins";
import { useMusicClipsStore } from "@/stores/musicClips";

const pins = useArtistPins();
const clips = useMusicClipsStore();
const props = defineProps<{ id: string }>();
const router = useRouter();
const player = usePlayerStore();
const artist = ref<ArtistPage | null>(null);
const loading = ref(false);
const popular = computed(() => artist.value?.tracks ?? []);
const viewerOpen = ref(false);
const infoOpen = ref(false);
const portraitFailed = ref(false);
const portrait = computed(() => portraitFailed.value ? "" : artist.value?.cover_url || artist.value?.covers?.[0] || "");
const { style: paletteStyle } = useCoverPalette(portrait);
const expanded = ref(false);
const popularPreview = computed(() => popular.value.slice(0, 5));
const morePopular = computed(() => popular.value.slice(5));

type AlbumSort = "year" | "title";
const albumSort = ref<AlbumSort>("year");
const albumDir = ref<"asc" | "desc">("desc");
const albumSortOptions: Array<{ id: AlbumSort; label: string }> = [
  { id: "year", label: "По году" },
  { id: "title", label: "По названию" },
];
const albumSortLabel = computed(
  () => albumSortOptions.find((o) => o.id === albumSort.value)?.label ?? "",
);
const sortedAlbums = computed(() => {
  const list = [...(artist.value?.albums ?? [])];
  list.sort((a, b) => {
    if (albumSort.value === "year") return (a.year || 0) - (b.year || 0);
    return (a.title || "").localeCompare(b.title || "", "ru");
  });
  if (albumDir.value === "desc") list.reverse();
  return list;
});
const latestAlbumId = computed(() => {
  const list = artist.value?.albums ?? [];
  if (!list.length) return null;
  let best = list[0];
  for (const al of list) {
    if ((al.year || 0) > (best.year || 0)) best = al;
  }
  return best.id;
});

const isAiArtistPage = computed(() => isAiArtist(artist.value?.id ?? null));
watch(
  () => artist.value?.id,
  (id) => {
    if (id) ensureAiArtists([id]);
  },
);

function openLink(url: string) {
  void api.openExternal(url);
}

const socialTitles: Record<string, string> = {
  vk: "ВКонтакте",
  telegram: "Telegram",
  instagram: "Instagram",
  youtube: "YouTube",
  twitter: "X",
  tiktok: "TikTok",
  facebook: "Facebook",
  soundcloud: "SoundCloud",
  spotify: "Spotify",
  apple: "Apple Music",
  bandcamp: "Bandcamp",
  twitch: "Twitch",
  dzen: "Дзен",
  ok: "Одноклассники",
};

function hostOf(href: string): string {
  try {
    return new URL(href).hostname.replace(/^www\./, "");
  } catch {
    return href;
  }
}

function linkLabel(link: ArtistLink): string {
  const network = (link.network || "").toLowerCase();
  if (network && socialTitles[network]) return socialTitles[network];
  const title = (link.title || "").trim();
  if (title && !/^https?:\/\//i.test(title)) return title;
  return hostOf(link.href);
}

const socialIcons: Record<string, string> = {
  vk: "vk",
  telegram: "telegram",
  instagram: "instagram",
  youtube: "youtube",
  twitter: "twitter",
  x: "twitter",
  tiktok: "tiktok",
  facebook: "facebook",
  soundcloud: "soundcloud",
  spotify: "spotify",
  apple: "globe",
  itunes: "globe",
  bandcamp: "bandcamp",
  twitch: "twitch",
  dzen: "dzen",
  zen: "dzen",
  ok: "ok",
  odnoklassniki: "ok",
  discord: "discord",
};

const hostIcons: Array<[string, string]> = [
  ["vk.com", "vk"],
  ["vk.ru", "vk"],
  ["t.me", "telegram"],
  ["telegram", "telegram"],
  ["instagram", "instagram"],
  ["youtube", "youtube"],
  ["youtu.be", "youtube"],
  ["twitter", "twitter"],
  ["x.com", "twitter"],
  ["tiktok", "tiktok"],
  ["facebook", "facebook"],
  ["fb.com", "facebook"],
  ["soundcloud", "soundcloud"],
  ["spotify", "spotify"],
  ["apple", "globe"],
  ["bandcamp", "bandcamp"],
  ["twitch", "twitch"],
  ["dzen.ru", "dzen"],
  ["zen.yandex", "dzen"],
  ["ok.ru", "ok"],
  ["discord", "discord"],
];

function iconForLink(link: { network?: string; href: string }): string {
  const network = (link.network || "").toLowerCase();
  if (network && socialIcons[network]) return socialIcons[network]!;
  const host = hostOf(link.href).toLowerCase();
  const hit = hostIcons.find(([needle]) => host.includes(needle));
  return hit ? hit[1] : "globe";
}

const normalizedLinks = computed(() => {
  const list = artist.value?.links ?? [];
  const seen = new Set<string>();
  return list
    .filter((link) => {
      if (!link.href || seen.has(link.href)) return false;
      seen.add(link.href);
      return true;
    })
    .map((link) => ({
      href: link.href,
      title: linkLabel(link),
      network: (link.network || "").toLowerCase(),
      social:
        (link.kind || "").toLowerCase() === "social" || Boolean(link.network),
    }));
});

const officialLinks = computed(() =>
  normalizedLinks.value.filter((link) => !link.social),
);
const socialLinks = computed(() =>
  normalizedLinks.value.filter((link) => link.social),
);

const coverImages = computed<string[]>(() => {
  const list = artist.value?.covers ?? [];
  const image = artist.value?.cover_url;
  return image ? [...new Set([image, ...list])] : list;
});

function openViewer() {
  if (coverImages.value.length) viewerOpen.value = true;
}

function playPopular(index: number) {
  if (popular.value.length) void player.playQueue(popular.value, index);
}

function openAllTracks() {
  void router.push(`/artist/${props.id}/tracks`);
}

function formatCount(value: number): string {
  return value.toLocaleString("ru-RU");
}

function shufflePlay() {
  if (!popular.value.length) return;
  void player.playQueue(popular.value, 0).then(() => {
    if (!player.shuffle) player.toggleShuffle();
  });
}

function enqueuePopular() {
  if (!popular.value.length) return;
  popular.value.forEach((track) => player.enqueue(track));
  Notify.create({ message: `В очередь добавлено: ${popular.value.length}` });
}

function playArtistWave() {
  void player.startWave(`artist:${props.id}`, artist.value?.name);
  void router.push("/wave");
}

async function playAlbum(id: string) {
  try {
    const album = await api.album(id);
    if (!album.tracks.length) {
      Notify.create({ message: "В альбоме нет доступных треков" });
      return;
    }
    await player.playQueue(album.tracks, 0);
  } catch {
    Notify.create({ message: "Не удалось загрузить альбом" });
  }
}

async function load() {
  const id = props.id;
  const key = `artist.${id}`;
  expanded.value = false;
  viewerOpen.value = false;
  infoOpen.value = false;
  portraitFailed.value = false;
  const cached = readCache<ArtistPage>(key);
  artist.value = cached ?? null;
  loading.value = !cached;

  if (cached) recordArtistStats(cached);

  await swr<ArtistPage>(key, () => api.artist(id), {
    onData: (data) => {
      if (props.id !== id) return;
      artist.value = data;
      recordArtistStats(data);
    },
    onSettled: () => {
      if (props.id === id) loading.value = false;
    },
  });
}

watch(() => props.id, load);
onMounted(load);
</script>
