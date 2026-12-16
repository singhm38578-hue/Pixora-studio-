/**
 * PIXORA STUDIO — Global Platform Capability & Module Architecture
 *
 * Keeps the codebase ready for future accounts, transparent Free/Paid plans,
 * team collaboration, internationalization, and original AI modules without
 * adding premature billing, fake toggles, or unimplemented stubs to the UI.
 */

export type PlanTierId = 'free';

export type ModuleLifecycleStatus = 'active' | 'planned';

export interface PlanDefinition {
  id: PlanTierId;
  name: string;
  priceLabel: string;
  billingActive: false;
  storageMode: 'local-browser';
  summary: string;
  includedCapabilities: string[];
}

export interface StudioModuleDefinition {
  id: string;
  name: string;
  status: ModuleLifecycleStatus;
  tierLabel: 'Free' | 'Planned Future Module';
  summary: string;
}

export const CURRENT_WORKSPACE_PLAN: PlanDefinition = {
  id: 'free',
  name: 'Free Local Workspace + Gemini AI',
  priceLabel: '₹0',
  billingActive: false,
  storageMode: 'local-browser',
  summary:
    'Phase 1 workspace tools, Phase 2 Core Design Editor, and Phase 3 AI Design Intelligence (powered by your server-side Gemini text model) work with local browser storage and no billing.',
  includedCapabilities: [
    'Unlimited local projects stored in IndexedDB with crash-recovery drafts',
    'AI Design Generator (prompt to real editable canvas layers)',
    'Talk to Your Design, AI Quality Checker, and Smart Resize',
    'Hindi, English, Hinglish & Devanagari typography support',
    'Exact-dimension PNG & JPG export without watermarks',
  ],
};

export const STUDIO_MODULES_REGISTRY: StudioModuleDefinition[] = [
  {
    id: 'core-design-editor',
    name: 'Core Design Editor',
    status: 'active',
    tierLabel: 'Free',
    summary: 'Canvas editing, text, shapes, images, backgrounds, layers, autosave, and PNG/JPG export.',
  },
  {
    id: 'brand-workspace',
    name: 'Brand Workspace',
    status: 'active',
    tierLabel: 'Free',
    summary: 'Local brand name, logo, colors, contrast readout, and font pairing kit.',
  },
  {
    id: 'ai-design-assistant',
    name: 'AI Design Generator & Talk to Your Design',
    status: 'active',
    tierLabel: 'Free',
    summary: 'Prompt-to-editable-design layout generation and natural-language canvas editing via server-side Gemini.',
  },
  {
    id: 'ai-design-quality-checker',
    name: 'AI Design Quality Checker',
    status: 'active',
    tierLabel: 'Free',
    summary: 'Contrast, readability, alignment, spacing, overlap, and visual hierarchy audit with one-click fixes.',
  },
  {
    id: 'indian-language-design-engine',
    name: 'Indian Language Design Support',
    status: 'active',
    tierLabel: 'Free',
    summary: 'Hindi, English, Hinglish, and Devanagari AI copy generation with Noto Sans Devanagari typography.',
  },
  {
    id: 'smart-resize',
    name: 'Smart Resize',
    status: 'active',
    tierLabel: 'Free',
    summary: 'AI-assisted layout reflow across Instagram, YouTube, Facebook, Poster, Flyer, and Presentation formats.',
  },
  {
    id: 'creative-cloud-library',
    name: 'Creative Cloud Library & Folders',
    status: 'active',
    tierLabel: 'Free',
    summary: 'Organize uploaded photos, logos, transparent cutouts, and folders with Firebase Cloud sync.',
  },
  {
    id: 'ai-content-writer-bg-remover',
    name: 'AI Content Writer & Background Remover',
    status: 'active',
    tierLabel: 'Free',
    summary: 'Hindi and English marketing copywriter plus 100% local transparent PNG background removal.',
  },
  {
    id: 'social-planner-teams',
    name: 'Social Media Planner & Team Collaboration',
    status: 'active',
    tierLabel: 'Free',
    summary: 'Monthly post calendar tracking and role-based Team Workspaces (Owner, Admin, Editor, Viewer).',
  },
  {
    id: 'one-idea-campaign',
    name: 'One Idea → Complete Campaign',
    status: 'planned',
    tierLabel: 'Planned Future Module',
    summary: 'Multi-format campaign kits generated consistently in one pass from a single brief.',
  },
  {
    id: 'brand-memory',
    name: 'Brand Memory',
    status: 'planned',
    tierLabel: 'Planned Future Module',
    summary: 'Automatic brand consistency recall across multi-project campaign sets.',
  },
];

export const PLANNED_FUTURE_MODULES = STUDIO_MODULES_REGISTRY.filter(
  (module) => module.status === 'planned'
);
