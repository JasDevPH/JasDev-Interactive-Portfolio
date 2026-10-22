import type { Project } from '@jasdev/contracts';
import type { Metadata } from 'next';

import { profile, skillGroups } from '@/lib/profile';
import { site } from '@/lib/site';

const base = () => site.url.replace(/\/+$/, '');
const absolute = (path: string) => (path.startsWith('http') ? path : `${base()}${path}`);

/**
 * Meta descriptions are cut at about 160 characters in search results: trim at a word
 * boundary and add an ellipsis instead of letting Google cut mid-word.
 */
export function metaDescription(text: string, max = 158): string {
  const clean = text.replace(/\s+/g, ' ').trim();
  if (clean.length <= max) return clean;
  const cut = clean.slice(0, max - 1);
  return `${cut.slice(0, cut.lastIndexOf(' ')).replace(/[,;:.\s]+$/, '')}…`;
}

/** The site-wide social preview (app/opengraph-image.tsx). */
export const DEFAULT_OG_IMAGE = {
  url: '/opengraph-image',
  width: 1200,
  height: 630,
  alt: `${site.name} · ${site.role}`,
};

/**
 * Metadata for one page: title, description, canonical URL and a matching social preview.
 * Next.js replaces (not merges) the parent's openGraph/twitter objects, so every page passes
 * its own; otherwise previews would show the home page's title and URL.
 */
export function pageMetadata({
  title,
  description,
  path,
  type = 'website',
  image,
}: {
  /** Page title; the layout template adds " · Jay Arnon Sinahunon". Omit for the home page. */
  title?: string;
  description: string;
  path: string;
  type?: 'website' | 'article' | 'profile';
  image?: { url: string; alt: string; width?: number; height?: number };
}): Metadata {
  const fullTitle = title ? `${title} · ${site.name}` : `${site.name} · ${site.role}`;
  const images = [image ?? DEFAULT_OG_IMAGE];
  return {
    ...(title ? { title } : {}),
    description,
    alternates: { canonical: path },
    openGraph: {
      type,
      siteName: site.name,
      locale: 'en_US',
      title: fullTitle,
      description,
      url: path,
      images,
    },
    twitter: {
      card: 'summary_large_image',
      title: fullTitle,
      description,
      images: images.map((i) => i.url),
    },
  };
}

/** schema.org Person + WebSite, rendered once in the root layout. */
export function siteJsonLd() {
  const url = base();
  return {
    '@context': 'https://schema.org',
    '@graph': [
      {
        '@type': 'Person',
        '@id': `${url}/#person`,
        name: profile.fullName,
        alternateName: site.alternateName,
        jobTitle: site.role,
        description: site.description,
        url,
        image: absolute(profile.photo),
        email: `mailto:${profile.email}`,
        address: {
          '@type': 'PostalAddress',
          addressLocality: 'Antipolo City',
          addressCountry: 'PH',
        },
        alumniOf: { '@type': 'CollegeOrUniversity', name: profile.education.school },
        knowsAbout: skillGroups.flatMap((g) => g.items).slice(0, 30),
        sameAs: [site.links.github, site.links.linkedin, site.links.onlinejobs],
      },
      {
        '@type': 'WebSite',
        '@id': `${url}/#website`,
        url,
        name: site.name,
        alternateName: site.alternateName,
        description: site.description,
        inLanguage: 'en',
        publisher: { '@id': `${url}/#person` },
      },
    ],
  };
}

/** schema.org CreativeWork for a case study page. */
export function projectJsonLd(project: Project) {
  const url = absolute(`/projects/${project.slug}`);
  return {
    '@context': 'https://schema.org',
    '@type': 'CreativeWork',
    '@id': `${url}#work`,
    name: project.title,
    headline: project.title,
    description: project.summary,
    url,
    dateCreated: String(project.year),
    dateModified: project.updatedAt,
    keywords: project.stack.join(', '),
    ...(project.images[0] ? { image: absolute(project.images[0].src) } : {}),
    author: { '@id': `${base()}/#person` },
    creator: { '@type': 'Person', name: profile.fullName, url: base() },
    ...(project.links.live ? { sameAs: project.links.live } : {}),
  };
}

/** Inline JSON-LD; `<` is escaped so a value can never close the script tag. */
export function jsonLdScript(data: unknown): { __html: string } {
  return { __html: JSON.stringify(data).replace(/</g, '\\u003c') };
}
