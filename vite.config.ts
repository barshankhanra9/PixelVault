import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import fs from 'fs';
import path from 'path';
import { defineConfig, Plugin } from 'vite';
import { VitePWA } from 'vite-plugin-pwa';
import {
  EXAM_PRESETS_SEO,
  HOME_SEO,
  PRIVACY_SEO,
  SITE_URL,
  TOOLS_CATALOG,
  ToolMeta,
} from './src/types/tools';

function escapeHtmlAttr(val: string): string {
  return val
    .replace(/&/g, '&amp;')
    .replace(/"/g, '&quot;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

function replaceTagAttr(
  html: string,
  pattern: RegExp,
  replacement: string
): string {
  return pattern.test(html) ? html.replace(pattern, replacement) : html;
}

function buildRouteJsonLd(
  tool: ToolMeta | null,
  canonicalUrl: string,
  ogImageUrl: string,
  description: string
): string {
  if (tool) {
    return JSON.stringify({
      '@context': 'https://schema.org',
      '@graph': [
        {
          '@type': 'WebApplication',
          name: `${tool.title} — PixelVault`,
          url: canonicalUrl,
          image: ogImageUrl,
          applicationCategory: 'UtilitiesApplication',
          operatingSystem: 'All',
          description,
          offers: {
            '@type': 'Offer',
            price: '0',
            priceCurrency: 'INR',
          },
        },
        {
          '@type': 'FAQPage',
          mainEntity: tool.faqs.map((faq) => ({
            '@type': 'Question',
            name: faq.question,
            acceptedAnswer: {
              '@type': 'Answer',
              text: faq.answer,
            },
          })),
        },
      ],
    });
  }

  return JSON.stringify({
    '@context': 'https://schema.org',
    '@type': 'WebApplication',
    name: 'PixelVault',
    url: canonicalUrl,
    image: ogImageUrl,
    applicationCategory: 'UtilitiesApplication',
    operatingSystem: 'All',
    description,
    offers: {
      '@type': 'Offer',
      price: '0',
      priceCurrency: 'INR',
    },
  });
}

function injectRouteSeoIntoHtml(
  baseHtml: string,
  routePath: string,
  title: string,
  description: string,
  ogImagePath: string,
  tool: ToolMeta | null
): string {
  const normalizedPath = routePath === '/' ? '/' : routePath.replace(/\/+$/, '');
  const canonicalUrl = `${SITE_URL}${normalizedPath}`;
  const ogImageUrl = `${SITE_URL}${ogImagePath}`;

  let html = baseHtml;
  html = replaceTagAttr(html, /<title>[\s\S]*?<\/title>/i, `<title>${escapeHtmlAttr(title)}</title>`);
  html = replaceTagAttr(
    html,
    /<meta\s+name="description"[\s\S]*?\/>/i,
    `<meta name="description" content="${escapeHtmlAttr(description)}" />`
  );
  html = replaceTagAttr(
    html,
    /<meta\s+property="og:title"[\s\S]*?\/>/i,
    `<meta property="og:title" content="${escapeHtmlAttr(title)}" />`
  );
  html = replaceTagAttr(
    html,
    /<meta\s+property="og:description"[\s\S]*?\/>/i,
    `<meta property="og:description" content="${escapeHtmlAttr(description)}" />`
  );
  html = replaceTagAttr(
    html,
    /<meta\s+property="og:url"[\s\S]*?\/>/i,
    `<meta property="og:url" content="${escapeHtmlAttr(canonicalUrl)}" />`
  );
  html = replaceTagAttr(
    html,
    /<meta\s+property="og:image"[\s\S]*?\/>/i,
    `<meta property="og:image" content="${escapeHtmlAttr(ogImageUrl)}" />`
  );
  html = replaceTagAttr(
    html,
    /<meta\s+name="twitter:title"[\s\S]*?\/>/i,
    `<meta name="twitter:title" content="${escapeHtmlAttr(title)}" />`
  );
  html = replaceTagAttr(
    html,
    /<meta\s+name="twitter:description"[\s\S]*?\/>/i,
    `<meta name="twitter:description" content="${escapeHtmlAttr(description)}" />`
  );
  html = replaceTagAttr(
    html,
    /<meta\s+name="twitter:image"[\s\S]*?\/>/i,
    `<meta name="twitter:image" content="${escapeHtmlAttr(ogImageUrl)}" />`
  );

  // Inject or update canonical link cleanly
  const canonicalTag = `<link rel="canonical" href="${escapeHtmlAttr(canonicalUrl)}" />`;
  if (/<link\s+rel="canonical"[\s\S]*?\/>/i.test(html)) {
    html = html.replace(/<link\s+rel="canonical"[\s\S]*?\/>/i, canonicalTag);
  } else {
    html = html.replace('</head>', `    ${canonicalTag}\n  </head>`);
  }

  const jsonLd = buildRouteJsonLd(tool, canonicalUrl, ogImageUrl, description);
  html = replaceTagAttr(
    html,
    /<script\s+type="application\/ld\+json"\s+id="pv-jsonld">[\s\S]*?<\/script>/i,
    `<script type="application/ld+json" id="pv-jsonld">${jsonLd}</script>`
  );

  return html;
}

/**
 * Generates static HTML entry points (dist/<route>/index.html) for every tool route
 * and /privacy at build time so WhatsApp, X, LinkedIn, and Google crawlers receive
 * exact hard-coded OpenGraph/Twitter meta tags without executing JavaScript.
 */
function generateStaticSeoRoutesPlugin(): Plugin {
  return {
    name: 'generate-static-seo-routes',
    apply: 'build',
    closeBundle(error?: Error): void {
      if (error) return;
      const distDir = path.resolve(__dirname, 'dist');
      const rootHtmlPath = path.join(distDir, 'index.html');
      if (!fs.existsSync(rootHtmlPath)) return;

      const baseHtml = fs.readFileSync(rootHtmlPath, 'utf-8');

      // Ensure dist/index.html has canonical + exact HOME_SEO metadata
      const homeHtml = injectRouteSeoIntoHtml(
        baseHtml,
        HOME_SEO.path,
        HOME_SEO.title,
        HOME_SEO.description,
        HOME_SEO.ogImage,
        null
      );
      fs.writeFileSync(rootHtmlPath, homeHtml, 'utf-8');

      // Write dist/<tool>/index.html for all 18 tools
      for (const tool of TOOLS_CATALOG) {
        const slug = tool.path.replace(/^\/+|\/+$/g, '');
        if (!slug) continue;
        const routeDir = path.join(distDir, slug);
        fs.mkdirSync(routeDir, { recursive: true });
        const routeHtml = injectRouteSeoIntoHtml(
          baseHtml,
          tool.path,
          tool.seoTitle,
          tool.seoDescription,
          tool.ogImage,
          tool
        );
        fs.writeFileSync(path.join(routeDir, 'index.html'), routeHtml, 'utf-8');
      }

      // Write dist/exam-presets/index.html
      const examPresetsDir = path.join(distDir, 'exam-presets');
      fs.mkdirSync(examPresetsDir, { recursive: true });
      const examPresetsHtml = injectRouteSeoIntoHtml(
        baseHtml,
        EXAM_PRESETS_SEO.path,
        EXAM_PRESETS_SEO.title,
        EXAM_PRESETS_SEO.description,
        EXAM_PRESETS_SEO.ogImage,
        null
      );
      fs.writeFileSync(path.join(examPresetsDir, 'index.html'), examPresetsHtml, 'utf-8');

      // Write dist/privacy/index.html
      const privacyDir = path.join(distDir, 'privacy');
      fs.mkdirSync(privacyDir, { recursive: true });
      const privacyHtml = injectRouteSeoIntoHtml(
        baseHtml,
        PRIVACY_SEO.path,
        PRIVACY_SEO.title,
        PRIVACY_SEO.description,
        PRIVACY_SEO.ogImage,
        null
      );
      fs.writeFileSync(path.join(privacyDir, 'index.html'), privacyHtml, 'utf-8');
    },
  };
}

export default defineConfig(() => {
  return {
    plugins: [
      react(),
      tailwindcss(),
      VitePWA({
        registerType: 'prompt',
        manifest: false,
        includeAssets: [
          'icon.svg',
          'manifest.json',
          'apple-touch-icon.png',
          'pwa-192x192.png',
          'pwa-512x512.png',
          'pwa-maskable-512x512.png',
          'robots.txt',
          'sitemap.xml',
        ],
        workbox: {
          globPatterns: ['**/*.{js,mjs,css,html,ico,png,svg,woff,woff2,json}'],
          globIgnores: ['og/**'],
          maximumFileSizeToCacheInBytes: 5 * 1024 * 1024,
          navigateFallback: '/index.html',
          navigateFallbackDenylist: [/^\/sitemap\.xml$/, /^\/robots\.txt$/, /^\/og\/.*\.png$/],
          runtimeCaching: [
            {
              urlPattern: /^https:\/\/fonts\.googleapis\.com\/.*/i,
              handler: 'CacheFirst',
              options: {
                cacheName: 'google-fonts-cache',
                expiration: {
                  maxEntries: 10,
                  maxAgeSeconds: 60 * 60 * 24 * 365,
                },
                cacheableResponse: {
                  statuses: [0, 200],
                },
              },
            },
            {
              urlPattern: /^https:\/\/fonts\.gstatic\.com\/.*/i,
              handler: 'CacheFirst',
              options: {
                cacheName: 'gstatic-fonts-cache',
                expiration: {
                  maxEntries: 10,
                  maxAgeSeconds: 60 * 60 * 24 * 365,
                },
                cacheableResponse: {
                  statuses: [0, 200],
                },
              },
            },
          ],
        },
        devOptions: {
          enabled: true,
          type: 'module',
        },
      }),
      generateStaticSeoRoutesPlugin(),
      // Copies src/assets into dist/ so root-relative URLs like
      // "/src/assets/images/..." (e.g. generate_image output) still resolve
      // in production builds. Do not remove.
      {
        name: 'copy-unbundled-src-assets',
        apply: 'build',
        closeBundle(error?: Error): void {
          if (error) {
            return;
          }
          const distDir = path.resolve(__dirname, 'dist');
          const srcAssets = path.resolve(__dirname, 'src/assets');
          const distAssets = path.resolve(distDir, 'src/assets');
          if (fs.existsSync(distDir) && fs.existsSync(srcAssets)) {
            fs.cpSync(srcAssets, distAssets, { recursive: true, force: true });
          }
        },
      },
    ],
    resolve: {
      alias: {
        '@': path.resolve(__dirname, '.'),
      },
    },
    server: {
      // HMR is disabled in AI Studio via DISABLE_HMR env var.
      // Do not modify—file watching is disabled to prevent flickering during agent edits.
      hmr: process.env.DISABLE_HMR !== 'true',
      // Disable file watching when DISABLE_HMR is true to save CPU during agent edits.
      watch: process.env.DISABLE_HMR === 'true' ? null : {},
    },
  };
});
