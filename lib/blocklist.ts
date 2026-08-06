/**
 * Blocklist helpers and the declarativeNetRequest rule builder.
 *
 * Two kinds of rule (see the redirect/host-permission decision in the plan):
 *  - `redirect` to the nudge page — needs host access to the site, so it is only
 *    emitted for domains we hold a host permission for. The original URL is
 *    preserved via a regex capture so the nudge's "go anyway" button can return to it.
 *  - `block` — no host access needed; Chrome shows its native block page. Used as the
 *    fallback for custom domains the user hasn't granted host access to.
 */

import type { BlockEntry } from './types';

/** Curated default blocklist (bare hostnames). Mirrors wxt.config host_permissions. */
export const DEFAULT_BLOCKLIST: string[] = [
  'facebook.com',
  'instagram.com',
  'x.com',
  'twitter.com',
  'tiktok.com',
  'youtube.com',
  'reddit.com',
  'linkedin.com',
];

/** A curated "scalpel" preset: block the distraction surfaces, let work through. */
export interface PathPreset {
  /** i18n key suffix (preset.<id>) describing the effect */
  id: string;
  domain: string;
  blockPaths?: string[];
  allowPaths?: string[];
}

/**
 * Sensible per-domain path surgery users can toggle in options instead of
 * writing patterns by hand. Kept small; URL structures age, so every preset
 * must earn its maintenance cost.
 */
export const PATH_PRESETS: PathPreset[] = [
  // Whole domain blocked, but videos and search pass — tutorials keep working.
  { id: 'youtube-work', domain: 'youtube.com', allowPaths: ['/watch', '/results'] },
  // Only the algorithmic surfaces are blocked; profiles stay reachable.
  { id: 'x-home', domain: 'x.com', blockPaths: ['/home', '/explore'] },
  { id: 'twitter-home', domain: 'twitter.com', blockPaths: ['/home', '/explore'] },
  { id: 'reddit-frontpage', domain: 'reddit.com', blockPaths: ['/', '/r/all', '/r/popular'] },
  { id: 'linkedin-feed', domain: 'linkedin.com', blockPaths: ['/feed'] },
];

function cleanPaths(paths: unknown): string[] | undefined {
  if (!Array.isArray(paths)) return undefined;
  const out = paths.filter((p): p is string => typeof p === 'string' && p.startsWith('/'));
  return out.length ? out : undefined;
}

/**
 * Normalise a stored blocklist into BlockEntry[]. Accepts the legacy string[]
 * shape (pre-path-rules installs) and drops anything unrecognisable.
 */
export function migrateBlocklist(raw: unknown): BlockEntry[] {
  if (!Array.isArray(raw)) return DEFAULT_BLOCKLIST.map((domain) => ({ domain }));
  const out: BlockEntry[] = [];
  for (const item of raw) {
    if (typeof item === 'string') {
      out.push({ domain: item });
    } else if (item && typeof item === 'object' && typeof (item as BlockEntry).domain === 'string') {
      const e = item as BlockEntry;
      const blockPaths = cleanPaths(e.blockPaths);
      const allowPaths = cleanPaths(e.allowPaths);
      out.push({
        domain: e.domain,
        ...(blockPaths ? { blockPaths } : {}),
        ...(allowPaths ? { allowPaths } : {}),
      });
    }
  }
  return out;
}

/**
 * Normalise arbitrary user input into a bare hostname, or null if it can't be one.
 * Strips scheme, path, `www.`, port, whitespace; lowercases; requires a dotted host.
 */
export function normalizeDomain(input: string): string | null {
  let s = input.trim().toLowerCase();
  if (!s) return null;
  s = s.replace(/^[a-z]+:\/\//, ''); // scheme
  s = s.split('/')[0]; // path
  s = s.split('?')[0].split('#')[0];
  s = s.split('@').pop() as string; // strip any userinfo
  s = s.split(':')[0]; // port
  if (s.startsWith('www.')) s = s.slice(4);
  if (!/^[a-z0-9.-]+$/.test(s)) return null;
  if (!s.includes('.')) return null; // must be a real domain, not a bare word
  if (s.startsWith('.') || s.endsWith('.') || s.includes('..')) return null;
  return s;
}

/** Match pattern for a permission request / host_permissions entry (covers subdomains + apex). */
export function toMatchPattern(domain: string): string {
  return `*://*.${domain}/*`;
}

/** Regex-escape a hostname for use inside a regexFilter. */
function escapeForRegex(domain: string): string {
  return domain.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

export interface RuleInput {
  domain: string;
  /** true if we hold host access → emit a redirect-to-nudge rule; else a block rule */
  canRedirect: boolean;
  /** block only these path prefixes; the rest of the domain stays reachable */
  blockPaths?: string[];
  /** path prefixes kept reachable via higher-priority allow rules */
  allowPaths?: string[];
}

/**
 * Regex for the domain's main-frame URLs, optionally scoped to a path prefix
 * ('/watch' matches /watch, /watch?v=… and /watch/…; '/' matches only the
 * homepage). Group 1 captures the whole URL for the redirect's `\1`.
 */
function urlRegex(domain: string, pathPrefix?: string): string {
  const host = `https?://([a-z0-9-]+\\.)*${escapeForRegex(domain)}(:\\d+)?`;
  if (pathPrefix == null) return `^(${host}(/.*)?)$`;
  return `^(${host}${escapeForRegex(pathPrefix)}([/?#].*)?)$`;
}

/** Extension path portion of a full nudge URL, e.g. '/nudge.html'. */
function extensionPathOf(nudgeUrl: string): string {
  try {
    return new URL(nudgeUrl).pathname;
  } catch {
    return '/nudge.html';
  }
}

/**
 * Build dynamic DNR rules for a session. `nudgeUrl` is the full extension URL of
 * nudge.html (e.g. chrome-extension://<id>/nudge.html). `startId` is the first rule id.
 *
 * `preserveTarget` (default true) redirects via `regexSubstitution` so the original URL
 * rides along as `?target=…` for the nudge's "go anyway" button. Chrome may reject a
 * regexSubstitution that yields a chrome-extension URL, so background.ts retries with
 * `preserveTarget=false`, which uses the documented, always-supported `extensionPath`
 * redirect (blocking + nudge still work, only the exact-URL return is dropped).
 */
export function buildBlockingRules(
  inputs: RuleInput[],
  nudgeUrl: string,
  startId = 1,
  preserveTarget = true,
): chrome.declarativeNetRequest.Rule[] {
  const extensionPath = extensionPathOf(nudgeUrl);
  const rules: chrome.declarativeNetRequest.Rule[] = [];
  let id = startId;

  const redirect: chrome.declarativeNetRequest.Redirect = preserveTarget
    ? { regexSubstitution: `${nudgeUrl}?target=\\1` }
    : { extensionPath };

  for (const input of inputs) {
    // With blockPaths, only those surfaces are blocked; otherwise the whole domain.
    const paths: (string | undefined)[] = input.blockPaths?.length
      ? input.blockPaths
      : [undefined];

    for (const path of paths) {
      if (input.canRedirect) {
        rules.push({
          id: id++,
          priority: 1,
          action: { type: 'redirect' as const, redirect },
          condition: {
            regexFilter: urlRegex(input.domain, path),
            resourceTypes: ['main_frame' as const],
          },
        });
      } else if (path != null) {
        // Path-scoped block needs a regex; block actions need no host access.
        rules.push({
          id: id++,
          priority: 1,
          action: { type: 'block' as const },
          condition: {
            regexFilter: urlRegex(input.domain, path),
            resourceTypes: ['main_frame' as const],
          },
        });
      } else {
        rules.push({
          id: id++,
          priority: 1,
          action: { type: 'block' as const },
          condition: {
            // requestDomains matches the domain and all its subdomains.
            requestDomains: [input.domain],
            resourceTypes: ['main_frame' as const],
          },
        });
      }
    }

    // Allow rules outrank the block/redirect above, punching path-shaped holes.
    for (const allow of input.allowPaths ?? []) {
      rules.push({
        id: id++,
        priority: 2,
        action: { type: 'allow' as const },
        condition: {
          regexFilter: urlRegex(input.domain, allow),
          resourceTypes: ['main_frame' as const],
        },
      });
    }
  }

  return rules;
}
