# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Commands

```bash
# Development
npm run dev          # start dev server (localhost:4321)
npm run build        # production build
npm run preview      # preview production build locally
npm run check        # TypeScript / Astro type-check
npm run lint         # ESLint (JS/TS/Astro)
npm run format       # Prettier, writes changes (format:check only reports)

# Testing
npm test             # run all tests once
npm run test:watch   # watch mode

# Run a single test file
npx vitest run tests/api/contact.test.ts
```

## Environment

Copy `.env.example` to `.env` and set `PUBLIC_WEB3FORMS_KEY` (free key from web3forms.com). Without it the contact form API will still serve but will always return 500.

## Git commit identity

Commits in this repo are authored as **degen11** `<hill.degen@gmail.com>`. This repo uses a gmail address rather than any other email that may be configured as a default elsewhere — set it locally (per clone/session, not globally) before committing:

```bash
git config user.name "degen11"
git config user.email "hill.degen@gmail.com"
```

## Architecture

This is a single-page **Astro v7** site running in **SSR mode** (`output: 'server'`) deployed to Vercel. The main page (`src/pages/index.astro`) is composed from section components; `src/pages/privacy.astro`, `src/pages/terms.astro`, and `src/pages/404.astro` are standalone pages sharing `Layout`, `Navbar`, and `Footer`. Every page and the generated files (`og-image.png.ts`, `hero-map.svg.ts`, `llms.txt.ts`) set `export const prerender = true` so they are built statically and served from the CDN — this is also required for `@astrojs/sitemap` to include pages (the integration only emits prerendered routes in server mode). Only `/api/contact` stays server-rendered.

### SEO / metadata

`site` in `astro.config.mjs` is `https://www.bloq.media`, matching the primary Vercel domain (the apex 308-redirects to `www`). `Layout.astro` derives every absolute URL (canonical, `og:url`, OG image, JSON-LD `url`/`@id`) from `Astro.site`, so never hardcode the host. Pass `title` and `description` (≤ 160 chars) props per page; pass `noindex` to emit `noindex, follow` and skip canonical/`og:url` (used by the 404 page). JSON-LD is one `@graph` built by `buildGraph()` in `src/lib/schema.ts`: Organization and WebSite everywhere, a WebPage on indexed pages, a BreadcrumbList on subpages, and a Service per `services` entry plus an Article per `articles` entry on the homepage. Nodes reference each other by `@id`. The sitemap filter excludes `.png`/`.svg`/`.txt` endpoints and `/404`.

`trailingSlash` is `'never'`, so `/privacy/` 308-redirects to `/privacy` and links, canonicals and sitemap all use the slashless URL. `vercel.json` redirects `/sitemap.xml` to `/sitemap-index.xml`. `robots.txt` allows every crawler, AI bots included, and only blocks `/api/`.

The `google-site-verification` tag in `Layout.astro` (`GOOGLE_SITE_VERIFICATION` in `site.ts`) keeps the site verified in Google Search Console, so don't remove it.

Text that only applies after an interaction (the contact form's success, error and "sent" copy) carries the `hidden` attribute rather than just a CSS class, so text extractors skip it; toggle it with `el.hidden`.

Every `#section` link is built with `sectionHref(id, Astro.url.pathname)` from `src/lib/site.ts`, which returns `#id` on `/` and `/#id` elsewhere, so links work from the legal and 404 pages.

### Fonts

Plus Jakarta Sans is self-hosted through Astro's Fonts API (`fonts` in `astro.config.mjs`, `local` provider reading the latin-subset woff2 files for weights 400/500/600/700/800 from the `@fontsource/plus-jakarta-sans` package, which is pinned to an exact version so builds are reproducible and need no network for fonts) and rendered with `<Font cssVariable="--font-jakarta" preload=...>` in `Layout.astro`, preloading 400 (body) and 800 (headings). `--font-sans` in `global.css` is `var(--font-jakarta)`, which includes Astro's generated metric-matched fallback so the font swap doesn't shift layout. No third-party font requests are made, and the CSP `font-src` is `'self'`.

### Images & favicons

Display images (BLOQ logo, client logos) live in `src/assets/` and are rendered through the `astro:assets` `<Image>` component so they're resized/optimized at build time — don't add new `<img src="/...">` tags pointing at `public/`. `Layout.astro` derives the JSON-LD organization logo URL from the imported asset. The favicon set in `public/` (`favicon-32.png`, `apple-touch-icon.png`, `icon-192.png`, `icon-512.png`, `site.webmanifest`) was generated from `src/assets/logo-icon.png` with sharp (32 px transparent; the larger sizes padded on a `bloq-navy` background).

### Path aliases

`tsconfig.json` maps `@components/*`, `@layouts/*`, `@assets/*`, `@lib/*` and `@styles/*` to the matching `src/` folders, and `vitest.config.ts` mirrors them. Use these everywhere instead of relative paths.

### Shared data and building blocks

- `src/lib/site.ts` is the single source for `SITE_NAME`, `CONTACT_EMAIL` (public), `TEAM_EMAIL` (legal pages and the API's CC), `socials`, every section anchor id (`SECTION_IDS`, plus `CONTACT_SECTION_ID`), the homepage `sections` list, `BRAND` colors (for places that can't read the Tailwind theme, like the OG image), and `sectionHref(id, pathname)`. Section components set their `id` from `SECTION_IDS`, and Navbar, Footer, scroll-spy, ContactForm, MobileCta, the legal and 404 pages, JSON-LD and the API all read from it, so never hardcode an email, social URL or section id. A build-output test checks every id exists on `/`.
- `src/lib/services.ts` holds the three services (Services section, JSON-LD, `/llms.txt`); `markets` and `CLIENT_NAMES` in `site.ts` are shared the same way. When adding an article, set `datePublished` to its Medium publish date.
- `src/lib/contact.ts` holds `EMAIL_RE`, `MAX_LENGTH` and `INTERESTS`, shared by the form and the API, plus the form's client logic (`validateContactForm`, `interestHint`, `messageCount`, `submitContactForm`, `emailFallbackHref`, `copyText`) so it can be unit-tested.
- `src/lib/scrollSpy.ts` holds the navbar's pure scroll logic (`getActiveSection`, `isHeaderScrolled`, `shouldCloseMenuOnScroll`) and the legal pages' `getActiveHeading`; `src/lib/rateLimit.ts` holds the API's in-memory limiter and `clientIp()`.
- `src/lib/icons.ts` holds every inline SVG icon; render them with `<Icon name="..." class="w-5 h-5" />` (always `aria-hidden`).
- `<Section id class containerClass>` wraps homepage sections with the standard `py-16 sm:py-20` padding and `max-w-7xl` container (a `background` slot sits behind the content).
- `<SectionHeading eyebrow title align tone as>` renders the eyebrow, heading and optional intro (default slot), both `text-balance`; pass the heading through the `title` slot when it needs markup. `tone="dark"` is for navy backgrounds.
- `<Button href? variant size>` renders an `<a>` or `<button>`. Variants: `primary` (navy, on light bg), `secondary` (white with a border, on light bg), `ghost` (bordered, on navy), `light` (white, the main CTA on navy). A `type` prop replaces the default `type="button"` (pass `type="submit"` for form buttons). Sizes: `sm`, `md`, `lg` (`sm` has `min-h-11` so it stays a 44 px tap target).
- Touch targets are 44 px or more on phones. On tablets, `pointer-coarse:`/`pointer-fine:` variants keep them large for touch without changing the desktop layout. Footer links get `min-h-11` there and below `md`; short inline text links ("See what we do", the contact email) extend their hit area with an `after:absolute` pseudo-element instead of extra padding, so the visible underline doesn't move.
- `<LegalContent>` wraps the copy on `/privacy` and `/terms` (heading and date go in its `header` slot). It gives every `<h2>` an id and builds the sticky "On this page" list (`lg` and up) from them, so write plain `<h2>`s and the list follows.
- `Articles.astro` shows the two newest entries of `src/lib/articles.ts`: the first as the large navy lead story, the second in the card beside it, above a "Follow the newsroom" list built from `socials` (each has a `note`). Older entries aren't shown. Links that open a new tab use the `arrow-up-right` icon and an `sr-only` "(opens in a new tab)"; `arrow-right` means the link stays on the site.
- The `card` utility in `global.css` is the shared content card used by Why BLOQ, Articles and the hero story card. It rests on the `shadow-card` theme shadow and lifts to `shadow-card-hover` on hover; reuse those tokens for other white tiles (the hero fact tiles use them; each tile links to the section behind its number, and phones show a compact three-column strip without the detail line).

- Client logos in `Clients.astro` each set a `logoClass` height based on the visible mark, not the file size (the CBR Media file has a wide white margin), so check them by eye when adding one. The strip is 2×2 below `md` (56 px slots) and a single row of four from `md` up (80 px slots).

Site copy uses US spelling.

### Styling

Tailwind CSS v4 is loaded via `@tailwindcss/vite` (no `tailwind.config.*` file). Custom brand tokens are defined in `src/styles/global.css` under `@theme`:

| Token              | Hex       | Use                                             |
| ------------------ | --------- | ----------------------------------------------- |
| `bloq-blue`        | `#29ABE2` | Accent fills, rings, underlines (not body text) |
| `bloq-navy`        | `#1A3C8F` | Primary buttons, icons, the Engage tile         |
| `bloq-dark`        | `#0F2260` | Headings, utility bar, Why BLOQ band, footer    |
| `bloq-blue-light`  | `#7FCBEE` | Eyebrows and hovers on navy                     |
| `bloq-tint`        | `#E6EFF9` | Tinted sections (hero, Articles) and icon tiles |
| `bloq-sky`         | `#E8F5FC` | Light blue panels and tag chips                 |
| `bloq-line`        | `#E1E8F3` | Card borders                                    |
| `bloq-line-strong` | `#CFDBEE` | Input and secondary button borders              |
| `bloq-ink`         | `#1B2440` | Labels, strong body text                        |
| `bloq-slate`       | `#44506A` | Body copy                                       |
| `bloq-muted`       | `#5B6680` | Secondary text                                  |
| `bloq-link`        | `#0B6FA4` | Blue text on light backgrounds (AA contrast)    |
| `bloq-mist`        | `#C9D6EE` | Body copy on navy                               |

The design is light mode with a deliberate rhythm of section backgrounds so the page never reads as one long white sheet: tinted hero, white logo strip and About, navy Why BLOQ, white Services, tinted Articles, white Contact, navy footer. `bg-dots` / `bg-dots-light` add a faint dot grid to tinted and navy sections.

`global.css` also contains the `.honeypot` utility class used by the contact form and the `.legal-content` typography (h2, p, ul, strong, a) used by the `/privacy` and `/terms` pages.

The viewport uses `viewport-fit=cover`, so backgrounds run under an iPhone's notch and home bar. Use the `px-page` utility (not `px-6`) for page side padding: it's 24 px, or the safe-area inset if that's wider.

One global `:focus-visible` rule in `global.css` draws the keyboard focus ring (2 px `bloq-navy`, set 3 px off the element, `bloq-blue-light` inside `.bg-bloq-dark`), so components don't need their own. Form fields keep their own `focus:` border and ring.

It also houses the UI enhancement utilities added for polish:

| Class / selector                           | Purpose                                                                                                                                                                                                                                                                                                                              |
| ------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `html.js-ready [data-animate]`             | Initial hidden state for scroll-triggered elements (`opacity: 0; transform: translateY(16px)`)                                                                                                                                                                                                                                       |
| `html.js-ready [data-animate].is-visible`  | Visible state applied by `IntersectionObserver` in `Layout.astro`                                                                                                                                                                                                                                                                    |
| `#site-header`                             | Smooth `box-shadow` transition for scroll-aware navbar                                                                                                                                                                                                                                                                               |
| `#site-header.header-scrolled`             | Shadow applied after 10 px of scroll; toggled by `Navbar.astro` script                                                                                                                                                                                                                                                               |
| `.field-shake`                             | `@keyframes field-shake` animation applied to invalid form fields on submit                                                                                                                                                                                                                                                          |
| `.nav-active`                              | Applied by scroll-spy in `Navbar.astro` to highlight the link for the currently visible section. Sets the navy color, `font-weight: 600`, and a 2 px `bloq-blue` underline (`text-underline-offset: 6px`) so the active section reads clearly beyond color alone. Unlayered so it beats Tailwind utility colors without `!important` |
| `.copy-icon-stack` / `.copy-icon-layer`    | Stack the clipboard and check SVGs inside `#copy-email-btn` so they crossfade. The check icon (`#check-icon`) starts `opacity: 0; scale(0.5)`; adding `.is-copied` to the button fades/scales it in and the clipboard out over 200 ms. Disabled under `prefers-reduced-motion: reduce`                                               |
| `scrollbar-color` / `::-webkit-scrollbar*` | Themed scrollbars (bloq-navy thumb on a light-gray track) instead of the default OS gray, applied globally to `html` so it covers the page and any scrollable containers. A `prefers-color-scheme: dark` block swaps in a bloq-blue thumb on a bloq-dark track to match dark browser/OS chrome                                       |

### Scroll-triggered entrance animations

`Layout.astro` contains an `IntersectionObserver` (`<script is:inline>` before `</body>`; it has to stay inline, because module scripts run in order and one stalled file would leave the page blank below the hero) that adds `is-visible` to every `[data-animate]` element as it enters the viewport. A `js-ready` class on `<html>` (set by an `is:inline` script in `<head>`) gates the hidden state so content is always visible when JS is disabled. Stagger delays are set via inline `style="transition-delay: Nms"` on individual items inside loops; the observer clears each delay after 1 s so hover transitions on cards are not affected. Below `md` items stack one per row, so CSS drops the delays and shortens the fade to 0.4 s.

### Navbar behavior

- **Utility bar + sticky header:** `Navbar.astro` renders a thin navy utility bar (latest article from `src/lib/articles.ts`, email, socials; the "New on Medium:" prefix is hidden below `sm` so the headline fits; the whole message is one link) that scrolls away, then the `sticky top-0` header (60 px tall below `md`, 72 px above). Because the header is sticky rather than fixed, pages don't need top padding to clear it.
- **Scroll-aware shadow:** The `#site-header` starts borderless-shadow; the `header-scrolled` class adds a soft `box-shadow` after 10 px of scroll. Toggled by a passive `scroll` listener in `Navbar.astro`.
- **Mobile menu animation:** The mobile menu uses a `max-height` + `opacity` CSS transition (set inline on the element) instead of `display:none` toggling, giving a smooth slide open/close on tap. A small inline script notes a tap made before the navbar script loads (`data-tapped`), and the menu opens once it does. It is absolutely positioned under the header so it overlays the page: in flow, opening it mid-page made the browser adjust the scroll position, which tripped the close-on-scroll check. Both properties share the same `0.3s` duration so the slide and fade finish together. Its height is capped to the space under the header (`fitMenu()`) and it scrolls inside, so nothing is cut off on a phone in landscape. A `#menu-scrim` dims the page behind it and catches the closing tap, so that tap can't press a link underneath. Its links are `py-3.5 text-base` rows (over 48 px tall); the current section gets a tinted row and a dot (`#mobile-menu .nav-active`). The contact email and social links sit under the button, since the utility bar hides them on phones.
- **Mobile menu dismissal:** Besides link taps, the toggle and Escape, the menu closes on a tap outside it (on the scrim or header) and once the page scrolls more than 40 px from where it was opened (the threshold ignores mobile address-bar jitter). Rotating to `md` or wider also closes it.
- **Scroll-spy:** The same passive `scroll` listener also runs `updateScrollSpy()`, which measures every nav section plus `contact`, asks `getActiveSection()` in `src/lib/scrollSpy.ts`, and applies `.nav-active` to the `[data-section]` link for the lowest section whose top edge has crossed the navbar bottom (plus a 32 px buffer). It compares page positions rather than list order, because the client logo strip (`#clients`) sits right under the hero while its nav link comes last. The "Contact Us" CTA button intentionally has no `data-section` attribute so it is excluded. `updateScrollSpy()` also fires once on page load to handle deep-links.

### Server routes

| Route               | Purpose                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                    |
| ------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `POST /api/contact` | Checks honeypot, validates form data (object body, string fields, email format, max lengths 100/254/100/5000 for name/email/company/message, mirrored by `maxlength` in `ContactForm.astro`, and the optional `interest`, which must be empty or one of `INTERESTS` in `src/lib/contact.ts`; it's forwarded as "Not specified" when empty), then applies a per-IP courtesy limit (1 valid submission/min, released if Web3Forms fails; the 429 carries `Retry-After`) and proxies to Web3Forms. It waits 10 s for Web3Forms, then answers 504 with `UNCONFIRMED_MESSAGE`, since the message may still be delivered; other failures are 500. Failures are logged with the reason only, never the visitor's details. The limiter (`src/lib/rateLimit.ts`) lives in memory, so each serverless instance and cold start has its own copy: it does not stop a determined spammer or IP rotation. The real abuse guard has to be a Vercel Firewall rate-limit rule on `POST /api/contact` (configured in the Vercel dashboard, not in this repo) |
| `GET /og-image.png` | **Prerendered.** Generates the 1200×630 OG image at build time using **satori** + **@resvg/resvg-js**; fonts are fetched from jsDelivr and checked against pinned SHA-256 hashes (`FONT_SHA256`), so update those if the font URL changes. It must stay prerendered: as a runtime route it crashed on Vercel because satori's `harfbuzzjs/hb.wasm` isn't traced into the function bundle. Stick to glyphs in the Inter latin subset (no arrows)                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                            |
| `GET /hero-map.svg` | **Prerendered.** The hero map SVG, built from `src/lib/heroMap.ts`                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                         |
| `GET /llms.txt`     | **Prerendered.** Markdown summary of the site for AI agents, built from `src/lib/` data. Public information only                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                           |

### Contact form flow

`ContactForm.astro` handles client-side validation and submission entirely in its own `<script>` block. It posts JSON to `/api/contact`, shows a spinner and sets the form `inert` during submission (fields fade and lock, the button stays solid navy; on failure it unlocks before showing the error, so the alert is announced, and puts focus back where it was), and swaps the form out for a success state (which repeats the visitor's email address, picked service and message) on `{ success: true }`. The section also gets `.is-sent`, which switches the left panel from the pitch to "what happens next" with step 1 ticked (styles in `global.css`). Invalid fields get an icon and message, and focus moves to the first one. If sending fails, `#form-error` shows above the submit button (and scrolls into view) with the server's reason (in its `[data-error-text]` span) followed by an "Email us instead" link, so API messages shouldn't include the email address. That link is filled in with what the visitor typed (`emailFallbackHref`). It also fires a Vercel Analytics `track('contact_form_submitted')` event on success. On touch devices, Enter in a single-line field moves to the next one (iOS sends Enter for the keyboard's "next" key). The honeypot field (`name="website"`) is CSS-hidden (`.honeypot` class) rather than `display:none` so bots still fill it; the API silently returns 200 when it's non-empty.

Slow and failed sends: after 6 s the button says "Still sending…"; after `SUBMIT_TIMEOUT_MS` (20 s, keep it above the API's own 10 s wait) the form gives up. Timeouts and 504s come back `unconfirmed`, and the notice then says "We couldn't confirm your message was sent" rather than claiming it failed. `submitContactForm` always returns a message to show, with separate ones for offline, unreachable, 429 and server errors; after an offline failure an `online` event updates the notice. Progress is announced through `#send-status`, which sits outside the form because nothing inside an inert element is announced. On success, focus moves to the confirmation heading and it scrolls into view; "Send another message", or clicking a service row, calls `reopenForm()`.

Before the form script loads: an inline script after the form holds an early submit (`data-queued`), so the browser never puts the visitor's details in the URL. The form script sets `data-ready` and sends the held submit; if it doesn't arrive within 10 s an error shows. With JavaScript off, a `<noscript>` block hides the form and gives the email address.

The form sits in a split card: the left panel has the heading, a three-step "what happens next" list and the email box; the right has the fields plus an optional "What do you need?" picker (radio inputs styled as chips with `peer-checked`, options from `INTERESTS`; a "Clear" button appears once one is picked, since radios can't be unpicked; clicking a service row in `Services.astro` picks the option named in its `data-interest`). The picked option shows a line under the message field on what to include (`INTEREST_HINTS`), and a counter shows the length against `MAX_LENGTH.message`; `updateMessageHelp()` keeps both current, so call it after changing the picker from code. The email box shows `CONTACT_EMAIL` as a `mailto:` link alongside a **click-to-copy** button (`#copy-email-btn`). Clicking it calls `copyText(CONTACT_EMAIL)` (the Clipboard API), then toggles `.is-copied` on the button to crossfade the clipboard icon into a green checkmark (via `.copy-icon-stack`/`.copy-icon-layer`) and show a "Copied" label for 2 s before reverting. If the Clipboard API is unavailable or refuses, the handler selects the address and says so in place of "Prefer email?" (opening `mailto:` did nothing for people without a mail app).

### Hero map

The hero's D3 Mercator map of Southeast Asia is drawn entirely at build time; no map JavaScript ships to the browser. `src/lib/heroMap.ts` projects the 50m world-atlas countries (paths rounded to 1 decimal) and the city markers (Singapore, Bangkok, Manila, Ho Chi Minh, Kuala Lumpur, Yangon) into a fixed 600×520 box. `src/pages/hero-map.svg.ts` turns that into a static SVG styled for the light hero (navy country outlines on a pale fill, navy city dots ringed in blue). `Hero.astro` shows it as `<img src="/hero-map.svg" loading="lazy">` inside an `aspect-ratio: 600 / 520` container in a white "coverage map" card, in the `hidden lg:block` column. The lazy loading matters: browsers never fetch lazy images inside a `display:none` container, so phones and tablets skip the file. Each city gets an always-visible label pill placed with percentage `left`/`top` values from `heroMap.ts`, on the right of its dot unless the city sets `labelSide: 'left'` (Kuala Lumpur does, so it clears Singapore). The map card is `aria-hidden="true"`; a "Latest story" link card (the first entry in `src/lib/articles.ts`) overlaps its lower-left corner, which is why there is no Jakarta marker (it would sit under the card).

### Sticky mobile CTA

`MobileCta.astro` (homepage only) renders a `md:hidden` fixed bottom bar with a "Get in Touch" link to `#contact`. A passive scroll/resize listener shows it (removes `translate-y-full` and `inert`) only once the `[data-hero]` section has scrolled out of view and while the contact section's top is still below the viewport, so it never overlaps the form or footer. Bottom padding uses `env(safe-area-inset-bottom)`. Screens under 480 px tall (phones in landscape) skip the bar.

### Tests

Vitest runs in Node environment against `tests/**/*.test.ts`. The API test (`tests/api/contact.test.ts`) imports the `POST` handler directly and stubs `globalThis.fetch`, so no server is needed. `tests/lib/` unit-tests the extracted scroll-spy, contact form and rate-limit logic. Other test files cover SEO meta, accessibility, performance, mobile contracts, the legal pages, the hero map, and Astro config.

`tests/build.test.ts` checks the real build output (`.vercel/output`, `dist/client`), so it needs `npm run build` first. Locally it skips without a build; in CI (`CI` set) a missing build fails the run, and the workflow builds before testing.

Node is pinned in `.nvmrc` (CI reads it) and `engines` in `package.json` (Vercel reads it).
