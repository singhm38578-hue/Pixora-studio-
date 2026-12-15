import { useWorkspace } from '../../context/WorkspaceContext';
import { useI18n } from '../../lib/i18n/translations';
import { TemplateDiscoverySection } from '../templates/TemplateDiscoverySection';

export function TemplatesScreen() {
  const { templateCategoryFilter, setTemplateCategoryFilter } = useWorkspace();
  const { t } = useI18n();

  return (
    <div className="space-y-8">
      <header className="border-b border-[#E4E4E8] pb-6 dark:border-[#272732]">
        <p className="text-xs font-medium text-[#6D28D9] dark:text-[#A78BFA]">
          {t.brandTagline}
        </p>
        <h1 className="mt-1.5 font-display text-2xl font-semibold tracking-tight text-[#18181B] sm:text-3xl dark:text-[#F4F4F5]">
          {t.nav.templates}
        </h1>
        <p className="mt-1.5 max-w-2xl text-sm text-[#52525B] dark:text-[#B4B4C0]">
          {t.templates.sectionSubtitle}
        </p>
      </header>

      <TemplateDiscoverySection
        id="templates-catalog"
        controlledCategory={templateCategoryFilter}
        onCategoryChange={setTemplateCategoryFilter}
      />
    </div>
  );
}
