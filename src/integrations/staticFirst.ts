import { readFileSync, writeFileSync } from 'node:fs';
import type { AstroIntegration } from 'astro';

type Route = { src?: string; dest?: string; methods?: string[]; [key: string]: unknown };

const FUNCTION = '_render';

// Keeps crawlers from waking the serverless function. Astro always routes three
// things to it: the contact API, an image resizer (/_image) and server islands.
// Every image is resized at build time and there are no islands, yet each new
// /_image query string would still run a resize. So the function only gets
// POST /api/contact, and the rest falls through to the static 404 page.
export default function staticFirst(): AstroIntegration {
  return {
    name: 'static-first',
    hooks: {
      // Astro runs the adapter's hooks first, so its config.json is ready here
      'astro:build:done': () => {
        const file = '.vercel/output/config.json';
        const config: { routes: Route[] } = JSON.parse(readFileSync(file, 'utf8'));
        config.routes = config.routes
          .filter((r) => r.dest !== FUNCTION || !/_image|_server-islands/.test(r.src ?? ''))
          .map((r) => (r.dest === FUNCTION ? { ...r, methods: ['POST'] } : r));
        writeFileSync(file, JSON.stringify(config, null, 2));
      },
    },
  };
}
