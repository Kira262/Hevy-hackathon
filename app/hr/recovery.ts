// Heart-rate-gated rest: rest ends when the heart has come partway back down from the
// set's peak toward where the set started. These are game tuning values, not medical
// thresholds. Wrist sensors lag and smooth (an Apple Watch reports roughly every
// 5 seconds), so tune them on a real device.
export const RECOVERY = {
  minRiseBpm: 10, // a set must lift the heart this much before rest is gated on it
  recoverFraction: 0.5, // how far back down from the peak counts as recovered
  minRestSeconds: 5, // never end rest sooner than this
  maxRestSeconds: 60, // always end rest by this, recovered or not
};

/** Heart rate to get back down to, or null when the set barely moved it (use the plain timer). */
export function recoveryTarget(peakBpm: number, baseBpm: number): number | null {
  const rise = peakBpm - baseBpm;
  return rise >= RECOVERY.minRiseBpm ? Math.round(peakBpm - rise * RECOVERY.recoverFraction) : null;
}

export function isRecovered({
  peakBpm,
  baseBpm,
  bpm,
  restSeconds,
}: {
  peakBpm: number;
  baseBpm: number;
  bpm: number;
  restSeconds: number;
}) {
  if (restSeconds >= RECOVERY.maxRestSeconds) return true;
  const target = recoveryTarget(peakBpm, baseBpm);
  return target !== null && restSeconds >= RECOVERY.minRestSeconds && bpm <= target;
}
