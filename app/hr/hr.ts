// Heart-rate logic with no React in it, so hr.test.mjs can import this file directly.
// Browser globals (navigator.bluetooth, WebSocket) are only touched inside connect().
import type { HeartRate, HrPhase } from "./types";

// Anything outside this range is a sensor glitch (a strap with no skin contact reports 0), not a heart rate.
export const MIN_BPM = 25;
export const MAX_BPM = 250;

// No sample for this long means "stale". An Apple Watch only reports about every 5 s and a
// Pulsoid relay can pause, so this is a tuning knob: lower it only after trying a real device.
export const STALE_AFTER_MS = 20_000;

// Pulsoid real-time API v2 (docs.pulsoid.net, "Read Data via WebSocket v2"). A browser cannot set an
// Authorization header on a WebSocket, so the token goes in the documented access_token parameter.
const PULSOID_URL = "wss://dev.pulsoid.net/api/v2/data/real_time";
export const PULSOID_RETRY = { firstDelayMs: 1000, maxDelayMs: 30_000, maxFailures: 6 };

const HR_SERVICE = 0x180d;
const HR_MEASUREMENT = 0x2a37;

/** A whole bpm in range, or null if the value is not a believable heart rate. */
export function toBpm(raw: unknown): number | null {
  if (typeof raw !== "number" && typeof raw !== "string") return null;
  const bpm = Math.round(Number(raw)); // "" becomes 0 and "abc" becomes NaN, and both fail the range check
  return bpm >= MIN_BPM && bpm <= MAX_BPM ? bpm : null;
}

/** Bluetooth Heart Rate Measurement (0x2A37). Flags bit 0 picks a uint8 or a little-endian uint16 value. */
export function parseHeartRateMeasurement(view: DataView): number | null {
  if (view.byteLength < 2) return null;
  if ((view.getUint8(0) & 1) === 0) return toBpm(view.getUint8(1));
  return view.byteLength < 3 ? null : toBpm(view.getUint16(1, true));
}

/**
 * One Pulsoid WebSocket frame. Returns null for anything that is not a usable heart rate.
 * v2: {"type":"heart_rate","timestamp":"…","heartRate":{"bpm":85}}
 * v1: {"measured_at":1625310655000,"data":{"heart_rate":40}}
 * Timestamps are ignored on purpose: staleness runs on receipt time because device clocks drift.
 */
export function parsePulsoidMessage(text: string): number | null {
  try {
    const message = JSON.parse(text);
    return toBpm(message?.heartRate?.bpm ?? message?.data?.heart_rate);
  } catch {
    return null;
  }
}

// Demo heart rate. Each second it closes `rate` of the gap to `target`. Work climbs fast (a 3 s
// set lifts it about 30 bpm). Rest and idle drift back to the baseline it started from, slowly
// enough to watch: halfway back takes about 10 s, which is what recovery.ts waits for.
const resting = { target: 78, rate: 0.07 };
export const SIMULATOR = {
  startBpm: resting.target,
  minBpm: 60,
  maxBpm: 185,
  noiseBpm: 1.4,
  phases: { idle: resting, work: { target: 150, rate: 0.18 }, rest: resting },
};

/** Next simulated bpm (not rounded). `random` is Math.random(): 0 up to, not including, 1. */
export function simulatorStep(bpm: number, phase: HrPhase, random: number): number {
  const { target, rate } = SIMULATOR.phases[phase];
  const next = bpm + (target - bpm) * rate + (random * 2 - 1) * SIMULATOR.noiseBpm;
  return Math.min(SIMULATOR.maxBpm, Math.max(SIMULATOR.minBpm, next));
}

// ---- Sources. Each one reports through a Sink and returns a function that stops it. ----

type Sink = {
  sample(bpm: number): void;
  fail(message: string): void;
  /** The player backed out (closed the Bluetooth chooser): return to "off" without an error. */
  cancel(): void;
};
type Stop = () => void;

function startSimulator(sink: Sink, phase: () => HrPhase): Stop {
  let bpm = SIMULATOR.startBpm;
  const timer = setInterval(() => {
    bpm = simulatorStep(bpm, phase(), Math.random());
    sink.sample(Math.round(bpm));
  }, 1000);
  return () => clearInterval(timer);
}

// Web Bluetooth is not in lib.dom. These are only the members used below.
type BluetoothCharacteristic = EventTarget & { value?: DataView; startNotifications(): Promise<unknown> };
type BluetoothServer = {
  getPrimaryService(service: number): Promise<{ getCharacteristic(characteristic: number): Promise<BluetoothCharacteristic> }>;
};
type BluetoothDevice = EventTarget & { gatt?: { connect(): Promise<BluetoothServer>; disconnect(): void } };
type Bluetooth = { requestDevice(options: { filters: { services: number[] }[] }): Promise<BluetoothDevice> };

function startBluetooth(sink: Sink): Stop {
  const bluetooth = (navigator as Navigator & { bluetooth?: Bluetooth }).bluetooth;
  if (!bluetooth) {
    sink.fail("This browser can't use Bluetooth. Try Chrome on Android or a computer.");
    return () => {};
  }
  let device: BluetoothDevice | undefined;
  let stopped = false;
  const lost = () => sink.fail("The heart rate monitor disconnected.");
  bluetooth
    .requestDevice({ filters: [{ services: [HR_SERVICE] }] })
    .then(async (chosen) => {
      device = chosen;
      if (stopped) return;
      device.addEventListener("gattserverdisconnected", lost);
      const server = await device.gatt?.connect();
      if (!server) throw new Error("no GATT server");
      const service = await server.getPrimaryService(HR_SERVICE);
      const characteristic = await service.getCharacteristic(HR_MEASUREMENT);
      characteristic.addEventListener("characteristicvaluechanged", () => {
        const bpm = characteristic.value ? parseHeartRateMeasurement(characteristic.value) : null;
        if (bpm !== null) sink.sample(bpm);
      });
      await characteristic.startNotifications();
      if (stopped) device.gatt?.disconnect(); // disconnect() arrived while this was still connecting
    })
    .catch((error) => {
      // NotFoundError before a device was picked is the player closing the chooser, not a failure.
      if (!device && error?.name === "NotFoundError") sink.cancel();
      else sink.fail("Couldn't connect to the heart rate monitor.");
    });
  return () => {
    stopped = true;
    device?.removeEventListener("gattserverdisconnected", lost);
    device?.gatt?.disconnect();
  };
}

function startPulsoid(sink: Sink, token: string): Stop {
  let socket: WebSocket;
  let retry: ReturnType<typeof setTimeout> | undefined;
  let everOpened = false;
  let failures = 0; // closes in a row without a successful open in between
  let stopped = false;
  const open = () => {
    // The token goes here and nowhere else: never logged, never stored.
    socket = new WebSocket(`${PULSOID_URL}?access_token=${encodeURIComponent(token)}`);
    socket.onopen = () => {
      everOpened = true;
      failures = 0;
    };
    socket.onmessage = (event) => {
      const bpm = typeof event.data === "string" ? parsePulsoidMessage(event.data) : null;
      if (bpm !== null) sink.sample(bpm); // anything else (battery, pause, garbage) is ignored
    };
    socket.onclose = () => {
      if (stopped) return;
      // A browser cannot see the HTTP 401 behind a failed WebSocket handshake, so a first attempt
      // that never opens is treated as a rejected token (it could also be no network).
      if (!everOpened) return sink.fail("Couldn't connect to Pulsoid. Check your token and your connection.");
      if (++failures > PULSOID_RETRY.maxFailures) return sink.fail("Lost the connection to Pulsoid.");
      retry = setTimeout(open, Math.min(PULSOID_RETRY.firstDelayMs * 2 ** (failures - 1), PULSOID_RETRY.maxDelayMs));
    };
  };
  open();
  return () => {
    stopped = true;
    clearTimeout(retry);
    socket.close();
  };
}

// ---- The store behind useHeartRate. One per hook instance. ----

export type HrState = Pick<HeartRate, "bpm" | "status" | "source" | "error">;

const OFF: HrState = { bpm: null, status: "off", source: null, error: null };

export function createHeartRateStore() {
  let state = OFF;
  let phase: HrPhase = "idle";
  let stop: Stop | null = null;
  let staleTimer: ReturnType<typeof setTimeout> | undefined;
  // Bumped whenever the current source ends, so a late callback from an old source is ignored.
  let generation = 0;
  const listeners = new Set<() => void>();

  const set = (next: HrState) => {
    state = next;
    listeners.forEach((listener) => listener());
  };

  const halt = () => {
    generation++;
    clearTimeout(staleTimer);
    stop?.();
    stop = null;
  };

  const disconnect = () => {
    halt();
    set(OFF);
  };

  // Never rejects: every failure shows up as status "error" (or "off" for a cancelled chooser).
  const connect: HeartRate["connect"] = async (kind, options) => {
    halt();
    const mine = generation;
    const fail = (message: string) => {
      if (mine !== generation) return;
      halt();
      set({ bpm: null, status: "error", source: kind, error: message });
    };
    const sink: Sink = {
      sample(bpm) {
        if (mine !== generation) return;
        clearTimeout(staleTimer);
        staleTimer = setTimeout(() => set({ ...state, status: "stale" }), STALE_AFTER_MS);
        set({ bpm, status: "live", source: kind, error: null });
      },
      fail,
      cancel() {
        if (mine === generation) disconnect();
      },
    };
    set({ bpm: null, status: "connecting", source: kind, error: null });
    try {
      const token = options?.pulsoidToken?.trim();
      let started: Stop;
      if (kind === "simulator") started = startSimulator(sink, () => phase);
      else if (kind === "bluetooth") started = startBluetooth(sink);
      else if (token) started = startPulsoid(sink, token);
      else return fail("Paste your Pulsoid token first.");
      // A source may fail before it returns; then it is already over and only needs stopping.
      if (mine === generation) stop = started;
      else started();
    } catch {
      fail("Couldn't start the heart rate source.");
    }
  };

  return {
    getState: () => state,
    subscribe(listener: () => void) {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
    connect,
    disconnect,
    /** Remembered even with no source connected, so a simulator started later begins in this phase. */
    setPhase(next: HrPhase) {
      phase = next;
    },
  };
}
