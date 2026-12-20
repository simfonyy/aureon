export function createScrollFollower(read: () => number, write: (value: number) => void) {
  const rate = 1 / 58;
  let frame = 0, target = 0, previous = 0, position = 0, velocity = 0;
  function stop() {
    if (frame) cancelAnimationFrame(frame);
    frame = 0; previous = 0; velocity = 0;
  }
  function step(now: number) {
    const dt = previous ? Math.min(64, now - previous) : 16;
    previous = now;
    const offset = position - target;
    const decay = Math.exp(-dt * rate);
    const slope = velocity + offset * rate;
    position = target + (offset + slope * dt) * decay;
    velocity = (velocity - slope * rate * dt) * decay;
    if (Math.abs(target - position) < 0.4 || (position - target) * offset <= 0) {
      write(target);
      stop();
      return;
    }
    write(position);
    frame = requestAnimationFrame(step);
  }
  return { stop, move(value: number, animate: boolean) {
    target = Math.max(0, value);
    if (!animate) { stop(); write(target); return; }
    if (frame && (target - position) * velocity <= 0) velocity = 0;
    if (!frame) {
      position = read();
      frame = requestAnimationFrame(step);
    }
  } };
}
