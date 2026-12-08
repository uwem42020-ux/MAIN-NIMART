// src/app/hiring/[categorySlug]/[state]/HiringPageContent.tsx
import Link from 'next/link';
import type { ReactElement } from 'react';
import { ArrowRight, CheckCircle, Briefcase, MapPin, Users, Star } from 'lucide-react';
import type { HiringCategory, HiringState } from '@/data/hiring-categories';

interface HiringPageContentProps {
  categorySlug: string;
  stateSlug: string;
  category: HiringCategory;
  stateData: HiringState;
  content: { title: string; description: string; body: string };
}

// Simple Markdown-to-JSX renderer for the article body.
// Handles: ## headings, ### headings, **bold**, - lists, paragraphs, [links](url)
function renderMarkdown(md: string): ReactElement[] {
  const lines = md.trim().split('\n');
  const elements: ReactElement[] = [];
  let listItems: string[] = [];
  let key = 0;

  const flushList = () => {
    if (listItems.length > 0) {
      elements.push(
        <ul key={`list-${key++}`} className="space-y-2 my-4 ml-1">
          {listItems.map((item, i) => (
            <li key={i} className="flex items-start gap-2 text-slate-700 leading-relaxed">
              <CheckCircle className="h-5 w-5 text-primary-600 mt-0.5 flex-shrink-0" />
              <span dangerouslySetInnerHTML={{ __html: formatInline(item) }} />
            </li>
          ))}
        </ul>
      );
      listItems = [];
    }
  };

  const formatInline = (text: string) => {
    return text
      .replace(/\*\*(.+?)\*\*/g, '<strong class="text-slate-900 font-semibold">$1</strong>')
      .replace(
        /\[(.+?)\]\((.+?)\)/g,
        '<a href="$2" class="text-primary-600 hover:underline font-medium">$1</a>'
      );
  };

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i].trim();

    if (!line) {
      flushList();
      continue;
    }

    if (line.startsWith('## ')) {
      flushList();
      elements.push(
        <h2 key={`h2-${key++}`} className="text-2xl font-bold text-slate-900 mt-10 mb-4">
          {line.slice(3)}
        </h2>
      );
    } else if (line.startsWith('### ')) {
      flushList();
      elements.push(
        <h3 key={`h3-${key++}`} className="text-xl font-semibold text-slate-900 mt-8 mb-3">
          {line.slice(4)}
        </h3>
      );
    } else if (line.match(/^[-•]\s/)) {
      listItems.push(line.slice(2));
    } else if (line.match(/^\d+\.\s/)) {
      flushList();
      elements.push(
        <p key={`p-${key++}`} className="text-slate-700 leading-relaxed mb-3">
          <span dangerouslySetInnerHTML={{ __html: formatInline(line) }} />
        </p>
      );
    } else {
      flushList();
      elements.push(
        <p key={`p-${key++}`} className="text-slate-700 leading-relaxed mb-3">
          <span dangerouslySetInnerHTML={{ __html: formatInline(line) }} />
        </p>
      );
    }
  }

  flushList();
  return elements;
}

export function HiringPageContent({
  categorySlug,
  stateSlug,
  category,
  stateData,
  content,
}: HiringPageContentProps) {
  const signupUrl = `/auth/signup?role=provider&category=${categorySlug}&state=${stateSlug}`;

  return (
    <div className="min-h-screen bg-slate-50">
      {/* Hero */}
      <section className="bg-gradient-to-br from-primary-700 via-primary-600 to-green-600 text-white">
        <div className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 py-12 md:py-16">
          {/* Breadcrumbs */}
          <nav className="flex items-center gap-2 text-sm text-primary-100 mb-6">
            <Link href="/" className="hover:text-white transition">Home</Link>
            <span>/</span>
            <Link href="/become-a-provider" className="hover:text-white transition">Become a Provider</Link>
            <span>/</span>
            <span className="text-white">{category.pluralName} in {stateData.name}</span>
          </nav>

          <div className="inline-flex items-center gap-2 bg-white/10 backdrop-blur-sm px-4 py-2 rounded-full text-sm mb-4">
            <Briefcase className="h-4 w-4" />
            Provider Recruitment
          </div>

          <h1 className="text-3xl sm:text-4xl md:text-5xl font-extrabold leading-tight mb-4">
            {content.title}
          </h1>

          <p className="text-lg md:text-xl text-primary-100 mb-8 max-w-2xl">
            {content.description}
          </p>

          <Link
            href={signupUrl}
            className="inline-flex items-center gap-2 bg-white text-primary-700 px-6 py-3 rounded-xl font-semibold hover:bg-gray-100 transition shadow-lg"
          >
            Join Free on Nimart
            <ArrowRight className="h-5 w-5" />
          </Link>
        </div>
      </section>

      {/* Quick stats bar */}
      <section className="bg-white border-b border-slate-200">
        <div className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 py-6">
          <div className="grid grid-cols-2 md:grid-cols-4 gap-4 text-center">
            <div>
              <MapPin className="h-6 w-6 mx-auto text-primary-600 mb-1" />
              <p className="text-lg font-bold text-slate-900">{stateData.name}</p>
              <p className="text-xs text-slate-500">Location</p>
            </div>
            <div>
              <Users className="h-6 w-6 mx-auto text-primary-600 mb-1" />
              <p className="text-lg font-bold text-slate-900">{category.pluralName}</p>
              <p className="text-xs text-slate-500">Category</p>
            </div>
            <div>
              <Star className="h-6 w-6 mx-auto text-primary-600 mb-1" />
              <p className="text-lg font-bold text-slate-900">Free</p>
              <p className="text-xs text-slate-500">To Join</p>
            </div>
            <div>
              <Briefcase className="h-6 w-6 mx-auto text-primary-600 mb-1" />
              <p className="text-lg font-bold text-slate-900">₦1,000</p>
              <p className="text-xs text-slate-500">Early Bonus</p>
            </div>
          </div>
        </div>
      </section>

      {/* Article body */}
      <article className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 py-12">
        <div className="bg-white rounded-2xl shadow-sm ring-1 ring-slate-200/60 p-6 sm:p-10">
          <div className="prose prose-slate max-w-none">
            {renderMarkdown(content.body)}
          </div>
        </div>

        {/* Mid-article CTA */}
        <div className="mt-8 bg-gradient-to-br from-primary-700 to-green-600 rounded-2xl p-8 sm:p-10 text-white text-center">
          <h2 className="text-2xl sm:text-3xl font-bold mb-3">
            Ready to start getting {category.pluralName.toLowerCase()} bookings in {stateData.name}?
          </h2>
          <p className="text-primary-100 mb-6 max-w-xl mx-auto">
            Join Nimart free, complete your profile, and start receiving customer enquiries.
            No registration fee, no monthly charges.
          </p>
          <Link
            href={signupUrl}
            className="inline-flex items-center gap-2 bg-white text-primary-700 px-8 py-3 rounded-xl font-semibold hover:bg-gray-100 transition shadow-lg"
          >
            Sign Up Free
            <ArrowRight className="h-5 w-5" />
          </Link>
        </div>

        {/* Related links */}
        <div className="mt-8 bg-white rounded-2xl shadow-sm ring-1 ring-slate-200/60 p-6 sm:p-8">
          <h3 className="text-lg font-semibold text-slate-900 mb-4">
            Explore more opportunities on Nimart
          </h3>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <Link
              href="/become-a-provider"
              className="flex items-center justify-between p-4 bg-slate-50 rounded-xl hover:bg-slate-100 transition group"
            >
              <span className="text-sm font-medium text-slate-700">Become a Provider</span>
              <ArrowRight className="h-4 w-4 text-slate-400 group-hover:text-primary-600 transition" />
            </Link>
            <Link
              href={`/categories/${categorySlug}`}
              className="flex items-center justify-between p-4 bg-slate-50 rounded-xl hover:bg-slate-100 transition group"
            >
              <span className="text-sm font-medium text-slate-700">Browse {category.pluralName}</span>
              <ArrowRight className="h-4 w-4 text-slate-400 group-hover:text-primary-600 transition" />
            </Link>
            <Link
              href="/blog/is-nimart-free-for-providers"
              className="flex items-center justify-between p-4 bg-slate-50 rounded-xl hover:bg-slate-100 transition group"
            >
              <span className="text-sm font-medium text-slate-700">Is Nimart really free?</span>
              <ArrowRight className="h-4 w-4 text-slate-400 group-hover:text-primary-600 transition" />
            </Link>
            <Link
              href="/help"
              className="flex items-center justify-between p-4 bg-slate-50 rounded-xl hover:bg-slate-100 transition group"
            >
              <span className="text-sm font-medium text-slate-700">Help Center</span>
              <ArrowRight className="h-4 w-4 text-slate-400 group-hover:text-primary-600 transition" />
            </Link>
          </div>
        </div>
      </article>
    </div>
  );
}