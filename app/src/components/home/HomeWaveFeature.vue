<template>
  <section v-if="ui.settings.homeWavePinned" class="wave-feature" aria-labelledby="home-wave-heading">
    <svg class="wave-feature-art" aria-hidden="true" viewBox="0 0 800 260" preserveAspectRatio="xMidYMid slice"
      :class="{ moving: playing && ui.settings.animations }">
      <defs>
        <linearGradient id="home-wave-ink" x1="0" x2="1" y1=".8" y2=".2">
          <stop stop-color="#6a3aba"/><stop offset=".38" stop-color="#c681ff"/>
          <stop offset=".68" stop-color="#ff97b1"/><stop offset="1" stop-color="#ffd7a2"/>
        </linearGradient>
      </defs>
      <g fill="none" stroke="url(#home-wave-ink)" stroke-width="1.4">
        <path v-for="(line, i) in strands" :key="i" :d="line" />
      </g>
    </svg>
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

const strands = Array.from({ length: 48 }, (_, row) => {
  const phase = row / 47;
  return Array.from({ length: 121 }, (_, step) => {
    const x = step * 7 - 20;
    const y = 137 + 72 * Math.sin(x / 106 + phase * 2.1)
      + 34 * Math.cos(x / 53 - phase * 1.8) + (phase - .5) * 59;
    return (step ? 'L' : 'M') + x + ' ' + y.toFixed(1);
  }).join(' ');
});
</script>

<style scoped>
.wave-feature {
  position: relative;
  isolation: isolate;
  overflow: hidden;
  display: flex;
  align-items: center;
  min-height: clamp(200px, 23cqw, 292px);
  padding: clamp(22px, 3.4cqw, 46px);
  margin-bottom: 20px;
  border-radius: 16px;
  color: #fff;
  background: radial-gradient(ellipse at 90% 70%, #462139, transparent 65%), #1c1029;
}
.wave-feature-art { position: absolute; z-index: -1; inset: 0 0 0 auto; width: 75%; height: 100%; mask-image: linear-gradient(90deg, transparent, black 31%); }
.wave-feature-copy { min-width: 0; max-width: 60%; }
.wave-feature h2 { margin: 0; font-size: clamp(38px, 5.6cqw, 76px); font-weight: 750; letter-spacing: -.055em; line-height: 1.04; }
.wave-feature p { margin: 9px 0 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; color: #f6e6f4; }
.wave-feature-actions { display: flex; flex-wrap: wrap; align-items: center; gap: 12px 20px; margin-top: 22px; }
.wave-feature-actions a, .wave-listen { display: inline-flex; align-items: center; gap: 6px; font: inherit; }
.wave-feature-actions a { color: white; text-decoration: none; }
.wave-feature-actions a:hover { text-decoration: underline; }
.wave-listen { padding: 10px 17px; border: 0; border-radius: 24px; background: white; color: #211327; font-weight: 650; cursor: pointer; }
.wave-listen:disabled { opacity: .65; }
@container home-content (max-width: 550px) {
  .wave-feature-copy { max-width: 90%; }
  .wave-feature-art { width: 62%; opacity: .65; }
}
@media (prefers-reduced-motion: no-preference) {
  .wave-feature-art.moving g { animation: wave-drift 6s ease-in-out infinite alternate; }
}
@keyframes wave-drift { to { transform: translate(18px, -8px); } }
</style>
