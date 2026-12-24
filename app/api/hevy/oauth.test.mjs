import assert from "node:assert/strict";
import { test } from "node:test";
import { authorizeUrl, config, exchangeCode, refreshSession, sameState, seal, unseal } from "./oauth.ts";

const secret = "x".repeat(32);
const cfg = { id: "client", secret: "shh", sessionSecret: secret };
const session = { access: "a", refresh: "r", expiresAt: 123, username: "jane" };

test("session cookie round trips and rejects tampering", () => {
  const sealed = seal(session, secret);
  assert.deepEqual(unseal(sealed, secret), session);
  assert.ok(!sealed.includes("jane"));
  assert.equal(unseal(sealed, "y".repeat(32)), null);
  assert.equal(unseal(sealed.slice(0, -2) + "AA", secret), null);
  assert.equal(unseal("garbage", secret), null);
  assert.equal(unseal(undefined, secret), null);
});

test("config needs all three values and a long session secret", () => {
  assert.equal(config({}), null);
  assert.equal(config({ HEVY_CLIENT_ID: "a", HEVY_CLIENT_SECRET: "b", SESSION_SECRET: "short" }), null);
  assert.ok(config({ HEVY_CLIENT_ID: "a", HEVY_CLIENT_SECRET: "b", SESSION_SECRET: secret }));
});

test("state comparison", () => {
  assert.ok(sameState("abc", "abc"));
  assert.ok(!sameState("abc", "abd"));
  assert.ok(!sameState("abc", "abcd"));
  assert.ok(!sameState(null, undefined));
});

test("authorize URL carries client, redirect and state, and no secret", () => {
  const url = new URL(authorizeUrl(cfg, "http://localhost:3000/api/hevy/callback", "s1"));
  assert.equal(url.origin + url.pathname, "https://hevy.com/oauth/authorize");
  assert.deepEqual(Object.fromEntries(url.searchParams), {
    client_id: "client",
    redirect_uri: "http://localhost:3000/api/hevy/callback",
    state: "s1",
  });
});

test("token requests: success, rejected grant, temporary failure", async () => {
  let sent;
  const ok = async (url, init) => {
    sent = { url, body: Object.fromEntries(init.body) };
    return Response.json({ access_token: "a2", refresh_token: "r2", expires_in: 3600, username: "jane" });
  };
  const fresh = await exchangeCode(cfg, "code1", ok);
  assert.equal(sent.url, "https://hevy.com/api/token");
  assert.deepEqual(sent.body, { grant_type: "authorization_code", code: "code1", client_id: "client", client_secret: "shh" });
  assert.equal(fresh.access, "a2");
  assert.ok(fresh.expiresAt > Date.now() + 3_500_000);

  // Refresh responses carry no username: keep the one we had.
  const noName = async () => Response.json({ access_token: "a3", refresh_token: "r3", expires_in: 3600 });
  assert.equal((await refreshSession(cfg, session, noName)).username, "jane");

  assert.equal(await refreshSession(cfg, session, async () => new Response("", { status: 401 })), null);
  await assert.rejects(refreshSession(cfg, session, async () => new Response("", { status: 503 })));
});
