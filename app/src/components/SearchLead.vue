<template>
  <div class="result-lead" :class="{ 'with-pick': !!best && !!preview.length }">
    <section v-if="best" class="result-feature" :style="palette">
      <h2 class="h2">Лучшее совпадение</h2>
      <div class="search-best">
        <button class="best-main" type="button" @click="emit('activate')" :aria-label="action + ' ' + best.title">
          <span class="best-art" :class="{ round: best.kind === 'artist' }">
            <img v-if="best.cover && !broken" :src="best.cover" decoding="async" alt="" @error="broken = true" />
            <Icon v-else :name="best.kind === 'artist' ? 'person' : 'note'" :size="32" />
          </span>
          <span class="best-info">
            <strong :title="best.title">{{ best.title }}</strong>
            <span :title="best.subtitle">{{ best.subtitle }}</span>
          </span>
          <span class="best-action">
            <Icon :name="best.kind === 'track' ? playing ? 'pause' : 'play' : 'chevronRight'" :size="18" />
          </span>
        </button>
        <div v-if="track" class="best-tools">
          <button type="button" class="icon-btn" :aria-pressed="library.liked(track.id)" :aria-label="library.liked(track.id) ? 'Убрать из любимых' : 'Нравится'" @click="library.toggleLike(track)">
            <Icon :name="library.liked(track.id) ? 'heartFilled' : 'heart'" :size="18" />
          </button>
          <button type="button" class="icon-btn" aria-label="Меню трека">
            <Icon name="more" :size="19" />
            <TrackMenu :track="track" />
          </button>
        </div>
      </div>
    </section>
    <section v-if="preview.length" class="search-leading-tracks">
      <div class="result-heading">
        <h2 class="h2">Треки</h2>
        <button v-if="remaining.length > preview.length" type="button" class="all-tracks" @click="emit('expand')">
          Все {{ tracks.length }} <Icon name="chevronRight" :size="14" />
        </button>
      </div>
      <div class="lead-rows">
        <TrackRow v-for="item in preview" :key="item.track.id" :track="item.track" :index="item.index"
          :show-index="false" :show-album="!best" @play="emit('play', item.index)" />
      </div>
    </section>
  </div>
</template>

<script setup lang="ts">
import { computed, ref, watch } from 'vue';
import type { Track } from '@/api/types';
import type { bestCatalogMatch } from '@/lib/smartSearch';
import { useCoverPalette } from '@/composables/useCoverPalette';
import { useLibraryStore } from '@/stores/library';
import { usePlayerStore } from '@/stores/player/index';
import Icon from '@/components/Icon.vue';
import TrackMenu from '@/components/TrackMenu.vue';
import TrackRow from '@/components/TrackRow.vue';

const props = defineProps<{
  best: ReturnType<typeof bestCatalogMatch>;
  tracks: Track[];
}>();
const emit = defineEmits<{ activate: []; expand: []; play: [index: number] }>();
const player = usePlayerStore();
const library = useLibraryStore();
const broken = ref(false);
watch(() => props.best?.cover, () => { broken.value = false; });
const { style: palette } = useCoverPalette(() => broken.value ? null : props.best?.cover);
const track = computed(() => props.best?.kind === 'track' ? props.tracks.find(t => t.id === props.best?.id) : null);
const playing = computed(() => track.value && player.current?.id === track.value.id && player.playRequested);
const action = computed(() => track.value ? playing.value ? 'Приостановить' : 'Слушать' : 'Открыть');
const remaining = computed(() => props.tracks.map((track, index) => ({ track, index })).filter(t => t.track.id !== track.value?.id));
const preview = computed(() => remaining.value.slice(0, props.best ? 4 : 6));
</script>

<style scoped>
.result-lead { display: grid; grid-template-columns: minmax(0, 1fr); gap: 26px clamp(22px, 3cqw, 54px); margin-block-start: 26px; }
.result-lead.with-pick { grid-template-columns: minmax(0, 2fr) minmax(0, 3fr); }
.result-lead section { min-width: 0; display: grid; grid-template-columns: minmax(0, 1fr); grid-template-rows: auto 1fr; }
.lead-rows { min-width: 0; }
.result-heading { display: flex; align-items: center; justify-content: space-between; }
.result-lead .h2 { margin: 0; line-height: 1.4; }
.result-lead section > :first-child { margin-bottom: 12px; }
.all-tracks {
  display: inline-flex; align-items: center; gap: 4px; color: var(--fg-dim);
  font-size: .82rem; font-weight: 540; padding: 3px 4px; cursor: pointer; border: 0; background: none;
}
.all-tracks:hover { color: var(--fg); }
.search-best {
  position: relative; isolation: isolate; display: grid; min-height: 160px;
  --tint: var(--cover-accent, var(--accent));
  background: radial-gradient(ellipse at 0% 0%, color-mix(in srgb, var(--tint) 22%, transparent), transparent 86%), var(--quiet);
  border-radius: var(--radius);
}
.search-best::before {
  content: ""; position: absolute; inset: 0; border-radius: inherit; z-index: -1; opacity: 0;
  background: color-mix(in srgb, var(--tint) 8%, transparent); transition: opacity 200ms ease;
}
.search-best:has(.best-main:is(:hover,:focus-visible))::before { opacity: 1; }
.best-main {
  display: flex; flex-direction: column; align-items: flex-start; justify-content: space-between;
  text-align: left; gap: 14px; padding: 18px 20px; background: none; border: 0;
  min-width: 0; border-radius: inherit; color: var(--fg); font: inherit; cursor: pointer;
}
.best-art {
  display: grid; place-items: center; width: clamp(78px, 8.7cqw, 116px); aspect-ratio: 1;
  background: var(--surface); border-radius: var(--row-radius); overflow: hidden; box-shadow: 0 6px 18px #0002;
}
.best-art.round { border-radius: 50%; }
.best-art img { width: 100%; height: 100%; object-fit: cover; transition: transform 300ms var(--ui-ease); }
.best-main:hover img { transform: scale(1.045); }
.best-info { width: calc(100% - 52px); }
.best-info strong {
  display: -webkit-box; overflow: hidden; overflow-wrap: anywhere; -webkit-line-clamp: 2; -webkit-box-orient: vertical;
  font: 735 calc(clamp(20px, 2.25cqw, 34px) * var(--text-scale, 1))/1.12 var(--font-creative);
  letter-spacing: -.045em; padding-bottom: .06em;
}
.best-info > span {
  display: block; overflow: hidden; text-overflow: ellipsis; white-space: nowrap;
  font-size: calc(13px * var(--text-scale, 1)); margin-top: 5px; color: var(--fg-dim);
}
.best-action {
  display: grid; position: absolute; bottom: 18px; right: 18px; place-items: center;
  background: var(--fg); color: var(--bg); width: 42px; height: 42px;
  border-radius: 50%; transition: transform 150ms var(--ui-ease);
}
.best-main:is(:hover,:focus-visible) .best-action { transform: scale(1.06); }
.best-main:active .best-action { transform: scale(.96); }
.best-tools { display: flex; position: absolute; top: 14px; right: 12px; gap: 4px; }
.best-tools [aria-pressed="true"] { color: var(--accent-ink); }
@container search (max-width: 780px) {
  .result-lead.with-pick { grid-template-columns: minmax(0,1fr); }
}
.result-lead:not(.with-pick) .search-best { min-height: 0; }
.result-lead:not(.with-pick) .best-main { flex-direction: row; align-items: center; padding: 14px; padding-right: 160px; }
.result-lead:not(.with-pick) .best-art { width: 72px; flex: none; }
.result-lead:not(.with-pick) .best-info { width: auto; flex: 1; min-width: 0; }
.result-lead:not(.with-pick) .best-action { inset-block: 0; margin: auto; }
.result-lead:not(.with-pick) .best-tools { inset: 0 70px 0 auto; align-items: center; }
@container search (max-width: 780px) {
  .result-lead .search-best { min-height: 0; }
  .result-lead .best-main { flex-direction: row; align-items: center; padding: 12px 148px 12px 12px; }
  .result-lead .best-art { width: 66px; flex: none; }
  .result-lead .best-info { width: auto; flex: 1; min-width: 0; }
  .result-lead .best-action { inset-block: 0; margin: auto; }
  .result-lead .best-tools { inset: 0 70px 0 auto; align-items: center; }
}
@container search (max-width: 480px) {
  .result-lead .search-best .best-main { padding: 10px 62px 10px 10px; }
  .result-lead .search-best .best-art { width: 52px; }
  .result-lead .best-tools { display: none; }
  .result-lead .best-action { width: 34px; height: 34px; right: 14px; }
}
@media (prefers-reduced-motion: reduce) {
  .best-art img, .best-action, .search-best::before { transition: none; }
}
</style>
