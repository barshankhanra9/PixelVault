import {
  EXAM_PRESETS_SEO,
  HOME_SEO,
  PRIVACY_SEO,
  ToolMeta,
  getToolByPath,
} from '../types/tools';

function setMetaTag(selector: string, attr: 'name' | 'property', key: string, value: string) {
  let el = document.querySelector<HTMLMetaElement>(selector);
  if (!el) {
    el = document.createElement('meta');
    el.setAttribute(attr, key);
    document.head.appendChild(el);
  }
  el.setAttribute('content', value);
}

function setCanonicalLink(url: string) {
  let link = document.querySelector<HTMLLinkElement>('link[rel="canonical"]');
  if (!link) {
    link = document.createElement('link');
    link.setAttribute('rel', 'canonical');
    document.head.appendChild(link);
  }
  link.setAttribute('href', url);
}

function updateJsonLd(tool: ToolMeta | null, canonicalUrl: string, ogImageUrl: string) {
  let script = document.getElementById('pv-jsonld') as HTMLScriptElement | null;
  if (!script) {
    script = document.createElement('script');
    script.id = 'pv-jsonld';
    script.type = 'application/ld+json';
    document.head.appendChild(script);
  }

  if (tool) {
    const schema = {
      '@context': 'https://schema.org',
      '@graph': [
        {
          '@type': 'WebApplication',
          name: `${tool.title} — PixelVault`,
          url: canonicalUrl,
          image: ogImageUrl,
          applicationCategory: 'UtilitiesApplication',
          operatingSystem: 'All',
          description: tool.seoDescription,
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
    };
    script.textContent = JSON.stringify(schema);
  } else {
    const schema = {
      '@context': 'https://schema.org',
      '@type': 'WebApplication',
      name: 'PixelVault',
      url: canonicalUrl,
      image: ogImageUrl,
      applicationCategory: 'UtilitiesApplication',
      operatingSystem: 'All',
      description: HOME_SEO.description,
      offers: {
        '@type': 'Offer',
        price: '0',
        priceCurrency: 'INR',
      },
    };
    script.textContent = JSON.stringify(schema);
  }
}

export function applyRouteSeo(pathname: string): void {
  if (typeof window === 'undefined' || typeof document === 'undefined') return;

  const cleanPath = pathname.replace(/\/+$/, '') || '/';
  const tool = getToolByPath(cleanPath);

  let title = HOME_SEO.title;
  let description = HOME_SEO.description;
  let ogImagePath = HOME_SEO.ogImage;

  if (tool) {
    title = tool.seoTitle;
    description = tool.seoDescription;
    ogImagePath = tool.ogImage;
  } else if (cleanPath === '/exam-presets') {
    title = EXAM_PRESETS_SEO.title;
    description = EXAM_PRESETS_SEO.description;
    ogImagePath = EXAM_PRESETS_SEO.ogImage;
  } else if (cleanPath === '/privacy') {
    title = PRIVACY_SEO.title;
    description = PRIVACY_SEO.description;
    ogImagePath = PRIVACY_SEO.ogImage;
  }

  const canonicalUrl = `${window.location.origin}${cleanPath}`;
  const ogImageUrl = `${window.location.origin}${ogImagePath}`;

  document.title = title;
  setMetaTag('meta[name="description"]', 'name', 'description', description);
  setMetaTag('meta[property="og:title"]', 'property', 'og:title', title);
  setMetaTag('meta[property="og:description"]', 'property', 'og:description', description);
  setMetaTag('meta[property="og:url"]', 'property', 'og:url', canonicalUrl);
  setMetaTag('meta[property="og:image"]', 'property', 'og:image', ogImageUrl);
  setMetaTag('meta[property="og:image:width"]', 'property', 'og:image:width', '1200');
  setMetaTag('meta[property="og:image:height"]', 'property', 'og:image:height', '630');
  setMetaTag('meta[name="twitter:card"]', 'name', 'twitter:card', 'summary_large_image');
  setMetaTag('meta[name="twitter:title"]', 'name', 'twitter:title', title);
  setMetaTag('meta[name="twitter:description"]', 'name', 'twitter:description', description);
  setMetaTag('meta[name="twitter:image"]', 'name', 'twitter:image', ogImageUrl);
  setCanonicalLink(canonicalUrl);
  updateJsonLd(tool, canonicalUrl, ogImageUrl);
}
