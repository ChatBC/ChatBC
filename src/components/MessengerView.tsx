import { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  Bookmark,
  Check,
  CheckCheck,
  ImagePlus,
  Loader2,
  MessageCircle,
  Mic,
  Phone,
  Reply,
  Search,
  Send,
  Smile,
  SquarePen,
  ThumbsUp,
  Trash2,
  UserCheck,
  UserMinus,
  UserPlus,
  Users,
  X,
} from 'lucide-react';
import type { TranslationDict } from '../lib/i18n';
import {
  formatDuration,
  formatMessageTime,
  formatRelativeTime,
  isSafeAudioUrl,
} from '../lib/media';
import {
  getConversationId,
  getFriendshipRelation,
  type SendMessageOptions,
} from '../lib/localStore';
import type {
  ChatMessage,
  ConversationSummary,
  FriendRequest,
  Language,
  LocalUser,
  MessageReplyRef,
  MessengerTab,
} from '../types';
import { SafeAvatar, SafePostImage } from './SafeImage';
import { VoiceMessagePlayer } from './VoiceMessagePlayer';

const QUICK_REACTIONS = ['👍', '❤️', '😂', '😮', '🔥'];

function pickSupportedAudioMime(): string {
  if (typeof MediaRecorder === 'undefined') return '';
  const candidates = [
    'audio/webm;codecs=opus',
    'audio/webm',
    'audio/mp4',
    'audio/ogg;codecs=opus',
    'audio/ogg',
  ];
  for (const mime of candidates) {
    if (typeof MediaRecorder.isTypeSupported === 'function' && MediaRecorder.isTypeSupported(mime)) {
      return mime;
    }
  }
  return '';
}

function blobToDataUrl(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') resolve(reader.result);
      else reject(new Error('Failed to read audio'));
    };
    reader.onerror = () => reject(new Error('Failed to read audio'));
    reader.readAsDataURL(blob);
  });
}

interface MessengerViewProps {
  currentUser: LocalUser;
  accounts: LocalUser[];
  messages: ChatMessage[];
  friendRequests: FriendRequest[];
  lang: Language;
  t: TranslationDict;
  selectedPeerId: string | null;
  onSelectPeer: (peerId: string | null) => void;
  onSendMessage: (recipientId: string, options: SendMessageOptions) => Promise<boolean>;
  onStartCall: (peer: LocalUser) => void;
  onReactMessage: (messageId: string, emoji: string) => void;
  onDeleteMessage: (messageId: string) => void;
  onMarkRead: (peerId: string) => void;
  onSendFriendRequest: (recipientId: string, note?: string) => void;
  onAcceptFriendRequest: (requestId: string) => void;
  onDeclineFriendRequest: (requestId: string) => void;
  onCancelFriendRequest: (requestId: string) => void;
  onUnfriend: (peerId: string) => void;
  onPickPhotoError: (msg: string) => void;
  onCompressPhoto: (file: File) => Promise<string>;
  onOpenImage: (url: string, alt: string) => void;
  onOpenProfile?: (userId: string) => void;
}

export function MessengerView({
  currentUser,
  accounts,
  messages,
  friendRequests,
  lang,
  t,
  selectedPeerId,
  onSelectPeer,
  onSendMessage,
  onStartCall,
  onReactMessage,
  onDeleteMessage,
  onMarkRead,
  onSendFriendRequest,
  onAcceptFriendRequest,
  onDeclineFriendRequest,
  onCancelFriendRequest,
  onUnfriend,
  onPickPhotoError,
  onCompressPhoto,
  onOpenImage,
  onOpenProfile,
}: MessengerViewProps) {
  const [search, setSearch] = useState('');
  const [leftTab, setLeftTab] = useState<MessengerTab>('chats');
  const [peopleFilter, setPeopleFilter] = useState<'all' | 'friends' | 'pending'>('all');
  const [noteTargetUserId, setNoteTargetUserId] = useState<string | null>(null);
  const [requestNote, setRequestNote] = useState('');
  const [draftText, setDraftText] = useState('');
  const [draftImage, setDraftImage] = useState<string | null>(null);
  const [replyingTo, setReplyingTo] = useState<MessageReplyRef | null>(null);
  const [highlightedMsgId, setHighlightedMsgId] = useState<string | null>(null);
  const [sending, setSending] = useState(false);
  const [reactionTargetId, setReactionTargetId] = useState<string | null>(null);
  const [recording, setRecording] = useState(false);
  const [recordingSeconds, setRecordingSeconds] = useState(0);

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const endRef = useRef<HTMLDivElement | null>(null);
  const recorderRef = useRef<MediaRecorder | null>(null);
  const recordStreamRef = useRef<MediaStream | null>(null);
  const recordChunksRef = useRef<BlobPart[]>([]);
  const recordTimerRef = useRef<number | null>(null);
  const recordSecondsRef = useRef(0);
  const discardRecordingRef = useRef(false);
  const activePeerIdRef = useRef<string | null>(selectedPeerId);

  useEffect(() => {
    activePeerIdRef.current = selectedPeerId;
  }, [selectedPeerId]);

  const stopRecorderCleanup = () => {
    if (recordTimerRef.current) {
      window.clearInterval(recordTimerRef.current);
      recordTimerRef.current = null;
    }
    if (recordStreamRef.current) {
      recordStreamRef.current.getTracks().forEach((tr) => tr.stop());
      recordStreamRef.current = null;
    }
    recorderRef.current = null;
    recordChunksRef.current = [];
    setRecording(false);
    setRecordingSeconds(0);
    recordSecondsRef.current = 0;
  };

  useEffect(() => {
    return () => {
      discardRecordingRef.current = true;
      if (recorderRef.current && recorderRef.current.state !== 'inactive') {
        recorderRef.current.stop();
      }
      stopRecorderCleanup();
    };
  }, []);

  const savedNotesPeer: LocalUser = useMemo(
    () => ({
      ...currentUser,
      name: t.savedNotesName,
      bio: t.savedNotesHint,
    }),
    [currentUser, t.savedNotesHint, t.savedNotesName]
  );

  const peerDirectory = useMemo(() => {
    const others = accounts.filter((a) => a.id !== currentUser.id);
    return [savedNotesPeer, ...others];
  }, [accounts, currentUser.id, savedNotesPeer]);

  const conversations = useMemo<ConversationSummary[]>(() => {
    const map = new Map<string, ConversationSummary>();

    for (const peer of peerDirectory) {
      const convId = getConversationId(currentUser.id, peer.id);
      const threadMsgs = messages.filter((m) => m.conversation_id === convId);
      if (threadMsgs.length === 0 && peer.id !== currentUser.id) continue;

      const lastMessage =
        threadMsgs.length > 0 ? threadMsgs[threadMsgs.length - 1] : null;
      const unreadCount = threadMsgs.filter(
        (m) =>
          m.recipient_id === currentUser.id &&
          m.sender_id !== currentUser.id &&
          !(m.read_by ?? []).includes(currentUser.id)
      ).length;

      map.set(peer.id, { peer, lastMessage, unreadCount });
    }

    // Include selected peer even if no messages yet
    if (selectedPeerId && !map.has(selectedPeerId)) {
      const peer = peerDirectory.find((p) => p.id === selectedPeerId);
      if (peer) {
        map.set(peer.id, { peer, lastMessage: null, unreadCount: 0 });
      }
    }

    return Array.from(map.values()).sort((a, b) => {
      const ta = a.lastMessage ? new Date(a.lastMessage.created_at).getTime() : 0;
      const tb = b.lastMessage ? new Date(b.lastMessage.created_at).getTime() : 0;
      if (tb !== ta) return tb - ta;
      if (a.peer.id === currentUser.id) return -1;
      return 1;
    });
  }, [peerDirectory, messages, currentUser.id, selectedPeerId]);

  const filteredConversations = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return conversations;
    return conversations.filter(
      (c) =>
        c.peer.name.toLowerCase().includes(q) ||
        (c.lastMessage?.text ?? '').toLowerCase().includes(q)
    );
  }, [conversations, search]);

  const otherAccounts = useMemo(
    () => accounts.filter((a) => a.id !== currentUser.id),
    [accounts, currentUser.id]
  );

  const incomingRequests = useMemo(
    () =>
      friendRequests
        .filter((r) => r.to_user_id === currentUser.id && r.status === 'pending')
        .map((req) => ({
          req,
          peer: otherAccounts.find((u) => u.id === req.from_user_id) ?? null,
        }))
        .filter((item): item is { req: FriendRequest; peer: LocalUser } => item.peer !== null),
    [friendRequests, currentUser.id, otherAccounts]
  );

  const sentRequests = useMemo(
    () =>
      friendRequests
        .filter((r) => r.from_user_id === currentUser.id && r.status === 'pending')
        .map((req) => ({
          req,
          peer: otherAccounts.find((u) => u.id === req.to_user_id) ?? null,
        }))
        .filter((item): item is { req: FriendRequest; peer: LocalUser } => item.peer !== null),
    [friendRequests, currentUser.id, otherAccounts]
  );

  const filteredPeople = useMemo(() => {
    const q = search.trim().toLowerCase();
    return otherAccounts.filter((u) => {
      const matchesSearch =
        !q ||
        u.name.toLowerCase().includes(q) ||
        (u.location ?? '').toLowerCase().includes(q) ||
        (u.work ?? '').toLowerCase().includes(q);
      if (!matchesSearch) return false;
      const rel = getFriendshipRelation(currentUser.id, u.id, friendRequests).status;
      if (peopleFilter === 'friends') return rel === 'friends';
      if (peopleFilter === 'pending')
        return rel === 'incoming_pending' || rel === 'outgoing_pending';
      return true;
    });
  }, [otherAccounts, search, peopleFilter, currentUser.id, friendRequests]);

  const activePeer = useMemo(() => {
    if (!selectedPeerId) return null;
    return peerDirectory.find((p) => p.id === selectedPeerId) ?? null;
  }, [selectedPeerId, peerDirectory]);

  const activeMessages = useMemo(() => {
    if (!activePeer) return [];
    const convId = getConversationId(currentUser.id, activePeer.id);
    return messages.filter((m) => m.conversation_id === convId);
  }, [activePeer, currentUser.id, messages]);

  const activeRelation = useMemo(() => {
    if (!activePeer || activePeer.id === currentUser.id) {
      return { status: 'friends' as const, request: null };
    }
    return getFriendshipRelation(currentUser.id, activePeer.id, friendRequests);
  }, [activePeer, currentUser.id, friendRequests]);

  useEffect(() => {
    if (activePeer) {
      onMarkRead(activePeer.id);
    }
  }, [activePeer, activeMessages.length, onMarkRead]);

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' });
  }, [activeMessages.length, activePeer?.id]);

  useEffect(() => {
    setReplyingTo(null);
    if (recording && recorderRef.current && recorderRef.current.state !== 'inactive') {
      discardRecordingRef.current = true;
      recorderRef.current.stop();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedPeerId]);

  const handlePhotoChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const dataUrl = await onCompressPhoto(file);
      setDraftImage(dataUrl);
    } catch {
      onPickPhotoError(t.toastImagePrepErr);
    } finally {
      e.target.value = '';
    }
  };

  const handleSend = async (e?: React.FormEvent) => {
    e?.preventDefault();
    if (!activePeer || sending) return;
    const text = draftText.trim();
    if (!text && !draftImage) return;
    setSending(true);
    try {
      const ok = await onSendMessage(activePeer.id, {
        text,
        imageDataUrl: draftImage,
        replyTo: replyingTo,
      });
      if (ok) {
        setDraftText('');
        setDraftImage(null);
        setReplyingTo(null);
      }
    } finally {
      setSending(false);
    }
  };

  const handleSelectReply = (msg: ChatMessage) => {
    if (!activePeer) return;
    const isMine = msg.sender_id === currentUser.id;
    setReplyingTo({
      id: msg.id,
      sender_id: msg.sender_id,
      sender_name: isMine ? currentUser.name : activePeer.name,
      text: msg.text.slice(0, 120),
      has_image: Boolean(msg.image_url),
      has_audio: Boolean(msg.audio_url),
    });
    setReactionTargetId(null);
  };

  const scrollToMessage = (messageId: string) => {
    const el = document.getElementById(`chat-msg-${messageId}`);
    if (!el) return;
    el.scrollIntoView({ behavior: 'smooth', block: 'center' });
    setHighlightedMsgId(messageId);
    window.setTimeout(() => {
      setHighlightedMsgId((prev) => (prev === messageId ? null : prev));
    }, 1500);
  };

  const handleQuickLike = async () => {
    if (!activePeer || sending) return;
    setSending(true);
    try {
      await onSendMessage(activePeer.id, { text: '👍' });
    } finally {
      setSending(false);
    }
  };

  const handleStartRecording = async () => {
    if (!activePeer || sending || recording) return;
    if (
      typeof navigator === 'undefined' ||
      !navigator.mediaDevices?.getUserMedia ||
      typeof MediaRecorder === 'undefined'
    ) {
      onPickPhotoError(t.micDeniedErr);
      return;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const mimeType = pickSupportedAudioMime();
      const recorder = mimeType
        ? new MediaRecorder(stream, { mimeType })
        : new MediaRecorder(stream);

      recordStreamRef.current = stream;
      recorderRef.current = recorder;
      recordChunksRef.current = [];
      discardRecordingRef.current = false;
      recordSecondsRef.current = 0;

      recorder.ondataavailable = (ev) => {
        if (ev.data && ev.data.size > 0) {
          recordChunksRef.current.push(ev.data);
        }
      };

      recorder.onstop = async () => {
        const shouldDiscard = discardRecordingRef.current;
        const targetPeerId = activePeerIdRef.current;
        const recordedDuration = Math.max(1, recordSecondsRef.current);
        const rawMime = recorder.mimeType || mimeType || 'audio/webm';
        const baseMime = rawMime.split(';')[0] || 'audio/webm';
        const blob = new Blob(recordChunksRef.current, { type: baseMime });

        stopRecorderCleanup();

        if (shouldDiscard || !targetPeerId || blob.size === 0) return;

        setSending(true);
        try {
          const dataUrl = await blobToDataUrl(blob);
          const safeCandidate = isSafeAudioUrl(dataUrl) ? dataUrl : null;
          if (!safeCandidate) {
            onPickPhotoError(t.messageSendErr);
            return;
          }
          await onSendMessage(targetPeerId, {
            audioDataUrl: safeCandidate,
            audioDuration: recordedDuration,
          });
        } catch {
          onPickPhotoError(t.messageSendErr);
        } finally {
          setSending(false);
        }
      };

      recorder.start();
      setRecording(true);
      setRecordingSeconds(0);
      recordTimerRef.current = window.setInterval(() => {
        recordSecondsRef.current += 1;
        setRecordingSeconds(recordSecondsRef.current);
      }, 1000);
    } catch {
      stopRecorderCleanup();
      onPickPhotoError(t.micDeniedErr);
    }
  };

  const handleCancelRecording = () => {
    discardRecordingRef.current = true;
    if (recorderRef.current && recorderRef.current.state !== 'inactive') {
      recorderRef.current.stop();
    } else {
      stopRecorderCleanup();
    }
  };

  const handleStopAndSendRecording = () => {
    discardRecordingRef.current = false;
    if (recorderRef.current && recorderRef.current.state !== 'inactive') {
      recorderRef.current.stop();
    } else {
      stopRecorderCleanup();
    }
  };

  const lastOutgoingId = useMemo(() => {
    for (let i = activeMessages.length - 1; i >= 0; i -= 1) {
      if (activeMessages[i].sender_id === currentUser.id) return activeMessages[i].id;
    }
    return null;
  }, [activeMessages, currentUser.id]);

  const isSavedThread = activePeer?.id === currentUser.id;

  return (
    <section className="bg-white dark:bg-slate-900 rounded-2xl border border-[#E4E6EB] dark:border-slate-800 overflow-hidden grid grid-cols-1 md:grid-cols-12 h-[calc(100dvh-140px)] md:h-[calc(100vh-108px)] min-h-[480px] max-h-[780px] transition-colors">
      <input
        ref={fileInputRef}
        type="file"
        accept="image/*"
        className="hidden"
        onChange={handlePhotoChange}
      />

      {/* Left Pane: Conversation List */}
      <div
        className={`md:col-span-5 lg:col-span-4 border-r border-[#E4E6EB] dark:border-slate-800 flex flex-col min-h-0 ${
          activePeer ? 'hidden md:flex' : 'flex'
        }`}
      >
        <div className="p-4 border-b border-[#E4E6EB] dark:border-slate-800 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <h1 className="text-xl font-bold text-[#050505] dark:text-slate-100">
              {leftTab === 'requests'
                ? t.tabRequests
                : leftTab === 'people'
                  ? t.tabPeople
                  : t.messengerTitle}
            </h1>
            <button
              type="button"
              onClick={() => {
                setLeftTab((prev) => (prev === 'people' ? 'chats' : 'people'));
                setSearch('');
              }}
              aria-label={leftTab === 'people' ? t.close : t.newChat}
              title={leftTab === 'people' ? t.close : t.newChat}
              className="min-w-[40px] min-h-[40px] rounded-full bg-[#F0F2F5] dark:bg-slate-800 hover:bg-[#E4E6EB] dark:hover:bg-slate-700 text-[#050505] dark:text-slate-100 flex items-center justify-center transition-colors cursor-pointer shrink-0"
            >
              {leftTab === 'people' ? <X className="w-4 h-4" /> : <SquarePen className="w-4 h-4" />}
            </button>
          </div>

          <div className="relative">
            <Search
              className="w-4 h-4 text-[#65676B] dark:text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none"
              aria-hidden="true"
            />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder={t.messengerSearchPlaceholder}
              className="w-full min-h-[40px] pl-10 pr-3.5 bg-[#F0F2F5] dark:bg-slate-800 rounded-full text-sm text-[#050505] dark:text-slate-100 placeholder:text-[#65676B] dark:placeholder:text-slate-400 focus:ring-2 focus:ring-[#1877F2]/30 transition-colors"
            />
          </div>

          {/* 3-Tab Messenger Navigation: Chats / Requests / People */}
          <div className="grid grid-cols-3 gap-1 p-1 rounded-xl bg-[#F0F2F5] dark:bg-slate-800 text-[11px] font-semibold">
            <button
              type="button"
              onClick={() => setLeftTab('chats')}
              className={`min-h-[34px] rounded-lg flex items-center justify-center gap-1 transition-colors cursor-pointer whitespace-nowrap ${
                leftTab === 'chats'
                  ? 'bg-white dark:bg-slate-900 text-[#1877F2] dark:text-blue-400 shadow-xs'
                  : 'text-[#65676B] dark:text-slate-400 hover:text-[#050505] dark:hover:text-slate-100'
              }`}
            >
              <MessageCircle className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
              <span>{t.tabChats}</span>
            </button>
            <button
              type="button"
              onClick={() => setLeftTab('requests')}
              className={`min-h-[34px] rounded-lg flex items-center justify-center gap-1 transition-colors cursor-pointer whitespace-nowrap ${
                leftTab === 'requests'
                  ? 'bg-white dark:bg-slate-900 text-[#1877F2] dark:text-blue-400 shadow-xs'
                  : 'text-[#65676B] dark:text-slate-400 hover:text-[#050505] dark:hover:text-slate-100'
              }`}
            >
              <UserPlus className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
              <span>{t.tabRequests}</span>
              {incomingRequests.length > 0 && (
                <span className="min-w-[16px] h-4 px-1 rounded-full bg-[#DC2626] text-white text-[9px] font-bold flex items-center justify-center tabular-nums">
                  {incomingRequests.length}
                </span>
              )}
            </button>
            <button
              type="button"
              onClick={() => setLeftTab('people')}
              className={`min-h-[34px] rounded-lg flex items-center justify-center gap-1 transition-colors cursor-pointer whitespace-nowrap ${
                leftTab === 'people'
                  ? 'bg-white dark:bg-slate-900 text-[#1877F2] dark:text-blue-400 shadow-xs'
                  : 'text-[#65676B] dark:text-slate-400 hover:text-[#050505] dark:hover:text-slate-100'
              }`}
            >
              <Users className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
              <span>{t.tabPeople}</span>
            </button>
          </div>
        </div>

        <div className="flex-1 overflow-y-auto p-2 space-y-1">
          {leftTab === 'requests' ? (
            incomingRequests.length === 0 && sentRequests.length === 0 ? (
              <div className="py-12 px-4 text-center space-y-2.5">
                <UserPlus className="w-8 h-8 text-[#1877F2] mx-auto opacity-80" aria-hidden="true" />
                <p className="text-sm font-semibold text-[#050505] dark:text-slate-100">
                  {t.noRequestsTitle}
                </p>
                <p className="text-xs text-[#65676B] dark:text-slate-400">{t.noRequestsSub}</p>
                <button
                  type="button"
                  onClick={() => setLeftTab('people')}
                  className="min-h-[38px] px-4 rounded-full bg-[#E7F3FF] dark:bg-blue-950/50 text-[#1877F2] dark:text-blue-400 text-xs font-semibold cursor-pointer hover:bg-[#DBEAFE] dark:hover:bg-blue-950/70 transition-colors"
                >
                  {t.browsePeople}
                </button>
              </div>
            ) : (
              <div className="space-y-4 p-1">
                {incomingRequests.length > 0 && (
                  <div className="space-y-2">
                    <p className="text-[11px] font-bold uppercase tracking-wide text-[#65676B] dark:text-slate-400 px-2">
                      {t.incomingRequestsTitle} ({incomingRequests.length})
                    </p>
                    {incomingRequests.map(({ req, peer }) => (
                      <div
                        key={req.id}
                        className="p-3 rounded-xl bg-[#F8FAFC] dark:bg-slate-800/70 border border-[#E4E6EB] dark:border-slate-700/80 space-y-2.5"
                      >
                        <div className="flex items-center gap-3">
                          <SafeAvatar src={peer.avatar} name={peer.name} className="w-11 h-11" />
                          <div className="min-w-0 flex-1">
                            <p className="text-sm font-bold text-[#050505] dark:text-slate-100 truncate">
                              {peer.name}
                            </p>
                            <p className="text-[11px] text-[#65676B] dark:text-slate-400 tabular-nums">
                              {formatRelativeTime(req.created_at, lang)}
                            </p>
                          </div>
                        </div>
                        {req.note && (
                          <p className="text-xs text-[#050505] dark:text-slate-200 bg-white dark:bg-slate-900 rounded-lg px-2.5 py-1.5 border border-[#E4E6EB] dark:border-slate-700">
                            “{req.note}”
                          </p>
                        )}
                        <div className="flex items-center gap-2">
                          <button
                            type="button"
                            onClick={() => onAcceptFriendRequest(req.id)}
                            className="flex-1 min-h-[36px] px-3 rounded-lg bg-[#1877F2] hover:bg-[#166FE5] text-white text-xs font-semibold flex items-center justify-center gap-1 cursor-pointer transition-colors"
                          >
                            <Check className="w-3.5 h-3.5" aria-hidden="true" />
                            {t.confirmRequest}
                          </button>
                          <button
                            type="button"
                            onClick={() => onDeclineFriendRequest(req.id)}
                            className="flex-1 min-h-[36px] px-3 rounded-lg bg-[#E4E6EB] dark:bg-slate-700 hover:bg-[#D0D3D8] dark:hover:bg-slate-600 text-[#050505] dark:text-slate-100 text-xs font-semibold cursor-pointer transition-colors"
                          >
                            {t.deleteRequest}
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                )}

                {sentRequests.length > 0 && (
                  <div className="space-y-2">
                    <p className="text-[11px] font-bold uppercase tracking-wide text-[#65676B] dark:text-slate-400 px-2">
                      {t.sentRequestsTitle} ({sentRequests.length})
                    </p>
                    {sentRequests.map(({ req, peer }) => (
                      <div
                        key={req.id}
                        className="p-3 rounded-xl bg-white dark:bg-slate-800/50 border border-[#E4E6EB] dark:border-slate-800 flex items-center gap-3"
                      >
                        <SafeAvatar src={peer.avatar} name={peer.name} className="w-10 h-10" />
                        <div className="min-w-0 flex-1">
                          <p className="text-sm font-semibold text-[#050505] dark:text-slate-100 truncate">
                            {peer.name}
                          </p>
                          <p className="text-[11px] text-[#65676B] dark:text-slate-400">
                            {t.requestSent} · {formatRelativeTime(req.created_at, lang)}
                          </p>
                        </div>
                        <button
                          type="button"
                          onClick={() => onCancelFriendRequest(req.id)}
                          className="min-h-[34px] px-3 rounded-lg bg-[#F0F2F5] dark:bg-slate-700 hover:bg-[#FEF2F2] dark:hover:bg-red-950/50 text-[#65676B] dark:text-slate-200 hover:text-[#DC2626] dark:hover:text-red-400 text-xs font-semibold cursor-pointer shrink-0 transition-colors"
                        >
                          {t.cancelRequest}
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )
          ) : leftTab === 'people' ? (
            <div className="space-y-2 p-1">
              <div className="flex items-center gap-1 px-1 pb-1">
                {(['all', 'friends', 'pending'] as const).map((f) => (
                  <button
                    key={f}
                    type="button"
                    onClick={() => setPeopleFilter(f)}
                    className={`min-h-[30px] px-3 rounded-full text-[11px] font-semibold cursor-pointer transition-colors ${
                      peopleFilter === f
                        ? 'bg-[#1877F2] text-white'
                        : 'bg-[#F0F2F5] dark:bg-slate-800 text-[#65676B] dark:text-slate-400 hover:text-[#050505] dark:hover:text-slate-100'
                    }`}
                  >
                    {f === 'all' ? t.filterAll : f === 'friends' ? t.filterFriends : t.filterPending}
                  </button>
                ))}
              </div>

              {/* Quick Saved Notes entry */}
              {peopleFilter === 'all' && !search.trim() && (
                <button
                  type="button"
                  onClick={() => {
                    onSelectPeer(currentUser.id);
                    setLeftTab('chats');
                  }}
                  className="w-full min-h-[56px] px-3 py-2 rounded-xl flex items-center gap-3 hover:bg-[#F0F2F5] dark:hover:bg-slate-800 text-left transition-colors cursor-pointer"
                >
                  <div className="w-10 h-10 rounded-full bg-[#1877F2] text-white flex items-center justify-center shrink-0">
                    <Bookmark className="w-4 h-4" aria-hidden="true" />
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="text-sm font-semibold text-[#050505] dark:text-slate-100 truncate">
                      {t.savedNotesName}
                    </p>
                    <p className="text-xs text-[#65676B] dark:text-slate-400 truncate">
                      {t.savedNotesHint}
                    </p>
                  </div>
                </button>
              )}

              {filteredPeople.length === 0 ? (
                <p className="text-xs text-[#65676B] dark:text-slate-400 text-center py-8 px-4">
                  {t.noUsersFound}
                </p>
              ) : (
                filteredPeople.map((user) => {
                  const rel = getFriendshipRelation(currentUser.id, user.id, friendRequests);
                  const isAddingNote = noteTargetUserId === user.id;
                  return (
                    <div
                      key={user.id}
                      className="p-2.5 rounded-xl bg-white dark:bg-slate-800/40 border border-[#E4E6EB] dark:border-slate-800 space-y-2"
                    >
                      <div className="flex items-center gap-2.5">
                        <button
                          type="button"
                          onClick={() => onOpenProfile?.(user.id)}
                          aria-label={`${user.name} - ${t.viewProfile}`}
                          className="shrink-0 cursor-pointer rounded-full"
                        >
                          <SafeAvatar src={user.avatar} name={user.name} className="w-10 h-10" />
                        </button>
                        <div className="min-w-0 flex-1">
                          <button
                            type="button"
                            onClick={() => onOpenProfile?.(user.id)}
                            className="text-sm font-semibold text-[#050505] dark:text-slate-100 hover:text-[#1877F2] dark:hover:text-blue-400 truncate flex items-center gap-1 cursor-pointer transition-colors"
                          >
                            <span className="truncate">{user.name}</span>
                            {rel.status === 'friends' && (
                              <UserCheck
                                className="w-3.5 h-3.5 text-emerald-500 shrink-0"
                                aria-label={t.friendsBadge}
                              />
                            )}
                          </button>
                          <p className="text-[11px] text-[#65676B] dark:text-slate-400 truncate">
                            {user.location || user.work || t.profileMemberTag}
                          </p>
                        </div>
                        <button
                          type="button"
                          onClick={() => {
                            onSelectPeer(user.id);
                            setLeftTab('chats');
                          }}
                          aria-label={t.messageNow}
                          title={t.messageNow}
                          className="w-9 h-9 rounded-full bg-[#F0F2F5] dark:bg-slate-700 hover:bg-[#E7F3FF] dark:hover:bg-blue-950/60 text-[#1877F2] dark:text-blue-400 flex items-center justify-center shrink-0 cursor-pointer transition-colors"
                        >
                          <MessageCircle className="w-4 h-4" aria-hidden="true" />
                        </button>
                      </div>

                      {rel.status === 'none' && !isAddingNote && (
                        <button
                          type="button"
                          onClick={() => {
                            setNoteTargetUserId(user.id);
                            setRequestNote('');
                          }}
                          className="w-full min-h-[34px] px-3 rounded-lg bg-[#E7F3FF] dark:bg-blue-950/50 hover:bg-[#DBEAFE] dark:hover:bg-blue-950/70 text-[#1877F2] dark:text-blue-400 text-xs font-semibold flex items-center justify-center gap-1.5 cursor-pointer transition-colors"
                        >
                          <UserPlus className="w-3.5 h-3.5" aria-hidden="true" />
                          {t.addFriend}
                        </button>
                      )}

                      {rel.status === 'none' && isAddingNote && (
                        <div className="space-y-1.5 pt-0.5">
                          <input
                            type="text"
                            value={requestNote}
                            onChange={(e) => setRequestNote(e.target.value)}
                            maxLength={120}
                            placeholder={t.requestNotePlaceholder}
                            className="w-full min-h-[34px] px-3 rounded-lg bg-[#F0F2F5] dark:bg-slate-900 border border-[#E4E6EB] dark:border-slate-700 text-xs text-[#050505] dark:text-slate-100 placeholder:text-[#65676B] dark:placeholder:text-slate-400"
                          />
                          <div className="flex items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => {
                                onSendFriendRequest(user.id, requestNote);
                                setNoteTargetUserId(null);
                                setRequestNote('');
                              }}
                              className="flex-1 min-h-[32px] rounded-lg bg-[#1877F2] hover:bg-[#166FE5] text-white text-xs font-semibold cursor-pointer"
                            >
                              {t.sendRequestBtn}
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                setNoteTargetUserId(null);
                                setRequestNote('');
                              }}
                              className="min-h-[32px] px-3 rounded-lg bg-[#F0F2F5] dark:bg-slate-700 text-[#65676B] dark:text-slate-300 text-xs font-semibold cursor-pointer"
                            >
                              {t.cancel}
                            </button>
                          </div>
                        </div>
                      )}

                      {rel.status === 'outgoing_pending' && rel.request && (
                        <button
                          type="button"
                          onClick={() => onCancelFriendRequest(rel.request!.id)}
                          className="w-full min-h-[34px] px-3 rounded-lg bg-[#F0F2F5] dark:bg-slate-700 hover:bg-[#FEF2F2] dark:hover:bg-red-950/40 text-[#65676B] dark:text-slate-200 hover:text-[#DC2626] dark:hover:text-red-400 text-xs font-semibold cursor-pointer transition-colors"
                        >
                          {t.requestSent} · {t.cancelRequest}
                        </button>
                      )}

                      {rel.status === 'incoming_pending' && rel.request && (
                        <div className="flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => onAcceptFriendRequest(rel.request!.id)}
                            className="flex-1 min-h-[34px] px-2.5 rounded-lg bg-[#1877F2] hover:bg-[#166FE5] text-white text-xs font-semibold cursor-pointer"
                          >
                            {t.confirmRequest}
                          </button>
                          <button
                            type="button"
                            onClick={() => onDeclineFriendRequest(rel.request!.id)}
                            className="flex-1 min-h-[34px] px-2.5 rounded-lg bg-[#E4E6EB] dark:bg-slate-700 text-[#050505] dark:text-slate-100 text-xs font-semibold cursor-pointer"
                          >
                            {t.deleteRequest}
                          </button>
                        </div>
                      )}

                      {rel.status === 'friends' && (
                        <div className="flex items-center justify-between gap-2 pt-0.5">
                          <span className="text-[11px] font-semibold text-emerald-600 dark:text-emerald-400 flex items-center gap-1">
                            <Check className="w-3.5 h-3.5" aria-hidden="true" />
                            {t.friendsBadge}
                          </span>
                          <button
                            type="button"
                            onClick={() => onUnfriend(user.id)}
                            className="min-h-[28px] px-2.5 rounded-lg text-[11px] font-semibold text-[#65676B] dark:text-slate-400 hover:text-[#DC2626] dark:hover:text-red-400 hover:bg-[#FEF2F2] dark:hover:bg-red-950/40 cursor-pointer transition-colors"
                          >
                            {t.unfriend}
                          </button>
                        </div>
                      )}
                    </div>
                  );
                })
              )}
            </div>
          ) : filteredConversations.length === 0 ? (
            <div className="py-12 px-4 text-center space-y-2">
              <MessageCircle
                className="w-8 h-8 text-[#1877F2] mx-auto opacity-80"
                aria-hidden="true"
              />
              <p className="text-sm font-semibold text-[#050505] dark:text-slate-100">
                {t.noConversations}
              </p>
              <p className="text-xs text-[#65676B] dark:text-slate-400">
                {t.noConversationsSub}
              </p>
            </div>
          ) : (
            filteredConversations.map(({ peer, lastMessage, unreadCount }) => {
              const isSelected = activePeer?.id === peer.id;
              const isSelf = peer.id === currentUser.id;
              const prefix =
                lastMessage && lastMessage.sender_id === currentUser.id && !isSelf
                  ? t.youPrefix
                  : '';

              let previewText = isSelf ? t.savedNotesHint : '';
              if (lastMessage) {
                if (lastMessage.call_type) {
                  previewText = `${prefix}${t.audioCallLabel}`;
                } else if (lastMessage.audio_url) {
                  previewText = `${prefix}${t.voiceMessageLabel}`;
                } else if (lastMessage.text) {
                  previewText = `${prefix}${lastMessage.text}`;
                } else if (lastMessage.image_url) {
                  previewText = `${prefix}${t.photoMessageLabel}`;
                }
              }

              return (
                <button
                  key={peer.id}
                  type="button"
                  onClick={() => onSelectPeer(peer.id)}
                  className={`w-full min-h-[64px] px-3 py-2.5 rounded-xl flex items-center gap-3 text-left transition-colors cursor-pointer ${
                    isSelected
                      ? 'bg-[#E7F3FF] dark:bg-blue-950/50'
                      : 'hover:bg-[#F0F2F5] dark:hover:bg-slate-800'
                  }`}
                >
                  <div className="relative shrink-0">
                    {isSelf ? (
                      <div className="w-12 h-12 rounded-full bg-[#1877F2] text-white flex items-center justify-center">
                        <Bookmark className="w-5 h-5" aria-hidden="true" />
                      </div>
                    ) : (
                      <>
                        <SafeAvatar src={peer.avatar} name={peer.name} className="w-12 h-12" />
                        <span
                          aria-hidden="true"
                          className="absolute bottom-0 right-0 w-3 h-3 rounded-full bg-emerald-500 ring-2 ring-white dark:ring-slate-900"
                        />
                      </>
                    )}
                  </div>

                  <div className="min-w-0 flex-1 space-y-0.5">
                    <div className="flex items-center justify-between gap-2">
                      <p
                        className={`text-sm truncate ${
                          unreadCount > 0
                            ? 'font-bold text-[#050505] dark:text-white'
                            : 'font-semibold text-[#050505] dark:text-slate-100'
                        }`}
                      >
                        {peer.name}
                      </p>
                      {lastMessage && (
                        <span className="text-[11px] text-[#65676B] dark:text-slate-400 shrink-0 tabular-nums">
                          {formatRelativeTime(lastMessage.created_at, lang)}
                        </span>
                      )}
                    </div>
                    <div className="flex items-center justify-between gap-2">
                      <p
                        className={`text-xs truncate ${
                          unreadCount > 0
                            ? 'font-semibold text-[#050505] dark:text-slate-200'
                            : 'text-[#65676B] dark:text-slate-400'
                        }`}
                      >
                        {previewText}
                      </p>
                      {unreadCount > 0 && (
                        <span className="min-w-[20px] h-5 px-1.5 rounded-full bg-[#1877F2] text-white text-[11px] font-bold flex items-center justify-center tabular-nums shrink-0">
                          {unreadCount}
                        </span>
                      )}
                    </div>
                  </div>
                </button>
              );
            })
          )}
        </div>
      </div>

      {/* Right Pane: Active Chat Thread */}
      <div
        className={`md:col-span-7 lg:col-span-8 flex flex-col min-h-0 bg-white dark:bg-slate-900 ${
          activePeer ? 'flex' : 'hidden md:flex'
        }`}
      >
        {!activePeer ? (
          <div className="flex-1 flex flex-col items-center justify-center p-8 text-center space-y-3">
            <div className="w-16 h-16 rounded-full bg-[#E7F3FF] dark:bg-blue-950/50 text-[#1877F2] flex items-center justify-center">
              <MessageCircle className="w-8 h-8" aria-hidden="true" />
            </div>
            <div className="space-y-1 max-w-xs">
              <h2 className="text-base font-bold text-[#050505] dark:text-slate-100">
                {t.selectChatPromptTitle}
              </h2>
              <p className="text-xs text-[#65676B] dark:text-slate-400 leading-relaxed">
                {t.selectChatPromptSub}
              </p>
            </div>
          </div>
        ) : (
          <>
            {/* Thread Header */}
            <div className="px-4 py-2.5 border-b border-[#E4E6EB] dark:border-slate-800 bg-white/95 dark:bg-slate-900/95 backdrop-blur-sm flex items-center gap-3 shrink-0">
              <button
                type="button"
                onClick={() => onSelectPeer(null)}
                aria-label={t.backToChats}
                className="md:hidden min-w-[40px] min-h-[40px] -ml-2 rounded-full flex items-center justify-center text-[#1877F2] hover:bg-[#F0F2F5] dark:hover:bg-slate-800 transition-colors cursor-pointer shrink-0"
              >
                <ArrowLeft className="w-5 h-5" />
              </button>

              <button
                type="button"
                disabled={isSavedThread}
                onClick={() => !isSavedThread && onOpenProfile?.(activePeer.id)}
                className={`flex items-center gap-3 min-w-0 flex-1 text-left ${
                  isSavedThread ? 'cursor-default' : 'cursor-pointer group'
                }`}
              >
                <div className="relative shrink-0">
                  {isSavedThread ? (
                    <div className="w-10 h-10 rounded-full bg-[#1877F2] text-white flex items-center justify-center">
                      <Bookmark className="w-5 h-5" aria-hidden="true" />
                    </div>
                  ) : (
                    <>
                      <SafeAvatar
                        src={activePeer.avatar}
                        name={activePeer.name}
                        className="w-10 h-10"
                      />
                      <span
                        aria-hidden="true"
                        className="absolute bottom-0 right-0 w-2.5 h-2.5 rounded-full bg-emerald-500 ring-2 ring-white dark:ring-slate-900"
                      />
                    </>
                  )}
                </div>

                <div className="min-w-0 flex-1">
                  <h2 className="text-sm font-bold text-[#050505] dark:text-slate-100 truncate group-hover:text-[#1877F2] dark:group-hover:text-blue-400 transition-colors">
                    {activePeer.name}
                  </h2>
                  <p className="text-xs text-[#65676B] dark:text-slate-400 truncate">
                    {isSavedThread ? t.savedNotesHint : t.activeNow}
                  </p>
                </div>
              </button>

              <div className="flex items-center gap-1 shrink-0">
                <button
                  type="button"
                  onClick={() => onStartCall(activePeer)}
                  aria-label={t.startAudioCall}
                  title={t.startAudioCall}
                  className="min-w-[40px] min-h-[40px] rounded-full text-[#1877F2] dark:text-blue-400 hover:bg-[#E7F3FF] dark:hover:bg-blue-950/60 flex items-center justify-center transition-colors cursor-pointer"
                >
                  <Phone className="w-5 h-5" aria-hidden="true" />
                </button>
                {!isSavedThread && activeRelation.status === 'friends' && (
                  <button
                    type="button"
                    onClick={() => onUnfriend(activePeer.id)}
                    aria-label={t.unfriend}
                    title={t.unfriend}
                    className="min-w-[38px] min-h-[38px] rounded-full text-[#65676B] dark:text-slate-400 hover:bg-[#FEF2F2] dark:hover:bg-red-950/40 hover:text-[#DC2626] dark:hover:text-red-400 flex items-center justify-center transition-colors cursor-pointer"
                  >
                    <UserMinus className="w-4 h-4" aria-hidden="true" />
                  </button>
                )}
              </div>
            </div>

            {/* Relationship Action Banner inside Chat Thread */}
            {!isSavedThread && activeRelation.status !== 'friends' && (
              <div className="px-4 py-2 border-b border-[#E4E6EB] dark:border-slate-800 bg-[#F8FAFC] dark:bg-slate-800/60 flex flex-wrap items-center justify-between gap-2 shrink-0">
                <p className="text-xs font-medium text-[#050505] dark:text-slate-200 min-w-0">
                  {activeRelation.status === 'incoming_pending'
                    ? `${t.incomingBanner}${activeRelation.request?.note ? ` · “${activeRelation.request.note}”` : ''}`
                    : activeRelation.status === 'outgoing_pending'
                      ? t.outgoingBanner
                      : t.notFriendsBanner}
                </p>
                <div className="flex items-center gap-1.5 shrink-0">
                  {activeRelation.status === 'none' && (
                    <button
                      type="button"
                      onClick={() => onSendFriendRequest(activePeer.id)}
                      className="min-h-[32px] px-3 rounded-full bg-[#1877F2] hover:bg-[#166FE5] text-white text-xs font-semibold flex items-center gap-1 cursor-pointer transition-colors"
                    >
                      <UserPlus className="w-3.5 h-3.5" aria-hidden="true" />
                      {t.addFriend}
                    </button>
                  )}
                  {activeRelation.status === 'outgoing_pending' && activeRelation.request && (
                    <button
                      type="button"
                      onClick={() => onCancelFriendRequest(activeRelation.request!.id)}
                      className="min-h-[32px] px-3 rounded-full bg-[#E4E6EB] dark:bg-slate-700 hover:bg-[#FEF2F2] dark:hover:bg-red-950/50 text-[#050505] dark:text-slate-100 hover:text-[#DC2626] dark:hover:text-red-400 text-xs font-semibold cursor-pointer transition-colors"
                    >
                      {t.cancelRequest}
                    </button>
                  )}
                  {activeRelation.status === 'incoming_pending' && activeRelation.request && (
                    <>
                      <button
                        type="button"
                        onClick={() => onAcceptFriendRequest(activeRelation.request!.id)}
                        className="min-h-[32px] px-3 rounded-full bg-[#1877F2] hover:bg-[#166FE5] text-white text-xs font-semibold cursor-pointer transition-colors"
                      >
                        {t.confirmRequest}
                      </button>
                      <button
                        type="button"
                        onClick={() => onDeclineFriendRequest(activeRelation.request!.id)}
                        className="min-h-[32px] px-3 rounded-full bg-[#E4E6EB] dark:bg-slate-700 text-[#050505] dark:text-slate-100 text-xs font-semibold cursor-pointer transition-colors"
                      >
                        {t.deleteRequest}
                      </button>
                    </>
                  )}
                </div>
              </div>
            )}

            {/* Messages Scroll Stream */}
            <div
              className="flex-1 overflow-y-auto px-4 py-4 space-y-2.5 bg-white dark:bg-slate-900"
              onClick={() => setReactionTargetId(null)}
            >
              {activeMessages.length === 0 ? (
                <div className="py-12 text-center space-y-2">
                  {isSavedThread ? (
                    <div className="w-14 h-14 mx-auto rounded-full bg-[#E7F3FF] dark:bg-blue-950/50 text-[#1877F2] flex items-center justify-center">
                      <Bookmark className="w-6 h-6" aria-hidden="true" />
                    </div>
                  ) : (
                    <SafeAvatar
                      src={activePeer.avatar}
                      name={activePeer.name}
                      className="w-14 h-14 mx-auto"
                    />
                  )}
                  <p className="text-sm font-bold text-[#050505] dark:text-slate-100">
                    {activePeer.name}
                  </p>
                  <p className="text-xs text-[#65676B] dark:text-slate-400 max-w-xs mx-auto leading-relaxed">
                    {isSavedThread ? t.savedNotesHint : t.startConversationHint}
                  </p>
                  <div className="flex items-center justify-center gap-2 pt-2">
                    <button
                      type="button"
                      onClick={() => onStartCall(activePeer)}
                      className="min-h-[38px] px-4 rounded-full bg-[#F0F2F5] dark:bg-slate-800 hover:bg-[#E4E6EB] dark:hover:bg-slate-700 text-[#050505] dark:text-slate-100 text-xs font-semibold flex items-center gap-1.5 transition-colors cursor-pointer"
                    >
                      <Phone className="w-3.5 h-3.5 text-[#1877F2]" aria-hidden="true" />
                      {t.audioCallLabel}
                    </button>
                  </div>
                </div>
              ) : (
                activeMessages.map((msg) => {
                  const isMine = msg.sender_id === currentUser.id;
                  const isCallEvent = Boolean(msg.call_type);
                  const isVoice = Boolean(msg.audio_url);
                  const isLargeEmoji = !msg.image_url && !isVoice && !isCallEvent && msg.text === '👍';
                  const reactionValues = Object.values(msg.reactions ?? {});
                  const seenByPeer =
                    !isSavedThread && (msg.read_by ?? []).includes(activePeer.id);
                  const showActions = reactionTargetId === msg.id;

                  return (
                    <div
                      key={msg.id}
                      id={`chat-msg-${msg.id}`}
                      className={`flex flex-col transition-colors rounded-xl px-1 ${
                        isMine ? 'items-end' : 'items-start'
                      } ${highlightedMsgId === msg.id ? 'bg-[#E7F3FF]/70 dark:bg-blue-950/45 py-1' : ''}`}
                    >
                      <div
                        className={`group flex items-end gap-2 max-w-[85%] sm:max-w-[74%] ${
                          isMine ? 'flex-row-reverse' : 'flex-row'
                        }`}
                      >
                        {!isMine && (
                          <SafeAvatar
                            src={activePeer.avatar}
                            name={activePeer.name}
                            className="w-7 h-7 mb-0.5"
                          />
                        )}

                        <div className="relative">
                          {isCallEvent ? (
                            <div
                              className={`flex items-center gap-3 px-3.5 py-2.5 rounded-2xl border ${
                                isMine
                                  ? 'bg-[#E7F3FF] dark:bg-blue-950/50 border-[#1877F2]/20 dark:border-blue-800/60 text-[#050505] dark:text-slate-100'
                                  : 'bg-[#F0F2F5] dark:bg-slate-800 border-[#E4E6EB] dark:border-slate-700 text-[#050505] dark:text-slate-100'
                              }`}
                            >
                              <div className="w-9 h-9 rounded-full bg-[#1877F2] text-white flex items-center justify-center shrink-0">
                                <Phone className="w-4 h-4" aria-hidden="true" />
                              </div>
                              <div className="min-w-0 pr-1">
                                <p className="text-xs font-bold whitespace-nowrap">
                                  {t.audioCallLabel}
                                </p>
                                <p className="text-[11px] text-[#65676B] dark:text-slate-400 tabular-nums whitespace-nowrap">
                                  {formatDuration(msg.call_duration ?? 0)}
                                </p>
                              </div>
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  onStartCall(activePeer);
                                }}
                                className="min-h-[32px] px-3 rounded-full bg-white dark:bg-slate-900 hover:bg-[#F0F2F5] dark:hover:bg-slate-700 text-[#1877F2] dark:text-blue-400 text-[11px] font-semibold border border-[#E4E6EB] dark:border-slate-700 whitespace-nowrap cursor-pointer transition-colors"
                              >
                                {t.callAgain}
                              </button>
                            </div>
                          ) : isLargeEmoji ? (
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                setReactionTargetId(showActions ? null : msg.id);
                              }}
                              className="text-4xl leading-none py-1 px-1 cursor-pointer select-none"
                            >
                              👍
                            </button>
                          ) : (
                            <div
                              onClick={(e) => {
                                e.stopPropagation();
                                setReactionTargetId(showActions ? null : msg.id);
                              }}
                              className={`rounded-2xl overflow-hidden cursor-pointer ${
                                isMine
                                  ? 'bg-[#1877F2] text-white rounded-br-md shadow-xs'
                                  : 'bg-[#F0F2F5] dark:bg-slate-800 text-[#050505] dark:text-slate-100 rounded-bl-md'
                              }`}
                            >
                              {msg.reply_to && (
                                <button
                                  type="button"
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    scrollToMessage(msg.reply_to!.id);
                                  }}
                                  className={`w-full text-left px-3 py-1.5 text-[11px] border-l-2 transition-opacity hover:opacity-100 cursor-pointer ${
                                    isMine
                                      ? 'bg-white/15 border-white/80 text-white/90'
                                      : 'bg-black/5 dark:bg-slate-700/70 border-[#1877F2] text-[#4B4D52] dark:text-slate-300'
                                  }`}
                                >
                                  <span className="font-bold block truncate">
                                    {msg.reply_to.sender_name}
                                  </span>
                                  <span className="truncate block opacity-90">
                                    {msg.reply_to.text ||
                                      (msg.reply_to.has_audio
                                        ? t.quotedVoiceLabel
                                        : t.quotedPhotoLabel)}
                                  </span>
                                </button>
                              )}
                              {msg.image_url && (
                                <SafePostImage
                                  src={msg.image_url}
                                  alt={t.messageImageAlt}
                                  errorLabel={t.photoLoadFailed}
                                  className="max-h-60 min-w-[160px]"
                                  onClick={() => onOpenImage(msg.image_url!, t.messageImageAlt)}
                                />
                              )}
                              {msg.audio_url && (
                                <VoiceMessagePlayer
                                  src={msg.audio_url}
                                  duration={msg.audio_duration}
                                  isMine={isMine}
                                  playAria={t.playVoiceAria}
                                  pauseAria={t.pauseVoiceAria}
                                />
                              )}
                              {msg.text && (
                                <p className="px-3.5 py-2 text-[14px] leading-relaxed whitespace-pre-wrap break-words">
                                  {msg.text}
                                </p>
                              )}
                            </div>
                          )}

                          {reactionValues.length > 0 && !isCallEvent && (
                            <div
                              className={`absolute -bottom-2.5 ${
                                isMine ? 'left-2' : 'right-2'
                              } bg-white dark:bg-slate-900 border border-[#E4E6EB] dark:border-slate-700 rounded-full px-1.5 py-0.5 text-[11px] leading-none shadow-xs flex items-center gap-0.5`}
                            >
                              {Array.from(new Set(reactionValues))
                                .slice(0, 3)
                                .map((em) => (
                                  <span key={em}>{em}</span>
                                ))}
                              {reactionValues.length > 1 && (
                                <span className="text-[10px] text-[#65676B] dark:text-slate-400 tabular-nums pl-0.5">
                                  {reactionValues.length}
                                </span>
                              )}
                            </div>
                          )}
                        </div>

                        {/* Quick hover / tap reaction & delete buttons */}
                        <div
                          className={`items-center gap-1 mb-1 ${
                            showActions ? 'flex' : 'hidden group-hover:flex'
                          }`}
                          onClick={(e) => e.stopPropagation()}
                        >
                          {!isCallEvent && (
                            <>
                              <button
                                type="button"
                                aria-label={t.replyMessageAria}
                                title={t.replyMessageAria}
                                onClick={() => handleSelectReply(msg)}
                                className="w-7 h-7 rounded-full hover:bg-[#F0F2F5] dark:hover:bg-slate-800 text-[#65676B] dark:text-slate-400 flex items-center justify-center cursor-pointer"
                              >
                                <Reply className="w-3.5 h-3.5" />
                              </button>
                              <button
                                type="button"
                                aria-label={t.reactMessageAria}
                                onClick={() =>
                                  setReactionTargetId(showActions ? null : msg.id)
                                }
                                className="w-7 h-7 rounded-full hover:bg-[#F0F2F5] dark:hover:bg-slate-800 text-[#65676B] dark:text-slate-400 flex items-center justify-center cursor-pointer"
                              >
                                <Smile className="w-4 h-4" />
                              </button>
                            </>
                          )}
                          {isMine && (
                            <button
                              type="button"
                              aria-label={t.deleteMessageAria}
                              onClick={() => onDeleteMessage(msg.id)}
                              className="w-7 h-7 rounded-full hover:bg-[#FEF2F2] dark:hover:bg-red-950/50 text-[#65676B] dark:text-slate-400 hover:text-[#DC2626] dark:hover:text-red-400 flex items-center justify-center cursor-pointer"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          )}
                        </div>
                      </div>

                      {showActions && !isCallEvent && (
                        <div
                          onClick={(e) => e.stopPropagation()}
                          className={`mt-1.5 flex items-center gap-1 bg-white dark:bg-slate-800 border border-[#E4E6EB] dark:border-slate-700 rounded-full px-2 py-1 shadow-sm ${
                            isMine ? 'mr-1' : 'ml-9'
                          }`}
                        >
                          {QUICK_REACTIONS.map((emoji) => (
                            <button
                              key={emoji}
                              type="button"
                              onClick={() => {
                                onReactMessage(msg.id, emoji);
                                setReactionTargetId(null);
                              }}
                              className={`w-8 h-8 rounded-full text-base flex items-center justify-center hover:bg-[#F0F2F5] dark:hover:bg-slate-700 transition-transform active:scale-95 cursor-pointer ${
                                msg.reactions?.[currentUser.id] === emoji
                                  ? 'bg-[#E7F3FF] dark:bg-blue-950/60'
                                  : ''
                              }`}
                            >
                              {emoji}
                            </button>
                          ))}
                        </div>
                      )}

                      <div
                        className={`flex items-center gap-1 text-[10px] text-[#65676B] dark:text-slate-500 tabular-nums px-1 ${
                          reactionValues.length > 0 && !isCallEvent ? 'mt-3' : 'mt-1'
                        } ${isMine ? '' : 'ml-9'}`}
                      >
                        <span>{formatMessageTime(msg.created_at, lang)}</span>
                        {isMine && msg.id === lastOutgoingId && !isSavedThread && (
                          <span className="flex items-center gap-0.5">
                            {seenByPeer ? (
                              <>
                                <CheckCheck className="w-3 h-3 text-[#1877F2]" aria-hidden="true" />
                                <span>{t.seenStatus}</span>
                              </>
                            ) : (
                              <>
                                <Check className="w-3 h-3" aria-hidden="true" />
                                <span>{t.sentStatus}</span>
                              </>
                            )}
                          </span>
                        )}
                      </div>
                    </div>
                  );
                })
              )}
              <div ref={endRef} />
            </div>

            {/* Reply preview banner */}
            {replyingTo && !recording && (
              <div className="px-4 py-2 border-t border-[#E4E6EB] dark:border-slate-800 bg-[#F8FAFC] dark:bg-slate-950/60 flex items-center justify-between gap-3">
                <div className="min-w-0 flex-1 border-l-2 border-[#1877F2] pl-2.5">
                  <p className="text-[11px] font-bold text-[#1877F2] dark:text-blue-400 truncate">
                    {t.replyingTo} {replyingTo.sender_name}
                  </p>
                  <p className="text-xs text-[#65676B] dark:text-slate-300 truncate">
                    {replyingTo.text ||
                      (replyingTo.has_audio ? t.quotedVoiceLabel : t.quotedPhotoLabel)}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setReplyingTo(null)}
                  aria-label={t.cancelReplyAria}
                  className="w-7 h-7 rounded-full hover:bg-[#E4E6EB] dark:hover:bg-slate-800 text-[#65676B] dark:text-slate-400 flex items-center justify-center cursor-pointer shrink-0"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            )}

            {/* Draft image preview */}
            {draftImage && !recording && (
              <div className="px-4 py-2 border-t border-[#E4E6EB] dark:border-slate-800 bg-[#F8FAFC] dark:bg-slate-950/50 flex items-center gap-3">
                <div className="relative">
                  <img
                    src={draftImage}
                    alt={t.selectedImagePreview}
                    className="w-16 h-16 rounded-xl object-cover border border-[#E4E6EB] dark:border-slate-700"
                  />
                  <button
                    type="button"
                    onClick={() => setDraftImage(null)}
                    aria-label={t.removeImage}
                    className="absolute -top-2 -right-2 w-6 h-6 rounded-full bg-black/75 text-white flex items-center justify-center cursor-pointer"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            )}

            {/* Composer Bar */}
            {recording ? (
              <div className="px-3 py-2.5 border-t border-[#E4E6EB] dark:border-slate-800 flex items-center gap-2.5 shrink-0 bg-white dark:bg-slate-900">
                <button
                  type="button"
                  onClick={handleCancelRecording}
                  aria-label={t.cancelRecordingAria}
                  title={t.cancelRecordingAria}
                  className="min-w-[40px] min-h-[40px] rounded-full bg-[#FEF2F2] dark:bg-red-950/50 hover:bg-[#FEE2E2] dark:hover:bg-red-950/70 text-[#DC2626] dark:text-red-400 flex items-center justify-center transition-colors cursor-pointer shrink-0"
                >
                  <Trash2 className="w-4 h-4" aria-hidden="true" />
                </button>

                <div className="flex-1 min-w-0 min-h-[42px] px-4 rounded-full bg-[#FEF2F2] dark:bg-red-950/35 border border-[#FECACA] dark:border-red-900/50 flex items-center justify-between gap-2">
                  <span className="flex items-center gap-2 text-xs font-semibold text-[#DC2626] dark:text-red-400 truncate">
                    <span className="w-2.5 h-2.5 rounded-full bg-[#EF4444] animate-pulse shrink-0" />
                    <span className="truncate">{t.recordingLabel}</span>
                  </span>
                  <span className="text-xs font-bold text-[#DC2626] dark:text-red-300 tabular-nums shrink-0">
                    {formatDuration(recordingSeconds)}
                  </span>
                </div>

                <button
                  type="button"
                  onClick={handleStopAndSendRecording}
                  aria-label={t.stopAndSendVoice}
                  title={t.stopAndSendVoice}
                  className="min-h-[40px] px-4 rounded-full bg-[#1877F2] hover:bg-[#166FE5] text-white text-xs font-semibold flex items-center justify-center gap-1.5 transition-colors cursor-pointer shrink-0 whitespace-nowrap"
                >
                  <Send className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>{t.stopAndSendVoice}</span>
                </button>
              </div>
            ) : (
              <form
                onSubmit={handleSend}
                className="px-3 py-2.5 border-t border-[#E4E6EB] dark:border-slate-800 flex items-center gap-1.5 sm:gap-2 shrink-0 bg-white dark:bg-slate-900"
              >
                <button
                  type="button"
                  disabled={sending}
                  onClick={() => fileInputRef.current?.click()}
                  aria-label={t.attachPhotoAria}
                  title={t.attachPhotoAria}
                  className="min-w-[40px] min-h-[40px] rounded-full text-[#1877F2] dark:text-blue-400 hover:bg-[#F0F2F5] dark:hover:bg-slate-800 flex items-center justify-center transition-colors cursor-pointer shrink-0 disabled:opacity-50"
                >
                  <ImagePlus className="w-5 h-5" aria-hidden="true" />
                </button>

                <button
                  type="button"
                  disabled={sending}
                  onClick={handleStartRecording}
                  aria-label={t.recordVoiceAria}
                  title={t.recordVoiceAria}
                  className="min-w-[40px] min-h-[40px] rounded-full text-[#1877F2] dark:text-blue-400 hover:bg-[#F0F2F5] dark:hover:bg-slate-800 flex items-center justify-center transition-colors cursor-pointer shrink-0 disabled:opacity-50"
                >
                  <Mic className="w-5 h-5" aria-hidden="true" />
                </button>

                <input
                  type="text"
                  value={draftText}
                  onChange={(e) => setDraftText(e.target.value)}
                  placeholder={t.messagePlaceholder}
                  disabled={sending}
                  className="flex-1 min-w-0 min-h-[42px] px-4 bg-[#F0F2F5] dark:bg-slate-800 rounded-full text-sm text-[#050505] dark:text-slate-100 placeholder:text-[#65676B] dark:placeholder:text-slate-400 focus:ring-2 focus:ring-[#1877F2]/30 transition-colors"
                />

                {draftText.trim() || draftImage ? (
                  <button
                    type="submit"
                    disabled={sending}
                    aria-label={t.sendMessageAria}
                    className="min-w-[40px] min-h-[40px] rounded-full bg-[#1877F2] hover:bg-[#166FE5] text-white flex items-center justify-center transition-colors cursor-pointer shrink-0 disabled:opacity-50"
                  >
                    {sending ? (
                      <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
                    ) : (
                      <Send className="w-4 h-4" aria-hidden="true" />
                    )}
                  </button>
                ) : (
                  <button
                    type="button"
                    disabled={sending}
                    onClick={handleQuickLike}
                    aria-label={t.sendLikeAria}
                    className="min-w-[40px] min-h-[40px] rounded-full text-[#1877F2] dark:text-blue-400 hover:bg-[#E7F3FF] dark:hover:bg-blue-950/50 flex items-center justify-center transition-colors cursor-pointer shrink-0 disabled:opacity-50"
                  >
                    <ThumbsUp className="w-5 h-5" aria-hidden="true" />
                  </button>
                )}
              </form>
            )}
          </>
        )}
      </div>
    </section>
  );
}
