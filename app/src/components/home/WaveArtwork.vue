<template>
  <canvas ref="surface" class="wave-artwork" :class="{ fallback }" width="264" height="264" aria-hidden="true" />
  <span v-if="fallback" class="wave-still" :class="{ paused }" :style="fallbackStyle" aria-hidden="true"><i></i><i></i></span>
</template>

<script setup lang="ts">
import { computed, onMounted, onUnmounted, ref, watch } from 'vue';
import { createWaveSphere, type WaveSurfaceMotion } from './waveSphere';
import { createBassResponse, createWaveDrag, createWaveInput, follow, waveBand } from './waveDynamics';
import { trackShape, type WaveColors } from './waveLight';
import { useUiStore } from '@/stores/ui';
import { audio, frequencyDecibels, audioSampleRate, currentLevel } from '@/lib/audio';

const props = defineProps<{
  animated: boolean;
  playing: boolean;
  paused?: boolean;
  suspended?: boolean;
  palette?: WaveColors;
  track?: string;
}>();
const ui = useUiStore();
const fallback = ref(false);
const colors = computed<WaveColors>(() => props.palette ?? [ui.settings.waveEdgeColor, ui.settings.waveFoldColor, ui.settings.waveCoreColor]);
const fallbackStyle = computed(() => fallback.value ? {
  '--wave-dye': `radial-gradient(ellipse at 37% 29%, #fff7e7 0%, ${colors.value[2]} 9%, ${colors.value[1]} 36%, ${colors.value[0]} 64%, #211732 88%)`,
} : undefined);
const surface = ref<HTMLCanvasElement>();
let dispose: (() => void) | undefined;

type Vector3 = [number, number, number];
const directions = [[.25, .42], [2.42, -.46], [1.05, .76], [-1.67, -.69],
  [-2.99, .51], [-.89, -.24], [1.92, -.72], [-2.46, .67]] as const;

function audioAxis(start: number, stride: number, stiffness: number, hold: number) {
  let index = start;
  let azimuth: number = directions[index][0];
  let elevation: number = directions[index][1];
  let targetAzimuth = azimuth;
  let targetElevation = elevation;
  let azimuthVelocity = 0;
  let elevationVelocity = 0;
  const direction: Vector3 = [Math.cos(azimuth) * Math.cos(elevation), Math.sin(azimuth) * Math.cos(elevation), Math.sin(elevation)];
  let accumulated = 0;
  let armed = true;
  let cooldown = 0;
  return {
    direction,
    update(energy: number, onset: number, dt: number, pace: number) {
      const speed = stiffness * (.40 + .75 * pace);
      cooldown = Math.max(0, cooldown - dt);
      accumulated += Math.max(0, energy - .075) * (.20 + pace) * dt;
      if (onset < .022) armed = true;
      if (cooldown === 0 && ((armed && onset > .048) || accumulated > 1.25)) {
        index = (index + stride) % directions.length;
        const delta = directions[index][0] - azimuth;
        targetAzimuth = azimuth + Math.atan2(Math.sin(delta), Math.cos(delta));
        targetElevation = directions[index][1];
        armed = false;
        cooldown = hold / (.52 + .62 * pace);
        accumulated = 0;
      }
      const decay = Math.exp(-speed * dt);
      const azimuthTravel = (azimuthVelocity + speed * (azimuth - targetAzimuth)) * dt;
      const elevationTravel = (elevationVelocity + speed * (elevation - targetElevation)) * dt;
      azimuth = targetAzimuth + (azimuth - targetAzimuth + azimuthTravel) * decay;
      elevation = targetElevation + (elevation - targetElevation + elevationTravel) * decay;
      azimuthVelocity = (azimuthVelocity - speed * azimuthTravel) * decay;
      elevationVelocity = (elevationVelocity - speed * elevationTravel) * decay;
      const planar = Math.cos(elevation);
      direction[0] = Math.cos(azimuth) * planar;
      direction[1] = Math.sin(azimuth) * planar;
      direction[2] = Math.sin(elevation);
    },
  };
}

onMounted(() => {
  const canvas = surface.value!;
  const host = canvas.closest<HTMLElement>('[data-wave-interactive]') ?? canvas.parentElement;
  const drag = createWaveDrag();
  let targetShape = trackShape(props.track ?? '');
  let grip: { id: number; x: number; y: number } | null = null;
  let sphere = createWaveSphere(canvas);
  fallback.value = !sphere;
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  let trebleFloor = 0;
  let airFloor = 0;
  let touching = false;
  const pressure = audioAxis(0, 1, 4, .70);
  const folds = audioAxis(4, 3, 3.2, .92);
  const displacement: Vector3 = [0, 0, 0];
  const velocity: Vector3 = [0, 0, 0];
  const touchOffset: Vector3 = [0, 0, 0];
  const pointer: Vector3 = [0, 0, 0];
  const aim: Vector3 = [0, 0, 0];
  let pendingPointer: PointerEvent | null = null;
  const motion: WaveSurfaceMotion = {
    shape: [...targetShape],
    tug: drag.offset, afterglow: 0, sway: 0,
    pressureAxis: pressure.direction, foldAxis: folds.direction, touchOffset, pointer,
    phase: 0, bass: 0, mid: 0, high: 0, kick: 0, impact: 0, foldMix: 0, glint: 0, glintPhase: 0,
    pauseMix: props.paused ? 1 : 0, spread: 0,
  };
  const bassResponse = createBassResponse();
  const input = createWaveInput();
  let bodyFloor = 0;
  let visible = false;
  let animationFrame = 0;
  let nextPaint = 0;
  let previous = 0;
  let pauseVelocity = 0;

  let cssWidth = canvas.clientWidth;
  let cssHeight = canvas.clientHeight;

  function paint(dt = 0) {
    if (!sphere || !visible || document.hidden || props.suspended) return;
    const density = Math.min(window.devicePixelRatio || 1, Math.sqrt(520000 / Math.max(1, cssWidth * cssHeight)));
    const width = Math.max(1, Math.round(cssWidth * density));
    const height = Math.max(1, Math.round(cssHeight * density));
    if (canvas.width !== width) canvas.width = width;
    if (canvas.height !== height) canvas.height = height;
    sphere.draw(motion, dt);
  }

  function advanceTouch(dt: number) {
    if (!touching) return;
    const damping = 9;
    const decay = Math.exp(-damping * dt);
    for (let i = 0; i < 3; i++) {
      const travel = (velocity[i] + damping * displacement[i]) * dt;
      displacement[i] = (displacement[i] + travel) * decay;
      velocity[i] = (velocity[i] - damping * travel) * decay;
    }
    const length = Math.hypot(...displacement);
    if (length < .0005 && Math.hypot(...velocity) < .005) {
      resetTouch();
      return;
    }
    const gain = 1 / Math.sqrt(1 + length * length);
    for (let i = 0; i < 3; i++) touchOffset[i] = displacement[i] * gain;
    motion.impact = length * gain;
  }

  function resetTouch() {
    touching = false;
    motion.impact = 0;
    displacement.fill(0);
    velocity.fill(0);
    touchOffset.fill(0);
  }

  function frame(now: number) {
    animationFrame = 0;
    if (now + 1 < nextPaint) {
      animationFrame = requestAnimationFrame(frame);
      return;
    }
    const target = props.paused ? 1 : 0;
    const active = props.playing || touching || grip || pendingPointer || pointer[2] > .01 || motion.pauseMix !== target;
    const interval = 1000 / (active ? 60 : 30);
    nextPaint = Math.max(now, Math.min(nextPaint + interval, now + interval));
    const dt = Math.min(Math.max(0, now - previous), 40) / 1000;
    previous = now;
    drag.update(dt);
    const blendShape = -Math.expm1(-dt * 3.1);
    for (let i = 0; i < 2; i++) motion.shape[i] += (targetShape[i] - motion.shape[i]) * blendShape;
    if (pendingPointer) {
      const { x, y } = relativePoint(pendingPointer);
      pendingPointer = null;
      const d = Math.hypot(x, y);
      aim[0] = x / Math.max(1, d);
      aim[1] = y / Math.max(1, d);
      aim[2] = Math.min(1, Math.max(0, (1.62 - d) * 1.65));
    }
    for (let i = 0; i < 3; i++) {
      pointer[i] = follow(pointer[i], props.paused ? 0 : aim[i], dt, .12, i === 2 ? .26 : .12);
    }
    const decay = Math.exp(-8 * dt);
    const distance = motion.pauseMix - target;
    const travel = (pauseVelocity + 8 * distance) * dt;
    motion.pauseMix = Math.min(1, Math.max(0, target + (distance + travel) * decay));
    pauseVelocity = (pauseVelocity - 8 * travel) * decay;
    if (Math.abs(motion.pauseMix - target) < .001 && Math.abs(pauseVelocity) < .009) {
      motion.pauseMix = target;
      pauseVelocity = 0;
    }
    const bins = props.playing && audio.volume > 0 && !audio.muted ? frequencyDecibels() : null;
    const hz = bins ? audioSampleRate() / (2 * bins.length) : 1;
    input.update(bins ? currentLevel() : 0, audio.volume, dt);
    const bass = waveBand(bins, hz, 40, 170, input.gainDb);
    const body = waveBand(bins, hz, 250, 1600, input.gainDb);
    const high = waveBand(bins, hz, 2800, 9500, input.gainDb);
    const air = waveBand(bins, hz, 5500, 13000, input.gainDb);
    bassResponse.update(bass, input.level, dt);
    const { pace, floor, onset, kick } = bassResponse;
    pressure.update(bass, onset, dt, pace);
    folds.update(body, Math.max(0, body - bodyFloor), dt, pace);
    motion.kick = kick;
    motion.afterglow = bassResponse.afterglow;
    motion.sway = bassResponse.sway;
    bodyFloor = follow(bodyFloor, body, dt, .32, .22);
    const openness = Math.min(1, bass * (.33 + .60 * pace) + .40 * kick);
    const trebleAttack = Math.max(0, high - trebleFloor - .012);
    const airAttack = Math.max(0, air - airFloor - .008);
    const glint = (.35 + .65 * pace) * Math.max(trebleAttack * 12, airAttack * 15);
    motion.glint = follow(motion.glint, Math.min(1, glint), dt, .032, .23);
    airFloor = follow(airFloor, air, dt, .19, .25);
    motion.glintPhase += dt * (.16 + 1.8 * motion.glint + .72 * motion.kick + .4 * motion.impact);
    const shimmer = Math.min(1, high * .52 + trebleAttack * 4.8);
    advanceTouch(dt);
    motion.high = follow(motion.high, shimmer, dt, .065, .34);
    trebleFloor = follow(trebleFloor, high, dt, .22, .22);
    motion.bass = follow(motion.bass, openness, dt, .10, .36);
    motion.mid = follow(motion.mid, Math.min(1, body * (.64 + .91 * pace)), dt, .13, .28);
    const spread = Math.min(1, Math.max(0, floor - .14) * (.53 + 1.20 * pace) + .18 * motion.mid);
    motion.spread = follow(motion.spread, spread, dt, .40, .82);
    const sustain = Math.max(0, floor - .65 * kick);
    const breathScore = (.11 + motion.bass * .36 + motion.kick * 1.9) ** 2;
    const twistScore = (motion.mid * 1.8 + motion.kick * motion.mid * .45) ** 2;
    const driftScore = (sustain * 1.45 + high * 4.6 + motion.high * 1.8) ** 2;
    const total = breathScore + twistScore + driftScore;
    const blend = -Math.expm1(-dt / .72);
    motion.foldMix += (twistScore / total - motion.foldMix) * blend;
    motion.phase += dt * (.42 + .25 * motion.mid + pace * (1.20 + .50 * motion.bass) + .38 * kick + .36 * pointer[2]);
    paint(dt);
    if (!props.paused || motion.pauseMix < 1) animationFrame = requestAnimationFrame(frame);
  }

  function sync() {
    if (props.paused) release();
    if (!visible || document.hidden || !sphere || props.suspended || !props.animated || reduced.matches) {
      cancelAnimationFrame(animationFrame);
      animationFrame = 0;
      release();
      drag.reset();
      motion.shape[0] = targetShape[0];
      motion.shape[1] = targetShape[1];
      leave();
      pointer.fill(0);
      if (!visible || document.hidden || !sphere || props.suspended) return;
      motion.pauseMix = props.paused ? 1 : 0;
      pauseVelocity = 0;
      resetTouch();
      paint();
      return;
    }
    if (props.paused && motion.pauseMix === 1 && !animationFrame) {
      paint();
      return;
    }
    if (!animationFrame) {
      previous = nextPaint = performance.now();
      animationFrame = requestAnimationFrame(frame);
    }
  }

  const observer = new IntersectionObserver(([entry]) => {
    visible = entry.isIntersecting;
    sync();
  });
  observer.observe(canvas);
  reduced.addEventListener('change', sync);
  document.addEventListener('visibilitychange', sync);
  function resize() {
    cssWidth = canvas.clientWidth;
    cssHeight = canvas.clientHeight;
    if (!animationFrame) paint();
  }
  let density = matchMedia(`(resolution: ${window.devicePixelRatio}dppx)`);
  function densityChanged() {
    density = matchMedia(`(resolution: ${window.devicePixelRatio}dppx)`);
    density.addEventListener('change', densityChanged, { once: true });
    resize();
  }
  density.addEventListener('change', densityChanged, { once: true });
  const sizeObserver = new ResizeObserver(resize);
  sizeObserver.observe(canvas);
  window.addEventListener('resize', resize);
  function lost(event: Event) {
    event.preventDefault();
    sphere = undefined;
    fallback.value = true;
    sync();
  }
  function restored() {
    sphere = createWaveSphere(canvas);
    fallback.value = !sphere;
    sphere?.colors(colors.value);
    sync();
  }
  canvas.addEventListener('webglcontextlost', lost);
  canvas.addEventListener('webglcontextrestored', restored);
  const stopPalette = watch(colors, values => {
    sphere?.colors(values, !!animationFrame && !props.paused);
    if (!animationFrame) paint();
  }, { immediate: true });
  const stopShape = watch(() => props.track, id => { targetShape = trackShape(id ?? ''); sync(); });
  const stop = watch(() => [props.animated, props.playing, props.paused, props.suspended], sync, { immediate: true });
  function relativePoint(event: PointerEvent) {
    const bounds = canvas.getBoundingClientRect();
    const radius = Math.max(1, Math.min(bounds.width, bounds.height) * .35);
    const x = (event.clientX - bounds.left - bounds.width / 2) / (radius * 1.2);
    const y = (bounds.top + bounds.height / 2 - event.clientY) / radius;
    return { x, y };
  }
  function hover(event: PointerEvent) {
    if (props.paused || !animationFrame || !event.isPrimary) return;
    if (grip?.id === event.pointerId) {
      const dx = event.clientX - grip.x, dy = grip.y - event.clientY;
      if (dx * dx + dy * dy > 36) {
        if (!host?.hasAttribute('data-pulling')) host?.setAttribute('data-pulling', '');
        const radius = Math.max(1, Math.min(cssWidth, cssHeight) * .35);
        drag.pull(dx / radius, dy / radius);
      } else drag.pull(0, 0);
    } else if (event.pointerType === 'touch') return;
    pendingPointer = event;
  }
  function leave() { pendingPointer = null; aim.fill(0); }
  function release(event?: PointerEvent) {
    if (!grip || (event && event.pointerId !== grip.id)) return;
    const id = grip.id;
    grip = null;
    drag.release();
    host?.removeAttribute('data-pulling');
    if (host?.hasPointerCapture(id)) host.releasePointerCapture(id);
    if (event?.pointerType === 'touch') leave();
  }
  function touch(event: PointerEvent) {
    if (!sphere || props.paused || !props.animated || reduced.matches || !event.isPrimary || event.button !== 0) return;
    if (event.target instanceof Element && event.target.closest('a, button')) return;
    const { x, y } = relativePoint(event);
    const distance = Math.hypot(x, y);
    if (distance > 1.26) return;
    if (host?.hasAttribute('data-wave-interactive')) {
      host.setPointerCapture(event.pointerId);
      grip = { id: event.pointerId, x: event.clientX, y: event.clientY };
    }
    const rim = Math.max(1, distance / .985);
    const z = Math.sqrt(1 - Math.min(distance, .985) ** 2);
    const compression = Math.max(0, (displacement[0] * x + displacement[1] * y) / rim + displacement[2] * z);
    const impulse = 27 / (1 + 2.5 * compression ** 2);
    velocity[0] += impulse * x / rim;
    velocity[1] += impulse * y / rim;
    velocity[2] += impulse * z;
    const limit = Math.max(1, Math.hypot(...velocity) / 43);
    for (let i = 0; i < 3; i++) velocity[i] /= limit;
    touching = true;
  }
  const blur = () => { release(); leave(); };
  window.addEventListener('blur', blur);
  host?.addEventListener('pointerup', release);
  host?.addEventListener('pointercancel', release);
  host?.addEventListener('lostpointercapture', release);
  host?.addEventListener('pointerdown', touch);
  host?.addEventListener('pointermove', hover, { passive: true });
  host?.addEventListener('pointerleave', leave);
  dispose = () => {
    release();
    window.removeEventListener('blur', blur);
    host?.removeEventListener('pointerup', release);
    host?.removeEventListener('pointercancel', release);
    host?.removeEventListener('lostpointercapture', release);
    host?.removeEventListener('pointerdown', touch);
    host?.removeEventListener('pointermove', hover);
    host?.removeEventListener('pointerleave', leave);
    canvas.removeEventListener('webglcontextlost', lost);
    canvas.removeEventListener('webglcontextrestored', restored);
    sphere?.dispose();
    stopShape();
    stopPalette();
    stop();
    observer.disconnect();
    density.removeEventListener('change', densityChanged);
    sizeObserver.disconnect();
    window.removeEventListener('resize', resize);
    reduced.removeEventListener('change', sync);
    document.removeEventListener('visibilitychange', sync);
    cancelAnimationFrame(animationFrame);
  };
});
onUnmounted(() => dispose?.());
</script>

<style scoped>
.wave-artwork {
  position: absolute;
  inset: 0;
  margin: auto;
  width: min(100%, 530px);
  height: 96%;
  pointer-events: none;
}
.wave-still {
  position: absolute; inset: 0; margin: auto; height: 67%; aspect-ratio: 1;
  display: flex; justify-content: center; align-items: center; gap: 12%; pointer-events: none;
}
.wave-still::before { content: ''; position: absolute; inset: 0; border-radius: 49% 51% 46% 54%; background: var(--wave-dye); }
.wave-still i { display: none; width: 23%; height: 82%; border-radius: 999px; background: var(--wave-dye); }
.wave-still.paused { transform: translateY(-38%) scale(.5); }
.wave-still.paused::before { display: none; }
.wave-still.paused i { display: block; }
</style>
