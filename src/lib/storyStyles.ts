import type { StoryBgStyle } from '../types';

export const STORY_BG_STYLES: Record<StoryBgStyle, { label: string; gradient: string }> = {
  royal: {
    label: 'Royal',
    gradient: 'linear-gradient(145deg, #1877F2 0%, #4F46E5 55%, #312E81 100%)',
  },
  sunset: {
    label: 'Sunset',
    gradient: 'linear-gradient(145deg, #F97316 0%, #EC4899 55%, #9D174D 100%)',
  },
  emerald: {
    label: 'Emerald',
    gradient: 'linear-gradient(145deg, #10B981 0%, #0D9488 55%, #064E3B 100%)',
  },
  ocean: {
    label: 'Ocean',
    gradient: 'linear-gradient(145deg, #06B6D4 0%, #2563EB 55%, #1E3A8A 100%)',
  },
  plum: {
    label: 'Plum',
    gradient: 'linear-gradient(145deg, #A855F7 0%, #EC4899 55%, #581C87 100%)',
  },
  midnight: {
    label: 'Midnight',
    gradient: 'linear-gradient(145deg, #334155 0%, #0F172A 60%, #020617 100%)',
  },
};

export const STORY_BG_KEYS: StoryBgStyle[] = [
  'royal',
  'sunset',
  'emerald',
  'ocean',
  'plum',
  'midnight',
];
