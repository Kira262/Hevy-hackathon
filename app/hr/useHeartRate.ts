"use client";

import { useEffect, useState, useSyncExternalStore } from "react";
import { createHeartRateStore } from "./hr";
import type { HeartRate } from "./types";

const never = () => () => {};
const hasBluetooth = () => "bluetooth" in navigator;
const noBluetooth = () => false; // server render and hydration, so the prerendered page matches

/** Live heart rate, read entirely in the browser. connect, disconnect and setPhase keep their identity. */
export function useHeartRate(): HeartRate {
  const [store] = useState(createHeartRateStore);
  const state = useSyncExternalStore(store.subscribe, store.getState, store.getState);
  const bluetoothSupported = useSyncExternalStore(never, hasBluetooth, noBluetooth);
  useEffect(() => store.disconnect, [store]); // stop the source on unmount
  return {
    ...state,
    bluetoothSupported,
    connect: store.connect,
    disconnect: store.disconnect,
    setPhase: store.setPhase,
  };
}
