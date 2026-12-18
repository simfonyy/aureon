import { usePlayerStore } from "@/stores/player";

export function useVolumeWheel() {
  const player = usePlayerStore();
  return (event: WheelEvent) => {
    if (!Number.isFinite(event.deltaY) || !event.deltaY) return;
    const step = event.deltaMode === 0 ? event.deltaY / 2000 : Math.sign(event.deltaY) * .05;
    player.setVolume(Math.min(1, Math.max(0, (player.muted ? 0 : player.volume) - step)));
  };
}
