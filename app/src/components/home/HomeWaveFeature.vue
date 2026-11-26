<template>
  <section v-if="ui.settings.homeWavePinned" class="wave-feature" aria-labelledby="home-wave-heading">
    <WaveArtwork :animated="ui.settings.animations" :playing="player.isPlaying" />
    <div class="wave-feature-copy">
      <h2 id="home-wave-heading">Моя волна</h2>
      <p v-if="active && player.current">{{ player.current.title }} · {{ artistNames(player.current.artists) }}</p>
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
import { artistNames } from '@/lib/format';
import { usePlayerStore } from '@/stores/player';
import { useTogetherStore } from '@/stores/together';
import { useUiStore } from '@/stores/ui';

const player = usePlayerStore();
const together = useTogetherStore();
const ui = useUiStore();
const station = 'user:onyourwave';
const active = computed(() => player.isWave && player.stationId === station && Boolean(player.current));
const playing = computed(() => active.value && player.isPlaying);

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
  align-items: center;
  min-height: clamp(186px, 26cqw, 284px);
  padding: 18px 16px;
  margin-bottom: 14px;
  background: transparent;
  color: #fff;

}
.wave-feature-copy { position: relative; min-width: 0; text-align: center; text-shadow: 0 1px 10px #160a22; }
.wave-feature h2 { margin: 0; font-size: clamp(32px,4.5cqw,55px); line-height: 1; font-weight: 750; letter-spacing: -.055em; color: inherit; }
.wave-feature p { margin: 7px 0; color: #e7dce8; text-overflow: ellipsis; overflow: hidden; white-space: nowrap; }
.wave-feature-actions { display:flex; align-items:center; flex-wrap:wrap; justify-content:center; gap: 12px 18px; margin-top:14px; }
.wave-feature-actions a,.wave-listen { display:inline-flex; align-items:center; gap:7px; font:inherit; }
.wave-feature-actions a { color:#e7dce8; text-decoration:none; }
.wave-feature-actions a:hover { color:#fff; }
.wave-listen { padding:8px 16px; border:0; border-radius:24px; color:#171018; background:#fff; cursor:pointer; font-weight:650; }
.wave-listen:disabled { opacity:.6; }
</style>
