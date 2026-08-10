# Shift Bank

A small mobile-first web app for tracking work shifts and the money owed for them.

Upload a photo of the weekly rota, and the app uses Claude's vision to find your
row and pull out your shifts. Review and confirm the times, then they're added to
your personal rota. Tap "Bank it" after each shift to add it to your running
owed total, and "Mark as paid" once you've been paid to log it and reset the
balance.

Everything is stored in the browser (`localStorage`) — there's no login and no
database, since it's built for one person tracking their own shifts on their
phone. Add the page to your phone's home screen for an app-like experience.

## Getting started

```bash
npm install
cp .env.example .env.local   # add your ANTHROPIC_API_KEY
npm run dev
```

Open [http://localhost:3000](http://localhost:3000).

## Configuration

The photo-parsing feature calls the Anthropic API server-side, so it needs an
API key set as an environment variable (never exposed to the browser):

- `ANTHROPIC_API_KEY` — required. Get one at [console.anthropic.com](https://console.anthropic.com).
- `ANTHROPIC_MODEL` — optional, defaults to `claude-sonnet-5`.

When deploying (e.g. to Vercel), set `ANTHROPIC_API_KEY` in the project's
environment variables.

Everything else (name, hourly rate, default closing time used to resolve "cl"
shift labels) is configured from the Settings tab in the app itself.

## How rota photos are read

The rota photo is resized/compressed in the browser, then sent to a server
route (`/api/parse-rota`) which asks Claude to find the row matching the name
set in Settings and return that row's shift cells left-to-right. The app then
maps those cells onto calendar dates starting from a "week starting" date you
pick, parses times like `17:00 - cl` (where "cl" means "till close"), and lets
you review/edit everything before saving — nothing is saved automatically
without a confirmation step, since OCR from a photo can misread a cell.
