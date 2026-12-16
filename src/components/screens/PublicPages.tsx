import React, { useMemo, useState } from 'react';
import {
  ArrowRight,
  CheckCircle2,
  ChevronDown,
  FileText,
  Globe,
  HelpCircle,
  Layers,
  Lock,
  Mail,
  Palette,
  Search,
  Send,
  ShieldCheck,
  Smartphone,
  Sparkles,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useWorkspace } from '../../context/WorkspaceContext';
import { STARTER_TEMPLATES } from '../../data/starterTemplates';
import { PLANNED_FUTURE_MODULES } from '../../lib/platform/capabilities';
import { getPathForSection } from '../../lib/routes';

export const HELP_FAQ_ITEMS: Array<{
  id: string;
  category: string;
  question: string;
  answer: string;
}> = [
  {
    id: 'start-template',
    category: 'Templates & Editor',
    question: 'How do templates work in PIXORA STUDIO?',
    answer:
      'Every template on the Home Page and Templates catalog is a real, multi-layer design. Clicking "Use Template" creates a private editable copy in My Projects and opens it in the editor. You can change text, fonts, colors, images, shapes, and layers while the original template remains unchanged.',
  },
  {
    id: 'export-formats',
    category: 'Templates & Editor',
    question: 'What export formats and resolutions are supported?',
    answer:
      'You can export your finished designs as PNG or JPG at exact canvas dimensions (for example 1080 × 1080 px or 1280 × 720 px) with selectable 1x or 2x quality. Adding the subtle "Created with PIXORA STUDIO" attribution is always optional and never forced.',
  },
  {
    id: 'hindi-support',
    category: 'Global & Languages',
    question: 'Does PIXORA STUDIO support Hindi and international workflows?',
    answer:
      'Yes. You can switch the workspace interface between English and Hindi (हिन्दी), edit Devanagari text cleanly using Noto Sans Devanagari inside the canvas editor, format plan pricing in USD, INR, EUR, or GBP, and view timestamps in your local timezone.',
  },
  {
    id: 'free-vs-pro',
    category: 'Plans & AI Quota',
    question: 'What is included in the Free Plan and how do AI limits work?',
    answer:
      'The Free Plan includes the visual editor, all editable templates, Shop Photo Upload, local Background Remover, Brand Workspace, Social Media Planner, Creative Cloud Library, Team Collaboration, PNG/JPG exports, and 10 server-enforced AI actions per UTC calendar month (covering AI Design Layout Generator, AI Content Writer, Talk to Your Design, AI Design Checker, and Smart Resize). Your remaining quota is always shown clearly.',
  },
  {
    id: 'pro-billing',
    category: 'Plans & AI Quota',
    question: 'Can I upgrade to PIXORA Pro right now?',
    answer:
      'Live billing is currently disabled until an authorized payment gateway is configured and approved. PIXORA STUDIO does not collect card or bank details in this pre-launch stage and never simulates fake upgrades.',
  },
  {
    id: 'privacy-storage',
    category: 'Privacy & Account',
    question: 'Where are my projects stored and are they private?',
    answer:
      'Canvas files and uploaded images are stored privately in your browser (IndexedDB and user-scoped localStorage). When you sign in with Google, your account profile, usage counters, and project metadata sync to Cloud Firestore isolated strictly to your authenticated user ID.',
  },
  {
    id: 'delete-account',
    category: 'Privacy & Account',
    question: 'How can I delete my account and personal data?',
    answer:
      'Sign in, open Account, and scroll to the Danger Zone section. Confirming deletion purges your Firestore account records, synced project metadata, and local browser workspace data, then deletes your Firebase Authentication account.',
  },
  {
    id: 'mobile-android',
    category: 'Performance & Devices',
    question: 'Does PIXORA STUDIO work on mobile phones and older Android devices?',
    answer:
      'Yes. The Home Page and template previews load lazily without loading the heavy canvas engine upfront, and the editor caps rendering pixel density on mobile devices to stay responsive on low-memory Android phones.',
  },
  {
    id: 'controlled-beta',
    category: 'Beta Testing',
    question: 'What is included in the Controlled Beta, and how do I report an issue?',
    answer:
      `Beta testers get full access to the editor, ${STARTER_TEMPLATES.length} editable templates, Shop Photo Upload, local Background Remover, Brand Workspace, Social Planner, Team Collaboration, and 10 free AI actions/month. Use "Beta Feedback / Bug" in the sidebar or "Report Failed AI" on any AI alert to send bug reports or feedback directly to the team.`,
  },
];

export function FeaturesPage() {
  const { navigate } = useWorkspace();

  const liveCapabilities = [
    {
      icon: Layers,
      title: 'Real Layered Visual Editor',
      description:
        'Edit text, shapes, images, backgrounds, opacity, alignment, z-order layers, undo/redo history, and zoom directly on an exact-dimension canvas.',
    },
    {
      icon: Palette,
      title: `${STARTER_TEMPLATES.length} Editable Multi-Category Templates`,
      description:
        'Start from real layouts across Instagram posts, stories, YouTube thumbnails, posters, restaurant offers, business promos, product ads, festivals, motivational, and educational designs.',
    },
    {
      icon: Sparkles,
      title: 'AI Design Intelligence, Content Writer & Local Cutouts',
      description:
        'Turn prompts into editable canvas layers, write Hindi & English captions with AI Content Writer, remove backgrounds 100% locally, audit saved or uploaded designs with AI Design Checker, and adapt layouts using Smart Resize.',
    },
    {
      icon: Globe,
      title: 'Global & Hindi Devanagari Readiness',
      description:
        'Switch between English and Hindi UI, design with Noto Sans Devanagari typography, view multi-currency pricing previews (USD, INR, EUR, GBP), and inspect timezone-aware dates.',
    },
    {
      icon: Smartphone,
      title: 'Mobile-First & Low-Memory Performance',
      description:
        'Code-split editor bundle, lazy-loaded template previews, IndexedDB autosave with crash recovery, and mobile DPR capping built for everyday Android devices.',
    },
    {
      icon: ShieldCheck,
      title: 'Private Accounts & Honest Controls',
      description:
        'Google Sign-In via Firebase Auth, strict Firestore security rules, server-verified quotas, zero forced watermarks, and permanent self-service account deletion.',
    },
  ];

  return (
    <div className="space-y-10">
      <header className="border-b border-[#E4E4E8] pb-6 dark:border-[#272732]">
        <p className="text-xs font-medium text-[#6D28D9] dark:text-[#A78BFA]">
          PIXORA STUDIO · Capabilities
        </p>
        <h1 className="mt-1.5 font-display text-2xl font-semibold tracking-tight text-balance text-[#18181B] sm:text-3xl dark:text-[#F4F4F5]">
          Everything Built for Fast, Reliable Design Creation
        </h1>
        <p className="mt-2 max-w-2xl text-sm leading-relaxed text-[#52525B] dark:text-[#B4B4C0]">
          An honest overview of what works in PIXORA STUDIO today, clearly separated from future modules still on the roadmap.
        </p>
      </header>

      <section aria-labelledby="live-features-heading" className="space-y-4">
        <h2
          id="live-features-heading"
          className="font-display text-lg font-semibold text-[#18181B] dark:text-[#F4F4F5]"
        >
          Available Now
        </h2>
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
          {liveCapabilities.map((item) => {
            const Icon = item.icon;
            return (
              <article
                key={item.title}
                className="rounded-xl border border-[#E4E4E8] bg-white p-5 dark:border-[#272732] dark:bg-[#15151B]"
              >
                <Icon className="h-5 w-5 text-[#6D28D9] dark:text-[#A78BFA]" />
                <h3 className="mt-3 font-display text-sm font-semibold text-[#18181B] dark:text-[#F4F4F5]">
                  {item.title}
                </h3>
                <p className="mt-1.5 text-xs leading-relaxed text-[#52525B] dark:text-[#B4B4C0]">
                  {item.description}
                </p>
              </article>
            );
          })}
        </div>
      </section>

      <section aria-labelledby="roadmap-features-heading" className="space-y-4">
        <div>
          <h2
            id="roadmap-features-heading"
            className="font-display text-lg font-semibold text-[#18181B] dark:text-[#F4F4F5]"
          >
            Planned Future Modules (Not Yet Live)
          </h2>
          <p className="mt-1 text-xs text-[#71717A] dark:text-[#8A8A98]">
            The architecture reserves room for these future capabilities without claiming they are active today.
          </p>
        </div>
        <div className="divide-y divide-[#E4E4E8] rounded-xl border border-[#E4E4E8] bg-white dark:divide-[#272732] dark:border-[#272732] dark:bg-[#15151B]">
          {PLANNED_FUTURE_MODULES.map((mod) => (
            <div key={mod.id} className="flex flex-col gap-1 p-4 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <h3 className="text-sm font-medium text-[#18181B] dark:text-[#F4F4F5]">
                  {mod.name}
                </h3>
                <p className="text-xs text-[#71717A] dark:text-[#8A8A98]">{mod.summary}</p>
              </div>
              <span className="text-xs font-medium text-[#71717A] whitespace-nowrap shrink-0 dark:text-[#8A8A98]">
                Planned Roadmap
              </span>
            </div>
          ))}
        </div>
      </section>

      <div className="flex flex-wrap items-center gap-3 border-t border-[#E4E4E8] pt-6 dark:border-[#272732]">
        <a
          href={getPathForSection('templates')}
          onClick={(e) => {
            e.preventDefault();
            navigate('templates');
          }}
          className="inline-flex h-10 items-center gap-2 rounded-lg bg-[#6D28D9] px-5 text-xs font-medium text-white hover:bg-[#5B21B6] dark:bg-[#7C3AED] dark:hover:bg-[#8B5CF6]"
        >
          Explore Templates
          <ArrowRight className="h-3.5 w-3.5" />
        </a>
        <a
          href={getPathForSection('plans')}
          onClick={(e) => {
            e.preventDefault();
            navigate('plans');
          }}
          className="inline-flex h-10 items-center rounded-lg border border-[#E4E4E8] bg-white px-4 text-xs font-medium text-[#18181B] hover:bg-[#F4F4F6] dark:border-[#272732] dark:bg-[#15151B] dark:text-[#F4F4F5]"
        >
          Compare Free & Pro Plans
        </a>
      </div>
    </div>
  );
}

export function AboutPage() {
  const { navigate } = useWorkspace();

  const principles = [
    {
      title: 'Beginner-Friendly Without Compromising Precision',
      body: 'Small business owners, educators, creators, and designers should all be able to go from an idea or template to an exact-dimension export in minutes.',
    },
    {
      title: 'Built for Real Devices Worldwide',
      body: 'Performance on mid-range and older Android phones matters as much as high-resolution desktop screens. We keep dependencies lean and load heavy editor modules only when needed.',
    },
    {
      title: 'Honest Limits & Transparent Privacy',
      body: 'No fabricated testimonials, no hidden AI charges, no forced watermarks, and no simulated billing flows. Users always know what is free, what is active, and how their data is isolated.',
    },
    {
      title: 'Multilingual Creative Accessibility',
      body: 'PIXORA STUDIO supports both English and Hindi (Devanagari) workflows alongside multi-currency previews and timezone-aware formatting for an international audience.',
    },
  ];

  return (
    <div className="space-y-8 max-w-3xl">
      <header className="border-b border-[#E4E4E8] pb-6 dark:border-[#272732]">
        <p className="text-xs font-medium text-[#6D28D9] dark:text-[#A78BFA]">About PIXORA STUDIO</p>
        <h1 className="mt-1.5 font-display text-2xl font-semibold tracking-tight text-balance text-[#18181B] sm:text-3xl dark:text-[#F4F4F5]">
          Simple to Use. Powerful to Create.
        </h1>
        <p className="mt-3 text-sm leading-relaxed text-[#52525B] dark:text-[#B4B4C0]">
          PIXORA STUDIO is an independent web-based creative workspace built to help content creators, local businesses, educators, and designers produce clean promotional graphics, social posts, posters, and thumbnails from any modern browser.
        </p>
      </header>

      <section aria-labelledby="principles-heading" className="space-y-4">
        <h2
          id="principles-heading"
          className="font-display text-lg font-semibold text-[#18181B] dark:text-[#F4F4F5]"
        >
          Product Principles
        </h2>
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          {principles.map((p) => (
            <article
              key={p.title}
              className="rounded-xl border border-[#E4E4E8] bg-white p-5 dark:border-[#272732] dark:bg-[#15151B]"
            >
              <h3 className="font-display text-sm font-semibold text-[#18181B] dark:text-[#F4F4F5]">
                {p.title}
              </h3>
              <p className="mt-1.5 text-xs leading-relaxed text-[#52525B] dark:text-[#B4B4C0]">
                {p.body}
              </p>
            </article>
          ))}
        </div>
      </section>

      <section className="rounded-xl border border-[#E4E4E8] bg-white p-5 text-xs leading-relaxed text-[#52525B] dark:border-[#272732] dark:bg-[#15151B] dark:text-[#B4B4C0]">
        <h2 className="font-display text-sm font-semibold text-[#18181B] dark:text-[#F4F4F5]">
          Pre-Launch Transparency Note
        </h2>
        <p className="mt-1.5">
          PIXORA STUDIO is currently in pre-launch readiness review. No unverified user counts, revenue milestones, corporate registrations, or third-party endorsements are claimed on this site.
        </p>
      </section>

      <div className="flex flex-wrap gap-3">
        <button
          type="button"
          onClick={() => navigate('create')}
          className="inline-flex h-10 items-center gap-2 rounded-lg bg-[#6D28D9] px-5 text-xs font-medium text-white hover:bg-[#5B21B6] dark:bg-[#7C3AED]"
        >
          Create a Design
          <ArrowRight className="h-3.5 w-3.5" />
        </button>
        <a
          href={getPathForSection('contact')}
          onClick={(e) => {
            e.preventDefault();
            navigate('contact');
          }}
          className="inline-flex h-10 items-center rounded-lg border border-[#E4E4E8] bg-white px-4 text-xs font-medium text-[#18181B] hover:bg-[#F4F4F6] dark:border-[#272732] dark:bg-[#15151B] dark:text-[#F4F4F5]"
        >
          Contact Us
        </a>
      </div>
    </div>
  );
}

export function ContactPage() {
  const { authReady, firebaseConfigured, isSignedIn, signInWithGoogle, signingIn, submitUserFeedback } = useAuth();
  const { navigate, pushToast } = useWorkspace();

  const [category, setCategory] = useState<'suggestion' | 'bug' | 'feature_request' | 'ai_failure'>('suggestion');
  const [subject, setSubject] = useState('');
  const [message, setMessage] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [submitted, setSubmitted] = useState(false);

  const handleSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    const cleanSubject = subject.trim();
    const cleanMessage = message.trim();
    if (!cleanSubject || !cleanMessage) {
      pushToast({
        title: 'Complete required fields',
        description: 'Please enter both a subject and a message.',
        tone: 'warning',
      });
      return;
    }

    setSubmitting(true);
    try {
      await submitUserFeedback({
        category,
        rating: 5,
        title: cleanSubject.slice(0, 120),
        message: cleanMessage.slice(0, 2000),
        pageContext: '/contact',
      });
      setSubject('');
      setMessage('');
      setSubmitted(true);
      pushToast({
        title: 'Message recorded',
        description: 'Your inquiry was saved securely to the PIXORA STUDIO support queue.',
        tone: 'success',
      });
    } catch {
      pushToast({
        title: 'Could not send message',
        description: 'Please verify your sign-in status and try again.',
        tone: 'warning',
      });
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="space-y-8 max-w-3xl">
      <header className="border-b border-[#E4E4E8] pb-6 dark:border-[#272732]">
        <p className="text-xs font-medium text-[#6D28D9] dark:text-[#A78BFA]">Contact & Support</p>
        <h1 className="mt-1.5 font-display text-2xl font-semibold tracking-tight text-[#18181B] sm:text-3xl dark:text-[#F4F4F5]">
          Get in Touch With PIXORA STUDIO
        </h1>
        <p className="mt-2 text-sm leading-relaxed text-[#52525B] dark:text-[#B4B4C0]">
          Report a bug, suggest a template or feature, or ask a question about your account and privacy controls.
        </p>
      </header>

      <div className="grid grid-cols-1 gap-6 md:grid-cols-12">
        <div className="md:col-span-7">
          {!authReady ? (
            <div className="rounded-xl border border-[#E4E4E8] bg-white p-6 text-xs text-[#52525B] dark:border-[#272732] dark:bg-[#15151B] dark:text-[#B4B4C0]">
              Checking sign-in status...
            </div>
          ) : !isSignedIn ? (
            <div className="rounded-xl border border-[#E4E4E8] bg-white p-6 space-y-4 dark:border-[#272732] dark:bg-[#15151B]">
              <div className="flex items-center gap-2 text-[#18181B] dark:text-[#F4F4F5]">
                <Mail className="h-4 w-4 text-[#6D28D9] dark:text-[#A78BFA]" />
                <h2 className="font-display text-sm font-semibold">
                  Sign in to send a verified support inquiry
                </h2>
              </div>
              <p className="text-xs leading-relaxed text-[#52525B] dark:text-[#B4B4C0]">
                To prevent automated spam and connect your message to your workspace account, please sign in with Google before submitting a support request or bug report.
              </p>
              <button
                type="button"
                disabled={signingIn || !firebaseConfigured}
                onClick={() => void signInWithGoogle()}
                className="inline-flex h-10 items-center gap-2 rounded-lg bg-[#6D28D9] px-4 text-xs font-medium text-white hover:bg-[#5B21B6] disabled:opacity-60 dark:bg-[#7C3AED]"
              >
                {signingIn ? 'Signing in...' : 'Sign In with Google'}
              </button>
            </div>
          ) : (
            <form
              onSubmit={handleSubmit}
              className="rounded-xl border border-[#E4E4E8] bg-white p-6 space-y-4 dark:border-[#272732] dark:bg-[#15151B]"
            >
              {submitted && (
                <div className="flex items-start gap-2 rounded-lg border border-emerald-200 bg-emerald-50 p-3 text-xs text-emerald-800 dark:border-emerald-900/50 dark:bg-emerald-950/30 dark:text-emerald-300">
                  <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" />
                  <span>Thank you! Your message has been recorded in Firestore for review.</span>
                </div>
              )}

              <label className="block">
                <span className="text-xs font-medium text-[#52525B] dark:text-[#B4B4C0]">
                  Inquiry Type
                </span>
                <select
                  value={category}
                  onChange={(e) =>
                    setCategory(e.target.value as 'suggestion' | 'bug' | 'feature_request' | 'ai_failure')
                  }
                  className="mt-1 h-10 w-full rounded-lg border border-[#E4E4E8] bg-white px-3 text-sm text-[#18181B] dark:border-[#272732] dark:bg-[#1C1C24] dark:text-[#F4F4F5]"
                >
                  <option value="suggestion">General Support / Question</option>
                  <option value="bug">Report a Bug</option>
                  <option value="ai_failure">Report Failed AI Generation</option>
                  <option value="feature_request">Template or Feature Request</option>
                </select>
              </label>

              <label className="block">
                <span className="text-xs font-medium text-[#52525B] dark:text-[#B4B4C0]">
                  Subject
                </span>
                <input
                  type="text"
                  required
                  maxLength={120}
                  value={subject}
                  onChange={(e) => setSubject(e.target.value)}
                  placeholder="Brief summary of your question or request"
                  className="mt-1 h-10 w-full rounded-lg border border-[#E4E4E8] bg-white px-3 text-sm text-[#18181B] dark:border-[#272732] dark:bg-[#1C1C24] dark:text-[#F4F4F5]"
                />
              </label>

              <label className="block">
                <span className="text-xs font-medium text-[#52525B] dark:text-[#B4B4C0]">
                  Message
                </span>
                <textarea
                  required
                  rows={5}
                  maxLength={2000}
                  value={message}
                  onChange={(e) => setMessage(e.target.value)}
                  placeholder="Share device details, steps, or template ideas..."
                  className="mt-1 w-full rounded-lg border border-[#E4E4E8] bg-white p-3 text-sm text-[#18181B] dark:border-[#272732] dark:bg-[#1C1C24] dark:text-[#F4F4F5]"
                />
              </label>

              <button
                type="submit"
                disabled={submitting}
                className="inline-flex h-10 items-center gap-2 rounded-lg bg-[#6D28D9] px-5 text-xs font-medium text-white hover:bg-[#5B21B6] disabled:opacity-60 dark:bg-[#7C3AED]"
              >
                <Send className="h-3.5 w-3.5" />
                {submitting ? 'Sending...' : 'Submit Inquiry'}
              </button>
            </form>
          )}
        </div>

        <aside className="space-y-4 md:col-span-5">
          <div className="rounded-xl border border-[#E4E4E8] bg-white p-5 space-y-2 dark:border-[#272732] dark:bg-[#15151B]">
            <h2 className="font-display text-sm font-semibold text-[#18181B] dark:text-[#F4F4F5]">
              Self-Service Resources
            </h2>
            <p className="text-xs leading-relaxed text-[#52525B] dark:text-[#B4B4C0]">
              Many common questions about editing templates, PNG/JPG export, AI monthly limits, and account deletion are answered immediately in our Help Center.
            </p>
            <a
              href={getPathForSection('help')}
              onClick={(e) => {
                e.preventDefault();
                navigate('help');
              }}
              className="inline-flex items-center gap-1 pt-1 text-xs font-medium text-[#6D28D9] hover:text-[#5B21B6] dark:text-[#A78BFA]"
            >
              Browse Help / FAQ
              <ArrowRight className="h-3.5 w-3.5" />
            </a>
          </div>

          <div className="rounded-xl border border-[#E4E4E8] bg-white p-5 space-y-2 dark:border-[#272732] dark:bg-[#15151B]">
            <h2 className="font-display text-sm font-semibold text-[#18181B] dark:text-[#F4F4F5]">
              Privacy & Data Requests
            </h2>
            <p className="text-xs leading-relaxed text-[#52525B] dark:text-[#B4B4C0]">
              You can export designs or permanently delete your account and stored metadata anytime directly from Account settings.
            </p>
            <a
              href={getPathForSection('privacy')}
              onClick={(e) => {
                e.preventDefault();
                navigate('privacy');
              }}
              className="inline-flex items-center gap-1 pt-1 text-xs font-medium text-[#6D28D9] hover:text-[#5B21B6] dark:text-[#A78BFA]"
            >
              Read Privacy Policy (Draft)
              <ArrowRight className="h-3.5 w-3.5" />
            </a>
          </div>
        </aside>
      </div>
    </div>
  );
}

export function PrivacyPolicyPage() {
  const { navigate } = useWorkspace();

  return (
    <article className="space-y-6 max-w-3xl">
      <header className="border-b border-[#E4E4E8] pb-6 dark:border-[#272732]">
        <p className="text-xs font-medium text-amber-700 dark:text-amber-400">
          Draft Policy — Pending formal legal counsel review before commercial launch
        </p>
        <h1 className="mt-1.5 font-display text-2xl font-semibold tracking-tight text-[#18181B] sm:text-3xl dark:text-[#F4F4F5]">
          Privacy Policy (Draft)
        </h1>
        <p className="mt-2 text-xs text-[#71717A] dark:text-[#8A8A98]">
          Applies to PIXORA STUDIO pre-launch web application · No corporate legal entity claimed prior to formal incorporation.
        </p>
      </header>

      <div className="space-y-5 text-sm leading-relaxed text-[#52525B] dark:text-[#B4B4C0]">
        <section className="space-y-2">
          <h2 className="flex items-center gap-2 font-display text-base font-semibold text-[#18181B] dark:text-[#F4F4F5]">
            <Lock className="h-4 w-4 text-[#6D28D9] dark:text-[#A78BFA]" />
            1. Information We Collect & Store
          </h2>
          <p>
            When you sign in using Google via Firebase Authentication, PIXORA STUDIO stores your unique account ID, email address, display name, language/currency/timezone preferences, referral code, plan tier, AI usage counters, and synced project metadata in Cloud Firestore isolated strictly to your user ID.
          </p>
          <p>
            Editable design documents and uploaded local images are saved privately in your browser (IndexedDB and user-scoped localStorage) so multiple users on a shared device do not see one another&apos;s workspace files.
          </p>
        </section>

        <section className="space-y-2">
          <h2 className="font-display text-base font-semibold text-[#18181B] dark:text-[#F4F4F5]">
            2. AI Processing Transparency
          </h2>
          <p>
            Optional AI tools (AI Design Layout Generator, AI Content Writer, Talk to Your Design, AI Design Checker, and Smart Resize) run through our protected server routes using Google Gemini models. Layout generators and editors transmit only your explicit prompt or a lightweight JSON summary of canvas text and coordinates—never unrelated gallery files. Background Remover runs 100% locally in your browser. If you explicitly use the Uploaded Design Image tab inside AI Design Checker, only the selected design image is sent to Gemini for visual critique.
          </p>
        </section>

        <section className="space-y-2">
          <h2 className="font-display text-base font-semibold text-[#18181B] dark:text-[#F4F4F5]">
            3. Zero Payment Card Collection
          </h2>
          <p>
            PIXORA STUDIO does not collect, process, or store credit cards, debit cards, UPI IDs, or bank information. Live paid subscriptions remain disabled until an authorized third-party payment gateway is connected.
          </p>
        </section>

        <section className="space-y-2">
          <h2 className="font-display text-base font-semibold text-[#18181B] dark:text-[#F4F4F5]">
            4. Security, Search Indexing & Account Deletion
          </h2>
          <p>
            Private user routes and project data are excluded from search engines via robots.txt and noindex metadata, protected by Firebase Authentication tokens and Firestore Security Rules. You may permanently delete your account and workspace data anytime in Account &gt; Danger Zone.
          </p>
        </section>
      </div>

      <div className="flex flex-wrap gap-3 border-t border-[#E4E4E8] pt-5 dark:border-[#272732]">
        <a
          href={getPathForSection('terms')}
          onClick={(e) => {
            e.preventDefault();
            navigate('terms');
          }}
          className="text-xs font-medium text-[#6D28D9] hover:text-[#5B21B6] dark:text-[#A78BFA]"
        >
          Read Terms of Service (Draft) →
        </a>
        <button
          type="button"
          onClick={() => navigate('account')}
          className="text-xs font-medium text-[#52525B] hover:text-[#18181B] dark:text-[#B4B4C0]"
        >
          Manage Account Privacy →
        </button>
      </div>
    </article>
  );
}

export function TermsOfServicePage() {
  const { navigate } = useWorkspace();

  return (
    <article className="space-y-6 max-w-3xl">
      <header className="border-b border-[#E4E4E8] pb-6 dark:border-[#272732]">
        <p className="text-xs font-medium text-amber-700 dark:text-amber-400">
          Draft Terms — Pending formal legal counsel review before commercial launch
        </p>
        <h1 className="mt-1.5 font-display text-2xl font-semibold tracking-tight text-[#18181B] sm:text-3xl dark:text-[#F4F4F5]">
          Terms of Service (Draft)
        </h1>
        <p className="mt-2 text-xs text-[#71717A] dark:text-[#8A8A98]">
          Outline of intended service rules for PIXORA STUDIO prior to commercial billing activation.
        </p>
      </header>

      <div className="space-y-5 text-sm leading-relaxed text-[#52525B] dark:text-[#B4B4C0]">
        <section className="space-y-2">
          <h2 className="flex items-center gap-2 font-display text-base font-semibold text-[#18181B] dark:text-[#F4F4F5]">
            <FileText className="h-4 w-4 text-[#6D28D9] dark:text-[#A78BFA]" />
            1. Ownership of Your Creative Work
          </h2>
          <p>
            You retain ownership of the original copy, brand assets, layouts, and exported PNG/JPG images you create with PIXORA STUDIO, subject to rights in any third-party media you upload. Built-in editable templates are provided for customization inside your designs.
          </p>
        </section>

        <section className="space-y-2">
          <h2 className="font-display text-base font-semibold text-[#18181B] dark:text-[#F4F4F5]">
            2. Free Plan Quotas & Fair Usage
          </h2>
          <p>
            The Free Plan includes core editor features, editable templates, standard exports, and 10 server-enforced AI actions per UTC calendar month. Attempting to bypass rate limits, manipulate quota counters, or abuse referral links is prohibited.
          </p>
        </section>

        <section className="space-y-2">
          <h2 className="font-display text-base font-semibold text-[#18181B] dark:text-[#F4F4F5]">
            3. AI Outputs & Human Review
          </h2>
          <p>
            AI-generated headlines, layouts, translations, and quality feedback are editable starting points. You are responsible for reviewing accuracy, spelling, and compliance before publishing exported graphics.
          </p>
        </section>

        <section className="space-y-2">
          <h2 className="font-display text-base font-semibold text-[#18181B] dark:text-[#F4F4F5]">
            4. Acceptable Use
          </h2>
          <p>
            You agree not to use PIXORA STUDIO to create unlawful, deceptive, abusive, or intellectual-property-infringing content, or to probe or disrupt server endpoints.
          </p>
        </section>
      </div>

      <div className="flex flex-wrap gap-3 border-t border-[#E4E4E8] pt-5 dark:border-[#272732]">
        <a
          href={getPathForSection('privacy')}
          onClick={(e) => {
            e.preventDefault();
            navigate('privacy');
          }}
          className="text-xs font-medium text-[#6D28D9] hover:text-[#5B21B6] dark:text-[#A78BFA]"
        >
          Read Privacy Policy (Draft) →
        </a>
        <a
          href={getPathForSection('contact')}
          onClick={(e) => {
            e.preventDefault();
            navigate('contact');
          }}
          className="text-xs font-medium text-[#52525B] hover:text-[#18181B] dark:text-[#B4B4C0]"
        >
          Contact Support →
        </a>
      </div>
    </article>
  );
}

export function HelpFaqPage() {
  const { openOnboardingModal } = useAuth();
  const { navigate, openFeedbackModal } = useWorkspace();
  const [query, setQuery] = useState('');
  const [openId, setOpenId] = useState<string | null>(HELP_FAQ_ITEMS[0].id);

  const filteredFaqs = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return HELP_FAQ_ITEMS;
    return HELP_FAQ_ITEMS.filter(
      (item) =>
        item.question.toLowerCase().includes(q) ||
        item.answer.toLowerCase().includes(q) ||
        item.category.toLowerCase().includes(q)
    );
  }, [query]);

  return (
    <div className="space-y-8 max-w-3xl">
      <header className="border-b border-[#E4E4E8] pb-6 dark:border-[#272732]">
        <p className="text-xs font-medium text-[#6D28D9] dark:text-[#A78BFA]">Help Center</p>
        <h1 className="mt-1.5 font-display text-2xl font-semibold tracking-tight text-[#18181B] sm:text-3xl dark:text-[#F4F4F5]">
          Frequently Asked Questions
        </h1>
        <p className="mt-2 text-sm leading-relaxed text-[#52525B] dark:text-[#B4B4C0]">
          Clear answers on templates, editing, exporting, AI monthly limits, languages, and account privacy.
        </p>

        <div className="relative mt-4 max-w-md">
          <Search
            aria-hidden="true"
            className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-[#71717A]"
          />
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search help articles..."
            aria-label="Search help articles"
            className="h-10 w-full rounded-lg border border-[#E4E4E8] bg-white pr-3.5 pl-10 text-sm text-[#18181B] placeholder:text-[#71717A] dark:border-[#272732] dark:bg-[#15151B] dark:text-[#F4F4F5]"
          />
        </div>
      </header>

      <section className="rounded-xl border border-[#6D28D9]/25 bg-[#F5F3FF]/50 p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4 dark:border-[#8B5CF6]/30 dark:bg-[#7C3AED]/10">
        <div>
          <p className="text-xs font-semibold text-[#5B21B6] dark:text-[#DDD6FE]">
            Controlled Beta Quick-Start &amp; Feedback
          </p>
          <p className="mt-1 text-xs leading-relaxed text-[#52525B] dark:text-[#B4B4C0]">
            New to PIXORA STUDIO? Walk through the 5-step beta guide or report a bug / failed AI run directly.
          </p>
        </div>
        <div className="flex flex-wrap gap-2 shrink-0">
          <button
            type="button"
            onClick={openOnboardingModal}
            className="rounded-lg border border-[#E4E4E8] bg-white px-3 py-2 text-xs font-medium text-[#18181B] hover:border-[#6D28D9]/50 dark:border-[#272732] dark:bg-[#15151B] dark:text-[#F4F4F5]"
          >
            Open 5-Step Guide
          </button>
          <button
            type="button"
            onClick={() => openFeedbackModal({ pageContext: '/help' })}
            className="rounded-lg bg-[#6D28D9] px-3.5 py-2 text-xs font-medium text-white hover:bg-[#5B21B6] dark:bg-[#7C3AED]"
          >
            Report Bug / Feedback
          </button>
        </div>
      </section>

      {filteredFaqs.length === 0 ? (
        <div className="rounded-xl border border-dashed border-[#D4D4DC] bg-white p-8 text-center dark:border-[#363645] dark:bg-[#15151B]">
          <HelpCircle className="mx-auto h-5 w-5 text-[#71717A]" />
          <p className="mt-2 text-sm font-medium text-[#18181B] dark:text-[#F4F4F5]">
            No matching answers found
          </p>
          <p className="mt-1 text-xs text-[#71717A] dark:text-[#8A8A98]">
            Try another keyword or reach out directly on the Contact page.
          </p>
        </div>
      ) : (
        <div className="divide-y divide-[#E4E4E8] rounded-xl border border-[#E4E4E8] bg-white dark:divide-[#272732] dark:border-[#272732] dark:bg-[#15151B]">
          {filteredFaqs.map((item) => {
            const isOpen = openId === item.id;
            return (
              <div key={item.id} className="p-4 sm:p-5">
                <button
                  type="button"
                  aria-expanded={isOpen}
                  onClick={() => setOpenId(isOpen ? null : item.id)}
                  className="flex w-full items-start justify-between gap-4 text-left"
                >
                  <div>
                    <p className="text-[11px] font-medium text-[#6D28D9] dark:text-[#A78BFA]">
                      {item.category}
                    </p>
                    <h2 className="mt-0.5 font-display text-sm font-semibold text-[#18181B] dark:text-[#F4F4F5]">
                      {item.question}
                    </h2>
                  </div>
                  <ChevronDown
                    className={`mt-1 h-4 w-4 shrink-0 text-[#71717A] transition-transform ${
                      isOpen ? 'rotate-180' : ''
                    }`}
                  />
                </button>
                {isOpen && (
                  <p className="mt-3 text-xs leading-relaxed text-[#52525B] dark:text-[#B4B4C0]">
                    {item.answer}
                  </p>
                )}
              </div>
            );
          })}
        </div>
      )}

      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#E4E4E8] bg-white p-5 dark:border-[#272732] dark:bg-[#15151B]">
        <div>
          <p className="text-sm font-medium text-[#18181B] dark:text-[#F4F4F5]">
            Still have a question?
          </p>
          <p className="text-xs text-[#71717A] dark:text-[#8A8A98]">
            Send a message through our Contact page or browse editable templates to get started.
          </p>
        </div>
        <a
          href={getPathForSection('contact')}
          onClick={(e) => {
            e.preventDefault();
            navigate('contact');
          }}
          className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-[#6D28D9] px-4 text-xs font-medium text-white hover:bg-[#5B21B6] dark:bg-[#7C3AED]"
        >
          Contact Support
          <ArrowRight className="h-3.5 w-3.5" />
        </a>
      </div>
    </div>
  );
}
