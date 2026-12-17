<template>
  <div class="libsearch-page">
    <CatalogHeader title="Библиотека">
      <template #subtitle>
        <template v-if="index.length">{{ plural(index.length, 'трек', 'трека', 'треков') }} · {{ plural(sources.length, 'источник', 'источника', 'источников') }}</template>
        <span v-if="loading">{{ index.length ? ' · ' : '' }}{{ total ? done + ' из ' + total : 'Загружаем треки' }}</span>
      </template>
      <button type="button" class="icon-btn" title="Обновить" aria-label="Обновить" :disabled="loading" @click="reload(true)">
        <q-spinner v-if="loading" size="16px" />
        <Icon v-else name="repeat" :size="16" />
      </button>
      <button v-if="index.length" type="button" class="btn-solid" :disabled="!results.length" @click="playAll(0)">
        <Icon name="play" :size="16" /> {{ query || filterCount ? 'Слушать найденное' : 'Слушать всё' }}
      </button>
    </CatalogHeader>
    <div v-if="index.length" class="libsearch-controls">
      <div class="library-query">
        <Icon name="search" :size="19" />
        <input
          v-model="query"
          class="libsearch-input"
          aria-label="Поиск по библиотеке"
          placeholder="Трек, исполнитель или альбом"
          @keydown.esc="query = ''"
        />
        <button v-if="query" type="button" aria-label="Очистить поиск" class="icon-btn icon-xs" @click="query = ''">
          <Icon name="close" :size="15" />
        </button>
        <button type="button" class="library-toggle" aria-controls="library-filters" :aria-expanded="filtersOpen" @click="filtersOpen = !filtersOpen">
          <Icon name="filter" :size="16" /> Фильтры <span v-if="filterCount">{{ filterCount }}</span>
          <Icon name="chevronDown" :size="14" />
        </button>
      </div>
      <div id="library-filters" class="filter-reveal" :class="{ open: filtersOpen }" :inert="!filtersOpen">
        <div class="filter-clip"><div class="libsearch-filters">
        <select v-model="source" aria-label="Источник" class="field libsearch-select">
          <option value="">Все источники</option>
          <option v-for="s in sources" :key="s" :value="s">{{ s }}</option>
        </select>

        <select v-model="artist" aria-label="Исполнитель" class="field libsearch-select">
          <option value="">Все исполнители</option>
          <option v-for="a in artists" :key="a" :value="a">{{ a }}</option>
        </select>

        <select v-model="sort" aria-label="Сортировка" class="field libsearch-select">
          <option value="title">По названию</option>
          <option value="artist">По исполнителю</option>
          <option value="shortest">Сначала короткие</option>
          <option value="longest">Сначала длинные</option>
        </select>

        <label class="libsearch-range">
          <span class="faint t-12">
            {{ minMinutes }} — {{ maxMinutes }} мин
          </span>
          <q-range
            v-model="duration"
            :min="0"
            :max="20"
            :step="1"
            dense
            color="primary"
          />
        </label>

        <button
          class="btn"
          :aria-pressed="onlyLiked"
          @click="onlyLiked = !onlyLiked"
        >
          <Icon :name="onlyLiked ? 'heartFilled' : 'heart'" :size="15" /> Любимые
        </button>
        <button class="btn" @click="resetFilters">Сбросить</button>
        </div></div>
      </div>
    </div>

    <p v-if="query || filterCount" class="library-found" role="status">
      {{ plural(results.length, 'совпадение', 'совпадения', 'совпадений') }}
      <button type="button" class="more-link" @click="resetFilters">Сбросить всё</button>
    </p>
    <p v-if="failed && !loading && index.length" class="library-found" role="status">
      Не всё удалось обновить. Часть треков может быть из сохранённой копии.
      <button type="button" class="more-link" @click="reload(true)">Повторить</button>
    </p>
    <div class="libsearch-list">
      <div v-if="loading && !index.length" class="row justify-center q-py-xl">
        <q-spinner size="24px" color="grey-6" />
      </div>

      <LibraryHint v-else-if="!index.length && failed" icon="repeat" heading="Библиотека не загрузилась" description="Проверь соединение и попробуй ещё раз.">
        <button class="btn" type="button" @click="reload(true)">Повторить</button>
      </LibraryHint>
      <LibraryHint v-else-if="!index.length" icon="library" heading="В библиотеке пока нет треков"
        description="Здесь можно искать по любимым трекам и своим плейлистам.">
        <router-link class="btn" to="/search"><Icon name="search" :size="15" /> Найти музыку</router-link>
        <router-link class="btn" to="/playlists">Коллекция</router-link>
      </LibraryHint>
      <LibraryHint v-else-if="!results.length" icon="search" heading="Совпадений нет"
        :description="filterCount ? 'Попробуй убрать часть фильтров.' : 'Попробуй другое название или имя исполнителя.'">
        <router-link v-if="query.trim()" class="btn" :to="{ path: '/search', query: { q: query.trim() } }">Искать во всей музыке</router-link>
        <button v-else type="button" class="btn" @click="resetFilters">Снять фильтры</button>
      </LibraryHint>

      <q-virtual-scroll
        v-else
        ref="scroll"
        class="track-virtual"
        :items="results"
        :virtual-scroll-item-size="rowSize"
        :virtual-scroll-slice-size="20"
      >
        <template #default="{ item, index: i }">
          <div :key="item.track.id" class="libsearch-row" :class="{ on: player.current?.id === item.track.id }" @dblclick.self="playAll(i)">
            <button type="button" class="cover libsearch-cover" :aria-label="'Слушать ' + item.track.title" @click="playAll(i)">
              <img v-if="item.track.cover_url" :src="item.track.cover_url" alt="" loading="lazy" decoding="async" />
              <Icon v-else name="note" :size="15" class="faint" />
            </button>
            <div class="library-song" @click="playAll(i)">
              <div class="ellipsis t-13 w-600">{{ item.track.title }}</div>
              <div class="dim t-12 ellipsis"><ArtistsLine :artists="item.track.artists" :limit="2" /></div>
            </div>
            <button type="button" class="dim t-12 libsearch-source ellipsis link" :title="item.sources.join(', ')">
              {{ item.sources[0] }}<template v-if="item.sources.length > 1"> +{{ item.sources.length - 1 }}</template>
              <q-menu class="menu" anchor="bottom middle" self="top middle">
                <div class="menu-body">
                  <button v-for="src in item.sources" :key="src" type="button" class="menu-item" v-close-popup @click="openSource(src, item.track.id)">
                    <Icon name="queue" :size="16" />
                    <span class="ellipsis">{{ src }}</span>
                  </button>
                </div>
              </q-menu>
            </button>
            <span class="dim t-12 library-time">{{ formatDuration(item.track.duration_ms) }}</span>
            <button type="button" class="icon-btn" aria-label="Действия с треком">
              <Icon name="moreH" :size="17" />
              <TrackMenu :track="item.track" />
            </button>
          </div>
        </template>
      </q-virtual-scroll>
    </div>
  </div>
</template>

<script setup lang="ts">
import LibraryHint from "@/components/library/LibraryHint.vue";
import { trackRowHeight } from '@/lib/trackMetrics';
import { phoneLayout } from '@/lib/phoneLayout';
import { useUiStore } from '@/stores/ui/index';
import { computed, onBeforeUnmount, onMounted, ref, shallowRef, watch } from "vue";
import { Notify, type QVirtualScroll } from "quasar";
import { useRouter } from "vue-router";
import Icon from "@/components/Icon.vue";
import ArtistsLine from "@/components/ArtistsLine.vue";
import CatalogHeader from "@/components/library/CatalogHeader.vue";
import { musicTrackId } from "@/lib/musicClips";
import { useAuthStore } from "@/stores/auth";
import TrackMenu from "@/components/TrackMenu.vue";
import { api } from "@/api/client";
import type { Playlist, Track } from "@/api/types";
import { libraryCacheKeys, readCache, writeCache } from "@/lib/cache";
import { artistNames, formatDuration, plural } from "@/lib/format";
import { useLibraryStore } from "@/stores/library";
import { usePlayerStore } from "@/stores/player/index";

interface Entry {
  track: Track;
  sources: string[];
  search: string;
  artist: string;
}

const library = useLibraryStore();
const player = usePlayerStore();
const ui = useUiStore();
const rowSize = computed(() => trackRowHeight(ui.settings.density, phoneLayout));
const router = useRouter();

const filtersOpen = ref(false);
const index = shallowRef<Entry[]>([]);
const auth = useAuthStore();
const accountUid = auth.profile?.uid;
const cacheKeys = libraryCacheKeys(accountUid);
const scroll = ref<QVirtualScroll | null>(null);
let disposed = false;
onBeforeUnmount(() => { disposed = true; });
const loading = ref(false);
const failed = ref(false);
const done = ref(0);
const total = ref(0);

const query = ref("");
const source = ref("");
const artist = ref("");
const sort = ref("title");
const onlyLiked = ref(false);
const duration = ref({ min: 0, max: 20 });

const filterCount = computed(() =>
  [source.value, artist.value, sort.value !== "title", onlyLiked.value, duration.value.min > 0 || duration.value.max < 20]
    .filter(Boolean).length,
);
watch([query, source, artist, sort, onlyLiked, duration], () => scroll.value?.scrollTo(0, "start"), { flush: "post" });
const minMinutes = computed(() => duration.value.min);
const maxMinutes = computed(() =>
  duration.value.max >= 20 ? "∞" : duration.value.max,
);

const sources = computed(() =>
  [...new Set(index.value.flatMap((entry) => entry.sources))].sort((a, b) =>
    a.localeCompare(b, "ru"),
  ),
);

const artists = computed(() =>
  [
    ...new Set(
      index.value.flatMap((entry) =>
        entry.track.artists.map((a) => a.name).filter(Boolean),
      ),
    ),
  ]
    .sort((a, b) => a.localeCompare(b, "ru"))
    .slice(0, 400),
);

const sorted = computed(() => {
  const rows = [...index.value];
  if (sort.value === "title") return rows.sort((a, b) => a.track.title.localeCompare(b.track.title, "ru"));
  if (sort.value === "artist") return rows.sort((a, b) => a.artist.localeCompare(b.artist, "ru"));
  const sign = sort.value === "shortest" ? 1 : -1;
  return rows.sort((a, b) => sign * ((a.track.duration_ms ?? 0) - (b.track.duration_ms ?? 0)));
});

const likedIds = computed(() => new Set(library.likedIds));
const results = computed(() => {
  const text = query.value.trim().toLowerCase();
  const words = text.split(/\s+/).filter(Boolean);
  const min = duration.value.min * 60000;
  const max = duration.value.max >= 20 ? Infinity : duration.value.max * 60000;

  const src = source.value;
  const name = artist.value;
  const liked = onlyLiked.value ? likedIds.value : null;
  if (!src && !name && !liked && min === 0 && max === Infinity && !words.length) return sorted.value;
  return sorted.value.filter((entry) => {
    if (src && !entry.sources.includes(src)) return false;
    if (name && !entry.track.artists.some((a) => a.name === name)) return false;
    if (liked && !liked.has(musicTrackId(entry.track.id) ?? entry.track.id)) return false;
    const ms = entry.track.duration_ms ?? 0;
    if (ms && (ms < min || ms > max)) return false;
    return words.every(w => entry.search.includes(w));
  });
});

const resultTracks = computed(() => results.value.map((entry) => entry.track));

const sourceKinds = computed(() => {
  const map = new Map<string, number>();
  for (const pl of library.playlists) map.set(pl.title, pl.kind);
  return map;
});

function openSource(src: string, trackId: string) {
  if (src === "Мне нравится") {
    void router.push("/liked");
    return;
  }
  const kind = sourceKinds.value.get(src);
  if (kind == null) return;
  void router.push({ path: `/playlists/${kind}`, query: { track: trackId } });
}

function resetFilters() {
  query.value = "";
  source.value = "";
  artist.value = "";
  onlyLiked.value = false;
  sort.value = "title";
  duration.value = { min: 0, max: 20 };
}

function playAll(startIndex: number) {
  if (!resultTracks.value.length) return;
  void player.playQueue(resultTracks.value, startIndex);
}

function toEntry(track: Track, source: string): Entry {
  const artist = artistNames(track.artists);
  return {
    track,
    artist,
    sources: [source],
    search: [track.title, artist, track.album_title].join(" ").toLowerCase(),
  };
}

function mergeEntries(target: Map<string, Entry>, rows: Entry[]): void {
  for (const row of rows) {
    const found = target.get(row.track.id);
    if (!found) {
      target.set(row.track.id, row);
      continue;
    }
    for (const name of row.sources) {
      if (!found.sources.includes(name)) found.sources.push(name);
    }
  }
}

async function loadSource(
  kind: number | "liked",
  title: string,
  force: boolean,
): Promise<Entry[]> {
  const key = kind === "liked" ? cacheKeys.liked : cacheKeys.tracks(kind);
  if (!force) {
    const cached = readCache<Track[]>(key);
    if (cached && Array.isArray(cached) && cached.length)
      return cached.map((track) => toEntry(track, title));
  }
  try {
    const tracks =
      kind === "liked"
        ? await api.likedTracks()
        : await api.playlistTracks(kind);
    writeCache(key, tracks);
    return tracks.map((track) => toEntry(track, title));
  } catch {
    failed.value = true;
    const cached = readCache<Track[]>(key);
    return Array.isArray(cached) ? cached.map(track => toEntry(track, title)) : [];
  }
}

async function reload(force = false) {
  if (loading.value) return;
  loading.value = true;
  done.value = 0;
  total.value = 0;
  failed.value = false;
  try { await buildIndex(force); }
  catch { failed.value = true; }
  finally { loading.value = false; }
  if (force && !disposed && !failed.value) Notify.create({ message: "Библиотека обновлена" });
}

async function buildIndex(force: boolean) {
  let playlists = accountUid === library.libraryUid ? library.playlists : [];
  if (force || library.loading || !playlists.length) {
    try {
      playlists = await library.requestPlaylists();
      if (disposed || accountUid !== auth.profile?.uid) return;
      library.playlists = playlists;
      writeCache(cacheKeys.playlists, playlists);
    } catch {
      failed.value = true;
      if (!playlists.length) playlists = readCache<Playlist[]>(cacheKeys.playlists) ?? [];
    }
  }
  if (disposed || accountUid !== auth.profile?.uid) return;

  const jobs: Array<{ kind: number | "liked"; title: string }> = [
    { kind: "liked", title: "Мне нравится" },
    ...playlists.map((pl) => ({ kind: pl.kind, title: pl.title })),
  ];
  total.value = jobs.length;

  const collected = new Map<string, Entry>();
  const queue = [...jobs];
  let lastPublished = 0;

  async function worker() {
    while (!disposed && accountUid === auth.profile?.uid) {
      const job = queue.shift();
      if (!job) return;
      const rows = await loadSource(job.kind, job.title, force);
      if (disposed) return;
      mergeEntries(collected, rows);
      done.value += 1;
      const now = performance.now();
      if (done.value === total.value || (!force && (!lastPublished || now - lastPublished > 240))) {
        if (collected.size || !failed.value) index.value = [...collected.values()];
        lastPublished = now;
      }
    }
  }

  await Promise.all([worker(), worker(), worker()]);
}

onMounted(() => {
  void reload(false);
});
</script>

<style scoped>
.libsearch-page { height: calc(100vh - 41px - var(--player-height, 78px)); padding-top: clamp(16px, 4vh, 36px); }
.libsearch-controls { gap: 0; min-height: 0; overflow-y: auto; max-height: 43%; flex: none; }
.library-query {
  display: flex;
  align-items: center;
  gap: 12px;
  padding: 5px 14px;
  border-radius: var(--radius);
  background: var(--surface);
  box-shadow: inset 0 0 0 1px var(--line);
  color: var(--fg-dim);
}
.library-query:focus-within { box-shadow: inset 0 0 0 1px color-mix(in srgb,var(--accent) 60%,transparent); }
.library-query .libsearch-input { flex: 1; min-width: 0; border: 0; background: transparent; outline: 0; }
.library-toggle, .libsearch-source { border: 0; background: transparent; padding: 0; cursor: pointer; }
.library-toggle { display: flex; gap: 7px; align-items: center; font-size: .8rem; font-weight: 560; color: var(--fg-dim); height: 30px; }
.library-toggle[aria-expanded="true"], .library-toggle:hover { color: var(--fg); }
.library-toggle span { color: var(--accent); }
.library-toggle[aria-expanded="true"] > :last-child { rotate: 180deg; }
.filter-reveal { display: grid; grid-template-rows: 0fr; opacity: 0; transform: translateY(-5px); }
.filter-reveal.open { grid-template-rows: 1fr; opacity: 1; transform: none; }
.filter-clip { min-height: 0; overflow: hidden; }
.libsearch-filters { padding-block: 12px 4px; }
.libsearch-select { flex: 1; text-overflow: ellipsis; min-width: min(140px, 100%); }
.libsearch-range { margin: 0 12px; min-width: 140px; flex: 1; }
.libsearch-filters [aria-pressed="true"] { color: var(--accent); }
.library-found { display: flex; align-items: baseline; justify-content: space-between; margin: 3px 0 10px; font-size: .8rem; color: var(--fg-dim); }
.libsearch-list { display: flex; flex-direction: column; padding-bottom: 0; overflow: hidden; }
.libsearch-row { height: var(--track-height); gap: clamp(8px, 1vw, 16px); padding-block: 3px; }
.phone-shell .libsearch-row { min-height: 50px; }
.libsearch-cover { width: 38px; height: 38px; border: 0; padding: 0; cursor: pointer; }
.library-song { flex: 1; min-width: 0; }
.libsearch-source { max-width: min(24%, 200px); }
.library-time { font-variant-numeric: tabular-nums; min-width: 42px; text-align: end; }
.menu-body { min-width: 190px; max-width: min(80vw, 320px); }
.menu-item { border: 0; background: transparent; width: 100%; }
@media (prefers-reduced-motion: no-preference) {
  .filter-reveal { transition: grid-template-rows 200ms ease-out, opacity 160ms ease-out, transform 200ms ease-out; }
  .library-toggle > :last-child { transition: rotate .18s ease-out; }
}
@media (max-width: 600px) {
  .libsearch-page { padding-inline: var(--phone-edge, 16px); }
  .library-query { gap: 6px; padding-inline: 9px; }
  .libsearch-select { max-width: none; }
  .libsearch-row { gap: 6px; padding-inline: 2px; }
  .libsearch-source { max-width: 18%; }
}
</style>
