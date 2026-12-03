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
  return {
    floor: 0,
    onset: 0,
    kick: 0,
    pace: 0,
    update(bass: number, rms: number, dt: number) {
      const level = smoothRange(rms, .012, .20);
      const bassRise = Math.max(0, bass - this.floor - .018);
      const levelRise = Math.max(0, rms - levelFloor - .008);
      const lowEnd = smoothRange(bass, .18, .67);
      this.onset = bassRise * (.18 + .82 * level) + .65 * lowEnd * levelRise;
      const hit = smoothRange(this.onset, .018, .20) * lowEnd * (.10 + .90 * level);
      this.kick = follow(this.kick, hit, dt, .028, .18);
      this.floor = follow(this.floor, bass, dt, .30, .16);
      levelFloor = follow(levelFloor, rms, dt, .48, .28);
      beatDensity = follow(beatDensity, this.kick, dt, .44, .82);
      const groove = smoothRange(beatDensity, .04, .52);
      this.pace = follow(this.pace, .80 * groove + .20 * lowEnd * level, dt, .28, 1.12);
    },
  };
}
