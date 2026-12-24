import { useCallback, useEffect, useState } from 'react';
import {
  ChevronLeft,
  ChevronRight,
  Eye,
  MessageCircle,
  Pause,
  Play,
  Trash2,
  X,
} from 'lucide-react';
import type { TranslationDict } from '../lib/i18n';
import { formatRelativeTime, formatStoryTimeLeft, isSafeUrl } from '../lib/media';
import { STORY_BG_STYLES } from '../lib/storyStyles';
import type { Language, StoryGroup, StoryItem } from '../types';
import { SafeAvatar } from './SafeImage';

const STORY_DURATION_MS = 5000;
const TICK_MS = 50;
const STORY_REACTIONS = ['❤️', '😂', '😮', '🔥', '👍'];

interface StoryViewerModalProps {
  groups: StoryGroup[];
  initialGroupIndex: number;
  currentUserId: string;
  lang: Language;
  t: TranslationDict;
  onClose: () => void;
  onMarkViewed: (storyId: string) => void;
  onReact: (storyId: string, emoji: string) => void;
  onDelete: (story: StoryItem) => Promise<void>;
  onReplyInChat: (userId: string) => void;
}

export function StoryViewerModal({
  groups,
  initialGroupIndex,
  currentUserId,
  lang,
  t,
  onClose,
  onMarkViewed,
  onReact,
  onDelete,
  onReplyInChat,
}: StoryViewerModalProps) {
  const [groupIndex, setGroupIndex] = useState(
    Math.min(Math.max(0, initialGroupIndex), Math.max(0, groups.length - 1))
  );
  const [storyIndex, setStoryIndex] = useState(0);
  const [progress, setProgress] = useState(0);
  const [paused, setPaused] = useState(false);

  const activeGroup = groups[groupIndex];
  const activeStory = activeGroup?.stories[storyIndex];

  // Safely close if all stories deleted/expired
  useEffect(() => {
    if (!activeGroup || groups.length === 0) {
      onClose();
    } else if (storyIndex >= activeGroup.stories.length) {
      setStoryIndex(Math.max(0, activeGroup.stories.length - 1));
    }
  }, [activeGroup, groups.length, onClose, storyIndex]);

  // Mark story viewed when displayed
  useEffect(() => {
    if (activeStory) {
      onMarkViewed(activeStory.id);
    }
  }, [activeStory?.id, onMarkViewed]);

  const goNext = useCallback(() => {
    if (!activeGroup) return;
    if (storyIndex < activeGroup.stories.length - 1) {
      setStoryIndex((prev) => prev + 1);
      setProgress(0);
    } else if (groupIndex < groups.length - 1) {
      setGroupIndex((prev) => prev + 1);
      setStoryIndex(0);
      setProgress(0);
    } else {
      onClose();
    }
  }, [activeGroup, groupIndex, groups.length, onClose, storyIndex]);

  const goPrev = useCallback(() => {
    if (storyIndex > 0) {
      setStoryIndex((prev) => prev - 1);
      setProgress(0);
    } else if (groupIndex > 0) {
      const prevGroup = groups[groupIndex - 1];
      setGroupIndex((prev) => prev - 1);
      setStoryIndex(Math.max(0, prevGroup.stories.length - 1));
      setProgress(0);
    } else {
      setProgress(0);
    }
  }, [groupIndex, groups, storyIndex]);

  // Auto-advance timer
  useEffect(() => {
    if (paused || !activeStory) return;
    const step = (TICK_MS / STORY_DURATION_MS) * 100;
    const timer = window.setInterval(() => {
      setProgress((prev) => {
        const next = prev + step;
        if (next >= 100) {
          goNext();
          return 0;
        }
        return next;
      });
    }, TICK_MS);
    return () => window.clearInterval(timer);
  }, [paused, activeStory, goNext]);

  // Keyboard shortcuts
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
      else if (e.key === 'ArrowRight') goNext();
      else if (e.key === 'ArrowLeft') goPrev();
      else if (e.key === ' ') {
        e.preventDefault();
        setPaused((prev) => !prev);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [goNext, goPrev, onClose]);

  if (!activeGroup || !activeStory) return null;

  const isMine = activeStory.user_id === currentUserId;
  const hasPhoto = Boolean(activeStory.media_url && isSafeUrl(activeStory.media_url));
  const myReaction = activeStory.reactions?.[currentUserId];
  const reactionValues = Object.values(activeStory.reactions ?? {});
  const viewsCount = Math.max(0, activeStory.viewed_by.filter((id) => id !== activeStory.user_id).length);

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={activeGroup.author_name}
      className="fixed inset-0 z-50 bg-black/95 flex items-center justify-center p-0 sm:p-4 select-none"
      onClick={onClose}
    >
      {/* Desktop prev/next side buttons */}
      <button
        type="button"
        onClick={(e) => {
          e.stopPropagation();
          goPrev();
        }}
        aria-label={t.storyPrevAria}
        className="hidden sm:flex mr-4 w-11 h-11 rounded-full bg-white/15 hover:bg-white/25 text-white items-center justify-center cursor-pointer shrink-0 transition-colors"
      >
        <ChevronLeft className="w-6 h-6" />
      </button>

      {/* 9:16 Story Stage */}
      <div
        onClick={(e) => e.stopPropagation()}
        onPointerDown={() => setPaused(true)}
        onPointerUp={() => setPaused(false)}
        onPointerLeave={() => setPaused(false)}
        className="relative w-full h-full sm:w-[400px] sm:h-[min(86vh,720px)] sm:rounded-2xl overflow-hidden bg-slate-900 flex flex-col shadow-2xl"
        style={
          !hasPhoto
            ? { background: STORY_BG_STYLES[activeStory.bg_style ?? 'royal'].gradient }
            : undefined
        }
      >
        {/* Story Background Media */}
        {hasPhoto ? (
          <img
            src={activeStory.media_url!}
            alt={activeStory.caption || activeGroup.author_name}
            referrerPolicy="no-referrer"
            className="absolute inset-0 w-full h-full object-cover"
          />
        ) : (
          <div className="absolute inset-0 flex items-center justify-center px-8 text-center">
            <p className="text-white font-bold text-2xl sm:text-[26px] leading-snug drop-shadow-sm break-words">
              {activeStory.caption}
            </p>
          </div>
        )}

        {/* Top & bottom gradient scrims */}
        <div className="absolute inset-0 bg-gradient-to-b from-black/70 via-transparent to-black/80 pointer-events-none" />

        {/* Tap zones for previous / next */}
        <button
          type="button"
          aria-label={t.storyPrevAria}
          onClick={(e) => {
            e.stopPropagation();
            goPrev();
          }}
          className="absolute inset-y-20 left-0 w-[34%] z-10 cursor-pointer bg-transparent"
        />
        <button
          type="button"
          aria-label={t.storyNextAria}
          onClick={(e) => {
            e.stopPropagation();
            goNext();
          }}
          className="absolute inset-y-20 right-0 w-[66%] z-10 cursor-pointer bg-transparent"
        />

        {/* Top Chrome: Progress Bars + Header */}
        <div className="relative z-20 px-3.5 pt-3 space-y-2.5">
          <div className="flex items-center gap-1">
            {activeGroup.stories.map((s, idx) => {
              const widthPct =
                idx < storyIndex ? 100 : idx === storyIndex ? Math.min(100, progress) : 0;
              return (
                <div
                  key={s.id}
                  className="flex-1 h-[3px] rounded-full bg-white/30 overflow-hidden"
                >
                  <div
                    className="h-full bg-white rounded-full transition-[width] duration-75 linear"
                    style={{ width: `${widthPct}%` }}
                  />
                </div>
              );
            })}
          </div>

          <div className="flex items-center justify-between gap-2 text-white">
            <div className="flex items-center gap-2.5 min-w-0">
              <SafeAvatar
                src={activeGroup.author_avatar}
                name={activeGroup.author_name}
                className="w-9 h-9 border border-white/40"
              />
              <div className="min-w-0">
                <p className="text-sm font-bold truncate leading-tight">
                  {isMine ? t.yourStory : activeGroup.author_name}
                </p>
                <p className="text-[11px] text-white/80 tabular-nums truncate">
                  {formatRelativeTime(activeStory.created_at, lang)} ·{' '}
                  {formatStoryTimeLeft(activeStory.expires_at, lang)}
                </p>
              </div>
            </div>

            <div className="flex items-center gap-1 shrink-0">
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  setPaused((prev) => !prev);
                }}
                aria-label={paused ? t.storyPlayAria : t.storyPauseAria}
                className="w-9 h-9 rounded-full bg-black/35 hover:bg-black/55 flex items-center justify-center cursor-pointer"
              >
                {paused ? <Play className="w-4 h-4 fill-current" /> : <Pause className="w-4 h-4" />}
              </button>

              {isMine && (
                <button
                  type="button"
                  onClick={async (e) => {
                    e.stopPropagation();
                    await onDelete(activeStory);
                  }}
                  aria-label={t.storyDeleteAria}
                  className="w-9 h-9 rounded-full bg-black/35 hover:bg-red-600/85 flex items-center justify-center cursor-pointer transition-colors"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              )}

              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  onClose();
                }}
                aria-label={t.close}
                className="w-9 h-9 rounded-full bg-black/35 hover:bg-black/55 flex items-center justify-center cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
          </div>
        </div>

        {/* Bottom Caption + Reactions / Views */}
        <div className="relative z-20 mt-auto px-4 pb-5 pt-4 pb-safe space-y-3">
          {hasPhoto && activeStory.caption && (
            <p className="text-white text-sm font-medium text-center leading-relaxed drop-shadow-sm break-words">
              {activeStory.caption}
            </p>
          )}

          {isMine ? (
            <div className="flex items-center justify-between text-white/90 text-xs px-1">
              <span className="flex items-center gap-1.5 font-semibold tabular-nums">
                <Eye className="w-4 h-4" aria-hidden="true" />
                {viewsCount} {t.storyViewsLabel}
              </span>
              {reactionValues.length > 0 && (
                <span className="flex items-center gap-1 bg-white/15 backdrop-blur-xs rounded-full px-2.5 py-1">
                  {Array.from(new Set(reactionValues))
                    .slice(0, 4)
                    .map((em) => (
                      <span key={em}>{em}</span>
                    ))}
                  <span className="text-[11px] font-bold tabular-nums pl-0.5">
                    {reactionValues.length}
                  </span>
                </span>
              )}
            </div>
          ) : (
            <div className="flex items-center justify-between gap-2">
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  onClose();
                  onReplyInChat(activeStory.user_id);
                }}
                className="min-h-[40px] px-3.5 rounded-full bg-white/15 hover:bg-white/25 backdrop-blur-md text-white text-xs font-semibold flex items-center gap-1.5 cursor-pointer transition-colors shrink-0"
              >
                <MessageCircle className="w-4 h-4" aria-hidden="true" />
                <span>{t.storyReplyChat}</span>
              </button>

              <div className="flex items-center gap-1 bg-black/40 backdrop-blur-md rounded-full px-1.5 py-1">
                {STORY_REACTIONS.map((emoji) => (
                  <button
                    key={emoji}
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      onReact(activeStory.id, emoji);
                    }}
                    className={`w-8 h-8 rounded-full text-base flex items-center justify-center transition-transform hover:scale-115 active:scale-95 cursor-pointer ${
                      myReaction === emoji ? 'bg-white/30' : ''
                    }`}
                  >
                    {emoji}
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>

      <button
        type="button"
        onClick={(e) => {
          e.stopPropagation();
          goNext();
        }}
        aria-label={t.storyNextAria}
        className="hidden sm:flex ml-4 w-11 h-11 rounded-full bg-white/15 hover:bg-white/25 text-white items-center justify-center cursor-pointer shrink-0 transition-colors"
      >
        <ChevronRight className="w-6 h-6" />
      </button>
    </div>
  );
}
