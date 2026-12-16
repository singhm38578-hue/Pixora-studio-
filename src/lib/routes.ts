import type { NavSection } from '../types/workspace';

export const PRODUCTION_BASE_URL = 'https://pixora-studio-6159.ai.studio';
export const OG_IMAGE_PATH = '/src/assets/images/pixora_og_showcase_1797417429148.jpg';
export const OG_IMAGE_URL = `${PRODUCTION_BASE_URL}${OG_IMAGE_PATH}`;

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
    title: 'PIXORA STUDIO – AI Design & Creative Studio',
    description:
      'Create social posts, posters, and thumbnails in PIXORA STUDIO—Official Public Launch workspace with 18 editable templates, photo tools, and invite-only AI.',
    indexable: true,
    breadcrumb: 'PIXORA STUDIO / Home',
  },
  templates: {
    section: 'templates',
    path: '/templates',
    title: 'Editable Design Templates – PIXORA STUDIO',
    description:
      'Explore 18 editable templates for Instagram posts, stories, YouTube thumbnails, posters, restaurant offers, product ads, and festival designs.',
    indexable: true,
    breadcrumb: 'PIXORA STUDIO / Templates',
  },
  features: {
    section: 'features',
    path: '/features',
    title: 'Features – Visual Editor & AI Tools | PIXORA STUDIO',
    description:
      'Discover PIXORA STUDIO features: layered canvas editor, Hindi and English typography, Brand Workspace, Background Remover, and AI design tools.',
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
  writer: {
    section: 'writer',
    path: '/writer',
    title: 'AI Content Writer – PIXORA STUDIO',
    description: 'Write marketing headlines, captions, descriptions, hashtags, and promotional copy in Hindi and English.',
    indexable: false,
    breadcrumb: 'Creative Tools / AI Content Writer',
  },
  'bg-remover': {
    section: 'bg-remover',
    path: '/bg-remover',
    title: 'Background Remover – PIXORA STUDIO',
    description: 'Remove backgrounds locally in your browser with full transparency and PNG export.',
    indexable: false,
    breadcrumb: 'Creative Tools / Background Remover',
  },
  'design-checker': {
    section: 'design-checker',
    path: '/design-checker',
    title: 'AI Design Checker – PIXORA STUDIO',
    description: 'Analyze saved or uploaded designs for readability, spacing, alignment, contrast, hierarchy, and composition.',
    indexable: false,
    breadcrumb: 'Creative Tools / AI Design Checker',
  },
  planner: {
    section: 'planner',
    path: '/planner',
    title: 'Social Media Planner – PIXORA STUDIO',
    description: 'Plan and organize your social media calendar, statuses, captions, and linked PIXORA designs.',
    indexable: false,
    breadcrumb: 'Workspace / Social Media Planner',
  },
  library: {
    section: 'library',
    path: '/library',
    title: 'Creative Cloud Library – PIXORA STUDIO',
    description: 'Organize your personal uploaded images, logos, folders, and brand materials with cloud sync.',
    indexable: false,
    breadcrumb: 'Workspace / Creative Cloud Library',
  },
  brand: {
    section: 'brand',
    path: '/brand',
    title: 'Brand Workspace – PIXORA STUDIO',
    description: 'Manage multiple brand profiles with logos, palettes, fonts, and business descriptions.',
    indexable: false,
    breadcrumb: 'Workspace / Brand Workspace',
  },
  teams: {
    section: 'teams',
    path: '/teams',
    title: 'Team Collaboration – PIXORA STUDIO',
    description: 'Create role-based team workspaces, invite collaborators, and share editable designs securely.',
    indexable: false,
    breadcrumb: 'Workspace / Team Collaboration',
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

export const EXTRA_DISALLOW_PATHS: string[] = ['/beta', '/beta-access'];

export const PRIVATE_DISALLOW_PATHS: string[] = Array.from(
  new Set([
    ...Object.values(APP_ROUTES)
      .filter((route) => !route.indexable)
      .map((route) => route.path),
    ...EXTRA_DISALLOW_PATHS,
  ])
);

export function normalizePathname(pathname: string): string {
  const clean = pathname.split('?')[0].split('#')[0].replace(/\/+$/, '');
  return clean || '/';
}

export function isPublicIndexablePath(pathname: string): boolean {
  const normalized = normalizePathname(pathname);
  return PUBLIC_INDEXABLE_ROUTES.some((route) => route.path === normalized);
}

export function isPrivateNoindexPath(pathname: string): boolean {
  const normalized = normalizePathname(pathname);
  if (normalized.startsWith('/api')) return true;
  if (
    PRIVATE_DISALLOW_PATHS.some(
      (priv) => normalized === priv || normalized.startsWith(`${priv}/`)
    )
  ) {
    return true;
  }
  return !isPublicIndexablePath(normalized);
}

export function resolveRouteMetaForPath(pathname: string): RouteMeta | null {
  const normalized = normalizePathname(pathname);
  if (normalized === '/plans') return APP_ROUTES.plans;
  return Object.values(APP_ROUTES).find((route) => route.path === normalized) ?? null;
}

export function resolveSectionFromPathname(pathname: string): NavSection {
  const match = resolveRouteMetaForPath(pathname);
  return match ? match.section : 'home';
}

export function getPathForSection(section: NavSection): string {
  return APP_ROUTES[section]?.path || '/';
}
