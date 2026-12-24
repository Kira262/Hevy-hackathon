import { NextResponse, type NextRequest } from "next/server";
import { SESSION_COOKIE, config, cookieOptions, refreshSession, seal, unseal } from "../oauth";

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

const SESSION_MAX_AGE = 60 * 60 * 24 * 90;

export async function GET(request: NextRequest) {
  // Read the cookie first: touching the request keeps Next from prerendering this route at build.
  const sealed = request.cookies.get(SESSION_COOKIE)?.value;
  const cfg = config();
  let session = cfg && unseal(sealed, cfg.sessionSecret);
  if (!cfg || !session) {
    return NextResponse.json({ source: "sample", configured: Boolean(cfg), connected: false, routines: [] });
  }

  let refreshed = false;
  // Every exit goes through here so a rotated refresh token is never lost.
  const reply = (body: { routines?: unknown[]; error?: string }, connected = true) => {
    const response = NextResponse.json({
      source: body.routines ? "hevy" : "sample",
      configured: true,
      connected,
      username: connected ? session!.username : undefined,
      routines: [],
      ...body,
    });
    if (!connected) response.cookies.delete(SESSION_COOKIE);
    else if (refreshed) {
      response.cookies.set(SESSION_COOKIE, seal(session!, cfg.sessionSecret), cookieOptions(request, SESSION_MAX_AGE));
    }
    return response;
  };
  const expired = () => reply({ error: "Your Hevy connection expired. Connect again." }, false);

  const page = request.nextUrl.searchParams.get("page") ?? "1";

  try {
    // ponytail: two tabs refreshing at once can burn the single-use refresh token and force a
    // reconnect. Add a server-side lock or token store if that shows up in practice.
    if (session.expiresAt - Date.now() < 60_000) {
      const next = await refreshSession(cfg, session);
      if (!next) return expired();
      session = next;
      refreshed = true;
    }

    const response = await fetch(
      `https://api.hevyapp.com/v1/routines?page=${encodeURIComponent(page)}&pageSize=5`,
      {
        headers: { Authorization: `Bearer ${session.access}` },
        redirect: "error",
        signal: AbortSignal.timeout(8000),
      },
    );

    if (response.status === 401) return expired();
    if (!response.ok) {
      return reply({
        error:
          response.status === 429
            ? "Hevy rate limit reached. Try again later."
            : response.status === 403
              ? "This app is not allowed to read routines. Check its scopes in the Hevy Developer Portal."
              : "Hevy could not load routines.",
      });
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

    return reply({ routines });
  } catch {
    return reply({ error: "Could not reach Hevy. Check your connection and retry." });
  }
}
