/**
 * SEO and structured data tests.
 * Issues covered: missing NewsMediaOrganization schema, font preload, canonical
 * host mismatch (apex vs www), unlinked JSON-LD entities, over-long description.
 */
import { readFileSync } from 'fs';
import { resolve } from 'path';
import { describe, it, expect } from 'vitest';
import { articles } from '../src/lib/articles';
import { buildGraph, serializeJsonLd } from '../src/lib/schema';
import { services } from '../src/lib/services';
import { CONTACT_EMAIL, TEAM_EMAIL, socials } from '../src/lib/site';

const root = resolve(__dirname, '..');
const read = (rel: string) => readFileSync(resolve(root, rel), 'utf8');

// ---------------------------------------------------------------------------
// Structured data
// ---------------------------------------------------------------------------
describe('structured data (Layout.astro)', () => {
  const src = read('src/layouts/Layout.astro');

  const siteUrl = 'https://www.bloq.media/';
  const graphFor = (url?: string) => {
    const nodes = buildGraph({
      siteUrl,
      logo: { url: `${siteUrl}logo.png`, width: 10, height: 5 },
      image: `${siteUrl}og-image.png`,
      page: url ? { url, title: 'Privacy Policy | BLOQ Media', description: 'd' } : undefined,
    })['@graph'];
    return (type: string) => nodes.filter((n) => [n['@type']].flat().includes(type));
  };
  const home = graphFor(siteUrl);
  const [org] = home('Organization');

  it('schema type is an array with both Organization and NewsMediaOrganization', () => {
    expect(org['@type']).toEqual(['Organization', 'NewsMediaOrganization']);
  });

  it('does not claim a publishingPrinciples page that does not exist', () => {
    expect(org).not.toHaveProperty('publishingPrinciples');
  });

  it('WebSite publisher references the Organization by @id', () => {
    expect(home('WebSite')[0].publisher).toEqual({ '@id': org['@id'] });
  });

  it('schema email matches the address shown on the page', () => {
    expect(CONTACT_EMAIL).toBe('hello@bloq.media');
    expect(org.email).toBe(CONTACT_EMAIL);
    expect(org.contactPoint).toMatchObject({ '@type': 'ContactPoint', email: CONTACT_EMAIL });
    expect(JSON.stringify(org)).not.toContain(TEAM_EMAIL);
    expect(read('src/components/ContactForm.astro')).toContain('{CONTACT_EMAIL}');
  });

  it('sameAs is built from the shared social profiles', () => {
    expect(org.sameAs).toEqual(socials.map((s) => s.href));
  });

  it('describes every service and article, on the homepage only', () => {
    expect(home('Service').map((s) => s.name)).toEqual(services.map((s) => s.title));
    expect(home('Article').map((a) => a.url)).toEqual(articles.map((a) => a.url));
    const privacy = graphFor(`${siteUrl}privacy`);
    expect(privacy('Service')).toHaveLength(0);
    expect(privacy('Article')).toHaveLength(0);
  });

  it('adds a breadcrumb to subpages but not the homepage', () => {
    expect(home('BreadcrumbList')).toHaveLength(0);
    const [crumbs] = graphFor(`${siteUrl}privacy`)('BreadcrumbList');
    expect(crumbs.itemListElement).toMatchObject([
      { position: 1, name: 'BLOQ Media', item: siteUrl },
      { position: 2, name: 'Privacy Policy', item: `${siteUrl}privacy` },
    ]);
  });

  it('has no WebPage node when the page is not indexed', () => {
    expect(graphFor()('WebPage')).toHaveLength(0);
  });

  it('escapes "<" so copy cannot close the script tag', () => {
    const out = serializeJsonLd({ a: '</script>' });
    expect(out).not.toContain('<');
    expect(JSON.parse(out)).toEqual({ a: '</script>' });
  });

  it('builds absolute URLs from Astro.site instead of hardcoding a host', () => {
    expect(src).not.toContain("'https://bloq.media'");
    expect(src).toContain('new URL(Astro.url.pathname, Astro.site)');
  });

  it('JSON-LD scripts use is:inline directive', () => {
    const count = (src.match(/is:inline/g) ?? []).length;
    expect(count).toBeGreaterThanOrEqual(2);
  });

  it('has canonical URL', () => {
    expect(src).toContain('rel="canonical"');
  });

  it('skips canonical and emits noindex when the noindex prop is set', () => {
    expect(src).toContain('{!noindex && <link rel="canonical"');
    expect(src).toMatch(/noindex\s*\?\s*'noindex, follow'/);
  });

  it('default meta description fits in a search snippet (<= 160 chars)', () => {
    // The first `description =` is the prop default; either quote style is fine
    const match = src.match(/description =\s*(['"])((?:\\.|(?!\1)[^\\])*)\1/);
    expect(match).not.toBeNull();
    const text = match![2].replace(/\\(['"])/g, '$1');
    expect(text.length).toBeGreaterThan(70);
    expect(text.length).toBeLessThanOrEqual(160);
  });

  it('drops meta tags search engines ignore', () => {
    expect(src).not.toContain('name="keywords"');
    expect(src).not.toContain('name="title"');
  });

  it('has Open Graph tags', () => {
    expect(src).toContain('og:title');
    expect(src).toContain('og:description');
    expect(src).toContain('og:image');
  });

  it('has Twitter card tags', () => {
    expect(src).toContain('twitter:card');
    expect(src).toContain('twitter:title');
  });
});

// ---------------------------------------------------------------------------
// Font loading
// ---------------------------------------------------------------------------
describe('font loading (Layout.astro)', () => {
  const src = read('src/layouts/Layout.astro');
  const cfg = read('astro.config.mjs');

  it('self-hosts Plus Jakarta Sans via the Astro Fonts API', () => {
    expect(cfg).toContain('fontProviders.local()');
    expect(cfg).toContain("name: 'Plus Jakarta Sans'");
    expect(cfg).toContain("cssVariable: '--font-jakarta'");
    expect(src).toContain('<Font cssVariable="--font-jakarta"');
  });

  it('preloads the body and headline weights', () => {
    expect(src).toContain('preload={[{ weight: 400 }, { weight: 800 }]}');
  });

  it('no longer loads fonts from Google Fonts', () => {
    expect(src).not.toContain('fonts.googleapis.com');
    expect(src).not.toContain('fonts.gstatic.com');
  });
});

// ---------------------------------------------------------------------------
// robots.txt
// ---------------------------------------------------------------------------
describe('robots.txt SEO', () => {
  const txt = readFileSync(resolve(root, 'public/robots.txt'), 'utf8');

  it('references the sitemap on the canonical www host', () => {
    expect(txt).toContain('Sitemap: https://www.bloq.media/sitemap-index.xml');
  });

  it('does not block all crawlers', () => {
    expect(txt).not.toContain('Disallow: /\n');
  });

  it('keeps crawlers out of the API', () => {
    expect(txt).toContain('Disallow: /api/');
  });
});

// ---------------------------------------------------------------------------
// Site config
// ---------------------------------------------------------------------------
describe('astro.config.mjs SEO', () => {
  const cfg = read('astro.config.mjs');

  it('site matches the primary Vercel domain (www)', () => {
    expect(cfg).toContain("site: 'https://www.bloq.media'");
  });

  it('sitemap excludes image and text endpoints and the 404 page', () => {
    expect(cfg).toContain('!/\\.(png|svg|txt)$/.test(page)');
    expect(cfg).toContain("!page.endsWith('/404')");
  });
});

// ---------------------------------------------------------------------------
// 404 page
// ---------------------------------------------------------------------------
describe('404 page', () => {
  const src = read('src/pages/404.astro');

  it('is prerendered so Vercel serves it statically', () => {
    expect(src).toContain('export const prerender = true');
  });

  it('uses the site layout with noindex', () => {
    expect(src).toContain('<Layout');
    expect(src).toContain('noindex');
  });

  it('links back to the homepage', () => {
    expect(src).toContain('href="/"');
  });
});
