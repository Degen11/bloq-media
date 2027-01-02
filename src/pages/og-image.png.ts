import type { APIRoute } from 'astro';
import satori from 'satori';
import sharp from 'sharp';
import { Resvg } from '@resvg/resvg-js';
import { readFile } from 'node:fs/promises';
import { MAP_HEIGHT, MAP_WIDTH, cities, countries } from '@lib/heroMap';
import { BRAND } from '@lib/site';

// Render once at build time and serve the PNG as a static file. As a runtime
// route it crashed on Vercel: satori's harfbuzz WASM file isn't traced into the
// serverless bundle, so every request returned a 500 and shares had no image.
export const prerender = true;

const WIDTH = 1200;
const HEIGHT = 630;

// Light-hero colors from `@theme` in global.css (bloq-tint and bloq-slate)
const TINT = '#E6EFF9';
const SLATE = '#44506A';

// The three blues of the logo's ribbon
const RIBBON = { light: BRAND.blue, mid: '#0071BC', deep: '#004BA7' };

// Country fills by ISO code, chosen so no two land neighbors share a blue
const COUNTRY_FILL: Record<number, string> = {
  96: RIBBON.deep, // Brunei
  104: RIBBON.light, // Myanmar
  116: RIBBON.mid, // Cambodia
  360: RIBBON.mid, // Indonesia
  418: RIBBON.light, // Laos
  458: RIBBON.light, // Malaysia
  608: RIBBON.deep, // Philippines
  626: RIBBON.light, // Timor-Leste
  702: RIBBON.deep, // Singapore
  704: RIBBON.deep, // Vietnam
  764: RIBBON.deep, // Thailand
};

// The map runs off the right edge, which only trims eastern Indonesia
const MAP_SCALE = 1.2;
const MAP_LEFT = 622;
const MAP_TOP = 4;

const LOGO_WIDTH = 260;
const LOGO_HEIGHT = 52;

// Paths are relative to the project root, like the fonts in astro.config.mjs
const loadFont = (weight: number) =>
  readFile(
    `./node_modules/@fontsource/plus-jakarta-sans/files/plus-jakarta-sans-latin-${weight}-normal.woff2`,
  );

const dataUri = (type: string, data: Buffer) => `data:${type};base64,${data.toString('base64')}`;

function mapSvg(): string {
  const shapes = countries
    .map(
      ({ id, d }) =>
        `<path d="${d}" fill="${COUNTRY_FILL[id]}" stroke="${TINT}" stroke-width="1.2" stroke-linejoin="round"/>`,
    )
    .join('');
  const markers = cities
    .map(
      ({ x, y }) =>
        `<circle cx="${x}" cy="${y}" r="6" fill="#fff" stroke="${BRAND.dark}" stroke-width="3"/>`,
    )
    .join('');
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${MAP_WIDTH} ${MAP_HEIGHT}" width="${MAP_WIDTH}" height="${MAP_HEIGHT}">${shapes}${markers}</svg>`;
}

const text = (children: string, style: Record<string, string | number>) => ({
  type: 'div',
  props: { style, children },
});

export const GET: APIRoute = async () => {
  const [extraBold, semiBold, logo] = await Promise.all([
    loadFont(800),
    loadFont(600),
    // The source file is 5747 px wide; shrink it here for a clean result
    sharp('./src/assets/logo.png')
      .resize(LOGO_WIDTH * 2)
      .png()
      .toBuffer(),
  ]);

  const svg = await satori(
    {
      type: 'div',
      props: {
        style: {
          width: '100%',
          height: '100%',
          boxSizing: 'border-box', // or the padding pushes the last line off the canvas
          display: 'flex',
          flexDirection: 'column',
          justifyContent: 'space-between',
          backgroundColor: TINT,
          padding: '64px 68px',
          fontFamily: 'Plus Jakarta Sans',
        },
        children: [
          {
            type: 'img',
            props: {
              src: dataUri('image/svg+xml', Buffer.from(mapSvg())),
              width: MAP_WIDTH * MAP_SCALE,
              height: MAP_HEIGHT * MAP_SCALE,
              style: { position: 'absolute', left: MAP_LEFT, top: MAP_TOP },
            },
          },
          {
            type: 'img',
            props: { src: dataUri('image/png', logo), width: LOGO_WIDTH, height: LOGO_HEIGHT },
          },
          {
            type: 'div',
            props: {
              style: { display: 'flex', flexDirection: 'column' },
              children: [
                ...['Shaping tech', 'narratives in', 'Southeast Asia'].map((line) =>
                  text(line, {
                    color: BRAND.dark,
                    fontSize: 80,
                    fontWeight: 800,
                    lineHeight: 1.06,
                    letterSpacing: '-0.035em',
                  }),
                ),
                text('Tech and blockchain news and marketing', {
                  color: SLATE,
                  fontSize: 27,
                  fontWeight: 600,
                  marginTop: 24,
                }),
              ],
            },
          },
        ],
      },
    },
    {
      width: WIDTH,
      height: HEIGHT,
      fonts: [
        { name: 'Plus Jakarta Sans', data: extraBold, weight: 800, style: 'normal' },
        { name: 'Plus Jakarta Sans', data: semiBold, weight: 600, style: 'normal' },
      ],
    },
  );

  const png = new Resvg(svg).render().asPng();

  return new Response(new Uint8Array(png), {
    headers: {
      'Content-Type': 'image/png',
      'Cache-Control': 'public, max-age=31536000, immutable',
    },
  });
};
