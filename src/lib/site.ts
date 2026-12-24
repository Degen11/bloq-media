import type { IconName } from '@lib/icons';

// Single source for contact details, social profiles, and homepage sections,
// shared by the navbar, footer, contact form, legal pages, JSON-LD and API.

export const SITE_NAME = 'BLOQ Media';

/** Public inbox shown on the site and in structured data. */
export const CONTACT_EMAIL = 'hello@bloq.media';
/** Team inbox for privacy/legal requests; also CC'd on contact form submissions. */
export const TEAM_EMAIL = 'degen@bloq.media';

export const TWITTER_HANDLE = '@_BLOQMedia';

/** Brand colors for places that can't read the Tailwind theme (e.g. the OG image). Keep in sync with `@theme` in global.css. */
export const BRAND = {
  blue: '#29ABE2',
  navy: '#1A3C8F',
  dark: '#0F2260',
} as const;

export interface Social {
  label: string;
  href: string;
  icon: IconName;
  /** Handle or short note shown in the newsroom's follow list. */
  note: string;
}

export const MEDIUM_URL = 'https://medium.com/@bloqmedia';
/** RSS feed of every Medium story, for feed readers and agents. */
export const MEDIUM_FEED_URL = 'https://medium.com/feed/@bloqmedia';

/** Proves ownership of the site to Google Search Console. Public; removing it ends verification. */
export const GOOGLE_SITE_VERIFICATION = 'X4ZkaDHEnr_GBoRnG6s7iff9p9IX3PXagogoxJl9Eug';

/** Used in the Organization JSON-LD and as the summary in /llms.txt. */
export const SITE_SUMMARY =
  'BLOQ Media is a news organization and digital marketing agency specializing in tech and blockchain in Southeast Asia.';

/** Countries covered, shown in the Why BLOQ section. */
export const markets = [
  'Thailand',
  'Singapore',
  'Vietnam',
  'The Philippines',
  'Malaysia',
  'Indonesia',
];

/** Partner brands in the logo strip; Clients.astro has a logo for each. */
export const CLIENT_NAMES = ['Blockchain Space', 'CBR Media', 'MeeOpp', 'zCloak Network'] as const;

export const socials: Social[] = [
  { label: 'X / Twitter', href: 'https://x.com/_BLOQMedia', icon: 'x', note: TWITTER_HANDLE },
  {
    label: 'LinkedIn',
    href: 'https://www.linkedin.com/company/bloq-media/',
    icon: 'linkedin',
    note: SITE_NAME,
  },
  { label: 'Medium', href: MEDIUM_URL, icon: 'medium', note: 'Every story in full' },
];

/**
 * Every homepage section anchor id. Section components set their `id` from
 * here and every `#anchor` link is built from it with `sectionHref()`, so a
 * rename can't leave a link or the scroll-spy pointing at nothing.
 */
export const SECTION_IDS = {
  about: 'about',
  why: 'why',
  services: 'services',
  articles: 'articles',
  clients: 'clients',
  contact: 'contact',
} as const;

export type SectionId = (typeof SECTION_IDS)[keyof typeof SECTION_IDS];

export interface SiteSection {
  id: SectionId;
  label: string;
}

/** Homepage sections linked from the navbar and footer, top to bottom. */
export const sections: SiteSection[] = [
  { id: SECTION_IDS.about, label: 'About' },
  { id: SECTION_IDS.why, label: 'Why BLOQ' },
  { id: SECTION_IDS.services, label: 'Services' },
  { id: SECTION_IDS.articles, label: 'Articles' },
  { id: SECTION_IDS.clients, label: 'Clients' },
];

export const CONTACT_SECTION_ID = SECTION_IDS.contact;

/**
 * Link to a homepage section. Section anchors only exist on `/`, so other
 * pages (privacy, terms, 404) need the "/" prefix or the link goes nowhere.
 */
export function sectionHref(id: string, pathname: string): string {
  return `${pathname === '/' ? '' : '/'}#${id}`;
}
