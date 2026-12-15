import type { DesignFormatId, DesignPreset } from '../types/workspace';

export const DESIGN_PRESETS: DesignPreset[] = [
  {
    id: 'instagram-post',
    name: 'Instagram Post',
    shortName: 'IG Post',
    width: 1080,
    height: 1080,
    aspectRatio: '1:1',
    category: 'Social Media',
    description: 'Balanced square canvas for feed announcements, products, and carousels.',
    supportsOrientationSwap: false,
  },
  {
    id: 'instagram-story',
    name: 'Instagram Story',
    shortName: 'IG Story',
    width: 1080,
    height: 1920,
    aspectRatio: '9:16',
    category: 'Social Media',
    description: 'Full-screen vertical frame built for stories, reels covers, and mobile updates.',
    supportsOrientationSwap: true,
  },
  {
    id: 'youtube-thumbnail',
    name: 'YouTube Thumbnail',
    shortName: 'YT Thumbnail',
    width: 1280,
    height: 720,
    aspectRatio: '16:9',
    category: 'Social Media',
    description: 'High-clarity widescreen video cover tuned for fast visual scanning.',
    supportsOrientationSwap: false,
  },
  {
    id: 'facebook-post',
    name: 'Facebook Post',
    shortName: 'FB Post',
    width: 1200,
    height: 630,
    aspectRatio: '1.91:1',
    category: 'Social Media',
    description: 'Landscape social card tailored for feed links, events, and community posts.',
    supportsOrientationSwap: true,
  },
  {
    id: 'poster',
    name: 'Poster',
    shortName: 'Poster',
    width: 1080,
    height: 1350,
    aspectRatio: '4:5',
    category: 'Print',
    description: 'Editorial vertical format suited for exhibitions, retail displays, and promos.',
    supportsOrientationSwap: true,
  },
  {
    id: 'flyer',
    name: 'Flyer',
    shortName: 'Flyer',
    width: 1275,
    height: 1650,
    aspectRatio: '8.5:11',
    category: 'Print',
    description: 'Standard letter handout proportion for local launches, menus, and workshops.',
    supportsOrientationSwap: true,
  },
  {
    id: 'presentation',
    name: 'Presentation',
    shortName: 'Slides',
    width: 1920,
    height: 1080,
    aspectRatio: '16:9',
    category: 'Slides',
    description: 'Crisp HD widescreen deck canvas for client pitches and team reviews.',
    supportsOrientationSwap: false,
  },
  {
    id: 'custom',
    name: 'Custom Dimensions',
    shortName: 'Custom',
    width: 1440,
    height: 1080,
    aspectRatio: '4:3',
    category: 'Custom',
    description: 'Set exact pixel width and height for any web, print, or brand deliverable.',
    supportsOrientationSwap: true,
  },
];

export const FORMAT_PRESETS_WITHOUT_CUSTOM = DESIGN_PRESETS.filter(
  (preset) => preset.id !== 'custom'
);

export function getPresetById(id: DesignFormatId): DesignPreset {
  return DESIGN_PRESETS.find((preset) => preset.id === id) ?? DESIGN_PRESETS[0];
}

function gcd(a: number, b: number): number {
  let x = Math.abs(Math.round(a));
  let y = Math.abs(Math.round(b));
  while (y !== 0) {
    const t = y;
    y = x % y;
    x = t;
  }
  return x || 1;
}

export function calculateAspectRatio(width: number, height: number): string {
  if (!Number.isFinite(width) || !Number.isFinite(height) || width <= 0 || height <= 0) {
    return '1:1';
  }
  const ratio = width / height;
  if (Math.abs(ratio - 1.9047) < 0.02) return '1.91:1';
  if (Math.abs(ratio - 0.7727) < 0.01) return '8.5:11';
  if (Math.abs(ratio - 1.2941) < 0.01) return '11:8.5';

  const divisor = gcd(width, height);
  const w = Math.round(width / divisor);
  const h = Math.round(height / divisor);

  if (w <= 24 && h <= 24) {
    return `${w}:${h}`;
  }
  if (ratio >= 1) {
    return `${Number(ratio.toFixed(2))}:1`;
  }
  return `1:${Number((1 / ratio).toFixed(2))}`;
}
