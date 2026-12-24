import { Plus } from 'lucide-react';
import type { TranslationDict } from '../lib/i18n';
import { formatStoryTimeLeft, isSafeUrl } from '../lib/media';
import { STORY_BG_STYLES } from '../lib/storyStyles';
import type { Language, ProfileMeta, StoryGroup } from '../types';
import { SafeAvatar } from './SafeImage';

interface StoryBarProps {
  currentUserId: string;
  currentProfile: ProfileMeta;
  storyGroups: StoryGroup[];
  lang: Language;
  t: TranslationDict;
  onCreateStory: () => void;
  onOpenGroup: (groupIndex: number) => void;
}

export function StoryBar({
  currentUserId,
  currentProfile,
  storyGroups,
  lang,
  t,
  onCreateStory,
  onOpenGroup,
}: StoryBarProps) {
  return (
    <section
      aria-label={t.storiesAriaLabel}
      className="bg-white dark:bg-slate-900 rounded-2xl border border-[#E4E6EB] dark:border-slate-800 p-3 transition-colors"
    >
      <div className="flex items-stretch gap-2.5 overflow-x-auto no-scrollbar pb-0.5">
        {/* Create Story Card */}
        <button
          type="button"
          onClick={onCreateStory}
          className="relative w-[100px] sm:w-[108px] h-[162px] sm:h-[172px] rounded-xl overflow-hidden shrink-0 border border-[#E4E6EB] dark:border-slate-700 bg-[#F0F2F5] dark:bg-slate-800 flex flex-col cursor-pointer group transition-transform active:scale-[0.98]"
        >
          <div className="relative h-[68%] w-full overflow-hidden bg-slate-200 dark:bg-slate-700">
            <img
              src={currentProfile.avatar}
              alt={currentProfile.name}
              referrerPolicy="no-referrer"
              className="w-full h-full object-cover transition-transform duration-300 group-hover:scale-105"
            />
            <div className="absolute inset-0 bg-gradient-to-t from-black/25 via-transparent to-transparent" />
          </div>
          <div className="relative flex-1 w-full bg-white dark:bg-slate-900 flex flex-col items-center justify-end pb-2.5 px-1.5">
            <span className="absolute -top-4.5 w-9 h-9 rounded-full bg-[#1877F2] text-white flex items-center justify-center ring-4 ring-white dark:ring-slate-900 shadow-xs">
              <Plus className="w-5 h-5" aria-hidden="true" />
            </span>
            <span className="text-[11px] font-bold text-[#050505] dark:text-slate-100 leading-tight truncate max-w-full">
              {t.createStory}
            </span>
          </div>
        </button>

        {/* Active 24h Story & Photo Reel Cards */}
        {storyGroups.map((group, idx) => {
          const latest = group.stories[group.stories.length - 1];
          const isMine = group.user_id === currentUserId;
          const hasPhoto = Boolean(latest?.media_url && isSafeUrl(latest.media_url));
          const bgStyle = STORY_BG_STYLES[latest?.bg_style ?? 'royal'].gradient;
          const displayName = isMine ? t.yourStory : group.author_name;

          return (
            <button
              key={group.user_id}
              type="button"
              onClick={() => onOpenGroup(idx)}
              aria-label={`${displayName} - ${formatStoryTimeLeft(latest.expires_at, lang)}`}
              className="relative w-[100px] sm:w-[108px] h-[162px] sm:h-[172px] rounded-xl overflow-hidden shrink-0 cursor-pointer group text-left transition-transform active:scale-[0.98]"
            >
              {/* Background media or gradient */}
              {hasPhoto ? (
                <img
                  src={latest.media_url!}
                  alt={latest.caption || displayName}
                  referrerPolicy="no-referrer"
                  className="absolute inset-0 w-full h-full object-cover transition-transform duration-300 group-hover:scale-105"
                />
              ) : (
                <div
                  className="absolute inset-0 flex items-center justify-center p-2.5 text-center"
                  style={{ background: bgStyle }}
                >
                  <p className="text-white font-bold text-[11px] leading-snug line-clamp-4 drop-shadow-xs">
                    {latest.caption}
                  </p>
                </div>
              )}

              {/* Scrim for readability */}
              <div className="absolute inset-0 bg-gradient-to-b from-black/35 via-transparent to-black/75 pointer-events-none" />

              {/* Author Avatar with unread ring */}
              <div className="absolute top-2 left-2 flex items-center gap-1.5">
                <div
                  className={`p-[2px] rounded-full ${
                    group.hasUnviewed
                      ? 'bg-gradient-to-tr from-[#1877F2] via-[#38BDF8] to-[#6366F1]'
                      : 'bg-white/60 dark:bg-slate-500/70'
                  }`}
                >
                  <SafeAvatar
                    src={group.author_avatar}
                    name={group.author_name}
                    className="w-8 h-8 ring-2 ring-black/20"
                  />
                </div>
              </div>

              {/* Count badge if multiple stories in reel */}
              {group.stories.length > 1 && (
                <span className="absolute top-2.5 right-2 min-w-[18px] h-[18px] px-1 rounded-full bg-black/55 backdrop-blur-xs text-white text-[10px] font-bold flex items-center justify-center tabular-nums">
                  {group.stories.length}
                </span>
              )}

              {/* Bottom Name & Time Remaining */}
              <div className="absolute bottom-2 left-2 right-2 space-y-0.5">
                <p className="text-[11px] font-bold text-white leading-tight truncate drop-shadow-xs">
                  {displayName}
                </p>
                <p className="text-[10px] text-white/80 font-medium tabular-nums truncate">
                  {formatStoryTimeLeft(latest.expires_at, lang)}
                </p>
              </div>
            </button>
          );
        })}
      </div>
    </section>
  );
}
