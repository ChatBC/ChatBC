import { useMemo, useState } from 'react';
import {
  Activity,
  Ban,
  CheckCircle2,
  Clock,
  Download,
  Eye,
  FileText,
  Image as ImageIcon,
  Lock,
  MessageCircle,
  MessageSquare,
  RefreshCw,
  Search,
  ShieldCheck,
  Sparkles,
  Trash2,
  Users,
} from 'lucide-react';
import { ADMIN_AVATAR_DATA_URL } from '../lib/adminAvatar';
import type { TranslationDict } from '../lib/i18n';
import { ADMIN_ACCOUNT_ID, isMasterAdmin } from '../lib/localStore';
import { formatJoinDate } from '../lib/media';
import { STORY_BG_STYLES } from '../lib/storyStyles';
import type {
  AdminAuditEntry,
  AdminSettings,
  CommentItem,
  Language,
  LocalUser,
  PostItem,
  StoryItem,
} from '../types';
import { SafeAvatar } from './SafeImage';

type AdminTab = 'overview' | 'users' | 'posts' | 'stories' | 'comments' | 'controls';
type PostFilter = 'all' | 'photos';

interface AdminPanelProps {
  currentUser: LocalUser;
  accounts: LocalUser[];
  posts: PostItem[];
  stories: StoryItem[];
  commentsMap: Record<string, CommentItem[]>;
  totalMessages: number;
  friendRequestsCount: number;
  settings: AdminSettings;
  auditLog: AdminAuditEntry[];
  lang: Language;
  t: TranslationDict;
  onRefresh: () => void;
  onOpenProfile: (userId: string) => void;
  onMessageUser: (userId: string) => void;
  onToggleUserSuspended: (userId: string, suspended: boolean) => void;
  onDeleteUser: (userId: string) => Promise<void>;
  onDeletePost: (post: PostItem) => Promise<void>;
  onDeleteStory: (storyId: string) => Promise<void>;
  onPruneStories: () => Promise<void>;
  onDeleteComment: (postId: string, commentId: string) => void;
  onUpdateSettings: (patch: Partial<AdminSettings>) => void;
  onExportBackup: () => void;
  onClearAudit: () => void;
  onOpenImage: (url: string, alt: string) => void;
}

function formatExpiryRemaining(expiresAt: string, lang: Language): string {
  const diffMs = new Date(expiresAt).getTime() - Date.now();
  if (Number.isNaN(diffMs) || diffMs <= 0) return lang === 'bn' ? 'শেষ' : '0m';
  const totalMin = Math.floor(diffMs / 60_000);
  const h = Math.floor(totalMin / 60);
  const m = totalMin % 60;
  if (h > 0) return `${h}h ${m}m`;
  return `${m}m`;
}

export function AdminPanel({
  currentUser,
  accounts,
  posts,
  stories,
  commentsMap,
  totalMessages,
  friendRequestsCount,
  settings,
  auditLog,
  lang,
  t,
  onRefresh,
  onOpenProfile,
  onMessageUser,
  onToggleUserSuspended,
  onDeleteUser,
  onDeletePost,
  onDeleteStory,
  onPruneStories,
  onDeleteComment,
  onUpdateSettings,
  onExportBackup,
  onClearAudit,
  onOpenImage,
}: AdminPanelProps) {
  const [tab, setTab] = useState<AdminTab>('overview');
  const [userSearch, setUserSearch] = useState('');
  const [postSearch, setPostSearch] = useState('');
  const [postFilter, setPostFilter] = useState<PostFilter>('all');
  const [commentSearch, setCommentSearch] = useState('');
  const [confirmUserId, setConfirmUserId] = useState<string | null>(null);
  const [confirmPostId, setConfirmPostId] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);

  const allowed = isMasterAdmin(currentUser);

  const postCountByUser = useMemo(() => {
    const map = new Map<string, number>();
    for (const p of posts) {
      map.set(p.user_id, (map.get(p.user_id) ?? 0) + 1);
    }
    return map;
  }, [posts]);

  const suspendedCount = useMemo(
    () => accounts.filter((a) => a.suspended && a.id !== ADMIN_ACCOUNT_ID).length,
    [accounts]
  );

  const flatComments = useMemo(() => {
    const postById = new Map<string, PostItem>();
    for (const p of posts) postById.set(p.id, p);
    const items: Array<{ postId: string; postSnippet: string; comment: CommentItem }> = [];
    for (const [postId, list] of Object.entries(commentsMap)) {
      const parentPost = postById.get(postId);
      const snippet = (parentPost?.content || (parentPost?.image_url ? t.photoTag : '')).slice(
        0,
        70
      );
      for (const comment of list) {
        items.push({ postId, postSnippet: snippet, comment });
      }
    }
    items.sort(
      (a, b) =>
        new Date(b.comment.created_at).getTime() - new Date(a.comment.created_at).getTime()
    );
    return items;
  }, [commentsMap, posts, t.photoTag]);

  const filteredUsers = useMemo(() => {
    const q = userSearch.trim().toLowerCase();
    const sorted = [...accounts].sort((a, b) => {
      if (a.id === ADMIN_ACCOUNT_ID) return -1;
      if (b.id === ADMIN_ACCOUNT_ID) return 1;
      return new Date(b.created_at).getTime() - new Date(a.created_at).getTime();
    });
    if (!q) return sorted;
    return sorted.filter(
      (u) =>
        u.name.toLowerCase().includes(q) ||
        (u.work ?? '').toLowerCase().includes(q) ||
        (u.location ?? '').toLowerCase().includes(q)
    );
  }, [accounts, userSearch]);

  const filteredPosts = useMemo(() => {
    const q = postSearch.trim().toLowerCase();
    return posts.filter((p) => {
      if (postFilter === 'photos' && !p.image_url) return false;
      if (!q) return true;
      return (
        p.author_name.toLowerCase().includes(q) ||
        p.content.toLowerCase().includes(q)
      );
    });
  }, [posts, postSearch, postFilter]);

  const filteredComments = useMemo(() => {
    const q = commentSearch.trim().toLowerCase();
    if (!q) return flatComments;
    return flatComments.filter(
      (item) =>
        item.comment.author_name.toLowerCase().includes(q) ||
        item.comment.content.toLowerCase().includes(q) ||
        item.postSnippet.toLowerCase().includes(q)
    );
  }, [flatComments, commentSearch]);

  if (!allowed) {
    return (
      <section className="cb-admin-denied" role="alert">
        <Lock size={28} aria-hidden="true" />
        <p>{t.adminAccessDenied}</p>
      </section>
    );
  }

  const handleConfirmDeleteUser = async (userId: string) => {
    setBusyId(userId);
    try {
      await onDeleteUser(userId);
      setConfirmUserId(null);
    } finally {
      setBusyId(null);
    }
  };

  const handleConfirmDeletePost = async (post: PostItem) => {
    setBusyId(post.id);
    try {
      await onDeletePost(post);
      setConfirmPostId(null);
    } finally {
      setBusyId(null);
    }
  };

  const handleDeleteStoryClick = async (storyId: string) => {
    setBusyId(storyId);
    try {
      await onDeleteStory(storyId);
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div className="cb-admin-shell">
      {/* Header Banner */}
      <section className="cb-admin-header">
        <div className="cb-admin-header-identity">
          <img
            src={currentUser.avatar || ADMIN_AVATAR_DATA_URL}
            alt={currentUser.name}
            className="cb-admin-owner-avatar"
          />
          <div className="cb-admin-header-copy">
            <div className="cb-admin-title-row">
              <h1 className="cb-admin-title">{t.adminPanelTitle}</h1>
              <span className="cb-admin-owner-chip">
                <ShieldCheck size={13} aria-hidden="true" />
                {t.adminOwnerTag}
              </span>
            </div>
            <p className="cb-admin-subtitle">{t.adminPanelSubtitle}</p>
          </div>
        </div>

        <div className="cb-admin-header-actions">
          <button type="button" onClick={onRefresh} className="cb-admin-btn-secondary">
            <RefreshCw size={14} aria-hidden="true" />
            <span>{t.adminRefreshBtn}</span>
          </button>
          <button type="button" onClick={onExportBackup} className="cb-admin-btn-primary">
            <Download size={14} aria-hidden="true" />
            <span>{t.adminExportBackup}</span>
          </button>
        </div>
      </section>

      {/* Tabs */}
      <div className="cb-admin-tabs no-scrollbar" role="tablist" aria-label={t.adminPanelTitle}>
        {(
          [
            ['overview', t.adminTabOverview, Activity, undefined],
            ['users', t.adminTabUsers, Users, accounts.length],
            ['posts', t.adminTabPosts, FileText, posts.length],
            ['stories', t.adminTabStories, Sparkles, stories.length],
            ['comments', t.adminTabComments, MessageSquare, flatComments.length],
            ['controls', t.adminTabControls, Lock, undefined],
          ] as const
        ).map(([key, label, Icon, count]) => (
          <button
            key={key}
            type="button"
            role="tab"
            aria-selected={tab === key}
            onClick={() => setTab(key)}
            className={`cb-admin-tab ${tab === key ? 'cb-admin-tab-active' : ''}`}
          >
            <Icon size={15} aria-hidden="true" />
            <span>{label}</span>
            {typeof count === 'number' && <span className="cb-admin-tab-count">{count}</span>}
          </button>
        ))}
      </div>

      {/* OVERVIEW */}
      {tab === 'overview' && (
        <section className="cb-admin-section">
          <div className="cb-admin-kpi-grid">
            <article className="cb-admin-kpi-card">
              <div className="cb-admin-kpi-icon cb-admin-tone-blue">
                <Users size={18} aria-hidden="true" />
              </div>
              <div className="cb-admin-kpi-meta">
                <span>{t.adminTotalUsers}</span>
                <strong>{accounts.length}</strong>
              </div>
            </article>

            <article className="cb-admin-kpi-card">
              <div className="cb-admin-kpi-icon cb-admin-tone-emerald">
                <FileText size={18} aria-hidden="true" />
              </div>
              <div className="cb-admin-kpi-meta">
                <span>{t.adminActivePosts}</span>
                <strong>{posts.length}</strong>
              </div>
            </article>

            <article className="cb-admin-kpi-card">
              <div className="cb-admin-kpi-icon cb-admin-tone-violet">
                <Sparkles size={18} aria-hidden="true" />
              </div>
              <div className="cb-admin-kpi-meta">
                <span>{t.adminActiveStories}</span>
                <strong>{stories.length}</strong>
              </div>
            </article>

            <article className="cb-admin-kpi-card">
              <div className="cb-admin-kpi-icon cb-admin-tone-amber">
                <MessageSquare size={18} aria-hidden="true" />
              </div>
              <div className="cb-admin-kpi-meta">
                <span>{t.adminTotalComments}</span>
                <strong>{flatComments.length}</strong>
              </div>
            </article>

            <article className="cb-admin-kpi-card">
              <div className="cb-admin-kpi-icon cb-admin-tone-sky">
                <MessageCircle size={18} aria-hidden="true" />
              </div>
              <div className="cb-admin-kpi-meta">
                <span>{t.adminTotalMessages}</span>
                <strong>{totalMessages}</strong>
              </div>
            </article>

            <article className="cb-admin-kpi-card">
              <div className="cb-admin-kpi-icon cb-admin-tone-slate">
                <Users size={18} aria-hidden="true" />
              </div>
              <div className="cb-admin-kpi-meta">
                <span>{t.adminFriendReqs}</span>
                <strong>{friendRequestsCount}</strong>
              </div>
            </article>

            <article className="cb-admin-kpi-card">
              <div className="cb-admin-kpi-icon cb-admin-tone-rose">
                <Ban size={18} aria-hidden="true" />
              </div>
              <div className="cb-admin-kpi-meta">
                <span>{t.adminSuspendedCount}</span>
                <strong>{suspendedCount}</strong>
              </div>
            </article>
          </div>

          <div className="cb-admin-quick-bar">
            <button type="button" onClick={onPruneStories} className="cb-admin-btn-secondary">
              <Clock size={14} aria-hidden="true" />
              <span>{t.adminPruneStories}</span>
            </button>
            <button type="button" onClick={() => setTab('users')} className="cb-admin-btn-secondary">
              <Users size={14} aria-hidden="true" />
              <span>{t.adminTabUsers}</span>
            </button>
            <button
              type="button"
              onClick={() => setTab('controls')}
              className="cb-admin-btn-secondary"
            >
              <Lock size={14} aria-hidden="true" />
              <span>{t.adminTabControls}</span>
            </button>
          </div>

          <div className="cb-admin-lock-card">
            <ShieldCheck size={20} className="cb-admin-lock-icon" aria-hidden="true" />
            <div>
              <h2>{t.adminOwnerLockTitle}</h2>
              <p>{t.adminOwnerLockDesc}</p>
            </div>
          </div>
        </section>
      )}

      {/* USERS */}
      {tab === 'users' && (
        <section className="cb-admin-section">
          <div className="cb-admin-toolbar">
            <div className="cb-admin-search">
              <Search size={15} className="cb-admin-search-icon" aria-hidden="true" />
              <input
                type="search"
                value={userSearch}
                onChange={(e) => setUserSearch(e.target.value)}
                placeholder={t.adminSearchUsers}
                className="cb-admin-search-input"
              />
            </div>
          </div>

          {filteredUsers.length === 0 ? (
            <div className="cb-admin-empty">{t.adminNoMatches}</div>
          ) : (
            <div className="cb-admin-list">
              {filteredUsers.map((user) => {
                const isOwner = user.id === ADMIN_ACCOUNT_ID;
                const postCount = postCountByUser.get(user.id) ?? 0;
                const isConfirming = confirmUserId === user.id;
                return (
                  <article key={user.id} className="cb-admin-card">
                    <div className="cb-admin-card-main">
                      <SafeAvatar
                        src={isOwner ? user.avatar || ADMIN_AVATAR_DATA_URL : user.avatar}
                        name={user.name}
                        className="cb-admin-user-avatar"
                      />
                      <div className="cb-admin-card-info">
                        <div className="cb-admin-name-line">
                          <strong className="cb-admin-card-name">{user.name}</strong>
                          {isOwner && (
                            <span className="cb-admin-name-badge">
                              <ShieldCheck size={11} aria-hidden="true" />
                              {t.adminBadge}
                            </span>
                          )}
                          <span
                            className={`cb-admin-status-tag ${
                              user.suspended ? 'cb-admin-status-off' : 'cb-admin-status-on'
                            }`}
                          >
                            {user.suspended ? t.adminStatusSuspended : t.adminStatusActive}
                          </span>
                        </div>
                        <p className="cb-admin-card-meta">
                          {postCount} {t.postsUnit} · {t.adminJoinedPrefix}{' '}
                          {formatJoinDate(user.created_at, lang)}
                        </p>
                      </div>
                    </div>

                    <div className="cb-admin-card-actions">
                      <button
                        type="button"
                        onClick={() => onOpenProfile(user.id)}
                        className="cb-admin-action-btn"
                      >
                        <Eye size={13} aria-hidden="true" />
                        <span>{t.viewProfile}</span>
                      </button>

                      {!isOwner && (
                        <button
                          type="button"
                          onClick={() => onMessageUser(user.id)}
                          className="cb-admin-action-btn"
                        >
                          <MessageCircle size={13} aria-hidden="true" />
                          <span>{t.messageNow}</span>
                        </button>
                      )}

                      {isOwner ? (
                        <span className="cb-admin-protected-tag">
                          <Lock size={12} aria-hidden="true" />
                          {t.adminProtectedOwner}
                        </span>
                      ) : (
                        <>
                          <button
                            type="button"
                            onClick={() => onToggleUserSuspended(user.id, !user.suspended)}
                            className={`cb-admin-action-btn ${
                              user.suspended ? 'cb-admin-action-restore' : 'cb-admin-action-warn'
                            }`}
                          >
                            {user.suspended ? (
                              <CheckCircle2 size={13} aria-hidden="true" />
                            ) : (
                              <Ban size={13} aria-hidden="true" />
                            )}
                            <span>{user.suspended ? t.adminUnsuspend : t.adminSuspend}</span>
                          </button>

                          {isConfirming ? (
                            <div className="cb-admin-confirm-pair">
                              <button
                                type="button"
                                disabled={busyId === user.id}
                                onClick={() => handleConfirmDeleteUser(user.id)}
                                className="cb-admin-action-btn cb-admin-action-danger"
                              >
                                {busyId === user.id ? t.deleting : t.adminConfirmDeleteUser}
                              </button>
                              <button
                                type="button"
                                onClick={() => setConfirmUserId(null)}
                                className="cb-admin-action-btn"
                              >
                                {t.cancel}
                              </button>
                            </div>
                          ) : (
                            <button
                              type="button"
                              onClick={() => setConfirmUserId(user.id)}
                              className="cb-admin-action-btn cb-admin-action-danger-outline"
                            >
                              <Trash2 size={13} aria-hidden="true" />
                              <span>{t.adminDeleteUser}</span>
                            </button>
                          )}
                        </>
                      )}
                    </div>
                  </article>
                );
              })}
            </div>
          )}
        </section>
      )}

      {/* POSTS */}
      {tab === 'posts' && (
        <section className="cb-admin-section">
          <div className="cb-admin-toolbar">
            <div className="cb-admin-search">
              <Search size={15} className="cb-admin-search-icon" aria-hidden="true" />
              <input
                type="search"
                value={postSearch}
                onChange={(e) => setPostSearch(e.target.value)}
                placeholder={t.adminSearchPosts}
                className="cb-admin-search-input"
              />
            </div>
            <div className="cb-admin-filter-group">
              <button
                type="button"
                onClick={() => setPostFilter('all')}
                className={`cb-admin-filter-btn ${postFilter === 'all' ? 'cb-admin-filter-active' : ''}`}
              >
                {t.adminFilterAll}
              </button>
              <button
                type="button"
                onClick={() => setPostFilter('photos')}
                className={`cb-admin-filter-btn ${postFilter === 'photos' ? 'cb-admin-filter-active' : ''}`}
              >
                <ImageIcon size={13} aria-hidden="true" />
                {t.adminFilterPhotos}
              </button>
            </div>
          </div>

          {filteredPosts.length === 0 ? (
            <div className="cb-admin-empty">{t.adminNoMatches}</div>
          ) : (
            <div className="cb-admin-list">
              {filteredPosts.map((post) => {
                const isConfirming = confirmPostId === post.id;
                const postCommentsCount = (commentsMap[post.id] ?? []).length;
                return (
                  <article key={post.id} className="cb-admin-card cb-admin-post-card">
                    <div className="cb-admin-post-head">
                      <div className="cb-admin-card-main">
                        <SafeAvatar
                          src={post.author_avatar}
                          name={post.author_name}
                          className="cb-admin-post-avatar"
                        />
                        <div className="cb-admin-card-info">
                          <div className="cb-admin-name-line">
                            <strong className="cb-admin-card-name">{post.author_name}</strong>
                            {post.user_id === ADMIN_ACCOUNT_ID && (
                              <span className="cb-admin-name-badge">
                                <ShieldCheck size={11} aria-hidden="true" />
                                {t.adminBadge}
                              </span>
                            )}
                          </div>
                          <p className="cb-admin-card-meta">
                            {formatJoinDate(post.created_at, lang)} · {postCommentsCount}{' '}
                            {t.totalComments}
                          </p>
                        </div>
                      </div>

                      {isConfirming ? (
                        <div className="cb-admin-confirm-pair">
                          <button
                            type="button"
                            disabled={busyId === post.id}
                            onClick={() => handleConfirmDeletePost(post)}
                            className="cb-admin-action-btn cb-admin-action-danger"
                          >
                            {busyId === post.id ? t.deleting : t.adminConfirmDeletePost}
                          </button>
                          <button
                            type="button"
                            onClick={() => setConfirmPostId(null)}
                            className="cb-admin-action-btn"
                          >
                            {t.cancel}
                          </button>
                        </div>
                      ) : (
                        <button
                          type="button"
                          onClick={() => setConfirmPostId(post.id)}
                          className="cb-admin-action-btn cb-admin-action-danger-outline"
                        >
                          <Trash2 size={13} aria-hidden="true" />
                          <span>{t.delete}</span>
                        </button>
                      )}
                    </div>

                    {post.content && <p className="cb-admin-post-text">{post.content}</p>}

                    {post.image_url && (
                      <button
                        type="button"
                        onClick={() => onOpenImage(post.image_url!, post.author_name)}
                        className="cb-admin-post-thumb-btn"
                      >
                        <img
                          src={post.image_url}
                          alt={post.author_name}
                          className="cb-admin-post-thumb"
                        />
                      </button>
                    )}
                  </article>
                );
              })}
            </div>
          )}
        </section>
      )}

      {/* STORIES */}
      {tab === 'stories' && (
        <section className="cb-admin-section">
          <div className="cb-admin-toolbar">
            <button type="button" onClick={onPruneStories} className="cb-admin-btn-secondary">
              <Clock size={14} aria-hidden="true" />
              <span>{t.adminPruneStories}</span>
            </button>
          </div>

          {stories.length === 0 ? (
            <div className="cb-admin-empty">{t.adminNoStories}</div>
          ) : (
            <div className="cb-admin-story-grid">
              {stories.map((story) => {
                const style = STORY_BG_STYLES[story.bg_style ?? 'royal'] ?? STORY_BG_STYLES.royal;
                return (
                  <article key={story.id} className="cb-admin-story-card">
                    <div
                      className="cb-admin-story-preview"
                      style={{ background: style.gradient }}
                      onClick={() =>
                        story.media_url && onOpenImage(story.media_url, story.author_name)
                      }
                    >
                      {story.media_url ? (
                        <img
                          src={story.media_url}
                          alt={story.author_name}
                          className="cb-admin-story-img"
                        />
                      ) : (
                        <p className="cb-admin-story-caption">{story.caption}</p>
                      )}
                    </div>
                    <div className="cb-admin-story-body">
                      <div className="cb-admin-name-line">
                        <strong className="cb-admin-card-name">{story.author_name}</strong>
                      </div>
                      <p className="cb-admin-card-meta">
                        {story.viewed_by.length} {t.storyViewsLabel} · {t.adminStoryExpiresIn}{' '}
                        {formatExpiryRemaining(story.expires_at, lang)}
                      </p>
                      <button
                        type="button"
                        disabled={busyId === story.id}
                        onClick={() => handleDeleteStoryClick(story.id)}
                        className="cb-admin-action-btn cb-admin-action-danger-outline cb-admin-full-btn"
                      >
                        <Trash2 size={13} aria-hidden="true" />
                        <span>{busyId === story.id ? t.deleting : t.delete}</span>
                      </button>
                    </div>
                  </article>
                );
              })}
            </div>
          )}
        </section>
      )}

      {/* COMMENTS */}
      {tab === 'comments' && (
        <section className="cb-admin-section">
          <div className="cb-admin-toolbar">
            <div className="cb-admin-search">
              <Search size={15} className="cb-admin-search-icon" aria-hidden="true" />
              <input
                type="search"
                value={commentSearch}
                onChange={(e) => setCommentSearch(e.target.value)}
                placeholder={t.adminSearchComments}
                className="cb-admin-search-input"
              />
            </div>
          </div>

          {filteredComments.length === 0 ? (
            <div className="cb-admin-empty">{t.adminNoComments}</div>
          ) : (
            <div className="cb-admin-list">
              {filteredComments.map(({ postId, postSnippet, comment }) => (
                <article key={comment.id} className="cb-admin-card">
                  <div className="cb-admin-card-main">
                    <SafeAvatar
                      src={comment.author_avatar}
                      name={comment.author_name}
                      className="cb-admin-post-avatar"
                    />
                    <div className="cb-admin-card-info">
                      <div className="cb-admin-name-line">
                        <strong className="cb-admin-card-name">{comment.author_name}</strong>
                        <span className="cb-admin-card-meta">
                          {formatJoinDate(comment.created_at, lang)}
                        </span>
                      </div>
                      <p className="cb-admin-comment-text">{comment.content}</p>
                      {postSnippet && (
                        <p className="cb-admin-comment-ref">↳ “{postSnippet}”</p>
                      )}
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => onDeleteComment(postId, comment.id)}
                    className="cb-admin-action-btn cb-admin-action-danger-outline"
                  >
                    <Trash2 size={13} aria-hidden="true" />
                    <span>{t.delete}</span>
                  </button>
                </article>
              ))}
            </div>
          )}
        </section>
      )}

      {/* CONTROLS & AUDIT */}
      {tab === 'controls' && (
        <section className="cb-admin-section">
          <div className="cb-admin-lock-card">
            <Lock size={20} className="cb-admin-lock-icon" aria-hidden="true" />
            <div>
              <h2>{t.adminOwnerLockTitle}</h2>
              <p>{t.adminOwnerLockDesc}</p>
            </div>
          </div>

          <div className="cb-admin-controls-list">
            <label className="cb-admin-toggle-row">
              <div>
                <strong>{t.adminControlsAllowSignups}</strong>
                <p>{t.adminControlsAllowSignupsDesc}</p>
              </div>
              <input
                type="checkbox"
                checked={settings.allowNewSignups}
                onChange={(e) => onUpdateSettings({ allowNewSignups: e.target.checked })}
                className="cb-admin-switch"
              />
            </label>

            <label className="cb-admin-toggle-row">
              <div>
                <strong>{t.adminControlsAllowPosts}</strong>
                <p>{t.adminControlsAllowPostsDesc}</p>
              </div>
              <input
                type="checkbox"
                checked={settings.allowNewPosts}
                onChange={(e) => onUpdateSettings({ allowNewPosts: e.target.checked })}
                className="cb-admin-switch"
              />
            </label>

            <label className="cb-admin-toggle-row">
              <div>
                <strong>{t.adminControlsAllowStories}</strong>
                <p>{t.adminControlsAllowStoriesDesc}</p>
              </div>
              <input
                type="checkbox"
                checked={settings.allowNewStories}
                onChange={(e) => onUpdateSettings({ allowNewStories: e.target.checked })}
                className="cb-admin-switch"
              />
            </label>
          </div>

          <div className="cb-admin-audit-card">
            <div className="cb-admin-audit-head">
              <h2>{t.adminAuditTitle}</h2>
              {auditLog.length > 0 && (
                <button type="button" onClick={onClearAudit} className="cb-admin-action-btn">
                  {t.adminClearAudit}
                </button>
              )}
            </div>
            {auditLog.length === 0 ? (
              <p className="cb-admin-card-meta">{t.adminNoAudit}</p>
            ) : (
              <ul className="cb-admin-audit-list">
                {auditLog.slice(0, 30).map((entry) => (
                  <li key={entry.id} className="cb-admin-audit-item">
                    <div>
                      <strong className="cb-admin-audit-action">{entry.action}</strong>
                      <span className="cb-admin-audit-detail">{entry.detail}</span>
                    </div>
                    <time className="cb-admin-card-meta">
                      {new Date(entry.created_at).toLocaleString(
                        lang === 'bn' ? 'bn-BD' : 'en-US',
                        { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' }
                      )}
                    </time>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </section>
      )}
    </div>
  );
}
