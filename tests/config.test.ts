/**
 * Config file validation — vercel.json, robots.txt, package.json.
 * These cover infrastructure issues discovered during this session.
 */
import { readFileSync, existsSync } from 'fs';
import { resolve } from 'path';
import { describe, it, expect } from 'vitest';
import { WEB3FORMS_URL } from '@lib/contact';

const root = resolve(__dirname, '..');

function readJSON(rel: string) {
  return JSON.parse(readFileSync(resolve(root, rel), 'utf8'));
}

// Split a CSP header into { directive: [sources] } so assertions target one
// directive instead of matching anywhere in the policy string.
function parseCsp(header: string): Record<string, string[]> {
  return Object.fromEntries(
    header
      .split(';')
      .map((d) => d.trim().split(/\s+/))
      .filter(([name]) => name)
      .map(([name, ...sources]) => [name, sources]),
  );
}

function readText(rel: string) {
  return readFileSync(resolve(root, rel), 'utf8');
}

// ---------------------------------------------------------------------------
// package.json
// ---------------------------------------------------------------------------
describe('package.json', () => {
  const pkg = readJSON('package.json');

  it('has astro check script', () => {
    expect(pkg.scripts.check).toBe('astro check');
  });

  it('has test script', () => {
    expect(pkg.scripts.test).toBeDefined();
  });

  it('does not depend on resend (removed as unused)', () => {
    expect(pkg.dependencies?.resend).toBeUndefined();
  });

  it('does not depend on @astrojs/node (removed as unused)', () => {
    expect(pkg.dependencies?.['@astrojs/node']).toBeUndefined();
  });

  it('uses astro v6+', () => {
    const ver = pkg.dependencies?.astro ?? '';
    expect(parseInt(ver.replace(/[^0-9]/, ''), 10)).toBeGreaterThanOrEqual(6);
  });

  it('uses @astrojs/vercel v10+', () => {
    const ver = pkg.dependencies?.['@astrojs/vercel'] ?? '';
    expect(parseInt(ver.replace(/[^0-9]/, ''), 10)).toBeGreaterThanOrEqual(10);
  });

  it('uses tailwindcss v4+', () => {
    const ver = pkg.devDependencies?.tailwindcss ?? '';
    expect(parseInt(ver.replace(/[^0-9]/, ''), 10)).toBeGreaterThanOrEqual(4);
  });

  it('has a typescript version declared', () => {
    const ver = pkg.devDependencies?.typescript ?? pkg.dependencies?.typescript ?? '';
    expect(ver).toMatch(/^\^?\d+\./);
  });
});

// ---------------------------------------------------------------------------
// vercel.json
// ---------------------------------------------------------------------------
describe('vercel.json', () => {
  it('exists', () => {
    expect(existsSync(resolve(root, 'vercel.json'))).toBe(true);
  });

  const cfg = readJSON('vercel.json');
  const headerEntries: { key: string; value: string }[] = cfg.headers?.[0]?.headers ?? [];
  const headerMap = Object.fromEntries(headerEntries.map((h) => [h.key, h.value]));

  it('sets X-Frame-Options to DENY', () => {
    expect(headerMap['X-Frame-Options']).toBe('DENY');
  });

  it('sets X-Content-Type-Options to nosniff', () => {
    expect(headerMap['X-Content-Type-Options']).toBe('nosniff');
  });

  it('sets Referrer-Policy', () => {
    expect(headerMap['Referrer-Policy']).toBeDefined();
  });

  it('sets Content-Security-Policy', () => {
    expect(headerMap['Content-Security-Policy']).toBeDefined();
  });

  it('CSP includes frame-ancestors none', () => {
    expect(headerMap['Content-Security-Policy']).toContain("frame-ancestors 'none'");
  });

  it('CSP includes form-action self', () => {
    expect(headerMap['Content-Security-Policy']).toContain("form-action 'self'");
  });

  it("CSP script-src includes 'unsafe-inline' (required: Astro inlines small scripts)", () => {
    // Astro inlines scripts below the size threshold as <script> tags.
    // Without unsafe-inline these are silently blocked by the browser.
    const csp = parseCsp(headerMap['Content-Security-Policy']);
    expect(csp['script-src']).toContain("'unsafe-inline'");
  });

  it('CSP only allows self-hosted fonts', () => {
    expect(headerMap['Content-Security-Policy']).toContain("font-src 'self';");
  });

  it('CSP no longer allows Google Fonts', () => {
    expect(headerMap['Content-Security-Policy']).not.toContain('fonts.googleapis.com');
    expect(headerMap['Content-Security-Policy']).not.toContain('fonts.gstatic.com');
  });

  it('CSP lets the contact form reach Web3Forms and nothing else', () => {
    const csp = parseCsp(headerMap['Content-Security-Policy']);
    expect(csp['connect-src']).toEqual(["'self'", new URL(WEB3FORMS_URL).origin]);
  });

  it('headers apply to all routes', () => {
    expect(cfg.headers?.[0]?.source).toBe('/(.*)');
  });

  it('lets browsers and bots keep the fixed-name images for a day', () => {
    const rule = cfg.headers.find((h: { source: string }) => h.source.includes('og-image'));
    const source = new RegExp(`^${rule.source}$`);
    for (const file of ['og-image.png', 'hero-map.svg', 'favicon-32.png', 'icon-512.png']) {
      expect(`/${file}`).toMatch(source);
    }
    expect('/').not.toMatch(source);
    expect(rule.headers).toEqual([
      { key: 'Cache-Control', value: 'public, max-age=86400, stale-while-revalidate=86400' },
    ]);
  });
});

// ---------------------------------------------------------------------------
// robots.txt
// ---------------------------------------------------------------------------
describe('robots.txt', () => {
  it('exists in public/', () => {
    expect(existsSync(resolve(root, 'public/robots.txt'))).toBe(true);
  });

  const txt = readText('public/robots.txt');

  it('allows all crawlers', () => {
    expect(txt).toContain('User-agent: *');
    expect(txt).toContain('Allow: /');
  });

  it('references sitemap', () => {
    expect(txt).toContain('Sitemap:');
    expect(txt).toContain('sitemap');
  });
});
