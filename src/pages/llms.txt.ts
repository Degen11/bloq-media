import type { APIRoute } from 'astro';
import { articles } from '@lib/articles';
import { cities } from '@lib/heroMap';
import { services } from '@lib/services';
import {
  CLIENT_NAMES,
  CONTACT_EMAIL,
  MEDIUM_FEED_URL,
  SECTION_IDS,
  SITE_NAME,
  SITE_SUMMARY,
  markets,
  sectionHref,
  socials,
} from '@lib/site';

// Markdown summary of the site for AI agents (llmstxt.org format), built from
// the same data as the pages. Public information only.
export const prerender = true;

export const GET: APIRoute = ({ site }) => {
  const abs = (path: string) => new URL(path, site).href;
  const section = (id: string) => abs(sectionHref(id, ''));

  const text = `# ${SITE_NAME}

> ${SITE_SUMMARY}

- Markets covered: ${markets.join(', ')}
- Regional hubs: ${cities.map((c) => c.fullName).join(', ')}
- Partner brands: ${CLIENT_NAMES.join(', ')}
- Contact: ${CONTACT_EMAIL}

The site is a single homepage plus two legal pages, all static HTML that reads without JavaScript. To get in touch, email the address above or use the contact form, which needs JavaScript.

## Services

${services.map((s) => `- [${s.title}](${section(SECTION_IDS.services)}): ${s.description}`).join('\n')}

## Articles

Stories are published on Medium.

${articles.map((a) => `- [${a.title}](${a.url}): ${a.description} (${a.tag}, published ${a.datePublished})`).join('\n')}
- [All stories (RSS)](${MEDIUM_FEED_URL}): Feed of recent ${SITE_NAME} stories

## Pages

- [Homepage](${abs('/')}): What ${SITE_NAME} does, who it works with and how to get in touch
- [About](${section(SECTION_IDS.about)}): What the newsroom and content studio do
- [Contact](${section(SECTION_IDS.contact)}): Contact form and email address

## Profiles

${socials.map((s) => `- [${s.label}](${s.href})`).join('\n')}

## Optional

- [Privacy Policy](${abs('/privacy')}): How contact form details and analytics are handled
- [Terms of Service](${abs('/terms')}): Terms for using the site and its content
`;

  return new Response(text, { headers: { 'Content-Type': 'text/plain; charset=utf-8' } });
};
