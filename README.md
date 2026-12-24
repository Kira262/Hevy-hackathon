# Rep Quest

A cross-platform, watch-sized workout game that turns a Hevy routine into a
one-thumb rep and rest challenge.

## Features

- Circular watch-style interface
- Tap-to-count reps and timed rest
- Streak and score tracking
- Motion-based rep counting for chest exercises
- Read-only Hevy routine import
- Explicit sample mode when no API key is configured

## Running locally

```bash
npm run dev
```

Open <http://localhost:3000>.

## Native watch builds

- Setup and usage: [WATCH-INSTRUCTIONS.md](WATCH-INSTRUCTIONS.md)

## Hevy integration

Rep Quest reads routines through `GET /api/hevy/routines`. It does not send
workout writes to Hevy.

1. Copy `.env.example` to `.env.local`.
2. Add an authorized personal Hevy API key to `HEVY_API_KEY`.
3. Restart `npm run dev`.

Without a key or when the API fails, the app stays in sample mode.
