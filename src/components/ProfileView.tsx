import { useMemo, useState } from 'react';
import {
  ArrowLeft,
  Bookmark,
  Briefcase,
  Calendar,
  Camera,
  Check,
  ImagePlus,
  LogOut,
  MapPin,
  MessageCircle,
  Pencil,
  PenSquare,
  Search,
  ShieldCheck,
  Sparkles,
  UserMinus,
  UserPlus,
  Users,
} from 'lucide-react';
import type { TranslationDict } from '../lib/i18n';
import { getFriendIdsForUser, getMutualFriendIds } from '../lib/localStore';
import { formatJoinDate } from '../lib/media';
import { STORY_BG_STYLES } from '../lib/storyStyles';
import type {
  CommentItem,
  FriendRequest,
  FriendshipRelation,
  Language,
  LocalUser,
  PostItem,
  PostReactionType,
  ProfileMeta,
  ProfileTab,
} from '../types';
import { PostCard } from './PostCard';
import { SafeAvatar } from './SafeImage';

type FriendsSubFilter = 'all' | 'incoming' | 'sent';

interface ProfileViewProps {
  currentUserId: string;
  currentProfile: ProfileMeta;
  viewingUserId: string;
  joinedAt: string;
  friendsCount: number;
  profile: ProfileMeta;
  posts: PostItem[];
  savedPosts: PostItem[];
  bookmarkedIds: Set<string>;
  accounts: LocalUser[];
  friendRequests: FriendRequest[];
  allFriendRequests: FriendRequest[];
  reactionsMap: Record<string, Record<string, PostReactionType>>;
  commentsMap: Record<string, CommentItem[]>;
  deletingIds: Set<string>;
  friendshipStatus?: FriendshipRelation;
  friendshipRequest?: FriendRequest | null;
  lang: Language;
  t: TranslationDict;
  onBack?: () => void;
  onEditProfile: () => void;
  onOpenAvatarPicker: () => void;
  onOpenCoverPicker: () => void;
  onOpenCreatePost: () => void;
  onPickPostImage: () => void;
  onLogout: () => void;
  onMessageUser?: (userId: string) => void;
  onSendFriendRequest?: (userId: string) => void;
  onAcceptFriendRequest?: (requestId: string) => void;
  onDeclineFriendRequest?: (requestId: string) => void;
  onCancelFriendRequest?: (requestId: string) => void;
  onUnfriend?: (userId: string) => void;
  onReactPost: (post: PostItem, reaction: PostReactionType) => void;
  onToggleBookmark: (postId: string) => void;
  onAddComment: (postId: string, content: string) => Promise<boolean>;
  onDeleteComment: (postId: string, commentId: string) => void;
  onDeletePost: (post: PostItem) => void;
  onOpenImage: (url: string, alt: string) => void;
  onOpenProfile?: (userId: string) => void;
  onOpenAdminPanel?: () => void;
}

export function ProfileView({
  currentUserId,
  currentProfile,
  viewingUserId,
  joinedAt,
  friendsCount,
  profile,
  posts,
  savedPosts,
  bookmarkedIds,
  accounts,
  friendRequests,
  allFriendRequests,
  reactionsMap,
  commentsMap,
  deletingIds,
  friendshipStatus = 'none',
  friendshipRequest = null,
  lang,
  t,
  onBack,
  onEditProfile,
  onOpenAvatarPicker,
  onOpenCoverPicker,
  onOpenCreatePost,
  onPickPostImage,
  onLogout,
  onMessageUser,
  onSendFriendRequest,
  onAcceptFriendRequest,
  onDeclineFriendRequest,
  onCancelFriendRequest,
  onUnfriend,
  onReactPost,
  onToggleBookmark,
  onAddComment,
  onDeleteComment,
  onDeletePost,
  onOpenImage,
  onOpenProfile,
  onOpenAdminPanel,
}: ProfileViewProps) {
  const isOwnProfile = viewingUserId === currentUserId;
  const [activeTab, setActiveTab] = useState<ProfileTab>('posts');
  const [friendsSubFilter, setFriendsSubFilter] = useState<FriendsSubFilter>('all');
  const [friendSearch, setFriendSearch] = useState('');

  // Reset Saved tab safely when switching from own profile to another user's profile
  const effectiveTab: ProfileTab =
    !isOwnProfile && activeTab === 'saved' ? 'posts' : activeTab;

  const mediaCount = posts.filter((p) => Boolean(p.image_url)).length;
  const hasAboutDetails = Boolean(profile.work || profile.location || profile.mood);
  const coverStyle = STORY_BG_STYLES[profile.cover_style ?? 'royal'] ?? STORY_BG_STYLES.royal;

  const accountById = useMemo(() => {
    const map = new Map<string, LocalUser>();
    for (const acc of accounts) map.set(acc.id, acc);
    return map;
  }, [accounts]);

  const profileFriendUsers = useMemo(() => {
    const ids = getFriendIdsForUser(viewingUserId, allFriendRequests);
    return ids
      .map((id) => accountById.get(id))
      .filter((u): u is LocalUser => Boolean(u));
  }, [viewingUserId, allFriendRequests, accountById]);

  const incomingRequests = useMemo(
    () =>
      isOwnProfile
        ? friendRequests
            .filter((r) => r.to_user_id === currentUserId && r.status === 'pending')
            .map((req) => ({ req, user: accountById.get(req.from_user_id) }))
            .filter((e): e is { req: FriendRequest; user: LocalUser } => Boolean(e.user))
        : [],
    [isOwnProfile, friendRequests, currentUserId, accountById]
  );

  const sentRequests = useMemo(
    () =>
      isOwnProfile
        ? friendRequests
            .filter((r) => r.from_user_id === currentUserId && r.status === 'pending')
            .map((req) => ({ req, user: accountById.get(req.to_user_id) }))
            .filter((e): e is { req: FriendRequest; user: LocalUser } => Boolean(e.user))
        : [],
    [isOwnProfile, friendRequests, currentUserId, accountById]
  );

  const q = friendSearch.trim().toLowerCase();
  const matchesQuery = (u: LocalUser) => {
    if (!q) return true;
    return (
      u.name.toLowerCase().includes(q) ||
      (u.work ?? '').toLowerCase().includes(q) ||
      (u.location ?? '').toLowerCase().includes(q) ||
      (u.mood ?? '').toLowerCase().includes(q)
    );
  };

  const filteredFriends = profileFriendUsers.filter(matchesQuery);
  const filteredIncoming = incomingRequests.filter((e) => matchesQuery(e.user));
  const filteredSent = sentRequests.filter((e) => matchesQuery(e.user));

  return (
    <div className="space-y-4">
      {!isOwnProfile && onBack && (
        <button
          type="button"
          onClick={onBack}
          className="inline-flex min-h-[38px] items-center gap-1.5 px-3 rounded-xl bg-white dark:bg-slate-900 border border-[#E4E6EB] dark:border-slate-800 text-xs font-semibold text-[#050505] dark:text-slate-100 hover:bg-[#F0F2F5] dark:hover:bg-slate-800 transition-colors cursor-pointer"
        >
          <ArrowLeft className="w-4 h-4" aria-hidden="true" />
          {t.backToFeed}
        </button>
      )}

      {/* Main Profile Header Card with Cover Banner */}
      <section className="cb-profile-hero-card">
        <div
          className={`cb-profile-cover ${isOwnProfile || profile.cover_url ? 'cb-profile-cover-clickable' : ''}`}
          style={{ background: coverStyle.gradient }}
          onClick={() => {
            if (isOwnProfile) {
              onOpenCoverPicker();
            } else if (profile.cover_url) {
              onOpenImage(profile.cover_url, `${profile.name} · ${t.coverPhotoAlt}`);
            }
          }}
        >
          {profile.cover_url && (
            <img
              src={profile.cover_url}
              alt={`${profile.name} · ${t.coverPhotoAlt}`}
              referrerPolicy="no-referrer"
              className="cb-profile-cover-img"
            />
          )}
          {isOwnProfile && (
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                onOpenCoverPicker();
              }}
              className="cb-cover-quick-btn"
              aria-label={t.coverPhotoTitle}
              title={t.coverPhotoTitle}
            >
              <Camera className="w-3.5 h-3.5" aria-hidden="true" />
              <span>{t.updateCoverPhoto}</span>
            </button>
          )}
        </div>

        <div className="cb-profile-hero-body">
          <div className="flex items-start gap-4 cb-profile-avatar-lift">
            {isOwnProfile ? (
              <button
                type="button"
                onClick={onOpenAvatarPicker}
                aria-label={t.updateProfilePic}
                title={t.updateProfilePic}
                className="relative shrink-0 group cursor-pointer rounded-full focus:ring-2 focus:ring-[#1877F2]/40"
              >
                <SafeAvatar
                  src={profile.avatar}
                  name={profile.name}
                  className="w-20 h-20 border-2 border-[#E4E6EB] dark:border-slate-700 ring-2 ring-white dark:ring-slate-900 transition-opacity group-hover:opacity-90"
                />
                <span className="absolute -bottom-0.5 -right-0.5 w-7 h-7 rounded-full bg-[#1877F2] hover:bg-[#166FE5] text-white flex items-center justify-center ring-2 ring-white dark:ring-slate-900 shadow-sm transition-transform group-hover:scale-105">
                  <Camera className="w-3.5 h-3.5" aria-hidden="true" />
                </span>
              </button>
            ) : (
              <button
                type="button"
                onClick={() => onOpenImage(profile.avatar, profile.name)}
                className="shrink-0 cursor-pointer rounded-full focus:ring-2 focus:ring-[#1877F2]/40"
              >
                <SafeAvatar
                  src={profile.avatar}
                  name={profile.name}
                  className="w-20 h-20 border-2 border-[#E4E6EB] dark:border-slate-700 ring-2 ring-white dark:ring-slate-900"
                />
              </button>
            )}
            <div className="min-w-0 flex-1 space-y-1 pt-8">
              <div className="cb-profile-name-row">
                <h1 className="text-lg sm:text-xl font-bold text-[#050505] dark:text-slate-100 truncate">
                  {profile.name}
                </h1>
                {(profile.role === 'admin' || profile.isPermanentAdmin) && (
                  <span className="cb-admin-name-badge">
                    <ShieldCheck size={12} aria-hidden="true" />
                    {t.adminBadge}
                  </span>
                )}
              </div>
              <p className="text-xs font-medium text-[#65676B] dark:text-slate-400 truncate">
                {profile.mood || t.profileMemberTag}
              </p>
            </div>
          </div>

          {profile.bio && (
            <p className="text-sm text-[#050505] dark:text-slate-200 leading-relaxed break-words">
              {profile.bio}
            </p>
          )}

          <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-[#65676B] dark:text-slate-400 pt-2 border-t border-[#E4E6EB] dark:border-slate-800 tabular-nums">
            <button
              type="button"
              onClick={() => setActiveTab('posts')}
              className="hover:underline cursor-pointer"
            >
              <strong className="text-[#050505] dark:text-slate-100 font-semibold">
                {posts.length}
              </strong>{' '}
              {t.postsUnit}
            </button>
            <span aria-hidden="true">·</span>
            <span>
              <strong className="text-[#050505] dark:text-slate-100 font-semibold">
                {mediaCount}
              </strong>{' '}
              {t.photosUnit}
            </span>
            <span aria-hidden="true">·</span>
            <button
              type="button"
              onClick={() => setActiveTab('friends')}
              className="hover:underline cursor-pointer"
            >
              <strong className="text-[#050505] dark:text-slate-100 font-semibold">
                {friendsCount}
              </strong>{' '}
              {t.friendsUnit}
            </button>
            {isOwnProfile && (
              <>
                <span aria-hidden="true">·</span>
                <button
                  type="button"
                  onClick={() => setActiveTab('saved')}
                  className="hover:underline cursor-pointer"
                >
                  <strong className="text-[#050505] dark:text-slate-100 font-semibold">
                    {savedPosts.length}
                  </strong>{' '}
                  {t.savedUnit}
                </button>
              </>
            )}
          </div>

          {isOwnProfile ? (
            <div className="flex flex-wrap gap-2.5">
              <button
                type="button"
                onClick={onOpenCreatePost}
                className="flex-1 min-h-[44px] px-4 py-2 bg-[#1877F2] hover:bg-[#166FE5] text-white rounded-xl text-xs font-semibold flex items-center justify-center gap-2 transition-colors cursor-pointer whitespace-nowrap"
              >
                <PenSquare className="w-4 h-4" aria-hidden="true" />
                {t.navNewPost}
              </button>
              <button
                type="button"
                onClick={onEditProfile}
                className="flex-1 min-h-[44px] px-4 py-2 bg-[#F0F2F5] dark:bg-slate-800 hover:bg-[#E4E6EB] dark:hover:bg-slate-700 text-[#050505] dark:text-slate-100 rounded-xl text-xs font-semibold flex items-center justify-center gap-2 transition-colors cursor-pointer whitespace-nowrap"
              >
                <Pencil className="w-4 h-4" aria-hidden="true" />
                {t.editProfile}
              </button>
              {onOpenAdminPanel && (
                <button
                  type="button"
                  onClick={onOpenAdminPanel}
                  className="cb-admin-entry-btn"
                >
                  <ShieldCheck className="w-4 h-4" aria-hidden="true" />
                  {t.navAdmin}
                </button>
              )}
              <button
                type="button"
                onClick={onLogout}
                className="min-h-[44px] px-4 py-2 bg-[#FEF2F2] dark:bg-red-950/40 hover:bg-[#FEE2E2] dark:hover:bg-red-950/60 text-[#DC2626] dark:text-red-400 rounded-xl text-xs font-semibold flex items-center justify-center gap-2 transition-colors cursor-pointer whitespace-nowrap"
              >
                <LogOut className="w-4 h-4" aria-hidden="true" />
                {t.navLogout}
              </button>
            </div>
          ) : (
            <div className="flex flex-wrap gap-2.5">
              <button
                type="button"
                onClick={() => onMessageUser?.(viewingUserId)}
                className="flex-1 min-h-[44px] px-4 py-2 bg-[#1877F2] hover:bg-[#166FE5] text-white rounded-xl text-xs font-semibold flex items-center justify-center gap-2 transition-colors cursor-pointer whitespace-nowrap"
              >
                <MessageCircle className="w-4 h-4" aria-hidden="true" />
                {t.messageNow}
              </button>

              {friendshipStatus === 'none' && (
                <button
                  type="button"
                  onClick={() => onSendFriendRequest?.(viewingUserId)}
                  className="flex-1 min-h-[44px] px-4 py-2 bg-[#E7F3FF] dark:bg-blue-950/50 hover:bg-[#DBEAFE] dark:hover:bg-blue-950/70 text-[#1877F2] dark:text-blue-400 rounded-xl text-xs font-semibold flex items-center justify-center gap-2 transition-colors cursor-pointer whitespace-nowrap"
                >
                  <UserPlus className="w-4 h-4" aria-hidden="true" />
                  {t.addFriend}
                </button>
              )}

              {friendshipStatus === 'outgoing_pending' && friendshipRequest && (
                <button
                  type="button"
                  onClick={() => onCancelFriendRequest?.(friendshipRequest.id)}
                  className="flex-1 min-h-[44px] px-4 py-2 bg-[#F0F2F5] dark:bg-slate-800 hover:bg-[#FEF2F2] dark:hover:bg-red-950/40 text-[#050505] dark:text-slate-100 hover:text-[#DC2626] dark:hover:text-red-400 rounded-xl text-xs font-semibold flex items-center justify-center gap-2 transition-colors cursor-pointer whitespace-nowrap"
                >
                  {t.requestSent} · {t.cancelRequest}
                </button>
              )}

              {friendshipStatus === 'incoming_pending' && friendshipRequest && (
                <>
                  <button
                    type="button"
                    onClick={() => onAcceptFriendRequest?.(friendshipRequest.id)}
                    className="flex-1 min-h-[44px] px-4 py-2 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl text-xs font-semibold flex items-center justify-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap"
                  >
                    <Check className="w-4 h-4" aria-hidden="true" />
                    {t.confirmRequest}
                  </button>
                  <button
                    type="button"
                    onClick={() => onDeclineFriendRequest?.(friendshipRequest.id)}
                    className="min-h-[44px] px-4 py-2 bg-[#F0F2F5] dark:bg-slate-800 hover:bg-[#E4E6EB] dark:hover:bg-slate-700 text-[#050505] dark:text-slate-100 rounded-xl text-xs font-semibold cursor-pointer whitespace-nowrap"
                  >
                    {t.deleteRequest}
                  </button>
                </>
              )}

              {friendshipStatus === 'friends' && (
                <button
                  type="button"
                  onClick={() => onUnfriend?.(viewingUserId)}
                  className="flex-1 min-h-[44px] px-4 py-2 bg-[#F0F2F5] dark:bg-slate-800 hover:bg-[#FEF2F2] dark:hover:bg-red-950/40 text-[#050505] dark:text-slate-100 hover:text-[#DC2626] dark:hover:text-red-400 rounded-xl text-xs font-semibold flex items-center justify-center gap-2 transition-colors cursor-pointer whitespace-nowrap"
                >
                  <UserMinus className="w-4 h-4" aria-hidden="true" />
                  {t.friendsBadge} · {t.unfriend}
                </button>
              )}
            </div>
          )}

          {/* Profile Segmented Tabs */}
          <div className="cb-profile-tabs no-scrollbar" role="tablist">
            <button
              type="button"
              role="tab"
              aria-selected={effectiveTab === 'posts'}
              onClick={() => setActiveTab('posts')}
              className={`cb-profile-tab ${effectiveTab === 'posts' ? 'cb-profile-tab-active' : ''}`}
            >
              {t.profileTabPosts}
              <span className="cb-tab-count">{posts.length}</span>
            </button>

            {isOwnProfile && (
              <button
                type="button"
                role="tab"
                aria-selected={effectiveTab === 'saved'}
                onClick={() => setActiveTab('saved')}
                className={`cb-profile-tab ${effectiveTab === 'saved' ? 'cb-profile-tab-active' : ''}`}
              >
                <Bookmark className="w-3.5 h-3.5" aria-hidden="true" />
                {t.profileTabSaved}
                <span className="cb-tab-count">{savedPosts.length}</span>
              </button>
            )}

            <button
              type="button"
              role="tab"
              aria-selected={effectiveTab === 'friends'}
              onClick={() => setActiveTab('friends')}
              className={`cb-profile-tab ${effectiveTab === 'friends' ? 'cb-profile-tab-active' : ''}`}
            >
              <Users className="w-3.5 h-3.5" aria-hidden="true" />
              {t.profileTabFriends}
              <span className="cb-tab-count">
                {friendsCount + incomingRequests.length}
              </span>
              {incomingRequests.length > 0 && isOwnProfile && (
                <span className="cb-tab-dot" aria-hidden="true" />
              )}
            </button>

            <button
              type="button"
              role="tab"
              aria-selected={effectiveTab === 'about'}
              onClick={() => setActiveTab('about')}
              className={`cb-profile-tab ${effectiveTab === 'about' ? 'cb-profile-tab-active' : ''}`}
            >
              {t.profileTabAbout}
            </button>
          </div>
        </div>
      </section>

      {/* Tab: POSTS */}
      {effectiveTab === 'posts' && (
        <div className="space-y-4">
          {isOwnProfile && (
            <section className="bg-white dark:bg-slate-900 rounded-2xl border border-[#E4E6EB] dark:border-slate-800 p-3.5 sm:p-4 flex items-center gap-3 transition-colors">
              <SafeAvatar src={profile.avatar} name={profile.name} className="w-10 h-10" />
              <button
                type="button"
                onClick={onOpenCreatePost}
                className="flex-1 min-h-[44px] px-4 bg-[#F0F2F5] dark:bg-slate-800 hover:bg-[#E4E6EB] dark:hover:bg-slate-700 rounded-full text-left text-sm text-[#65676B] dark:text-slate-400 truncate transition-colors cursor-pointer"
              >
                {t.whatsOnMind}
              </button>
              <button
                type="button"
                onClick={onPickPostImage}
                aria-label={t.uploadImage}
                className="min-w-[44px] min-h-[44px] rounded-full bg-[#F0FDF4] dark:bg-emerald-950/50 hover:bg-[#DCFCE7] dark:hover:bg-emerald-950/70 text-[#16A34A] dark:text-emerald-400 flex items-center justify-center transition-colors cursor-pointer shrink-0"
              >
                <ImagePlus className="w-5 h-5" aria-hidden="true" />
              </button>
            </section>
          )}

          <section className="space-y-3">
            <h2 className="text-sm font-bold text-[#050505] dark:text-slate-100 px-1">
              {isOwnProfile ? t.myPostsHeading : `${profile.name} · ${t.userPostsHeading}`}
            </h2>
            {posts.length === 0 ? (
              <div className="bg-white dark:bg-slate-900 rounded-2xl border border-[#E4E6EB] dark:border-slate-800 py-12 px-4 text-center">
                <p className="text-sm font-semibold text-[#050505] dark:text-slate-100">
                  {isOwnProfile ? t.profileNoPostsTitle : t.userNoPostsTitle}
                </p>
                <p className="text-xs text-[#65676B] dark:text-slate-400 mt-1">
                  {isOwnProfile ? t.profileNoPostsSub : t.userNoPostsSub}
                </p>
              </div>
            ) : (
              posts.map((post) => (
                <PostCard
                  key={post.id}
                  post={post}
                  currentUserId={currentUserId}
                  currentProfile={currentProfile}
                  reactions={reactionsMap[post.id] ?? {}}
                  comments={commentsMap[post.id] ?? []}
                  deleting={deletingIds.has(post.id)}
                  bookmarked={bookmarkedIds.has(post.id)}
                  lang={lang}
                  t={t}
                  onReact={onReactPost}
                  onToggleBookmark={onToggleBookmark}
                  onAddComment={onAddComment}
                  onDeleteComment={onDeleteComment}
                  onDelete={onDeletePost}
                  onOpenImage={onOpenImage}
                  onOpenProfile={onOpenProfile}
                />
              ))
            )}
          </section>
        </div>
      )}

      {/* Tab: SAVED / BOOKMARKS (Own profile only) */}
      {effectiveTab === 'saved' && isOwnProfile && (
        <section className="space-y-3">
          <h2 className="text-sm font-bold text-[#050505] dark:text-slate-100 px-1 flex items-center gap-2">
            <Bookmark className="w-4 h-4 text-[#1877F2]" aria-hidden="true" />
            <span>{t.savedPosts} ({savedPosts.length})</span>
          </h2>
          {savedPosts.length === 0 ? (
            <div className="bg-white dark:bg-slate-900 rounded-2xl border border-[#E4E6EB] dark:border-slate-800 py-12 px-5 text-center space-y-2">
              <Bookmark className="w-8 h-8 text-[#1877F2] mx-auto opacity-80" aria-hidden="true" />
              <p className="text-sm font-semibold text-[#050505] dark:text-slate-100">
                {t.noSavedPostsTitle}
              </p>
              <p className="text-xs text-[#65676B] dark:text-slate-400">
                {t.noSavedPostsSub}
              </p>
              {onBack && (
                <button
                  type="button"
                  onClick={onBack}
                  className="cb-btn-primary-sm"
                >
                  {t.browseFeedBtn}
                </button>
              )}
            </div>
          ) : (
            savedPosts.map((post) => (
              <PostCard
                key={post.id}
                post={post}
                currentUserId={currentUserId}
                currentProfile={currentProfile}
                reactions={reactionsMap[post.id] ?? {}}
                comments={commentsMap[post.id] ?? []}
                deleting={deletingIds.has(post.id)}
                bookmarked={true}
                lang={lang}
                t={t}
                onReact={onReactPost}
                onToggleBookmark={onToggleBookmark}
                onAddComment={onAddComment}
                onDeleteComment={onDeleteComment}
                onDelete={onDeletePost}
                onOpenImage={onOpenImage}
                onOpenProfile={onOpenProfile}
              />
            ))
          )}
        </section>
      )}

      {/* Tab: ADVANCED FRIENDS */}
      {effectiveTab === 'friends' && (
        <section className="cb-friends-panel">
          <div className="cb-friends-toolbar">
            <div className="cb-search-wrap">
              <Search className="w-4 h-4 cb-search-icon" aria-hidden="true" />
              <input
                type="search"
                value={friendSearch}
                onChange={(e) => setFriendSearch(e.target.value)}
                placeholder={t.friendsSearchPlaceholder}
                className="cb-search-input"
              />
            </div>

            {isOwnProfile && (
              <div className="cb-subfilter-row">
                <button
                  type="button"
                  onClick={() => setFriendsSubFilter('all')}
                  className={`cb-subfilter-btn ${friendsSubFilter === 'all' ? 'cb-subfilter-btn-active' : ''}`}
                >
                  {t.friendsFilterAll} ({profileFriendUsers.length})
                </button>
                <button
                  type="button"
                  onClick={() => setFriendsSubFilter('incoming')}
                  className={`cb-subfilter-btn ${friendsSubFilter === 'incoming' ? 'cb-subfilter-btn-active' : ''}`}
                >
                  {t.friendsFilterIncoming} ({incomingRequests.length})
                </button>
                <button
                  type="button"
                  onClick={() => setFriendsSubFilter('sent')}
                  className={`cb-subfilter-btn ${friendsSubFilter === 'sent' ? 'cb-subfilter-btn-active' : ''}`}
                >
                  {t.friendsFilterSent} ({sentRequests.length})
                </button>
              </div>
            )}
          </div>

          {(friendsSubFilter === 'all' || !isOwnProfile) && (
            <>
              {filteredFriends.length === 0 ? (
                <div className="cb-friends-empty">
                  <Users className="w-8 h-8 text-[#1877F2] opacity-80" aria-hidden="true" />
                  <p className="text-sm font-semibold text-[#050505] dark:text-slate-100">
                    {q ? t.noFriendsSearchMatch : t.noFriendsYetTitle}
                  </p>
                  {!q && (
                    <p className="text-xs text-[#65676B] dark:text-slate-400">
                      {t.noFriendsYetSub}
                    </p>
                  )}
                </div>
              ) : (
                <div className="cb-friends-grid">
                  {filteredFriends.map((friend) => {
                    const mutualCount = getMutualFriendIds(
                      currentUserId,
                      friend.id,
                      allFriendRequests
                    ).length;
                    return (
                      <article key={friend.id} className="cb-friend-card">
                        <button
                          type="button"
                          onClick={() => onOpenProfile?.(friend.id)}
                          className="cb-ff-avatar-btn"
                        >
                          <SafeAvatar src={friend.avatar} name={friend.name} className="w-12 h-12" />
                        </button>
                        <div className="cb-friend-card-body">
                          <button
                            type="button"
                            onClick={() => onOpenProfile?.(friend.id)}
                            className="cb-ff-name"
                          >
                            {friend.name}
                          </button>
                          <p className="cb-ff-meta">
                            {friend.id !== currentUserId && mutualCount > 0
                              ? `${mutualCount} ${t.mutualFriendsLabel}`
                              : friend.location || friend.work || friend.mood || t.profileMemberTag}
                          </p>
                          <div className="cb-ff-actions">
                            {friend.id !== currentUserId && (
                              <button
                                type="button"
                                onClick={() => onMessageUser?.(friend.id)}
                                className="cb-btn-soft-blue-sm"
                              >
                                <MessageCircle className="w-3.5 h-3.5" aria-hidden="true" />
                                {t.messageNow}
                              </button>
                            )}
                            {isOwnProfile && onUnfriend && (
                              <button
                                type="button"
                                onClick={() => onUnfriend(friend.id)}
                                className="cb-btn-muted-sm"
                              >
                                {t.unfriend}
                              </button>
                            )}
                          </div>
                        </div>
                      </article>
                    );
                  })}
                </div>
              )}
            </>
          )}

          {isOwnProfile && friendsSubFilter === 'incoming' && (
            <>
              {filteredIncoming.length === 0 ? (
                <div className="cb-friends-empty">
                  <p className="text-xs text-[#65676B] dark:text-slate-400">
                    {q ? t.noFriendsSearchMatch : t.noIncomingRequestsFeed}
                  </p>
                </div>
              ) : (
                <div className="cb-ff-request-list">
                  {filteredIncoming.map(({ req, user }) => {
                    const mutualCount = getMutualFriendIds(
                      currentUserId,
                      user.id,
                      allFriendRequests
                    ).length;
                    return (
                      <div key={req.id} className="cb-ff-request-row">
                        <button
                          type="button"
                          onClick={() => onOpenProfile?.(user.id)}
                          className="cb-ff-avatar-btn"
                        >
                          <SafeAvatar src={user.avatar} name={user.name} className="w-11 h-11" />
                        </button>
                        <div className="cb-ff-req-body">
                          <button
                            type="button"
                            onClick={() => onOpenProfile?.(user.id)}
                            className="cb-ff-name"
                          >
                            {user.name}
                          </button>
                          <p className="cb-ff-meta">
                            {mutualCount > 0
                              ? `${mutualCount} ${t.mutualFriendsLabel}`
                              : user.location || user.work || t.profileMemberTag}
                          </p>
                          {req.note && <p className="cb-ff-note">“{req.note}”</p>}
                          <div className="cb-ff-actions">
                            <button
                              type="button"
                              onClick={() => onAcceptFriendRequest?.(req.id)}
                              className="cb-btn-primary-sm"
                            >
                              <Check className="w-3.5 h-3.5" aria-hidden="true" />
                              {t.confirmRequest}
                            </button>
                            <button
                              type="button"
                              onClick={() => onDeclineFriendRequest?.(req.id)}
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
              )}
            </>
          )}

          {isOwnProfile && friendsSubFilter === 'sent' && (
            <>
              {filteredSent.length === 0 ? (
                <div className="cb-friends-empty">
                  <p className="text-xs text-[#65676B] dark:text-slate-400">
                    {q ? t.noFriendsSearchMatch : t.noSentRequestsFeed}
                  </p>
                </div>
              ) : (
                <div className="cb-ff-request-list">
                  {filteredSent.map(({ req, user }) => (
                    <div key={req.id} className="cb-ff-request-row">
                      <button
                        type="button"
                        onClick={() => onOpenProfile?.(user.id)}
                        className="cb-ff-avatar-btn"
                      >
                        <SafeAvatar src={user.avatar} name={user.name} className="w-11 h-11" />
                      </button>
                      <div className="cb-ff-req-body">
                        <button
                          type="button"
                          onClick={() => onOpenProfile?.(user.id)}
                          className="cb-ff-name"
                        >
                          {user.name}
                        </button>
                        <p className="cb-ff-meta">
                          {user.location || user.work || t.requestSent}
                        </p>
                        <div className="cb-ff-actions">
                          <button
                            type="button"
                            onClick={() => onCancelFriendRequest?.(req.id)}
                            className="cb-btn-muted-sm"
                          >
                            {t.cancelRequest}
                          </button>
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </>
          )}
        </section>
      )}

      {/* Tab: ABOUT */}
      {effectiveTab === 'about' && (
        <section className="bg-white dark:bg-slate-900 rounded-2xl border border-[#E4E6EB] dark:border-slate-800 p-5 space-y-3 transition-colors">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-sm font-bold text-[#050505] dark:text-slate-100">
              {t.aboutSectionTitle}
            </h2>
            {isOwnProfile && (
              <button
                type="button"
                onClick={onEditProfile}
                className="min-h-[30px] px-2.5 rounded-lg text-xs font-semibold text-[#1877F2] dark:text-blue-400 hover:bg-[#E7F3FF] dark:hover:bg-blue-950/50 transition-colors cursor-pointer"
              >
                {t.aboutEditBtn}
              </button>
            )}
          </div>

          <div className="space-y-2.5 text-sm">
            {profile.work && (
              <div className="flex items-start gap-2.5 text-[#050505] dark:text-slate-200">
                <Briefcase
                  className="w-4 h-4 text-[#65676B] dark:text-slate-400 mt-0.5 shrink-0"
                  aria-hidden="true"
                />
                <div className="min-w-0">
                  <span className="text-xs text-[#65676B] dark:text-slate-400 block">
                    {t.aboutWorkLabel}
                  </span>
                  <span className="font-medium break-words">{profile.work}</span>
                </div>
              </div>
            )}

            {profile.location && (
              <div className="flex items-start gap-2.5 text-[#050505] dark:text-slate-200">
                <MapPin
                  className="w-4 h-4 text-[#65676B] dark:text-slate-400 mt-0.5 shrink-0"
                  aria-hidden="true"
                />
                <div className="min-w-0">
                  <span className="text-xs text-[#65676B] dark:text-slate-400 block">
                    {t.aboutLocationLabel}
                  </span>
                  <span className="font-medium break-words">{profile.location}</span>
                </div>
              </div>
            )}

            {profile.mood && (
              <div className="flex items-start gap-2.5 text-[#050505] dark:text-slate-200">
                <Sparkles
                  className="w-4 h-4 text-[#1877F2] dark:text-blue-400 mt-0.5 shrink-0"
                  aria-hidden="true"
                />
                <div className="min-w-0">
                  <span className="text-xs text-[#65676B] dark:text-slate-400 block">
                    {t.aboutMoodLabel}
                  </span>
                  <span className="font-medium break-words">{profile.mood}</span>
                </div>
              </div>
            )}

            <div className="flex items-start gap-2.5 text-[#050505] dark:text-slate-200">
              <Calendar
                className="w-4 h-4 text-[#65676B] dark:text-slate-400 mt-0.5 shrink-0"
                aria-hidden="true"
              />
              <div className="min-w-0">
                <span className="text-xs text-[#65676B] dark:text-slate-400 block">
                  {t.aboutJoinedLabel}
                </span>
                <span className="font-medium">{formatJoinDate(joinedAt, lang)}</span>
              </div>
            </div>

            {!hasAboutDetails && isOwnProfile && (
              <p className="text-xs text-[#65676B] dark:text-slate-400 pt-1">
                {t.aboutEmptyHint}
              </p>
            )}
          </div>
        </section>
      )}
    </div>
  );
}

