import { defineConfig } from 'wxt';
import preact from '@preact/preset-vite';

// Curated default blocklist. These origins ship in `host_permissions` so the
// blocker can *redirect* them to the nudge page (redirect needs host access).
// User-added domains use `optional_host_permissions` instead — see lib/blocklist.ts.
const DEFAULT_BLOCK_ORIGINS = [
  '*://*.facebook.com/*',
  '*://*.instagram.com/*',
  '*://*.x.com/*',
  '*://*.twitter.com/*',
  '*://*.tiktok.com/*',
  '*://*.youtube.com/*',
  '*://*.reddit.com/*',
  '*://*.linkedin.com/*',
];

export default defineConfig({
  vite: () => ({ plugins: [preact()] }),
  manifest: {
    name: 'FocusRally',
    description:
      'Focus timer + distraction blocker. Pomodoro sessions, a gentle nudge instead of a hard wall, daily streaks — all local, nothing leaves your browser.',
    // Deliberately minimal. `redirect` (the nudge screen) needs host access to the
    // blocked site, so those origins live in host_permissions below; we never read
    // their content — we only swap the page for a reminder.
    // `idle` powers the opt-in "honest sessions" presence check — it exposes
    // only active/idle/locked, never content or URLs.
    permissions: ['alarms', 'storage', 'declarativeNetRequest', 'idle'],
    host_permissions: DEFAULT_BLOCK_ORIGINS,
    // Requested per-domain at runtime when the user adds a custom site to block.
    optional_host_permissions: ['<all_urls>'],
    web_accessible_resources: [
      {
        // The nudge page is the redirect target, so blocked origins must be able to load it.
        resources: ['nudge.html'],
        matches: ['<all_urls>'],
      },
    ],
    action: { default_title: 'FocusRally' },
    // Full-width settings page; the embedded chrome://extensions modal is cramped.
    options_ui: { open_in_tab: true },
  },
});
