import { createCipheriv, createDecipheriv, createHash, randomBytes, timingSafeEqual } from "node:crypto";

// Endpoints and token shapes come from other entrants' notes on
// https://developers.hevy.com/authentication, not from the guide itself. Check them there.
// Hevy takes no scope parameter: scopes are set on the OAuth app in the Developer Portal.
const AUTHORIZE_URL = "https://hevy.com/oauth/authorize";
const TOKEN_URL = "https://hevy.com/api/token";

export const SESSION_COOKIE = "rq_session";
export const STATE_COOKIE = "rq_state";

export type Session = { access: string; refresh: string; expiresAt: number; username: string };
export type Config = { id: string; secret: string; sessionSecret: string };

export function config(env = process.env): Config | null {
  const { HEVY_CLIENT_ID: id, HEVY_CLIENT_SECRET: secret, SESSION_SECRET: sessionSecret } = env;
  return id && secret && sessionSecret && sessionSecret.length >= 32 ? { id, secret, sessionSecret } : null;
}

export function cookieOptions(request: Request, maxAge: number) {
  const secure =
    new URL(request.url).protocol === "https:" || request.headers.get("x-forwarded-proto") === "https";
  return { httpOnly: true, sameSite: "lax" as const, secure, path: "/", maxAge };
}

export const newState = () => randomBytes(24).toString("base64url");

export function sameState(a: string | null | undefined, b: string | null | undefined) {
  if (!a || !b) return false;
  const x = Buffer.from(a);
  const y = Buffer.from(b);
  return x.length === y.length && timingSafeEqual(x, y);
}

export function authorizeUrl(cfg: Config, redirectUri: string, state: string) {
  return `${AUTHORIZE_URL}?${new URLSearchParams({ client_id: cfg.id, redirect_uri: redirectUri, state })}`;
}

const key = (secret: string) => createHash("sha256").update(secret).digest();

// ponytail: both tokens live in one cookie (4 KB browser limit). Move to a server store if Hevy's
// tokens ever outgrow it.
export function seal(session: Session, secret: string) {
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", key(secret), iv);
  const body = Buffer.concat([cipher.update(JSON.stringify(session), "utf8"), cipher.final()]);
  return Buffer.concat([iv, cipher.getAuthTag(), body]).toString("base64url");
}

export function unseal(value: string | undefined, secret: string): Session | null {
  if (!value) return null;
  try {
    const raw = Buffer.from(value, "base64url");
    const decipher = createDecipheriv("aes-256-gcm", key(secret), raw.subarray(0, 12));
    decipher.setAuthTag(raw.subarray(12, 28));
    const text = Buffer.concat([decipher.update(raw.subarray(28)), decipher.final()]).toString("utf8");
    const s = JSON.parse(text);
    return typeof s.access === "string" && typeof s.refresh === "string" && typeof s.expiresAt === "number"
      ? s
      : null;
  } catch {
    return null;
  }
}

// Returns null when Hevy rejects the code or refresh token (the user must connect again).
// Throws on anything temporary (network, 429, 5xx) so callers keep the session.
async function requestTokens(
  cfg: Config,
  grant: Record<string, string>,
  username: string,
  request: typeof fetch,
): Promise<Session | null> {
  const response = await request(TOKEN_URL, {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded", Accept: "application/json" },
    body: new URLSearchParams({ ...grant, client_id: cfg.id, client_secret: cfg.secret }),
    redirect: "error",
    signal: AbortSignal.timeout(8000),
  });
  if (response.status === 400 || response.status === 401) return null;
  if (!response.ok) throw new Error(`Hevy token endpoint returned ${response.status}`);
  const data = await response.json();
  if (typeof data?.access_token !== "string" || typeof data?.refresh_token !== "string") {
    throw new Error("Hevy token response is missing fields");
  }
  return {
    access: data.access_token,
    refresh: data.refresh_token,
    expiresAt: Date.now() + (typeof data.expires_in === "number" ? data.expires_in : 3600) * 1000,
    username: typeof data.username === "string" ? data.username : username,
  };
}

export const exchangeCode = (cfg: Config, code: string, request = fetch) =>
  requestTokens(cfg, { grant_type: "authorization_code", code }, "", request);

// Hevy refresh tokens are single use: always store the returned session.
export const refreshSession = (cfg: Config, session: Session, request = fetch) =>
  requestTokens(cfg, { grant_type: "refresh_token", refresh_token: session.refresh }, session.username, request);
