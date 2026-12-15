import { useState } from 'react';
import type { Project, StarterTemplate } from '../../types/workspace';
import { getStarterTemplateById } from '../../data/starterTemplates';

interface TemplateArtboardProps {
  template: StarterTemplate;
  compact?: boolean;
  className?: string;
}

export function TemplateArtboard({
  template,
  compact = false,
  className = '',
}: TemplateArtboardProps) {
  const [imgFailed, setImgFailed] = useState(false);

  const hasPhoto = Boolean(template.imageSrc && !imgFailed);
  const ratioStyle = { aspectRatio: `${template.width} / ${template.height}` };
  const fontClass =
    template.language === 'hi'
      ? 'font-[Noto_Sans_Devanagari,Plus_Jakarta_Sans,sans-serif]'
      : 'font-display';

  return (
    <div
      style={{
        ...ratioStyle,
        backgroundColor: template.backgroundColor,
        color: template.inkColor,
      }}
      className={`relative overflow-hidden select-none border border-black/8 dark:border-white/10 ${className}`}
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
                background: `linear-gradient(145deg, ${template.backgroundColor} 0%, ${template.accentColor}26 100%)`,
              }}
            />
          )}

          {template.layoutVariant === 'photo-editorial' && (
            <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/78 via-black/38 to-transparent p-3.5 text-white">
              <p className={`${compact ? 'text-[9px]' : 'text-[11px]'} font-medium text-white/80`}>
                {template.kickerSample}
              </p>
              <p
                className={`${fontClass} font-semibold leading-tight tracking-tight ${
                  compact ? 'text-xs' : 'text-lg'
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
            <div className="absolute inset-0 flex flex-col justify-between bg-gradient-to-t from-black/85 via-black/30 to-black/45 p-3.5 text-white">
              <div className="flex items-start justify-between gap-2">
                <span className={`${compact ? 'text-[8px]' : 'text-[11px]'} font-medium text-white/90`}>
                  {template.kickerSample}
                </span>
                {template.badgeSample && (
                  <span
                    className={`rounded-sm px-1.5 py-0.5 font-mono-tabular font-semibold text-zinc-950 ${
                      compact ? 'text-[8px]' : 'text-[11px]'
                    }`}
                    style={{ backgroundColor: template.accentColor }}
                  >
                    {template.badgeSample}
                  </span>
                )}
              </div>
              <div>
                <p
                  className={`${fontClass} font-bold leading-tight tracking-tight ${
                    compact ? 'text-xs' : 'text-xl'
                  }`}
                >
                  {template.headlineSample}
                </p>
                {!compact && (
                  <p className="mt-1 text-xs text-white/85">{template.sublineSample}</p>
                )}
                {template.ctaSample && (
                  <span
                    className={`mt-2 inline-block rounded-sm px-2 py-0.5 font-medium text-zinc-950 ${
                      compact ? 'text-[8px]' : 'text-[11px]'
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
            <div className="absolute inset-0 flex flex-col justify-between bg-gradient-to-b from-black/55 via-transparent to-black/78 p-3.5 text-white">
              <p className={`${compact ? 'text-[8px]' : 'text-[11px]'} font-medium text-white/85`}>
                {template.kickerSample}
              </p>
              <div>
                <p
                  className={`${fontClass} font-semibold leading-tight tracking-tight ${
                    compact ? 'text-xs' : 'text-xl'
                  }`}
                >
                  {template.headlineSample}
                </p>
                {!compact && (
                  <p className="mt-0.5 text-xs text-white/85">{template.sublineSample}</p>
                )}
                {template.ctaSample && (
                  <span
                    className={`mt-2 inline-block rounded-sm bg-white px-2 py-0.5 font-medium text-zinc-900 ${
                      compact ? 'text-[8px]' : 'text-[11px]'
                    }`}
                  >
                    {template.ctaSample}
                  </span>
                )}
              </div>
            </div>
          )}

          {template.layoutVariant === 'photo-festival' && (
            <div className="absolute inset-0 flex flex-col justify-between bg-gradient-to-b from-black/68 via-black/15 to-black/75 p-3.5 text-amber-50">
              <div>
                <p
                  className={`${fontClass} ${compact ? 'text-[9px]' : 'text-xs'} font-semibold`}
                  style={{ color: template.accentColor }}
                >
                  {template.kickerSample}
                </p>
                <p
                  className={`mt-0.5 ${fontClass} font-bold leading-snug ${
                    compact ? 'text-xs' : 'text-xl'
                  }`}
                >
                  {template.headlineSample}
                </p>
              </div>
              <p className={`${fontClass} ${compact ? 'text-[8px]' : 'text-xs'} text-amber-100/90`}>
                {template.sublineSample}
              </p>
            </div>
          )}

          {template.layoutVariant === 'photo-business' && (
            <div className="absolute inset-0 flex flex-col justify-end bg-gradient-to-t from-black/82 via-black/38 to-transparent p-3.5 text-white">
              <p className={`${compact ? 'text-[8px]' : 'text-[11px]'} font-medium text-violet-200`}>
                {template.kickerSample}
              </p>
              <p
                className={`${fontClass} font-semibold leading-tight tracking-tight ${
                  compact ? 'text-xs' : 'text-xl'
                }`}
              >
                {template.headlineSample}
              </p>
              {!compact && (
                <p className="mt-1 text-xs text-white/85">{template.sublineSample}</p>
              )}
              {template.ctaSample && (
                <span
                  className={`mt-2 inline-block w-fit rounded-sm px-2 py-0.5 font-medium text-white ${
                    compact ? 'text-[8px]' : 'text-[11px]'
                  }`}
                  style={{ backgroundColor: template.accentColor }}
                >
                  {template.ctaSample}
                </span>
              )}
            </div>
          )}

          {template.layoutVariant === 'photo-arch' && (
            <div className="absolute inset-0 flex flex-col justify-between bg-gradient-to-b from-black/55 via-transparent to-black/65 p-3.5 text-white">
              <div>
                <p className={`${compact ? 'text-[8px]' : 'text-[10px]'} text-white/80`}>
                  {template.kickerSample}
                </p>
                <p
                  className={`${fontClass} font-semibold leading-tight ${
                    compact ? 'text-xs' : 'text-xl'
                  }`}
                >
                  {template.headlineSample}
                </p>
              </div>
              <p className={`${compact ? 'text-[8px]' : 'text-xs'} text-white/85`}>
                {template.sublineSample}
              </p>
            </div>
          )}

          {template.layoutVariant === 'photo-thumb' && (
            <div className="absolute inset-0 flex items-end bg-gradient-to-r from-black/80 via-black/45 to-transparent p-3.5 text-white">
              <div className="max-w-[78%]">
                <p className={`${compact ? 'text-[8px]' : 'text-[11px]'} text-violet-200`}>
                  {template.kickerSample}
                </p>
                <p
                  className={`${fontClass} font-bold leading-tight tracking-tight ${
                    compact ? 'text-xs' : 'text-xl'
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
            <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/78 via-black/40 to-transparent p-3.5 text-white">
              <p className={`${compact ? 'text-[8px]' : 'text-[10px]'} text-white/80`}>
                {template.kickerSample}
              </p>
              <p
                className={`${fontClass} font-semibold leading-tight ${
                  compact ? 'text-xs' : 'text-lg'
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

      {/* Typographic / Graphic Editorial Templates */}
      {!template.imageSrc && template.layoutVariant === 'yt-bold' && (
        <div className="grid h-full grid-cols-12">
          <div className="col-span-9 flex flex-col justify-between p-4">
            <div className="flex items-center gap-2">
              <span
                className={`rounded-xs px-1.5 py-0.5 font-semibold text-white ${
                  compact ? 'text-[7px]' : 'text-[10px]'
                }`}
                style={{ backgroundColor: template.accentColor }}
              >
                {template.badgeSample || 'GUIDE'}
              </span>
              <span className={`${compact ? 'text-[7px]' : 'text-[10px]'} text-zinc-400`}>
                {template.kickerSample}
              </span>
            </div>
            <p
              className={`${fontClass} font-bold leading-tight tracking-tight ${
                compact ? 'text-xs' : 'text-xl'
              }`}
            >
              {template.headlineSample}
            </p>
            <p className={`${compact ? 'text-[8px]' : 'text-xs'} text-zinc-400`}>
              {template.sublineSample}
            </p>
          </div>
          <div
            className="col-span-3 flex items-center justify-center"
            style={{ backgroundColor: template.accentColor }}
          >
            <div className={`${compact ? 'h-5 w-5' : 'h-10 w-10'} rounded-md border-2 border-white/80`} />
          </div>
        </div>
      )}

      {!template.imageSrc && template.layoutVariant === 'hindi-quote' && (
        <div className="flex h-full flex-col justify-between p-4">
          <div className="flex items-center justify-between">
            <span
              className={`${fontClass} ${compact ? 'text-[9px]' : 'text-xs'} font-semibold`}
              style={{ color: template.accentColor }}
            >
              {template.kickerSample}
            </span>
            <span
              className="h-1.5 w-6 rounded-xs"
              style={{ backgroundColor: template.accentColor }}
            />
          </div>
          <p
            className={`${fontClass} font-semibold leading-snug ${
              compact ? 'text-xs' : 'text-xl'
            }`}
          >
            “{template.headlineSample}”
          </p>
          <div className="border-t border-white/15 pt-2">
            <p className={`${fontClass} ${compact ? 'text-[8px]' : 'text-xs'} text-zinc-400`}>
              {template.sublineSample}
            </p>
          </div>
        </div>
      )}

      {!template.imageSrc && template.layoutVariant === 'typo-grid' && (
        <div className="flex h-full flex-col justify-between p-4">
          <div className="flex items-center justify-between border-b border-black/10 pb-2">
            <span className={`${compact ? 'text-[8px]' : 'text-[11px]'} text-zinc-500`}>
              {template.kickerSample}
            </span>
            <span
              className="h-2 w-2 rounded-xs"
              style={{ backgroundColor: template.accentColor }}
            />
          </div>
          <p
            className={`${fontClass} font-semibold tracking-tight leading-snug ${
              compact ? 'text-xs' : 'text-xl'
            }`}
          >
            {template.headlineSample}
          </p>
          <p className={`${compact ? 'text-[8px]' : 'text-xs'} text-zinc-500`}>
            {template.sublineSample}
          </p>
        </div>
      )}

      {!template.imageSrc && template.layoutVariant === 'story-quote' && (
        <div className="flex h-full flex-col justify-between p-4">
          <span
            className={`${compact ? 'text-[8px]' : 'text-[11px]'} font-medium`}
            style={{ color: template.accentColor }}
          >
            {template.kickerSample}
          </span>
          <p
            className={`${fontClass} font-medium leading-snug tracking-tight ${
              compact ? 'text-[11px]' : 'text-lg'
            }`}
          >
            “{template.headlineSample}”
          </p>
          <div className="border-t border-white/15 pt-2">
            <p className={`${compact ? 'text-[8px]' : 'text-[11px]'} text-zinc-400`}>
              {template.sublineSample}
            </p>
          </div>
        </div>
      )}

      {!template.imageSrc && template.layoutVariant === 'social-announce' && (
        <div className="grid h-full grid-cols-12">
          <div className="col-span-8 flex flex-col justify-between p-4">
            <span
              className={`${compact ? 'text-[8px]' : 'text-[11px]'} font-medium`}
              style={{ color: template.accentColor }}
            >
              {template.kickerSample}
            </span>
            <div>
              <p
                className={`${fontClass} font-semibold leading-tight tracking-tight ${
                  compact ? 'text-xs' : 'text-lg'
                }`}
              >
                {template.headlineSample}
              </p>
              <p className={`mt-1 ${compact ? 'text-[8px]' : 'text-xs'} text-zinc-500`}>
                {template.sublineSample}
              </p>
            </div>
          </div>
          <div
            className="col-span-4 flex flex-col justify-end p-3"
            style={{ backgroundColor: '#18181B' }}
          >
            <div
              className="h-6 w-6 rounded-md"
              style={{ backgroundColor: template.accentColor }}
            />
          </div>
        </div>
      )}

      {!template.imageSrc && template.layoutVariant === 'flyer-studio' && (
        <div className="flex h-full flex-col justify-between p-4">
          <div>
            <p
              className={`${compact ? 'text-[8px]' : 'text-[10px]'} font-medium`}
              style={{ color: template.accentColor }}
            >
              {template.kickerSample}
            </p>
            <p
              className={`mt-1 ${fontClass} font-semibold leading-tight tracking-tight ${
                compact ? 'text-xs' : 'text-xl'
              }`}
            >
              {template.headlineSample}
            </p>
          </div>
          <div className="space-y-1.5 border-t border-black/10 pt-2.5">
            <div className="h-1.5 w-3/4 rounded-xs bg-zinc-200" />
            <div className="h-1.5 w-1/2 rounded-xs bg-zinc-200" />
            <p className={`pt-1 ${compact ? 'text-[8px]' : 'text-[11px]'} text-zinc-600`}>
              {template.sublineSample}
            </p>
          </div>
        </div>
      )}

      {!template.imageSrc && template.layoutVariant === 'slide-clean' && (
        <div className="flex h-full flex-col justify-between p-4">
          <div className="flex items-center justify-between">
            <span className={`${compact ? 'text-[8px]' : 'text-[11px]'} text-zinc-400`}>
              {template.kickerSample}
            </span>
            <span className={`${compact ? 'text-[8px]' : 'text-[10px]'} font-mono-tabular text-zinc-500`}>
              01
            </span>
          </div>
          <div>
            <p
              className={`${fontClass} font-semibold leading-tight tracking-tight ${
                compact ? 'text-xs' : 'text-xl'
              }`}
            >
              {template.headlineSample}
            </p>
            <p className={`mt-1 ${compact ? 'text-[8px]' : 'text-xs'} text-zinc-400`}>
              {template.sublineSample}
            </p>
          </div>
          <div
            className="h-0.5 w-10"
            style={{ backgroundColor: template.accentColor }}
          />
        </div>
      )}

      {!template.imageSrc && template.layoutVariant === 'minimal-split' && (
        <div className="flex h-full flex-col justify-between p-4">
          <div className="flex items-start justify-between">
            <span className={`${compact ? 'text-[8px]' : 'text-[11px]'} text-zinc-500`}>
              {template.kickerSample}
            </span>
            <div
              className={`${compact ? 'h-4 w-4' : 'h-7 w-7'} rounded-sm`}
              style={{ backgroundColor: template.accentColor }}
            />
          </div>
          <div className="my-auto">
            <p
              className={`${fontClass} font-semibold leading-tight tracking-tight ${
                compact ? 'text-xs' : 'text-2xl'
              }`}
            >
              {template.headlineSample}
            </p>
          </div>
          <p className={`border-t border-black/10 pt-2 ${compact ? 'text-[8px]' : 'text-xs'} text-zinc-600`}>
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
      <div className="flex h-full w-full items-center justify-center p-4">
        <img
          src={project.thumbnailDataUrl}
          alt={`${project.title} preview`}
          loading="lazy"
          decoding="async"
          className="max-h-full max-w-full rounded-sm border border-black/10 object-contain shadow-xs dark:border-white/15"
        />
      </div>
    );
  }

  const sourceTemplate = getStarterTemplateById(project.templateId);

  if (sourceTemplate) {
    return (
      <div className="flex h-full w-full items-center justify-center p-4">
        <TemplateArtboard
          template={sourceTemplate}
          compact={compact}
          className="max-h-full max-w-full rounded-sm shadow-xs"
        />
      </div>
    );
  }

  const isDarkBackdrop =
    project.backdropColor.toLowerCase() === '#18181b' ||
    project.backdropColor.toLowerCase() === '#0f172a' ||
    project.backdropColor.toLowerCase() === '#14141a';

  return (
    <div className="flex h-full w-full items-center justify-center p-5">
      <div
        style={{
          aspectRatio: `${project.width} / ${project.height}`,
          backgroundColor: project.backdropColor || '#FFFFFF',
        }}
        className="flex max-h-full max-w-full flex-col items-center justify-center rounded-sm border border-black/10 px-3 py-2 text-center shadow-xs dark:border-white/15"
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
