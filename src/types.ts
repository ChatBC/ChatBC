export type Language = 'bn' | 'en';

export type UserRole = 'user' | 'admin';

export interface LocalUser {
  id: string;
  email: string;
  name: string;
  bio: string;
  work?: string;
  location?: string;
  mood?: string;
  cover_style?: StoryBgStyle;
  cover_url?: string | null;
  cover_path?: string;
  avatar: string;
  avatarPath?: string;
  role?: UserRole;
  isPermanentAdmin?: boolean;
  suspended?: boolean;
  isGuest?: boolean;
  created_at: string;
}

export interface ProfileMeta {
  name: string;
  bio: string;
  work?: string;
  location?: string;
  mood?: string;
  cover_style?: StoryBgStyle;
  cover_url?: string | null;
  cover_path?: string;
  avatar: string;
  avatarPath?: string;
  role?: UserRole;
  isPermanentAdmin?: boolean;
}

export interface CommentItem {
  id: string;
  post_id: string;
  user_id: string;
  author_name: string;
  author_avatar: string | null;
  content: string;
  created_at: string;
}

export interface PostItem {
  id: string;
  user_id: string;
  author_name: string;
  author_avatar: string | null;
  content: string;
  image_url: string | null;
  image_path: string | null;
  created_at: string;
}

export type PostReactionType = 'like' | 'love' | 'haha' | 'wow' | 'sad' | 'angry';

export interface MessageReplyRef {
  id: string;
  sender_id: string;
  sender_name: string;
  text: string;
  has_image?: boolean;
  has_audio?: boolean;
}

export type NotificationType =
  | 'reaction'
  | 'comment'
  | 'friend_request'
  | 'friend_accept'
  | 'story_reaction';

export interface NotificationItem {
  id: string;
  recipient_id: string;
  actor_id: string;
  actor_name: string;
  actor_avatar: string | null;
  type: NotificationType;
  target_id: string;
  preview?: string;
  emoji?: string;
  read: boolean;
  created_at: string;
}

export interface ChatMessage {
  id: string;
  conversation_id: string;
  sender_id: string;
  recipient_id: string;
  text: string;
  image_url: string | null;
  image_path: string | null;
  audio_url?: string | null;
  audio_path?: string | null;
  audio_duration?: number;
  call_type?: 'audio';
  call_duration?: number;
  reply_to?: MessageReplyRef | null;
  reactions: Record<string, string>; // userId -> emoji
  read_by: string[];
  created_at: string;
}

export interface ConversationSummary {
  peer: LocalUser;
  lastMessage: ChatMessage | null;
  unreadCount: number;
}

export type FriendRequestStatus = 'pending' | 'accepted' | 'declined';

export interface FriendRequest {
  id: string;
  from_user_id: string;
  to_user_id: string;
  note?: string;
  status: FriendRequestStatus;
  created_at: string;
  updated_at: string;
}

export type FriendshipRelation =
  | 'none'
  | 'friends'
  | 'outgoing_pending'
  | 'incoming_pending';

export type MessengerTab = 'chats' | 'requests' | 'people';

export type StoryBgStyle = 'royal' | 'sunset' | 'emerald' | 'ocean' | 'plum' | 'midnight';

export interface StoryItem {
  id: string;
  user_id: string;
  author_name: string;
  author_avatar: string | null;
  media_url: string | null;
  media_path: string | null;
  caption: string;
  bg_style?: StoryBgStyle;
  viewed_by: string[];
  reactions: Record<string, string>;
  created_at: string;
  expires_at: string;
}

export interface StoryGroup {
  user_id: string;
  author_name: string;
  author_avatar: string | null;
  stories: StoryItem[];
  hasUnviewed: boolean;
  latestAt: string;
}

export type AuthMode = 'signin' | 'signup';
export type AppTab = 'feed' | 'messenger' | 'profile' | 'admin';
export type FeedFilter = 'all' | 'mine' | 'saved';
export type ProfileTab = 'posts' | 'saved' | 'friends' | 'about';

export interface AdminSettings {
  allowNewSignups: boolean;
  allowNewPosts: boolean;
  allowNewStories: boolean;
}

export interface AdminAuditEntry {
  id: string;
  action: string;
  detail: string;
  created_at: string;
}
