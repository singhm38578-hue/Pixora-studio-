import { useEffect, useRef, useState } from 'react';
import {
  Check,
  Copy,
  PenTool,
  Plus,
  RotateCcw,
  Sparkles,
  Trash2,
  Upload,
} from 'lucide-react';
import { useWorkspace } from '../../context/WorkspaceContext';
import {
  formatDateTime,
  getContrastRatio,
  isValidHexColor,
  processImageFile,
} from '../../lib/storage';
import type { BrandFontOption } from '../../types/workspace';
import { ConfirmDialog } from '../ui/ConfirmDialog';

const BRAND_FONTS: Array<{ name: BrandFontOption; tone: string }> = [
  { name: 'Plus Jakarta Sans', tone: 'Clean geometric sans' },
  { name: 'DM Sans', tone: 'Calm modern grotesque' },
  { name: 'Manrope', tone: 'Crisp contemporary sans' },
  { name: 'Outfit', tone: 'Rounded architectural sans' },
  { name: 'Playfair Display', tone: 'Editorial high-contrast serif' },
  { name: 'Lora', tone: 'Warm readable serif' },
];

const CURATED_SWATCHES = [
  '#6D28D9',
  '#18181B',
  '#2563EB',
  '#0F766E',
  '#B45309',
  '#BE123C',
  '#475569',
];

export function BrandWorkspaceScreen() {
  const {
    brandKit,
    brandProfiles,
    activeBrandId,
    selectBrandProfile,
    createBrandProfile,
    duplicateBrandProfile,
    deleteBrandProfile,
    saveBrandKit,
    resetBrandKit,
    libraryAssets,
    addImageAsset,
    settings,
    navigate,
    openCreateWithMode,
    pushToast,
  } = useWorkspace();

  const logoInputRef = useRef<HTMLInputElement | null>(null);

  const [brandName, setBrandName] = useState(brandKit.brandName);
  const [tagline, setTagline] = useState(brandKit.tagline || '');
  const [businessDescription, setBusinessDescription] = useState(
    brandKit.businessDescription || ''
  );
  const [logoDataUrl, setLogoDataUrl] = useState<string | null>(brandKit.logoDataUrl);
  const [logoName, setLogoName] = useState<string | null>(brandKit.logoName);
  const [primaryColor, setPrimaryColor] = useState(brandKit.primaryColor);
  const [secondaryColor, setSecondaryColor] = useState(brandKit.secondaryColor);
  const [accentColor, setAccentColor] = useState(brandKit.accentColor || '#F59E0B');
  const [headingFont, setHeadingFont] = useState<BrandFontOption>(brandKit.headingFont);
  const [bodyFont, setBodyFont] = useState<BrandFontOption>(brandKit.bodyFont);
  const [confirmResetOpen, setConfirmResetOpen] = useState(false);
  const [confirmDeleteOpen, setConfirmDeleteOpen] = useState(false);

  useEffect(() => {
    setBrandName(brandKit.brandName);
    setTagline(brandKit.tagline || '');
    setBusinessDescription(brandKit.businessDescription || '');
    setLogoDataUrl(brandKit.logoDataUrl);
    setLogoName(brandKit.logoName);
    setPrimaryColor(brandKit.primaryColor);
    setSecondaryColor(brandKit.secondaryColor);
    setAccentColor(brandKit.accentColor || '#F59E0B');
    setHeadingFont(brandKit.headingFont);
    setBodyFont(brandKit.bodyFont);
  }, [brandKit]);

  const savedLogos = libraryAssets.filter(
    (asset) => asset.kind === 'image' && asset.dataUrl && asset.category === 'logos'
  );

  const primarySafeHex = isValidHexColor(primaryColor) ? primaryColor : '#6D28D9';
  const secondarySafeHex = isValidHexColor(secondaryColor) ? secondaryColor : '#18181B';
  const accentSafeHex = isValidHexColor(accentColor) ? accentColor : '#F59E0B';
  const contrastOnWhite = getContrastRatio(primarySafeHex, '#FFFFFF');

  const handleLogoUpload = async (file: File | undefined) => {
    if (!file) return;
    try {
      const processed = await processImageFile(file, 640);
      const cleanName = file.name.replace(/\.[^/.]+$/, '');
      setLogoDataUrl(processed.dataUrl);
      setLogoName(cleanName);
      addImageAsset({
        name: cleanName,
        category: 'logos',
        dataUrl: processed.dataUrl,
        width: processed.width,
        height: processed.height,
        sizeBytes: processed.sizeBytes,
        mimeType: processed.mimeType,
      });
    } catch (error) {
      pushToast({
        title: 'Logo upload failed',
        description: error instanceof Error ? error.message : 'Please select a valid image file.',
        tone: 'warning',
      });
    } finally {
      if (logoInputRef.current) logoInputRef.current.value = '';
    }
  };

  const handleSave = (event: React.FormEvent) => {
    event.preventDefault();
    saveBrandKit({
      id: activeBrandId,
      brandName: brandName.trim(),
      tagline: tagline.trim(),
      businessDescription: businessDescription.trim(),
      logoDataUrl,
      logoName,
      primaryColor: primarySafeHex,
      secondaryColor: secondarySafeHex,
      accentColor: accentSafeHex,
      headingFont,
      bodyFont,
    });
  };

  const previewTitle = brandName.trim() || 'Your Brand Name';

  return (
    <div className="space-y-7">
      <header className="flex flex-col justify-between gap-4 border-b border-[#E4E4E8] pb-5 sm:flex-row sm:items-end dark:border-[#272732]">
        <div>
          <h1 className="font-display text-2xl font-semibold tracking-tight text-[#18181B] sm:text-3xl dark:text-[#F4F4F5]">
            Brand Workspace
          </h1>
          <p className="mt-1 text-sm text-[#52525B] dark:text-[#B4B4C0]">
            Create multiple brand profiles with logos, palettes, fonts, and business descriptions to reuse across designs and AI copy.
          </p>
        </div>

        <button
          type="button"
          onClick={() => createBrandProfile()}
          className="inline-flex h-10 items-center gap-1.5 rounded-lg bg-[#6D28D9] px-4 text-xs font-medium text-white transition-studio hover:bg-[#5B21B6] whitespace-nowrap shrink-0 dark:bg-[#7C3AED] dark:hover:bg-[#8B5CF6]"
        >
          <Plus className="h-4 w-4" />
          New Brand Profile
        </button>
      </header>

      {/* Multi-Profile Selector Strip */}
      <section aria-label="Saved brand profiles" className="space-y-2.5">
        <div className="flex items-center justify-between">
          <p className="text-xs font-semibold uppercase tracking-wide text-[#71717A] dark:text-[#8A8A98]">
            Brand Profiles ({brandProfiles.length})
          </p>
          {brandKit.updatedAt && (
            <p className="tabular-nums text-xs text-[#71717A] dark:text-[#8A8A98]">
              Active saved {formatDateTime(brandKit.updatedAt, settings.language)}
            </p>
          )}
        </div>
        <div className="flex flex-wrap gap-2.5">
          {brandProfiles.map((profile) => {
            const isActive = profile.id === activeBrandId;
            return (
              <button
                key={profile.id}
                type="button"
                onClick={() => selectBrandProfile(profile.id)}
                className={`flex items-center gap-2.5 rounded-xl border px-3.5 py-2.5 text-left transition-studio ${
                  isActive
                    ? 'border-[#6D28D9] bg-[#F5F3FF] text-[#5B21B6] dark:border-[#8B5CF6] dark:bg-[#7C3AED]/15 dark:text-[#DDD6FE]'
                    : 'border-[#E4E4E8] bg-white text-[#18181B] hover:border-[#D4D4DC] dark:border-[#272732] dark:bg-[#15151B] dark:text-[#F4F4F5]'
                }`}
              >
                <span
                  className="h-6 w-6 shrink-0 rounded-md border border-black/10"
                  style={{ backgroundColor: profile.primaryColor }}
                />
                <div className="min-w-0">
                  <p className="max-w-[160px] truncate text-xs font-semibold">
                    {profile.brandName || 'Untitled Brand'}
                  </p>
                  <p className="text-[10px] opacity-75">
                    {isActive ? 'Active in Editor & AI' : profile.headingFont}
                  </p>
                </div>
              </button>
            );
          })}
        </div>
      </section>

      <div className="grid grid-cols-1 gap-8 lg:grid-cols-12">
        {/* Brand Profile Editor Form */}
        <form onSubmit={handleSave} className="space-y-7 lg:col-span-7">
          <section className="space-y-4">
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div>
                <label
                  htmlFor="brand-name-input"
                  className="block font-display text-xs font-semibold text-[#18181B] dark:text-[#F4F4F5]"
                >
                  Brand Name
                </label>
                <input
                  id="brand-name-input"
                  type="text"
                  maxLength={120}
                  value={brandName}
                  onChange={(event) => setBrandName(event.target.value)}
                  placeholder="e.g. Aarav Attire or Sharma Bakery"
                  className="mt-1.5 h-10 w-full rounded-lg border border-[#E4E4E8] bg-white px-3 text-sm text-[#18181B] placeholder:text-[#71717A] dark:border-[#272732] dark:bg-[#15151B] dark:text-[#F4F4F5]"
                />
              </div>

              <div>
                <label
                  htmlFor="brand-tagline-input"
                  className="block font-display text-xs font-semibold text-[#18181B] dark:text-[#F4F4F5]"
                >
                  Tagline (Optional)
                </label>
                <input
                  id="brand-tagline-input"
                  type="text"
                  maxLength={160}
                  value={tagline}
                  onChange={(event) => setTagline(event.target.value)}
                  placeholder="e.g. Handcrafted Festive Wear Since 1998"
                  className="mt-1.5 h-10 w-full rounded-lg border border-[#E4E4E8] bg-white px-3 text-sm text-[#18181B] placeholder:text-[#71717A] dark:border-[#272732] dark:bg-[#15151B] dark:text-[#F4F4F5]"
                />
              </div>
            </div>

            <div>
              <div className="flex items-center justify-between">
                <label
                  htmlFor="brand-description-input"
                  className="block font-display text-xs font-semibold text-[#18181B] dark:text-[#F4F4F5]"
                >
                  Business Description
                </label>
                <span className="font-mono-tabular text-[11px] text-[#71717A]">
                  {businessDescription.length}/600
                </span>
              </div>
              <textarea
                id="brand-description-input"
                rows={3}
                maxLength={600}
                value={businessDescription}
                onChange={(event) => setBusinessDescription(event.target.value)}
                placeholder="Describe what your shop, brand, or channel offers, your customers, and your location. Reused automatically in AI Content Writer and AI Layouts."
                className="mt-1.5 w-full resize-y rounded-lg border border-[#E4E4E8] bg-white px-3 py-2.5 text-sm text-[#18181B] placeholder:text-[#71717A] dark:border-[#272732] dark:bg-[#15151B] dark:text-[#F4F4F5]"
              />
            </div>
          </section>

          {/* Brand Logo */}
          <section className="space-y-3 border-t border-[#E4E4E8] pt-6 dark:border-[#272732]">
            <div>
              <h2 className="font-display text-sm font-semibold text-[#18181B] dark:text-[#F4F4F5]">
                Brand Logo
              </h2>
              <p className="mt-0.5 text-xs text-[#71717A] dark:text-[#8A8A98]">
                Upload a PNG, JPG, WebP, or SVG logo. Saved logos are immediately available inside the Design Editor Images tab.
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-4">
              <div className="flex h-20 w-20 shrink-0 items-center justify-center overflow-hidden rounded-xl border border-[#E4E4E8] bg-white p-2.5 dark:border-[#272732] dark:bg-[#15151B]">
                {logoDataUrl ? (
                  <img
                    src={logoDataUrl}
                    alt={logoName ? `${logoName} logo` : 'Brand logo preview'}
                    className="max-h-full max-w-full object-contain"
                  />
                ) : (
                  <span className="text-xs text-[#71717A] dark:text-[#8A8A98]">No logo</span>
                )}
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => logoInputRef.current?.click()}
                  className="inline-flex h-10 items-center gap-1.5 rounded-lg border border-[#E4E4E8] bg-white px-3.5 text-xs font-medium text-[#18181B] transition-studio hover:bg-[#F4F4F6] whitespace-nowrap dark:border-[#272732] dark:bg-[#15151B] dark:text-[#F4F4F5] dark:hover:bg-[#1C1C24]"
                >
                  <Upload className="h-3.5 w-3.5" />
                  {logoDataUrl ? 'Replace Logo' : 'Upload Logo'}
                </button>
                {logoDataUrl && (
                  <button
                    type="button"
                    onClick={() => {
                      setLogoDataUrl(null);
                      setLogoName(null);
                    }}
                    className="inline-flex h-10 items-center gap-1.5 rounded-lg px-3 text-xs font-medium text-[#DC2626] hover:bg-red-50 dark:text-red-400 dark:hover:bg-red-950/40"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                    Remove
                  </button>
                )}
                <input
                  ref={logoInputRef}
                  type="file"
                  accept="image/png,image/jpeg,image/webp,image/svg+xml"
                  className="hidden"
                  onChange={(event) => void handleLogoUpload(event.target.files?.[0])}
                />
              </div>
            </div>

            {savedLogos.length > 0 && (
              <div className="pt-2">
                <p className="text-xs text-[#71717A] dark:text-[#8A8A98]">
                  Or pick from your Creative Library logos:
                </p>
                <div className="mt-2 flex flex-wrap gap-2">
                  {savedLogos.map((asset) => (
                    <button
                      key={asset.id}
                      type="button"
                      onClick={() => {
                        setLogoDataUrl(asset.dataUrl ?? null);
                        setLogoName(asset.name);
                      }}
                      className={`flex h-12 w-12 items-center justify-center rounded-lg border bg-white p-1.5 transition-studio dark:bg-[#15151B] ${
                        logoDataUrl === asset.dataUrl
                          ? 'border-[#6D28D9] dark:border-[#8B5CF6]'
                          : 'border-[#E4E4E8] hover:border-[#D4D4DC] dark:border-[#272732]'
                      }`}
                      title={asset.name}
                    >
                      <img
                        src={asset.dataUrl}
                        alt={asset.name}
                        className="max-h-full max-w-full object-contain"
                      />
                    </button>
                  ))}
                </div>
              </div>
            )}
          </section>

          {/* Brand Colors */}
          <section className="space-y-4 border-t border-[#E4E4E8] pt-6 dark:border-[#272732]">
            <div>
              <h2 className="font-display text-sm font-semibold text-[#18181B] dark:text-[#F4F4F5]">
                Brand Colors
              </h2>
              <p className="mt-0.5 text-xs text-[#71717A] dark:text-[#8A8A98]">
                Primary, secondary, and highlight accent colors for buttons, headings, and badges.
              </p>
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
              <div className="rounded-xl border border-[#E4E4E8] bg-white p-3.5 dark:border-[#272732] dark:bg-[#15151B]">
                <label className="block text-xs font-medium text-[#52525B] dark:text-[#B4B4C0]">
                  Primary
                </label>
                <div className="mt-2 flex items-center gap-2">
                  <input
                    type="color"
                    value={primarySafeHex}
                    onChange={(event) => setPrimaryColor(event.target.value.toUpperCase())}
                    aria-label="Primary color picker"
                    className="h-9 w-9 shrink-0 cursor-pointer rounded-md border border-[#E4E4E8] bg-transparent p-0.5 dark:border-[#272732]"
                  />
                  <input
                    type="text"
                    value={primaryColor}
                    onChange={(event) => setPrimaryColor(event.target.value)}
                    aria-label="Primary color hex code"
                    className="h-9 w-full min-w-0 rounded-lg border border-[#E4E4E8] bg-white px-2.5 font-mono-tabular text-xs text-[#18181B] dark:border-[#272732] dark:bg-[#1C1C24] dark:text-[#F4F4F5]"
                  />
                </div>
                <p className="mt-1.5 font-mono-tabular text-[10px] text-[#71717A]">
                  White contrast {contrastOnWhite.toFixed(1)}:1
                </p>
              </div>

              <div className="rounded-xl border border-[#E4E4E8] bg-white p-3.5 dark:border-[#272732] dark:bg-[#15151B]">
                <label className="block text-xs font-medium text-[#52525B] dark:text-[#B4B4C0]">
                  Secondary
                </label>
                <div className="mt-2 flex items-center gap-2">
                  <input
                    type="color"
                    value={secondarySafeHex}
                    onChange={(event) => setSecondaryColor(event.target.value.toUpperCase())}
                    aria-label="Secondary color picker"
                    className="h-9 w-9 shrink-0 cursor-pointer rounded-md border border-[#E4E4E8] bg-transparent p-0.5 dark:border-[#272732]"
                  />
                  <input
                    type="text"
                    value={secondaryColor}
                    onChange={(event) => setSecondaryColor(event.target.value)}
                    aria-label="Secondary color hex code"
                    className="h-9 w-full min-w-0 rounded-lg border border-[#E4E4E8] bg-white px-2.5 font-mono-tabular text-xs text-[#18181B] dark:border-[#272732] dark:bg-[#1C1C24] dark:text-[#F4F4F5]"
                  />
                </div>
                <p className="mt-1.5 text-[10px] text-[#71717A]">Headlines &amp; ink</p>
              </div>

              <div className="rounded-xl border border-[#E4E4E8] bg-white p-3.5 dark:border-[#272732] dark:bg-[#15151B]">
                <label className="block text-xs font-medium text-[#52525B] dark:text-[#B4B4C0]">
                  Accent
                </label>
                <div className="mt-2 flex items-center gap-2">
                  <input
                    type="color"
                    value={accentSafeHex}
                    onChange={(event) => setAccentColor(event.target.value.toUpperCase())}
                    aria-label="Accent color picker"
                    className="h-9 w-9 shrink-0 cursor-pointer rounded-md border border-[#E4E4E8] bg-transparent p-0.5 dark:border-[#272732]"
                  />
                  <input
                    type="text"
                    value={accentColor}
                    onChange={(event) => setAccentColor(event.target.value)}
                    aria-label="Accent color hex code"
                    className="h-9 w-full min-w-0 rounded-lg border border-[#E4E4E8] bg-white px-2.5 font-mono-tabular text-xs text-[#18181B] dark:border-[#272732] dark:bg-[#1C1C24] dark:text-[#F4F4F5]"
                  />
                </div>
                <p className="mt-1.5 text-[10px] text-[#71717A]">Badges &amp; highlights</p>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <span className="text-xs text-[#71717A] dark:text-[#8A8A98]">Quick primary swatches:</span>
              {CURATED_SWATCHES.map((swatch) => (
                <button
                  key={swatch}
                  type="button"
                  onClick={() => setPrimaryColor(swatch)}
                  aria-label={`Set primary color to ${swatch}`}
                  className="flex h-7 w-7 items-center justify-center rounded-md border border-black/10 transition-studio hover:scale-105 dark:border-white/15"
                  style={{ backgroundColor: swatch }}
                >
                  {primarySafeHex.toLowerCase() === swatch.toLowerCase() && (
                    <Check className="h-3.5 w-3.5 text-white" />
                  )}
                </button>
              ))}
            </div>
          </section>

          {/* Brand Fonts */}
          <section className="space-y-4 border-t border-[#E4E4E8] pt-6 dark:border-[#272732]">
            <h2 className="font-display text-sm font-semibold text-[#18181B] dark:text-[#F4F4F5]">
              Brand Typography
            </h2>
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <label className="block">
                <span className="text-xs font-medium text-[#52525B] dark:text-[#B4B4C0]">
                  Heading Font
                </span>
                <select
                  value={headingFont}
                  onChange={(event) => setHeadingFont(event.target.value as BrandFontOption)}
                  className="mt-1.5 h-10 w-full rounded-lg border border-[#E4E4E8] bg-white px-3 text-sm text-[#18181B] dark:border-[#272732] dark:bg-[#15151B] dark:text-[#F4F4F5]"
                >
                  {BRAND_FONTS.map((font) => (
                    <option key={font.name} value={font.name}>
                      {font.name} — {font.tone}
                    </option>
                  ))}
                </select>
              </label>

              <label className="block">
                <span className="text-xs font-medium text-[#52525B] dark:text-[#B4B4C0]">
                  Body Font
                </span>
                <select
                  value={bodyFont}
                  onChange={(event) => setBodyFont(event.target.value as BrandFontOption)}
                  className="mt-1.5 h-10 w-full rounded-lg border border-[#E4E4E8] bg-white px-3 text-sm text-[#18181B] dark:border-[#272732] dark:bg-[#15151B] dark:text-[#F4F4F5]"
                >
                  {BRAND_FONTS.map((font) => (
                    <option key={font.name} value={font.name}>
                      {font.name} — {font.tone}
                    </option>
                  ))}
                </select>
              </label>
            </div>
          </section>

          {/* Actions */}
          <div className="flex flex-wrap items-center justify-between gap-2.5 border-t border-[#E4E4E8] pt-6 dark:border-[#272732]">
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => duplicateBrandProfile(activeBrandId)}
                className="inline-flex h-10 items-center gap-1.5 rounded-lg border border-[#E4E4E8] bg-white px-3 text-xs font-medium text-[#52525B] hover:bg-[#F4F4F6] dark:border-[#272732] dark:bg-[#15151B] dark:text-[#B4B4C0]"
              >
                <Copy className="h-3.5 w-3.5" />
                Duplicate
              </button>
              <button
                type="button"
                onClick={() => setConfirmResetOpen(true)}
                className="inline-flex h-10 items-center gap-1.5 rounded-lg border border-[#E4E4E8] bg-white px-3 text-xs font-medium text-[#52525B] hover:bg-[#F4F4F6] dark:border-[#272732] dark:bg-[#15151B] dark:text-[#B4B4C0]"
              >
                <RotateCcw className="h-3.5 w-3.5" />
                Reset
              </button>
              {brandProfiles.length > 1 && (
                <button
                  type="button"
                  onClick={() => setConfirmDeleteOpen(true)}
                  className="inline-flex h-10 items-center gap-1.5 rounded-lg px-3 text-xs font-medium text-[#DC2626] hover:bg-red-50 dark:text-red-400 dark:hover:bg-red-950/35"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                  Delete
                </button>
              )}
            </div>

            <button
              type="submit"
              className="inline-flex h-10 items-center gap-2 rounded-lg bg-[#6D28D9] px-5 text-xs font-medium text-white transition-studio hover:bg-[#5B21B6] whitespace-nowrap dark:bg-[#7C3AED] dark:hover:bg-[#8B5CF6]"
            >
              <Check className="h-4 w-4" />
              Save Brand Profile
            </button>
          </div>
        </form>

        {/* Live Brand Preview & Reuse Actions */}
        <aside className="lg:col-span-5">
          <div className="sticky top-20 space-y-4">
            <div className="rounded-xl border border-[#E4E4E8] bg-white p-6 dark:border-[#272732] dark:bg-[#15151B]">
              <p className="text-xs font-medium text-[#71717A] dark:text-[#8A8A98]">
                Live Brand Identity Preview
              </p>

              <div className="mt-4 overflow-hidden rounded-lg border border-[#E4E4E8] bg-[#FAFAFB] dark:border-[#272732] dark:bg-[#1C1C24]">
                <div className="h-2 w-full" style={{ backgroundColor: primarySafeHex }} />
                <div className="p-5">
                  <div className="flex items-center justify-between gap-3">
                    <div className="flex items-center gap-3">
                      {logoDataUrl ? (
                        <img
                          src={logoDataUrl}
                          alt="Brand logo"
                          className="h-9 w-9 rounded-md border border-black/10 bg-white object-contain p-1"
                        />
                      ) : (
                        <div
                          className="flex h-9 w-9 items-center justify-center rounded-md text-xs font-semibold text-white"
                          style={{ backgroundColor: secondarySafeHex }}
                        >
                          {previewTitle.slice(0, 2).toUpperCase()}
                        </div>
                      )}
                      <div>
                        <span
                          style={{ fontFamily: `"${headingFont}", sans-serif` }}
                          className="block text-sm font-semibold text-[#18181B] dark:text-[#F4F4F5]"
                        >
                          {previewTitle}
                        </span>
                        {tagline && (
                          <span className="block text-[11px] text-[#71717A] dark:text-[#8A8A98]">
                            {tagline}
                          </span>
                        )}
                      </div>
                    </div>
                    <span
                      className="rounded-md px-2 py-0.5 text-[10px] font-semibold text-white"
                      style={{ backgroundColor: accentSafeHex }}
                    >
                      BRAND
                    </span>
                  </div>

                  <h3
                    style={{
                      fontFamily: `"${headingFont}", sans-serif`,
                      color: secondarySafeHex,
                    }}
                    className="mt-5 text-xl font-semibold leading-tight tracking-tight dark:text-[#F4F4F5]"
                  >
                    Consistent visuals built for clarity.
                  </h3>

                  <p
                    style={{ fontFamily: `"${bodyFont}", sans-serif` }}
                    className="mt-2 text-xs leading-relaxed text-[#52525B] dark:text-[#B4B4C0]"
                  >
                    {businessDescription.trim() ||
                      `This preview reflects your heading font (${headingFont}), body font (${bodyFont}), and selected palette in real time.`}
                  </p>

                  <div className="mt-5 flex items-center gap-3">
                    <span
                      className="inline-flex items-center rounded-md px-3.5 py-1.5 text-xs font-medium text-white"
                      style={{ backgroundColor: primarySafeHex }}
                    >
                      Shop Now
                    </span>
                    <span className="font-mono-tabular text-[10px] text-[#71717A] dark:text-[#8A8A98]">
                      {primarySafeHex.toUpperCase()} · {secondarySafeHex.toUpperCase()} · {accentSafeHex.toUpperCase()}
                    </span>
                  </div>
                </div>
              </div>

              <div className="mt-4 space-y-2 border-t border-[#E4E4E8] pt-4 dark:border-[#272732]">
                <p className="text-xs font-medium text-[#18181B] dark:text-[#F4F4F5]">
                  Reuse Active Brand Across PIXORA
                </p>
                <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                  <button
                    type="button"
                    onClick={() => openCreateWithMode('ai')}
                    className="inline-flex h-9 items-center justify-center gap-1.5 rounded-lg border border-[#E4E4E8] bg-[#FAFAFB] px-3 text-xs font-medium text-[#18181B] hover:border-[#6D28D9]/50 dark:border-[#272732] dark:bg-[#1C1C24] dark:text-[#F4F4F5]"
                  >
                    <Sparkles className="h-3.5 w-3.5 text-[#6D28D9]" />
                    New Brand Design
                  </button>
                  <button
                    type="button"
                    onClick={() => navigate('writer')}
                    className="inline-flex h-9 items-center justify-center gap-1.5 rounded-lg border border-[#E4E4E8] bg-[#FAFAFB] px-3 text-xs font-medium text-[#18181B] hover:border-[#6D28D9]/50 dark:border-[#272732] dark:bg-[#1C1C24] dark:text-[#F4F4F5]"
                  >
                    <PenTool className="h-3.5 w-3.5 text-[#6D28D9]" />
                    Write Brand Copy
                  </button>
                </div>
              </div>
            </div>
          </div>
        </aside>
      </div>

      <ConfirmDialog
        open={confirmResetOpen}
        title="Reset Active Brand Profile?"
        description="This clears the brand name, description, and logo on the active profile and restores default colors and fonts."
        confirmLabel="Reset Profile"
        destructive
        onCancel={() => setConfirmResetOpen(false)}
        onConfirm={() => {
          resetBrandKit();
          setConfirmResetOpen(false);
        }}
      />

      <ConfirmDialog
        open={confirmDeleteOpen}
        title="Delete This Brand Profile?"
        description="This removes the selected brand profile permanently. Other brand profiles and Creative Library assets remain untouched."
        confirmLabel="Delete Profile"
        destructive
        onCancel={() => setConfirmDeleteOpen(false)}
        onConfirm={() => {
          deleteBrandProfile(activeBrandId);
          setConfirmDeleteOpen(false);
        }}
      />
    </div>
  );
}
