import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Bookmark,
  Home,
  ImagePlus,
  Loader2,
  LogOut,
  MessageCircle,
  MessageSquareText,
  PenSquare,
  RefreshCw,
  ShieldCheck,
  UserCircle,
  X,
} from 'lucide-react';
import { AdminPanel } from './components/AdminPanel';
import { AuthScreen, type AuthSubmitPayload } from './components/AuthScreen';
import { AvatarPickerModal } from './components/AvatarPickerModal';
import { CallModal } from './components/CallModal';
import { CoverPickerModal, type CoverSavePayload } from './components/CoverPickerModal';
import { CreatePostModal } from './components/CreatePostModal';
import { CreateStoryModal } from './components/CreateStoryModal';
import { EditProfileModal, type EditProfileDraft } from './components/EditProfileModal';
import { FeedFriendsPanel } from './components/FeedFriendsPanel';
import { LanguageToggle } from './components/LanguageToggle';
import { MessengerView } from './components/MessengerView';
import { NotificationsMenu } from './components/NotificationsMenu';
import { PostCard } from './components/PostCard';
import { ProfileView } from './components/ProfileView';
import { SafeAvatar } from './components/SafeImage';
import { StoryBar } from './components/StoryBar';
import { StoryViewerModal } from './components/StoryViewerModal';
import { ThemeToggle } from './components/ThemeToggle';
import { useTheme } from './hooks/useTheme';
import { auth, authFetch, logOutFirebase, signInWithGoogle } from './lib/firebase';
import { useLanguage } from './lib/i18n';
import { compressImageFile } from './lib/media';
import { POST_REACTION_MAP } from './lib/postReactions';
import {
  acceptFriendRequest,
  addLocalComment,
  adminDeleteAnyComment,
  adminDeleteAnyPost,
  adminDeleteAnyStory,
  adminDeleteUserAccount,
  adminExportBackupJson,
  adminPruneExpiredStories,
  adminToggleUserSuspended,
  cancelFriendRequest,
  clearAdminAuditLog,
  countAllMessagesForAdmin,
  createLocalNotification,
  createLocalPost,
  createLocalStory,
  declineFriendRequest,
  deleteLocalComment,
  deleteLocalMessage,
  deleteLocalPost,
  deleteLocalStory,
  getActiveLocalUser,
  getFriendIdsForUser,
  getFriendshipRelation,
  groupStoriesByUser,
  isMasterAdmin,
  listPublicAccounts,
  loadActiveStories,
  loadAdminAuditLog,
  loadAdminSettings,
  loadAllFriendRequests,
  loadFriendRequestsForUser,
  loadLocalCommentsMap,
  loadLocalPostReactionsMap,
  loadLocalPosts,
  loadMessagesForUser,
  loadNotificationsForUser,
  loadUserBookmarks,
  loginLocalAccount,
  markAllNotificationsRead,
  markConversationAsRead,
  markNotificationRead,
  markStoryViewed,
  reactToStory,
  registerLocalAccount,
  sendFriendRequest,
  sendLocalMessage,
  setLocalPostReaction,
  signOutLocalAccount,
  subscribeLiveEvents,
  syncRemoteAccountToLocal,
  toggleLocalBookmark,
  toggleLocalMessageReaction,
  unfriendPeer,
  updateAdminSettings,
  updateLocalProfile,
  userToProfileMeta,
  type SendMessageOptions,
} from './lib/localStore';
import type {
  AdminAuditEntry,
  AdminSettings,
  AppTab,
  AuthMode,
  ChatMessage,
  CommentItem,
  FeedFilter,
  FriendRequest,
  LocalUser,
  NotificationItem,
  PostItem,
  PostReactionType,
  StoryBgStyle,
  StoryItem,
} from './types';

export default function App() {
  const { isDark, toggleTheme } = useTheme();
  const { lang, toggleLanguage, t } = useLanguage();

  const [booting, setBooting] = useState(true);
  const [currentUser, setCurrentUser] = useState<LocalUser | null>(null);
  const [accounts, setAccounts] = useState<LocalUser[]>([]);
  const [authMode, setAuthMode] = useState<AuthMode>('signin');
  const [authSubmitting, setAuthSubmitting] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);

  const [activeTab, setActiveTab] = useState<AppTab>('feed');
  const [feedFilter, setFeedFilter] = useState<FeedFilter>('all');
  const [posts, setPosts] = useState<PostItem[]>([]);
  const [reactionsMap, setReactionsMap] = useState<
    Record<string, Record<string, PostReactionType>>
  >({});
  const [commentsMap, setCommentsMap] = useState<Record<string, CommentItem[]>>({});
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [friendRequests, setFriendRequests] = useState<FriendRequest[]>([]);
  const [allFriendRequests, setAllFriendRequests] = useState<FriendRequest[]>([]);
  const [bookmarkedIds, setBookmarkedIds] = useState<string[]>([]);
  const [notifications, setNotifications] = useState<NotificationItem[]>([]);
  const [viewingProfileUserId, setViewingProfileUserId] = useState<string | null>(null);
  const [selectedPeerId, setSelectedPeerId] = useState<string | null>(null);
  const [loadingPosts, setLoadingPosts] = useState(false);
  const [syncing, setSyncing] = useState(false);
  const [deletingIds, setDeletingIds] = useState<Set<string>>(() => new Set());

  const [createModalOpen, setCreateModalOpen] = useState(false);
  const [draftContent, setDraftContent] = useState('');
  const [draftPreviewUrl, setDraftPreviewUrl] = useState<string | null>(null);
  const [draftPreviewBytes, setDraftPreviewBytes] = useState<number | null>(null);
  const [publishing, setPublishing] = useState(false);

  const [editModalOpen, setEditModalOpen] = useState(false);
  const [editProfileDraft, setEditProfileDraft] = useState<EditProfileDraft | null>(null);
  const [editProfileError, setEditProfileError] = useState<string | null>(null);
  const [returnToEditAfterAvatar, setReturnToEditAfterAvatar] = useState(false);
  const [returnToEditAfterCover, setReturnToEditAfterCover] = useState(false);
  const [avatarPickerOpen, setAvatarPickerOpen] = useState(false);
  const [coverPickerOpen, setCoverPickerOpen] = useState(false);
  const [avatarDraftPreview, setAvatarDraftPreview] = useState<string | null>(null);
  const [savingProfile, setSavingProfile] = useState(false);

  const [stories, setStories] = useState<StoryItem[]>([]);
  const [createStoryOpen, setCreateStoryOpen] = useState(false);
  const [publishingStory, setPublishingStory] = useState(false);
  const [storyViewerIndex, setStoryViewerIndex] = useState<number | null>(null);

  const [lightbox, setLightbox] = useState<{ url: string; alt: string } | null>(null);
  const [activeCall, setActiveCall] = useState<{ peer: LocalUser } | null>(null);
  const [adminSettings, setAdminSettings] = useState<AdminSettings>(() => loadAdminSettings());
  const [adminAuditLog, setAdminAuditLog] = useState<AdminAuditEntry[]>([]);
  const [adminTotalMessages, setAdminTotalMessages] = useState(0);

  const [toast, setToast] = useState<string | null>(null);
  const toastTimerRef = useRef<number | null>(null);
  const postInputRef = useRef<HTMLInputElement | null>(null);
  const avatarInputRef = useRef<HTMLInputElement | null>(null);

  const showToast = useCallback((msg: string) => {
    setToast(msg);
    if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
    toastTimerRef.current = window.setTimeout(() => setToast(null), 2800);
  }, []);

  useEffect(() => {
    return () => {
      if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
    };
  }, []);

  const refreshFeedData = useCallback(
    async (manual = false, userIdOverride?: string) => {
      const uid = userIdOverride ?? currentUser?.id;
      if (!uid) return;
      if (manual) setSyncing(true);
      else setLoadingPosts(true);
      try {
        const [nextPosts, nextComments, nextMessages, nextAccounts, nextStories, nextNotifs] =
          await Promise.all([
            loadLocalPosts(),
            loadLocalCommentsMap(),
            loadMessagesForUser(uid),
            listPublicAccounts(),
            loadActiveStories(),
            loadNotificationsForUser(uid),
          ]);
        setPosts(nextPosts);
        setReactionsMap(loadLocalPostReactionsMap());
        setCommentsMap(nextComments);
        setMessages(nextMessages);
        setFriendRequests(loadFriendRequestsForUser(uid));
        setAllFriendRequests(loadAllFriendRequests());
        setBookmarkedIds(loadUserBookmarks(uid));
        setAccounts(nextAccounts);
        setStories(nextStories);
        setNotifications(nextNotifs);
        const activeUser = await getActiveLocalUser();
        if (activeUser && isMasterAdmin(activeUser)) {
          setAdminSettings(loadAdminSettings());
          setAdminAuditLog(loadAdminAuditLog(activeUser));
          setAdminTotalMessages(countAllMessagesForAdmin(activeUser));
        }
        if (manual) showToast(t.feedUpdated);
      } finally {
        setSyncing(false);
        setLoadingPosts(false);
      }
    },
    [currentUser?.id, showToast, t.feedUpdated]
  );

  // Boot local session immediately
  useEffect(() => {
    let active = true;
    getActiveLocalUser()
      .then((user) => {
        if (!active) return;
        setCurrentUser(user);
      })
      .finally(() => {
        if (active) setBooting(false);
      });
    return () => {
      active = false;
    };
  }, []);

  // Load feed, messages, accounts & subscribe to cross-tab live sync
  const currentUserId = currentUser?.id ?? null;
  useEffect(() => {
    if (!currentUserId) return;
    refreshFeedData(false, currentUserId);

    const unsubscribe = subscribeLiveEvents(async (event) => {
      if (event.type === 'posts_updated') {
        setPosts(await loadLocalPosts());
        setBookmarkedIds(loadUserBookmarks(currentUserId));
      } else if (event.type === 'likes_updated') {
        setReactionsMap(loadLocalPostReactionsMap());
      } else if (event.type === 'comments_updated') {
        setCommentsMap(await loadLocalCommentsMap());
      } else if (event.type === 'messages_updated') {
        setMessages(await loadMessagesForUser(currentUserId));
        setAccounts(await listPublicAccounts());
      } else if (event.type === 'stories_updated') {
        setStories(await loadActiveStories());
      } else if (event.type === 'notifications_updated') {
        setNotifications(await loadNotificationsForUser(currentUserId));
      } else if (event.type === 'bookmarks_updated') {
        setBookmarkedIds(loadUserBookmarks(currentUserId));
      } else if (event.type === 'friends_updated') {
        setFriendRequests(loadFriendRequestsForUser(currentUserId));
        setAllFriendRequests(loadAllFriendRequests());
        setAccounts(await listPublicAccounts());
      } else if (event.type === 'admin_updated') {
        const [nextPosts, nextComments, nextAccounts, nextStories] = await Promise.all([
          loadLocalPosts(),
          loadLocalCommentsMap(),
          listPublicAccounts(),
          loadActiveStories(),
        ]);
        setPosts(nextPosts);
        setCommentsMap(nextComments);
        setAccounts(nextAccounts);
        setStories(nextStories);
        setFriendRequests(loadFriendRequestsForUser(currentUserId));
        setAllFriendRequests(loadAllFriendRequests());
        const activeUser = await getActiveLocalUser();
        if (activeUser && isMasterAdmin(activeUser)) {
          setAdminSettings(loadAdminSettings());
          setAdminAuditLog(loadAdminAuditLog(activeUser));
          setAdminTotalMessages(countAllMessagesForAdmin(activeUser));
        } else if (activeUser && activeUser.suspended) {
          signOutLocalAccount();
          setCurrentUser(null);
          setActiveTab('feed');
        }
      } else if (event.type === 'profile_updated') {
        const [nextPosts, nextComments, nextAccounts, nextStories, nextNotifs] = await Promise.all([
          loadLocalPosts(),
          loadLocalCommentsMap(),
          listPublicAccounts(),
          loadActiveStories(),
          loadNotificationsForUser(currentUserId),
        ]);
        setPosts(nextPosts);
        setCommentsMap(nextComments);
        setAccounts(nextAccounts);
        setStories(nextStories);
        setNotifications(nextNotifs);
        if (event.userId === currentUserId) {
          const updatedUser = await getActiveLocalUser();
          if (updatedUser) setCurrentUser(updatedUser);
        }
      }
    });

    // Periodically prune expired 24-hour stories while the tab stays open
    const expiryTimer = window.setInterval(() => {
      loadActiveStories().then(setStories);
    }, 60_000);

    return () => {
      unsubscribe();
      window.clearInterval(expiryTimer);
    };
  }, [currentUserId, refreshFeedData]);

  const handleAuthSubmit = async (payload: AuthSubmitPayload) => {
    setAuthSubmitting(true);
    setAuthError(null);
    try {
      const user =
        authMode === 'signup'
          ? await registerLocalAccount(payload.name, payload.email, payload.password, {
              rememberMe: payload.rememberMe,
              avatarDataUrl: payload.avatarDataUrl,
              lang,
            })
          : await loginLocalAccount(payload.email, payload.password, payload.name, {
              rememberMe: payload.rememberMe,
              lang,
            });
      setCurrentUser(user);
      showToast(authMode === 'signup' ? t.toastSignedUp : t.toastLoggedIn);
    } catch (err) {
      const msg = err instanceof Error ? err.message : t.toastAuthError;
      setAuthError(msg);
      showToast(msg);
    } finally {
      setAuthSubmitting(false);
    }
  };

  const syncRemoteProfilePatch = useCallback(
    async (patch: {
      name?: string;
      bio?: string;
      work?: string;
      location?: string;
      mood?: string;
      coverStyle?: StoryBgStyle;
      avatarUrl?: string | null;
      coverUrl?: string | null;
    }) => {
      if (!auth.currentUser) return;
      try {
        await authFetch('/api/profile', {
          method: 'PATCH',
          body: JSON.stringify(patch),
        });
      } catch {
        // Keep local update responsive even if offline or standalone HTML preview
      }
    },
    []
  );

  const handleGoogleSignIn = async () => {
    setAuthSubmitting(true);
    setAuthError(null);
    try {
      const cred = await signInWithGoogle();
      let remoteUser: {
        uid: string;
        name?: string;
        bio?: string;
        work?: string;
        location?: string;
        mood?: string;
        avatarUrl?: string | null;
        coverUrl?: string | null;
        coverStyle?: StoryBgStyle;
      } = {
        uid: cred.user.uid,
        name: cred.user.displayName ?? undefined,
        avatarUrl: cred.user.photoURL ?? null,
      };
      try {
        const res = await authFetch('/api/me');
        if (res.ok) {
          const data = (await res.json()) as { user?: typeof remoteUser };
          if (data.user) remoteUser = { ...remoteUser, ...data.user };
        }
      } catch {
        // Fallback gracefully if backend API is not reachable (e.g. standalone HTML preview)
      }
      const synced = await syncRemoteAccountToLocal({
        ...remoteUser,
        email: cred.user.email ?? '',
      });
      setCurrentUser(synced);
      showToast(t.toastLoggedIn);
    } catch {
      setAuthError(t.googleSignInErr);
      showToast(t.googleSignInErr);
    } finally {
      setAuthSubmitting(false);
    }
  };

  const handleLogout = () => {
    signOutLocalAccount();
    logOutFirebase().catch(() => {});
    setCurrentUser(null);
    setPosts([]);
    setReactionsMap({});
    setCommentsMap({});
    setMessages([]);
    setFriendRequests([]);
    setNotifications([]);
    setViewingProfileUserId(null);
    setStories([]);
    setCreateStoryOpen(false);
    setStoryViewerIndex(null);
    setSelectedPeerId(null);
    setActiveTab('feed');
    setFeedFilter('all');
    setActiveCall(null);
    setAvatarPickerOpen(false);
    setAdminAuditLog([]);
    setAdminTotalMessages(0);
    showToast(t.toastLoggedOut);
  };

  const clearPostDraft = () => {
    setDraftPreviewUrl(null);
    setDraftPreviewBytes(null);
    if (postInputRef.current) postInputRef.current.value = '';
  };

  const closeCreateModal = () => {
    if (publishing) return;
    setCreateModalOpen(false);
  };

  const handlePostImageSelected = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const compressed = await compressImageFile(file, 960, 0.78);
      setDraftPreviewUrl(compressed.dataUrl);
      setDraftPreviewBytes(compressed.sizeBytes);
      setCreateModalOpen(true);
    } catch {
      showToast(t.toastImagePrepErr);
    } finally {
      e.target.value = '';
    }
  };

  const handlePublishPost = async () => {
    if (!currentUser) return;
    if (!draftContent.trim() && !draftPreviewUrl) {
      showToast(t.toastNeedTextOrPhoto);
      return;
    }

    setPublishing(true);
    try {
      const created = await createLocalPost(currentUser, draftContent, draftPreviewUrl);
      setPosts((prev) => [created, ...prev]);
      setDraftContent('');
      clearPostDraft();
      setCreateModalOpen(false);
      showToast(t.toastPostPublished);
    } catch {
      showToast(t.toastPostFailed);
    } finally {
      setPublishing(false);
    }
  };

  const handleDeletePost = async (post: PostItem) => {
    if (!currentUser) return;
    setDeletingIds((prev) => new Set(prev).add(post.id));
    try {
      await deleteLocalPost(currentUser.id, post);
      setPosts((prev) => prev.filter((p) => p.id !== post.id));
      setReactionsMap((prev) => {
        const next = { ...prev };
        delete next[post.id];
        return next;
      });
      setCommentsMap((prev) => {
        const next = { ...prev };
        delete next[post.id];
        return next;
      });
      showToast(t.toastPostDeleted);
    } catch {
      showToast(t.toastPostDeleteErr);
    } finally {
      setDeletingIds((prev) => {
        const next = new Set(prev);
        next.delete(post.id);
        return next;
      });
    }
  };

  const handleReactPost = (post: PostItem, reaction: PostReactionType) => {
    if (!currentUser) return;
    const { reactionsMap: updated, applied } = setLocalPostReaction(
      post.id,
      currentUser.id,
      reaction
    );
    setReactionsMap(updated);
    if (applied && post.user_id !== currentUser.id) {
      const notif = createLocalNotification({
        recipientId: post.user_id,
        actor: currentUser,
        type: 'reaction',
        targetId: post.id,
        preview: post.content,
        emoji: POST_REACTION_MAP[applied].emoji,
      });
      if (notif) setNotifications((prev) => [notif, ...prev]);
    }
  };

  const handleAddComment = async (postId: string, content: string): Promise<boolean> => {
    if (!currentUser) return false;
    try {
      const created = await addLocalComment(postId, currentUser, content);
      setCommentsMap((prev) => ({
        ...prev,
        [postId]: [...(prev[postId] ?? []), created],
      }));
      const targetPost = posts.find((p) => p.id === postId);
      if (targetPost && targetPost.user_id !== currentUser.id) {
        createLocalNotification({
          recipientId: targetPost.user_id,
          actor: currentUser,
          type: 'comment',
          targetId: postId,
          preview: content,
        });
      }
      return true;
    } catch {
      showToast(t.commentFailed);
      return false;
    }
  };

  const handleDeleteComment = (postId: string, commentId: string) => {
    if (!currentUser) return;
    deleteLocalComment(postId, commentId, currentUser.id);
    setCommentsMap((prev) => ({
      ...prev,
      [postId]: (prev[postId] ?? []).filter((c) => c.id !== commentId),
    }));
    showToast(t.commentDeleted);
  };

  const handleSendMessage = async (
    recipientId: string,
    options: SendMessageOptions
  ): Promise<boolean> => {
    if (!currentUser) return false;
    try {
      const sent = await sendLocalMessage(currentUser, recipientId, options);
      setMessages((prev) => [...prev, sent]);
      return true;
    } catch {
      showToast(t.messageSendErr);
      return false;
    }
  };

  const handleEndCall = async (durationSeconds: number) => {
    const call = activeCall;
    setActiveCall(null);
    if (!call || !currentUser) return;
    await handleSendMessage(call.peer.id, {
      callType: 'audio',
      callDuration: durationSeconds,
    });
    showToast(t.callEnded);
  };

  const handleReactMessage = (messageId: string, emoji: string) => {
    if (!currentUser) return;
    toggleLocalMessageReaction(messageId, currentUser.id, emoji);
    setMessages((prev) =>
      prev.map((m) => {
        if (m.id !== messageId) return m;
        const reactions = { ...(m.reactions ?? {}) };
        if (reactions[currentUser.id] === emoji) {
          delete reactions[currentUser.id];
        } else {
          reactions[currentUser.id] = emoji;
        }
        return { ...m, reactions };
      })
    );
  };

  const handleDeleteMessage = async (messageId: string) => {
    if (!currentUser) return;
    const removed = await deleteLocalMessage(messageId, currentUser.id);
    if (removed) {
      setMessages((prev) => prev.filter((m) => m.id !== messageId));
      showToast(t.messageDeleted);
    }
  };

  const handleMarkConversationRead = useCallback(
    (peerId: string) => {
      if (!currentUser) return;
      const changed = markConversationAsRead(currentUser.id, peerId);
      if (changed) {
        setMessages((prev) =>
          prev.map((m) => {
            if (m.recipient_id !== currentUser.id || m.sender_id !== peerId) return m;
            if ((m.read_by ?? []).includes(currentUser.id)) return m;
            return { ...m, read_by: [...(m.read_by ?? []), currentUser.id] };
          })
        );
      }
    },
    [currentUser]
  );

  const handleAvatarSelected = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const compressed = await compressImageFile(file, 400, 0.82);
      setAvatarDraftPreview(compressed.dataUrl);
    } catch {
      showToast(t.toastAvatarPrepErr);
    } finally {
      e.target.value = '';
    }
  };

  const handleSaveProfile = async (details: EditProfileDraft) => {
    if (!currentUser) return;
    setSavingProfile(true);
    setEditProfileError(null);
    try {
      const { user: updatedUser } = await updateLocalProfile(
        currentUser,
        details.name,
        details.bio,
        avatarDraftPreview,
        false,
        {
          work: details.work,
          location: details.location,
          mood: details.mood,
          coverStyle: details.coverStyle,
        }
      );
      setCurrentUser(updatedUser);
      setAvatarDraftPreview(null);
      setEditProfileDraft(null);
      setReturnToEditAfterAvatar(false);
      setEditModalOpen(false);
      void syncRemoteProfilePatch({
        name: updatedUser.name,
        bio: updatedUser.bio,
        work: updatedUser.work,
        location: updatedUser.location,
        mood: updatedUser.mood,
        coverStyle: updatedUser.cover_style,
        avatarUrl: avatarDraftPreview ?? undefined,
      });
      await refreshFeedData(false, updatedUser.id);
      showToast(t.toastProfileSaved);
    } catch {
      setEditProfileError(t.profileSaveError);
      showToast(t.profileSaveError);
    } finally {
      setSavingProfile(false);
    }
  };

  const handleSaveAvatarOnly = async (dataUrl: string | null, resetToDefault = false) => {
    if (!currentUser) return;
    setSavingProfile(true);
    try {
      const { user: updatedUser } = await updateLocalProfile(
        currentUser,
        currentUser.name,
        currentUser.bio,
        dataUrl,
        resetToDefault
      );
      setCurrentUser(updatedUser);
      setAvatarDraftPreview(null);
      setAvatarPickerOpen(false);
      void syncRemoteProfilePatch({
        avatarUrl: resetToDefault ? null : updatedUser.avatar,
      });
      await refreshFeedData(false, updatedUser.id);
      showToast(t.toastPhotoUpdated);
      if (returnToEditAfterAvatar) {
        setReturnToEditAfterAvatar(false);
        setEditModalOpen(true);
      }
    } catch {
      showToast(t.toastProfileErr);
    } finally {
      setSavingProfile(false);
    }
  };

  const handleSaveCoverOnly = async (payload: CoverSavePayload) => {
    if (!currentUser) return;
    setSavingProfile(true);
    try {
      const { user: updatedUser } = await updateLocalProfile(
        currentUser,
        currentUser.name,
        currentUser.bio,
        null,
        false,
        {
          coverStyle: payload.coverStyle,
          newCoverDataUrl: payload.dataUrl,
          resetCover: payload.resetCover,
        }
      );
      setCurrentUser(updatedUser);
      setEditProfileDraft((prev) =>
        prev ? { ...prev, coverStyle: payload.coverStyle } : prev
      );
      setCoverPickerOpen(false);
      void syncRemoteProfilePatch({
        coverStyle: payload.coverStyle,
        coverUrl: payload.resetCover ? null : updatedUser.cover_url ?? undefined,
      });
      await refreshFeedData(false, updatedUser.id);
      showToast(
        payload.resetCover && !payload.dataUrl ? t.toastCoverRemoved : t.toastCoverUpdated
      );
      if (returnToEditAfterCover) {
        setReturnToEditAfterCover(false);
        setEditModalOpen(true);
      }
    } catch {
      showToast(t.toastProfileErr);
    } finally {
      setSavingProfile(false);
    }
  };

  const handleToggleBookmark = (postId: string) => {
    if (!currentUser) return;
    const { saved, bookmarks } = toggleLocalBookmark(currentUser.id, postId);
    setBookmarkedIds(bookmarks);
    showToast(saved ? t.toastPostSaved : t.toastPostUnsaved);
  };

  const handleSendFriendRequest = (recipientId: string, note?: string) => {
    if (!currentUser) return;
    try {
      sendFriendRequest(currentUser.id, recipientId, note);
      setFriendRequests(loadFriendRequestsForUser(currentUser.id));
      setAllFriendRequests(loadAllFriendRequests());
      createLocalNotification({
        recipientId,
        actor: currentUser,
        type: 'friend_request',
        targetId: currentUser.id,
        preview: note,
      });
      showToast(t.toastRequestSent);
    } catch {
      showToast(t.messageSendErr);
    }
  };

  const handleAcceptFriendRequest = (requestId: string) => {
    if (!currentUser) return;
    const accepted = acceptFriendRequest(requestId, currentUser.id);
    if (accepted) {
      setFriendRequests(loadFriendRequestsForUser(currentUser.id));
      setAllFriendRequests(loadAllFriendRequests());
      createLocalNotification({
        recipientId: accepted.from_user_id,
        actor: currentUser,
        type: 'friend_accept',
        targetId: currentUser.id,
      });
      showToast(t.toastRequestAccepted);
    }
  };

  const handleDeclineFriendRequest = (requestId: string) => {
    if (!currentUser) return;
    if (declineFriendRequest(requestId, currentUser.id)) {
      setFriendRequests(loadFriendRequestsForUser(currentUser.id));
      setAllFriendRequests(loadAllFriendRequests());
      showToast(t.toastRequestDeclined);
    }
  };

  const handleCancelFriendRequest = (requestId: string) => {
    if (!currentUser) return;
    if (cancelFriendRequest(requestId, currentUser.id)) {
      setFriendRequests(loadFriendRequestsForUser(currentUser.id));
      setAllFriendRequests(loadAllFriendRequests());
      showToast(t.toastRequestCanceled);
    }
  };

  const handleUnfriend = (peerId: string) => {
    if (!currentUser) return;
    if (unfriendPeer(currentUser.id, peerId)) {
      setFriendRequests(loadFriendRequestsForUser(currentUser.id));
      setAllFriendRequests(loadAllFriendRequests());
      showToast(t.toastUnfriended);
    }
  };

  const handlePublishStory = async (payload: {
    caption: string;
    imageDataUrl: string | null;
    bgStyle: StoryBgStyle;
  }) => {
    if (!currentUser) return;
    setPublishingStory(true);
    try {
      const created = await createLocalStory(currentUser, payload);
      setStories((prev) => [...prev, created]);
      setCreateStoryOpen(false);
      showToast(t.toastStoryPublished);
    } catch {
      showToast(t.toastStoryFailed);
    } finally {
      setPublishingStory(false);
    }
  };

  const handleMarkStoryViewed = useCallback(
    (storyId: string) => {
      if (!currentUser) return;
      const changed = markStoryViewed(storyId, currentUser.id);
      if (changed) {
        setStories((prev) =>
          prev.map((s) =>
            s.id === storyId && !s.viewed_by.includes(currentUser.id)
              ? { ...s, viewed_by: [...s.viewed_by, currentUser.id] }
              : s
          )
        );
      }
    },
    [currentUser]
  );

  const handleReactStory = (storyId: string, emoji: string) => {
    if (!currentUser) return;
    const targetStory = stories.find((s) => s.id === storyId);
    const wasSame = targetStory?.reactions?.[currentUser.id] === emoji;
    reactToStory(storyId, currentUser.id, emoji);
    setStories((prev) =>
      prev.map((s) => {
        if (s.id !== storyId) return s;
        const reactions = { ...(s.reactions ?? {}) };
        if (reactions[currentUser.id] === emoji) {
          delete reactions[currentUser.id];
        } else {
          reactions[currentUser.id] = emoji;
        }
        return { ...s, reactions };
      })
    );
    if (targetStory && !wasSame && targetStory.user_id !== currentUser.id) {
      createLocalNotification({
        recipientId: targetStory.user_id,
        actor: currentUser,
        type: 'story_reaction',
        targetId: storyId,
        preview: targetStory.caption,
        emoji,
      });
    }
    showToast(t.toastStoryReacted);
  };

  const handleDeleteStory = async (story: StoryItem) => {
    if (!currentUser) return;
    const removed = await deleteLocalStory(story.id, currentUser.id);
    if (removed) {
      setStories((prev) => prev.filter((s) => s.id !== story.id));
      showToast(t.toastStoryDeleted);
    }
  };

  const handleReplyStoryInChat = (userId: string) => {
    setSelectedPeerId(userId);
    setActiveTab('messenger');
  };

  const handleOpenProfile = (userId: string) => {
    setViewingProfileUserId(currentUser && userId === currentUser.id ? null : userId);
    setActiveTab('profile');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleOpenMyProfile = () => {
    setViewingProfileUserId(null);
    setActiveTab('profile');
  };

  const handleMarkNotificationRead = (id: string) => {
    if (!currentUser) return;
    if (markNotificationRead(id, currentUser.id)) {
      setNotifications((prev) => prev.map((n) => (n.id === id ? { ...n, read: true } : n)));
    }
  };

  const handleMarkAllNotificationsRead = () => {
    if (!currentUser) return;
    if (markAllNotificationsRead(currentUser.id)) {
      setNotifications((prev) => prev.map((n) => ({ ...n, read: true })));
    }
  };

  const handleSelectNotification = (n: NotificationItem) => {
    if (n.type === 'friend_request' || n.type === 'friend_accept') {
      handleOpenProfile(n.actor_id);
    } else {
      setActiveTab('feed');
      setFeedFilter('all');
    }
  };

  const handleCloseStoryViewer = useCallback(() => {
    setStoryViewerIndex(null);
  }, []);

  const isAdmin = isMasterAdmin(currentUser);
  const safeActiveTab: AppTab = !isAdmin && activeTab === 'admin' ? 'feed' : activeTab;

  const syncAdminMetrics = useCallback(
    (actor: LocalUser | null) => {
      if (!actor || !isMasterAdmin(actor)) return;
      setAdminSettings(loadAdminSettings());
      setAdminAuditLog(loadAdminAuditLog(actor));
      setAdminTotalMessages(countAllMessagesForAdmin(actor));
    },
    []
  );

  const handleAdminToggleSuspended = (targetUserId: string, suspended: boolean) => {
    if (!currentUser || !isAdmin) return;
    try {
      adminToggleUserSuspended(currentUser, targetUserId, suspended);
      refreshFeedData(false, currentUser.id);
      syncAdminMetrics(currentUser);
      showToast(suspended ? t.adminToastSuspended : t.adminToastUnsuspended);
    } catch {
      showToast(t.adminActionFailed);
    }
  };

  const handleAdminDeleteUser = async (targetUserId: string) => {
    if (!currentUser || !isAdmin) return;
    try {
      await adminDeleteUserAccount(currentUser, targetUserId);
      await refreshFeedData(false, currentUser.id);
      syncAdminMetrics(currentUser);
      showToast(t.adminToastUserDeleted);
    } catch {
      showToast(t.adminActionFailed);
    }
  };

  const handleAdminDeletePost = async (post: PostItem) => {
    if (!currentUser || !isAdmin) return;
    try {
      await adminDeleteAnyPost(currentUser, post);
      await refreshFeedData(false, currentUser.id);
      syncAdminMetrics(currentUser);
      showToast(t.adminToastPostDeleted);
    } catch {
      showToast(t.adminActionFailed);
    }
  };

  const handleAdminDeleteStory = async (storyId: string) => {
    if (!currentUser || !isAdmin) return;
    try {
      await adminDeleteAnyStory(currentUser, storyId);
      setStories(await loadActiveStories());
      syncAdminMetrics(currentUser);
      showToast(t.adminToastStoryDeleted);
    } catch {
      showToast(t.adminActionFailed);
    }
  };

  const handleAdminPruneStories = async () => {
    if (!currentUser || !isAdmin) return;
    try {
      const removed = await adminPruneExpiredStories(currentUser);
      setStories(await loadActiveStories());
      syncAdminMetrics(currentUser);
      showToast(`${removed} ${t.adminToastStoriesPruned}`);
    } catch {
      showToast(t.adminActionFailed);
    }
  };

  const handleAdminDeleteComment = (postId: string, commentId: string) => {
    if (!currentUser || !isAdmin) return;
    try {
      adminDeleteAnyComment(currentUser, postId, commentId);
      setCommentsMap((prev) => ({
        ...prev,
        [postId]: (prev[postId] ?? []).filter((c) => c.id !== commentId),
      }));
      syncAdminMetrics(currentUser);
      showToast(t.adminToastCommentDeleted);
    } catch {
      showToast(t.adminActionFailed);
    }
  };

  const handleAdminUpdateSettings = (patch: Partial<AdminSettings>) => {
    if (!currentUser || !isAdmin) return;
    try {
      const updated = updateAdminSettings(currentUser, patch);
      setAdminSettings(updated);
      syncAdminMetrics(currentUser);
      showToast(t.adminToastSettingsSaved);
    } catch {
      showToast(t.adminActionFailed);
    }
  };

  const handleAdminExportBackup = () => {
    if (!currentUser || !isAdmin) return;
    try {
      const json = adminExportBackupJson(currentUser);
      const blob = new Blob([json], { type: 'application/json;charset=utf-8' });
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = `chatbc-backup-${new Date().toISOString().slice(0, 10)}.json`;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      URL.revokeObjectURL(url);
      syncAdminMetrics(currentUser);
      showToast(t.adminToastBackupExported);
    } catch {
      showToast(t.adminActionFailed);
    }
  };

  const handleAdminClearAudit = () => {
    if (!currentUser || !isAdmin) return;
    try {
      clearAdminAuditLog(currentUser);
      setAdminAuditLog([]);
      showToast(t.adminToastAuditCleared);
    } catch {
      showToast(t.adminActionFailed);
    }
  };

  const profile = useMemo(
    () => (currentUser ? userToProfileMeta(currentUser) : null),
    [currentUser]
  );

  const viewingUser = useMemo(() => {
    if (!currentUser) return null;
    if (!viewingProfileUserId || viewingProfileUserId === currentUser.id) {
      return currentUser;
    }
    const found = accounts.find((a) => a.id === viewingProfileUserId);
    if (found) return found;
    // Fallback from posts/comments if account isn't hydrated yet
    const samplePost = posts.find((p) => p.user_id === viewingProfileUserId);
    if (samplePost) {
      return {
        id: samplePost.user_id,
        email: '',
        name: samplePost.author_name,
        bio: '',
        avatar: samplePost.author_avatar || profile?.avatar || '',
        created_at: samplePost.created_at,
      } satisfies LocalUser;
    }
    return currentUser;
  }, [currentUser, viewingProfileUserId, accounts, posts, profile?.avatar]);

  const viewingProfileMeta = useMemo(
    () => (viewingUser ? userToProfileMeta(viewingUser) : null),
    [viewingUser]
  );

  const viewingProfilePosts = useMemo(
    () => (viewingUser ? posts.filter((p) => p.user_id === viewingUser.id) : []),
    [posts, viewingUser]
  );

  const viewingFriendship = useMemo(() => {
    if (!currentUser || !viewingUser || viewingUser.id === currentUser.id) {
      return { status: 'friends' as const, request: null };
    }
    return getFriendshipRelation(currentUser.id, viewingUser.id, friendRequests);
  }, [currentUser, viewingUser, friendRequests]);

  const storyGroups = useMemo(
    () => (currentUser ? groupStoriesByUser(stories, currentUser.id) : []),
    [stories, currentUser]
  );

  const myPosts = useMemo(
    () => (currentUser ? posts.filter((p) => p.user_id === currentUser.id) : []),
    [posts, currentUser]
  );

  const totalLikesCount = useMemo(
    () =>
      Object.values(reactionsMap).reduce((sum, map) => sum + Object.keys(map).length, 0),
    [reactionsMap]
  );

  const totalCommentsCount = useMemo(
    () => Object.values(commentsMap).reduce((sum, list) => sum + list.length, 0),
    [commentsMap]
  );

  const unreadMessagesCount = useMemo(() => {
    if (!currentUser) return 0;
    return messages.filter(
      (m) =>
        m.recipient_id === currentUser.id &&
        m.sender_id !== currentUser.id &&
        !(m.read_by ?? []).includes(currentUser.id)
    ).length;
  }, [messages, currentUser]);

  const incomingRequestsCount = useMemo(() => {
    if (!currentUser) return 0;
    return friendRequests.filter(
      (r) => r.to_user_id === currentUser.id && r.status === 'pending'
    ).length;
  }, [friendRequests, currentUser]);

  const friendsCount = useMemo(() => {
    if (!currentUser) return 0;
    return friendRequests.filter((r) => r.status === 'accepted').length;
  }, [friendRequests, currentUser]);

  const messengerBadgeCount = unreadMessagesCount + incomingRequestsCount;

  const bookmarkedSet = useMemo(() => new Set(bookmarkedIds), [bookmarkedIds]);

  const savedPosts = useMemo(() => {
    if (bookmarkedIds.length === 0) return [];
    const byId = new Map<string, PostItem>();
    for (const p of posts) byId.set(p.id, p);
    return bookmarkedIds
      .map((id) => byId.get(id))
      .filter((p): p is PostItem => Boolean(p));
  }, [bookmarkedIds, posts]);

  const visiblePosts =
    feedFilter === 'mine' ? myPosts : feedFilter === 'saved' ? savedPosts : posts;

  if (booting) {
    return (
      <div className="min-h-screen bg-[#F0F2F5] dark:bg-slate-950 flex flex-col items-center justify-center gap-3 text-[#65676B] dark:text-slate-400">
        <Loader2 className="w-7 h-7 animate-spin text-[#1877F2]" aria-hidden="true" />
        <p className="text-sm font-medium">{t.booting}</p>
      </div>
    );
  }

  if (!currentUser || !profile) {
    return (
      <>
        <AuthScreen
          authMode={authMode}
          submitting={authSubmitting}
          error={authError}
          isDark={isDark}
          lang={lang}
          t={t}
          onToggleTheme={toggleTheme}
          onToggleLanguage={toggleLanguage}
          onModeChange={(mode) => {
            setAuthMode(mode);
            setAuthError(null);
          }}
          onClearError={() => setAuthError(null)}
          onSubmit={handleAuthSubmit}
          onGoogleSignIn={handleGoogleSignIn}
        />
        {toast && (
          <div
            role="status"
            aria-live="polite"
            className="fixed bottom-6 left-1/2 -translate-x-1/2 z-50 max-w-[90vw] bg-[#1C1E21] dark:bg-slate-800 text-white text-xs font-medium px-4 py-2.5 rounded-xl shadow-lg animate-toast-in text-center"
          >
            {toast}
          </div>
        )}
      </>
    );
  }

  return (
    <div className="min-h-screen bg-[#F0F2F5] dark:bg-slate-950 text-[#050505] dark:text-slate-100 flex flex-col transition-colors">
      <input
        ref={postInputRef}
        type="file"
        accept="image/*"
        className="hidden"
        onChange={handlePostImageSelected}
      />
      <input
        ref={avatarInputRef}
        type="file"
        accept="image/*"
        className="hidden"
        onChange={handleAvatarSelected}
      />

      {/* Top Bar */}
      <header className="sticky top-0 z-30 h-14 bg-white/95 dark:bg-slate-900/95 backdrop-blur-md border-b border-[#E4E6EB] dark:border-slate-800 transition-colors">
        <div className="h-full max-w-6xl mx-auto px-3 sm:px-4 flex items-center justify-between gap-4">
          <button
            type="button"
            onClick={() => setActiveTab('feed')}
            className="text-lg font-bold tracking-tight text-[#1877F2] whitespace-nowrap shrink-0 flex items-center gap-2 cursor-pointer"
          >
            <MessageSquareText className="w-5 h-5" aria-hidden="true" />
            <span>{t.brand}</span>
          </button>

          <nav className="hidden md:flex items-center gap-6 text-sm font-semibold">
            <button
              type="button"
              onClick={() => setActiveTab('feed')}
              className={`min-h-[40px] px-1 border-b-2 transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                activeTab === 'feed'
                  ? 'border-[#1877F2] text-[#1877F2]'
                  : 'border-transparent text-[#65676B] dark:text-slate-400 hover:text-[#050505] dark:hover:text-slate-100'
              }`}
            >
              {t.navHome}
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('messenger')}
              className={`min-h-[40px] px-1 border-b-2 transition-colors cursor-pointer whitespace-nowrap shrink-0 flex items-center gap-1.5 ${
                activeTab === 'messenger'
                  ? 'border-[#1877F2] text-[#1877F2]'
                  : 'border-transparent text-[#65676B] dark:text-slate-400 hover:text-[#050505] dark:hover:text-slate-100'
              }`}
            >
              <span>{t.navMessenger}</span>
              {messengerBadgeCount > 0 && (
                <span className="min-w-[18px] h-[18px] px-1 rounded-full bg-[#DC2626] text-white text-[10px] font-bold flex items-center justify-center tabular-nums">
                  {messengerBadgeCount}
                </span>
              )}
            </button>
            <button
              type="button"
              onClick={handleOpenMyProfile}
              className={`min-h-[40px] px-1 border-b-2 transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                safeActiveTab === 'profile'
                  ? 'border-[#1877F2] text-[#1877F2]'
                  : 'border-transparent text-[#65676B] dark:text-slate-400 hover:text-[#050505] dark:hover:text-slate-100'
              }`}
            >
              {t.navProfile}
            </button>
            {isAdmin && (
              <button
                type="button"
                onClick={() => setActiveTab('admin')}
                className={`min-h-[40px] px-1 border-b-2 transition-colors cursor-pointer whitespace-nowrap shrink-0 flex items-center gap-1.5 ${
                  safeActiveTab === 'admin'
                    ? 'border-[#1877F2] text-[#1877F2]'
                    : 'border-transparent text-[#65676B] dark:text-slate-400 hover:text-[#050505] dark:hover:text-slate-100'
                }`}
              >
                <ShieldCheck className="w-4 h-4" aria-hidden="true" />
                <span>{t.navAdminShort}</span>
              </button>
            )}
          </nav>

          <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
            <NotificationsMenu
              notifications={notifications}
              lang={lang}
              t={t}
              onMarkRead={handleMarkNotificationRead}
              onMarkAllRead={handleMarkAllNotificationsRead}
              onSelectNotification={handleSelectNotification}
            />
            <LanguageToggle lang={lang} onToggle={toggleLanguage} />
            <ThemeToggle isDark={isDark} onToggle={toggleTheme} t={t} />
            <button
              type="button"
              disabled={syncing}
              onClick={() => refreshFeedData(true)}
              aria-label={t.sync}
              className="hidden sm:flex min-h-[40px] px-3 py-2 bg-[#F0F2F5] hover:bg-[#E4E6EB] dark:bg-slate-800 dark:hover:bg-slate-700 text-[#050505] dark:text-slate-100 rounded-xl text-xs font-semibold items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap shrink-0 disabled:opacity-60"
            >
              <RefreshCw
                className={`w-3.5 h-3.5 ${syncing ? 'animate-spin' : ''}`}
                aria-hidden="true"
              />
              {t.sync}
            </button>
            <button
              type="button"
              onClick={handleOpenMyProfile}
              aria-label={t.openProfile}
              title={t.navProfile}
              className="min-w-[40px] min-h-[40px] rounded-full flex items-center justify-center shrink-0 cursor-pointer"
            >
              <SafeAvatar
                src={profile.avatar}
                name={profile.name}
                className={`w-8 h-8 border-2 ${
                  activeTab === 'profile'
                    ? 'border-[#1877F2]'
                    : 'border-[#E4E6EB] dark:border-slate-700'
                }`}
              />
            </button>
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main className="flex-1 w-full max-w-6xl mx-auto px-3 sm:px-4 pt-3 sm:pt-4 pb-20 md:pb-8">
        {safeActiveTab === 'admin' && isAdmin ? (
          <AdminPanel
            currentUser={currentUser}
            accounts={accounts}
            posts={posts}
            stories={stories}
            commentsMap={commentsMap}
            totalMessages={adminTotalMessages}
            friendRequestsCount={allFriendRequests.length}
            settings={adminSettings}
            auditLog={adminAuditLog}
            lang={lang}
            t={t}
            onRefresh={() => refreshFeedData(true, currentUser.id)}
            onOpenProfile={handleOpenProfile}
            onMessageUser={(uid) => {
              setSelectedPeerId(uid);
              setActiveTab('messenger');
            }}
            onToggleUserSuspended={handleAdminToggleSuspended}
            onDeleteUser={handleAdminDeleteUser}
            onDeletePost={handleAdminDeletePost}
            onDeleteStory={handleAdminDeleteStory}
            onPruneStories={handleAdminPruneStories}
            onDeleteComment={handleAdminDeleteComment}
            onUpdateSettings={handleAdminUpdateSettings}
            onExportBackup={handleAdminExportBackup}
            onClearAudit={handleAdminClearAudit}
            onOpenImage={(url, alt) => setLightbox({ url, alt })}
          />
        ) : safeActiveTab === 'messenger' ? (
          <MessengerView
            currentUser={currentUser}
            accounts={accounts}
            messages={messages}
            friendRequests={friendRequests}
            lang={lang}
            t={t}
            selectedPeerId={selectedPeerId}
            onSelectPeer={setSelectedPeerId}
            onSendMessage={handleSendMessage}
            onStartCall={(peer) => setActiveCall({ peer })}
            onReactMessage={handleReactMessage}
            onDeleteMessage={handleDeleteMessage}
            onMarkRead={handleMarkConversationRead}
            onSendFriendRequest={handleSendFriendRequest}
            onAcceptFriendRequest={handleAcceptFriendRequest}
            onDeclineFriendRequest={handleDeclineFriendRequest}
            onCancelFriendRequest={handleCancelFriendRequest}
            onUnfriend={handleUnfriend}
            onPickPhotoError={showToast}
            onCompressPhoto={async (file) => (await compressImageFile(file, 960, 0.78)).dataUrl}
            onOpenImage={(url, alt) => setLightbox({ url, alt })}
            onOpenProfile={handleOpenProfile}
          />
        ) : (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
            {/* Left Rail */}
            <aside className="hidden lg:block lg:col-span-3 sticky top-[72px] space-y-4">
              <div className="bg-white dark:bg-slate-900 rounded-2xl border border-[#E4E6EB] dark:border-slate-800 p-4 space-y-4 transition-colors">
                <button
                  type="button"
                  onClick={handleOpenMyProfile}
                  className="w-full flex items-center gap-3 text-left cursor-pointer group"
                >
                  <SafeAvatar src={profile.avatar} name={profile.name} className="w-11 h-11" />
                  <div className="min-w-0">
                    <p className="text-sm font-bold text-[#050505] dark:text-slate-100 truncate group-hover:text-[#1877F2] transition-colors">
                      {profile.name}
                    </p>
                    <p className="text-xs text-[#65676B] dark:text-slate-400 truncate">
                      {currentUser.mood || currentUser.location || t.profileMemberTag}
                    </p>
                  </div>
                </button>

                <div className="border-t border-[#E4E6EB] dark:border-slate-800 pt-3 space-y-1">
                  <button
                    type="button"
                    onClick={() => setActiveTab('feed')}
                    className={`w-full min-h-[42px] px-3 rounded-xl text-sm font-semibold flex items-center gap-2.5 transition-colors cursor-pointer ${
                      activeTab === 'feed'
                        ? 'bg-[#E7F3FF] dark:bg-blue-950/50 text-[#1877F2] dark:text-blue-400'
                        : 'text-[#050505] dark:text-slate-200 hover:bg-[#F0F2F5] dark:hover:bg-slate-800'
                    }`}
                  >
                    <Home className="w-4 h-4" aria-hidden="true" />
                    {t.navHome}
                  </button>
                  <button
                    type="button"
                    onClick={() => setActiveTab('messenger')}
                    className="w-full min-h-[42px] px-3 rounded-xl text-sm font-semibold flex items-center justify-between text-[#050505] dark:text-slate-200 hover:bg-[#F0F2F5] dark:hover:bg-slate-800 transition-colors cursor-pointer"
                  >
                    <span className="flex items-center gap-2.5">
                      <MessageCircle className="w-4 h-4" aria-hidden="true" />
                      {t.navMessenger}
                    </span>
                    {messengerBadgeCount > 0 && (
                      <span className="min-w-[20px] h-5 px-1.5 rounded-full bg-[#DC2626] text-white text-[11px] font-bold flex items-center justify-center tabular-nums">
                        {messengerBadgeCount}
                      </span>
                    )}
                  </button>
                  <button
                    type="button"
                    onClick={handleOpenMyProfile}
                    className={`w-full min-h-[42px] px-3 rounded-xl text-sm font-semibold flex items-center gap-2.5 transition-colors cursor-pointer ${
                      safeActiveTab === 'profile'
                        ? 'bg-[#E7F3FF] dark:bg-blue-950/50 text-[#1877F2] dark:text-blue-400'
                        : 'text-[#050505] dark:text-slate-200 hover:bg-[#F0F2F5] dark:hover:bg-slate-800'
                    }`}
                  >
                    <UserCircle className="w-4 h-4" aria-hidden="true" />
                    {t.navProfile}
                  </button>
                  {isAdmin && (
                    <button
                      type="button"
                      onClick={() => setActiveTab('admin')}
                      className={`w-full min-h-[42px] px-3 rounded-xl text-sm font-semibold flex items-center gap-2.5 transition-colors cursor-pointer ${
                        safeActiveTab === 'admin'
                          ? 'bg-[#E7F3FF] dark:bg-blue-950/50 text-[#1877F2] dark:text-blue-400'
                          : 'text-[#050505] dark:text-slate-200 hover:bg-[#F0F2F5] dark:hover:bg-slate-800'
                      }`}
                    >
                      <ShieldCheck className="w-4 h-4" aria-hidden="true" />
                      {t.navAdmin}
                    </button>
                  )}
                </div>

                <button
                  type="button"
                  onClick={() => setCreateModalOpen(true)}
                  className="w-full min-h-[44px] px-4 py-2.5 bg-[#1877F2] hover:bg-[#166FE5] text-white rounded-xl text-sm font-semibold flex items-center justify-center gap-2 transition-colors cursor-pointer"
                >
                  <PenSquare className="w-4 h-4" aria-hidden="true" />
                  {t.navNewPost}
                </button>
              </div>

              <button
                type="button"
                onClick={handleLogout}
                className="w-full min-h-[42px] px-4 bg-white dark:bg-slate-900 hover:bg-[#FEF2F2] dark:hover:bg-red-950/40 border border-[#E4E6EB] dark:border-slate-800 text-[#DC2626] dark:text-red-400 rounded-2xl text-xs font-semibold flex items-center justify-center gap-2 transition-colors cursor-pointer"
              >
                <LogOut className="w-4 h-4" aria-hidden="true" />
                {t.navLogout}
              </button>
            </aside>

            {/* Center Column */}
            <div className="lg:col-span-6 space-y-4 min-w-0">
              {activeTab === 'feed' ? (
                <>
                  <StoryBar
                    currentUserId={currentUser.id}
                    currentProfile={profile}
                    storyGroups={storyGroups}
                    lang={lang}
                    t={t}
                    onCreateStory={() => setCreateStoryOpen(true)}
                    onOpenGroup={(idx) => setStoryViewerIndex(idx)}
                  />

                  <section className="bg-white dark:bg-slate-900 rounded-2xl border border-[#E4E6EB] dark:border-slate-800 p-3.5 sm:p-4 flex items-center gap-3 transition-colors">
                    <button
                      type="button"
                      onClick={handleOpenMyProfile}
                      aria-label={t.openProfile}
                      className="shrink-0 cursor-pointer"
                    >
                      <SafeAvatar src={profile.avatar} name={profile.name} className="w-10 h-10" />
                    </button>
                    <button
                      type="button"
                      onClick={() => setCreateModalOpen(true)}
                      className="flex-1 min-h-[44px] px-4 bg-[#F0F2F5] dark:bg-slate-800 hover:bg-[#E4E6EB] dark:hover:bg-slate-700 rounded-full text-left text-sm text-[#65676B] dark:text-slate-400 truncate transition-colors cursor-pointer"
                    >
                      {t.whatsOnMind}
                    </button>
                    <button
                      type="button"
                      onClick={() => postInputRef.current?.click()}
                      aria-label={t.uploadImage}
                      className="min-w-[44px] min-h-[44px] rounded-full bg-[#F0FDF4] dark:bg-emerald-950/50 hover:bg-[#DCFCE7] dark:hover:bg-emerald-950/70 text-[#16A34A] dark:text-emerald-400 flex items-center justify-center transition-colors cursor-pointer shrink-0"
                    >
                      <ImagePlus className="w-5 h-5" aria-hidden="true" />
                    </button>
                  </section>

                  <div className="flex items-center justify-between gap-3 px-0.5">
                    <div className="flex items-center gap-1 p-1 bg-white dark:bg-slate-900 border border-[#E4E6EB] dark:border-slate-800 rounded-xl text-xs font-semibold overflow-x-auto no-scrollbar">
                      <button
                        type="button"
                        onClick={() => setFeedFilter('all')}
                        className={`min-h-[36px] px-3.5 rounded-lg transition-colors cursor-pointer whitespace-nowrap tabular-nums ${
                          feedFilter === 'all'
                            ? 'bg-[#1877F2] text-white'
                            : 'text-[#65676B] dark:text-slate-400 hover:text-[#050505] dark:hover:text-slate-100'
                        }`}
                      >
                        {t.allPosts} ({posts.length})
                      </button>
                      <button
                        type="button"
                        onClick={() => setFeedFilter('mine')}
                        className={`min-h-[36px] px-3.5 rounded-lg transition-colors cursor-pointer whitespace-nowrap tabular-nums ${
                          feedFilter === 'mine'
                            ? 'bg-[#1877F2] text-white'
                            : 'text-[#65676B] dark:text-slate-400 hover:text-[#050505] dark:hover:text-slate-100'
                        }`}
                      >
                        {t.myPosts} ({myPosts.length})
                      </button>
                      <button
                        type="button"
                        onClick={() => setFeedFilter('saved')}
                        className={`min-h-[36px] px-3.5 rounded-lg transition-colors cursor-pointer whitespace-nowrap tabular-nums flex items-center gap-1.5 ${
                          feedFilter === 'saved'
                            ? 'bg-[#1877F2] text-white'
                            : 'text-[#65676B] dark:text-slate-400 hover:text-[#050505] dark:hover:text-slate-100'
                        }`}
                      >
                        <Bookmark
                          className="w-3.5 h-3.5"
                          fill={feedFilter === 'saved' ? 'currentColor' : 'none'}
                          aria-hidden="true"
                        />
                        {t.savedPosts} ({savedPosts.length})
                      </button>
                    </div>
                  </div>

                  {feedFilter === 'all' && (
                    <FeedFriendsPanel
                      currentUserId={currentUser.id}
                      accounts={accounts}
                      friendRequests={friendRequests}
                      allFriendRequests={allFriendRequests}
                      lang={lang}
                      t={t}
                      onOpenProfile={handleOpenProfile}
                      onSendFriendRequest={(uid) => handleSendFriendRequest(uid)}
                      onAcceptFriendRequest={handleAcceptFriendRequest}
                      onDeclineFriendRequest={handleDeclineFriendRequest}
                      onCancelFriendRequest={handleCancelFriendRequest}
                    />
                  )}

                  {loadingPosts ? (
                    <div className="space-y-4">
                      {[0, 1].map((idx) => (
                        <div
                          key={idx}
                          className="bg-white dark:bg-slate-900 rounded-2xl border border-[#E4E6EB] dark:border-slate-800 p-4 space-y-3 animate-pulse"
                        >
                          <div className="flex items-center gap-3">
                            <div className="w-10 h-10 rounded-full bg-[#E4E6EB] dark:bg-slate-700" />
                            <div className="space-y-2 flex-1">
                              <div className="h-3 w-32 bg-[#E4E6EB] dark:bg-slate-700 rounded" />
                              <div className="h-2.5 w-20 bg-[#F0F2F5] dark:bg-slate-800 rounded" />
                            </div>
                          </div>
                          <div className="h-3.5 w-5/6 bg-[#F0F2F5] dark:bg-slate-800 rounded" />
                          <div className="h-3.5 w-2/3 bg-[#F0F2F5] dark:bg-slate-800 rounded" />
                        </div>
                      ))}
                    </div>
                  ) : visiblePosts.length === 0 ? (
                    <div className="bg-white dark:bg-slate-900 rounded-2xl border border-[#E4E6EB] dark:border-slate-800 py-14 px-5 text-center space-y-3">
                      {feedFilter === 'saved' ? (
                        <Bookmark
                          className="w-9 h-9 text-[#1877F2] mx-auto opacity-80"
                          aria-hidden="true"
                        />
                      ) : (
                        <MessageSquareText
                          className="w-9 h-9 text-[#1877F2] mx-auto opacity-80"
                          aria-hidden="true"
                        />
                      )}
                      <div className="space-y-1">
                        <h2 className="text-base font-bold text-[#050505] dark:text-slate-100">
                          {feedFilter === 'saved'
                            ? t.noSavedPostsTitle
                            : feedFilter === 'mine'
                              ? t.noMyPostsTitle
                              : t.noPostsTitle}
                        </h2>
                        <p className="text-xs text-[#65676B] dark:text-slate-400">
                          {feedFilter === 'saved' ? t.noSavedPostsSub : t.noPostsSub}
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() =>
                          feedFilter === 'saved' ? setFeedFilter('all') : setCreateModalOpen(true)
                        }
                        className="min-h-[44px] px-5 py-2.5 bg-[#1877F2] hover:bg-[#166FE5] text-white rounded-xl text-xs font-semibold cursor-pointer"
                      >
                        {feedFilter === 'saved' ? t.browseFeedBtn : t.writeFirstPost}
                      </button>
                    </div>
                  ) : (
                    <div className="space-y-4">
                      {visiblePosts.map((post) => {
                        const rel = getFriendshipRelation(
                          currentUser.id,
                          post.user_id,
                          friendRequests
                        );
                        return (
                          <PostCard
                            key={post.id}
                            post={post}
                            currentUserId={currentUser.id}
                            currentProfile={profile}
                            reactions={reactionsMap[post.id] ?? {}}
                            comments={commentsMap[post.id] ?? []}
                            deleting={deletingIds.has(post.id)}
                            bookmarked={bookmarkedSet.has(post.id)}
                            showFriendAction={true}
                            friendshipStatus={rel.status}
                            friendshipRequest={rel.request}
                            lang={lang}
                            t={t}
                            onReact={handleReactPost}
                            onToggleBookmark={handleToggleBookmark}
                            onSendFriendRequest={(uid) => handleSendFriendRequest(uid)}
                            onAcceptFriendRequest={handleAcceptFriendRequest}
                            onCancelFriendRequest={handleCancelFriendRequest}
                            onAddComment={handleAddComment}
                            onDeleteComment={handleDeleteComment}
                            onDelete={handleDeletePost}
                            onOpenImage={(url, alt) => setLightbox({ url, alt })}
                            onOpenProfile={handleOpenProfile}
                          />
                        );
                      })}
                    </div>
                  )}
                </>
              ) : (
                viewingUser &&
                viewingProfileMeta && (
                  <ProfileView
                    currentUserId={currentUser.id}
                    currentProfile={profile}
                    viewingUserId={viewingUser.id}
                    joinedAt={viewingUser.created_at}
                    friendsCount={
                      viewingUser.id === currentUser.id
                        ? friendsCount
                        : getFriendIdsForUser(viewingUser.id, allFriendRequests).length
                    }
                    profile={viewingProfileMeta}
                    posts={viewingProfilePosts}
                    savedPosts={savedPosts}
                    bookmarkedIds={bookmarkedSet}
                    accounts={accounts}
                    friendRequests={friendRequests}
                    allFriendRequests={allFriendRequests}
                    reactionsMap={reactionsMap}
                    commentsMap={commentsMap}
                    deletingIds={deletingIds}
                    friendshipStatus={viewingFriendship.status}
                    friendshipRequest={viewingFriendship.request}
                    lang={lang}
                    t={t}
                    onBack={() => {
                      setViewingProfileUserId(null);
                      setActiveTab('feed');
                    }}
                    onEditProfile={() => {
                      setAvatarDraftPreview(null);
                      setEditProfileDraft(null);
                      setEditProfileError(null);
                      setReturnToEditAfterAvatar(false);
                      setEditModalOpen(true);
                    }}
                    onOpenAvatarPicker={() => {
                      setReturnToEditAfterAvatar(false);
                      setAvatarPickerOpen(true);
                    }}
                    onOpenCoverPicker={() => {
                      setReturnToEditAfterCover(false);
                      setCoverPickerOpen(true);
                    }}
                    onOpenCreatePost={() => setCreateModalOpen(true)}
                    onPickPostImage={() => postInputRef.current?.click()}
                    onLogout={handleLogout}
                    onMessageUser={(uid) => {
                      setSelectedPeerId(uid);
                      setActiveTab('messenger');
                    }}
                    onSendFriendRequest={(uid) => handleSendFriendRequest(uid)}
                    onAcceptFriendRequest={handleAcceptFriendRequest}
                    onDeclineFriendRequest={handleDeclineFriendRequest}
                    onCancelFriendRequest={handleCancelFriendRequest}
                    onUnfriend={handleUnfriend}
                    onReactPost={handleReactPost}
                    onToggleBookmark={handleToggleBookmark}
                    onAddComment={handleAddComment}
                    onDeleteComment={handleDeleteComment}
                    onDeletePost={handleDeletePost}
                    onOpenImage={(url, alt) => setLightbox({ url, alt })}
                    onOpenProfile={handleOpenProfile}
                    onOpenAdminPanel={isAdmin ? () => setActiveTab('admin') : undefined}
                  />
                )
              )}
            </div>

            {/* Right Rail */}
            <aside className="hidden lg:block lg:col-span-3 sticky top-[72px] space-y-4">
              <div className="bg-white dark:bg-slate-900 rounded-2xl border border-[#E4E6EB] dark:border-slate-800 p-4 space-y-3 transition-colors">
                <h2 className="text-sm font-bold text-[#050505] dark:text-slate-100">
                  {t.feedSummary}
                </h2>
                <div className="space-y-1.5 text-xs text-[#65676B] dark:text-slate-400 tabular-nums">
                  <p>
                    {t.totalPosts}:{' '}
                    <strong className="text-[#050505] dark:text-slate-100">{posts.length}</strong>
                  </p>
                  <p>
                    {t.totalLikes}:{' '}
                    <strong className="text-[#050505] dark:text-slate-100">
                      {totalLikesCount}
                    </strong>
                  </p>
                  <p>
                    {t.totalComments}:{' '}
                    <strong className="text-[#050505] dark:text-slate-100">
                      {totalCommentsCount}
                    </strong>
                  </p>
                  <p>
                    {t.totalMessages}:{' '}
                    <strong className="text-[#050505] dark:text-slate-100">
                      {messages.length}
                    </strong>
                  </p>
                </div>
              </div>

              <div className="px-1 text-xs text-[#65676B] dark:text-slate-500 leading-relaxed">
                {t.sidebarFooter}
              </div>
            </aside>
          </div>
        )}
      </main>

      {/* Mobile Bottom Tab Bar */}
      <nav
        aria-label={t.primaryNavLabel}
        className="md:hidden fixed bottom-0 left-0 right-0 z-30 bg-white/95 dark:bg-slate-900/95 backdrop-blur-md border-t border-[#E4E6EB] dark:border-slate-800 pb-safe transition-colors"
      >
        <div className={isAdmin ? 'cb-mobile-nav-4' : 'grid grid-cols-3 h-14 items-center'}>
          <button
            type="button"
            onClick={() => setActiveTab('feed')}
            className={`h-full flex flex-col items-center justify-center gap-0.5 text-[11px] font-semibold transition-colors cursor-pointer ${
              safeActiveTab === 'feed' ? 'text-[#1877F2]' : 'text-[#65676B] dark:text-slate-400'
            }`}
          >
            <Home className="w-5 h-5" aria-hidden="true" />
            <span>{t.navFeedShort}</span>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('messenger')}
            className={`relative h-full flex flex-col items-center justify-center gap-0.5 text-[11px] font-semibold transition-colors cursor-pointer ${
              safeActiveTab === 'messenger' ? 'text-[#1877F2]' : 'text-[#65676B] dark:text-slate-400'
            }`}
          >
            <span className="relative">
              <MessageCircle className="w-5 h-5" aria-hidden="true" />
              {messengerBadgeCount > 0 && (
                <span className="absolute -top-1 -right-2 min-w-[16px] h-4 px-1 rounded-full bg-[#DC2626] text-white text-[9px] font-bold flex items-center justify-center tabular-nums">
                  {messengerBadgeCount}
                </span>
              )}
            </span>
            <span>{t.navMessengerShort}</span>
          </button>

          <button
            type="button"
            onClick={handleOpenMyProfile}
            className={`h-full flex flex-col items-center justify-center gap-0.5 text-[11px] font-semibold transition-colors cursor-pointer ${
              safeActiveTab === 'profile' ? 'text-[#1877F2]' : 'text-[#65676B] dark:text-slate-400'
            }`}
          >
            <UserCircle className="w-5 h-5" aria-hidden="true" />
            <span>{t.navProfile}</span>
          </button>

          {isAdmin && (
            <button
              type="button"
              onClick={() => setActiveTab('admin')}
              className={`h-full flex flex-col items-center justify-center gap-0.5 text-[11px] font-semibold transition-colors cursor-pointer ${
                safeActiveTab === 'admin' ? 'text-[#1877F2]' : 'text-[#65676B] dark:text-slate-400'
              }`}
            >
              <ShieldCheck className="w-5 h-5" aria-hidden="true" />
              <span>{t.navAdminShort}</span>
            </button>
          )}
        </div>
      </nav>

      {/* Modals */}
      <CreatePostModal
        open={createModalOpen}
        profile={profile}
        content={draftContent}
        previewUrl={draftPreviewUrl}
        previewBytes={draftPreviewBytes}
        publishing={publishing}
        t={t}
        onContentChange={setDraftContent}
        onPickImage={() => postInputRef.current?.click()}
        onClearImage={clearPostDraft}
        onClose={closeCreateModal}
        onSubmit={handlePublishPost}
      />

      {editModalOpen && (
        <EditProfileModal
          profile={profile}
          draft={editProfileDraft}
          avatarPreview={avatarDraftPreview}
          coverPreview={profile.cover_url}
          saving={savingProfile}
          error={editProfileError}
          t={t}
          onDraftChange={setEditProfileDraft}
          onPickAvatar={(currentDraft) => {
            setEditProfileDraft(currentDraft);
            setReturnToEditAfterAvatar(true);
            setEditModalOpen(false);
            setAvatarPickerOpen(true);
          }}
          onPickCover={(currentDraft) => {
            setEditProfileDraft(currentDraft);
            setReturnToEditAfterCover(true);
            setEditModalOpen(false);
            setCoverPickerOpen(true);
          }}
          onClose={() => {
            if (savingProfile) return;
            setEditModalOpen(false);
            setEditProfileDraft(null);
            setEditProfileError(null);
            setReturnToEditAfterAvatar(false);
            setReturnToEditAfterCover(false);
            setAvatarDraftPreview(null);
          }}
          onSave={handleSaveProfile}
        />
      )}

      <AvatarPickerModal
        open={avatarPickerOpen}
        currentAvatar={profile.avatar}
        userName={profile.name}
        saving={savingProfile}
        t={t}
        onClose={() => {
          if (savingProfile) return;
          setAvatarPickerOpen(false);
          if (returnToEditAfterAvatar) {
            setReturnToEditAfterAvatar(false);
            setEditModalOpen(true);
          }
        }}
        onSave={handleSaveAvatarOnly}
        onError={showToast}
      />

      <CoverPickerModal
        open={coverPickerOpen}
        currentCoverUrl={profile.cover_url}
        currentCoverStyle={profile.cover_style ?? 'royal'}
        userAvatar={profile.avatar}
        userName={profile.name}
        saving={savingProfile}
        t={t}
        onClose={() => {
          if (savingProfile) return;
          setCoverPickerOpen(false);
          if (returnToEditAfterCover) {
            setReturnToEditAfterCover(false);
            setEditModalOpen(true);
          }
        }}
        onSave={handleSaveCoverOnly}
        onError={showToast}
      />

      <CreateStoryModal
        open={createStoryOpen}
        saving={publishingStory}
        t={t}
        onClose={() => {
          if (publishingStory) return;
          setCreateStoryOpen(false);
        }}
        onPublish={handlePublishStory}
        onError={showToast}
      />

      {storyViewerIndex !== null && storyGroups.length > 0 && (
        <StoryViewerModal
          groups={storyGroups}
          initialGroupIndex={storyViewerIndex}
          currentUserId={currentUser.id}
          lang={lang}
          t={t}
          onClose={handleCloseStoryViewer}
          onMarkViewed={handleMarkStoryViewed}
          onReact={handleReactStory}
          onDelete={handleDeleteStory}
          onReplyInChat={handleReplyStoryInChat}
        />
      )}

      {/* Lightbox */}
      {lightbox && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={t.lightboxLabel}
          onClick={() => setLightbox(null)}
          className="fixed inset-0 z-50 bg-black/90 flex items-center justify-center p-4"
        >
          <button
            type="button"
            onClick={() => setLightbox(null)}
            aria-label={t.close}
            className="absolute top-4 right-4 min-w-[44px] min-h-[44px] rounded-full bg-white/15 hover:bg-white/25 text-white flex items-center justify-center cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
          <img
            src={lightbox.url}
            alt={lightbox.alt}
            referrerPolicy="no-referrer"
            onClick={(e) => e.stopPropagation()}
            className="max-w-full max-h-[88vh] rounded-xl object-contain"
          />
        </div>
      )}

      {/* Active Audio Call Modal */}
      {activeCall && (
        <CallModal
          peer={activeCall.peer}
          t={t}
          onEnd={handleEndCall}
          onNotify={showToast}
        />
      )}

      {/* Toast */}
      {toast && (
        <div
          role="status"
          aria-live="polite"
          className="fixed bottom-20 md:bottom-6 left-1/2 -translate-x-1/2 z-50 max-w-[90vw] bg-[#1C1E21] dark:bg-slate-800 text-white text-xs font-medium px-4 py-2.5 rounded-xl shadow-lg animate-toast-in text-center"
        >
          {toast}
        </div>
      )}
    </div>
  );
}
