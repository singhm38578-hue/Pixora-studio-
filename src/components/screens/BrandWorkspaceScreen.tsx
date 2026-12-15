import { useEffect, useRef, useState } from 'react';
import { Check, RotateCcw, Trash2, Upload } from 'lucide-react';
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
    saveBrandKit,
    resetBrandKit,
    libraryAssets,
    addImageAsset,
    settings,
    pushToast,
  } = useWorkspace();

  const logoInputRef = useRef<HTMLInputElement | null>(null);

  const [brandName, setBrandName] = useState(brandKit.brandName);
  const [logoDataUrl, setLogoDataUrl] = useState<string | null>(brandKit.logoDataUrl);
  const [logoName, setLogoName] = useState<string | null>(brandKit.logoName);
  const [primaryColor, setPrimaryColor] = useState(brandKit.primaryColor);
  const [secondaryColor, setSecondaryColor] = useState(brandKit.secondaryColor);
  const [headingFont, setHeadingFont] = useState<BrandFontOption>(brandKit.headingFont);
  const [bodyFont, setBodyFont] = useState<BrandFontOption>(brandKit.bodyFont);
  const [confirmResetOpen, setConfirmResetOpen] = useState(false);

  // Keep form synchronized if Brand Kit is updated from Creative Library or reset in Settings
  useEffect(() => {
    setBrandName(brandKit.brandName);
    setLogoDataUrl(brandKit.logoDataUrl);
    setLogoName(brandKit.logoName);
    setPrimaryColor(brandKit.primaryColor);
    setSecondaryColor(brandKit.secondaryColor);
    setHeadingFont(brandKit.headingFont);
    setBodyFont(brandKit.bodyFont);
  }, [brandKit]);

  const savedLogos = libraryAssets.filter(
    (asset) => asset.kind === 'image' && asset.dataUrl && asset.category === 'logos'
  );

  const primarySafeHex = isValidHexColor(primaryColor) ? primaryColor : '#6D28D9';
  const secondarySafeHex = isValidHexColor(secondaryColor) ? secondaryColor : '#18181B';
  const contrastOnWhite = getContrastRatio(primarySafeHex, '#FFFFFF');

  const handleLogoUpload = async (file: File | undefined) => {
    if (!file) return;
    try {
      const processed = await processImageFile(file, 640);
      const cleanName = file.name.replace(/\.[^/.]+$/, '');
      setLogoDataUrl(processed.dataUrl);
      setLogoName(cleanName);
      // Also keep logo organized inside Creative Library -> Logos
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
      brandName: brandName.trim(),
      logoDataUrl,
      logoName,
      primaryColor: primarySafeHex,
      secondaryColor: secondarySafeHex,
      headingFont,
      bodyFont,
    });
  };

  const previewTitle = brandName.trim() || 'Your Brand Name';

  return (
    <div className="space-y-8">
      <header className="flex flex-col justify-between gap-4 border-b border-[#E4E4E8] pb-6 sm:flex-row sm:items-end dark:border-[#272732]">
        <div>
          <h1 className="font-display text-2xl font-semibold tracking-tight text-[#18181B] sm:text-3xl dark:text-[#F4F4F5]">
            Brand Workspace
          </h1>
          <p className="mt-1.5 text-sm text-[#52525B] dark:text-[#B4B4C0]">
            Define your brand name, logo, core colors, and typography so every design stays consistent.
          </p>
        </div>

        {brandKit.updatedAt && (
          <p className="tabular-nums text-xs text-[#71717A] whitespace-nowrap shrink-0 dark:text-[#8A8A98]">
            Saved {formatDateTime(brandKit.updatedAt, settings.language)}
          </p>
        )}
      </header>

      <div className="grid grid-cols-1 gap-8 lg:grid-cols-12">
        {/* Brand Kit Editor Form */}
        <form onSubmit={handleSave} className="space-y-8 lg:col-span-7">
          {/* Brand Name */}
          <section className="space-y-2.5">
            <label htmlFor="brand-name-input" className="block font-display text-sm font-semibold text-[#18181B] dark:text-[#F4F4F5]">
              Brand Name
            </label>
            <input
              id="brand-name-input"
              type="text"
              value={brandName}
              onChange={(event) => setBrandName(event.target.value)}
              placeholder="e.g. Atelier North or your creator handle"
              className="h-11 w-full rounded-lg border border-[#E4E4E8] bg-white px-3.5 text-sm text-[#18181B] placeholder:text-[#71717A] dark:border-[#272732] dark:bg-[#15151B] dark:text-[#F4F4F5] dark:placeholder:text-[#8A8A98]"
            />
          </section>

          {/* Brand Logo */}
          <section className="space-y-3 border-t border-[#E4E4E8] pt-6 dark:border-[#272732]">
            <div>
              <h2 className="font-display text-sm font-semibold text-[#18181B] dark:text-[#F4F4F5]">
                Brand Logo
              </h2>
              <p className="mt-0.5 text-xs text-[#71717A] dark:text-[#8A8A98]">
                Upload a PNG, JPG, WebP, or SVG logo. Uploaded logos are also added to your Creative Library.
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
                Choose a primary accent color and a complementary secondary color.
              </p>
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div className="rounded-xl border border-[#E4E4E8] bg-white p-4 dark:border-[#272732] dark:bg-[#15151B]">
                <label className="block text-xs font-medium text-[#52525B] dark:text-[#B4B4C0]">
                  Primary Color
                </label>
                <div className="mt-2 flex items-center gap-2.5">
                  <input
                    type="color"
                    value={primarySafeHex}
                    onChange={(event) => setPrimaryColor(event.target.value.toUpperCase())}
                    aria-label="Primary color picker"
                    className="h-10 w-10 shrink-0 cursor-pointer rounded-md border border-[#E4E4E8] bg-transparent p-0.5 dark:border-[#272732]"
                  />
                  <input
                    type="text"
                    value={primaryColor}
                    onChange={(event) => setPrimaryColor(event.target.value)}
                    aria-label="Primary color hex code"
                    className="h-10 w-full rounded-lg border border-[#E4E4E8] bg-white px-3 font-mono-tabular text-sm text-[#18181B] dark:border-[#272732] dark:bg-[#1C1C24] dark:text-[#F4F4F5]"
                  />
                </div>
                <p className="mt-2 font-mono-tabular text-[11px] text-[#71717A] dark:text-[#8A8A98]">
                  White text contrast: {contrastOnWhite.toFixed(1)}:1{' '}
                  {contrastOnWhite >= 4.5 ? '(AA readable)' : '(Best for accents)'}
                </p>
              </div>

              <div className="rounded-xl border border-[#E4E4E8] bg-white p-4 dark:border-[#272732] dark:bg-[#15151B]">
                <label className="block text-xs font-medium text-[#52525B] dark:text-[#B4B4C0]">
                  Secondary Color
                </label>
                <div className="mt-2 flex items-center gap-2.5">
                  <input
                    type="color"
                    value={secondarySafeHex}
                    onChange={(event) => setSecondaryColor(event.target.value.toUpperCase())}
                    aria-label="Secondary color picker"
                    className="h-10 w-10 shrink-0 cursor-pointer rounded-md border border-[#E4E4E8] bg-transparent p-0.5 dark:border-[#272732]"
                  />
                  <input
                    type="text"
                    value={secondaryColor}
                    onChange={(event) => setSecondaryColor(event.target.value)}
                    aria-label="Secondary color hex code"
                    className="h-10 w-full rounded-lg border border-[#E4E4E8] bg-white px-3 font-mono-tabular text-sm text-[#18181B] dark:border-[#272732] dark:bg-[#1C1C24] dark:text-[#F4F4F5]"
                  />
                </div>
                <p className="mt-2 text-[11px] text-[#71717A] dark:text-[#8A8A98]">
                  Used for headlines, dark accents, and neutral contrast.
                </p>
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
            <div>
              <h2 className="font-display text-sm font-semibold text-[#18181B] dark:text-[#F4F4F5]">
                Brand Fonts
              </h2>
              <p className="mt-0.5 text-xs text-[#71717A] dark:text-[#8A8A98]">
                Pair one display font for headlines with one clear font for body copy.
              </p>
            </div>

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
          <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[#E4E4E8] pt-6 dark:border-[#272732]">
            <button
              type="button"
              onClick={() => setConfirmResetOpen(true)}
              className="inline-flex h-10 items-center gap-1.5 rounded-lg border border-[#E4E4E8] bg-white px-4 text-xs font-medium text-[#52525B] transition-studio hover:bg-[#F4F4F6] hover:text-[#18181B] whitespace-nowrap dark:border-[#272732] dark:bg-[#15151B] dark:text-[#B4B4C0] dark:hover:bg-[#1C1C24] dark:hover:text-[#F4F4F5]"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              Reset Defaults
            </button>

            <button
              type="submit"
              className="inline-flex h-10 items-center gap-2 rounded-lg bg-[#6D28D9] px-5 text-xs font-medium text-white transition-studio hover:bg-[#5B21B6] whitespace-nowrap dark:bg-[#7C3AED] dark:hover:bg-[#8B5CF6]"
            >
              <Check className="h-4 w-4" />
              Save Brand Kit
            </button>
          </div>
        </form>

        {/* Live Brand Preview */}
        <aside className="lg:col-span-5">
          <div className="sticky top-20 space-y-4">
            <div className="rounded-xl border border-[#E4E4E8] bg-white p-6 dark:border-[#272732] dark:bg-[#15151B]">
              <p className="text-xs font-medium text-[#71717A] dark:text-[#8A8A98]">
                Live Brand Preview
              </p>

              {/* Sample Brand Card */}
              <div className="mt-4 overflow-hidden rounded-lg border border-[#E4E4E8] bg-[#FAFAFB] dark:border-[#272732] dark:bg-[#1C1C24]">
                <div className="h-2 w-full" style={{ backgroundColor: primarySafeHex }} />
                <div className="p-5">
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
                    <span
                      style={{ fontFamily: `"${headingFont}", sans-serif` }}
                      className="text-sm font-semibold text-[#18181B] dark:text-[#F4F4F5]"
                    >
                      {previewTitle}
                    </span>
                  </div>

                  <h3
                    style={{
                      fontFamily: `"${headingFont}", sans-serif`,
                      color: secondarySafeHex,
                    }}
                    className="mt-5 text-2xl font-semibold leading-tight tracking-tight dark:text-[#F4F4F5]"
                  >
                    Consistent visuals built for clarity.
                  </h3>

                  <p
                    style={{ fontFamily: `"${bodyFont}", sans-serif` }}
                    className="mt-2.5 text-sm leading-relaxed text-[#52525B] dark:text-[#B4B4C0]"
                  >
                    This preview reflects your heading font ({headingFont}), body font ({bodyFont}), and selected palette in real time.
                  </p>

                  <div className="mt-5 flex items-center gap-3">
                    <span
                      className="inline-flex items-center rounded-md px-3.5 py-1.5 text-xs font-medium text-white"
                      style={{ backgroundColor: primarySafeHex }}
                    >
                      Primary Action
                    </span>
                    <span className="font-mono-tabular text-[11px] text-[#71717A] dark:text-[#8A8A98]">
                      {primarySafeHex.toUpperCase()} · {secondarySafeHex.toUpperCase()}
                    </span>
                  </div>
                </div>
              </div>

              {/* Color Swatch Reference */}
              <div className="mt-4 grid grid-cols-2 gap-3">
                <div className="flex items-center gap-2.5 rounded-lg border border-[#E4E4E8] p-2.5 dark:border-[#272732]">
                  <span
                    className="h-7 w-7 shrink-0 rounded-md border border-black/10"
                    style={{ backgroundColor: primarySafeHex }}
                  />
                  <div className="min-w-0">
                    <p className="text-[11px] text-[#71717A] dark:text-[#8A8A98]">Primary</p>
                    <p className="truncate font-mono-tabular text-xs font-medium text-[#18181B] dark:text-[#F4F4F5]">
                      {primarySafeHex.toUpperCase()}
                    </p>
                  </div>
                </div>

                <div className="flex items-center gap-2.5 rounded-lg border border-[#E4E4E8] p-2.5 dark:border-[#272732]">
                  <span
                    className="h-7 w-7 shrink-0 rounded-md border border-black/10"
                    style={{ backgroundColor: secondarySafeHex }}
                  />
                  <div className="min-w-0">
                    <p className="text-[11px] text-[#71717A] dark:text-[#8A8A98]">Secondary</p>
                    <p className="truncate font-mono-tabular text-xs font-medium text-[#18181B] dark:text-[#F4F4F5]">
                      {secondarySafeHex.toUpperCase()}
                    </p>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </aside>
      </div>

      <ConfirmDialog
        open={confirmResetOpen}
        title="Reset Brand Kit?"
        description="This clears your saved brand name and logo from the Brand Kit and restores default colors and fonts. Assets in Creative Library remain untouched."
        confirmLabel="Reset Brand Kit"
        destructive
        onCancel={() => setConfirmResetOpen(false)}
        onConfirm={() => {
          resetBrandKit();
          setConfirmResetOpen(false);
        }}
      />
    </div>
  );
}
