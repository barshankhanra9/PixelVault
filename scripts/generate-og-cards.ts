import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { Resvg } from '@resvg/resvg-js';
import {
  EXAM_PRESETS_SEO,
  HOME_SEO,
  SITE_URL,
  TOOLS_CATALOG,
  ToolCategory,
} from '../src/types/tools';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT_DIR = path.resolve(__dirname, '..');
const OUT_DIR = path.join(ROOT_DIR, 'public', 'og');

const FONT_FILES = [
  '/usr/share/fonts/truetype/noto/NotoSansDisplay-Bold.ttf',
  '/usr/share/fonts/truetype/noto/NotoSansDisplay-Regular.ttf',
  '/usr/share/fonts/truetype/jetbrains-mono/JetBrainsMono-Bold.ttf',
  '/usr/share/fonts/truetype/jetbrains-mono/JetBrainsMono-Medium.ttf',
].filter((p) => fs.existsSync(p));

const CATEGORY_HEX: Record<ToolCategory, string> = {
  image: '#10B981',
  exam: '#F59E0B',
  pdf: '#F43F5E',
  social: '#8B5CF6',
};

function escapeXml(str: string): string {
  return str
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

function wrapLines(text: string, maxCharsPerLine: number, maxLines: number): string[] {
  const words = text.trim().split(/\s+/);
  const lines: string[] = [];
  let current = '';

  for (const word of words) {
    const candidate = current ? `${current} ${word}` : word;
    if (candidate.length <= maxCharsPerLine) {
      current = candidate;
    } else {
      if (current) lines.push(current);
      current = word;
      if (lines.length === maxLines - 1) {
        // Keep adding only if remaining fits
      }
    }
  }
  if (current) lines.push(current);

  if (lines.length > maxLines) {
    const clipped = lines.slice(0, maxLines);
    const last = clipped[maxLines - 1];
    clipped[maxLines - 1] = last.length > maxCharsPerLine - 1 ? `${last.slice(0, maxCharsPerLine - 2)}…` : `${last}…`;
    return clipped;
  }
  return lines;
}

interface CardSpec {
  filename: string;
  routePath: string;
  categoryLabel: string;
  accentHex: string;
  title: string;
  subtitle: string;
  metaPill: string;
}

function renderCardSvg(spec: CardSpec): string {
  const titleLines = wrapLines(spec.title, 26, 2);
  const subtitleLines = wrapLines(spec.subtitle, 56, 2);

  const titleFontSize = titleLines.length > 1 ? 62 : 68;
  const titleStartY = titleLines.length > 1 ? 286 : 312;
  const titleLineHeight = 76;

  const subStartY = titleStartY + (titleLines.length - 1) * titleLineHeight + 56;
  const subLineHeight = 40;

  const pillWidth = Math.max(190, spec.categoryLabel.length * 14 + 48);
  const routeDisplay = spec.routePath === '/' ? 'pixelvault.app' : `pixelvault${spec.routePath}`;
  const routePillWidth = Math.max(190, routeDisplay.length * 11.5 + 42);

  // Subtle architectural grid lines
  const gridLines: string[] = [];
  for (let x = 60; x < 1200; x += 60) {
    gridLines.push(`<line x1="${x}" y1="0" x2="${x}" y2="630" stroke="#1E293B" stroke-width="1" stroke-opacity="0.34" />`);
  }
  for (let y = 60; y < 630; y += 60) {
    gridLines.push(`<line x1="0" y1="${y}" x2="1200" y2="${y}" stroke="#1E293B" stroke-width="1" stroke-opacity="0.34" />`);
  }

  return `<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="630" viewBox="0 0 1200 630">
  <defs>
    <radialGradient id="topGlow" cx="88%" cy="14%" r="55%">
      <stop offset="0%" stop-color="${spec.accentHex}" stop-opacity="0.28"/>
      <stop offset="55%" stop-color="${spec.accentHex}" stop-opacity="0.06"/>
      <stop offset="100%" stop-color="#0B0F19" stop-opacity="0"/>
    </radialGradient>
    <radialGradient id="botGlow" cx="12%" cy="92%" r="52%">
      <stop offset="0%" stop-color="#6366F1" stop-opacity="0.22"/>
      <stop offset="65%" stop-color="#6366F1" stop-opacity="0.04"/>
      <stop offset="100%" stop-color="#0B0F19" stop-opacity="0"/>
    </radialGradient>
  </defs>

  <!-- Midnight Slate Base -->
  <rect width="1200" height="630" fill="#0B0F19"/>
  <rect width="1200" height="630" fill="url(#topGlow)"/>
  <rect width="1200" height="630" fill="url(#botGlow)"/>

  <!-- Subtle Geometric Grid -->
  <g>${gridLines.join('')}</g>

  <!-- Right-side Geometric Pixel Mosaic Accent -->
  <g opacity="0.24">
    <rect x="970" y="138" width="44" height="44" rx="10" fill="${spec.accentHex}"/>
    <rect x="1028" y="138" width="44" height="44" rx="10" fill="#334155"/>
    <rect x="1086" y="138" width="44" height="44" rx="10" fill="#1E293B"/>
    <rect x="1028" y="196" width="44" height="44" rx="10" fill="${spec.accentHex}"/>
    <rect x="1086" y="196" width="44" height="44" rx="10" fill="#475569"/>
    <rect x="1086" y="254" width="44" height="44" rx="10" fill="${spec.accentHex}"/>
  </g>

  <!-- Crisp Inset Border -->
  <rect x="24" y="24" width="1152" height="582" rx="28" fill="none" stroke="#1E293B" stroke-width="2"/>
  <rect x="24" y="24" width="1152" height="6" rx="3" fill="${spec.accentHex}" fill-opacity="0.75"/>

  <!-- Header Row: PixelVault Brand Mark + Route Pill -->
  <g transform="translate(68, 62)">
    <rect x="0" y="0" width="52" height="52" rx="14" fill="#131A2A" stroke="#334155" stroke-width="2"/>
    <rect x="10" y="10" width="14" height="14" rx="4" fill="#10B981"/>
    <rect x="28" y="10" width="14" height="14" rx="4" fill="#F59E0B"/>
    <rect x="10" y="28" width="14" height="14" rx="4" fill="#F43F5E"/>
    <rect x="28" y="28" width="14" height="14" rx="4" fill="#8B5CF6"/>

    <text x="68" y="36" fill="#F8FAFC" font-family="Noto Sans Display" font-size="30" font-weight="700" letter-spacing="-0.5">PixelVault</text>
  </g>

  <!-- Right Route Badge -->
  <g transform="translate(${1132 - routePillWidth}, 68)">
    <rect x="0" y="0" width="${routePillWidth}" height="40" rx="20" fill="#131A2A" stroke="#334155" stroke-width="1.5"/>
    <text x="${routePillWidth / 2}" y="26" text-anchor="middle" fill="#94A3B8" font-family="JetBrains Mono" font-size="16" font-weight="500">${escapeXml(routeDisplay)}</text>
  </g>

  <!-- Color-Coded Category Pill -->
  <g transform="translate(68, 168)">
    <rect x="0" y="0" width="${pillWidth}" height="42" rx="21" fill="${spec.accentHex}" fill-opacity="0.16" stroke="${spec.accentHex}" stroke-opacity="0.55" stroke-width="1.5"/>
    <circle cx="24" cy="21" r="5" fill="${spec.accentHex}"/>
    <text x="40" y="27" fill="${spec.accentHex}" font-family="JetBrains Mono" font-size="16" font-weight="700" letter-spacing="1.2">${escapeXml(spec.categoryLabel)}</text>
  </g>

  <!-- Display Headline -->
  ${titleLines
    .map(
      (line, i) =>
        `<text x="68" y="${titleStartY + i * titleLineHeight}" fill="#FFFFFF" font-family="Noto Sans Display" font-size="${titleFontSize}" font-weight="700" letter-spacing="-1.2">${escapeXml(line)}</text>`
    )
    .join('\n  ')}

  <!-- Benefit Subtitle -->
  ${subtitleLines
    .map(
      (line, i) =>
        `<text x="68" y="${subStartY + i * subLineHeight}" fill="#CBD5E1" font-family="Noto Sans Display" font-size="27" font-weight="400">${escapeXml(line)}</text>`
    )
    .join('\n  ')}

  <!-- Bottom Divider & Footer Trust Badge -->
  <line x1="68" y1="506" x2="1132" y2="506" stroke="#1E293B" stroke-width="1.5"/>

  <g transform="translate(68, 528)">
    <rect x="0" y="0" width="520" height="48" rx="14" fill="#131A2A" stroke="#10B981" stroke-opacity="0.45" stroke-width="1.5"/>
    <circle cx="26" cy="24" r="6" fill="#10B981"/>
    <text x="44" y="30" fill="#E2E8F0" font-family="Noto Sans Display" font-size="20" font-weight="700">PixelVault • 100% Private &amp; Browser-Only</text>
  </g>

  <text x="1132" y="558" text-anchor="end" fill="#94A3B8" font-family="JetBrains Mono" font-size="18" font-weight="700">${escapeXml(spec.metaPill)}</text>
</svg>`;
}

function main() {
  fs.mkdirSync(OUT_DIR, { recursive: true });

  const specs: CardSpec[] = [
    {
      filename: path.basename(HOME_SEO.ogImage),
      routePath: HOME_SEO.path,
      categoryLabel: `${TOOLS_CATALOG.length} OFFLINE UTILITIES`,
      accentHex: '#10B981',
      title: HOME_SEO.ogTitle,
      subtitle: HOME_SEO.ogSubtitle,
      metaPill: 'ZERO UPLOADS · OFFLINE PWA',
    },
    {
      filename: path.basename(EXAM_PRESETS_SEO.ogImage),
      routePath: EXAM_PRESETS_SEO.path,
      categoryLabel: 'EXAM PORTAL DIRECTORY',
      accentHex: '#F59E0B',
      title: EXAM_PRESETS_SEO.ogTitle,
      subtitle: EXAM_PRESETS_SEO.ogSubtitle,
      metaPill: 'UPSC · SSC · IBPS · NEET',
    },
    ...TOOLS_CATALOG.map((tool) => ({
      filename: path.basename(tool.ogImage),
      routePath: tool.path,
      categoryLabel: tool.categoryLabel,
      accentHex: CATEGORY_HEX[tool.category],
      title: tool.ogTitle,
      subtitle: tool.ogSubtitle,
      metaPill: tool.metaLabel.toUpperCase(),
    })),
  ];

  for (const spec of specs) {
    const svg = renderCardSvg(spec);
    const resvg = new Resvg(svg, {
      fitTo: { mode: 'width', value: 1200 },
      font: {
        fontFiles: FONT_FILES,
        loadSystemFonts: false,
        defaultFontFamily: 'Noto Sans Display',
      },
    });
    const pngBuffer = resvg.render().asPng();
    const outPath = path.join(OUT_DIR, spec.filename);
    fs.writeFileSync(outPath, pngBuffer);
    console.log(`Generated ${path.relative(ROOT_DIR, outPath)} (${Math.round(pngBuffer.byteLength / 1024)} KB)`);
  }

  console.log(`Done generating ${specs.length} OG social cards under ${SITE_URL}/og/`);
}

main();
