# FocusRally

A Chrome extension (Manifest V3) that pairs a **Pomodoro timer** with a
**distraction blocker** and a lightweight **streak** — all local, nothing leaves
your browser.

- **Focus timer** — 25/5 by default (configurable), long break every 4 pomodoros.
  Runs on `chrome.alarms`, so it survives the MV3 service-worker going to sleep.
- **Blocker with a nudge, not a wall** — during a session, distracting sites are
  redirected to a local reminder screen showing the time left, with a deliberate
  "break the session and go anyway" escape hatch (that session then doesn't count).
- **Local stats & streak** — a weekly chart and a daily streak, with 2 freezes/month.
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
