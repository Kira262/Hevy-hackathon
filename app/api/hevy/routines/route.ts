import { NextResponse } from "next/server";

type HevySet = {
  reps?: number | null;
  rep_range?: { start?: number; end?: number } | null;
  weight_kg?: number | null;
  duration_seconds?: number | null;
  rest_seconds?: number | null;
  type?: string | null;
};

type HevyExercise = {
  exercise_template_id?: string;
  title?: string;
  sets?: HevySet[];
  superset_id?: number | null;
};

type HevyRoutine = {
  id: string;
  title?: string;
  exercises?: HevyExercise[];
};

function readReps(set: HevySet) {
  if (typeof set.reps === "number") return set.reps;
  if (set.rep_range?.start && set.rep_range?.end) {
    return `${set.rep_range.start}-${set.rep_range.end}`;
  }
  if (typeof set.duration_seconds === "number") return `${set.duration_seconds}s`;
  return null;
}

export async function GET(request: Request) {
  const key = process.env.HEVY_API_KEY;
  if (!key) {
    return NextResponse.json({
      source: "sample",
      configured: false,
      routines: [],
      error: "HEVY_API_KEY is not configured. Add it server-side to import live routines.",
    });
  }

  const url = new URL(request.url);
  const page = url.searchParams.get("page") ?? "1";

  try {
    const response = await fetch(
      `https://api.hevyapp.com/v1/routines?page=${encodeURIComponent(page)}&pageSize=5`,
      {
        headers: { "api-key": key },
        redirect: "error",
        signal: AbortSignal.timeout(8000),
      },
    );

    if (!response.ok) {
      const error =
        response.status === 429
          ? "Hevy rate limit reached. Try again later."
          : [401, 403].includes(response.status)
            ? "The Hevy API key was rejected."
            : "Hevy could not load routines.";
      return NextResponse.json({ source: "sample", configured: true, routines: [], error });
    }

    const data = await response.json();
    const routines = ((data.routines ?? []) as HevyRoutine[]).map((routine) => ({
      id: String(routine.id),
      title: routine.title ?? "Untitled routine",
      exercises: (routine.exercises ?? []).map((exercise, index) => {
        const sets = exercise.sets ?? [];
        const reps = sets.map(readReps).filter((value) => value !== null);
        const uniqueReps = [...new Set(reps)];
        const target = uniqueReps.length === 1 ? String(uniqueReps[0]) : uniqueReps.join(" / ");
        return {
          id: `${routine.id}-${index}`,
          templateId: exercise.exercise_template_id ?? null,
          title: exercise.title ?? "Unknown exercise",
          sets: Math.max(sets.length, 1),
          target: target || "Open",
          supersetId: exercise.superset_id ?? null,
        };
      }),
    }));

    return NextResponse.json({ source: "hevy", configured: true, routines });
  } catch {
    return NextResponse.json({
      source: "sample",
      configured: true,
      routines: [],
      error: "Could not reach Hevy. Check your connection and retry.",
    });
  }
}
