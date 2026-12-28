/**
 * Build output validation.
 * Verifies the Vercel deployment artifact is configured correctly.
 * Requires `npm run build` to have been executed first. Locally the suites skip
 * without a build; in CI (where `CI` is set) a missing build is a failure, so the
 * guard can't silently turn into a no-op.
 *
 * The nodejs18.x issue was the original bug that started this session.
 */
import { readFileSync, readdirSync, existsSync } from 'fs';
import { resolve } from 'path';
import { describe, it, expect } from 'vitest';
import { INTERESTS } from '../src/lib/contact';
import { articles } from '../src/lib/articles';
import { services } from '../src/lib/services';
import {
  CONTACT_SECTION_ID,
  GOOGLE_SITE_VERIFICATION,
  TEAM_EMAIL,
  sections,
} from '../src/lib/site';

const root = resolve(__dirname, '..');
const vcConfig = resolve(root, '.vercel/output/functions/_render.func/.vc-config.json');
const hasBuild = existsSync(vcConfig);

describe.runIf(process.env.CI)('build output in CI', () => {
  it('exists, so the suites below actually run', () => {
    expect(hasBuild, 'run `npm run build` before `npm test` in CI').toBe(true);
  });
});

describe.skipIf(!hasBuild)('Vercel build output', () => {
  // Lazy read so the describe callback doesn't throw when hasBuild is false.
  const config = hasBuild ? JSON.parse(readFileSync(vcConfig, 'utf8')) : {};

  it('runtime is NOT nodejs18.x (the original bug)', () => {
    expect(config.runtime).not.toBe('nodejs18.x');
  });

  it('runtime is nodejs20.x or higher', () => {
    const match = config.runtime?.match(/nodejs(\d+)/);
    expect(match).not.toBeNull();
    expect(parseInt(match![1], 10)).toBeGreaterThanOrEqual(20);
  });

  it('has a handler defined', () => {
    expect(config.handler).toBeDefined();
  });

  it('supports response streaming', () => {
    expect(config.supportsResponseStreaming).toBe(true);
  });
});

// Everything a crawler can GET has to come from the CDN. Only a submitted
// contact form is worth running the function for.
describe.skipIf(!hasBuild)('function routing', () => {
  type Route = { src?: string; dest?: string; status?: number; methods?: string[] };
  const routes: Route[] = hasBuild
    ? JSON.parse(readFileSync(resolve(root, '.vercel/output/config.json'), 'utf8')).routes
    : [];
  const destFor = (path: string, method: string) =>
    routes.find(
      (r) => r.dest && new RegExp(r.src!).test(path) && (!r.methods || r.methods.includes(method)),
    );

  it('sends contact form submissions to the function', () => {
    expect(destFor('/api/contact', 'POST')?.dest).toBe('_render');
  });

  it.each(['/api/contact', '/_image', '/_server-islands/x', '/api/x', '/blog/old'])(
    'GET and HEAD %s get the static 404 page',
    (path) => {
      for (const method of ['GET', 'HEAD']) {
        expect(destFor(path, method)).toMatchObject({ dest: '/404.html', status: 404 });
      }
    },
  );

  it('no page needs the runtime image endpoint', () => {
    for (const page of ['index', '404', 'privacy/index', 'terms/index']) {
      expect(readFileSync(resolve(root, `dist/client/${page}.html`), 'utf8')).not.toContain(
        '/_image',
      );
    }
  });
});

describe.skipIf(!hasBuild)('client bundle', () => {
  const clientDir = resolve(root, 'dist/client/_astro');

  it('client _astro directory exists', () => {
    expect(existsSync(clientDir)).toBe(true);
  });

  it('contact form script is bundled as external file (has npm import)', () => {
    const files = existsSync(clientDir) ? readdirSync(clientDir) : [];
    const hasContactScript = files.some((f: string) => f.includes('ContactForm'));
    expect(hasContactScript).toBe(true);
  });
});

describe.skipIf(!hasBuild)('slow or failed scripts', () => {
  const html = hasBuild ? readFileSync(resolve(root, 'dist/client/index.html'), 'utf8') : '';
  const inlineScript = (marker: string) =>
    [...html.matchAll(/<script([^>]*)>([\s\S]*?)<\/script>/g)].find((m) => m[2].includes(marker));

  // Module scripts run in order, so as a module the reveal waited for every
  // script file before it, leaving the page blank below the hero until then.
  it('reveals [data-animate] content from a plain inline script', () => {
    const script = inlineScript('IntersectionObserver');
    expect(script).toBeDefined();
    expect(script![1]).not.toMatch(/type="module"|src=/);
  });

  // Without this, submitting early put the visitor's details in the URL
  it('holds an early form submit until the form script is ready', () => {
    const script = inlineScript("'submit'");
    expect(script).toBeDefined();
    expect(script![1]).not.toMatch(/type="module"|src=/);
    expect(html.indexOf(script![0])).toBeGreaterThan(html.indexOf('</form>'));
  });

  it('swaps the form for the email address when JavaScript is off', () => {
    const notice = html.match(/<noscript>[\s\S]*?<\/noscript>/)?.[0] ?? '';
    expect(notice).toContain('mailto:');
    expect(notice).toContain('#contact-form');
  });
});

describe.skipIf(!hasBuild)('homepage section anchors', () => {
  const html = hasBuild ? readFileSync(resolve(root, 'dist/client/index.html'), 'utf8') : '';
  const ids = new Set([...html.matchAll(/\sid="([^"]+)"/g)].map((m) => m[1]));

  it.each([...sections.map((s) => s.id), CONTACT_SECTION_ID])(
    'section id "%s" from site.ts exists on /',
    (id) => {
      expect(ids.has(id)).toBe(true);
    },
  );

  it('every service link picks an option the contact form offers', () => {
    const picks = [...html.matchAll(/data-interest="([^"]+)"/g)].map((m) => m[1]);
    const options = [...html.matchAll(/name="interest" value="([^"]+)"/g)].map((m) => m[1]);
    expect(options).toEqual([...INTERESTS]);
    expect(picks.length).toBeGreaterThan(0);
    for (const pick of picks) expect(options).toContain(pick);
  });

  it('every in-page #anchor link points at an element on /', () => {
    const targets = [...html.matchAll(/href="#([^"]+)"/g)].map((m) => m[1]);
    expect(targets.length).toBeGreaterThan(0);
    for (const target of targets) expect(ids, `#${target}`).toContain(target);
  });
});

describe.skipIf(!hasBuild)('rendered buttons', () => {
  const html = hasBuild ? readFileSync(resolve(root, 'dist/client/index.html'), 'utf8') : '';
  const buttons = html.match(/<button\b[^>]*>/g) ?? [];

  it('no button renders a duplicate type attribute (the first one wins in browsers)', () => {
    expect(buttons.length).toBeGreaterThan(0);
    for (const tag of buttons) expect(tag.match(/\stype="/g)?.length ?? 0).toBeLessThanOrEqual(1);
  });

  it('the contact form button is a submit button', () => {
    const submit = buttons.find((tag) => tag.includes('id="submit-btn"'));
    expect(submit).toMatch(/\stype="submit"/);
  });
});

describe.skipIf(!hasBuild)('legal page contents list', () => {
  it.each(['privacy', 'terms'])('/%s links to every section heading, in order', (page) => {
    const html = hasBuild
      ? readFileSync(resolve(root, `dist/client/${page}/index.html`), 'utf8')
      : '';
    const toc = html.match(/<nav[^>]*id="legal-toc"[\s\S]*?<\/nav>/)?.[0] ?? '';
    const links = [...toc.matchAll(/href="#([^"]+)"/g)].map((m) => m[1]);
    const copy = html.slice(html.indexOf('class="legal-content"'), html.indexOf('</article>'));
    const headings = [...copy.matchAll(/<h2 id="([^"]+)"/g)].map((m) => m[1]);
    expect(links.length).toBeGreaterThan(5);
    expect(links).toEqual(headings);
    expect(copy.match(/<h2/g)).toHaveLength(headings.length);
    expect(new Set(links).size).toBe(links.length);
  });
});

// Walks the built site the way a crawler without JavaScript would
describe.skipIf(!hasBuild)('crawl simulation', () => {
  const origin = 'https://www.bloq.media';
  const file = (rel: string) => {
    const path = resolve(root, 'dist/client', rel);
    return existsSync(path) ? readFileSync(path, 'utf8') : '';
  };
  const page = (path: string) => file(`${path.slice(1)}/index.html`.replace(/^\//, ''));
  const ids = (html: string) => new Set([...html.matchAll(/\sid="([^"]+)"/g)].map((m) => m[1]));
  const links = (html: string) =>
    [...html.matchAll(/<a\b[^>]*\shref="(\/[^"]*)"/g)].map((m) => m[1]);
  const jsonLd = (html: string) =>
    [...html.matchAll(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/g)].map((m) =>
      JSON.parse(m[1]),
    );
  const sitemap = [...file('sitemap-0.xml').matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => m[1]);

  // Every page reachable from the homepage by following links
  const reached = new Set(['/']);
  for (const path of reached) {
    for (const href of links(page(path))) reached.add(href.split('#')[0]);
  }

  it('reaches exactly the sitemap pages by following links', () => {
    expect([...reached].map((p) => origin + p).sort()).toEqual([...sitemap].sort());
  });

  it.each([...reached])('%s is indexable, with one canonical, h1 and description', (path) => {
    const html = page(path);
    expect(html).toContain(`<link rel="canonical" href="${origin}${path}">`);
    expect(html).toContain(`<meta property="og:url" content="${origin}${path}">`);
    expect(html).toMatch(/<meta name="robots" content="index, follow/);
    expect(html.match(/<h1\b/g)).toHaveLength(1);
    expect(html.match(/<meta name="description" content="[^"]{70,170}"/g)).toHaveLength(1);
    expect(html.match(/<main\b/g)).toHaveLength(1);
  });

  it.each([...reached, '/404'])('%s only links to pages and anchors that exist', (path) => {
    const html = path === '/404' ? file('404.html') : page(path);
    expect(html).not.toBe('');
    for (const href of links(html)) {
      const [target, hash] = href.split('#');
      expect(reached, href).toContain(target);
      if (hash) expect(ids(page(target)), href).toContain(hash);
    }
  });

  it.each([...reached])('%s has valid JSON-LD whose @id references resolve', (path) => {
    const blocks = jsonLd(page(path));
    expect(blocks).toHaveLength(1);
    const nodes: Record<string, unknown>[] = blocks[0]['@graph'];
    const defined = new Set(nodes.map((n) => n['@id']));
    const refs = [...JSON.stringify(nodes).matchAll(/\{"@id":"([^"]+)"\}/g)].map((m) => m[1]);
    expect(refs.length).toBeGreaterThan(0);
    for (const ref of refs) expect(defined).toContain(ref);
  });

  it('homepage keeps the Search Console verification tag', () => {
    expect(page('/')).toContain(
      `<meta name="google-site-verification" content="${GOOGLE_SITE_VERIFICATION}">`,
    );
  });

  it('marks the contact form result messages hidden until they apply', () => {
    const html = page('/');
    expect(html).toMatch(/<div[^>]*id="form-success"[^>]*\shidden[\s>]/);
    expect(html).toMatch(/<div[^>]*id="form-error"[^>]*\shidden[\s>]/);
    expect(html).toMatch(/<div[^>]*contact-sent[^>]*\shidden[\s>]/);
  });

  it('never puts form details in the URL if JavaScript is off', () => {
    expect(page('/')).toMatch(/<form[^>]*\smethod="post"/);
  });

  it('llms.txt lists the services and articles, links that work, and no team inbox', () => {
    const txt = file('llms.txt');
    expect(txt).toMatch(/^# BLOQ Media\n\n> /);
    for (const s of services) expect(txt).toContain(`[${s.title}](`);
    for (const a of articles) expect(txt).toContain(`](${a.url})`);
    expect(txt).not.toContain(TEAM_EMAIL);
    const own = [...txt.matchAll(/\]\(https:\/\/www\.bloq\.media([^)]*)\)/g)].map((m) => m[1]);
    expect(own.length).toBeGreaterThan(3);
    for (const href of own) {
      const [target, hash] = href.split('#');
      expect(reached, href).toContain(target);
      if (hash) expect(ids(page(target)), href).toContain(hash);
    }
  });
});
