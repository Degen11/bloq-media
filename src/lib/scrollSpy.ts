// Pure helpers behind the navbar's scroll behavior (Navbar.astro), kept out of
// the component so they can be unit-tested without a browser.

/** Extra buffer so a link activates just before its section reaches the navbar. */
export const SPY_BUFFER = 32;
/** Scroll distance after which the header gets its shadow. */
export const HEADER_SHADOW_AFTER = 10;
/** Scroll distance from where the mobile menu opened that closes it. */
export const MENU_CLOSE_SCROLL = 40;

export interface SectionTop {
  id: string;
  /** The section's top edge in page coordinates (not viewport). */
  top: number;
}

/**
 * The id of the lowest section whose top has crossed the navbar's bottom edge
 * (plus `SPY_BUFFER`), or '' above the first section. It compares page
 * positions rather than list order, because the nav order doesn't match the
 * page order (Clients sits right under the hero but is linked last).
 */
export function getActiveSection(
  sections: readonly SectionTop[],
  scrollY: number,
  navHeight: number,
): string {
  const line = scrollY + navHeight + SPY_BUFFER;
  let active = '';
  let activeTop = -Infinity;
  for (const { id, top } of sections) {
    if (top <= line && top > activeTop) {
      active = id;
      activeTop = top;
    }
  }
  return active;
}

export const isHeaderScrolled = (scrollY: number): boolean => scrollY > HEADER_SHADOW_AFTER;

/** Small threshold so mobile address-bar jitter doesn't close the menu. */
export const shouldCloseMenuOnScroll = (openedAtY: number, scrollY: number): boolean =>
  Math.abs(scrollY - openedAtY) > MENU_CLOSE_SCROLL;

/**
 * The heading to highlight in a legal page's "On this page" list. Same rule as
 * the navbar, but the first heading counts as current above it, and at the
 * bottom of the page, where the last headings can't scroll up to the navbar,
 * the one just linked to wins if it's on screen, else the last.
 */
export function getActiveHeading(
  headings: readonly SectionTop[],
  view: {
    scrollY: number;
    navHeight: number;
    viewportHeight: number;
    pageHeight: number;
    /** Id in the URL hash, without the "#" */
    hash: string;
  },
): string {
  if (view.scrollY > 0 && view.scrollY + view.viewportHeight >= view.pageHeight - 2) {
    const linked = headings.find((h) => h.id === view.hash);
    if (linked && linked.top >= view.scrollY) return linked.id;
    return headings.at(-1)?.id ?? '';
  }
  return getActiveSection(headings, view.scrollY, view.navHeight) || (headings[0]?.id ?? '');
}
