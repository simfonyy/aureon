<template>
  <section v-if="ui.settings.homeWavePinned" class="wave-feature" :class="{ 'wave-live': playing, 'wave-paused': paused, 'wave-motion': ui.motionEnabled, 'wave-compact': ui.settings.economyMode }"
    :style="{ '--wave-edge': colors[0], '--wave-core': colors[2], '--wave-fold': colors[1] }"
    data-wave-interactive aria-labelledby="home-wave-heading">
    <div v-if="!ui.settings.economyMode" class="wave-stage">
      <WaveArtwork :animated="ui.motionEnabled" :playing="player.isPlaying" :paused="paused"
        :palette="colors" :track="trackKey"
        :suspended="player.fullscreen || player.showLyrics" />
    </div>
    <div class="wave-feature-copy">
      <h2 id="home-wave-heading"><router-link to="/wave" aria-label="Открыть волну"><Icon v-if="ui.settings.economyMode" name="wave" :size="30" />Моя волна</router-link></h2>
      <div class="wave-feature-actions">
        <button type="button" class="wave-listen" :disabled="together.isGuest" @click="listen">
          <q-spinner v-if="changing && player.playRequested" size="16px" />
          <Icon v-else :name="playing ? 'pause' : 'play'" :size="17" />
          {{ playing ? 'Пауза' : active || changing ? 'Продолжить' : 'Слушать' }}
        </button>
        <button v-if="active && !together.isGuest" type="button" class="wave-configure wave-skip" :disabled="!!player.pendingStation"
          aria-label="Следующий трек" title="Следующий трек" @click="player.next(false)">
          <Icon name="next" :size="17" />
        </button>
        <router-link class="wave-configure" to="/wave?filters=1" aria-label="Настроить волну">
          <Icon name="tune" :size="17" />Настроить
        </router-link>
      </div>
    </div>
  </section>
</template>

<script setup lang="ts">
import { computed, defineAsyncComponent } from 'vue';
import { useWavePalette } from './useWavePalette';
const WaveArtwork = defineAsyncComponent(() => import('./WaveArtwork.vue'));
import Icon from '@/components/Icon.vue';
import { usePlayerStore } from '@/stores/player';
import { useTogetherStore } from '@/stores/together';
import { useUiStore } from '@/stores/ui';

const player = usePlayerStore();
const together = useTogetherStore();
const ui = useUiStore();
const station = 'user:onyourwave';
const { colors, trackKey } = useWavePalette();
const active = computed(() => player.isWave && player.stationId === station &&
  player.stationSeeds.every(seed => seed === station) && Boolean(player.current));
const changing = computed(() => player.pendingStation === station || (active.value && player.loading));
const playing = computed(() => (active.value || changing.value) && player.playRequested);
const paused = computed(() => active.value && !player.isPlaying && !player.loading);

function listen() {
  if (active.value || changing.value) player.toggle();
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
  min-height: clamp(220px, min(35cqw, 40vh), 440px);
  margin: -22px 0 clamp(12px, 1.8vh, 24px);
  color: #fff;
}
.wave-feature::before {
  content: "";
  position: absolute;
  inset: 0;
  pointer-events: none;
  background:
    radial-gradient(ellipse 29% 52% at 39% 48%, color-mix(in srgb, var(--wave-edge) 25%, transparent), transparent),
    radial-gradient(ellipse 23% 50% at 60% 54%, color-mix(in srgb, var(--wave-fold) 21%, transparent), transparent),
    radial-gradient(ellipse 13% 48% at 53% 51%, color-mix(in srgb, var(--wave-core) 16%, transparent), transparent);
  opacity: .78;
  transition: opacity .6s ease;
}
.wave-live::before, .wave-feature:focus-within::before, .wave-feature:has(.wave-stage:hover)::before { opacity: 1; }
.wave-stage { position: relative; grid-area: 1 / 1; justify-self: center; width: 100%; }
.wave-feature-copy { grid-area: 1 / 1; align-self: center; position: relative; justify-self: center; text-align: center; pointer-events: none; }
.wave-paused .wave-feature-copy { transform: translateY(clamp(36px, 5.3vh, 60px)); }
.wave-feature h2 { margin: 0; font-size: clamp(38px, 5.3cqw, 76px); line-height: 1.05; font-weight: 725; letter-spacing: -.06em; color: inherit; text-shadow: 0 4px 19px #110a2499, 0 1px 4px #18081970; }
.wave-feature a { pointer-events: auto; color: inherit; text-decoration: none; }
.wave-feature-actions { display: flex; align-items: center; justify-content: center; gap: 8px; margin-top: 16px; }
.wave-feature-actions > * {
  pointer-events: auto; display: inline-flex; align-items: center; justify-content: center; gap: 7px;
  height: 40px; border-radius: 24px; font: inherit; transition: transform 160ms ease-out, background-color 160ms;
}
.wave-feature-actions .wave-configure {
  padding: 0 16px; color: #fff; background: #100c1899; box-shadow: inset 0 0 0 1px #ffffff38;
  border: 0; font-size: 13px; font-weight: 590; cursor: pointer;
}
.wave-feature-actions .wave-skip { width: 40px; padding: 0; }
.wave-feature-actions .wave-configure:hover { background: #16121ded; }
.wave-feature-actions .wave-listen { padding: 0 20px 0 17px; border: 0; color: #121018; background: #fff; cursor: pointer; font-weight: 650; font-size: 14px; box-shadow: 0 4px 14px #11072025; }
.wave-listen:disabled { opacity: .66; }
@media (max-height: 680px) {
  .wave-feature { min-height: 206px; margin-bottom: 8px; }
  .wave-feature-actions { margin-top: 11px; }
}
.wave-compact {
  min-height: 0;
  margin: 0 0 28px;
  padding-block: clamp(16px, 3.4vh, 40px);
  border-bottom: 1px solid var(--line);
  color: var(--fg);
}
.wave-compact::before { content: none; }
.wave-compact .wave-feature-copy {
  display: flex; align-items: center; justify-content: space-between; gap: 16px; flex-wrap: wrap;
  text-align: left; justify-self: stretch; transform: none;
}
.wave-compact h2 { text-shadow: none; font-size: clamp(30px, 4cqw, 48px); }
.wave-compact h2 a { display: inline-flex; align-items: center; gap: 12px; }
.wave-compact h2 svg { color: var(--accent); }
.wave-compact .wave-feature-actions { margin-top: 0; }
.wave-compact .wave-listen { background: var(--fg); color: var(--bg); box-shadow: none; }
.wave-compact .wave-configure { color: var(--fg); background: var(--surface); box-shadow: inset 0 0 0 1px var(--line); }
.wave-compact .wave-configure:hover { background: var(--hover); }
.wave-feature :focus-visible { outline: 2px solid var(--fg); outline-offset: 4px; }
@keyframes wave-arrive { from { opacity: 0; translate: 0 7px; } }
@media (prefers-reduced-motion: no-preference) {
  .wave-motion .wave-feature-copy { transition: opacity 260ms ease, transform 460ms cubic-bezier(.22,.7,.22,1); }
  .wave-motion .wave-feature-copy { animation: wave-arrive 330ms ease-out; }
  .wave-motion:not(.wave-paused, [data-pulling]) .wave-stage:not(:has(.fallback))::after {
    content: ""; position: absolute; inset: 0; margin: auto;
    height: 67%; max-width: 100%; aspect-ratio: 1.18; border-radius: 50%;
    cursor: grab; touch-action: pan-y;
  }
  .wave-motion[data-pulling] { cursor: grabbing; user-select: none; }
  .wave-motion[data-pulling] .wave-feature-copy { opacity: 0; transform: scale(.96); transition-duration: 160ms; }
  .wave-motion[data-pulling] .wave-feature-copy * { pointer-events: none; }
  .wave-motion .wave-feature-actions > :hover { transform: translateY(-2px); }
  .wave-motion .wave-feature-actions > :active { transform: scale(.96); }
}
</style>
