import { useMemo, useState } from 'react';
import { Check, ChevronDown, ChevronUp, UserPlus, Users, X } from 'lucide-react';
import type { TranslationDict } from '../lib/i18n';
import { getFriendshipRelation, getMutualFriendIds } from '../lib/localStore';
import { formatRelativeTime } from '../lib/media';
import type { FriendRequest, Language, LocalUser } from '../types';
import { SafeAvatar } from './SafeImage';

interface FeedFriendsPanelProps {
  currentUserId: string;
  accounts: LocalUser[];
  friendRequests: FriendRequest[];
  allFriendRequests: FriendRequest[];
  lang: Language;
  t: TranslationDict;
  onOpenProfile: (userId: string) => void;
  onSendFriendRequest: (userId: string) => void;
  onAcceptFriendRequest: (requestId: string) => void;
  onDeclineFriendRequest: (requestId: string) => void;
  onCancelFriendRequest: (requestId: string) => void;
}

export function FeedFriendsPanel({
  currentUserId,
  accounts,
  friendRequests,
  allFriendRequests,
  lang,
  t,
  onOpenProfile,
  onSendFriendRequest,
  onAcceptFriendRequest,
  onDeclineFriendRequest,
  onCancelFriendRequest,
}: FeedFriendsPanelProps) {
  const [dismissedIds, setDismissedIds] = useState<Set<string>>(() => new Set());
  const [expanded, setExpanded] = useState(false);

  const accountById = useMemo(() => {
    const map = new Map<string, LocalUser>();
    for (const acc of accounts) map.set(acc.id, acc);
    return map;
  }, [accounts]);

  const incomingRequests = useMemo(
    () =>
      friendRequests
        .filter((r) => r.to_user_id === currentUserId && r.status === 'pending')
        .map((req) => ({ req, user: accountById.get(req.from_user_id) }))
        .filter((entry): entry is { req: FriendRequest; user: LocalUser } => Boolean(entry.user)),
    [friendRequests, currentUserId, accountById]
  );

  const suggestions = useMemo(
    () =>
      accounts
        .filter((acc) => acc.id !== currentUserId && !dismissedIds.has(acc.id))
        .map((acc) => {
          const rel = getFriendshipRelation(currentUserId, acc.id, friendRequests);
          const mutualCount = getMutualFriendIds(currentUserId, acc.id, allFriendRequests).length;
          return { user: acc, rel, mutualCount };
        })
        .filter(
          (entry) => entry.rel.status === 'none' || entry.rel.status === 'outgoing_pending'
        )
        .sort((a, b) => b.mutualCount - a.mutualCount),
    [accounts, currentUserId, friendRequests, allFriendRequests, dismissedIds]
  );

  if (incomingRequests.length === 0 && suggestions.length === 0) {
    return null;
  }

  const visibleIncoming = expanded ? incomingRequests : incomingRequests.slice(0, 3);
  const visibleSuggestions = expanded ? suggestions : suggestions.slice(0, 6);

  return (
    <section className="cb-feed-friends-card" aria-label={t.feedFriendRequestsTitle}>
      {incomingRequests.length > 0 && (
        <div className="cb-ff-section">
          <div className="cb-ff-header">
            <h2 className="cb-ff-title">
              <Users className="w-4 h-4 text-[#1877F2]" aria-hidden="true" />
              <span>{t.feedFriendRequestsTitle}</span>
              <span className="cb-ff-badge">{incomingRequests.length}</span>
            </h2>
            {incomingRequests.length > 3 && (
              <button
                type="button"
                onClick={() => setExpanded((prev) => !prev)}
                className="cb-ff-link-btn"
              >
                {expanded ? t.showLessSuggestions : t.showMoreSuggestions}
                {expanded ? (
                  <ChevronUp className="w-3.5 h-3.5" aria-hidden="true" />
                ) : (
                  <ChevronDown className="w-3.5 h-3.5" aria-hidden="true" />
                )}
              </button>
            )}
          </div>

          <div className="cb-ff-request-list">
            {visibleIncoming.map(({ req, user }) => {
              const mutualCount = getMutualFriendIds(
                currentUserId,
                user.id,
                allFriendRequests
              ).length;
              return (
                <div key={req.id} className="cb-ff-request-row">
                  <button
                    type="button"
                    onClick={() => onOpenProfile(user.id)}
                    className="cb-ff-avatar-btn"
                    aria-label={user.name}
                  >
                    <SafeAvatar src={user.avatar} name={user.name} className="w-11 h-11" />
                  </button>
                  <div className="cb-ff-req-body">
                    <div className="cb-ff-req-top">
                      <button
                        type="button"
                        onClick={() => onOpenProfile(user.id)}
                        className="cb-ff-name"
                      >
                        {user.name}
                      </button>
                      <span className="cb-ff-time">
                        {formatRelativeTime(req.created_at, lang)}
                      </span>
                    </div>
                    <p className="cb-ff-meta">
                      {mutualCount > 0
                        ? `${mutualCount} ${t.mutualFriendsLabel}`
                        : user.location || user.work || user.mood || t.profileMemberTag}
                    </p>
                    {req.note && <p className="cb-ff-note">“{req.note}”</p>}
                    <div className="cb-ff-actions">
                      <button
                        type="button"
                        onClick={() => onAcceptFriendRequest(req.id)}
                        className="cb-btn-primary-sm"
                      >
                        <Check className="w-3.5 h-3.5" aria-hidden="true" />
                        {t.confirmRequest}
                      </button>
                      <button
                        type="button"
                        onClick={() => onDeclineFriendRequest(req.id)}
                        className="cb-btn-muted-sm"
                      >
                        {t.deleteRequest}
                      </button>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {suggestions.length > 0 && (
        <div
          className={`cb-ff-section ${incomingRequests.length > 0 ? 'cb-ff-section-divider' : ''}`}
        >
          <div className="cb-ff-header">
            <h2 className="cb-ff-title">
              <UserPlus className="w-4 h-4 text-[#1877F2]" aria-hidden="true" />
              <span>{t.feedSuggestionsTitle}</span>
            </h2>
            {suggestions.length > 6 && (
              <button
                type="button"
                onClick={() => setExpanded((prev) => !prev)}
                className="cb-ff-link-btn"
              >
                {expanded ? t.showLessSuggestions : t.showMoreSuggestions}
              </button>
            )}
          </div>

          <div className="cb-ff-suggestions-scroll no-scrollbar">
            {visibleSuggestions.map(({ user, rel, mutualCount }) => (
              <article key={user.id} className="cb-ff-suggestion-card">
                <button
                  type="button"
                  onClick={() =>
                    setDismissedIds((prev) => {
                      const next = new Set(prev);
                      next.add(user.id);
                      return next;
                    })
                  }
                  aria-label={t.dismissSuggestion}
                  title={t.dismissSuggestion}
                  className="cb-ff-dismiss"
                >
                  <X className="w-3.5 h-3.5" aria-hidden="true" />
                </button>
                <button
                  type="button"
                  onClick={() => onOpenProfile(user.id)}
                  className="cb-ff-sug-avatar"
                >
                  <SafeAvatar src={user.avatar} name={user.name} className="w-14 h-14" />
                </button>
                <button
                  type="button"
                  onClick={() => onOpenProfile(user.id)}
                  className="cb-ff-sug-name"
                >
                  {user.name}
                </button>
                <p className="cb-ff-sug-meta">
                  {mutualCount > 0
                    ? `${mutualCount} ${t.mutualFriendsLabel}`
                    : user.location || user.work || t.profileMemberTag}
                </p>
                {rel.status === 'outgoing_pending' && rel.request ? (
                  <button
                    type="button"
                    onClick={() => onCancelFriendRequest(rel.request!.id)}
                    className="cb-btn-muted-sm w-full"
                  >
                    {t.cancelRequest}
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => onSendFriendRequest(user.id)}
                    className="cb-btn-soft-blue-sm w-full"
                  >
                    <UserPlus className="w-3.5 h-3.5" aria-hidden="true" />
                    {t.addFriendShort}
                  </button>
                )}
              </article>
            ))}
          </div>
        </div>
      )}
    </section>
  );
}
