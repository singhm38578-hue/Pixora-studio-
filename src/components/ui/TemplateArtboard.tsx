import { useState } from 'react';
import type { Project, StarterTemplate } from '../../types/workspace';
import { getStarterTemplateById } from '../../data/starterTemplates';

interface TemplateArtboardProps {
  template: StarterTemplate;
  compact?: boolean;
  /** Fill parent aspect container edge-to-edge (prevents flex 0x0 collapse in gallery cards) */
  fillContainer?: boolean;
  className?: string;
}

export function TemplateArtboard({
  template,
  compact = false,
  fillContainer = false,
  className = '',
}: TemplateArtboardProps) {
  const [imgFailed, setImgFailed] = useState(false);

  const hasPhoto = Boolean(template.imageSrc && !imgFailed);
  const isLandscape = template.width > template.height;
  const fontClass =
    template.language === 'hi'
      ? 'font-[Noto_Sans_Devanagari,Plus_Jakarta_Sans,sans-serif]'
      : 'font-display';

  // Explicit sizing avoids flex 0x0 collapse when inner children are position:absolute
  const sizingClass = fillContainer
    ? 'h-full w-full'
    : isLandscape
      ? 'w-full h-auto'
      : 'h-full w-auto';

  const containerStyle: React.CSSProperties = fillContainer
    ? {
        backgroundColor: template.backgroundColor,
        color: template.inkColor,
      }
    : {
        aspectRatio: `${template.width} / ${template.height}`,
        backgroundColor: template.backgroundColor,
        color: template.inkColor,
      };

  const padClass = compact ? 'p-2 sm:p-3' : 'p-4 sm:p-5';

  return (
    <div
      style={containerStyle}
      className={`relative overflow-hidden select-none border border-black/8 dark:border-white/10 ${sizingClass} ${className}`}
    >
      {/* Photo-backed editable templates */}
      {template.imageSrc && (
        <>
          {hasPhoto ? (
            <img
              src={template.imageSrc}
              alt={`${template.title} editable design template preview`}
              loading="lazy"
              decoding="async"
              referrerPolicy="no-referrer"
              onError={() => setImgFailed(true)}
              className="absolute inset-0 h-full w-full object-cover"
            />
          ) : (
            <div
              className="absolute inset-0"
              style={{
                background: `linear-gradient(145deg, ${template.backgroundColor} 0%, ${template.accentColor}44 100%)`,
              }}
            />
          )}

          {template.layoutVariant === 'photo-editorial' && (
            <div
              className={`absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/82 via-black/42 to-transparent text-white ${padClass}`}
            >
              <p className={`${compact ? 'text-[7px] sm:text-[9px]' : 'text-[11px]'} truncate font-medium text-white/85`}>
                {template.kickerSample}
              </p>
              <p
                className={`${fontClass} line-clamp-2 font-semibold leading-tight tracking-tight ${
                  compact ? 'text-[10px] sm:text-xs' : 'text-lg'
                }`}
              >
                {template.headlineSample}
              </p>
              {!compact && (
                <p className="mt-0.5 text-xs text-white/80">{template.sublineSample}</p>
              )}
            </div>
          )}

          {template.layoutVariant === 'photo-offer' && (
            <div
              className={`absolute inset-0 flex flex-col justify-between bg-gradient-to-t from-black/85 via-black/28 to-black/50 text-white ${padClass}`}
            >
              <div className="flex items-start justify-between gap-1">
                <span className={`${compact ? 'text-[6.5px] sm:text-[9px]' : 'text-[11px]'} truncate font-medium text-white/90`}>
                  {template.kickerSample}
                </span>
                {template.badgeSample && (
                  <span
                    className={`shrink-0 rounded-xs px-1 py-0.5 font-mono-tabular font-semibold text-zinc-950 ${
                      compact ? 'text-[6.5px] sm:text-[8px]' : 'text-[11px] px-1.5'
                    }`}
                    style={{ backgroundColor: template.accentColor }}
                  >
                    {template.badgeSample}
                  </span>
                )}
              </div>
              <div>
                <p
                  className={`${fontClass} line-clamp-2 font-bold leading-tight tracking-tight ${
                    compact ? 'text-[10px] sm:text-xs' : 'text-xl'
                  }`}
                >
                  {template.headlineSample}
                </p>
                {!compact && (
                  <p className="mt-1 text-xs text-white/85">{template.sublineSample}</p>
                )}
                {template.ctaSample && (
                  <span
                    className={`mt-1 inline-block rounded-xs font-semibold text-zinc-950 ${
                      compact ? 'px-1.5 py-0.5 text-[7px] sm:text-[8px]' : 'mt-2 px-2.5 py-0.5 text-[11px]'
                    }`}
                    style={{ backgroundColor: template.accentColor }}
                  >
                    {template.ctaSample}
                  </span>
                )}
              </div>
            </div>
          )}

          {template.layoutVariant === 'photo-product' && (
            <div
              className={`absolute inset-0 flex flex-col justify-between bg-gradient-to-b from-black/55 via-transparent to-black/80 text-white ${padClass}`}
            >
              <div className="flex items-center justify-between gap-1">
                <p className={`${compact ? 'text-[6.5px] sm:text-[9px]' : 'text-[11px]'} truncate font-medium text-white/90`}>
                  {template.kickerSample}
                </p>
                {template.badgeSample && (
                  <span
                    className={`shrink-0 rounded-xs bg-white/90 px-1 py-0.5 font-mono-tabular font-semibold text-zinc-950 ${
                      compact ? 'text-[6px] sm:text-[8px]' : 'text-[10px] px-1.5'
                    }`}
                  >
                    {template.badgeSample}
                  </span>
                )}
              </div>
              <div>
                <p
                  className={`${fontClass} line-clamp-2 font-semibold leading-tight tracking-tight ${
                    compact ? 'text-[10px] sm:text-xs' : 'text-xl'
                  }`}
                >
                  {template.headlineSample}
                </p>
                {!compact && (
                  <p className="mt-0.5 text-xs text-white/85">{template.sublineSample}</p>
                )}
                {template.ctaSample && (
                  <span
                    className={`mt-1 inline-block rounded-xs bg-white font-semibold text-zinc-900 ${
                      compact ? 'px-1.5 py-0.5 text-[7px] sm:text-[8px]' : 'mt-2 px-2.5 py-0.5 text-[11px]'
                    }`}
                  >
                    {template.ctaSample}
                  </span>
                )}
              </div>
            </div>
          )}

          {template.layoutVariant === 'photo-festival' && (
            <div
              className={`absolute inset-0 flex flex-col justify-between bg-gradient-to-b from-black/72 via-black/15 to-black/78 text-amber-50 ${padClass}`}
            >
              <div>
                <p
                  className={`${fontClass} truncate font-semibold ${compact ? 'text-[7px] sm:text-[9px]' : 'text-xs'}`}
                  style={{ color: template.accentColor }}
                >
                  {template.kickerSample}
                </p>
                <p
                  className={`mt-0.5 ${fontClass} line-clamp-2 font-bold leading-snug ${
                    compact ? 'text-[10px] sm:text-xs' : 'text-xl'
                  }`}
                >
                  {template.headlineSample}
                </p>
              </div>
              <p className={`${fontClass} line-clamp-1 ${compact ? 'text-[7px] sm:text-[8px]' : 'text-xs'} text-amber-100/90`}>
                {template.sublineSample}
              </p>
            </div>
          )}

          {template.layoutVariant === 'photo-business' && (
            <div
              className={`absolute inset-0 flex flex-col justify-end bg-gradient-to-t from-black/84 via-black/38 to-transparent text-white ${padClass}`}
            >
              <p className={`${compact ? 'text-[6.5px] sm:text-[8.5px]' : 'text-[11px]'} truncate font-medium text-amber-200`}>
                {template.kickerSample}
              </p>
              <p
                className={`${fontClass} line-clamp-2 font-semibold leading-tight tracking-tight ${
                  compact ? 'text-[10px] sm:text-xs' : 'text-xl'
                }`}
              >
                {template.headlineSample}
              </p>
              {!compact && (
                <p className="mt-1 text-xs text-white/85">{template.sublineSample}</p>
              )}
              {template.ctaSample && (
                <span
                  className={`mt-1 inline-block w-fit rounded-xs font-medium text-white ${
                    compact ? 'px-1.5 py-0.5 text-[7px] sm:text-[8px]' : 'mt-2 px-2.5 py-0.5 text-[11px]'
                  }`}
                  style={{ backgroundColor: template.accentColor }}
                >
                  {template.ctaSample}
                </span>
              )}
            </div>
          )}

          {template.layoutVariant === 'photo-arch' && (
            <div
              className={`absolute inset-0 flex flex-col justify-between bg-gradient-to-b from-black/58 via-transparent to-black/72 text-white ${padClass}`}
            >
              <div>
                <p className={`${compact ? 'text-[6.5px] sm:text-[8.5px]' : 'text-[10px]'} truncate text-white/85`}>
                  {template.kickerSample}
                </p>
                <p
                  className={`${fontClass} line-clamp-2 font-semibold leading-tight ${
                    compact ? 'text-[10px] sm:text-xs' : 'text-xl'
                  }`}
                >
                  {template.headlineSample}
                </p>
              </div>
              <p className={`line-clamp-2 ${compact ? 'text-[7px] sm:text-[8.5px]' : 'text-xs'} text-white/90`}>
                {template.sublineSample}
              </p>
            </div>
          )}

          {template.layoutVariant === 'photo-thumb' && (
            <div
              className={`absolute inset-0 flex items-end bg-gradient-to-r from-black/84 via-black/48 to-transparent text-white ${padClass}`}
            >
              <div className="max-w-[85%]">
                <p className={`${compact ? 'text-[6.5px] sm:text-[8.5px]' : 'text-[11px]'} truncate font-medium text-amber-300`}>
                  {template.kickerSample}
                </p>
                <p
                  className={`${fontClass} line-clamp-2 font-bold leading-tight tracking-tight ${
                    compact ? 'text-[10px] sm:text-xs' : 'text-xl'
                  }`}
                >
                  {template.headlineSample}
                </p>
                {!compact && (
                  <p className="mt-1 text-xs text-white/80">{template.sublineSample}</p>
                )}
              </div>
            </div>
          )}

          {template.layoutVariant === 'photo-poster' && (
            <div
              className={`absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/82 via-black/42 to-transparent text-white ${padClass}`}
            >
              <p className={`${compact ? 'text-[6.5px] sm:text-[8.5px]' : 'text-[10px]'} truncate text-white/85`}>
                {template.kickerSample}
              </p>
              <p
                className={`${fontClass} line-clamp-2 font-semibold leading-tight ${
                  compact ? 'text-[10px] sm:text-xs' : 'text-lg'
                }`}
              >
                {template.headlineSample}
              </p>
              {!compact && (
                <p className="mt-0.5 text-[11px] text-white/80">{template.sublineSample}</p>
              )}
            </div>
          )}
        </>
      )}

      {/* Typographic / Graphic Editorial Templates (Crisp real visual designs — zero skeleton bars) */}
      {!template.imageSrc && template.layoutVariant === 'yt-bold' && (
        <div className="grid h-full grid-cols-12">
          <div className={`col-span-9 flex flex-col justify-between ${padClass}`}>
            <div className="flex items-center gap-1.5">
              <span
                className={`rounded-xs px-1 py-0.5 font-semibold text-white ${
                  compact ? 'text-[6.5px] sm:text-[8px]' : 'text-[10px] px-1.5'
                }`}
                style={{ backgroundColor: template.accentColor }}
              >
                {template.badgeSample || 'GUIDE'}
              </span>
              <span className={`${compact ? 'text-[6.5px] sm:text-[8px]' : 'text-[10px]'} truncate text-zinc-400`}>
                {template.kickerSample}
              </span>
            </div>
            <p
              className={`${fontClass} line-clamp-3 font-bold leading-tight tracking-tight ${
                compact ? 'text-[10px] sm:text-xs' : 'text-xl'
              }`}
            >
              {template.headlineSample}
            </p>
            <p className={`line-clamp-1 ${compact ? 'text-[7px] sm:text-[8px]' : 'text-xs'} text-zinc-400`}>
              {template.sublineSample}
            </p>
          </div>
          <div
            className="col-span-3 flex items-center justify-center"
            style={{ backgroundColor: template.accentColor }}
          >
            <div className={`${compact ? 'h-4 w-4 sm:h-6 sm:w-6' : 'h-10 w-10'} rounded-md border-2 border-white/80`} />
          </div>
        </div>
      )}

      {!template.imageSrc && template.layoutVariant === 'hindi-quote' && (
        <div className={`flex h-full flex-col justify-between ${padClass}`}>
          <div className="flex items-center justify-between gap-1">
            <span
              className={`${fontClass} truncate font-semibold ${compact ? 'text-[7px] sm:text-[9px]' : 'text-xs'}`}
              style={{ color: template.accentColor }}
            >
              {template.kickerSample}
            </span>
            <span
              className="h-1 w-4 shrink-0 rounded-xs sm:h-1.5 sm:w-6"
              style={{ backgroundColor: template.accentColor }}
            />
          </div>
          <p
            className={`${fontClass} line-clamp-3 font-semibold leading-snug ${
              compact ? 'text-[10px] sm:text-xs' : 'text-xl'
            }`}
          >
            “{template.headlineSample}”
          </p>
          <div className="border-t border-white/15 pt-1.5">
            <p className={`${fontClass} line-clamp-1 ${compact ? 'text-[7px] sm:text-[8px]' : 'text-xs'} text-zinc-400`}>
              {template.sublineSample}
            </p>
          </div>
        </div>
      )}

      {!template.imageSrc && template.layoutVariant === 'typo-grid' && (
        <div className={`flex h-full flex-col justify-between ${padClass}`}>
          <div className="flex items-center justify-between border-b border-black/10 pb-1.5">
            <span className={`${compact ? 'text-[7px] sm:text-[9px]' : 'text-[11px]'} truncate text-zinc-500`}>
              {template.kickerSample}
            </span>
            <span
              className="h-2 w-2 shrink-0 rounded-xs"
              style={{ backgroundColor: template.accentColor }}
            />
          </div>
          <p
            className={`${fontClass} line-clamp-3 font-semibold tracking-tight leading-snug ${
              compact ? 'text-[10px] sm:text-xs' : 'text-xl'
            }`}
          >
            {template.headlineSample}
          </p>
          <p className={`line-clamp-2 ${compact ? 'text-[7px] sm:text-[8px]' : 'text-xs'} text-zinc-500`}>
            {template.sublineSample}
          </p>
        </div>
      )}

      {!template.imageSrc && template.layoutVariant === 'story-quote' && (
        <div
          className={`flex h-full flex-col justify-between ${padClass}`}
          style={{
            background: `linear-gradient(155deg, ${template.backgroundColor} 0%, #2E1065 100%)`,
          }}
        >
          <span
            className={`${compact ? 'text-[7px] sm:text-[8.5px]' : 'text-[11px]'} truncate font-semibold`}
            style={{ color: template.accentColor }}
          >
            {template.kickerSample}
          </span>
          <p
            className={`${fontClass} line-clamp-4 font-semibold leading-snug tracking-tight ${
              compact ? 'text-[10px] sm:text-xs' : 'text-lg'
            }`}
          >
            {template.headlineSample}
          </p>
          <div className="border-t border-white/15 pt-1.5">
            <p className={`line-clamp-1 ${compact ? 'text-[7px] sm:text-[8px]' : 'text-[11px]'} text-zinc-300`}>
              {template.sublineSample}
            </p>
          </div>
        </div>
      )}

      {!template.imageSrc && template.layoutVariant === 'social-announce' && (
        <div className="grid h-full grid-cols-12">
          <div className={`col-span-8 flex flex-col justify-between ${padClass}`}>
            <span
              className={`${compact ? 'text-[7px] sm:text-[8.5px]' : 'text-[11px]'} truncate font-semibold`}
              style={{ color: template.accentColor }}
            >
              {template.kickerSample}
            </span>
            <div>
              <p
                className={`${fontClass} line-clamp-3 font-semibold leading-tight tracking-tight ${
                  compact ? 'text-[10px] sm:text-xs' : 'text-lg'
                }`}
              >
                {template.headlineSample}
              </p>
              <p className={`mt-1 line-clamp-1 ${compact ? 'text-[7px] sm:text-[8px]' : 'text-xs'} text-zinc-500`}>
                {template.sublineSample}
              </p>
            </div>
          </div>
          <div
            className="col-span-4 flex flex-col justify-end p-2.5"
            style={{ backgroundColor: '#18181B' }}
          >
            <div
              className="h-5 w-5 rounded-md sm:h-6 sm:w-6"
              style={{ backgroundColor: template.accentColor }}
            />
          </div>
        </div>
      )}

      {!template.imageSrc && template.layoutVariant === 'flyer-studio' && (
        <div className={`flex h-full flex-col justify-between ${padClass}`}>
          <div>
            <div className="flex items-center justify-between gap-1">
              <p
                className={`${compact ? 'text-[7px] sm:text-[8.5px]' : 'text-[10px]'} truncate font-semibold`}
                style={{ color: template.accentColor }}
              >
                {template.kickerSample}
              </p>
              <span
                className="h-2 w-2 shrink-0 rounded-full"
                style={{ backgroundColor: template.accentColor }}
              />
            </div>
            <p
              className={`mt-1 ${fontClass} line-clamp-3 font-bold leading-tight tracking-tight ${
                compact ? 'text-[10px] sm:text-xs' : 'text-xl'
              }`}
            >
              {template.headlineSample}
            </p>
          </div>
          <div className="border-t border-black/10 pt-2">
            <p className={`line-clamp-2 font-medium ${compact ? 'text-[7px] sm:text-[8.5px]' : 'text-[11px]'} text-zinc-600`}>
              {template.sublineSample}
            </p>
            <span
              className={`mt-1.5 inline-block rounded-xs px-1.5 py-0.5 font-semibold text-white ${
                compact ? 'text-[6.5px] sm:text-[8px]' : 'text-[10px]'
              }`}
              style={{ backgroundColor: template.accentColor }}
            >
              Free Entry
            </span>
          </div>
        </div>
      )}

      {!template.imageSrc && template.layoutVariant === 'slide-clean' && (
        <div className={`flex h-full flex-col justify-between ${padClass}`}>
          <div className="flex items-center justify-between">
            <span className={`${compact ? 'text-[7px] sm:text-[8.5px]' : 'text-[11px]'} truncate text-zinc-400`}>
              {template.kickerSample}
            </span>
            <span className={`${compact ? 'text-[7px] sm:text-[8.5px]' : 'text-[10px]'} font-mono-tabular text-zinc-500`}>
              01
            </span>
          </div>
          <div>
            <p
              className={`${fontClass} line-clamp-3 font-semibold leading-tight tracking-tight ${
                compact ? 'text-[10px] sm:text-xs' : 'text-xl'
              }`}
            >
              {template.headlineSample}
            </p>
            <p className={`mt-1 line-clamp-1 ${compact ? 'text-[7px] sm:text-[8px]' : 'text-xs'} text-zinc-400`}>
              {template.sublineSample}
            </p>
          </div>
          <div
            className="h-0.5 w-8 sm:w-10"
            style={{ backgroundColor: template.accentColor }}
          />
        </div>
      )}

      {!template.imageSrc && template.layoutVariant === 'minimal-split' && (
        <div className={`flex h-full flex-col justify-between ${padClass}`}>
          <div className="flex items-start justify-between">
            <span className={`${compact ? 'text-[7px] sm:text-[8.5px]' : 'text-[11px]'} truncate text-zinc-500`}>
              {template.kickerSample}
            </span>
            <div
              className={`${compact ? 'h-3.5 w-3.5 sm:h-4 sm:w-4' : 'h-7 w-7'} shrink-0 rounded-sm`}
              style={{ backgroundColor: template.accentColor }}
            />
          </div>
          <div className="my-auto">
            <p
              className={`${fontClass} line-clamp-3 font-semibold leading-tight tracking-tight ${
                compact ? 'text-[10px] sm:text-xs' : 'text-2xl'
              }`}
            >
              {template.headlineSample}
            </p>
          </div>
          <p className={`line-clamp-1 border-t border-black/10 pt-1.5 ${compact ? 'text-[7px] sm:text-[8px]' : 'text-xs'} text-zinc-600`}>
            {template.sublineSample}
          </p>
        </div>
      )}
    </div>
  );
}

interface ProjectThumbnailProps {
  project: Project;
  compact?: boolean;
}

export function ProjectThumbnail({ project, compact = true }: ProjectThumbnailProps) {
  if (project.thumbnailDataUrl) {
    return (
      <div className="flex h-full w-full items-center justify-center p-3">
        <img
          src={project.thumbnailDataUrl}
          alt={`${project.title} preview`}
          loading="lazy"
          decoding="async"
          className="h-full w-full rounded-sm border border-black/10 object-contain dark:border-white/15"
        />
      </div>
    );
  }

  const sourceTemplate = getStarterTemplateById(project.templateId);

  if (sourceTemplate) {
    return (
      <div className="h-full w-full overflow-hidden">
        <TemplateArtboard
          template={sourceTemplate}
          compact={compact}
          fillContainer
          className="h-full w-full"
        />
      </div>
    );
  }

  const isDarkBackdrop =
    project.backdropColor.toLowerCase() === '#18181b' ||
    project.backdropColor.toLowerCase() === '#0f172a' ||
    project.backdropColor.toLowerCase() === '#14141a';

  return (
    <div className="flex h-full w-full items-center justify-center p-4">
      <div
        style={{
          aspectRatio: `${project.width} / ${project.height}`,
          backgroundColor: project.backdropColor || '#FFFFFF',
        }}
        className="flex h-full max-w-full flex-col items-center justify-center rounded-sm border border-black/10 px-3 py-2 text-center shadow-xs dark:border-white/15"
      >
        <span
          className={`font-mono-tabular text-[10px] ${
            isDarkBackdrop ? 'text-zinc-300' : 'text-zinc-500'
          }`}
        >
          {project.width} × {project.height}
        </span>
        <span className="mt-0.5 text-[10px] text-zinc-400">
          {project.aspectRatio}
        </span>
      </div>
    </div>
  );
}
