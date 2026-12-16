import { ShieldCheck, FileText, Sparkles, X } from 'lucide-react';
import { useWorkspace } from '../../context/WorkspaceContext';
import type { LegalDocTab } from '../../types/saas';

const TABS: Array<{ id: LegalDocTab; label: string }> = [
  { id: 'privacy', label: 'Privacy Policy' },
  { id: 'terms', label: 'Terms of Service' },
  { id: 'ai-disclosure', label: 'AI Usage Disclosure' },
];

export function LegalModal() {
  const { legalModalTab, openLegalModal, closeLegalModal } = useWorkspace();

  if (!legalModalTab) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-neutral-950/50 backdrop-blur-[2px] p-4"
      role="dialog"
      aria-modal="true"
      aria-label="PIXORA STUDIO Legal and Privacy Information"
    >
      <div className="w-full max-w-2xl max-h-[85vh] flex flex-col rounded-2xl border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-neutral-900 shadow-2xl overflow-hidden">
        <div className="flex items-center justify-between px-6 py-4 border-b border-neutral-200 dark:border-neutral-800">
          <div className="flex items-center gap-2.5">
            <ShieldCheck className="h-5 w-5 text-violet-600 dark:text-violet-400" />
            <div>
              <h2 className="text-base font-semibold text-neutral-900 dark:text-neutral-100">
                Trust, Privacy & Legal Policies
              </h2>
              <p className="text-xs text-amber-700 dark:text-amber-400">
                Draft Policy Text — Pending formal legal counsel review before commercial launch
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={closeLegalModal}
            className="p-2 rounded-lg text-neutral-500 hover:text-neutral-900 dark:hover:text-neutral-100 hover:bg-neutral-100 dark:hover:bg-neutral-800 transition-colors"
            aria-label="Close legal policy viewer"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="flex gap-1 px-6 pt-3 border-b border-neutral-200 dark:border-neutral-800 bg-neutral-50/70 dark:bg-neutral-950/40">
          {TABS.map((tab) => {
            const active = legalModalTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => openLegalModal(tab.id)}
                className={`px-3.5 py-2 text-xs font-medium border-b-2 transition-colors ${
                  active
                    ? 'border-violet-600 text-violet-700 dark:text-violet-300'
                    : 'border-transparent text-neutral-600 dark:text-neutral-400 hover:text-neutral-900 dark:hover:text-neutral-200'
                }`}
              >
                {tab.label}
              </button>
            );
          })}
        </div>

        <div className="flex-1 overflow-y-auto px-6 py-5 space-y-4 text-sm text-neutral-700 dark:text-neutral-300 leading-relaxed">
          {legalModalTab === 'privacy' && (
            <>
              <div className="flex items-center gap-2 text-neutral-900 dark:text-neutral-100 font-semibold">
                <FileText className="h-4 w-4 text-violet-600 dark:text-violet-400" />
                <h3>PIXORA STUDIO Privacy Policy (Draft)</h3>
              </div>
              <p>
                This draft describes how PIXORA STUDIO handles user data in its current pre-launch build.
                No corporate registration entity is claimed until formal incorporation and legal review are completed.
              </p>
              <div className="space-y-2">
                <h4 className="font-semibold text-neutral-900 dark:text-neutral-100">1. Data We Store</h4>
                <p>
                  When you sign in with Google via Firebase Authentication, we store your account identifier,
                  email address, display name, locale preferences, referral code, plan status, usage counters,
                  and synced project metadata in Cloud Firestore isolated strictly to your user ID.
                </p>
                <p>
                  Full editable design canvas files and uploaded local assets are stored privately in your
                  browser (IndexedDB and localStorage) scoped to your user account so other users on the same
                  device cannot view your workspace.
                </p>
              </div>
              <div className="space-y-2">
                <h4 className="font-semibold text-neutral-900 dark:text-neutral-100">2. Zero Payment Card Storage</h4>
                <p>
                  PIXORA STUDIO does not collect, process, or store credit card, debit card, UPI, or bank details.
                  Live paid checkout is currently disabled until a verified third-party payment processor is integrated.
                </p>
              </div>
              <div className="space-y-2">
                <h4 className="font-semibold text-neutral-900 dark:text-neutral-100">3. Access Isolation & Account Deletion</h4>
                <p>
                  Private user records and project metadata are protected by server-side token verification and
                  Firestore Security Rules. You may permanently delete your account and associated workspace data
                  at any time from Account &gt; Danger Zone.
                </p>
              </div>
            </>
          )}

          {legalModalTab === 'terms' && (
            <>
              <div className="flex items-center gap-2 text-neutral-900 dark:text-neutral-100 font-semibold">
                <FileText className="h-4 w-4 text-violet-600 dark:text-violet-400" />
                <h3>PIXORA STUDIO Terms of Service (Draft)</h3>
              </div>
              <p>
                These draft terms outline intended usage rules for PIXORA STUDIO and will be reviewed by
                qualified legal counsel prior to enabling commercial subscriptions.
              </p>
              <div className="space-y-2">
                <h4 className="font-semibold text-neutral-900 dark:text-neutral-100">1. Ownership of Your Designs</h4>
                <p>
                  You retain ownership of the text, layouts, brand assets, and exported PNG/JPG graphics you
                  create in PIXORA STUDIO, subject to applicable rights in any media you upload.
                </p>
              </div>
              <div className="space-y-2">
                <h4 className="font-semibold text-neutral-900 dark:text-neutral-100">2. Free Plan & Quota Fairness</h4>
                <p>
                  The Free Plan provides access to the core editor, starter templates, exports, and a clearly
                  bounded monthly AI action quota (currently 10 AI actions per UTC calendar month). Attempting to
                  bypass server-enforced usage limits or abuse referral tracking is prohibited.
                </p>
              </div>
              <div className="space-y-2">
                <h4 className="font-semibold text-neutral-900 dark:text-neutral-100">3. Acceptable Use</h4>
                <p>
                  Do not use PIXORA STUDIO or its AI tools to generate unlawful, harmful, deceptive, or
                  rights-infringing material.
                </p>
              </div>
            </>
          )}

          {legalModalTab === 'ai-disclosure' && (
            <>
              <div className="flex items-center gap-2 text-neutral-900 dark:text-neutral-100 font-semibold">
                <Sparkles className="h-4 w-4 text-violet-600 dark:text-violet-400" />
                <h3>AI Usage & Transparency Disclosure (Draft)</h3>
              </div>
              <p>
                PIXORA STUDIO uses server-side Google Gemini AI models to power optional creative assistance:
                AI Design Layout Generator, AI Content Writer, Talk to Your Design, AI Design Checker, and Smart Resize.
                Background Remover runs 100% locally on your device.
              </p>
              <div className="space-y-2">
                <h4 className="font-semibold text-neutral-900 dark:text-neutral-100">1. What Is Sent to the AI Model</h4>
                <p>
                  When you explicitly click an AI action, PIXORA STUDIO sends your text prompt or a lightweight
                  structural JSON summary of canvas layers (coordinates, typography, colors, text copy) to the
                  server AI route. Layout snapshots never transmit unrelated gallery binaries; only the Uploaded Design
                  Image tab inside AI Design Checker sends the selected design image when you request a visual critique.
                </p>
              </div>
              <div className="space-y-2">
                <h4 className="font-semibold text-neutral-900 dark:text-neutral-100">2. Honest Limits & Human Review</h4>
                <p>
                  AI-generated layouts, Hindi/English copy, and quality scores are editable starting points and
                  should always be reviewed by you before publishing. All AI requests count toward your visible
                  monthly quota and are logged (token count and estimated reference cost) for system reliability.
                </p>
              </div>
            </>
          )}
        </div>

        <div className="px-6 py-3.5 border-t border-neutral-200 dark:border-neutral-800 flex items-center justify-between bg-neutral-50/70 dark:bg-neutral-950/40">
          <span className="text-xs text-neutral-500 dark:text-neutral-400">
            Last updated for Phase 4 pre-launch review
          </span>
          <button
            type="button"
            onClick={closeLegalModal}
            className="rounded-lg bg-neutral-900 dark:bg-neutral-100 text-white dark:text-neutral-900 text-xs font-medium px-4 py-2 hover:opacity-90 transition-opacity"
          >
            Done
          </button>
        </div>
      </div>
    </div>
  );
}
