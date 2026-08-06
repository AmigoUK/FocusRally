import { describe, expect, it } from 'vitest';
import {
  buildBlockingRules,
  DEFAULT_BLOCKLIST,
  migrateBlocklist,
  normalizeDomain,
  PATH_PRESETS,
  toMatchPattern,
} from '../lib/blocklist';

describe('normalizeDomain', () => {
  it('strips scheme, path, query, www and port', () => {
    expect(normalizeDomain('https://www.Reddit.com/r/all?x=1')).toBe('reddit.com');
    expect(normalizeDomain('facebook.com')).toBe('facebook.com');
    expect(normalizeDomain('  news.ycombinator.com  ')).toBe('news.ycombinator.com');
    expect(normalizeDomain('http://example.com:8080/path')).toBe('example.com');
    expect(normalizeDomain('user@host.example.com')).toBe('host.example.com');
  });

  it('rejects non-domains', () => {
    expect(normalizeDomain('')).toBeNull();
    expect(normalizeDomain('localhost')).toBeNull(); // no dot
    expect(normalizeDomain('has space.com')).toBeNull();
    expect(normalizeDomain('.leading.com')).toBeNull();
    expect(normalizeDomain('double..dot.com')).toBeNull();
  });
});

describe('toMatchPattern', () => {
  it('covers subdomains and apex', () => {
    expect(toMatchPattern('reddit.com')).toBe('*://*.reddit.com/*');
  });
});

describe('buildBlockingRules', () => {
  const NUDGE = 'chrome-extension://abc/nudge.html';

  it('emits a redirect rule preserving the original URL when host access is granted', () => {
    const [rule] = buildBlockingRules([{ domain: 'facebook.com', canRedirect: true }], NUDGE);
    expect(rule.id).toBe(1);
    expect(rule.action.type).toBe('redirect');
    expect(rule.action.redirect?.regexSubstitution).toBe(`${NUDGE}?target=\\1`);
    expect(rule.condition.regexFilter).toContain('facebook\\.com');
    expect(rule.condition.resourceTypes).toEqual(['main_frame']);
  });

  it('falls back to a block rule without host access', () => {
    const [rule] = buildBlockingRules([{ domain: 'reddit.com', canRedirect: false }], NUDGE, 5);
    expect(rule.id).toBe(5);
    expect(rule.action.type).toBe('block');
    expect(rule.condition.requestDomains).toEqual(['reddit.com']);
  });

  it('falls back to an extensionPath redirect when preserveTarget is false', () => {
    const [rule] = buildBlockingRules(
      [{ domain: 'facebook.com', canRedirect: true }],
      NUDGE,
      1,
      false,
    );
    expect(rule.action.type).toBe('redirect');
    expect(rule.action.redirect?.extensionPath).toBe('/nudge.html');
    expect(rule.action.redirect?.regexSubstitution).toBeUndefined();
    expect(rule.condition.regexFilter).toContain('facebook\\.com');
  });

  it('assigns sequential ids from startId', () => {
    const rules = buildBlockingRules(
      [
        { domain: 'a.com', canRedirect: true },
        { domain: 'b.com', canRedirect: false },
        { domain: 'c.com', canRedirect: true },
      ],
      NUDGE,
      10,
    );
    expect(rules.map((r) => r.id)).toEqual([10, 11, 12]);
  });

  it('punches allow holes with higher priority than the block', () => {
    const rules = buildBlockingRules(
      [{ domain: 'youtube.com', canRedirect: true, allowPaths: ['/watch'] }],
      NUDGE,
    );
    expect(rules).toHaveLength(2);
    const [block, allow] = rules;
    expect(block.action.type).toBe('redirect');
    expect(block.priority).toBe(1);
    expect(allow.action.type).toBe('allow');
    expect(allow.priority).toBe(2);
    const re = new RegExp(allow.condition.regexFilter!);
    expect(re.test('https://www.youtube.com/watch?v=abc')).toBe(true);
    expect(re.test('https://www.youtube.com/watch/extra')).toBe(true);
    expect(re.test('https://www.youtube.com/shorts/xyz')).toBe(false);
    expect(re.test('https://www.youtube.com/watchparty')).toBe(false);
  });

  it('blocks only the listed path prefixes when blockPaths is set', () => {
    const [rule] = buildBlockingRules(
      [{ domain: 'x.com', canRedirect: true, blockPaths: ['/home'] }],
      NUDGE,
    );
    const re = new RegExp(rule.condition.regexFilter!);
    expect(rule.action.type).toBe('redirect');
    expect(re.test('https://x.com/home')).toBe(true);
    expect(re.test('https://x.com/home?f=1')).toBe(true);
    expect(re.test('https://x.com/some_profile')).toBe(false);
  });

  it('a "/" block path matches the homepage only', () => {
    const [rule] = buildBlockingRules(
      [{ domain: 'youtube.com', canRedirect: true, blockPaths: ['/'] }],
      NUDGE,
    );
    const re = new RegExp(rule.condition.regexFilter!);
    expect(re.test('https://www.youtube.com/')).toBe(true);
    expect(re.test('https://www.youtube.com/?app=desktop')).toBe(true);
    expect(re.test('https://www.youtube.com/watch?v=abc')).toBe(false);
  });

  it('path-scoped blocks work without host access via a regex block rule', () => {
    const [rule] = buildBlockingRules(
      [{ domain: 'example.com', canRedirect: false, blockPaths: ['/feed'] }],
      NUDGE,
    );
    expect(rule.action.type).toBe('block');
    expect(rule.condition.requestDomains).toBeUndefined();
    const re = new RegExp(rule.condition.regexFilter!);
    expect(re.test('https://example.com/feed')).toBe(true);
    expect(re.test('https://example.com/other')).toBe(false);
  });

  it('keeps ids sequential across multi-rule entries', () => {
    const rules = buildBlockingRules(
      [
        { domain: 'youtube.com', canRedirect: true, blockPaths: ['/', '/shorts'], allowPaths: ['/watch'] },
        { domain: 'b.com', canRedirect: false },
      ],
      NUDGE,
      10,
    );
    expect(rules.map((r) => r.id)).toEqual([10, 11, 12, 13]);
  });

  it("the redirect regex matches the domain's URLs and captures the whole URL", () => {
    const [rule] = buildBlockingRules([{ domain: 'facebook.com', canRedirect: true }], NUDGE);
    const re = new RegExp(rule.condition.regexFilter!);
    const url = 'https://www.facebook.com/feed?ref=1';
    const m = re.exec(url);
    expect(m).not.toBeNull();
    expect(m![1]).toBe(url); // group 1 = full URL, used by regexSubstitution \1
    expect(re.test('https://notfacebook.com.evil.com/')).toBe(false);
  });
});

describe('migrateBlocklist', () => {
  it('lifts the legacy string[] shape into entries', () => {
    expect(migrateBlocklist(['facebook.com', 'reddit.com'])).toEqual([
      { domain: 'facebook.com' },
      { domain: 'reddit.com' },
    ]);
  });

  it('passes through entries, keeping only valid path lists', () => {
    const out = migrateBlocklist([
      { domain: 'youtube.com', allowPaths: ['/watch'], blockPaths: [] },
      { domain: 'x.com', blockPaths: ['/home', 42, 'no-slash'] },
    ]);
    expect(out).toEqual([
      { domain: 'youtube.com', allowPaths: ['/watch'] },
      { domain: 'x.com', blockPaths: ['/home'] },
    ]);
  });

  it('drops garbage items and falls back to defaults for non-arrays', () => {
    expect(migrateBlocklist([null, 42, {}, { domain: 'a.com' }])).toEqual([
      { domain: 'a.com' },
    ]);
    expect(migrateBlocklist(undefined)).toEqual(
      DEFAULT_BLOCKLIST.map((domain) => ({ domain })),
    );
  });
});

describe('DEFAULT_BLOCKLIST', () => {
  it('contains the core social domains', () => {
    for (const d of ['facebook.com', 'instagram.com', 'youtube.com', 'reddit.com']) {
      expect(DEFAULT_BLOCKLIST).toContain(d);
    }
  });
});

describe('PATH_PRESETS', () => {
  it('targets curated domains only and uses well-formed paths', () => {
    for (const preset of PATH_PRESETS) {
      expect(DEFAULT_BLOCKLIST).toContain(preset.domain);
      for (const p of [...(preset.blockPaths ?? []), ...(preset.allowPaths ?? [])]) {
        expect(p.startsWith('/')).toBe(true);
      }
      expect((preset.blockPaths ?? []).length + (preset.allowPaths ?? []).length).toBeGreaterThan(0);
    }
  });

  it('survives a migrateBlocklist round-trip unchanged', () => {
    const entries = PATH_PRESETS.map(({ domain, blockPaths, allowPaths }) => ({
      domain,
      ...(blockPaths ? { blockPaths } : {}),
      ...(allowPaths ? { allowPaths } : {}),
    }));
    expect(migrateBlocklist(entries)).toEqual(entries);
  });
});
