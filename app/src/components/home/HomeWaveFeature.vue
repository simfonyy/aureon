<template>
  <section v-if="ui.settings.homeWavePinned" class="wave-feature" aria-labelledby="home-wave-heading">
    <div class="wave-stage">
      <WaveArtwork :animated="ui.settings.animations" :playing="player.isPlaying" :paused="paused" />
    </div>
    <div class="wave-feature-copy">
      <h2 id="home-wave-heading">Моя волна</h2>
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
import { computed } from 'vue';
import WaveArtwork from './WaveArtwork.vue';
import Icon from '@/components/Icon.vue';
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
  grid-template-columns: minmax(0, 1fr);
  align-items: stretch;
  width: min(100%, 780px);
  min-height: clamp(186px, 26cqw, 284px);
  margin: 0 auto 14px;
  background: transparent;
  color: #fff;

}
.wave-stage { position: relative; grid-area: 1 / 1; min-width: 0; }
.wave-feature-copy { grid-area: 1 / 1; align-self: center; position: relative; justify-self: center; text-align: center; padding: 16px; pointer-events: none; }
.wave-feature h2 { margin: 0; font-size: clamp(32px,4.5cqw,55px); line-height: 1; font-weight: 750; letter-spacing: -.055em; color: inherit; text-shadow: 0 2px 12px #0009; }
.wave-feature-actions { display:flex; align-items:center; flex-wrap:wrap; justify-content:center; gap: 10px 16px; margin-top:14px; }
.wave-feature-actions a,.wave-listen { pointer-events:auto; display:inline-flex; align-items:center; gap:7px; font:inherit; }
.wave-feature-actions a { color:#e7dce8; text-decoration:none; }
.wave-feature-actions a:hover { color:#fff; }
.wave-listen { padding:8px 16px; border:0; border-radius:24px; color:#171018; background:#fff; cursor:pointer; font-weight:650; }
.wave-listen:disabled { opacity:.6; }
</style>
