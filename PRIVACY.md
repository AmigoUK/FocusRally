# FocusRally — Privacy Policy

_Last updated: 2026-07-28_

**FocusRally does not collect, transmit, or sell any of your data. Nothing leaves your browser.**

## What FocusRally stores

Everything FocusRally needs lives in your browser's local extension storage
(`chrome.storage`):

- **Settings** — your Pomodoro lengths and your blocklist (the sites you chose to
  block during a focus session).
- **Session history & streak** — a local count of completed focus sessions per day,
  used to draw your weekly chart and daily streak.
- **Current timer state** — ephemeral, cleared when the timer ends.
- **Parked temptations & escape tally** — if you tap a reason button on the
  reminder screen, that one blocked address is kept locally for up to 24 hours,
  purely so your break can show it back to you, together with a same-day count of
  "break & go anyway" clicks. Both stay on your device and are never transmitted.

## What FocusRally never does

- It **never records the pages you visit**. When you open a blocked site during a
  session, FocusRally redirects that tab to a local reminder screen — it does not
  read, log, or transmit the site's address or content. (The one exception is
  explicit: if *you* park a temptation, that single address is stored locally for
  your break, as described above.)
- It **never sends anything to a server.** There is no backend, no analytics, no
  telemetry in this version.
- It **never shares data with your employer or anyone else.**

## Permissions, and why

- `alarms` — to keep the timer running accurately even when the browser suspends
  the extension.
- `storage` — to save your settings and local stats (above).
- `declarativeNetRequest` — to block distracting sites during a session. Chrome
  applies these rules itself; FocusRally never inspects the requests.
- `idle` — powers the optional "honest sessions" presence check (off by default).
  Chrome reports only whether you are active, idle, or your screen is locked —
  never content or URLs. It auto-pauses a focus session when the machine locks
  and withholds streak credit while you're away.
- **Host access to the sites you block** — required only to replace a blocked site
  with the reminder screen. FocusRally requests access to your curated blocklist,
  and asks per-site when you add a custom domain. It never uses this access to read
  page content.

## Contact

Questions? Email [dev@attv.uk](mailto:dev@attv.uk).
