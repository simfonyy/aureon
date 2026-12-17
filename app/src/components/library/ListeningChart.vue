<template>
  <figure class="listening-plot" :style="{ '--cursor-x': cursor.x + 'cqw' }"
    :aria-label="days === 365 ? 'Время прослушивания по месяцам' : 'Время прослушивания по дням'">
    <figcaption class="chart-readout">
      <span>{{ current.label }}</span>
      <strong>{{ duration(current.seconds) }}</strong>
    </figcaption>
    <div class="chart-area">
      <div class="chart-rules" aria-hidden="true">
        <div v-for="seconds in scale" :key="seconds">
          <span>{{ seconds ? duration(seconds) : '0' }}</span>
        </div>
      </div>
      <div class="curve-reveal" aria-hidden="true">
        <svg viewBox="0 0 100 100" preserveAspectRatio="none">
          <defs>
            <linearGradient :id="gradient" x1="0" x2="0" y1="0" y2="100%" gradientUnits="userSpaceOnUse">
              <stop offset="0" stop-color="currentColor" stop-opacity=".36" />
              <stop offset=".56" stop-color="currentColor" stop-opacity=".15" />
              <stop offset="1" stop-color="currentColor" stop-opacity=".015" />
            </linearGradient>
          </defs>
          <path :d="curve.path + 'L100 100H0Z'" :fill="'url(#' + gradient + ')'" />
          <path :d="curve.path" fill="none" stroke="currentColor" stroke-width="2.3" vector-effect="non-scaling-stroke" stroke-linecap="round" />
        </svg>
      </div>
      <div aria-hidden="true" class="chart-guide" />
      <div ref="buttons" class="listening-points" :class="{ dense: days === 30 }" role="group" aria-label="Выбрать дату для топа и истории"
        aria-keyshortcuts="ArrowLeft ArrowRight Home End Escape"
        @pointerleave="hovered = null" @focusout="focused = null"
        @keydown.left.exact.stop.prevent="step(-1)" @keydown.right.exact.stop.prevent="step(1)"
        @keydown.home.exact.stop.prevent="step(1, -1)" @keydown.end.exact.stop.prevent="step(-1, buckets.length)"
        @keydown.esc.exact.stop.prevent="selection = ''">
        <button
          v-for="(point, i) in buckets"
          :key="point.key"
          type="button"
          :style="{ '--point-y': curve.points[i].y + '%', '--delay': 90 + curve.points[i].x * 3.6 + 'ms' }"
          :aria-label="point.label + ', ' + duration(point.seconds)"
          :aria-pressed="point.key === selection"
          :tabindex="i === (focused ?? anchor) ? 0 : -1"
          :disabled="!point.seconds"
          :class="{ highlight: i === active }"
          @pointerenter="hovered = i"
          @focus="focused = i; hovered = null"
          @click="selection = selection === point.key ? '' : point.key"
        >
          <span class="chart-node" aria-hidden="true" />
          <small v-if="isTick(i)" aria-hidden="true">{{ point.short }}</small>
        </button>
      </div>
    </div>
  </figure>
</template>

<script setup lang="ts">
import { computed, ref, useId } from "vue";
import { listeningCurve, listeningScale } from "@/lib/listeningChart";
import { listeningTime } from "@/lib/listeningReport";

const props = defineProps<{
  buckets: { key: string; label: string; short: string; seconds: number }[];
  days: number;
}>();
const selection = defineModel<string>({ required: true });
const gradient = 'listening-' + useId();
const buttons = ref<HTMLDivElement>();
const hovered = ref<number | null>(null);
const focused = ref<number | null>(null);
const peak = computed(() => props.buckets.reduce((best, p, i, rows) => p.seconds >= rows[best].seconds ? i : best, 0));
const scale = computed(() => listeningScale(props.buckets[peak.value].seconds));
const curve = computed(() => listeningCurve(props.buckets.map(point => point.seconds), scale.value[0]));
const anchor = computed(() => {
  const pinned = props.buckets.findIndex(point => point.key === selection.value);
  return pinned < 0 ? peak.value : pinned;
});
const active = computed(() => {
  const i = hovered.value ?? focused.value;
  return i !== null && props.buckets[i] ? i : anchor.value;
});
const current = computed(() => props.buckets[active.value]);
const cursor = computed(() => curve.value.points[active.value]);

function duration(seconds: number) {
  return seconds > 0 && seconds < 60 ? Math.max(1, Math.round(seconds)) + ' с' : listeningTime(seconds);
}

function isTick(index: number) {
  const step = props.days === 365 ? 3 : props.days === 30 ? 6 : 1;
  const last = props.buckets.length - 1;
  return index === last || (index % step === 0 && index <= last - Math.ceil(step / 2));
}

function step(direction: number, from = focused.value ?? anchor.value) {
  for (let i = from + direction; i >= 0 && i < props.buckets.length; i += direction) {
    if (!props.buckets[i].seconds) continue;
    buttons.value?.querySelectorAll("button")[i]?.focus({ preventScroll: true });
    return;
  }
}
</script>

<style scoped>
.listening-plot {
  --ink: color-mix(in srgb, var(--accent) 86%, var(--fg));
  container-type: inline-size;
  margin: 0 4.2rem 0 1.1rem;
  min-width: 0;
  min-height: clamp(184px, 23vh, 238px);
  position: relative;
  color: var(--ink);
}
.chart-readout {
  position: absolute;
  display: flex;
  align-items: baseline;
  justify-content: center;
  gap: .7em;
  width: max-content;
  max-width: 100%;
  left: 0;
  transform: translateX(clamp(0px, calc(var(--cursor-x) - 50%), calc(100cqw - 100%)));
  font-size: .8rem;
  color: var(--fg-dim);
  line-height: 1.3;
  white-space: nowrap;
}
.chart-readout strong {
  font-size: .95rem;
  font-weight: 660;
  letter-spacing: -.02em;
  color: var(--fg);
}
.chart-area { position: absolute; inset: 2.6rem 0 1.85rem; }
.chart-rules, .chart-guide, .curve-reveal, .listening-points, svg {
  position: absolute;
  inset: 0;
}
.chart-rules { display: flex; flex-direction: column; justify-content: space-between; }
.chart-rules div {
  position: relative;
  height: 1px;
  background: repeating-linear-gradient(to right, var(--line) 0 4px, transparent 4px 8px);
}
.chart-rules div:last-child { background: var(--line); }
.chart-rules span {
  position: absolute;
  left: calc(100% + .8rem);
  transform: translateY(-50%);
  font-size: .69rem;
  color: var(--fg-dim);
  white-space: nowrap;
}
svg { display: block; width: 100%; height: 100%; overflow: visible; }
.chart-guide {
  pointer-events: none;
  top: -.7rem;
  width: 1px;
  transform: translateX(var(--cursor-x));
  background: linear-gradient(to bottom, transparent, currentColor 24%, currentColor 88%, transparent) left / 1px 100% no-repeat;
  opacity: .45;
}
.listening-points { display: flex; align-items: stretch; }
.listening-points button {
  --center: 50%;
  flex: 1;
  min-width: 0;
  margin: 0;
  padding: 0;
  position: relative;
  background: transparent;
  border: none;
  color: var(--ink);
  cursor: pointer;
}
.listening-points button:first-child { --center: 0%; flex: .5; }
.listening-points button:last-child { --center: 100%; flex: .5; }
.listening-points button::before { content: ""; position: absolute; inset: -.6rem 0 -1.8rem; }
.listening-points button:first-child::before { left: -.6rem; }
.listening-points button:last-child::before { right: -.6rem; }
.listening-points button:disabled { cursor: default; opacity: 1 !important; }
.chart-node {
  position: absolute;
  top: var(--point-y);
  left: var(--center);
  translate: -50% -50%;
  width: 7px;
  height: 7px;
  border-radius: 50%;
  background: var(--bg);
  box-shadow: inset 0 0 0 1.8px currentColor;
  pointer-events: none;
}
.listening-points.dense button:not(.highlight)[aria-pressed="false"] .chart-node,
.listening-points button:disabled .chart-node { opacity: 0; }
.listening-points button[aria-pressed="true"] .chart-node { background: var(--fg); }
.listening-points button.highlight .chart-node {
  opacity: 1;
  scale: 1.45;
  background: var(--fg);
  box-shadow: inset 0 0 0 1.7px currentColor, 0 0 0 4px color-mix(in srgb, var(--accent) 19%, transparent);
}
.listening-points small {
  position: absolute;
  top: calc(100% + .72rem);
  left: var(--center);
  transform: translateX(-50%);
  font-size: .74rem;
  font-weight: 500;
  color: var(--fg-dim);
  white-space: nowrap;
}
.listening-points .highlight small, .listening-points button[aria-pressed="true"] small { color: var(--fg); }
.listening-points button:focus-visible { outline: none; }
.listening-points button:focus-visible .chart-node { outline: 1px solid var(--fg); outline-offset: 4px; }

@container (max-width: 360px) {
  .listening-points small, .chart-rules span { font-size: .65rem; }
  .chart-readout { font-size: .73rem; }
  .chart-readout strong { font-size: .83rem; }
}
@media (prefers-reduced-motion: no-preference) {
  .curve-reveal { animation: chart-draw 570ms cubic-bezier(.22,.65,.3,1) backwards; }
  .curve-reveal path:first-of-type { animation: guide-in 440ms 95ms ease-out backwards; }
  .chart-guide { animation: guide-in 280ms 260ms ease-out backwards; transition: transform 145ms cubic-bezier(.2,.72,.2,1); }
  .chart-node { transition: scale 150ms ease-out, opacity 110ms, box-shadow 160ms; }
  .listening-points button { animation: guide-in 165ms var(--delay) ease-out backwards; }
  .listening-points button.highlight:active:not(:disabled) .chart-node { scale: 1; }
  .chart-readout { animation: guide-in 190ms ease-out backwards; transition: transform 145ms cubic-bezier(.2,.72,.2,1); }
}
@keyframes chart-draw {
  from { clip-path: inset(-3px 100% -3px -3px); }
  to { clip-path: inset(-3px); }
}
@keyframes guide-in { from { opacity: 0; } }
</style>
