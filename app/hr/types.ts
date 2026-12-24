// Shared contract between the heart-rate module (app/hr) and the game (app/page.tsx).
// Heart rate is read in the browser and never sent to our server.

export type HrSourceKind = "simulator" | "bluetooth" | "pulsoid";

// off: no source chosen. stale: connected, but no sample for STALE_AFTER_MS.
export type HrStatus = "off" | "connecting" | "live" | "stale" | "error";

// The game tells the source what the player is doing, so the simulator can follow along.
export type HrPhase = "idle" | "work" | "rest";

export type HeartRate = {
  /** Latest reading. null until the first sample arrives and again after disconnect. */
  bpm: number | null;
  status: HrStatus;
  source: HrSourceKind | null;
  /** Short message for the player. Set when status is "error", otherwise null. */
  error: string | null;
  /** False where Web Bluetooth is missing (iOS Safari, Firefox). */
  bluetoothSupported: boolean;
  /** Bluetooth must be called from a user gesture. Pulsoid needs options.pulsoidToken. */
  connect(kind: HrSourceKind, options?: { pulsoidToken?: string }): Promise<void>;
  disconnect(): void;
  setPhase(phase: HrPhase): void;
};
