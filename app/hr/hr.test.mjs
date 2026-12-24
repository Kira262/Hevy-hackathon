import assert from "node:assert/strict";
import { beforeEach, test } from "node:test";
import {
  MAX_BPM,
  MIN_BPM,
  PULSOID_RETRY,
  SIMULATOR,
  STALE_AFTER_MS,
  createHeartRateStore,
  parseHeartRateMeasurement,
  parsePulsoidMessage,
  simulatorStep,
  toBpm,
} from "./hr.ts";
import { RECOVERY, isRecovered, recoveryTarget } from "./recovery.ts";

const view = (...bytes) => new DataView(new Uint8Array(bytes).buffer);

// ---- Pure functions ----

test("toBpm keeps believable heart rates and rounds them", () => {
  assert.equal(toBpm(85), 85);
  assert.equal(toBpm(84.6), 85);
  assert.equal(toBpm("85"), 85);
  assert.equal(toBpm(MIN_BPM), MIN_BPM);
  assert.equal(toBpm(MAX_BPM), MAX_BPM);
});

test("toBpm rejects out-of-range values and non-numbers", () => {
  for (const bad of [MIN_BPM - 1, MAX_BPM + 1, 0, -70, NaN, Infinity, "", "abc", true, null, undefined, {}, [80]]) {
    assert.equal(toBpm(bad), null, String(bad));
  }
});

test("0x2A37 with a uint8 value", () => {
  assert.equal(parseHeartRateMeasurement(view(0x00, 72)), 72);
  // Sensor-contact and RR-interval flags set, value still uint8, extra bytes ignored.
  assert.equal(parseHeartRateMeasurement(view(0x16, 65, 0x00, 0x03)), 65);
  // A view that starts part-way into its buffer.
  assert.equal(parseHeartRateMeasurement(new DataView(new Uint8Array([9, 9, 0x00, 72]).buffer, 2)), 72);
});

test("0x2A37 with a little-endian uint16 value", () => {
  assert.equal(parseHeartRateMeasurement(view(0x01, 180, 0x00)), 180);
  // 0x012C is 300: out of range. Reading only the low byte would wrongly give 44.
  assert.equal(parseHeartRateMeasurement(view(0x01, 0x2c, 0x01)), null);
});

test("0x2A37 short buffers and no-contact zero", () => {
  assert.equal(parseHeartRateMeasurement(view()), null);
  assert.equal(parseHeartRateMeasurement(view(0x00)), null);
  assert.equal(parseHeartRateMeasurement(view(0x01, 80)), null);
  assert.equal(parseHeartRateMeasurement(view(0x00, 0)), null);
});

test("Pulsoid v2 and v1 frames", () => {
  assert.equal(parsePulsoidMessage('{"type":"heart_rate","timestamp":"2026-10-17T12:00:00.123Z","heartRate":{"bpm":85}}'), 85);
  assert.equal(parsePulsoidMessage('{"measured_at":1625310655000,"data":{"heart_rate":40}}'), 40);
});

test("Pulsoid frames without a usable heart rate are ignored", () => {
  for (const frame of [
    "",
    "not json",
    "null",
    "123",
    "[]",
    "{}",
    '{"type":"battery_level","batteryLevel":{"percent":67}}',
    '{"type":"ingestion_pause","ingestionPause":{"ends_at":"2026-10-17T12:05:00Z"}}',
    '{"type":"heart_rate","heartRate":"oops"}',
    '{"type":"heart_rate","heartRate":{"bpm":0}}',
    '{"type":"heart_rate","heartRate":{"bpm":999}}',
    '{"data":{"heart_rate":-5}}',
    '{"data":null}',
  ]) {
    assert.equal(parsePulsoidMessage(frame), null, frame);
  }
});

test("simulator moves toward the phase target", () => {
  assert.ok(simulatorStep(80, "work", 0.5) > 80);
  assert.ok(simulatorStep(150, "rest", 0.5) < 150);
  assert.ok(simulatorStep(120, "idle", 0.5) < 120);
  let bpm = SIMULATOR.startBpm;
  for (let i = 0; i < 60; i++) bpm = simulatorStep(bpm, "work", 0.5);
  assert.ok(Math.abs(bpm - SIMULATOR.phases.work.target) < 1);
  // Rest and idle return to the baseline the simulator started from.
  for (let i = 0; i < 120; i++) bpm = simulatorStep(bpm, "rest", 0.5);
  assert.ok(Math.abs(bpm - SIMULATOR.startBpm) < 1);
  assert.equal(simulatorStep(SIMULATOR.startBpm, "idle", 0.5), SIMULATOR.startBpm);
});

test("simulator stays in range whatever the noise", () => {
  for (const random of [0, 0.999999]) {
    for (const phase of ["idle", "work", "rest"]) {
      for (let bpm of [SIMULATOR.minBpm, SIMULATOR.maxBpm]) {
        for (let i = 0; i < 300; i++) {
          bpm = simulatorStep(bpm, phase, random);
          assert.ok(bpm >= SIMULATOR.minBpm && bpm <= SIMULATOR.maxBpm);
          assert.notEqual(toBpm(bpm), null);
        }
      }
    }
  }
});

// ---- recovery.ts ----

test("a set that barely lifts the heart is not gated on heart rate", () => {
  const { minRiseBpm, maxRestSeconds } = RECOVERY;
  assert.equal(recoveryTarget(80 + minRiseBpm - 1, 80), null);
  const small = { peakBpm: 80 + minRiseBpm - 1, baseBpm: 80, bpm: 60 };
  assert.equal(isRecovered({ ...small, restSeconds: maxRestSeconds - 1 }), false);
  assert.equal(isRecovered({ ...small, restSeconds: maxRestSeconds }), true);
});

test("recovery target is partway back from the peak to the base", () => {
  assert.equal(RECOVERY.recoverFraction, 0.5);
  assert.equal(recoveryTarget(150, 80), 115);
  assert.equal(recoveryTarget(80 + RECOVERY.minRiseBpm, 80), 80 + RECOVERY.minRiseBpm / 2);
});

test("rest ends on recovery, but not before min rest and never after max rest", () => {
  const set = { peakBpm: 150, baseBpm: 80 };
  const target = recoveryTarget(set.peakBpm, set.baseBpm);
  const { minRestSeconds: min, maxRestSeconds: max } = RECOVERY;
  assert.equal(isRecovered({ ...set, bpm: target - 30, restSeconds: min - 1 }), false);
  assert.equal(isRecovered({ ...set, bpm: target, restSeconds: min }), true);
  assert.equal(isRecovered({ ...set, bpm: target + 1, restSeconds: min }), false);
  assert.equal(isRecovered({ ...set, bpm: target + 1, restSeconds: max - 1 }), false);
  assert.equal(isRecovered({ ...set, bpm: set.peakBpm + 20, restSeconds: max }), true);
});

// The simulator and recovery.ts have to agree, or the demo rest is instant or hits the 60 s cap.
function simulatedRestSeconds(workSeconds) {
  let bpm = SIMULATOR.startBpm;
  const baseBpm = Math.round(bpm);
  let peakBpm = baseBpm;
  for (let i = 0; i < workSeconds; i++) {
    bpm = simulatorStep(bpm, "work", 0.5);
    peakBpm = Math.max(peakBpm, Math.round(bpm));
  }
  for (let restSeconds = 1; restSeconds <= RECOVERY.maxRestSeconds; restSeconds++) {
    bpm = simulatorStep(bpm, "rest", 0.5);
    if (isRecovered({ peakBpm, baseBpm, bpm: Math.round(bpm), restSeconds })) return { restSeconds, rise: peakBpm - baseBpm };
  }
}

test("simulated sets recover in a watchable 5 to 20 s of rest", () => {
  for (const workSeconds of [3, 20]) {
    const { restSeconds, rise } = simulatedRestSeconds(workSeconds);
    assert.ok(rise > RECOVERY.minRiseBpm, `${workSeconds} s set rose ${rise} bpm`);
    assert.ok(restSeconds >= 5 && restSeconds <= 20, `${workSeconds} s set rested ${restSeconds} s`);
  }
});

// ---- The store behind useHeartRate, with fake timers, a fake WebSocket and a fake Bluetooth ----

class FakeSocket {
  static all = [];
  closed = false;
  constructor(url) {
    this.url = url;
    FakeSocket.all.push(this);
  }
  close() {
    this.closed = true;
  }
}
const lastSocket = () => FakeSocket.all.at(-1);
const frame = (bpm) => ({ data: JSON.stringify({ type: "heart_rate", heartRate: { bpm } }) });
const flush = () => new Promise((resolve) => setImmediate(resolve)); // let pending promise callbacks run
const domError = (name) => Object.assign(new Error(name), { name });

beforeEach((t) => {
  FakeSocket.all = [];
  globalThis.WebSocket = FakeSocket;
  delete globalThis.navigator.bluetooth;
  t.mock.timers.enable({ apis: ["setTimeout", "setInterval"] });
});

test("connect never rejects: failures become status and error", async () => {
  const store = createHeartRateStore();

  await store.connect("pulsoid");
  assert.deepEqual(store.getState(), { bpm: null, status: "error", source: "pulsoid", error: "Paste your Pulsoid token first." });
  await store.connect("pulsoid", { pulsoidToken: "   " });
  assert.equal(store.getState().status, "error");
  assert.equal(FakeSocket.all.length, 0);

  await store.connect("bluetooth"); // no navigator.bluetooth here
  assert.equal(store.getState().status, "error");
  assert.match(store.getState().error, /Bluetooth/);

  globalThis.WebSocket = function () {
    throw new Error("blocked");
  };
  await store.connect("pulsoid", { pulsoidToken: "tok" });
  assert.equal(store.getState().status, "error");
  assert.equal(typeof store.getState().error, "string");
});

test("closing the Bluetooth chooser goes back to off, any other failure is an error", async () => {
  const store = createHeartRateStore();
  globalThis.navigator.bluetooth = { requestDevice: () => Promise.reject(domError("NotFoundError")) };
  await store.connect("bluetooth");
  assert.equal(store.getState().status, "connecting");
  await flush();
  assert.deepEqual(store.getState(), { bpm: null, status: "off", source: null, error: null });

  globalThis.navigator.bluetooth = { requestDevice: () => Promise.reject(domError("SecurityError")) };
  await store.connect("bluetooth");
  await flush();
  assert.equal(store.getState().status, "error");
  assert.equal(store.getState().source, "bluetooth");
});

test("Bluetooth strap: samples arrive, then the strap drops", async () => {
  const characteristic = Object.assign(new EventTarget(), { value: view(0x00, 72), startNotifications: async () => {} });
  const server = { getPrimaryService: async () => ({ getCharacteristic: async () => characteristic }) };
  const device = Object.assign(new EventTarget(), { gatt: { connect: async () => server, disconnect() {} } });
  let asked;
  globalThis.navigator.bluetooth = { requestDevice: async (options) => ((asked = options), device) };

  const store = createHeartRateStore();
  await store.connect("bluetooth");
  await flush();
  assert.deepEqual(asked, { filters: [{ services: [0x180d] }] });
  assert.equal(store.getState().status, "connecting");

  characteristic.dispatchEvent(new Event("characteristicvaluechanged"));
  assert.deepEqual(store.getState(), { bpm: 72, status: "live", source: "bluetooth", error: null });
  characteristic.value = view(0x00, 0); // no skin contact: ignored
  characteristic.dispatchEvent(new Event("characteristicvaluechanged"));
  assert.equal(store.getState().bpm, 72);

  device.dispatchEvent(new Event("gattserverdisconnected"));
  assert.equal(store.getState().status, "error");
  assert.equal(store.getState().bpm, null);
  assert.match(store.getState().error, /disconnected/);
});

test("the phase set before connect is the phase the simulator starts in", async (t) => {
  const store = createHeartRateStore();
  store.setPhase("work");
  await store.connect("simulator");
  assert.deepEqual(store.getState(), { bpm: null, status: "connecting", source: "simulator", error: null });
  t.mock.timers.tick(1000);
  assert.equal(store.getState().status, "live");
  assert.ok(store.getState().bpm > SIMULATOR.startBpm + 5); // idle or rest would not climb

  store.disconnect();
  assert.deepEqual(store.getState(), { bpm: null, status: "off", source: null, error: null });
  t.mock.timers.tick(5000);
  assert.equal(store.getState().status, "off");
});

test("connecting until the first sample, stale after silence, live again on the next sample", async (t) => {
  const store = createHeartRateStore();
  let notified = 0;
  const unsubscribe = store.subscribe(() => notified++);
  await store.connect("pulsoid", { pulsoidToken: "to ken" });
  const socket = lastSocket();
  // The token appears in the Pulsoid URL, URL-encoded, and that is the only place it goes.
  assert.equal(socket.url, "wss://dev.pulsoid.net/api/v2/data/real_time?access_token=to%20ken");
  socket.onopen();
  assert.equal(store.getState().status, "connecting");

  socket.onmessage(frame(91));
  assert.deepEqual(store.getState(), { bpm: 91, status: "live", source: "pulsoid", error: null });
  t.mock.timers.tick(STALE_AFTER_MS - 1);
  assert.equal(store.getState().status, "live");
  t.mock.timers.tick(1);
  assert.deepEqual(store.getState(), { bpm: 91, status: "stale", source: "pulsoid", error: null });
  socket.onmessage(frame(92));
  assert.equal(store.getState().status, "live");

  assert.ok(notified >= 4);
  unsubscribe();
});

test("a late event from the old source cannot touch the new one", async (t) => {
  const store = createHeartRateStore();
  await store.connect("pulsoid", { pulsoidToken: "tok" });
  const old = lastSocket();
  old.onopen();
  old.onmessage(frame(200));
  const { onmessage, onclose } = old;

  // What the game does when the player switches source: both calls in the same tick.
  store.disconnect();
  void store.connect("simulator");
  assert.ok(old.closed);
  onmessage(frame(201));
  onclose();
  assert.deepEqual(store.getState(), { bpm: null, status: "connecting", source: "simulator", error: null });
  t.mock.timers.tick(STALE_AFTER_MS - 1000); // the old stale timer and retry timer are gone too
  assert.equal(FakeSocket.all.length, 1);
  const state = store.getState();
  assert.equal(state.source, "simulator");
  assert.equal(state.status, "live");
  assert.ok(state.bpm < 150);
});

test("Pulsoid: a first attempt that never opens is an error and is not retried", async (t) => {
  const store = createHeartRateStore();
  await store.connect("pulsoid", { pulsoidToken: "bad" });
  lastSocket().onclose();
  assert.equal(store.getState().status, "error");
  assert.match(store.getState().error, /token/);
  t.mock.timers.tick(PULSOID_RETRY.maxDelayMs * 2);
  assert.equal(FakeSocket.all.length, 1);
});

test("Pulsoid: a bad frame is ignored, a drop reconnects with backoff, then it gives up", async (t) => {
  const store = createHeartRateStore();
  await store.connect("pulsoid", { pulsoidToken: "tok" });
  const first = lastSocket();
  first.onopen();
  first.onmessage({ data: "{not json" });
  first.onmessage({ data: new ArrayBuffer(4) });
  assert.ok(!first.closed);
  assert.equal(store.getState().status, "connecting");
  first.onmessage(frame(88));

  first.onclose();
  assert.equal(store.getState().status, "live"); // goes stale on its own if the drop lasts
  t.mock.timers.tick(PULSOID_RETRY.firstDelayMs - 1);
  assert.equal(FakeSocket.all.length, 1);
  t.mock.timers.tick(1);
  assert.equal(FakeSocket.all.length, 2);

  lastSocket().onclose(); // second failure in a row waits twice as long
  t.mock.timers.tick(PULSOID_RETRY.firstDelayMs * 2 - 1);
  assert.equal(FakeSocket.all.length, 2);
  t.mock.timers.tick(1);
  assert.equal(FakeSocket.all.length, 3);

  lastSocket().onopen(); // a successful open resets the count
  lastSocket().onmessage(frame(90));
  assert.equal(store.getState().bpm, 90);

  for (let i = 0; i < PULSOID_RETRY.maxFailures; i++) {
    lastSocket().onclose();
    assert.notEqual(store.getState().status, "error");
    t.mock.timers.tick(PULSOID_RETRY.maxDelayMs);
  }
  const attempts = FakeSocket.all.length;
  lastSocket().onclose();
  assert.equal(store.getState().status, "error");
  assert.equal(store.getState().bpm, null);
  t.mock.timers.tick(PULSOID_RETRY.maxDelayMs * 2);
  assert.equal(FakeSocket.all.length, attempts);
});
