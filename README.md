# FocusRally

A Chrome extension (Manifest V3) that pairs a **Pomodoro timer** with a
**distraction blocker** and a lightweight **streak** — all local, nothing leaves
your browser.

- **Focus timer** — 25/5 by default (configurable), long break every 4 pomodoros.
  Runs on `chrome.alarms`, so it survives the MV3 service-worker going to sleep.
- **Blocker with a nudge, not a wall** — during a session, distracting sites are
  redirected to a local reminder screen showing the time left, with a deliberate
  "break the session and go anyway" escape hatch (that session then doesn't count).
- **Intention capture** — one tap on the nudge screen names the impulse (boredom /
  stuck / anxious / habit / info) and parks the temptation for your break, where
  most urges quietly expire. An optional, self-configured delay makes the escape
  hatch cost something — escalating with every escape that day.
- **Path scalpel** — block distraction surfaces instead of whole sites: one-click
  presets keep YouTube's `/watch` or a specific subreddit reachable while the
  feeds stay blocked. Pure declarativeNetRequest; no content reading.
- **Local stats & streak** — a weekly chart, a daily streak with a visible
  2-freezes/month budget and a fresh-start nudge after a lapse, plus an opt-in
  "honest sessions" presence check (`idle` permission) so a timer running in an
  empty room doesn't count.
- **"My week in focus" card** — a shareable 1080×1080 PNG summary rendered
  entirely on-device; sharing it is your choice and your channel.
- **Privacy-first** — no backend, no telemetry. See [PRIVACY.md](./PRIVACY.md).

> Phase 1 (solo MVP). Team leagues, challenges and sync are separate later phases.

## Stack

WXT + Preact + TypeScript, plain CSS. Unit tests with Vitest.

## Develop

```bash
npm install
npm run dev        # WXT dev server (loads an unpacked build with HMR)
npm run test       # Vitest unit tests
npm run compile    # tsc --noEmit type check
npm run build      # production build → .output/chrome-mv3
npm run zip        # package for the Chrome Web Store
```

Load the unpacked build from `.output/chrome-mv3` via `chrome://extensions`
(Developer mode → Load unpacked).

---

dev@attv.uk · Project &amp; Development: Tomasz 'Amigo' Lewandowski · www.attv.uk
