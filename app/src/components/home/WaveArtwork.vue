<template>
  <canvas ref="surface" class="wave-artwork" width="384" height="240" aria-hidden="true" />
</template>

<script setup lang="ts">
import { onMounted, onUnmounted, ref, watch } from 'vue';
import { useUiStore } from '@/stores/ui';
import { frequencyData, audioSampleRate } from '@/lib/audio';

const props = defineProps<{ animated: boolean; playing: boolean }>();
const ui = useUiStore();
const surface = ref<HTMLCanvasElement>();
let dispose: (() => void) | undefined;

onMounted(() => {
  const canvas = surface.value!;
  const ctx = canvas.getContext('2d');
  if (!ctx) return;

  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  const sections = 48;
  const strips = 20;
  const vertices = Array.from({ length: (sections + 1) * (strips + 1) }, (_, i) => {
    const latitude = (Math.floor(i / (sections + 1)) / strips - .5) * Math.PI;
    const longitude = (i % (sections + 1) / sections - .5) * Math.PI;
    return {
      x: Math.cos(latitude) * Math.sin(longitude),
      y: Math.sin(latitude),
      z: Math.cos(latitude) * Math.cos(longitude),
    };
  });
  const points = new Float32Array(vertices.length * 2);
  let pigment: CanvasGradient;
  let reflection: CanvasGradient;
  let mid = 0;
  let trebleFloor = 0;
  let ray = 0;
  let impact = 0;
  let origin = 0;
  let clickPhase = 1;
  let pattern = 0;
  let nextOrigin: number | null = null;
  function startCycle(position: number) {
    origin = position;
    pattern = (pattern + 1) % 3;
    clickPhase = 0;
  }
  let beatAge = 1;
  let beatStrength = 0;
  let bassFloor = 0;
  let visible = false;
  let time = 0;
  let pulse = 0;
  let timer: number | undefined;
  let previous = 0;

  function paint() {
    if (!ctx) return;
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.save();
    ctx.translate(canvas.width / 2, canvas.height / 2);
    const swell = beatStrength * Math.sin(Math.PI * beatAge) ** 2;
    for (let i = 0; i < vertices.length; i++) {
      const { x, y, z } = vertices[i];
      const axis = pattern === 0 ? x : pattern === 1 ? y + .35 * x : z - .6 * x;
      const distance = Math.abs(axis - origin) - clickPhase * 1.8;
      const ripple = impact * Math.exp(-distance * distance * 16);
      const folds = Math.sin(4 * x + 2 * y + time * 1.4) * Math.cos(3 * y - time);
      const radius = 89 + 12 * pulse + (7 + mid * 10) * folds + 21 * ripple
        + swell * 12 * Math.sin(4 * y + 2 * x);
      const perspective = 390 / (390 - z * radius);
      points[i * 2] = x * radius * perspective;
      points[i * 2 + 1] = y * radius * perspective;
    }
    for (let row = 0; row < strips; row++) {
      ctx.beginPath();
      for (let col = 0; col <= sections; col++) {
        const i = (row * (sections + 1) + col) * 2;
        ctx.lineTo(points[i], points[i + 1]);
      }
      for (let col = sections; col >= 0; col--) {
        const i = ((row + 1) * (sections + 1) + col) * 2;
        ctx.lineTo(points[i], points[i + 1] + .8);
      }
      ctx.closePath();
      ctx.fillStyle = pigment;
      ctx.globalAlpha = .65 + .32 * Math.sin(Math.PI * row / strips);
      ctx.fill();
      const light = Math.max(ray, impact * .8);
      if (light > .04) {
        ctx.save();
        ctx.translate((origin + (1 - impact) * .35) * 105, 0);
        ctx.globalCompositeOperation = 'screen';
        ctx.globalAlpha = light * (.25 + .7 * row / strips);
        ctx.fillStyle = reflection;
        ctx.fill();
        ctx.restore();
      }
    }
    ctx.restore();
  }

  function bandEnergy(bins: Uint8Array | null, hz: number, low: number, high: number) {
    if (!bins) return 0;
    const first = Math.ceil(low / hz);
    const last = Math.min(bins.length, Math.ceil(high / hz));
    let sum = 0;
    for (let i = first; i < last; i++) sum += bins[i] ** 2;
    return Math.sqrt(sum / Math.max(1, last - first)) / 255;
  }

  function frame() {
    const now = performance.now();
    const dt = Math.min(now - previous, 100) / 1000;
    time += dt;
    previous = now;
    const bins = props.playing ? frequencyData() : null;
    const hz = bins ? audioSampleRate() / (2 * bins.length) : 1;
    const bass = bandEnergy(bins, hz, 40, 170);
    const body = bandEnergy(bins, hz, 250, 1600);
    const high = bandEnergy(bins, hz, 2800, 9500);
    beatAge = Math.min(1, beatAge + dt / .62);
    const attack = bass - bassFloor;
    if (attack > .1 && beatAge > .65) {
      beatAge = 0;
      beatStrength = Math.min(1, attack * 3);

    }
    bassFloor += attack * (1 - Math.exp(-dt / .25));
    const onset = Math.min(1, Math.max(0, high - trebleFloor - .04) * 5);
    clickPhase += dt / .64;
    if (clickPhase >= 1 && nextOrigin !== null) {
      const overflow = clickPhase - 1;
      startCycle(nextOrigin);
      nextOrigin = null;
      clickPhase = overflow;
    }
    clickPhase = Math.min(1, clickPhase);
    impact = Math.sin(Math.PI * clickPhase);
    ray += (onset - ray) * (1 - Math.exp(-dt / (onset > ray ? .07 : .22)));
    trebleFloor += (high - trebleFloor) * (1 - Math.exp(-dt / .17));
    pulse += (bass - pulse) * (1 - Math.exp(-dt / (bass > pulse ? .08 : .18)));
    mid += (body - mid) * (1 - Math.exp(-dt / .15));
    paint();
    timer = window.setTimeout(frame, props.playing ? 32 : 48);
  }

  function sync() {
    window.clearTimeout(timer);
    if (visible && !document.hidden && props.animated && !reduced.matches) {
      previous = performance.now();
      frame();
    } else {
      pulse = mid = ray = trebleFloor = 0;
      beatAge = 1;
      bassFloor = 0;
      clickPhase = 1; nextOrigin = null; impact = 0;
      paint();
    }
  }

  const observer = new IntersectionObserver(([entry]) => {
    visible = entry.isIntersecting;
    sync();
  });
  observer.observe(canvas);
  reduced.addEventListener('change', sync);
  document.addEventListener('visibilitychange', sync);
  const stopPalette = watch(() => [ui.settings.waveEdgeColor, ui.settings.waveFoldColor, ui.settings.waveCoreColor], () => {

    reflection = ctx.createLinearGradient(-38, 0, 38, 5);
    reflection.addColorStop(0, '#ffdd7700');
    reflection.addColorStop(.32, '#84ddff66');
    reflection.addColorStop(.55, '#ffeabaff');
    reflection.addColorStop(1, '#ffa25600');
    pigment = ctx.createRadialGradient(-26, -30, 2, 1, 2, 106);
    pigment.addColorStop(0, ui.settings.waveCoreColor);
    pigment.addColorStop(.24, ui.settings.waveCoreColor);
    pigment.addColorStop(.45, ui.settings.waveFoldColor);
    pigment.addColorStop(.68, ui.settings.waveEdgeColor);
    pigment.addColorStop(.86, '#241529');
    pigment.addColorStop(1, ui.settings.waveEdgeColor);
    paint();
  }, { immediate: true });
  const stop = watch(() => [props.animated, props.playing], sync, { immediate: true });
  function touch(event: PointerEvent) {
    if (!props.animated || reduced.matches || event.button !== 0) return;
    const bounds = canvas.getBoundingClientRect();
    const position = Math.max(-1, Math.min(1, (event.clientX - bounds.left - bounds.width / 2) / (bounds.height * .38)));
    if (clickPhase >= 1) startCycle(position);
    else nextOrigin = position;
  }
  const host = canvas.parentElement;
  host?.addEventListener('pointerdown', touch);
  dispose = () => {
    host?.removeEventListener('pointerdown', touch);
    stopPalette();
    stop();
    observer.disconnect();
    reduced.removeEventListener('change', sync);
    document.removeEventListener('visibilitychange', sync);
    window.clearTimeout(timer);
  };
});
onUnmounted(() => dispose?.());
</script>

<style scoped>
.wave-artwork {
  position: absolute;
  inset: 0;
  margin: auto;
  width: 100%;
  object-fit: contain;
  height: 96%;
  pointer-events: none;
  filter: blur(3px);
}
</style>
