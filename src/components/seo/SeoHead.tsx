import { useEffect } from 'react';
import { APP_ROUTES, OG_IMAGE_URL, PRODUCTION_BASE_URL } from '../../lib/routes';
import { HELP_FAQ_ITEMS } from '../screens/PublicPages';
import type { NavSection } from '../../types/workspace';

function upsertMetaTag(
  selector: string,
  attrName: 'name' | 'property',
  attrValue: string,
  content: string
): void {
  let el = document.head.querySelector<HTMLMetaElement>(selector);
  if (!el) {
    el = document.createElement('meta');
    el.setAttribute(attrName, attrValue);
    document.head.appendChild(el);
  }
  el.setAttribute('content', content);
}

function upsertCanonicalLink(href: string | null): void {
  const existing = document.head.querySelector<HTMLLinkElement>('link[rel="canonical"]');
  if (!href) {
    existing?.remove();
    return;
  }
  const link = existing ?? document.createElement('link');
  link.setAttribute('rel', 'canonical');
  link.setAttribute('href', href);
  if (!existing) {
    document.head.appendChild(link);
  }
}

function upsertDynamicJsonLd(payload: Record<string, unknown> | null): void {
  const id = 'pixora-route-jsonld';
  const existing = document.getElementById(id);
  if (!payload) {
    existing?.remove();
    return;
  }
  const script = existing ?? document.createElement('script');
  script.id = id;
  script.setAttribute('type', 'application/ld+json');
  script.textContent = JSON.stringify(payload);
  if (!existing) {
    document.head.appendChild(script);
  }
}

export function SeoHead({
  section,
  isEditorOpen,
}: {
  section: NavSection;
  isEditorOpen: boolean;
}) {
  useEffect(() => {
    const route = APP_ROUTES[section] ?? APP_ROUTES.home;
    const isPrivate = isEditorOpen || !route.indexable;
    const title = isEditorOpen ? 'Design Editor – PIXORA STUDIO' : route.title;
    const description = route.description;
    const canonicalUrl = `${PRODUCTION_BASE_URL}${route.path}`;

    document.title = title;
    upsertMetaTag('meta[name="description"]', 'name', 'description', description);
    upsertMetaTag(
      'meta[name="robots"]',
      'name',
      'robots',
      isPrivate ? 'noindex, nofollow' : 'index, follow'
    );
    upsertMetaTag('meta[property="og:type"]', 'property', 'og:type', 'website');
    upsertMetaTag('meta[property="og:title"]', 'property', 'og:title', title);
    upsertMetaTag('meta[property="og:description"]', 'property', 'og:description', description);
    upsertMetaTag('meta[property="og:url"]', 'property', 'og:url', canonicalUrl);
    upsertMetaTag('meta[property="og:site_name"]', 'property', 'og:site_name', 'PIXORA STUDIO');
    upsertMetaTag('meta[property="og:image"]', 'property', 'og:image', OG_IMAGE_URL);
    upsertMetaTag(
      'meta[property="og:image:alt"]',
      'property',
      'og:image:alt',
      'PIXORA STUDIO browser design editor showing an editable boutique poster, brand color swatches, and alignment guides'
    );
    upsertMetaTag('meta[name="twitter:card"]', 'name', 'twitter:card', 'summary_large_image');
    upsertMetaTag('meta[name="twitter:title"]', 'name', 'twitter:title', title);
    upsertMetaTag('meta[name="twitter:description"]', 'name', 'twitter:description', description);
    upsertMetaTag('meta[name="twitter:image"]', 'name', 'twitter:image', OG_IMAGE_URL);
    upsertCanonicalLink(isPrivate ? null : canonicalUrl);

    if (!isPrivate && (section === 'help' || section === 'home')) {
      const items = section === 'home' ? HELP_FAQ_ITEMS.slice(0, 5) : HELP_FAQ_ITEMS;
      upsertDynamicJsonLd({
        '@context': 'https://schema.org',
        '@type': 'FAQPage',
        mainEntity: items.map((item) => ({
          '@type': 'Question',
          name: item.question,
          acceptedAnswer: {
            '@type': 'Answer',
            text: item.answer,
          },
        })),
      });
    } else if (!isPrivate && section === 'templates') {
      upsertDynamicJsonLd({
        '@context': 'https://schema.org',
        '@type': 'CollectionPage',
        name: 'PIXORA STUDIO Editable Design Templates',
        description,
        url: canonicalUrl,
      });
    } else {
      upsertDynamicJsonLd(null);
    }
  }, [section, isEditorOpen]);

  return null;
}
