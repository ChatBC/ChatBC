import { useEffect, useRef, useState } from 'react';
import {
  Bookmark,
  Check,
  Loader2,
  MessageCircle,
  Send,
  SmilePlus,
  ThumbsUp,
  Trash2,
  UserPlus,
} from 'lucide-react';
import type { TranslationDict } from '../lib/i18n';
import { formatRelativeTime } from '../lib/media';
import { getTopReactions, POST_REACTION_MAP, POST_REACTIONS } from '../lib/postReactions';
import type {
  CommentItem,
  FriendRequest,
  FriendshipRelation,
  Language,
  PostItem,
  PostReactionType,
  ProfileMeta,
} from '../types';
import { SafeAvatar, SafePostImage } from './SafeImage';

interface PostCardProps {
  post: PostItem;
  currentUserId: string;
  currentProfile: ProfileMeta;
  reactions: Record<string, PostReactionType>;
  comments: CommentItem[];
  deleting: boolean;
  bookmarked?: boolean;
  friendshipStatus?: FriendshipRelation;
  friendshipRequest?: FriendRequest | null;
  showFriendAction?: boolean;
  lang: Language;
  t: TranslationDict;
  onReact: (post: PostItem, reaction: PostReactionType) => void;
  onToggleBookmark?: (postId: string) => void;
  onSendFriendRequest?: (userId: string) => void;
  onAcceptFriendRequest?: (requestId: string) => void;
  onCancelFriendRequest?: (requestId: string) => void;
  onAddComment: (postId: string, content: string) => Promise<boolean>;
  onDeleteComment: (postId: string, commentId: string) => void;
  onDelete: (post: PostItem) => void;
  onOpenImage: (url: string, alt: string) => void;
  onOpenProfile?: (userId: string) => void;
}

export function PostCard({
  post,
  currentUserId,
  currentProfile,
  reactions,
  comments,
  deleting,
  bookmarked = false,
  friendshipStatus = 'none',
  friendshipRequest = null,
  showFriendAction = false,
  lang,
  t,
  onReact,
  onToggleBookmark,
  onSendFriendRequest,
  onAcceptFriendRequest,
  onCancelFriendRequest,
  onAddComment,
  onDeleteComment,
  onDelete,
  onOpenImage,
  onOpenProfile,
}: PostCardProps) {
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [commentsOpen, setCommentsOpen] = useState(false);
  const [commentText, setCommentText] = useState('');
  const [submittingComment, setSubmittingComment] = useState(false);
  const [deletingCommentIds, setDeletingCommentIds] = useState<Set<string>>(() => new Set());
  const [pickerOpen, setPickerOpen] = useState(false);
  const reactionAreaRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!pickerOpen) return;
    const onClickOutside = (e: MouseEvent) => {
      if (reactionAreaRef.current && !reactionAreaRef.current.contains(e.target as Node)) {
        setPickerOpen(false);
      }
    };
    document.addEventListener('mousedown', onClickOutside);
    return () => document.removeEventListener('mousedown', onClickOutside);
  }, [pickerOpen]);

  const isOwner = post.user_id === currentUserId;
  const myReaction = reactions?.[currentUserId];
  const myReactionMeta = myReaction ? POST_REACTION_MAP[myReaction] : null;
  const { total: totalReactions, topTypes } = getTopReactions(reactions);
  const commentCount = comments.length;

  const handleCommentSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = commentText.trim();
    if (!trimmed || submittingComment) return;
    setSubmittingComment(true);
    try {
      const ok = await onAddComment(post.id, trimmed);
      if (ok) {
        setCommentText('');
        setCommentsOpen(true);
      }
    } finally {
      setSubmittingComment(false);
    }
  };

  const handleRemoveComment = async (commentId: string) => {
    setDeletingCommentIds((prev) => new Set(prev).add(commentId));
    try {
      await onDeleteComment(post.id, commentId);
    } finally {
      setDeletingCommentIds((prev) => {
        const next = new Set(prev);
        next.delete(commentId);
        return next;
      });
    }
  };

  return (
    <article className="bg-white dark:bg-slate-900 rounded-2xl border border-[#E4E6EB] dark:border-slate-800 overflow-hidden transition-colors">
      <div className="p-4 flex items-center justify-between gap-3">
        <div className="flex items-center gap-3 min-w-0">
          <button
            type="button"
            onClick={() => onOpenProfile?.(post.user_id)}
            aria-label={`${post.author_name} - ${t.viewProfile}`}
            className="shrink-0 cursor-pointer rounded-full focus:ring-2 focus:ring-[#1877F2]/40"
          >
            <SafeAvatar src={post.author_avatar} name={post.author_name} className="w-10 h-10" />
          </button>
          <div className="min-w-0">
            <div className="cb-post-author-row">
              <button
                type="button"
                onClick={() => onOpenProfile?.(post.user_id)}
                className="text-sm font-bold text-[#050505] dark:text-slate-100 hover:text-[#1877F2] dark:hover:text-blue-400 truncate block text-left transition-colors cursor-pointer"
              >
                {post.author_name}
              </button>
              {showFriendAction && !isOwner && friendshipStatus === 'none' && onSendFriendRequest && (
                <button
                  type="button"
                  onClick={() => onSendFriendRequest(post.user_id)}
                  className="cb-post-friend-pill"
                >
                  <UserPlus className="w-3 h-3" aria-hidden="true" />
                  {t.addFriendShort}
                </button>
              )}
              {showFriendAction &&
                !isOwner &&
                friendshipStatus === 'incoming_pending' &&
                friendshipRequest &&
                onAcceptFriendRequest && (
                  <button
                    type="button"
                    onClick={() => onAcceptFriendRequest(friendshipRequest.id)}
                    className="cb-post-friend-pill cb-post-friend-pill-accept"
                  >
                    <Check className="w-3 h-3" aria-hidden="true" />
                    {t.confirmRequest}
                  </button>
                )}
              {showFriendAction &&
                !isOwner &&
                friendshipStatus === 'outgoing_pending' &&
                friendshipRequest &&
                onCancelFriendRequest && (
                  <button
                    type="button"
                    onClick={() => onCancelFriendRequest(friendshipRequest.id)}
                    className="cb-post-friend-pill cb-post-friend-pill-muted"
                  >
                    {t.requestSent}
                  </button>
                )}
            </div>
            <p className="text-xs text-[#65676B] dark:text-slate-400 flex items-center gap-1.5 tabular-nums">
              <span>{formatRelativeTime(post.created_at, lang)}</span>
              {post.image_url && (
                <>
                  <span aria-hidden="true">·</span>
                  <span>{t.photoTag}</span>
                </>
              )}
            </p>
          </div>
        </div>

        {isOwner && !confirmDelete && (
          <button
            type="button"
            disabled={deleting}
            onClick={() => setConfirmDelete(true)}
            aria-label={t.deletePostAria}
            className="min-w-[40px] min-h-[40px] rounded-full flex items-center justify-center text-[#65676B] dark:text-slate-400 hover:text-[#DC2626] dark:hover:text-red-400 hover:bg-[#FEF2F2] dark:hover:bg-red-950/50 transition-colors cursor-pointer shrink-0 disabled:opacity-50"
          >
            {deleting ? (
              <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
            ) : (
              <Trash2 className="w-4 h-4" aria-hidden="true" />
            )}
          </button>
        )}
      </div>

      {confirmDelete && isOwner && (
        <div className="mx-4 mb-3 px-3.5 py-2.5 rounded-xl bg-[#FEF2F2] dark:bg-red-950/40 border border-[#FECACA] dark:border-red-900 flex flex-wrap items-center justify-between gap-2">
          <p className="text-xs text-[#991B1B] dark:text-red-300 font-medium">
            {post.image_url ? t.deletePostWithPhotoWarn : t.deletePostWarn}
          </p>
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => setConfirmDelete(false)}
              className="min-h-[36px] px-3 py-1 bg-white dark:bg-slate-800 border border-[#E4E6EB] dark:border-slate-700 text-[#050505] dark:text-slate-100 rounded-lg text-xs font-semibold cursor-pointer whitespace-nowrap"
            >
              {t.cancel}
            </button>
            <button
              type="button"
              disabled={deleting}
              onClick={() => {
                setConfirmDelete(false);
                onDelete(post);
              }}
              className="min-h-[36px] px-3 py-1 bg-[#DC2626] hover:bg-[#B91C1C] text-white rounded-lg text-xs font-semibold cursor-pointer whitespace-nowrap disabled:opacity-60"
            >
              {t.confirmDelete}
            </button>
          </div>
        </div>
      )}

      {post.content && (
        <p className="px-4 pb-3 text-[15px] leading-relaxed text-[#050505] dark:text-slate-100 whitespace-pre-wrap break-words">
          {post.content}
        </p>
      )}

      {post.image_url && (
        <div className="border-y border-[#E4E6EB] dark:border-slate-800">
          <SafePostImage
            src={post.image_url}
            alt={post.content ? `${post.author_name} - ${t.postPhotoAlt}` : t.postPhotoAlt}
            errorLabel={t.photoLoadFailed}
            className="max-h-[480px]"
            onClick={() =>
              onOpenImage(post.image_url!, post.content || `${post.author_name} - ${t.postPhotoAlt}`)
            }
          />
        </div>
      )}

      {/* Reaction summary strip */}
      {(totalReactions > 0 || commentCount > 0) && (
        <div className="px-4 pt-2.5 pb-1 flex items-center justify-between gap-2 text-xs text-[#65676B] dark:text-slate-400 tabular-nums">
          <div className="flex items-center gap-1.5 min-w-0">
            {totalReactions > 0 && (
              <>
                <span className="flex items-center -space-x-1">
                  {topTypes.map((type) => (
                    <span
                      key={type}
                      className="w-5 h-5 rounded-full bg-white dark:bg-slate-900 border border-[#E4E6EB] dark:border-slate-700 text-[11px] leading-none flex items-center justify-center shadow-xs"
                    >
                      {POST_REACTION_MAP[type].emoji}
                    </span>
                  ))}
                </span>
                <span className="font-medium text-[#050505] dark:text-slate-200">
                  {totalReactions}
                </span>
              </>
            )}
          </div>
          {commentCount > 0 && (
            <button
              type="button"
              onClick={() => setCommentsOpen((prev) => !prev)}
              className="hover:underline cursor-pointer"
            >
              {commentCount} {t.comment}
            </button>
          )}
        </div>
      )}

      <div className="px-2 py-1.5 flex items-center justify-between gap-2">
        <div className="flex items-center gap-1">
          <div
            ref={reactionAreaRef}
            className="relative flex items-center"
            onMouseEnter={() => setPickerOpen(true)}
            onMouseLeave={() => setPickerOpen(false)}
          >
            {pickerOpen && (
              <div
                role="toolbar"
                aria-label={t.chooseReactionAria}
                className="absolute bottom-full left-0 mb-1.5 z-20 flex items-center gap-0.5 bg-white dark:bg-slate-800 border border-[#E4E6EB] dark:border-slate-700 rounded-full px-1.5 py-1 shadow-lg animate-modal-in"
              >
                {POST_REACTIONS.map((item) => {
                  const active = myReaction === item.type;
                  return (
                    <button
                      key={item.type}
                      type="button"
                      title={lang === 'bn' ? item.labelBn : item.labelEn}
                      aria-label={lang === 'bn' ? item.labelBn : item.labelEn}
                      onClick={() => {
                        onReact(post, item.type);
                        setPickerOpen(false);
                      }}
                      className={`w-9 h-9 rounded-full text-xl flex items-center justify-center transition-transform hover:scale-125 active:scale-95 cursor-pointer ${
                        active ? item.bgClass : ''
                      }`}
                    >
                      {item.emoji}
                    </button>
                  );
                })}
              </div>
            )}

            <button
              type="button"
              onClick={() => onReact(post, myReaction ?? 'like')}
              aria-pressed={Boolean(myReaction)}
              className={`min-h-[42px] px-3 py-2 rounded-l-xl text-xs font-semibold flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap ${
                myReactionMeta
                  ? `${myReactionMeta.colorClass} ${myReactionMeta.bgClass}`
                  : 'text-[#65676B] dark:text-slate-400 hover:bg-[#F0F2F5] dark:hover:bg-slate-800 hover:text-[#050505] dark:hover:text-slate-100'
              }`}
            >
              {myReactionMeta ? (
                <span className="text-sm leading-none">{myReactionMeta.emoji}</span>
              ) : (
                <ThumbsUp className="w-4 h-4" aria-hidden="true" />
              )}
              <span>
                {myReactionMeta
                  ? lang === 'bn'
                    ? myReactionMeta.labelBn
                    : myReactionMeta.labelEn
                  : t.like}
              </span>
            </button>

            <button
              type="button"
              onClick={() => setPickerOpen((prev) => !prev)}
              aria-label={t.chooseReactionAria}
              aria-expanded={pickerOpen}
              className={`min-h-[42px] px-1.5 rounded-r-xl flex items-center justify-center transition-colors cursor-pointer ${
                myReactionMeta
                  ? `${myReactionMeta.colorClass} ${myReactionMeta.bgClass} opacity-85 hover:opacity-100`
                  : 'text-[#65676B] dark:text-slate-400 hover:bg-[#F0F2F5] dark:hover:bg-slate-800 hover:text-[#050505] dark:hover:text-slate-100'
              }`}
            >
              <SmilePlus className="w-3.5 h-3.5" aria-hidden="true" />
            </button>
          </div>

          <button
            type="button"
            onClick={() => setCommentsOpen((prev) => !prev)}
            aria-expanded={commentsOpen}
            className={`min-h-[42px] px-3.5 py-2 rounded-xl text-xs font-semibold flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap ${
              commentsOpen
                ? 'text-[#1877F2] dark:text-blue-400 bg-[#E7F3FF] dark:bg-blue-950/40'
                : 'text-[#65676B] dark:text-slate-400 hover:bg-[#F0F2F5] dark:hover:bg-slate-800 hover:text-[#050505] dark:hover:text-slate-100'
            }`}
          >
            <MessageCircle className="w-4 h-4" aria-hidden="true" />
            <span>{t.comment}</span>
          </button>
        </div>

        <div className="flex items-center gap-1 pr-1">
          {isOwner && (
            <span className="pr-1 text-[11px] text-[#65676B] dark:text-slate-500 hidden sm:inline">
              {t.yourPost}
            </span>
          )}
          {onToggleBookmark && (
            <button
              type="button"
              onClick={() => onToggleBookmark(post.id)}
              aria-pressed={bookmarked}
              aria-label={bookmarked ? t.savedPost : t.savePost}
              title={bookmarked ? t.savedPost : t.savePost}
              className={`cb-bookmark-btn ${bookmarked ? 'cb-bookmark-btn-active' : ''}`}
            >
              <Bookmark
                className="w-4 h-4"
                fill={bookmarked ? 'currentColor' : 'none'}
                aria-hidden="true"
              />
              <span className="hidden sm:inline">{bookmarked ? t.savedPost : t.savePost}</span>
            </button>
          )}
        </div>
      </div>

      {commentsOpen && (
        <div className="border-t border-[#E4E6EB] dark:border-slate-800 bg-[#F8FAFC] dark:bg-slate-950/50 px-4 py-3 space-y-3">
          {comments.length === 0 ? (
            <p className="text-xs text-[#65676B] dark:text-slate-400 py-1">{t.noCommentsYet}</p>
          ) : (
            <div className="space-y-2.5 max-h-72 overflow-y-auto pr-0.5">
              {comments.map((comment) => {
                const isCommentOwner = comment.user_id === currentUserId;
                const isDeletingComment = deletingCommentIds.has(comment.id);
                return (
                  <div key={comment.id} className="flex items-start gap-2.5">
                    <button
                      type="button"
                      onClick={() => onOpenProfile?.(comment.user_id)}
                      className="shrink-0 cursor-pointer rounded-full mt-0.5"
                    >
                      <SafeAvatar
                        src={comment.author_avatar}
                        name={comment.author_name}
                        className="w-8 h-8"
                      />
                    </button>
                    <div className="min-w-0 flex-1">
                      <div className="inline-block max-w-full rounded-2xl bg-white dark:bg-slate-800 border border-[#E4E6EB] dark:border-slate-700 px-3 py-2">
                        <button
                          type="button"
                          onClick={() => onOpenProfile?.(comment.user_id)}
                          className="text-xs font-bold text-[#050505] dark:text-slate-100 hover:text-[#1877F2] dark:hover:text-blue-400 transition-colors cursor-pointer text-left"
                        >
                          {comment.author_name}
                        </button>
                        <p className="text-[13px] text-[#050505] dark:text-slate-200 leading-relaxed whitespace-pre-wrap break-words mt-0.5">
                          {comment.content}
                        </p>
                      </div>
                      <div className="flex items-center gap-2.5 px-2 mt-1 text-[11px] text-[#65676B] dark:text-slate-400 tabular-nums">
                        <span>{formatRelativeTime(comment.created_at, lang)}</span>
                        {isCommentOwner && (
                          <button
                            type="button"
                            disabled={isDeletingComment}
                            onClick={() => handleRemoveComment(comment.id)}
                            className="hover:text-[#DC2626] dark:hover:text-red-400 font-semibold cursor-pointer disabled:opacity-50"
                          >
                            {isDeletingComment ? t.deleting : t.delete}
                          </button>
                        )}
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}

          <form onSubmit={handleCommentSubmit} className="flex items-center gap-2 pt-1">
            <SafeAvatar
              src={currentProfile.avatar}
              name={currentProfile.name}
              className="w-8 h-8"
            />
            <input
              type="text"
              value={commentText}
              onChange={(e) => setCommentText(e.target.value)}
              placeholder={t.commentPlaceholder}
              maxLength={1000}
              disabled={submittingComment}
              className="flex-1 min-w-0 min-h-[40px] px-3.5 bg-white dark:bg-slate-800 border border-[#D0D3D8] dark:border-slate-700 rounded-full text-xs sm:text-sm text-[#050505] dark:text-slate-100 placeholder:text-[#65676B] dark:placeholder:text-slate-400 focus:border-[#1877F2] transition-colors"
            />
            <button
              type="submit"
              disabled={!commentText.trim() || submittingComment}
              aria-label={t.sendCommentAria}
              className="min-w-[40px] min-h-[40px] rounded-full bg-[#1877F2] hover:bg-[#166FE5] disabled:opacity-40 text-white flex items-center justify-center transition-colors cursor-pointer shrink-0"
            >
              {submittingComment ? (
                <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
              ) : (
                <Send className="w-4 h-4" aria-hidden="true" />
              )}
            </button>
          </form>
        </div>
      )}
    </article>
  );
}
