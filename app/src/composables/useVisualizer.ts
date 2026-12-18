import { onBeforeUnmount, onMounted, watch, type Ref } from "vue";
import { spectrumBands, smoothSpectrum } from "@/lib/spectrum";
import { audioSampleRate, frequencyData } from "@/lib/audio";
import { usePlayerStore } from "@/stores/player/index";

interface VisualizerOptions {
  bars?: number;
  accent?: () => string | undefined;
  mode?: "trace" | "bars" | "signal";
  progress?: () => number;
}


export function useVisualizer(canvas: Ref<HTMLCanvasElement | null>, enabled: () => boolean, options: VisualizerOptions = {}) {
  const player = usePlayerStore();
  const count = options.bars ?? 56;
  const levels = new Float32Array(count);
  const targets = new Float32Array(count);
  let raf = 0, last = 0, colorAt = 0, accent = "#a77cff";
  let reduced = false;
  let visible = false, width = 0, height = 0;
  let gradient: CanvasGradient | undefined;
  let observer: IntersectionObserver | undefined;
  let resize: ResizeObserver | undefined;
  const edgeFactors = Float32Array.from({ length: count }, (_, i) => .8 + .2 * Math.sin(Math.PI * (i + .5) / count));
  let media: MediaQueryList;

  function drawTrace(ctx: CanvasRenderingContext2D, width: number, height: number, peak: number) {
    const floor = height - 2;
    const spacing = width / (levels.length + 1);
    const amplitude = Math.max(0, height - 5);
    ctx.beginPath();
    ctx.moveTo(0, floor);
    for (let i = 0; i < levels.length; i++) {
      const x = (i + 1) * spacing;
      const y = floor - (levels[i] ?? 0) * amplitude;
      const next = floor - (levels[i + 1] ?? 0) * amplitude;
      ctx.quadraticCurveTo(x, y, x + spacing / 2, (y + next) / 2);
    }
    ctx.lineTo(width, floor);
    ctx.lineWidth = 1.45;
    ctx.strokeStyle = accent;
    ctx.globalAlpha = Math.min(1, peak * 2.4);
    ctx.stroke();
    ctx.closePath();
    ctx.fillStyle = accent;
    ctx.globalAlpha *= .16;
    ctx.fill();
    ctx.globalAlpha = 1;
  }

  function drawBars(ctx: CanvasRenderingContext2D, w: number, h: number) {
    const slot = w / count, bw = Math.max(1, Math.min(4, slot * .48));
    const maxHeight = Math.max(0, h - 4);
    const center = h / 2;
    if (!signal && !gradient) {
      gradient = ctx.createLinearGradient(0, center - maxHeight / 2, 0, center + maxHeight / 2);
      gradient.addColorStop(0, accent);
      gradient.addColorStop(.5, accent);
      gradient.addColorStop(1, 'transparent');
    }
    const played = (options.progress?.() ?? 1) * count;
    ctx.fillStyle = signal ? accent : gradient ?? accent;
    for (let i = 0; i < count; i++) {
      const next = levels[i] ?? 0;
      if (next < .006) continue;
      const edge = edgeFactors[i];
      const bh = Math.min(maxHeight, Math.max(2, next * maxHeight * edge));
      const intensity = .46 + .54 * Math.max(0, Math.min(1, played - i));
      ctx.globalAlpha = (.4 + next * .55) * edge * intensity;
      ctx.beginPath(); ctx.roundRect(i * slot + (slot - bw) / 2, center - bh / 2, bw, bh, Math.min(bw / 2, bh / 2)); ctx.fill();
    }
    ctx.globalAlpha = 1;
  }

  const trace = options.mode === "trace";
  const signal = options.mode === "signal";
  const shouldRender = () => visible && width > 0 && height > 0 && enabled() && !document.hidden && !reduced;

  function frame(now: number) {
    if (!shouldRender()) { stop(); return; }
    const el = canvas.value, ctx = el?.getContext("2d");
    if (!el || !ctx) { stop(); return; }
    if (last && now - last < (trace || signal ? 1000 / 60 - 1 : 1000 / 40 - 1)) { raf = requestAnimationFrame(frame); return; }
    const dt = last ? Math.min((now - last) / 1000, .1) : 1 / 30; last = now;
    const w = width, h = height;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const pw = Math.round(w * dpr), ph = Math.round(h * dpr);
    if (el.width !== pw || el.height !== ph) { el.width = pw; el.height = ph; gradient = undefined; }
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0); ctx.clearRect(0, 0, w, h);
    if (!w || !h) { stop(); return; }
    if (!colorAt || now - colorAt > 500) {
      const color = options.accent?.() || (trace || signal
        ? getComputedStyle(el).color
        : getComputedStyle(document.documentElement).getPropertyValue("--accent").trim()) || "#a77cff";
      if (color !== accent) gradient = undefined;
      accent = color;
      colorAt = now;
    }
    const data = player.isPlaying ? frequencyData() : null;
    spectrumBands(data, audioSampleRate(), targets);
    let peak = 0;
    for (let i = 0; i < count; i++) {
      const target = targets[i];
      const previous = levels[i] ?? 0;
      const next = smoothSpectrum(previous, target, dt);
      levels[i] = next; peak = Math.max(peak, next);
    }
    if (!player.isPlaying && peak < .006) { stop(); return; }
    if (trace) drawTrace(ctx, w, h, peak);
    else drawBars(ctx, w, h);
    raf = requestAnimationFrame(frame);
  }
  function stop() { cancelAnimationFrame(raf); raf = 0; last = 0; }
  function start() {
    if (!shouldRender()) { stop(); return; }
    if (!raf) raf = requestAnimationFrame(frame);
  }
  function preference() {
    reduced = media.matches;
    if (reduced) {
      const el = canvas.value;
      if (el) el.getContext("2d")?.clearRect(0, 0, el.width, el.height);
    }
    start();
  }
  function attach(el: HTMLCanvasElement | null) {
    observer?.disconnect();
    resize?.disconnect();
    visible = false;
    width = height = colorAt = 0;
    stop();
    if (!el) return;
    observer?.observe(el);
    resize?.observe(el);
  }
  watch(canvas, attach, { flush: "post" });
  watch(enabled, start, { flush: "post" });
  watch(() => player.isPlaying, start);
  onMounted(() => {
    media = matchMedia('(prefers-reduced-motion: reduce)');
    reduced = media.matches;
    observer = new IntersectionObserver(entries => {
      const entry = entries[entries.length - 1];
      if (entry?.target !== canvas.value) return;
      visible = entry.isIntersecting;
      start();
    });
    resize = new ResizeObserver(entries => {
      const entry = entries[entries.length - 1];
      if (entry?.target !== canvas.value) return;
      width = entry.contentRect.width;
      height = entry.contentRect.height;
      start();
    });
    media.addEventListener('change', preference);
    document.addEventListener('visibilitychange', start);
    attach(canvas.value);
  });
  onBeforeUnmount(() => {
    stop();
    observer?.disconnect();
    resize?.disconnect();
    media?.removeEventListener('change', preference);
    document.removeEventListener('visibilitychange', start);
  });
  return { start, stop };
}
