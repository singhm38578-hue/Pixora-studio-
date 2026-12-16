import { Canvas, FabricImage, Gradient, Rect, Textbox } from 'fabric';
import type { CanvasBackgroundConfig, StarterTemplate } from '../../types/workspace';
import {
  applyCanvasBackground,
  ensureObjectMetadata,
  lockImageAspectControls,
} from './fabricHelpers';

/**
 * Hydrates any PIXORA STUDIO template into genuine, fully editable Fabric.js
 * elements (background, cover photo, contrast scrim, offer badges, CTA buttons,
 * accent shapes, and independent textboxes) scaled cleanly to canvas dimensions.
 */
export async function applyStarterTemplateToCanvas(
  canvas: Canvas,
  template: StarterTemplate,
  designWidth: number,
  designHeight: number
): Promise<CanvasBackgroundConfig> {
  canvas.clear();

  const background: CanvasBackgroundConfig = {
    type: 'solid',
    color: template.backgroundColor,
    gradientStart: template.backgroundColor,
    gradientEnd: '#E4E4E8',
    gradientAngle: 135,
    imageDataUrl: null,
  };

  await applyCanvasBackground(canvas, background, designWidth, designHeight);

  const pad = Math.round(Math.min(designWidth, designHeight) * 0.08);
  const scale = Math.max(0.65, Math.min(designWidth, designHeight) / 1080);
  const contentWidth = Math.max(240, designWidth - pad * 2);
  const headingFont =
    template.language === 'hi'
      ? 'Noto Sans Devanagari, Plus Jakarta Sans, sans-serif'
      : 'Plus Jakarta Sans, system-ui, sans-serif';
  const bodyFont =
    template.language === 'hi'
      ? 'Noto Sans Devanagari, DM Sans, sans-serif'
      : 'DM Sans, system-ui, sans-serif';

  if (template.imageSrc) {
    try {
      const photo = await FabricImage.fromURL(template.imageSrc, { crossOrigin: 'anonymous' });
      const natW = photo.width || designWidth;
      const natH = photo.height || designHeight;
      const coverScale = Math.max(designWidth / natW, designHeight / natH);
      photo.set({
        left: designWidth / 2,
        top: designHeight / 2,
        originX: 'center',
        originY: 'center',
        scaleX: coverScale,
        scaleY: coverScale,
      });
      ensureObjectMetadata(photo, 'Template Photo');
      lockImageAspectControls(photo);
      canvas.add(photo);
    } catch {
      // Fallback gracefully if template photo fails to load
    }

    const isTopBottom =
      template.layoutVariant === 'photo-arch' ||
      template.layoutVariant === 'photo-festival' ||
      template.layoutVariant === 'photo-product' ||
      template.layoutVariant === 'photo-offer';
    const isLeftRight = template.layoutVariant === 'photo-thumb';

    const scrim = new Rect({
      left: 0,
      top: 0,
      originX: 'left',
      originY: 'top',
      width: designWidth,
      height: designHeight,
      fill: isLeftRight
        ? new Gradient({
            type: 'linear',
            gradientUnits: 'pixels',
            coords: { x1: 0, y1: 0, x2: designWidth * 0.85, y2: 0 },
            colorStops: [
              { offset: 0, color: 'rgba(0,0,0,0.80)' },
              { offset: 0.55, color: 'rgba(0,0,0,0.38)' },
              { offset: 1, color: 'rgba(0,0,0,0.02)' },
            ],
          })
        : new Gradient({
            type: 'linear',
            gradientUnits: 'pixels',
            coords: { x1: 0, y1: isTopBottom ? 0 : designHeight * 0.36, x2: 0, y2: designHeight },
            colorStops: isTopBottom
              ? [
                  { offset: 0, color: 'rgba(0,0,0,0.62)' },
                  { offset: 0.45, color: 'rgba(0,0,0,0.12)' },
                  { offset: 1, color: 'rgba(0,0,0,0.82)' },
                ]
              : [
                  { offset: 0, color: 'rgba(0,0,0,0.0)' },
                  { offset: 0.52, color: 'rgba(0,0,0,0.45)' },
                  { offset: 1, color: 'rgba(0,0,0,0.84)' },
                ],
          }),
    });
    ensureObjectMetadata(scrim, 'Contrast Scrim');
    canvas.add(scrim);

    // Optional editable Offer Badge (e.g., FLAT 40% OFF, COMBO ₹199)
    if (template.badgeSample) {
      const badgeW = Math.min(
        Math.round(contentWidth * 0.48),
        Math.max(
          Math.round(220 * scale),
          Math.round((template.badgeSample.length * 18 + 56) * scale)
        )
      );
      const badgeH = Math.round(58 * scale);
      const badgeBg = new Rect({
        left: designWidth - pad - badgeW,
        top: pad,
        originX: 'left',
        originY: 'top',
        width: badgeW,
        height: badgeH,
        rx: 10,
        ry: 10,
        fill: template.accentColor,
      });
      ensureObjectMetadata(badgeBg, 'Offer Badge Box');

      const badgeText = new Textbox(template.badgeSample, {
        left: designWidth - pad - badgeW + Math.round(12 * scale),
        top: pad + Math.round(16 * scale),
        originX: 'left',
        originY: 'top',
        width: badgeW - Math.round(24 * scale),
        fontSize: Math.round(23 * scale),
        fontWeight: '700',
        fontFamily: headingFont,
        fill: '#18181B',
        textAlign: 'center',
      });
      ensureObjectMetadata(badgeText, 'Offer Badge Text');
      canvas.add(badgeBg, badgeText);
    }

    const hasCta = Boolean(template.ctaSample);
    const ctaOffset = hasCta ? Math.round(88 * scale) : 0;
    const isTopHeadline =
      template.layoutVariant === 'photo-arch' || template.layoutVariant === 'photo-festival';

    const kickerTop = isTopHeadline
      ? pad
      : template.layoutVariant === 'photo-offer' || template.layoutVariant === 'photo-product'
        ? pad
        : Math.round(designHeight - pad - ctaOffset - 185 * scale);

    const kicker = new Textbox(template.kickerSample, {
      left: pad,
      top: kickerTop,
      originX: 'left',
      originY: 'top',
      width: template.badgeSample ? Math.round(contentWidth * 0.65) : contentWidth,
      fontSize: Math.round(28 * scale),
      fontWeight: '600',
      fontFamily: bodyFont,
      fill:
        template.layoutVariant === 'photo-festival'
          ? template.accentColor
          : isLeftRight || template.layoutVariant === 'photo-business'
            ? '#DDD6FE'
            : '#FFFFFF',
      opacity: 0.92,
      textAlign: 'left',
    });
    ensureObjectMetadata(kicker, 'Kicker');

    const headlineTop = isTopHeadline
      ? Math.round(pad + 48 * scale)
      : Math.round(designHeight - pad - ctaOffset - 142 * scale);

    const headline = new Textbox(template.headlineSample, {
      left: pad,
      top: headlineTop,
      originX: 'left',
      originY: 'top',
      width: isLeftRight ? Math.round(designWidth * 0.68) : contentWidth,
      fontSize: Math.round((template.language === 'hi' ? 66 : 72) * scale),
      fontWeight: '700',
      fontFamily: headingFont,
      fill: template.layoutVariant === 'photo-festival' ? '#FFFBEB' : '#FFFFFF',
      lineHeight: 1.16,
      textAlign: 'left',
    });
    ensureObjectMetadata(headline, 'Headline');

    const subline = new Textbox(template.sublineSample, {
      left: pad,
      top: Math.round(designHeight - pad - ctaOffset - 42 * scale),
      originX: 'left',
      originY: 'top',
      width: contentWidth,
      fontSize: Math.round(28 * scale),
      fontWeight: '400',
      fontFamily: bodyFont,
      fill: '#FFFFFF',
      opacity: 0.9,
      textAlign: 'left',
    });
    ensureObjectMetadata(subline, 'Subline');

    canvas.add(kicker, headline, subline);

    if (template.ctaSample) {
      const ctaW = Math.min(
        Math.round(contentWidth * 0.65),
        Math.max(
          Math.round(240 * scale),
          Math.round((template.ctaSample.length * 16 + 56) * scale)
        )
      );
      const ctaH = Math.round(60 * scale);
      const ctaTop = Math.round(designHeight - pad - ctaH);
      const isLightBtn = template.layoutVariant === 'photo-product';
      const isAmberBtn = template.layoutVariant === 'photo-offer';

      const ctaBg = new Rect({
        left: pad,
        top: ctaTop,
        originX: 'left',
        originY: 'top',
        width: ctaW,
        height: ctaH,
        rx: 10,
        ry: 10,
        fill: isLightBtn ? '#FFFFFF' : template.accentColor,
      });
      ensureObjectMetadata(ctaBg, 'CTA Button Box');

      const ctaText = new Textbox(template.ctaSample, {
        left: pad + Math.round(14 * scale),
        top: ctaTop + Math.round(15 * scale),
        originX: 'left',
        originY: 'top',
        width: ctaW - Math.round(28 * scale),
        fontSize: Math.round(26 * scale),
        fontWeight: '600',
        fontFamily: headingFont,
        fill: isLightBtn || isAmberBtn ? '#18181B' : '#FFFFFF',
        textAlign: 'center',
      });
      ensureObjectMetadata(ctaText, 'CTA Button Label');
      canvas.add(ctaBg, ctaText);
    }

    canvas.requestRenderAll();
    return background;
  }

  // Typographic / Graphic Editorial Templates
  const isDark =
    template.layoutVariant === 'story-quote' ||
    template.layoutVariant === 'slide-clean' ||
    template.layoutVariant === 'yt-bold' ||
    template.layoutVariant === 'hindi-quote';
  const mutedInk = isDark ? '#A1A1AA' : '#71717A';

  if (template.layoutVariant === 'social-announce' || template.layoutVariant === 'yt-bold') {
    const rightPanelWidth = Math.round(
      designWidth * (template.layoutVariant === 'yt-bold' ? 0.24 : 0.3)
    );
    const panel = new Rect({
      left: designWidth - rightPanelWidth,
      top: 0,
      originX: 'left',
      originY: 'top',
      width: rightPanelWidth,
      height: designHeight,
      fill: template.layoutVariant === 'yt-bold' ? template.accentColor : '#18181B',
    });
    ensureObjectMetadata(panel, 'Side Panel');

    const badgeSquare = new Rect({
      left: designWidth - rightPanelWidth + Math.round(rightPanelWidth * 0.28),
      top:
        template.layoutVariant === 'yt-bold'
          ? Math.round(designHeight * 0.38)
          : designHeight - pad * 1.45,
      originX: 'left',
      originY: 'top',
      width: Math.round(92 * scale),
      height: Math.round(92 * scale),
      rx: 14,
      ry: 14,
      fill: template.layoutVariant === 'yt-bold' ? '#FFFFFF' : template.accentColor,
      opacity: template.layoutVariant === 'yt-bold' ? 0.2 : 1,
    });
    ensureObjectMetadata(badgeSquare, 'Accent Shape');

    canvas.add(panel, badgeSquare);
  } else {
    const accentBar = new Rect({
      left: pad,
      top: pad,
      originX: 'left',
      originY: 'top',
      width: Math.round(64 * scale),
      height: Math.max(6, Math.round(8 * scale)),
      rx: 4,
      ry: 4,
      fill: template.accentColor,
    });
    ensureObjectMetadata(accentBar, 'Accent Bar');
    canvas.add(accentBar);
  }

  const textWidth =
    template.layoutVariant === 'social-announce'
      ? Math.round(designWidth * 0.58)
      : template.layoutVariant === 'yt-bold'
        ? Math.round(designWidth * 0.64)
        : contentWidth;

  const kicker = new Textbox(template.kickerSample, {
    left: pad,
    top: Math.round(pad + 34 * scale),
    originX: 'left',
    originY: 'top',
    width: textWidth,
    fontSize: Math.round(28 * scale),
    fontWeight: '600',
    fontFamily: bodyFont,
    fill: template.accentColor,
    textAlign: 'left',
  });
  ensureObjectMetadata(kicker, 'Kicker');

  const headline = new Textbox(template.headlineSample, {
    left: pad,
    top: Math.round(designHeight * (template.layoutVariant === 'yt-bold' ? 0.28 : 0.35)),
    originX: 'left',
    originY: 'top',
    width: textWidth,
    fontSize: Math.round((template.language === 'hi' ? 68 : 74) * scale),
    fontWeight: '700',
    fontFamily: headingFont,
    fill: template.inkColor,
    lineHeight: 1.18,
    textAlign: 'left',
  });
  ensureObjectMetadata(headline, 'Headline');

  const divider = new Rect({
    left: pad,
    top: Math.round(designHeight - pad - 72 * scale),
    originX: 'left',
    originY: 'top',
    width: textWidth,
    height: 2,
    fill: isDark ? 'rgba(255,255,255,0.16)' : 'rgba(24,24,27,0.12)',
  });
  ensureObjectMetadata(divider, 'Divider');

  const subline = new Textbox(template.sublineSample, {
    left: pad,
    top: Math.round(designHeight - pad - 48 * scale),
    originX: 'left',
    originY: 'top',
    width: textWidth,
    fontSize: Math.round(28 * scale),
    fontWeight: '400',
    fontFamily: bodyFont,
    fill: mutedInk,
    textAlign: 'left',
  });
  ensureObjectMetadata(subline, 'Details');

  canvas.add(kicker, headline, divider, subline);
  canvas.requestRenderAll();

  return background;
}
