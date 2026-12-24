import type { PostReactionType } from '../types';

export interface PostReactionMeta {
  type: PostReactionType;
  emoji: string;
  colorClass: string;
  bgClass: string;
  labelBn: string;
  labelEn: string;
}

export const POST_REACTIONS: PostReactionMeta[] = [
  {
    type: 'like',
    emoji: '👍',
    colorClass: 'text-[#1877F2] dark:text-blue-400',
    bgClass: 'bg-[#E7F3FF] dark:bg-blue-950/50',
    labelBn: 'লাইক',
    labelEn: 'Like',
  },
  {
    type: 'love',
    emoji: '❤️',
    colorClass: 'text-[#E11D48] dark:text-rose-400',
    bgClass: 'bg-[#FFF1F2] dark:bg-rose-950/40',
    labelBn: 'ভালোবাসা',
    labelEn: 'Love',
  },
  {
    type: 'haha',
    emoji: '😂',
    colorClass: 'text-[#D97706] dark:text-amber-400',
    bgClass: 'bg-[#FFFBEB] dark:bg-amber-950/40',
    labelBn: 'হাহা',
    labelEn: 'Haha',
  },
  {
    type: 'wow',
    emoji: '😮',
    colorClass: 'text-[#D97706] dark:text-amber-400',
    bgClass: 'bg-[#FFFBEB] dark:bg-amber-950/40',
    labelBn: 'ওয়াও',
    labelEn: 'Wow',
  },
  {
    type: 'sad',
    emoji: '😢',
    colorClass: 'text-[#D97706] dark:text-amber-400',
    bgClass: 'bg-[#FFFBEB] dark:bg-amber-950/40',
    labelBn: 'দুঃখ',
    labelEn: 'Sad',
  },
  {
    type: 'angry',
    emoji: '😡',
    colorClass: 'text-[#DC2626] dark:text-red-400',
    bgClass: 'bg-[#FEF2F2] dark:bg-red-950/40',
    labelBn: 'রাগ',
    labelEn: 'Angry',
  },
];

export const POST_REACTION_MAP: Record<PostReactionType, PostReactionMeta> = POST_REACTIONS.reduce(
  (acc, item) => {
    acc[item.type] = item;
    return acc;
  },
  {} as Record<PostReactionType, PostReactionMeta>
);

export function getTopReactions(reactions: Record<string, PostReactionType> | undefined): {
  total: number;
  topTypes: PostReactionType[];
} {
  if (!reactions) return { total: 0, topTypes: [] };
  const counts = new Map<PostReactionType, number>();
  let total = 0;
  for (const r of Object.values(reactions)) {
    if (r in POST_REACTION_MAP) {
      counts.set(r, (counts.get(r) ?? 0) + 1);
      total += 1;
    }
  }
  const topTypes = Array.from(counts.entries())
    .sort((a, b) => b[1] - a[1])
    .slice(0, 3)
    .map(([type]) => type);
  return { total, topTypes };
}
