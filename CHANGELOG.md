# Changelog

All notable changes to **FocusRally** are documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/),
and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [Unreleased]

## [0.1.0] — 2026-08-06

### Added
- Phase 1 (solo MVP) scaffold: Pomodoro timer, distraction blocker with nudge
  screen, local stats and daily streak. Nothing leaves the browser.
- Intention capture on the nudge screen: name the impulse with one tap
  (boredom / stuck / anxious / habit / info) and park the temptation for the
  break instead of breaking the session. Parked temptations show up in the
  popup during breaks and expire after a day. All local.
- Daily escape counter: "break & go anyway" now shows which escape of the day
  this would be, and an optional, self-configured delay (off by default) makes
  the hatch wait — escalating gently with every escape that day.
- Streak resilience: the monthly freeze budget is now visible in the popup, and
  a lapsed streak greets you with a fresh start instead of a cold zero.
- Honest sessions (opt-in, off by default): with the new `idle` permission, a
  locked screen auto-pauses the focus timer and a pomodoro is recorded as
  counted only when active presence covered at least half the session. The bar
  is deliberately generous — idleness is not proof of absence.
- Path scalpel: blocklist entries can now target path prefixes instead of whole
  domains — allow rules punch holes (YouTube minus /watch), block rules can hit
  only the algorithmic surfaces (x.com/home). Curated one-click presets for
  YouTube, X/Twitter, Reddit and LinkedIn in options; still no content reading,
  no new permissions.
- "My week in focus": a shareable 1080×1080 summary card (week chart, streak,
  totals, milestone flourishes) rendered entirely on-device onto a canvas and
  downloaded as PNG on demand. No network call is ever made — sharing it is the
  user's choice and channel.

### Fixed
- Presence honesty after auto-started phases: completePhase/catchUp now check
  the real idle state, the presence bar is judged against the phase's frozen
  planned length, and an uncounted session shows a visible note in the popup.
- Parking a temptation cancels a pending escape countdown; a stale nudge tab
  can no longer tally an escape or kill a queued break after the phase ended.
- Settings synced to a device running an older version keep a legacy string[]
  blocklist; toggling a path preset mid-session rebuilds blocking rules
  immediately; a month rollover no longer resurrects a lapsed streak.
- Polish plural forms on the weekly card; documentation of the `idle`
  permission and locally-stored parked URLs in the privacy policy and store
  listing; the path-scalpel hint documents the SPA navigation limitation.

## [0.0.1] — 2026-07-28

### Added
- Initial project scaffold: WXT + Preact + TypeScript, mirroring the UsrHelper
  conventions (shared `ui.css`, typed message layer, storage-area discipline,
  credit footer, version badge).

[Unreleased]: https://github.com/AmigoUK/FocusRally/compare/v0.1.0...HEAD
[0.1.0]: https://github.com/AmigoUK/FocusRally/compare/v0.0.1...v0.1.0
[0.0.1]: https://github.com/AmigoUK/FocusRally/releases/tag/v0.0.1
