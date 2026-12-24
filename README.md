# Rep Quest

A cross-platform, watch-sized workout game that turns a Hevy routine into a
one-thumb rep and rest challenge.

## Features

- Circular watch-style interface
- Tap-to-count reps and timed rest
- Streak and score tracking
- Motion-based rep counting for chest exercises
- Read-only Hevy routine import
- Optional live heart rate: rest ends when your heart has recovered
- Connect with Hevy sign-in, sample mode until you do

## Running locally

```bash
npm run dev
```

Open <http://localhost:3000>.

## Live heart rate

Heart rate is optional. Pick a source on the start screen:

- **Demo** simulates a heart that climbs during a set and settles during rest.
  Use it to try the feature without any device.
- **Bluetooth strap** reads a standard Bluetooth heart rate monitor, such as a
  chest strap, through Web Bluetooth. That works in Chrome and Edge on a
  computer or Android phone. It does not work in Safari, Firefox or any
  browser on an iPhone. An Apple Watch does not broadcast as a strap by itself.
- **Pulsoid** reads the heart rate that the Pulsoid app relays from an Apple
  Watch or Wear OS watch. Paste a token from <https://pulsoid.net/ui/keys>.
  Pulsoid's docs say issuing a token needs their BRO plan or its trial.

With a live reading, rest ends once your heart rate has come halfway back down
from the set's peak (at least 5 seconds, at most 60) and you earn a recovery
bonus. If the set raised your heart rate by less than 10 bpm, or the reading
goes stale, rest falls back to the plain 20-second timer. The numbers live in
`app/hr/recovery.ts` and are game tuning, not medical guidance.

Heart rate goes from the device, or from Pulsoid, straight to your browser. It
is never sent to the Rep Quest server, and the Pulsoid token is kept in memory
only until you change source or close the page.

Not yet tested on real hardware: the Bluetooth and Pulsoid sources have only
run against fakes in `app/hr/hr.test.mjs`.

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

Check the sign-in helpers and the heart-rate logic with:

```bash
node --test app/api/hevy/oauth.test.mjs app/hr/hr.test.mjs
```
