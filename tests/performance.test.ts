/**
 * Performance optimization tests.
 * Issues covered: client logos missing loading=lazy, OG image crashing at
 * runtime on Vercel (now prerendered), hero map shipping ~1 MB of JS.
 */
import { readFileSync } from 'fs';
import { resolve } from 'path';
import { afterEach, describe, it, expect, vi } from 'vitest';

const root = resolve(__dirname, '..');
const read = (rel: string) => readFileSync(resolve(root, rel), 'utf8');

// ---------------------------------------------------------------------------
// Image lazy loading
// ---------------------------------------------------------------------------
describe('Clients component image loading', () => {
  const src = read('src/components/Clients.astro');

  it('client logo images have loading="lazy"', () => {
    expect(src).toContain('loading="lazy"');
  });

  it('client logo images have decoding="async"', () => {
    expect(src).toContain('decoding="async"');
  });
});

// ---------------------------------------------------------------------------
// OG image
// ---------------------------------------------------------------------------
describe('OG image (og-image.png.ts)', () => {
  const src = read('src/pages/og-image.png.ts');

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('renders a 1200x630 PNG without any network requests', async () => {
    const fetchSpy = vi.fn(async () => new Response(null, { status: 500 }));
    vi.stubGlobal('fetch', fetchSpy);
    const { GET } = await import('../src/pages/og-image.png');
    const res = await GET({} as Parameters<typeof GET>[0]);
    const png = Buffer.from(await res.arrayBuffer());
    expect(png.subarray(1, 4).toString()).toBe('PNG');
    expect([png.readUInt32BE(16), png.readUInt32BE(20)]).toEqual([1200, 630]);
    expect(fetchSpy).not.toHaveBeenCalled();
  });

  it('is prerendered at build time (runtime route 500ed on Vercel)', () => {
    expect(src).toContain('export const prerender = true');
  });

  it("does not use glyphs missing from the font's latin subset", () => {
    expect(src).not.toContain('→');
  });

  it('uses Uint8Array for Response body (TypeScript 6 BodyInit compat)', () => {
    expect(src).toContain('new Uint8Array(png)');
  });
});

// ---------------------------------------------------------------------------
// CSS / fonts
// ---------------------------------------------------------------------------
describe('Tailwind v4 setup', () => {
  const cfg = read('astro.config.mjs');

  it('uses @tailwindcss/vite plugin instead of @astrojs/tailwind integration', () => {
    expect(cfg).toContain('@tailwindcss/vite');
    expect(cfg).not.toContain('@astrojs/tailwind');
  });

  it('does not reference removed tailwind.config.mjs', () => {
    // The old v3 config file should not be referenced anywhere
    expect(cfg).not.toContain('tailwind.config');
  });
});

describe('global CSS theme', () => {
  const css = read('src/styles/global.css');

  it('uses @import "tailwindcss" (Tailwind v4 entry point)', () => {
    expect(css).toContain('@import "tailwindcss"');
  });

  it('defines custom bloq-blue color', () => {
    expect(css).toContain('--color-bloq-blue');
  });

  it('defines custom bloq-navy color', () => {
    expect(css).toContain('--color-bloq-navy');
  });

  it('defines custom bloq-dark color', () => {
    expect(css).toContain('--color-bloq-dark');
  });

  it('defines custom font-sans from the self-hosted Plus Jakarta Sans variable', () => {
    expect(css).toContain('--font-sans: var(--font-jakarta)');
  });

  it('defines honeypot utility class', () => {
    expect(css).toContain('.honeypot');
  });

  it('no longer carries the unused modal styles', () => {
    expect(css).not.toContain('.modal-dialog');
  });
});
