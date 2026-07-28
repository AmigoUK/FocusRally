import { describe, expect, it } from 'vitest';
import {
  buildBlockingRules,
  DEFAULT_BLOCKLIST,
  normalizeDomain,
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

describe('DEFAULT_BLOCKLIST', () => {
  it('contains the core social domains', () => {
    for (const d of ['facebook.com', 'instagram.com', 'youtube.com', 'reddit.com']) {
      expect(DEFAULT_BLOCKLIST).toContain(d);
    }
  });
});
