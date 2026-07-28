/**
 * Version badge shown next to the app name, so a user reporting an issue can name
 * the build they are on without digging through chrome://extensions. Selectable as
 * one unit to make it easy to copy.
 */
export function AppVersion() {
  const version = chrome.runtime.getManifest().version;
  return <span class="app-version">v{version}</span>;
}
