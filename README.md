# Rep Quest

A cross-platform, watch-sized workout game that turns a Hevy routine into a
one-thumb rep and rest challenge.

## Features

- Circular watch-style interface
- Tap-to-count reps and timed rest
- Streak and score tracking
- Motion-based rep counting for chest exercises
- Read-only Hevy routine import
- Connect with Hevy sign-in, sample mode until you do

## Running locally

```bash
npm run dev
```

Open <http://localhost:3000>.

## Native watch builds

- Setup and usage: [WATCH-INSTRUCTIONS.md](WATCH-INSTRUCTIONS.md)

## Hevy integration

Rep Quest signs people in with Hevy OAuth and reads their routines through
`GET /api/hevy/routines`. It does not send workout writes to Hevy.

1. Create an OAuth app in the [Hevy Developer Portal](https://developers.hevy.com/apps)
   with the routine read scope.
2. Register `http://localhost:3000/api/hevy/callback` as a redirect URI. Add
   `https://YOUR-DOMAIN/api/hevy/callback` for a deployment.
3. Copy `.env.example` to `.env.local` and fill in the client ID, client secret
   and a session secret.
4. Restart `npm run dev` and choose **Connect Hevy**.

Tokens are kept in an encrypted, HTTP-only cookie in the visitor's browser. The
server stores nothing. **Disconnect** deletes the cookie.

Until someone connects, or when the API fails, the app stays in sample mode.

Check the sign-in helpers with:

```bash
node --test app/api/hevy/oauth.test.mjs
```
