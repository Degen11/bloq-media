import { articles } from '@lib/articles';
import { services } from '@lib/services';
import {
  CONTACT_EMAIL,
  CONTACT_SECTION_ID,
  SECTION_IDS,
  SITE_NAME,
  SITE_SUMMARY,
  markets,
  socials,
} from '@lib/site';

// JSON-LD for every page, as one @graph whose nodes point at each other by
// @id. Built from the same data the page renders, so it can't drift from it.

interface GraphOptions {
  /** Site origin with a trailing slash */
  siteUrl: string;
  logo: { url: string; width: number; height: number };
  /** Absolute URL of the page's share image */
  image: string;
  /** Left out for pages that shouldn't be indexed */
  page?: { url: string; title: string; description: string };
}

export function buildGraph({ siteUrl, logo, image, page }: GraphOptions) {
  const orgId = `${siteUrl}#organization`;
  const websiteId = `${siteUrl}#website`;
  const isHome = page?.url === siteUrl;

  const areaServed = [
    { '@type': 'Place', name: 'Southeast Asia' },
    ...markets.map((name) => ({ '@type': 'Country', name: name.replace(/^The /, '') })),
  ];

  const graph: Record<string, unknown>[] = [
    {
      '@type': ['Organization', 'NewsMediaOrganization'],
      '@id': orgId,
      name: SITE_NAME,
      url: siteUrl,
      logo: { '@type': 'ImageObject', ...logo },
      description: SITE_SUMMARY,
      email: CONTACT_EMAIL,
      contactPoint: {
        '@type': 'ContactPoint',
        contactType: 'customer support',
        email: CONTACT_EMAIL,
        url: `${siteUrl}#${CONTACT_SECTION_ID}`,
        availableLanguage: 'English',
      },
      areaServed,
      sameAs: socials.map((s) => s.href),
      knowsAbout: [
        'Blockchain',
        'Technology',
        'Digital Marketing',
        'Content Strategy',
        'Fintech',
        'Web3',
      ],
    },
    {
      '@type': 'WebSite',
      '@id': websiteId,
      name: SITE_NAME,
      url: siteUrl,
      description: SITE_SUMMARY,
      inLanguage: 'en',
      publisher: { '@id': orgId },
    },
  ];

  if (page) {
    const breadcrumbId = `${page.url}#breadcrumb`;
    graph.push({
      '@type': 'WebPage',
      '@id': `${page.url}#webpage`,
      url: page.url,
      name: page.title,
      description: page.description,
      inLanguage: 'en',
      isPartOf: { '@id': websiteId },
      primaryImageOfPage: { '@type': 'ImageObject', url: image },
      ...(isHome ? { about: { '@id': orgId } } : { breadcrumb: { '@id': breadcrumbId } }),
    });
    if (!isHome) {
      graph.push({
        '@type': 'BreadcrumbList',
        '@id': breadcrumbId,
        itemListElement: [
          { '@type': 'ListItem', position: 1, name: SITE_NAME, item: siteUrl },
          {
            '@type': 'ListItem',
            position: 2,
            name: page.title.replace(` | ${SITE_NAME}`, ''),
            item: page.url,
          },
        ],
      });
    }
  }

  // Services and stories are only on the homepage, so only described there
  if (isHome) {
    graph.push(
      ...services.map((service) => ({
        '@type': 'Service',
        name: service.title,
        description: service.description,
        url: `${siteUrl}#${SECTION_IDS.services}`,
        provider: { '@id': orgId },
        areaServed,
      })),
      ...articles.map((article) => ({
        '@type': 'Article',
        '@id': article.url,
        url: article.url,
        headline: article.title,
        description: article.description,
        articleSection: article.tag,
        datePublished: article.datePublished,
        inLanguage: 'en',
        author: { '@id': orgId },
        publisher: { '@id': orgId },
      })),
    );
  }

  return { '@context': 'https://schema.org', '@graph': graph };
}

/** JSON for a <script> tag; escapes `<` so copy can never close the tag early. */
export function serializeJsonLd(data: unknown): string {
  return JSON.stringify(data).replace(/</g, '\\u003c');
}
