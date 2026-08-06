# Chrome Web Store listing — FocusRally (draft)

> Final product name is still open (working name: FocusRally). Confirm before submission.

## Short description (≤132 chars)

Focus timer + distraction blocker. A gentle nudge instead of a hard wall, daily streaks — all local, nothing leaves your browser.

## Detailed description

**Get into deep work and stay there.**

FocusRally pairs a classic Pomodoro timer with a distraction blocker that turns off
the moment your break begins.

- ⏱️ **Focus timer** — 25/5 by default (configurable), with a long break every 4
  pomodoros. It runs on Chrome alarms, so it keeps perfect time even when the browser
  puts the extension to sleep.
- 🎯 **A nudge, not a wall** — during a session, distracting sites are replaced by a
  calm reminder showing the time left. Truly need in? One click breaks the session and
  lets you through — but that session won't count.
- 🔥 **Streaks & a weekly chart** — every finished session builds your daily streak
  (with 2 freezes a month for the days life gets in the way).
- 🔒 **Privacy-first** — no account, no server, no analytics. FocusRally never records
  the pages you visit. Everything stays on your device.

## Permission justification (for review)

- **alarms** — accurate countdown across service-worker suspension.
- **storage** — save settings and local stats on-device.
- **declarativeNetRequest** — block distracting sites during a focus session.
- **idle** — powers the optional "honest sessions" presence check (off by
  default). Chrome reports only active/idle/locked — never content or URLs —
  used to auto-pause a locked-screen session and withhold streak credit while
  away.
- **host access (curated blocklist + optional per-site)** — required only to redirect a
  blocked site to the local reminder screen. FocusRally never reads page content and
  sends nothing anywhere.

## Privacy policy URL

Host `docs/privacy.html` (e.g. at https://www.attv.uk/focusrally/privacy) and link it here.

## Category

Productivity

## Assets still needed before submission

- 1280×800 (or 640×400) screenshots: popup timer, nudge screen, options/blocklist, weekly chart.
- 440×280 small promo tile.
- Final product-name decision + matching store name.
