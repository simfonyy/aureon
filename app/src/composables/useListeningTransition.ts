import { nextTick, watch } from 'vue';

type View = 'player' | 'lyrics';
const views = { player: '.fs-player', lyrics: '.lyrics-wrap' };
const ease = 'cubic-bezier(.22,.76,.24,1)';
const artwork = '.fs-art, .lyrics-artwork';
const indicator = '.listening-indicator';

function moveFrom(element: HTMLElement | null, start: DOMRect | undefined, duration: number) {
  if (!element || !start?.width || !start.height) return 0;
  const end = element.getBoundingClientRect();
  if (!end.width || !end.height) return 0;
  const x = start.x - end.x + (start.width - end.width) / 2;
  const y = start.y - end.y + (start.height - end.height) / 2;
  const transform = `translate(${x}px,${y}px) scale(${start.width / end.width},${start.height / end.height})`;
  element.animate([{ transform }, { transform: 'none' }], { duration, easing: ease });
  return start.bottom - end.bottom;
}

export function useListeningTransition(view: () => View | null, enabled: () => boolean) {
  watch(view, async (to, from, onCleanup) => {
    if (!from || !to || !enabled() || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const source = document.querySelector<HTMLElement>(views[from] + ':not([data-listening-exit])');
    if (!source || source.matches('.has-video-background, .has-clip-background')) return;
    const art = source.querySelector(artwork)?.getBoundingClientRect();
    const tab = source.querySelector(indicator)?.getBoundingClientRect();
    let stale = false;
    onCleanup(() => { stale = true; });
    await nextTick();
    if (stale) return;
    const target = document.querySelector<HTMLElement>(views[to] + ':not([data-listening-exit])');
    if (!target || target.matches('.has-video-background, .has-clip-background')) return;
    source.dataset.listeningExit = '';
    target.dataset.listeningEntry = '';
    const coverShift = moveFrom(target.querySelector(artwork), art, 360);
    moveFrom(target.querySelector(indicator), tab, 250);
    const labels = [{ color: '#ffffffbb' }, { color: '#111115' }];
    target.querySelector('.listening-tabs [aria-current]')?.animate(labels, { duration: 160 });
    target.querySelector('.listening-tabs button:not([aria-current], [aria-pressed])')
      ?.animate(labels, { duration: 115, direction: 'reverse' });
    target.querySelectorAll('.fs-details, .lyrics-content, .lyrics-artwork-column > :not(.lyrics-artwork)')
      .forEach(el => {
        const followsCover = el.parentElement?.classList.contains('lyrics-artwork-column');
        const shift = followsCover ? Math.max(8, coverShift) : 8;
        el.animate([
          { opacity: 0, transform: `translateY(${shift}px)` },
          { opacity: 1, transform: 'none' },
        ], { duration: followsCover ? 360 : 255, easing: ease });
      });
  });
}
