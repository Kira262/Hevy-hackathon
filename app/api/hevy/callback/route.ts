import { NextResponse, type NextRequest } from "next/server";
import { SESSION_COOKIE, STATE_COOKIE, config, cookieOptions, exchangeCode, sameState, seal } from "../oauth";

const SESSION_MAX_AGE = 60 * 60 * 24 * 90; // Hevy does not document refresh token lifetime.

export async function GET(request: NextRequest) {
  const { origin, searchParams } = request.nextUrl;
  const finish = (auth: string) => {
    const response = NextResponse.redirect(new URL(auth ? `/?auth=${auth}` : "/", origin));
    response.cookies.delete(STATE_COOKIE);
    return response;
  };

  const cfg = config();
  if (!cfg) return finish("not_configured");
  if (!sameState(searchParams.get("state"), request.cookies.get(STATE_COOKIE)?.value)) return finish("state");
  const code = searchParams.get("code");
  if (!code) return finish("denied");

  try {
    const session = await exchangeCode(cfg, code);
    if (!session) return finish("failed");
    const response = finish("");
    response.cookies.set(SESSION_COOKIE, seal(session, cfg.sessionSecret), cookieOptions(request, SESSION_MAX_AGE));
    return response;
  } catch {
    return finish("failed");
  }
}
