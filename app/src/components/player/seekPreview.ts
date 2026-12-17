import type { ObjectDirective } from 'vue';
import type { Lyrics } from '@/api/types';
import { formatDuration } from '@/lib/format';
import { lyricAtPosition, readLyricsOffset } from '@/lib/lyricsTiming';
import { readCache } from '@/lib/cache';
import { usePlayerStore } from '@/stores/player/index';

interface PreviewHost extends HTMLElement {
  previewDuration?: number;
  previewEvents?: AbortController;
}

function clearPreview(host: PreviewHost) {
  delete host.dataset.seekTime;
  delete host.dataset.seekLine;
}

export const vSeekPreview: ObjectDirective<PreviewHost, number> = {
  mounted(host, { value }) {
    const player = usePlayerStore();
    host.previewDuration = value;
    const { signal } = host.previewEvents = new AbortController();
    let previewKey = '';
    let offset = 0;
    let cached: Lyrics | null = null;
    const hide = () => {
      previewKey = '';
      cached = null;
      clearPreview(host);
    };
    host.addEventListener('pointermove', event => {
      const duration = host.previewDuration;
      if (event.pointerType === 'touch' || !duration || !Number.isFinite(duration)) return hide();
      const slider = host.querySelector<HTMLElement>('.q-slider');
      const track = slider?.querySelector('.q-slider__track');
      if (!slider || !track || !(event.target instanceof Node && slider.contains(event.target))) return hide();
      const rect = track.getBoundingClientRect();
      if (!rect.width) return hide();
      const x = Math.max(0, Math.min(event.clientX - rect.left, rect.width));
      const position = duration * x / rect.width * 1000;
      const time = formatDuration(position);
      const id = player.current?.id;
      const key = id ? 'lyrics.' + id + (player.lyricsPick ? '.' + player.lyricsPick : '') : '';
      if (key !== previewKey) {
        previewKey = key;
        offset = id ? readLyricsOffset(id) : 0;
        cached = key && !player.lyrics ? readCache<Lyrics>(key) : null;
      }
      const text = id ? lyricAtPosition(player.lyrics || cached, id, position - offset) : '';
      const bounds = host.getBoundingClientRect();
      host.style.setProperty('--seek-width', bounds.width + 'px');
      host.style.setProperty('--seek-x', x + rect.left - bounds.left + 'px');
      host.style.setProperty('--seek-y', rect.top + rect.height / 2 - bounds.top + 'px');
      if (host.dataset.seekTime !== time) host.dataset.seekTime = time;
      if (text && host.dataset.seekLine !== text) host.dataset.seekLine = text;
      else if (!text && host.dataset.seekLine) delete host.dataset.seekLine;
    }, { signal, passive: true });
    host.addEventListener('pointerleave', hide, { signal });
    host.addEventListener('pointercancel', hide, { signal });
    window.addEventListener('blur', hide, { signal });
  },
  updated(host, { value }) {
    if (host.previewDuration !== value) {
      host.previewDuration = value;
      clearPreview(host);
    }
  },
  unmounted(host) { host.previewEvents?.abort(); },
};
