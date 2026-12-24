"use client";

import { useCallback, useEffect, useEffectEvent, useMemo, useRef, useState } from "react";
import { isRecovered, RECOVERY, recoveryTarget } from "./hr/recovery";
import type { HrSourceKind } from "./hr/types";
import { useHeartRate } from "./hr/useHeartRate";

type Exercise = {
  id: string;
  title: string;
  sets: number;
  target: string;
  templateId?: string | null;
};

type Routine = {
  id: string;
  title: string;
  exercises: Exercise[];
};

const sampleRoutine: Routine = {
  id: "sample",
  title: "Full Body Quest",
  exercises: [
    { id: "1", title: "Bench Press", sets: 3, target: "8" },
    { id: "2", title: "Back Squat", sets: 3, target: "8" },
    { id: "3", title: "Lat Pulldown", sets: 3, target: "10" },
    { id: "4", title: "Romanian Deadlift", sets: 3, target: "10" },
  ],
};

type Mode = "start" | "set" | "rest" | "complete";

const REST_SECONDS = 20; // plain rest, when there is no live heart rate to go by
const RECOVERY_BONUS = 25;

const authMessages: Record<string, string> = {
  denied: "Hevy access was declined. Sample mode is ready.",
  state: "The Hevy sign-in expired. Try connecting again.",
  failed: "Hevy sign-in failed. Try connecting again.",
  not_configured: "Hevy sign-in is not set up on this server.",
};

export default function Home() {
  const [routine, setRoutine] = useState<Routine>(sampleRoutine);
  const [source, setSource] = useState<"sample" | "hevy">("sample");
  const [message, setMessage] = useState("");
  const [mode, setMode] = useState<Mode>("start");
  const [exerciseIndex, setExerciseIndex] = useState(0);
  const [setNumber, setSetNumber] = useState(1);
  const [progress, setProgress] = useState(0);
  const [streak, setStreak] = useState(0);
  const [score, setScore] = useState(0);
  const [restSeconds, setRestSeconds] = useState(0);
  const [routines, setRoutines] = useState<Routine[]>([]);
  const [username, setUsername] = useState<string | null>(null);
  const [motionEnabled, setMotionEnabled] = useState(false);
  const [motionStatus, setMotionStatus] = useState("Tap works too");
  const progressRef = useRef(0);
  const hr = useHeartRate();
  const { setPhase } = hr;
  const [hrChoice, setHrChoice] = useState<HrSourceKind | "off">("off");
  const [pulsoidToken, setPulsoidToken] = useState("");
  const [setPeak, setSetPeak] = useState(0);
  const [setBase, setSetBase] = useState(0); // lowest reading during the set; 0 = none yet
  const [questPeak, setQuestPeak] = useState(0);

  const liveBpm = hr.status === "live" ? hr.bpm : null;
  // Peaks only rise and the base only falls, so adjusting them during render settles
  // after one extra pass. The peak keeps rising into rest because wrist sensors lag.
  const playing = mode === "set" || mode === "rest";
  if (liveBpm !== null && playing && liveBpm > setPeak) setSetPeak(liveBpm);
  if (liveBpm !== null && playing && liveBpm > questPeak) setQuestPeak(liveBpm);
  if (liveBpm !== null && mode === "set" && (setBase === 0 || liveBpm < setBase)) setSetBase(liveBpm);
  // null when the set barely moved the heart: rest then runs on the plain timer.
  const target = setBase > 0 ? recoveryTarget(setPeak, setBase) : null;
  const gated = liveBpm !== null && target !== null;

  useEffect(() => {
    void loadHevy();
  }, []);

  useEffect(() => {
    setPhase(mode === "set" ? "work" : mode === "rest" ? "rest" : "idle");
  }, [mode, setPhase]);

  // An effect event reads the latest heart rate without making it a dependency of the
  // timer below. Otherwise every new reading would restart the second and stall the rest.
  const onRestTick = useEffectEvent(() => {
    const elapsed = restSeconds + 1;
    const done = gated
      ? isRecovered({ peakBpm: setPeak, baseBpm: setBase, bpm: liveBpm, restSeconds: elapsed })
      : elapsed >= REST_SECONDS;
    if (!done) {
      setRestSeconds(elapsed);
      return;
    }
    if (gated && elapsed < RECOVERY.maxRestSeconds) setScore((value) => value + RECOVERY_BONUS);
    endRest();
  });

  useEffect(() => {
    if (mode !== "rest") return;
    const timer = window.setTimeout(() => onRestTick(), 1000);
    return () => window.clearTimeout(timer);
  }, [mode, restSeconds]);

  function endRest() {
    setMode("set");
    setRestSeconds(0);
    setSetPeak(0);
    setSetBase(0);
  }

  function chooseHr(choice: HrSourceKind | "off") {
    setHrChoice(choice);
    setPulsoidToken("");
    hr.disconnect();
    // Bluetooth and Pulsoid wait for the Connect button.
    if (choice === "simulator") void hr.connect(choice);
  }

  function connectHr(event: React.FormEvent) {
    event.preventDefault();
    if (hrChoice === "pulsoid") void hr.connect(hrChoice, { pulsoidToken: pulsoidToken.trim() });
    else if (hrChoice === "bluetooth") void hr.connect(hrChoice);
  }

  async function loadHevy() {
    const auth = new URLSearchParams(window.location.search).get("auth");
    if (auth) {
      window.history.replaceState(null, "", window.location.pathname);
      setMessage(authMessages[auth] ?? authMessages.failed);
    }
    try {
      const response = await fetch("/api/hevy/routines");
      const data = await response.json();
      setRoutines(data.routines ?? []);
      setUsername(data.connected ? (data.username || "Hevy") : null);
      if (data.error) setMessage(data.error);
    } catch {
      setMessage("Could not reach Hevy. Sample mode is ready.");
    }
  }

  async function disconnect() {
    await fetch("/api/hevy/logout", { method: "POST" }).catch(() => {});
    setRoutines([]);
    setUsername(null);
    pickRoutine(sampleRoutine);
  }

  function pickRoutine(nextRoutine: Routine) {
    setRoutine(nextRoutine);
    setSource(nextRoutine.id === "sample" ? "sample" : "hevy");
    resetGame();
  }

  function resetGame() {
    setMode("start");
    setExerciseIndex(0);
    setSetNumber(1);
    setProgress(0);
    progressRef.current = 0;
    setStreak(0);
    setScore(0);
    setRestSeconds(0);
    setSetPeak(0);
    setSetBase(0);
    setQuestPeak(0);
    setMotionEnabled(false);
    setMotionStatus("Tap works too");
  }

  const exercise = routine.exercises[exerciseIndex];
  const reps = useMemo(() => {
    const parsed = Number.parseInt(exercise?.target ?? "0", 10);
    return Number.isFinite(parsed) && parsed > 0 ? parsed : 8;
  }, [exercise]);

  const isChestExercise = useCallback((item: Exercise | undefined) => {
    if (!item) return false;
    const title = item.title.toLowerCase();
    return [
      "bench press",
      "chest press",
      "chest fly",
      "chest",
      "pec deck",
      "push up",
      "push-up",
    ].some((term) => title.includes(term));
  }, []);

  async function enableMotion() {
    if (typeof window === "undefined" || !("DeviceMotionEvent" in window)) {
      setMotionStatus("Motion unavailable - tap to count");
      return false;
    }

    try {
      const motionEvent = DeviceMotionEvent as typeof DeviceMotionEvent & {
        requestPermission?: () => Promise<"granted" | "denied">;
      };
      if (typeof motionEvent.requestPermission === "function") {
        const permission = await motionEvent.requestPermission();
        if (permission !== "granted") {
          setMotionStatus("Motion denied - tap to count");
          return false;
        }
      }
      setMotionEnabled(true);
      setMotionStatus("Motion counting");
      return true;
    } catch {
      setMotionStatus("Motion unavailable - tap to count");
      return false;
    }
  }

  async function startSet() {
    if (isChestExercise(exercise)) await enableMotion();
    setMode("set");
  }

  const tapRep = useCallback(() => {
    if (mode !== "set") return;
    const nextProgress = progressRef.current + 1;
    const setDone = nextProgress >= reps;
    // A finished set starts the next one from zero.
    progressRef.current = setDone ? 0 : nextProgress;
    setProgress(progressRef.current);
    setStreak((value) => value + 1);
    setScore((value) => value + 10);
    if (setDone) {
      setStreak((value) => value + 5);
      setScore((value) => value + 50);
      if (setNumber < exercise.sets) {
        setSetNumber((value) => value + 1);
        setMode("rest");
      } else if (exerciseIndex < routine.exercises.length - 1) {
        setSetNumber(1);
        setExerciseIndex((value) => value + 1);
        setMode("rest");
      } else {
        setMode("complete");
      }
    }
  }, [exercise, exerciseIndex, mode, reps, routine.exercises.length, setNumber]);

  useEffect(() => {
    if (mode !== "set" || !motionEnabled || !isChestExercise(exercise)) return;

    let baseline = 9.81;
    let armed = false;
    let lastRepAt = 0;
    const onMotion = (event: DeviceMotionEvent) => {
      const linear = event.acceleration;
      const source = linear ?? event.accelerationIncludingGravity;
      if (!source) return;
      const x = source.x ?? 0;
      const y = source.y ?? 0;
      const z = source.z ?? 0;
      const magnitude = Math.sqrt(x * x + y * y + z * z);

      if (linear) {
        baseline = baseline * 0.94 + 0.06 * magnitude;
      } else {
        baseline = baseline * 0.94 + 0.06 * magnitude;
      }
      const deviation = Math.abs(magnitude - baseline);
      const now = Date.now();

      if (deviation > 2.2 && now - lastRepAt > 650) {
        armed = true;
      } else if (armed && deviation < 0.8 && now - lastRepAt > 650) {
        armed = false;
        lastRepAt = now;
        tapRep();
      }
    };

    window.addEventListener("devicemotion", onMotion);
    return () => window.removeEventListener("devicemotion", onMotion);
  }, [exercise, isChestExercise, mode, motionEnabled, tapRep]);

  return (
    <main className="watch-stage">
      <button className="reset" type="button" onClick={resetGame} aria-label="Reset game">×</button>
      <section className={`watch-face mode-${mode}`}>
        <header className="watch-header">
          <span className={`source-dot ${source}`} />
          <span>{source === "hevy" ? "HEVY LIVE" : "HEVY SAMPLE"}</span>
          {hr.status !== "off" && (
            <span
              className={`hr-readout ${hr.status}`}
              role="img"
              aria-label={liveBpm !== null ? `Heart rate ${liveBpm} BPM` : hr.status === "connecting" ? "Heart rate connecting" : "No heart rate signal"}
            >
              ♥{"\uFE0E"} {liveBpm ?? (hr.status === "connecting" ? "…" : "--")}
            </span>
          )}
          <strong>{score}</strong>
        </header>

        {mode === "start" && (
          <div className="screen start-screen">
            <p className="kicker">REP QUEST</p>
            <h1>{routine.title}</h1>
            <p className="meta">{routine.exercises.length} moves · {streak} streak</p>
            {routines.length > 0 && (
              <select
                aria-label="Choose Hevy routine"
                value={routine.id}
                onChange={(event) => {
                  const next = [sampleRoutine, ...routines].find((item) => item.id === event.target.value);
                  if (next) pickRoutine(next);
                }}
              >
                {[sampleRoutine, ...routines].map((item) => <option key={item.id} value={item.id}>{item.title}</option>)}
              </select>
            )}
            <form className="hr-picker" onSubmit={connectHr}>
              <label>
                Heart rate
                <select value={hrChoice} onChange={(event) => chooseHr(event.target.value as HrSourceKind | "off")}>
                  <option value="off">Off</option>
                  <option value="simulator">Demo</option>
                  <option value="bluetooth" disabled={!hr.bluetoothSupported}>Bluetooth strap</option>
                  <option value="pulsoid">Pulsoid</option>
                </select>
              </label>
              {(hrChoice === "bluetooth" || hrChoice === "pulsoid") && hr.status !== "live" && (
                <div>
                  {hrChoice === "pulsoid" && (
                    <input
                      type="password"
                      aria-label="Pulsoid token"
                      placeholder="Pulsoid token"
                      autoComplete="off"
                      required
                      value={pulsoidToken}
                      onChange={(event) => setPulsoidToken(event.target.value)}
                    />
                  )}
                  <button type="submit" disabled={hr.status === "connecting"}>Connect{hrChoice === "bluetooth" && " strap"}</button>
                </div>
              )}
            </form>
            {/* One message at a time: the face has no room for two. */}
            {hr.error ? <p className="status-message" role="alert">{hr.error}</p> : message && <p className="status-message">{message}</p>}
            <button className="start-button" type="button" onClick={startSet} disabled={!exercise}>Start quest</button>
            {username ? (
              <button className="hevy-link" type="button" onClick={disconnect}>Disconnect {username}</button>
            ) : (
              <a className="hevy-link" href="/api/hevy/login">Connect Hevy</a>
            )}
          </div>
        )}

        {mode === "set" && exercise && (
          <button className="rep-button" type="button" onClick={tapRep} aria-label={`Complete a rep, ${progress} of ${reps}`}>
            <span className="exercise-index">{exerciseIndex + 1}/{routine.exercises.length}</span>
            <h1>{exercise.title}</h1>
            <div className="rep-ring" style={{ "--progress": `${Math.min(progress / reps, 1) * 360}deg` } as React.CSSProperties}>
              <strong>{progress}</strong>
              <small>/ {reps}</small>
            </div>
            <p>SET {setNumber} OF {exercise.sets}</p>
            <span className="tap-label">
              {isChestExercise(exercise) ? motionStatus : "TAP FOR REP"}
            </span>
          </button>
        )}

        {mode === "rest" && exercise && (
          <button className="rest-screen" type="button" onClick={endRest}>
            <p className="kicker">RECOVER</p>
            <div className="rest-ring"><strong>{gated ? liveBpm : Math.max(REST_SECONDS - restSeconds, 0)}</strong><small>{gated ? "BPM" : "SEC"}</small></div>
            <h1>Next: {exercise.title}</h1>
            <p>{gated ? `Recover to ${target} for +${RECOVERY_BONUS}` : `Set ${setNumber} is ready`}</p>
            <span className="tap-label">TAP TO SKIP</span>
          </button>
        )}

        {mode === "complete" && (
          <div className="screen complete-screen">
            <div className="trophy">★</div>
            <p className="kicker">QUEST COMPLETE</p>
            <h1>{score} pts</h1>
            <p>{routine.exercises.length} moves cleared</p>
            {questPeak > 0 && <p>Peak <span role="img" aria-label="heart rate">♥{"\uFE0E"}</span> {questPeak}</p>}
            <button className="start-button" type="button" onClick={resetGame}>Play again</button>
          </div>
        )}
      </section>
    </main>
  );
}
