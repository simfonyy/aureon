<template>
  <section v-if="ui.settings.homeWavePinned" class="wave-feature" aria-labelledby="home-wave-heading">
    <div class="station-mark" aria-hidden="true" :class="{ playing: playing && ui.settings.animations }">
      <i v-for="(height, index) in [18, 32, 54, 76, 44, 63, 32, 18]" :key="index" :style="{ height: height + '%' }" />
    </div>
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

</script>

<style scoped>
.wave-feature { display: flex; align-items: center; gap: clamp(16px,3cqw,36px); padding: 16px 0 27px; margin-bottom: 24px; border-bottom: 1px solid var(--line); }
.station-mark { flex: none; display: flex; align-items: center; justify-content: center; gap: 3%; width: clamp(80px,12cqw,145px); aspect-ratio: 1; padding: 1%; border-radius: 50%; color: #220e34; background: #c5a5ff; }
.station-mark i { width: 4%; background: currentColor; border-radius: 20px; }
.wave-feature-copy { min-width: 0; flex: 1; }
.wave-feature h2 { margin: 0; font-size: clamp(32px,5.4cqw,72px); line-height: 1; font-weight: 750; letter-spacing: -.055em; color: var(--fg); }
.wave-feature p { margin: 7px 0; color: var(--fg-dim); text-overflow: ellipsis; overflow: hidden; white-space: nowrap; }
.wave-feature-actions { display:flex; align-items:center; flex-wrap:wrap; gap: 12px 18px; margin-top:14px; }
.wave-feature-actions a,.wave-listen { display:inline-flex; align-items:center; gap:7px; font:inherit; }
.wave-feature-actions a { color:var(--fg-dim); text-decoration:none; }
.wave-feature-actions a:hover { color:var(--fg); }
.wave-listen { padding:8px 16px; border:0; border-radius:24px; color:var(--bg); background:var(--fg); cursor:pointer; font-weight:650; }
.wave-listen:disabled { opacity:.6; }
@media (prefers-reduced-motion: no-preference) {
  .station-mark.playing i { animation: station-pulse 1.2s ease-in-out infinite alternate; }
  .station-mark.playing i:nth-child(3n) { animation-delay: -.7s; }
  .station-mark.playing i:nth-child(even) { animation-delay: -.35s; }
}
@keyframes station-pulse { to { transform: scaleY(.5); } }
</style>
