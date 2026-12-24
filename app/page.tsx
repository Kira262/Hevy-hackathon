"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";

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
  const [restLeft, setRestLeft] = useState(20);
  const [routines, setRoutines] = useState<Routine[]>([]);
  const [motionEnabled, setMotionEnabled] = useState(false);
  const [motionStatus, setMotionStatus] = useState("Tap works too");
  const progressRef = useRef(0);

  useEffect(() => {
    void loadHevy();
  }, []);

  useEffect(() => {
    if (mode !== "rest") return;
    if (restLeft <= 0) {
      setMode("set");
      setRestLeft(20);
      return;
    }
    const timer = window.setTimeout(() => setRestLeft((value) => value - 1), 1000);
    return () => window.clearTimeout(timer);
  }, [mode, restLeft]);

  async function loadHevy() {
    setMessage("");
    try {
      const response = await fetch("/api/hevy/routines");
      const data = await response.json();
      setRoutines(data.routines ?? []);
      if (data.error) setMessage(data.error);
    } catch {
      setMessage("Could not reach Hevy. Sample mode is ready.");
    }
  }

  function useRoutine(nextRoutine: Routine) {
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
    setRestLeft(20);
    setMotionEnabled(false);
    setMotionStatus("Tap works too");
  }

  const exercise = routine.exercises[exerciseIndex];
  const reps = useMemo(() => {
    const parsed = Number.parseInt(exercise?.target ?? "0", 10);
    return Number.isFinite(parsed) && parsed > 0 ? parsed : 8;
  }, [exercise]);

  useEffect(() => {
    setProgress(0);
    progressRef.current = 0;
  }, [exerciseIndex, setNumber]);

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
    progressRef.current = nextProgress;
    setProgress(nextProgress);
    setStreak((value) => value + 1);
    setScore((value) => value + 10);
    if (nextProgress >= reps) {
      setStreak((value) => value + 5);
      setScore((value) => value + 50);
      if (setNumber < exercise.sets) {
        setRestLeft(20);
        setSetNumber((value) => value + 1);
        setMode("rest");
      } else if (exerciseIndex < routine.exercises.length - 1) {
        setRestLeft(20);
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
                  const next = routines.find((item) => item.id === event.target.value);
                  if (next) useRoutine(next);
                }}
              >
                {routines.map((item) => <option key={item.id} value={item.id}>{item.title}</option>)}
              </select>
            )}
            {message && <p className="status-message">{message}</p>}
            <button className="start-button" type="button" onClick={startSet} disabled={!exercise}>Start quest</button>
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
          <button className="rest-screen" type="button" onClick={() => setMode("set")}>
            <p className="kicker">RECOVER</p>
            <div className="rest-ring"><strong>{restLeft}</strong><small>SEC</small></div>
            <h1>Next: {exercise.title}</h1>
            <p>Set {setNumber} is ready</p>
            <span className="tap-label">TAP TO SKIP</span>
          </button>
        )}

        {mode === "complete" && (
          <div className="screen complete-screen">
            <div className="trophy">★</div>
            <p className="kicker">QUEST COMPLETE</p>
            <h1>{score} pts</h1>
            <p>{routine.exercises.length} moves cleared</p>
            <button className="start-button" type="button" onClick={resetGame}>Play again</button>
          </div>
        )}
      </section>
    </main>
  );
}
