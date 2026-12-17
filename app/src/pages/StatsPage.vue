<template>
  <div class="stats-page">
    <div class="stats-scroll">
      <div class="stats-content">
        <CatalogHeader title="Статистика">
          <template #subtitle>История на этом компьютере</template>
          <div class="settings-choice" aria-label="Период" role="group">
            <button v-for="p in periods" :key="p.days" type="button" :class="{ on: days === p.days }" :aria-pressed="days === p.days" @click="days = p.days">
              {{ p.label }}
            </button>
          </div>
          <button class="icon-btn" type="button" title="Очистить историю" aria-label="Очистить историю" :disabled="!stats.events.length" @click="clear">
            <Icon name="trash" :size="16" />
          </button>
        </CatalogHeader>

        <section v-if="report.seconds" class="listening">
          <div class="listening-summary">
            <h2>{{ listeningTime(report.seconds) }}</h2>
            <p>{{ plural(report.activeDays, "день", "дня", "дней") }} с музыкой</p>
            <dl>
              <div><dt>Прослушиваний</dt><dd>{{ report.plays.toLocaleString('ru') }}</dd></div>
              <div><dt>Уникальных треков</dt><dd>{{ report.unique.toLocaleString('ru') }}</dd></div>
              <div><dt>В среднем за день</dt><dd>{{ listeningTime(report.seconds / days) }}</dd></div>
            </dl>
          </div>
          <ListeningChart :key="days" v-model="focusKey" :buckets="buckets" :days="days" />
        </section>

        <LibraryHint v-else icon="stats" heading="За этот период нет прослушиваний"
          description="Выбери другой период или включи музыку.">
          <router-link class="btn" to="/wave">Моя волна <Icon name="chevronRight" :size="14" /></router-link>
        </LibraryHint>

        <template v-if="report.seconds">
          <div class="rank-header">
            <div class="stats-views" aria-label="Список" role="group">
              <button type="button" :aria-pressed="!showHistory" @click="showHistory = false">Топ</button>
              <button type="button" :aria-pressed="showHistory" @click="showHistory = true">История</button>
              <button v-if="pinned" type="button" class="stats-reset" aria-label="Показать весь период" @click="focusKey = ''">
                {{ pinned.label }} <Icon name="close" :size="13" />
              </button>
            </div>
            <div v-if="!showHistory" class="stats-sort" role="group" aria-label="Сортировка">
              <button v-for="option in rankSorts" :key="option.id" class="stats-sort-btn" :class="{ on: rankSort === option.id }"
                :aria-pressed="rankSort === option.id" type="button" @click="rankSort = option.id">
                {{ option.label }}
              </button>
            </div>
            <span v-else class="dim t-13">{{ plural(report.history.length, 'запись', 'записи', 'записей') }}</span>
          </div>
          <div v-if="showHistory" class="stats-history">
            <section v-for="day in historyGroups" :key="day.day">
              <h3>{{ day.day }}</h3>
              <ol class="stats-list">
                <li v-for="(event, i) in day.events" :key="event.at + ':' + i">
                  <button type="button" class="stats-row" :class="{playing: playing(event.id)}" :disabled="together.isGuest" @click="listen(event.id)">
                    <time class="stats-when" :datetime="new Date(event.at).toISOString()">{{ clock.format(event.at) }}</time>
                    <span class="cover stats-cover">
                      <img v-if="event.cover" :src="event.cover" alt="" loading="lazy" decoding="async" />
                      <Icon v-else name="note" :size="16" class="faint" />
                      <span class="stats-play" :class="{busy: opening === event.id}"><q-spinner v-if="opening === event.id" size="17px" />
                        <Icon v-else :name="playing(event.id) ? 'pause' : 'play'" :size="16" />
                      </span>
                    </span>
                    <span class="stats-row-meta">
                      <strong class="ellipsis t-13 w-600">{{ event.title }}</strong>
                      <span class="dim t-12 ellipsis">{{ event.artist }}</span>
                    </span>
                    <span class="stats-badge">{{ listeningTime(event.seconds) }}</span>
                  </button>
                </li>
              </ol>
            </section>
            <button v-if="shown < report.history.length" class="btn load-earlier" type="button" @click="shown += 50">Показать ещё</button>
          </div>
          <div v-else class="stats-columns">
            <section v-for="section in sections" :key="section.label" class="stats-block">
              <h3>{{ section.label }}</h3>
              <ol class="stats-list">
                <li v-for="(row, i) in section.rows" :key="row.key">
                  <button type="button" class="stats-row" :disabled="!section.artists && together.isGuest"
                    :class="{ playing: !section.artists && playing(row.key) }"
                    @click="section.artists ? openArtist(row) : listen(row.key)">
                    <span class="stats-rank">{{ i + 1 }}</span>
                    <span class="cover stats-cover" :class="{ round: section.artists }">
                      <img v-if="row.cover" :src="row.cover" alt="" loading="lazy" decoding="async" />
                      <Icon v-else :name="section.artists ? 'person' : 'note'" :size="16" class="faint" />
                      <span class="stats-play" :class="{busy: !section.artists && opening === row.key}">
                        <q-spinner v-if="!section.artists && opening === row.key" size="17px" />
                        <Icon v-else :name="section.artists ? 'chevronRight' : playing(row.key) ? 'pause' : 'play'" :size="16" />
                      </span>
                    </span>
                    <span class="stats-row-meta">
                      <strong class="ellipsis t-13 w-600" :title="row.label">{{ row.label }}</strong>
                      <span v-if="section.artists" class="stats-meter">
                        <span :style="{ width: row.share + '%' }" />
                      </span>
                      <span v-else class="dim t-12 ellipsis">{{ row.sub }}</span>
                    </span>
                    <span class="stats-badge">{{ row.value }}</span>
                  </button>
                </li>
              </ol>
              <p v-if="!section.rows.length" class="dim t-13">Учитываются прослушивания от 20 секунд.</p>
            </section>
          </div>

        </template>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import LibraryHint from "@/components/library/LibraryHint.vue";
import { computed, ref, shallowRef, watch, onBeforeUnmount, onMounted, toRaw } from "vue";
import { Notify } from "quasar";
import { useRouter } from "vue-router";
import { convertFileSrc } from "@tauri-apps/api/core";
import { api } from "@/api/client";
import { musicTrackId } from "@/lib/musicClips";
import { usePlayerStore } from "@/stores/player";
import { useTogetherStore } from "@/stores/together";
import { useWorkspaceToolsStore } from "@/stores/workspaceTools";
import { useLibraryToolsStore } from "@/stores/libraryTools";
import { isLibraryTrack } from "@/lib/libraryTools/playback";
import { asTrack } from "@/lib/libraryTools/model";
import { listeningReport, listeningTime, type PlayEvent } from "@/lib/listeningReport";
import ListeningChart from "@/components/library/ListeningChart.vue";
import CatalogHeader from "@/components/library/CatalogHeader.vue";
import { askConfirm } from "@/lib/dialogs";
import Icon from "@/components/Icon.vue";
import { plural } from "@/lib/format";
import { useStatsStore, type RankRow } from "@/stores/stats";

const stats = useStatsStore();
const days = ref(7);
const periods = [
  { days: 7, label: "Неделя" },
  { days: 30, label: "Месяц" },
  { days: 365, label: "Год" },
];
const rankSort = ref<"time" | "plays">("time");
const rankSorts = [
  { id: "time", label: "По времени" },
  { id: "plays", label: "По прослушиваниям" },
] as const;

const showHistory = ref(false);
const shown = ref(50);
const focusKey = ref('');
const router = useRouter();
const player = usePlayerStore();
const together = useTogetherStore();
const workspace = useWorkspaceToolsStore();
const local = useLibraryToolsStore();
const opening = ref('');
const clock = new Intl.DateTimeFormat("ru", { hour: "2-digit", minute: "2-digit" });
const dayStamp = new Intl.DateTimeFormat("ru", { weekday: "long", day: "numeric", month: "long", year: "numeric" });
const report = shallowRef(listeningReport(toRaw(stats.events), days.value));
const historyGroups = computed(() => {
  const groups: { day: string; events: PlayEvent[] }[] = [];
  for (const event of report.value.history.slice(0, shown.value)) {
    const day = dayStamp.format(event.at);
    const last = groups.at(-1);
    if (last?.day === day) last.events.push(event);
    else groups.push({ day, events: [event] });
  }
  return groups;
});
function updateReport() {
  report.value = listeningReport(toRaw(stats.events), days.value, focusKey.value);
  if (focusKey.value && !report.value.history.length) focusKey.value = '';
}
watch(days, () => { focusKey.value = ''; shown.value = 50; });
watch(focusKey, () => { shown.value = 50; });
watch([days, focusKey, () => !!stats.events.at(-1)?.seconds, () => stats.events.length, () => stats.events.at(-1)?.at,
  () => Math.floor((stats.events.at(-1)?.seconds || 0) / 10)], updateReport);

function openArtist(row: RankRow) {
  if (row.key.startsWith('local-artist:')) {
    local.selectedPlaylist = '';
    local.query = row.label;
    workspace.open = 'library';
    return;
  }
  if (/^[1-9]\d*$/.test(row.key)) void router.push('/artist/' + row.key);
  else void router.push({ path: '/search', query: { q: row.label } });
}
function playing(id: string) {
  return id === player.current?.id && player.playRequested;
}
function refreshStats() {
  if (!document.hidden) updateReport();
}
onMounted(() => document.addEventListener('visibilitychange', refreshStats));
onBeforeUnmount(() => {
  document.removeEventListener('visibilitychange', refreshStats);
  opening.value = '';
});
async function listen(id: string) {
  if (together.isGuest || opening.value === id) return;
  if (id === player.current?.id) {
    opening.value = '';
    player.toggle();
    return;
  }
  opening.value = id;
  const isCurrent = player.reservePlayback();
  try {
    let track = player.queue.find(track => track.id === id);
    if (!track && isLibraryTrack(id)) {
      if (!local.ready) await local.init();
      const entry = local.entries.find(item => item.id === id);
      if (entry) track = asTrack(entry, convertFileSrc);
    } else if (!track && musicTrackId(id)) track = await api.track(id);
    if (!isCurrent() || opening.value !== id || together.isGuest) return;
    if (!track || track.available === false || (track.id !== id && (!musicTrackId(id) || musicTrackId(track.id) !== musicTrackId(id)))) throw new Error();
    await player.playQueue([track], 0);
  } catch {
    if (opening.value === id && isCurrent()) Notify.create({ message: "Трек сейчас недоступен" });
  } finally {
    if (opening.value === id) opening.value = '';
  }
}


function rank(rows: RankRow[]) {
  const byPlays = rankSort.value === "plays";
  const key = byPlays ? "plays" : "seconds";
  const sorted = byPlays ? rows.filter(row => row.plays).sort((a, b) => b.plays - a.plays) : rows;
  const max = sorted[0]?.[key] || 1;
  return sorted.slice(0, 10).map(row => ({
    ...row,
    share: Math.round((row[key] / max) * 100),
    value: byPlays ? plural(row.plays, "раз", "раза", "раз") : listeningTime(row.seconds),
  }));
}
const sections = computed(() => [
  { label: "Треки", artists: false, rows: rank(report.value.tracks) },
  { label: "Исполнители", artists: true, rows: rank(report.value.artists) },
]);

const shortMonth = new Intl.DateTimeFormat("ru", { month: "short" });
const longMonth = new Intl.DateTimeFormat("ru", { month: "long", year: "numeric" });
const longDay = new Intl.DateTimeFormat("ru", { day: "numeric", month: "long" });
const shortDay = new Intl.DateTimeFormat("ru", { weekday: "short" });
const buckets = computed(() => {
  const groups: { key: string; label: string; short: string; seconds: number }[] = [];
  const year = days.value === 365;
  for (const row of report.value.daily) {
    const key = year ? row.day.slice(0, 7) : row.day;
    const last = groups.at(-1);
    if (last?.key === key) {
      last.seconds += row.seconds;
      continue;
    }
    const d = new Date(row.day + "T12:00:00");
    groups.push({
      key,
      label: year ? longMonth.format(d) : longDay.format(d),
      short: year ? shortMonth.format(d).replace(".", "") : days.value === 7 ? shortDay.format(d) : row.label,
      seconds: row.seconds,
    });
  }
  if (year && groups.length > 1) {
    for (const point of [groups[0], groups[groups.length - 1]]) point.short += " ’" + point.key.slice(2, 4);
  }
  return groups;
});
const pinned = computed(() => buckets.value.find(point => point.key === focusKey.value));

async function clear() {
  const ok = await askConfirm({
    title: "Очистить статистику?",
    message: "Вся локальная история прослушиваний будет удалена.",
    okLabel: "Очистить",
    danger: true,
  });
  if (ok) stats.clear();
}
</script>

<style scoped>
.stats-page { height: calc(100vh - 41px - var(--player-height, 78px)); }
.stats-content { padding-block-start: clamp(16px, 4vh, 36px); gap: 0; }
.listening {
  display: grid;
  grid-template-columns: minmax(215px, .52fr) minmax(0, 1fr);
  gap: clamp(24px, 5vw, 80px);
  align-items: center;
  padding: 10px 0 30px;
  border-bottom: 1px solid var(--line);
  font-variant-numeric: tabular-nums;
}
.listening-summary h2 {
  font: 710 clamp(28px, 3.5vw, 56px)/1.05 var(--font-creative);
  letter-spacing: -.045em;
  margin: 0;
}
.listening-summary p { margin: 6px 0 20px; color: var(--fg-dim); font-size: .82rem; }
.listening-summary dl { margin: 0; font-size: .83rem; }
.listening-summary dl > div { display: flex; align-items: baseline; gap: 10px; justify-content: space-between; padding-top: 7px; }
.listening-summary dt { color: var(--fg-dim); }
.listening-summary dd { margin: 0; font-weight: 600; }
.rank-header { display: flex; align-items: center; justify-content: space-between; gap: 6px; flex-wrap: wrap; margin: 28px 0 18px; }
.stats-views { display: flex; align-items: baseline; gap: 16px; flex-wrap: wrap; }
.stats-views button { padding: 3px 0; background: none; border: none; color: var(--fg-dim); font: 700 1.25rem/1.2 var(--font-creative); letter-spacing: -.025em; cursor: pointer; }
.stats-views button[aria-pressed="true"], .stats-views button:hover { color: var(--fg); }
.stats-views .stats-reset { display: inline-flex; align-items: center; gap: 5px; background: var(--hover); font: 550 .8rem/1.3 var(--font-creative); letter-spacing: 0; padding: 4px 8px; border-radius: 16px; }
.stats-history section + section { margin-top: 24px; }
.stats-history h3 { margin: 0 0 8px; color: var(--fg-dim); font: 550 .85rem/1.25 var(--font-creative); }
.stats-history h3::first-letter { text-transform: uppercase; }
.stats-when { font-size: .78rem; color: var(--fg-dim); font-variant-numeric: tabular-nums; width: 3.1em; }
.stats-row { width: 100%; background: transparent; color: inherit; text-align: left; border: 0; font: inherit; }
.stats-row:not(:disabled) { cursor: pointer; }
.stats-row.playing strong { color: var(--accent); }
.stats-cover { position: relative; overflow: hidden; }
.stats-play { position: absolute; inset: 0; display: grid; place-items: center; background: #0008; color: white; opacity: 0; }
.stats-row:not(:disabled):is(:hover,:focus-visible) .stats-play, .stats-play.busy { opacity: 1; }
.load-earlier { display: flex; margin: 20px auto; }

.stats-columns { grid-template-columns: repeat(2, minmax(0, 1fr)); gap: clamp(20px, 4vw, 64px); }
.stats-block { min-width: 0; gap: 8px; }
.stats-block h3 { margin: 0; color: var(--fg-dim); font: 550 .85rem/1.25 var(--font-creative); }
.stats-list { margin: 0; padding: 0; list-style: none; }
.stats-row { padding: 6px 4px; gap: 12px; }
.stats-row-meta { gap: 2px; }
.stats-cover { width: 42px; height: 42px; }
.stats-rank { text-align: center; }
.stats-badge { background: transparent; padding: 0; font-size: .76rem; }
.stats-meter { height: 3px; margin-top: 4px; }
@media (prefers-reduced-motion: no-preference) {
  .stats-play { transition: opacity .14s ease-out; }
}
@media (max-width: 780px) {
  .stats-columns, .listening { grid-template-columns: minmax(0, 1fr); }
  .listening-summary { display: grid; grid-template-columns: minmax(0, 1fr) minmax(0, 1fr); gap: 4px 14px; align-items: center; }
  .listening-summary dl { grid-column: 1 / -1; }
  .listening-summary p { margin: 0; text-align: end; }
  .listening-summary h2 { font-size: 1.55rem; }
}
</style>
