<template>
  <q-page class="scroll-page">
    <q-scroll-area class="scroll-page-area">
      <div class="scroll-page-inner search-content">
        <h1 class="h1">Поиск</h1>
        <div class="search-tools">
        <div class="suggest-wrap">
          <div class="field">
            <Icon name="search" :size="16" class="faint" />
            <input
              v-model="text"
              ref="searchInput"
              type="text"
              role="combobox"
              autocomplete="off"
              aria-autocomplete="list"
              :aria-expanded="hasSuggestions"
              :aria-controls="hasSuggestions ? 'search-suggestions' : undefined"
              :aria-activedescendant="hasSuggestions && cursor >= 0 ? 'search-hint-' + cursor : undefined"
              @keydown.down.prevent="moveHint(1)"
              @keydown.up.prevent="moveHint(-1)"
              spellcheck="false"
              :placeholder="mode === 'lyrics' ? 'Вспомни несколько слов из песни' : 'Трек, артист или строчка песни'"
              maxlength="240"
              aria-label="Поиск музыки"
              @keydown.enter.prevent="onEnter"
              @keydown.esc="closeSuggest"
              @focus="showSuggest"
              @blur="closeSuggestSoon"
            />
            <button
              v-if="text"
              class="icon-btn icon-xs"
              type="button"
              title="Очистить"
              @click="clearAndFocus"
            >
              <Icon name="close" :size="13" />
            </button>
          </div>

          <div v-if="hasSuggestions" id="search-suggestions" role="listbox" class="suggest-list">
            <button
              v-for="(hint, i) in suggestions"
              :id="'search-hint-' + i"
              :aria-selected="cursor === i"
              role="option"
              tabindex="-1"
              :key="hint"
              class="suggest-item"
              type="button"
              @mousedown.prevent
              @click="pick(hint)"
            >
              <Icon name="search" :size="14" class="faint" />
              <span class="ellipsis">{{ hint }}</span>
            </button>
          </div>
        </div>

        <div class="search-modes" aria-label="Тип поиска">
          <button :class="{active:mode==='all'}" :aria-pressed="mode==='all'" @click="setMode('all')">Всё</button>
          <button :class="{active:mode==='lyrics'}" :aria-pressed="mode==='lyrics'" @click="setMode('lyrics')">По строчке</button>
          <button @click="tools.open='ocr'">По скриншоту</button>
        </div>
        </div>
        <div v-if="!searched && !text.trim()" class="search-idle">
          <p class="dim">{{ mode === 'lyrics' ? 'Введи слова из песни и нажми Enter.' : 'Можно писать латиницей или в другой раскладке.' }}</p>
          <section v-if="mode === 'all' && suggestionsFromQueue.length">
            <h2 class="h2">Артисты из очереди</h2>
            <div class="search-grid">
              <button v-for="artist in suggestionsFromQueue" :key="artist.id" type="button"
                class="card text-center" @click="openQueueArtist(artist)">
                <span class="cover round">
                  <img v-if="artist.cover" loading="lazy" decoding="async" :src="artist.cover" alt="" />
                  <strong v-else class="artist-initials" aria-hidden="true">{{ artist.initials }}</strong>
                </span>
                <span class="ellipsis q-mt-sm">{{ artist.name }}</span>
              </button>
            </div>
          </section>
          <div class="search-places">
            <router-link to="/wave"><Icon name="wave" :size="18" />Моя волна<Icon name="chevronRight" :size="14" /></router-link>
            <router-link to="/library"><Icon name="library" :size="18" />Поиск в библиотеке<Icon name="chevronRight" :size="14" /></router-link>
          </div>
        </div>
        <p v-else-if="!searched" class="search-help dim">Нажми Enter для поиска</p>
        <p v-if="error" role="status" class="dim q-mt-lg">{{ error }} <button class="search-retry" @click="submit">Повторить</button></p>
        <div v-if="loading" role="status" aria-label="Ищем музыку" class="q-mt-xl">
          <q-spinner size="24px" color="primary" />
        </div>
        <div v-if="result && groups.length > 1" class="search-groups" role="group" aria-label="Показать в результатах">
          <button type="button" :aria-pressed="category === 'all'" @click="category = 'all'">Обзор</button>
          <button v-for="group in groups" :key="group.id" type="button" :aria-pressed="category === group.id"
            @click="category = group.id">{{ group.label }} <span>{{ group.count }}</span></button>
        </div>
        <template v-if="result">
          <SearchLead v-if="category === 'all' && (bestHit || result.tracks.length)" :best="bestHit" :tracks="result.tracks"
            @play="playFrom" @activate="openBest" @expand="category = 'tracks'" />
          <section v-if="category === 'tracks'" class="search-all-tracks">
            <div class="search-tracks-head">
              <h2 class="h2">Треки</h2>
              <button type="button" @click="category = 'all'"><Icon name="chevronLeft" :size="14" />Обзор</button>
            </div>
            <LazyTracks v-slot="{ item, index }" :items="result.tracks">
              <TrackRow :track="item" :index="index" @play="playFrom(index)" />
            </LazyTracks>
          </section>
          <template v-if="result.artists.length && (category === 'all' || category === 'artists')">
            <h2 class="h2">Артисты</h2>
            <div class="search-grid">
              <button v-for="a in result.artists" :key="a.id" class="card text-center" type="button"
                  @click="router.push(`/artist/${a.id}`)"
                >
                  <div class="cover round">
                    <img
                      v-if="avatarOf(a)"
                      alt="" loading="lazy"
                      decoding="async"
                      :src="avatarOf(a) ?? undefined"
                    />
                    <Icon v-else name="person" :size="24" class="faint" />
                  </div>
                  <div class="t-13 w-500 ellipsis q-mt-sm">{{ a.name }}</div>
              </button>
            </div>
          </template>

          <template v-if="result.albums.length && (category === 'all' || category === 'albums')">
            <h2 class="h2">Альбомы</h2>
            <div class="search-grid">
              <button v-for="al in result.albums" :key="al.id" class="card" type="button"
                  @click="router.push(`/album/${al.id}`)"
                >
                  <div class="cover">
                    <img
                      alt="" loading="lazy"
                      decoding="async"
                      v-if="al.cover_url"
                      :src="al.cover_url"
                    />
                    <Icon v-else name="album" :size="24" class="faint" />
                  </div>
                  <div class="t-13 w-500 ellipsis q-mt-sm">{{ al.title }}</div>
                  <div class="faint t-11">{{ al.year || "" }}</div>
              </button>
            </div>
          </template>

          <template v-if="(category === 'all' || category === 'people') && genius.ready && genius.peopleHits.length">
            <h2 class="h2">Авторы и продюсеры</h2>
            <div class="search-grid">
              <button v-for="p in genius.peopleHits" :key="p.id" class="card text-center" type="button"
                  @click="openPerson(p.id)"
                >
                  <div class="cover round">
                    <img
                      v-if="p.image"
                      alt="" loading="lazy"
                      decoding="async"
                      :src="p.image"
                    />
                    <Icon v-else name="person" :size="24" class="faint" />
                  </div>
                  <div class="t-13 w-500 ellipsis q-mt-sm">{{ p.name }}</div>
                  <div class="faint t-11">
                    {{ p.verified ? "genius · ✓" : "genius" }}
                  </div>
              </button>
            </div>
          </template>

        </template>
        <div v-if="alternatives.length && mode==='all' && category==='all'" class="search-alternatives q-mt-md">
          <span class="faint t-13">Похожие запросы</span>
          <button v-for="hint in alternatives" :key="hint" @click="pick(hint)">{{ hint }}</button>
        </div>
        <section v-if="(category === 'all' || category === 'lyrics') && (lyricLoading || lyricMatches.length || lyricError || (searched && mode==='lyrics'))" class="q-mt-xl">
          <div class="h2 q-mb-md">По словам песни</div>
          <div v-if="lyricLoading" class="dim t-13" role="status"><q-spinner size="18px" class="q-mr-sm" />Ищем совпадения в тексте…</div>
          <p v-if="lyricError" class="dim t-13" role="status">{{ lyricError }} <button class="search-retry" @click="submit">Повторить</button></p>
          <article v-for="hit in lyricMatches" :key="hit.song.id" class="lyric-search-hit">
            <TrackRow v-if="hit.track" :track="hit.track" :index="0" :show-index="false" @play="playLyric(hit)" />
            <div v-else class="lyric-search-unavailable">
              <img v-if="hit.song.art" :src="hit.song.art" alt="" loading="lazy" />
              <div><div class="w-500">{{ hit.song.title }}</div><div class="dim t-13">{{ hit.song.artist }}</div>
                <div class="faint t-12">{{ hit.lookupFailed ? 'Не удалось проверить наличие в Яндекс Музыке' : 'Совпадение в Яндекс Музыке не найдено' }}</div>
              </div>
            </div>
            <p v-if="hit.fragment" class="lyric-search-fragment">{{ hit.fragment }}</p>
          </article>
          <p v-if="!lyricLoading && !lyricError && !lyricMatches.length && mode==='lyrics'" class="dim t-13">Совпадений нет. Попробуй другую строчку или более длинный фрагмент.</p>
          <div v-if="lyricMatches.length" class="faint t-11 q-mt-sm">Текст — Genius · воспроизведение — Яндекс Музыка</div>
        </section>
        <p v-if="result && !groups.length && !loading && !lyricLoading && !genius.peopleLoading && !lyricError" class="dim q-mt-xl" role="status">
          Ничего не нашлось. Попробуй убрать пару слов или поискать по строчке.
        </p>
      </div>
    </q-scroll-area>
  </q-page>
</template>

<script setup lang="ts">
import Icon from "@/components/Icon.vue";
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from "vue";
import { useRoute, useRouter } from "vue-router";
import LazyTracks from "@/components/LazyTracks.vue";
import SearchLead from "@/components/SearchLead.vue";
import TrackRow from "@/components/TrackRow.vue";
import { api } from "@/api/client";
import type { Artist, SearchResult, Track } from "@/api/types";
import {useWorkspaceToolsStore} from '@/stores/workspaceTools';
const tools=useWorkspaceToolsStore();
import { bestCatalogMatch, smartCatalog, lyricSearch, queryVariants, bounded, type LyricMatch } from '@/lib/smartSearch';
import { useLibraryToolsStore } from '@/stores/libraryTools';
import { cachedAvatar, fetchAvatars, isRemoteArtist } from "@/lib/artistAvatar";
import { usePlayerStore } from "@/stores/player/index";
import { useGeniusStore } from "@/stores/genius";

const route = useRoute();
const router = useRouter();
const player = usePlayerStore();
const genius = useGeniusStore();

const text = ref("");
const result = ref<SearchResult | null>(null);
const resultQuery = ref("");
const bestHit = computed(() => result.value && mode.value === 'all' && text.value.trim() === resultQuery.value
  ? bestCatalogMatch(resultQuery.value, result.value) : null);

function openBest() {
  const hit = bestHit.value;
  if (!hit || !result.value) return;
  if (hit.kind === 'track' && player.current?.id === hit.id) player.toggle();
  else if (hit.kind === 'track') playFrom(result.value.tracks.findIndex(track => track.id === hit.id));
  else void router.push('/' + hit.kind + '/' + hit.id);
}
function onEnter(event: KeyboardEvent) {
  if (event.repeat || event.isComposing) return;
  const selected = hasSuggestions.value && suggestions.value[cursor.value];
  if (selected) return pick(selected);
  closeSuggest();
  if (bestHit.value) openBest();
  else void run(true);
}
const loading = ref(false);
const mode = ref<'all'|'lyrics'>(route.query.mode==='lyrics'?'lyrics':'all');
const searched = ref(false);
const error = ref('');
const lyricError = ref('');
const lyricLoading = ref(false);
const lyricMatches = ref<LyricMatch[]>([]);
const alternatives = ref<string[]>([]);
type Category = 'all' | 'tracks' | 'artists' | 'albums' | 'people' | 'lyrics';
const category = ref<Category>('all');
const groups = computed(() => ([
  { id: 'tracks', label: 'Треки', count: result.value?.tracks.length ?? 0 },
  { id: 'artists', label: 'Артисты', count: result.value?.artists.length ?? 0 },
  { id: 'albums', label: 'Альбомы', count: result.value?.albums.length ?? 0 },
  { id: 'people', label: 'Авторы', count: genius.ready ? genius.peopleHits.length : 0 },
  { id: 'lyrics', label: 'По тексту', count: lyricMatches.value.length },
] as const).filter(group => group.count > 0));
function openQueueArtist(artist: { id: string; name: string }) {
  if (isRemoteArtist(artist.id)) {
    void router.push('/artist/' + encodeURIComponent(artist.id));
    return;
  }
  const local = useLibraryToolsStore();
  local.selectedPlaylist = '';
  local.query = artist.name;
  tools.open = 'library';
}
const suggestionsFromQueue = computed(() => {
  const artists = new Map<string, { id: string; name: string; cover: string | null; initials: string }>();
  const covers = new Set<string>();
  const start = Math.max(0, player.index - 2);
  const sample = player.queue.slice(start, start + 16);
  if (player.current) sample.unshift(player.current);
  for (const track of sample) {
    for (const artist of track.artists) {
      if (!artist.name || !artist.id || artists.has(artist.id)) continue;
      const art = [avatarOf(artist), cachedAvatar(artist.id), track.cover_url].find(url => url && !covers.has(url));
      if (art) covers.add(art);
      const initials = artist.name.trim().split(/\s+/).slice(0, 2).map(word => Array.from(word)[0]).join('').toUpperCase();
      artists.set(artist.id, { id: artist.id, name: artist.name, cover: art || null, initials });
      if (artists.size === 6) return [...artists.values()];
    }
  }
  return [...artists.values()];
});
let request = 0;
let suggestRequest = 0;
function setMode(next: 'all' | 'lyrics') {
  if (mode.value === next) return;
  mode.value = next;
  if (text.value.trim()) submit();
  else closeSuggest();
}
function playLyric(hit:LyricMatch) {
  const tracks=lyricMatches.value.map(h=>h.track).filter((t):t is Track=>!!t);
  const index=tracks.findIndex(t=>t.id===hit.track?.id);
  if(index>=0) void player.playQueue(tracks,index);
}
const avatars = ref<Record<string, string | null>>({});

function avatarOf(artist: Artist): string | null {
  return artist.cover_url || avatars.value[artist.id] || null;
}

async function loadAvatars(artists: Artist[]) {
  const missing = artists.filter((a) => !a.cover_url);
  if (!missing.length) return;
  const next: Record<string, string | null> = { ...avatars.value };
  for (const artist of missing) {
    const cached = cachedAvatar(artist.id);
    if (cached) next[artist.id] = cached;
  }
  avatars.value = next;
  const loaded = await fetchAvatars(missing.map((a) => a.id));
  avatars.value = { ...avatars.value, ...loaded };
}

function playFrom(i: number) {
  const tracks = result.value?.tracks || [];
  if (i >= 0 && i < tracks.length) void player.playQueue(tracks, i);
}

const suggestions = ref<string[]>([]);
const suggestOpen = ref(false);
let suggestTimer: ReturnType<typeof setTimeout> | undefined;
let blurTimer: ReturnType<typeof setTimeout> | undefined;

const searchInput = ref<HTMLInputElement | null>(null);
const cursor = ref(-1);
const hasSuggestions = computed(() => suggestOpen.value && !!suggestions.value.length);
function moveHint(step: number) {
  const count = suggestions.value.length;
  if (!count) return;
  showSuggest();
  cursor.value = cursor.value < 0 ? (step < 0 ? count - 1 : 0) : (cursor.value + step + count) % count;
  void nextTick(() => {
    if (hasSuggestions.value) document.getElementById('search-hint-' + cursor.value)?.scrollIntoView({ block: 'nearest' });
  });
}
function showSuggest() {
  clearTimeout(blurTimer);
  suggestOpen.value = true;
}
function closeSuggest() {
  clearTimeout(blurTimer);
  suggestOpen.value = false;
  cursor.value = -1;
}
function closeSuggestSoon() {
  clearTimeout(blurTimer);
  blurTimer = setTimeout(closeSuggest, 120);
}
function clearQuery() {
  text.value = '';
  closeSuggest();
}
function clearAndFocus() {
  clearQuery();
  void nextTick(() => searchInput.value?.focus({ preventScroll: true }));
}
function pick(hint: string) {
  text.value = hint;
  submit();
}
function submit() {
  closeSuggest();
  suggestions.value = [];
  void run();
}
function resetMatches() {
  ++request;
  category.value = 'all';
  result.value = null;
  resultQuery.value = '';
  alternatives.value = [];
  loading.value = false;
  lyricLoading.value = false;
  searched.value = false;
  error.value = '';
  lyricError.value = '';
  lyricMatches.value = [];
  if (genius.peopleLoading || genius.peopleHits.length) void genius.searchPeople('');
}
watch(text, (value) => {
  const id = ++suggestRequest;
  resetMatches();
  suggestions.value = [];
  cursor.value = -1;
  clearTimeout(suggestTimer);
  const q = value.trim();
  if (searchInput.value && searchInput.value === document.activeElement) showSuggest();
  if (q.length < 2 || mode.value === 'lyrics') return;
  suggestTimer = setTimeout(async () => {
    const replies=await Promise.allSettled(queryVariants(q).slice(0,2).map(v=>bounded(api.searchSuggest(v))));
    if(id!==suggestRequest) return;
    suggestions.value=[...new Set(replies.flatMap(r=>r.status==='fulfilled'?r.value:[]))].filter(h=>h.toLowerCase()!==q.toLowerCase()).slice(0,6);
  }, 300);
}, {flush:'sync'});

async function run(activateExact = false) {
  const q = text.value.trim();
  if (!q) return;
  clearTimeout(suggestTimer); ++suggestRequest;
  resetMatches();
  closeSuggest();
  const id=++request, current=()=>id===request;
  const lyricsOnly=mode.value==='lyrics';
  searched.value = true;
  loading.value = !lyricsOnly;
  async function findLyrics() {
    lyricLoading.value=true;
    try { const found=await lyricSearch(q,api,current); if(current()) lyricMatches.value=found; }
    catch { if(current()) lyricError.value='Поиск по тексту сейчас недоступен. Попробуй ещё раз.'; }
    finally { if(current()) lyricLoading.value=false; }
  }
  const automaticLyrics=q.split(/\s+/).length>=3;
  const lyricsTask=(lyricsOnly || automaticLyrics) ? findLyrics() : null;
  if(!lyricsOnly) {
    if(genius.ready) void genius.searchPeople(q);
    try {
      const found=await smartCatalog(q,api,current);
      if(!current()) return;
      resultQuery.value = q;
      result.value=found.result; alternatives.value=found.alternatives;
      if (activateExact && bestHit.value?.score === 1) openBest();
      void loadAvatars(found.result.artists);
      if(!lyricsTask && !found.result.tracks.length && !found.result.artists.length && !found.result.albums.length) await findLyrics();
    } catch(e) { if(current()) error.value=e instanceof Error?e.message:'Не удалось выполнить поиск'; }
    finally { if(current()) loading.value=false; }
  }
  await lyricsTask;
}

function openPerson(id: number) {
  void router.push({ name: "genius-artist", params: { id: String(id) } });
}

watch(
  [() => route.query.q, () => route.query.mode],
  ([q,nextMode]) => {
    mode.value=nextMode==='lyrics'?'lyrics':'all';
    if (typeof q === "string" && q) {
      text.value = q;
      void run();
    } else clearQuery();
  },
);

onMounted(() => {
  const q = route.query.q;
  if (typeof q === "string" && q) {
    text.value = q;
    void run();
  }
});
onBeforeUnmount(() => {
  request++; suggestRequest++;
  if (genius.peopleLoading) void genius.searchPeople('');
  clearTimeout(suggestTimer);
  clearTimeout(blurTimer);
});
</script>

<style scoped>
.search-content { container: search / inline-size; }
h1 { margin: 0 0 20px; }
.search-tools { display: flex; align-items: center; gap: 10px 16px; flex-wrap: wrap; }
.search-tools .suggest-wrap { flex: 1 1 320px; max-width: none; }
.search-tools .field {
  height: 46px; padding-inline: 16px; border-radius: var(--radius);
  background: var(--quiet); border: 1px solid var(--line); transition: border-color 150ms ease-out;
}
.search-tools .field:focus-within { border-color: var(--accent-ink); }
.suggest-list { max-height: min(260px, 40vh); overflow-y: auto; overscroll-behavior: contain; }
.suggest-item[aria-selected="true"] { background: var(--hover); color: var(--fg); }
.search-grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(min(100%, var(--card-size, 148px)), 1fr)); gap: 20px 18px; }
.search-grid .card { display: block; width: 100%; min-width: 0; padding: 0; border: 0; background: none; font: inherit; color: var(--fg); text-align: left; }
.search-grid .card.text-center { text-align: center; }
.search-grid .cover { width: 100%; aspect-ratio: 1; }
.search-grid .card > .ellipsis { display: block; }
.search-modes, .search-alternatives, .search-places, .search-groups {
  display: flex; flex-wrap: wrap; align-items: center; gap: 8px;
}
.search-modes button, .search-alternatives button, .search-retry, .search-groups button, .search-tracks-head button {
  font: inherit; cursor: pointer; color: var(--fg-dim); background: none; border: 0;
  font-size: calc(13px * var(--text-scale, 1)); transition: background 150ms, color 150ms;
}
.search-modes button, .search-alternatives button, .search-retry {
  border: 1px solid var(--line); padding: 8px 14px; border-radius: 20px;
}
.search-modes button:is(:hover,:focus-visible), .search-alternatives button:hover, .search-retry:hover { background: var(--hover); color: var(--fg); }
.search-modes button.active { background: var(--fg); border-color: var(--fg); color: var(--bg); }
.search-alternatives button { max-width: 100%; overflow-wrap: anywhere; }
.search-idle, .search-help { margin-top: 16px; font-size: .9rem; }
.search-idle .cover { container-type: inline-size; }
.artist-initials { font: 720 32cqw/1 var(--font-creative); letter-spacing: -.05em; color: var(--fg-dim); }
.search-idle .h2 { margin: 36px 0 16px; }
.search-places { margin-top: 34px; column-gap: 26px; }
.search-places a, .search-tracks-head button {
  display: inline-flex; align-items: center; gap: 8px; color: var(--fg-dim);
  font-size: .86rem; text-decoration: none; padding: 6px 0;
}
.search-places a:hover, .search-tracks-head button:hover { color: var(--fg); }
.search-groups { margin: 18px 0 0; border-bottom: 1px solid var(--line); gap: 0 22px; }
.search-groups button { display: flex; align-items: baseline; gap: 6px; padding: 10px 0; position: relative; font-weight: 550; }
.search-groups button span { color: var(--fg-dim); font-variant-numeric: tabular-nums; font-size: .85em; }
.search-groups button::after {
  content: ""; position: absolute; bottom: -1px; left: 0; right: 0; height: 2px;
  background: currentColor; transform: scaleX(0); transition: transform 180ms var(--ui-ease);
}
.search-groups button:hover, .search-groups button[aria-pressed="true"] { color: var(--fg); }
.search-groups button[aria-pressed="true"]::after { transform: scaleX(1); }
.search-content .h2 { line-height: 1.4; margin: 30px 0 14px; }
.search-tracks-head { display: flex; align-items: center; justify-content: space-between; margin: 24px 0 10px; }
.search-tracks-head .h2 { margin: 0; }
.search-content button:focus-visible { outline: 2px solid var(--accent-ink); outline-offset: 3px; }
@container search (max-width: 620px) {
  .search-tools .suggest-wrap { flex-basis: 100%; }
  .search-grid { grid-template-columns: repeat(auto-fill, minmax(110px,1fr)); gap: 18px 12px; }
  .search-groups { column-gap: 16px; }
}
@container search (max-width: 410px) {
  .search-tools .search-modes button { font-size: .75rem; padding: 6px 9px; }
}
@media (prefers-reduced-motion: reduce) {
  .search-groups button::after { transition: none; }
}
.lyric-search-hit {padding:10px 0;border-bottom:1px solid var(--line)}
.lyric-search-fragment {margin:4px 16px 8px 66px;color:var(--fg-dim);font-size:13px;white-space:pre-line;line-height:1.6;max-width:680px}
.lyric-search-unavailable {display:flex;gap:12px;align-items:center;padding:8px 16px}
.lyric-search-unavailable img {width:38px;height:38px;object-fit:cover;border-radius:6px}
</style>
