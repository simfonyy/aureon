<template>
  <section v-if="ui.settings.homeWavePinned" class="wave-feature" aria-labelledby="home-wave-heading">
    <div class="wave-stage">
      <WaveArtwork :animated="ui.settings.animations" :playing="player.isPlaying" :paused="paused" />
    </div>
    <div class="wave-feature-copy">
      <h2 id="home-wave-heading">Моя волна</h2>
      <div v-if="active && player.current" class="wave-track">
        <span class="wave-track-cover" aria-hidden="true">
          <img v-if="cover && cover !== failedCover" :key="cover" :src="cover" alt="" width="35" height="35"
            @error="failedCover = ($event.currentTarget as HTMLImageElement).getAttribute('src')" />
          <Icon v-else name="note" :size="16" />
        </span>
        <div class="wave-track-text">
          <strong :title="player.current.title">{{ player.current.title }}</strong>
          <span v-if="artists" :title="artists">{{ artists }}</span>
        </div>
      </div>
      <div class="wave-feature-actions">
        <button type="button" class="wave-listen" :disabled="player.loading || together.isGuest" @click="listen">
          <q-spinner v-if="player.loading" size="16px" />
          <Icon v-else :name="playing ? 'pause' : 'play'" :size="17" />
          {{ playing ? 'Пауза' : active ? 'Продолжить' : 'Слушать' }}
        </button>
        <router-link to="/wave">Открыть волну <Icon name="chevronRight" :size="14" /></router-link>
      </div>
    </div>
  </section>
</template>

<script setup lang="ts">
import { computed, ref } from 'vue';
import WaveArtwork from './WaveArtwork.vue';
import Icon from '@/components/Icon.vue';
import { artistNames } from '@/lib/format';
import { usePlayerStore } from '@/stores/player';
import { useTogetherStore } from '@/stores/together';
import { useUiStore } from '@/stores/ui';

const player = usePlayerStore();
const together = useTogetherStore();
const ui = useUiStore();
const station = 'user:onyourwave';
const active = computed(() => player.isWave && player.stationId === station &&
  player.stationSeeds.every(seed => seed === station) && Boolean(player.current));
const playing = computed(() => active.value && player.isPlaying);
const artists = computed(() => player.current ? artistNames(player.current.artists) : '');
const cover = computed(() => player.current?.cover_url);
const failedCover = ref<string | null>(null);
const paused = computed(() => Boolean(player.current) && !player.isPlaying && !player.loading);

function listen() {
  if (active.value) player.toggle();
  else void player.startWave(station, 'Моя волна');
}

</script>

<style scoped>
.wave-feature {
  position: relative;
  isolation: isolate;
  overflow: hidden;
  display: grid;
  grid-template-columns: minmax(0, .95fr) minmax(0, 1.05fr);
  align-items: stretch;
  width: min(100%, 780px);
  min-height: clamp(186px, 26cqw, 284px);
  margin: 0 auto 14px;
  background: transparent;
  color: #fff;

}
.wave-stage { position: relative; grid-area: 1 / 2; min-width: 0; }
.wave-feature-copy { grid-area: 1 / 1; align-self: center; min-width: 0; padding: 16px 4px 16px clamp(4px, 4cqw, 54px); }
.wave-feature h2 { margin: 0; font-size: clamp(32px,4.5cqw,55px); line-height: 1; font-weight: 750; letter-spacing: -.055em; color: inherit; }
.wave-track { display: flex; align-items: center; gap: 10px; margin-top: 18px; }
.wave-track-cover { display: grid; place-items: center; flex: none; width: 35px; height: 35px; overflow: hidden; border-radius: 6px; background: var(--surface-2, #222); color: var(--fg-dim); }
.wave-track-cover img { object-fit: cover; }
.wave-track-text { display: grid; gap: 2px; min-width: 0; }
.wave-track-text > * { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.wave-track-text strong { font-size: 15px; line-height: 1.2; font-weight: 650; }
.wave-track-text span { font-size: 12px; line-height: 1.3; color: #bdb9c1; }
.wave-feature-actions { display:flex; align-items:center; flex-wrap:wrap; gap: 10px 16px; margin-top:20px; }
.wave-feature-actions a,.wave-listen { display:inline-flex; align-items:center; gap:7px; font:inherit; }
.wave-feature-actions a { color:#e7dce8; text-decoration:none; }
.wave-feature-actions a:hover { color:#fff; }
.wave-listen { padding:8px 16px; border:0; border-radius:24px; color:#171018; background:#fff; cursor:pointer; font-weight:650; }
.wave-listen:disabled { opacity:.6; }
</style>
