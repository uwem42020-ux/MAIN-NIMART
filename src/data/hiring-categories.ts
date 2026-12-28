// src/data/hiring-categories.ts
// Whitelist of categories and states allowed for hiring pages.
// Any URL not matching these will return 404 — prevents thin content penalties.

export interface HiringCategory {
  slug: string;
  name: string;        // Display name
  pluralName: string;  // For "Barbers in Lagos"
  searchTerm: string;  // What people search for
}

export interface HiringState {
  slug: string;
  name: string;        // Display name
  capital: string;     // For content reference
}

export const HIRING_CATEGORIES: HiringCategory[] = [
  {
    slug: 'barbers',
    name: 'Barber',
    pluralName: 'Barbers',
    searchTerm: 'barber jobs',
  },
  {
    slug: 'hairdressers',
    name: 'Hairdresser',
    pluralName: 'Hairdressers',
    searchTerm: 'hairdresser jobs',
  },
  {
    slug: 'makeup-artists',
    name: 'Makeup Artist',
    pluralName: 'Makeup Artists',
    searchTerm: 'makeup artist jobs',
  },
  {
    slug: 'private-cooks',
    name: 'Private Cook',
    pluralName: 'Private Cooks',
    searchTerm: 'private cook jobs',
  },
  {
    slug: 'delivery',
    name: 'Delivery Professional',
    pluralName: 'Delivery Professionals',
    searchTerm: 'delivery jobs',
  },
  {
    slug: 'cleaning',
    name: 'Cleaner',
    pluralName: 'Cleaners',
    searchTerm: 'cleaner jobs',
  },
  {
    slug: 'fashion-design',
    name: 'Fashion Designer',
    pluralName: 'Fashion Designers',
    searchTerm: 'fashion design jobs',
  },
  {
    slug: 'graphic-design',
    name: 'Graphic Designer',
    pluralName: 'Graphic Designers',
    searchTerm: 'graphic design jobs',
  },
  {
    slug: 'photography-videography',
    name: 'Photographer & Videographer',
    pluralName: 'Photographers & Videographers',
    searchTerm: 'photography and videography jobs',
  },
  {
    slug: 'tailoring',
    name: 'Tailor',
    pluralName: 'Tailors',
    searchTerm: 'tailor jobs',
  },
];

export const HIRING_STATES: HiringState[] = [
  {
    slug: 'lagos',
    name: 'Lagos',
    capital: 'Ikeja',
  },
  {
    slug: 'abuja',
    name: 'Abuja (FCT)',
    capital: 'Abuja',
  },
  {
    slug: 'rivers',
    name: 'Rivers',
    capital: 'Port Harcourt',
  },
];

// Helper: find category by slug
export function findCategory(slug: string): HiringCategory | null {
  return HIRING_CATEGORIES.find(c => c.slug === slug) || null;
}

// Helper: find state by slug
export function findState(slug: string): HiringState | null {
  return HIRING_STATES.find(s => s.slug === slug) || null;
}

// Helper: check if a category+state combo is valid
export function isValidCombo(categorySlug: string, stateSlug: string): boolean {
  return !!findCategory(categorySlug) && !!findState(stateSlug);
}