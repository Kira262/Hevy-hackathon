import { NextResponse } from "next/server";
import { SESSION_COOKIE } from "../oauth";

// Clears our copy of the tokens. The user removes the app's access itself from their Hevy account.
export async function POST() {
  const response = NextResponse.json({ connected: false });
  response.cookies.delete(SESSION_COOKIE);
  return response;
}
