import type { NavSection } from '../types/workspace';

export interface RouteMeta {
  section: NavSection;
  path: string;
  title: string;
  description: string;
  indexable: boolean;
  breadcrumb: string;
}

export const APP_ROUTES: Record<NavSection, RouteMeta> = {
  home: {
    section: 'home',
    path: '/',
    title: 'PIXORA STUDIO – Turn Ideas Into Professional Designs',
    description:
      'Create social posts, posters, YouTube thumbnails, and brand visuals in a fast online editor with editable templates and AI assistance.',
    indexable: true,
    breadcrumb: 'PIXORA STUDIO / Home',
  },
  templates: {
    section: 'templates',
    path: '/templates',
    title: 'Editable Design Templates – PIXORA STUDIO',
    description:
      'Explore editable templates for Instagram posts, stories, YouTube thumbnails, posters, restaurant offers, product ads, and festival designs.',
    indexable: true,
    breadcrumb: 'PIXORA STUDIO / Templates',
  },
  features: {
    section: 'features',
    path: '/features',
    title: 'Features – Visual Editor & AI Tools | PIXORA STUDIO',
    description:
      'Discover PIXORA STUDIO features: layered canvas editor, Hindi and English typography, Brand Workspace, Smart Resize, and AI design generation.',
    indexable: true,
    breadcrumb: 'PIXORA STUDIO / Features',
  },
  plans: {
    section: 'plans',
    path: '/pricing',
    title: 'Pricing & Plans – Free, Premium and Pro | PIXORA STUDIO',
    description:
      'Compare PIXORA STUDIO Free, Premium, and Pro plans with transparent monthly AI credit limits, billing cycles, and honest availability status.',
    indexable: true,
    breadcrumb: 'PIXORA STUDIO / Pricing',
  },
  about: {
    section: 'about',
    path: '/about',
    title: 'About PIXORA STUDIO – Our Creative Mission',
    description:
      'Learn about PIXORA STUDIO, a minimal creative design workspace built for creators, small businesses, educators, and designers worldwide.',
    indexable: true,
    breadcrumb: 'PIXORA STUDIO / About',
  },
  contact: {
    section: 'contact',
    path: '/contact',
    title: 'Contact & Support – PIXORA STUDIO',
    description:
      'Reach out to PIXORA STUDIO for product support, feature requests, bug reports, or general inquiries.',
    indexable: true,
    breadcrumb: 'PIXORA STUDIO / Contact',
  },
  privacy: {
    section: 'privacy',
    path: '/privacy',
    title: 'Privacy Policy (Draft) – PIXORA STUDIO',
    description:
      'Read the draft PIXORA STUDIO Privacy Policy covering account authentication, isolated storage, AI usage transparency, and account deletion.',
    indexable: true,
    breadcrumb: 'PIXORA STUDIO / Privacy Policy',
  },
  terms: {
    section: 'terms',
    path: '/terms',
    title: 'Terms of Service (Draft) – PIXORA STUDIO',
    description:
      'Review the draft PIXORA STUDIO Terms of Service covering design ownership, Free Plan quota fairness, and acceptable use.',
    indexable: true,
    breadcrumb: 'PIXORA STUDIO / Terms of Service',
  },
  help: {
    section: 'help',
    path: '/help',
    title: 'Help Center & FAQ – PIXORA STUDIO',
    description:
      'Find answers to common questions about editing templates, exporting PNG and JPG files, AI quotas, Hindi fonts, and account privacy.',
    indexable: true,
    breadcrumb: 'PIXORA STUDIO / Help & FAQ',
  },
  // Private workspace & account routes — never exposed to search engines
  create: {
    section: 'create',
    path: '/create',
    title: 'Create Design – PIXORA STUDIO',
    description: 'Start a new blank canvas or generate an editable visual layout with AI.',
    indexable: false,
    breadcrumb: 'Workspace / Create Design',
  },
  projects: {
    section: 'projects',
    path: '/projects',
    title: 'My Projects – PIXORA STUDIO',
    description: 'Manage your private saved designs in PIXORA STUDIO.',
    indexable: false,
    breadcrumb: 'Workspace / My Projects',
  },
  library: {
    section: 'library',
    path: '/library',
    title: 'Creative Library – PIXORA STUDIO',
    description: 'Organize your personal uploaded images, logos, and color backdrops.',
    indexable: false,
    breadcrumb: 'Workspace / Creative Library',
  },
  brand: {
    section: 'brand',
    path: '/brand',
    title: 'Brand Workspace – PIXORA STUDIO',
    description: 'Configure your personal brand logo, palette, and font pairings.',
    indexable: false,
    breadcrumb: 'Workspace / Brand Workspace',
  },
  account: {
    section: 'account',
    path: '/account',
    title: 'Account & Usage – PIXORA STUDIO',
    description: 'Manage your PIXORA STUDIO account, usage quota, referrals, and privacy.',
    indexable: false,
    breadcrumb: 'Workspace / Account',
  },
  settings: {
    section: 'settings',
    path: '/settings',
    title: 'Settings – PIXORA STUDIO',
    description: 'Configure language, appearance, currency, and workspace storage settings.',
    indexable: false,
    breadcrumb: 'Workspace / Settings',
  },
  admin: {
    section: 'admin',
    path: '/admin',
    title: 'Admin Dashboard – PIXORA STUDIO',
    description: 'Restricted administrator analytics for PIXORA STUDIO.',
    indexable: false,
    breadcrumb: 'Workspace / Admin Dashboard',
  },
};

export const PUBLIC_INDEXABLE_ROUTES: RouteMeta[] = Object.values(APP_ROUTES).filter(
  (route) => route.indexable
);

export const PRIVATE_DISALLOW_PATHS: string[] = Object.values(APP_ROUTES)
  .filter((route) => !route.indexable)
  .map((route) => route.path);

export function resolveSectionFromPathname(pathname: string): NavSection {
  const normalized = pathname.replace(/\/+$/, '') || '/';
  const match = Object.values(APP_ROUTES).find((route) => route.path === normalized);
  return match ? match.section : 'home';
}

export function getPathForSection(section: NavSection): string {
  return APP_ROUTES[section]?.path || '/';
}
