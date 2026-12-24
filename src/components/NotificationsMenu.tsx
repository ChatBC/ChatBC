import { useEffect, useRef, useState } from 'react';
import { Bell, CheckCheck, MessageCircle, Sparkles, UserCheck, UserPlus } from 'lucide-react';
import type { TranslationDict } from '../lib/i18n';
import { formatRelativeTime } from '../lib/media';
import type { Language, NotificationItem } from '../types';
import { SafeAvatar } from './SafeImage';

interface NotificationsMenuProps {
  notifications: NotificationItem[];
  lang: Language;
  t: TranslationDict;
  onMarkRead: (id: string) => void;
  onMarkAllRead: () => void;
  onSelectNotification: (notification: NotificationItem) => void;
}

export function NotificationsMenu({
  notifications,
  lang,
  t,
  onMarkRead,
  onMarkAllRead,
  onSelectNotification,
}: NotificationsMenuProps) {
  const [open, setOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement | null>(null);

  const unreadCount = notifications.filter((n) => !n.read).length;

  useEffect(() => {
    if (!open) return;
    const handleClickOutside = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    const handleEsc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    document.addEventListener('mousedown', handleClickOutside);
    window.addEventListener('keydown', handleEsc);
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      window.removeEventListener('keydown', handleEsc);
    };
  }, [open]);

  const getNotificationCopy = (n: NotificationItem): string => {
    switch (n.type) {
      case 'reaction':
        return t.notifReaction;
      case 'comment':
        return t.notifComment;
      case 'friend_request':
        return t.notifFriendRequest;
      case 'friend_accept':
        return t.notifFriendAccept;
      case 'story_reaction':
        return t.notifStoryReaction;
      default:
        return t.notifReaction;
    }
  };

  const renderBadge = (n: NotificationItem) => {
    if (n.emoji) {
      return (
        <span className="absolute -bottom-0.5 -right-0.5 w-5 h-5 rounded-full bg-white dark:bg-slate-900 border border-[#E4E6EB] dark:border-slate-700 text-[11px] leading-none flex items-center justify-center shadow-xs">
          {n.emoji}
        </span>
      );
    }
    if (n.type === 'comment') {
      return (
        <span className="absolute -bottom-0.5 -right-0.5 w-5 h-5 rounded-full bg-[#1877F2] text-white flex items-center justify-center ring-2 ring-white dark:ring-slate-900">
          <MessageCircle className="w-2.5 h-2.5" aria-hidden="true" />
        </span>
      );
    }
    if (n.type === 'friend_request') {
      return (
        <span className="absolute -bottom-0.5 -right-0.5 w-5 h-5 rounded-full bg-[#1877F2] text-white flex items-center justify-center ring-2 ring-white dark:ring-slate-900">
          <UserPlus className="w-2.5 h-2.5" aria-hidden="true" />
        </span>
      );
    }
    if (n.type === 'friend_accept') {
      return (
        <span className="absolute -bottom-0.5 -right-0.5 w-5 h-5 rounded-full bg-emerald-500 text-white flex items-center justify-center ring-2 ring-white dark:ring-slate-900">
          <UserCheck className="w-2.5 h-2.5" aria-hidden="true" />
        </span>
      );
    }
    return (
      <span className="absolute -bottom-0.5 -right-0.5 w-5 h-5 rounded-full bg-[#6366F1] text-white flex items-center justify-center ring-2 ring-white dark:ring-slate-900">
        <Sparkles className="w-2.5 h-2.5" aria-hidden="true" />
      </span>
    );
  };

  return (
    <div ref={containerRef} className="relative shrink-0">
      <button
        type="button"
        onClick={() => setOpen((prev) => !prev)}
        aria-label={t.notificationsTitle}
        aria-expanded={open}
        title={t.notificationsTitle}
        className={`relative min-w-[40px] min-h-[40px] rounded-full flex items-center justify-center transition-colors cursor-pointer ${
          open
            ? 'bg-[#E7F3FF] dark:bg-blue-950/60 text-[#1877F2] dark:text-blue-400'
            : 'bg-[#F0F2F5] dark:bg-slate-800 hover:bg-[#E4E6EB] dark:hover:bg-slate-700 text-[#050505] dark:text-slate-100'
        }`}
      >
        <Bell className="w-4 h-4" aria-hidden="true" />
        {unreadCount > 0 && (
          <span className="absolute -top-0.5 -right-0.5 min-w-[18px] h-[18px] px-1 rounded-full bg-[#DC2626] text-white text-[10px] font-bold flex items-center justify-center tabular-nums ring-2 ring-white dark:ring-slate-900">
            {unreadCount > 9 ? '9+' : unreadCount}
          </span>
        )}
      </button>

      {open && (
        <div
          role="dialog"
          aria-label={t.notificationsTitle}
          className="fixed sm:absolute left-3 right-3 sm:left-auto sm:right-0 top-[62px] sm:top-full sm:mt-2 sm:w-[360px] max-h-[min(72vh,480px)] bg-white dark:bg-slate-900 rounded-2xl border border-[#E4E6EB] dark:border-slate-700 shadow-xl flex flex-col overflow-hidden z-40 animate-modal-in"
        >
          <div className="px-4 py-3 border-b border-[#E4E6EB] dark:border-slate-800 flex items-center justify-between gap-2 shrink-0">
            <h2 className="text-sm font-bold text-[#050505] dark:text-slate-100">
              {t.notificationsTitle}
            </h2>
            {unreadCount > 0 && (
              <button
                type="button"
                onClick={onMarkAllRead}
                className="min-h-[30px] px-2.5 rounded-lg text-xs font-semibold text-[#1877F2] dark:text-blue-400 hover:bg-[#E7F3FF] dark:hover:bg-blue-950/50 flex items-center gap-1 transition-colors cursor-pointer"
              >
                <CheckCheck className="w-3.5 h-3.5" aria-hidden="true" />
                {t.markAllRead}
              </button>
            )}
          </div>

          <div className="flex-1 overflow-y-auto divide-y divide-[#F0F2F5] dark:divide-slate-800/80">
            {notifications.length === 0 ? (
              <div className="py-12 px-5 text-center space-y-2">
                <Bell
                  className="w-8 h-8 text-[#1877F2] mx-auto opacity-65"
                  aria-hidden="true"
                />
                <p className="text-sm font-semibold text-[#050505] dark:text-slate-100">
                  {t.notificationsEmptyTitle}
                </p>
                <p className="text-xs text-[#65676B] dark:text-slate-400">
                  {t.notificationsEmptySub}
                </p>
              </div>
            ) : (
              notifications.map((n) => (
                <button
                  key={n.id}
                  type="button"
                  onClick={() => {
                    if (!n.read) onMarkRead(n.id);
                    onSelectNotification(n);
                    setOpen(false);
                  }}
                  className={`w-full px-4 py-3 flex items-start gap-3 text-left transition-colors cursor-pointer ${
                    n.read
                      ? 'hover:bg-[#F8FAFC] dark:hover:bg-slate-800/60'
                      : 'bg-[#E7F3FF]/55 dark:bg-blue-950/30 hover:bg-[#E7F3FF]/85 dark:hover:bg-blue-950/45'
                  }`}
                >
                  <div className="relative shrink-0">
                    <SafeAvatar
                      src={n.actor_avatar}
                      name={n.actor_name}
                      className="w-10 h-10"
                    />
                    {renderBadge(n)}
                  </div>
                  <div className="min-w-0 flex-1 space-y-0.5">
                    <p className="text-xs sm:text-[13px] text-[#050505] dark:text-slate-100 leading-snug break-words">
                      <span className="font-bold">{n.actor_name}</span>{' '}
                      <span className="text-[#4B4D52] dark:text-slate-300">
                        {getNotificationCopy(n)}
                      </span>
                    </p>
                    {n.preview && (
                      <p className="text-[11px] text-[#65676B] dark:text-slate-400 truncate">
                        “{n.preview}”
                      </p>
                    )}
                    <p className="text-[11px] font-medium text-[#1877F2] dark:text-blue-400 tabular-nums">
                      {formatRelativeTime(n.created_at, lang)}
                    </p>
                  </div>
                  {!n.read && (
                    <span
                      aria-hidden="true"
                      className="w-2.5 h-2.5 rounded-full bg-[#1877F2] shrink-0 mt-1.5"
                    />
                  )}
                </button>
              ))
            )}
          </div>
        </div>
      )}
    </div>
  );
}
