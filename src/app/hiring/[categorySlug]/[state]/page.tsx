// src/app/hiring/[categorySlug]/[state]/page.tsx
import { Metadata } from 'next';
import { notFound } from 'next/navigation';
import type { Metadata as NextMetadata } from 'next';
import { findCategory, findState, isValidCombo } from '@/data/hiring-categories';
import { buildMetadata } from '@/lib/seo';
import { HiringPageContent } from './HiringPageContent';

interface HiringPageProps {
  params: Promise<{ categorySlug: string; state: string }>;
}

// ---- Load the article content for this category + state ----
async function getContent(categorySlug: string, stateSlug: string) {
  try {
    // Dynamic import — only the requested article is loaded
    const mod = await import(`@/content/hiring/${categorySlug}-${stateSlug}.ts`);
    return mod.content as { title: string; description: string; body: string };
  } catch {
    return null;
  }
}

// ---- Generate metadata for Google ----
export async function generateMetadata({ params }: HiringPageProps): Promise<Metadata> {
  const { categorySlug, state } = await params;

  // 404 if not a valid combo — prevents thin content URLs
  if (!isValidCombo(categorySlug, state)) {
    return {
      title: 'Not Found',
      robots: { index: false, follow: false },
    };
  }

  const category = findCategory(categorySlug)!;
  const stateData = findState(state)!;
  const content = await getContent(categorySlug, state);

  if (!content) {
    return {
      title: 'Not Found',
      robots: { index: false, follow: false },
    };
  }

  return buildMetadata({
    title: content.title,
    description: content.description,
    path: `/hiring/${categorySlug}/${state}`,
    // index: true by default in buildMetadata
  });
}

// ---- The page ----
export default async function HiringPage({ params }: HiringPageProps) {
  const { categorySlug, state } = await params;

  // 404 if not a valid combo
  if (!isValidCombo(categorySlug, state)) {
    return notFound();
  }

  const category = findCategory(categorySlug)!;
  const stateData = findState(state)!;
  const content = await getContent(categorySlug, state);

  if (!content) {
    return notFound();
  }

  // JSON-LD schema — helps Google understand this page
  const jsonLd = {
    '@context': 'https://schema.org',
    '@type': 'WebPage',
    name: content.title,
    description: content.description,
    url: `https://www.nimart.ng/hiring/${categorySlug}/${state}`,
    isPartOf: {
      '@type': 'WebSite',
      name: 'Nimart',
      url: 'https://www.nimart.ng',
    },
    about: {
      '@type': 'Thing',
      name: `${category.pluralName} in ${stateData.name}`,
    },
    audience: {
      '@type': 'Audience',
      audienceType: `${category.pluralName} looking for work`,
    },
    breadcrumb: {
      '@type': 'BreadcrumbList',
      itemListElement: [
        { '@type': 'ListItem', position: 1, name: 'Home', item: 'https://www.nimart.ng' },
        { '@type': 'ListItem', position: 2, name: 'Hiring', item: 'https://www.nimart.ng/hiring' },
        {
          '@type': 'ListItem',
          position: 3,
          name: `${category.pluralName} in ${stateData.name}`,
          item: `https://www.nimart.ng/hiring/${categorySlug}/${state}`,
        },
      ],
    },
  };

  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }}
      />
      <HiringPageContent
        categorySlug={categorySlug}
        stateSlug={state}
        category={category}
        stateData={stateData}
        content={content}
      />
    </>
  );
}