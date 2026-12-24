import { NextResponse, type NextRequest } from "next/server";
import { STATE_COOKIE, authorizeUrl, config, cookieOptions, newState } from "../oauth";

export async function GET(request: NextRequest) {
  const cfg = config();
  const { origin } = request.nextUrl;
  if (!cfg) return NextResponse.redirect(new URL("/?auth=not_configured", origin));

  const state = newState();
  // The redirect URI must match one registered on the OAuth app exactly.
  const response = NextResponse.redirect(authorizeUrl(cfg, `${origin}/api/hevy/callback`, state));
  response.cookies.set(STATE_COOKIE, state, cookieOptions(request, 600));
  return response;
}
