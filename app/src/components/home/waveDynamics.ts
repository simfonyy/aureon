export function follow(current: number, target: number, dt: number, attack: number, release: number) {
  return target + (current - target) * Math.exp(-dt / (target > current ? attack : release));
}

function smoothRange(value: number, low: number, high: number) {
  const t = Math.min(1, Math.max(0, (value - low) / (high - low)));
  return t * t * (3 - 2 * t);
}

export function createWaveInput() {
  let peak = .06;
  return {
    level: 0,
    gainDb: 0,
    update(rms: number, volume: number, dt: number) {
      const sourceLevel = volume > 0 ? rms / Math.max(volume, .0001) : 0;
      peak = follow(peak, sourceLevel, dt, .14, .85);
      const gain = Math.min(24, Math.max(1, .085 / Math.max(.001, peak)));
      this.level = sourceLevel * gain * smoothRange(sourceLevel, .00018, .0006);
      this.gainDb = this.level > 0 ? 20 * Math.log10(gain / Math.max(volume, .0001)) : -Infinity;
    },
  };
}

export function waveBand(db: Float32Array | null, hzPerBin: number, low: number, high: number, gainDb: number) {
  if (!db || !Number.isFinite(gainDb)) return 0;
  const first = Math.ceil(low / hzPerBin);
  const last = Math.min(db.length, Math.ceil(high / hzPerBin));
  let power = 0;
  for (let i = first; i < last; i++) {
    const energy = Math.max(0, Math.min(1, (db[i] + gainDb + 90) / 70));
    power += energy * energy;
  }
  return Math.sqrt(power / Math.max(1, last - first));
}

export function createBassResponse() {
  let levelFloor = 0;
  let beatDensity = 0;
  let fastBass = 0;
  let held = 0, quietTime = 1, side = -1;
  let tail = 0, attack = 0;
  let displacement = 0, momentum = 0;
  return {
    floor: 0,
    onset: 0,
    kick: 0,
    pace: 0,
    afterglow: 0,
    sway: 0,
    update(bass: number, rms: number, dt: number) {
      if (dt <= 0) return;
      const level = smoothRange(rms, .012, .20);
      const bassRise = Math.max(0, bass - this.floor - .018);
      const levelRise = Math.max(0, rms - levelFloor - .008);
      const lowEnd = smoothRange(bass, .18, .67);
      const dense = smoothRange(this.floor, .43, .70) * smoothRange(levelFloor, .055, .155);
      const accent = dense * smoothRange(bass - fastBass, .016, .086);
      fastBass = follow(fastBass, bass, dt, .075, .055);
      this.onset = Math.max(.16 * accent, bassRise * (.18 + .82 * level) + .65 * lowEnd * levelRise);
      const hit = Math.max(accent, smoothRange(this.onset, .018, .20) * lowEnd * (.10 + .90 * level));
      this.kick = follow(this.kick, hit, dt, .028, .18);
      this.floor = follow(this.floor, bass, dt, .30, .16);
      levelFloor = follow(levelFloor, rms, dt, .48, .28);
      beatDensity = follow(beatDensity, this.kick, dt, .44, .82);
      const groove = smoothRange(beatDensity, .04, .52);
      this.pace = follow(this.pace, .80 * groove + .20 * lowEnd * level, dt, .28, 1.12);

      const pulse = Math.max(0, hit - held);
      held = Math.max(hit, held * Math.exp(-dt / .16));
      if (pulse > 0) {
        if (quietTime > .14) side = -side;
        quietTime = 0;
      } else quietTime += dt;

      tail = (tail + pulse) * Math.exp(-dt / .30);
      attack = (attack + pulse) * Math.exp(-dt / .066);
      this.afterglow = Math.tanh(2.4 * (tail - attack));

      momentum += side * pulse;
      const decay = Math.exp(-4.3 * dt);
      const c = decay * Math.cos(12 * dt), s = decay * Math.sin(12 * dt);
      const before = displacement;
      displacement = c * before + s * momentum;
      momentum = c * momentum - s * before;
      this.sway = Math.tanh(1.85 * displacement);
    },
  };
}

export function createWaveDrag() {
  const offset: [number, number] = [0, 0];
  const position = [0, 0], speed = [0, 0], target = [0, 0];
  let held = false;
  return {
    offset,
    pull(x: number, y: number) {
      const gain = 1 / Math.max(1, Math.hypot(x, y) / 1.6);
      target[0] = x * gain;
      target[1] = y * gain;
      held = true;
    },
    release() {
      held = false;
      target.fill(0);
    },
    reset() {
      this.release();
      position.fill(0);
      speed.fill(0);
      offset.fill(0);
    },
    update(dt: number) {
      const friction = held ? 22 : 5.8;
      const frequency = held ? 11 : 13;
      const decay = Math.exp(-friction * dt);
      const c = Math.cos(frequency * dt);
      const s = Math.sin(frequency * dt) / frequency;
      for (let i = 0; i < 2; i++) {
        const d = position[i] - target[i];
        const v = speed[i];
        position[i] = target[i] + decay * (d * c + (v + friction * d) * s);
        speed[i] = decay * (v * c - (friction * v + (friction ** 2 + frequency ** 2) * d) * s);
      }
      const gain = 1 / Math.sqrt(1 + position[0] ** 2 + position[1] ** 2);
      offset[0] = position[0] * gain;
      offset[1] = position[1] * gain;
    },
  };
}
