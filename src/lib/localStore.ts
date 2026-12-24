import type {
  AdminAuditEntry,
  AdminSettings,
  ChatMessage,
  CommentItem,
  FriendRequest,
  FriendshipRelation,
  LocalUser,
  MessageReplyRef,
  NotificationItem,
  NotificationType,
  PostItem,
  PostReactionType,
  ProfileMeta,
  StoryBgStyle,
  StoryGroup,
  StoryItem,
} from '../types';
import { ADMIN_AVATAR_DATA_URL } from './adminAvatar';
import { DEFAULT_AVATAR, isSafeAudioUrl, isSafeUrl } from './media';

export const LOCAL_BUCKET_NAME = 'chatbc-media';

export const ADMIN_ACCOUNT_ID = 'admin_zilani_permanent';
export const ADMIN_USERNAME = 'Zilani';
export const ADMIN_EMAIL = 'admin@chatbc.local';
const ADMIN_PASSWORD_SALT = 'cb_admin_zilani_v1_salt_92';
const ADMIN_PASSWORD_HASH =
  '25e175e7e11660e8093d5eedcdcc584a69c6f6c777ef927b9d2ba4e2184ea3fe';

const ACCOUNTS_KEY = 'chatbc_accounts_v2';
const SESSION_KEY = 'chatbc_session_uid_v2';
const POSTS_KEY = 'chatbc_posts_v2';
const LIKES_KEY = 'chatbc_likes_v2';
const POST_REACTIONS_KEY = 'chatbc_post_reactions_v1';
const COMMENTS_KEY = 'chatbc_comments_v2';
const MESSAGES_KEY = 'chatbc_messages_v2';
const FRIEND_REQUESTS_KEY = 'chatbc_friend_requests_v1';
const STORIES_KEY = 'chatbc_stories_v1';
const NOTIFICATIONS_KEY = 'chatbc_notifications_v1';
const BOOKMARKS_KEY = 'chatbc_bookmarks_v1';
const ADMIN_SETTINGS_KEY = 'chatbc_admin_settings_v1';
const ADMIN_AUDIT_KEY = 'chatbc_admin_audit_v1';
const STORY_TTL_MS = 24 * 60 * 60 * 1000;
const BROADCAST_NAME = 'chatbc-live-sync';

const MEDIA_DB_NAME = 'chatbc-media-db';
const MEDIA_STORE_NAME = 'media';

const LEGACY_PREFIX = ['sms', 'lite'].join('');

(function migrateLegacyKeys() {
  if (typeof window === 'undefined' || !window.localStorage) return;
  const pairs: Array<[string, string]> = [
    [`${LEGACY_PREFIX}_accounts_v2`, ACCOUNTS_KEY],
    [`${LEGACY_PREFIX}_session_uid_v2`, SESSION_KEY],
    [`${LEGACY_PREFIX}_posts_v2`, POSTS_KEY],
    [`${LEGACY_PREFIX}_likes_v2`, LIKES_KEY],
    [`${LEGACY_PREFIX}_comments_v2`, COMMENTS_KEY],
    [`${LEGACY_PREFIX}_messages_v2`, MESSAGES_KEY],
    [`${LEGACY_PREFIX}_theme`, 'chatbc_theme'],
    [`${LEGACY_PREFIX}_lang`, 'chatbc_lang'],
  ];
  try {
    for (const [oldKey, newKey] of pairs) {
      const oldVal = window.localStorage.getItem(oldKey);
      if (oldVal !== null && window.localStorage.getItem(newKey) === null) {
        window.localStorage.setItem(newKey, oldVal);
      }
      if (oldVal !== null) {
        window.localStorage.removeItem(oldKey);
      }
    }
  } catch {
    // Ignore storage access errors
  }
})();

interface StoredAccount extends LocalUser {
  passwordHash?: string;
  passwordSalt?: string;
}

export type LiveSyncEvent =
  | { type: 'posts_updated' }
  | { type: 'likes_updated' }
  | { type: 'comments_updated' }
  | { type: 'messages_updated' }
  | { type: 'friends_updated' }
  | { type: 'stories_updated' }
  | { type: 'notifications_updated' }
  | { type: 'bookmarks_updated' }
  | { type: 'admin_updated' }
  | { type: 'profile_updated'; userId: string };

const readJson = <T,>(key: string, fallback: T): T => {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return fallback;
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
};

const writeJson = (key: string, value: unknown): void => {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // Ignore quota errors gracefully
  }
};

function generateId(prefix = 'id'): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return `${prefix}_${crypto.randomUUID()}`;
  }
  return `${prefix}_${Date.now()}_${Math.random().toString(36).slice(2, 10)}`;
}

function bytesToHex(bytes: Uint8Array): string {
  return Array.from(bytes)
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

async function hashPassword(password: string, salt: string): Promise<string> {
  const input = `${salt}:${password}`;
  if (typeof crypto !== 'undefined' && crypto.subtle) {
    try {
      const encoded = new TextEncoder().encode(input);
      const digest = await crypto.subtle.digest('SHA-256', encoded);
      return bytesToHex(new Uint8Array(digest));
    } catch {
      // Fall through to deterministic fallback if subtle digest is restricted
    }
  }
  // Minimal deterministic fallback if Web Crypto is unavailable
  let hash = 2166136261;
  for (let i = 0; i < input.length; i += 1) {
    hash ^= input.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return (hash >>> 0).toString(16);
}

function createSalt(): string {
  const arr = new Uint8Array(12);
  if (typeof crypto !== 'undefined' && crypto.getRandomValues) {
    crypto.getRandomValues(arr);
    return bytesToHex(arr);
  }
  return `${Date.now().toString(16)}${Math.random().toString(16).slice(2)}`;
}

export function isMasterAdmin(
  user: Pick<LocalUser, 'id' | 'email' | 'role'> | null | undefined
): boolean {
  if (!user) return false;
  return (
    user.id === ADMIN_ACCOUNT_ID &&
    user.email.trim().toLowerCase() === ADMIN_EMAIL &&
    user.role === 'admin'
  );
}

export function ensurePermanentAdminAccount(): StoredAccount[] {
  const accounts = readJson<StoredAccount[]>(ACCOUNTS_KEY, []);
  let changed = false;
  let foundAdmin = false;

  const normalized = accounts.map((acc) => {
    if (acc.id === ADMIN_ACCOUNT_ID) {
      foundAdmin = true;
      const shouldSetDefaultPhoto =
        !acc.avatarPath && (!acc.avatar || acc.avatar === DEFAULT_AVATAR);
      const next: StoredAccount = {
        ...acc,
        email: ADMIN_EMAIL,
        name: acc.name && acc.name.trim().length >= 2 ? acc.name : ADMIN_USERNAME,
        role: 'admin',
        isPermanentAdmin: true,
        suspended: false,
        passwordSalt: ADMIN_PASSWORD_SALT,
        passwordHash: ADMIN_PASSWORD_HASH,
        avatar: shouldSetDefaultPhoto ? ADMIN_AVATAR_DATA_URL : acc.avatar,
      };
      if (
        acc.role !== 'admin' ||
        !acc.isPermanentAdmin ||
        acc.suspended ||
        acc.email !== ADMIN_EMAIL ||
        acc.passwordHash !== ADMIN_PASSWORD_HASH ||
        acc.passwordSalt !== ADMIN_PASSWORD_SALT ||
        shouldSetDefaultPhoto
      ) {
        changed = true;
      }
      return next;
    }

    // Strictly ensure NO other account can hold admin permissions
    if (acc.role === 'admin' || acc.isPermanentAdmin) {
      changed = true;
      return { ...acc, role: 'user' as const, isPermanentAdmin: false };
    }
    return acc;
  });

  if (!foundAdmin) {
    normalized.unshift({
      id: ADMIN_ACCOUNT_ID,
      email: ADMIN_EMAIL,
      name: ADMIN_USERNAME,
      bio: 'ChatBC Administrator',
      work: 'Platform Admin',
      location: '',
      mood: 'Active',
      cover_style: 'midnight',
      cover_url: null,
      avatar: ADMIN_AVATAR_DATA_URL,
      role: 'admin',
      isPermanentAdmin: true,
      suspended: false,
      passwordSalt: ADMIN_PASSWORD_SALT,
      passwordHash: ADMIN_PASSWORD_HASH,
      created_at: new Date().toISOString(),
    });
    changed = true;
  }

  if (changed) {
    writeJson(ACCOUNTS_KEY, normalized);
  }
  return normalized;
}

function toPublicUser(acc: StoredAccount): LocalUser {
  const isOwner = acc.id === ADMIN_ACCOUNT_ID && acc.email.trim().toLowerCase() === ADMIN_EMAIL;
  const fallbackAvatar = isOwner ? ADMIN_AVATAR_DATA_URL : DEFAULT_AVATAR;
  return {
    id: acc.id,
    email: acc.email,
    name: acc.name || (isOwner ? ADMIN_USERNAME : 'ChatBC User'),
    bio: acc.bio || '',
    work: acc.work || '',
    location: acc.location || '',
    mood: acc.mood || '',
    cover_style: acc.cover_style || (isOwner ? 'midnight' : 'royal'),
    cover_url: acc.cover_url && isSafeUrl(acc.cover_url) ? acc.cover_url : null,
    cover_path: acc.cover_path,
    avatar: isSafeUrl(acc.avatar) ? acc.avatar : fallbackAvatar,
    avatarPath: acc.avatarPath,
    role: isOwner ? 'admin' : 'user',
    isPermanentAdmin: isOwner,
    suspended: isOwner ? false : Boolean(acc.suspended),
    isGuest: acc.isGuest,
    created_at: acc.created_at,
  };
}

export function userToProfileMeta(user: LocalUser): ProfileMeta {
  const isOwner = isMasterAdmin(user);
  const fallbackAvatar = isOwner ? ADMIN_AVATAR_DATA_URL : DEFAULT_AVATAR;
  return {
    name: user.name,
    bio: user.bio,
    work: user.work || '',
    location: user.location || '',
    mood: user.mood || '',
    cover_style: user.cover_style || (isOwner ? 'midnight' : 'royal'),
    cover_url: user.cover_url && isSafeUrl(user.cover_url) ? user.cover_url : null,
    cover_path: user.cover_path,
    avatar: isSafeUrl(user.avatar) ? user.avatar : fallbackAvatar,
    avatarPath: user.avatarPath,
    role: isOwner ? 'admin' : 'user',
    isPermanentAdmin: isOwner,
  };
}

async function hydrateAccountMedia(acc: StoredAccount): Promise<LocalUser> {
  const isOwner = acc.id === ADMIN_ACCOUNT_ID && acc.email.trim().toLowerCase() === ADMIN_EMAIL;
  const fallbackAvatar = isOwner ? ADMIN_AVATAR_DATA_URL : DEFAULT_AVATAR;
  let avatar = isSafeUrl(acc.avatar) ? acc.avatar : fallbackAvatar;
  if (acc.avatarPath) {
    const storedAvatar = await getLocalMedia(acc.avatarPath);
    if (storedAvatar) avatar = storedAvatar;
  } else if (isOwner && avatar === DEFAULT_AVATAR) {
    avatar = ADMIN_AVATAR_DATA_URL;
  }

  let coverUrl: string | null = acc.cover_url && isSafeUrl(acc.cover_url) ? acc.cover_url : null;
  if (acc.cover_path) {
    const storedCover = await getLocalMedia(acc.cover_path);
    if (storedCover && isSafeUrl(storedCover)) coverUrl = storedCover;
  }

  return {
    ...toPublicUser(acc),
    avatar,
    cover_url: coverUrl,
  };
}

/* ---------------- BroadcastChannel live sync ---------------- */

export function broadcastLiveEvent(event: LiveSyncEvent): void {
  try {
    if (typeof BroadcastChannel === 'undefined') return;
    const ch = new BroadcastChannel(BROADCAST_NAME);
    ch.postMessage(event);
    ch.close();
  } catch {
    // Ignore environments without BroadcastChannel
  }
}

export function subscribeLiveEvents(handler: (event: LiveSyncEvent) => void): () => void {
  if (typeof BroadcastChannel === 'undefined') return () => {};
  try {
    const ch = new BroadcastChannel(BROADCAST_NAME);
    ch.onmessage = (e: MessageEvent<LiveSyncEvent>) => {
      if (e.data && typeof e.data.type === 'string') {
        handler(e.data);
      }
    };
    return () => ch.close();
  } catch {
    return () => {};
  }
}

/* ---------------- IndexedDB local media store ---------------- */

function openMediaDb(): Promise<IDBDatabase | null> {
  if (typeof indexedDB === 'undefined') return Promise.resolve(null);
  return new Promise((resolve) => {
    try {
      const req = indexedDB.open(MEDIA_DB_NAME, 1);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains(MEDIA_STORE_NAME)) {
          db.createObjectStore(MEDIA_STORE_NAME);
        }
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

export async function saveLocalMediaWithStatus(
  path: string,
  dataUrl: string
): Promise<boolean> {
  const db = await openMediaDb();
  if (!db) return false;
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(MEDIA_STORE_NAME, 'readwrite');
      tx.objectStore(MEDIA_STORE_NAME).put(dataUrl, path);
      tx.oncomplete = () => resolve(true);
      tx.onerror = () => resolve(false);
    } catch {
      resolve(false);
    }
  });
}

export async function saveLocalMedia(path: string, dataUrl: string): Promise<string> {
  await saveLocalMediaWithStatus(path, dataUrl);
  return dataUrl;
}

export async function getLocalMedia(path: string): Promise<string | null> {
  const db = await openMediaDb();
  if (!db) return null;
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(MEDIA_STORE_NAME, 'readonly');
      const req = tx.objectStore(MEDIA_STORE_NAME).get(path);
      req.onsuccess = () => {
        const val = req.result;
        resolve(typeof val === 'string' && isSafeUrl(val) ? val : null);
      };
      req.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

async function getLocalMediaAny(path: string): Promise<string | null> {
  const db = await openMediaDb();
  if (!db) return null;
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(MEDIA_STORE_NAME, 'readonly');
      const req = tx.objectStore(MEDIA_STORE_NAME).get(path);
      req.onsuccess = () => {
        const val = req.result;
        if (typeof val === 'string' && (isSafeUrl(val) || isSafeAudioUrl(val))) {
          resolve(val);
        } else {
          resolve(null);
        }
      };
      req.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

export async function removeLocalMedia(paths: string[]): Promise<void> {
  if (paths.length === 0) return;
  const db = await openMediaDb();
  if (!db) return;
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(MEDIA_STORE_NAME, 'readwrite');
      const store = tx.objectStore(MEDIA_STORE_NAME);
      for (const path of paths) store.delete(path);
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
    } catch {
      resolve();
    }
  });
}

/* ---------------- Free local auth & profile ---------------- */

export function isOwnedLocalPath(path: string | null | undefined, userId: string): path is string {
  if (!path || !userId) return false;
  if (path.includes('..') || path.startsWith('/')) return false;
  return path.startsWith(`${userId}/`);
}

function getStoredSessionUid(): string | null {
  try {
    return localStorage.getItem(SESSION_KEY) ?? sessionStorage.getItem(SESSION_KEY);
  } catch {
    return null;
  }
}

function setStoredSessionUid(userId: string, rememberMe = true): void {
  try {
    if (rememberMe) {
      localStorage.setItem(SESSION_KEY, userId);
      sessionStorage.removeItem(SESSION_KEY);
    } else {
      sessionStorage.setItem(SESSION_KEY, userId);
      localStorage.removeItem(SESSION_KEY);
    }
  } catch {
    // Ignore storage errors
  }
}

export async function getActiveLocalUser(): Promise<LocalUser | null> {
  const accounts = ensurePermanentAdminAccount();
  const uid = getStoredSessionUid();
  if (!uid) return null;
  const found = accounts.find((a) => a.id === uid);
  if (!found || found.isGuest || found.suspended) {
    signOutLocalAccount();
    return null;
  }

  return hydrateAccountMedia(found);
}

export interface AuthActionOptions {
  rememberMe?: boolean;
  avatarDataUrl?: string | null;
  lang?: 'bn' | 'en';
}

export async function registerLocalAccount(
  name: string,
  email: string,
  password: string,
  options?: AuthActionOptions
): Promise<LocalUser> {
  const isBn = (options?.lang ?? 'bn') === 'bn';
  const settings = loadAdminSettings();
  if (!settings.allowNewSignups) {
    throw new Error(
      isBn
        ? 'অ্যাডমিন সাময়িকভাবে নতুন অ্যাকাউন্ট খোলা বন্ধ রেখেছেন'
        : 'New sign-ups are currently paused by the administrator.'
    );
  }

  const cleanEmail = email.trim().toLowerCase();
  const cleanName = name.trim();

  if (cleanName.length < 2) {
    throw new Error(
      isBn ? 'কমপক্ষে ২ অক্ষরের পুরো নাম দিন' : 'Please enter your full name (at least 2 characters)'
    );
  }
  if (cleanEmail === ADMIN_EMAIL) {
    throw new Error(
      isBn ? 'এই ইমেইলটি সংরক্ষিত' : 'This email address is reserved.'
    );
  }
  if (!cleanEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
    throw new Error(isBn ? 'সঠিক ইমেইল অ্যাড্রেস দিন' : 'Please enter a valid email address');
  }
  if (password.length < 6) {
    throw new Error(
      isBn ? 'পাসওয়ার্ড কমপক্ষে ৬ অক্ষরের হতে হবে' : 'Password must be at least 6 characters'
    );
  }

  const accounts = ensurePermanentAdminAccount();
  if (accounts.some((a) => !a.isGuest && a.email === cleanEmail)) {
    throw new Error(
      isBn
        ? 'এই ইমেইল দিয়ে ইতিমধ্যেই অ্যাকাউন্ট আছে — লগইন করুন'
        : 'An account with this email already exists. Please log in.'
    );
  }

  const safeAvatar =
    options?.avatarDataUrl && isSafeUrl(options.avatarDataUrl)
      ? options.avatarDataUrl
      : DEFAULT_AVATAR;

  const salt = createSalt();
  const passwordHash = await hashPassword(password, salt);
  const newAccount: StoredAccount = {
    id: generateId('user'),
    email: cleanEmail,
    name: cleanName,
    bio: '',
    avatar: safeAvatar,
    role: 'user',
    isPermanentAdmin: false,
    suspended: false,
    passwordSalt: salt,
    passwordHash,
    created_at: new Date().toISOString(),
  };

  writeJson(ACCOUNTS_KEY, [...accounts, newAccount]);
  setStoredSessionUid(newAccount.id, options?.rememberMe ?? true);
  return toPublicUser(newAccount);
}

export async function loginLocalAccount(
  email: string,
  password: string,
  name?: string,
  options?: AuthActionOptions
): Promise<LocalUser> {
  const isBn = (options?.lang ?? 'bn') === 'bn';
  const rawIdentifier = email.trim();
  const cleanEmail = rawIdentifier.toLowerCase();
  const cleanName = (name ?? '').trim();
  const isAdminIdentifier =
    cleanEmail === ADMIN_USERNAME.toLowerCase() || cleanEmail === ADMIN_EMAIL;

  if (!rawIdentifier) {
    throw new Error(
      isBn ? 'ইমেইল বা ইউজারনেম দিন' : 'Please enter your email or username'
    );
  }
  if (!isAdminIdentifier && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
    throw new Error(isBn ? 'সঠিক ইমেইল অ্যাড্রেস দিন' : 'Please enter a valid email address');
  }
  if (!password) {
    throw new Error(isBn ? 'পাসওয়ার্ড দিন' : 'Please enter your password');
  }

  const accounts = ensurePermanentAdminAccount();
  const found = isAdminIdentifier
    ? accounts.find((a) => a.id === ADMIN_ACCOUNT_ID)
    : accounts.find((a) => !a.isGuest && a.email === cleanEmail);

  if (!found) {
    throw new Error(
      isBn
        ? 'এই ইমেইলে কোনো অ্যাকাউন্ট পাওয়া যায়নি। আগে সাইন আপ করুন।'
        : 'No account found with this email. Please sign up first.'
    );
  }

  if (found.suspended && found.id !== ADMIN_ACCOUNT_ID) {
    throw new Error(
      isBn
        ? 'এই অ্যাকাউন্টটি অ্যাডমিন কর্তৃক সাময়িকভাবে স্থগিত করা হয়েছে'
        : 'This account has been suspended by the administrator.'
    );
  }

  if (found.passwordHash && found.passwordSalt) {
    const attempt = await hashPassword(password, found.passwordSalt);
    if (attempt !== found.passwordHash) {
      throw new Error(isBn ? 'পাসওয়ার্ড সঠিক নয়' : 'Incorrect password. Please try again.');
    }
  }

  // If the user explicitly entered a name during login (non-admin), gently verify it matches
  if (
    !isAdminIdentifier &&
    cleanName &&
    found.name.trim().toLowerCase() !== cleanName.toLowerCase()
  ) {
    throw new Error(
      isBn
        ? 'নামটি এই অ্যাকাউন্টের সাথে মিলছে না'
        : 'The name does not match this account.'
    );
  }

  setStoredSessionUid(found.id, options?.rememberMe ?? true);
  return hydrateAccountMedia(found);
}

export interface RemoteAccountPayload {
  uid: string;
  email: string;
  name?: string;
  bio?: string;
  work?: string;
  location?: string;
  mood?: string;
  avatarUrl?: string | null;
  coverUrl?: string | null;
  coverStyle?: StoryBgStyle;
}

export async function syncRemoteAccountToLocal(
  payload: RemoteAccountPayload
): Promise<LocalUser> {
  const accounts = readJson<StoredAccount[]>(ACCOUNTS_KEY, []);
  const cleanEmail = payload.email.trim().toLowerCase();
  const idx = accounts.findIndex((a) => a.id === payload.uid || (cleanEmail && a.email === cleanEmail));

  const safeAvatar =
    payload.avatarUrl && isSafeUrl(payload.avatarUrl) ? payload.avatarUrl : DEFAULT_AVATAR;
  const safeCover =
    payload.coverUrl && isSafeUrl(payload.coverUrl) ? payload.coverUrl : null;

  let nextAccount: StoredAccount;
  if (idx === -1) {
    nextAccount = {
      id: payload.uid,
      email: cleanEmail || `${payload.uid}@chatbc.local`,
      name: (payload.name ?? '').trim() || 'ChatBC User',
      bio: payload.bio ?? '',
      work: payload.work ?? '',
      location: payload.location ?? '',
      mood: payload.mood ?? '',
      cover_style: payload.coverStyle ?? 'royal',
      cover_url: safeCover,
      avatar: safeAvatar,
      created_at: new Date().toISOString(),
    };
    writeJson(ACCOUNTS_KEY, [...accounts, nextAccount]);
  } else {
    const existing = accounts[idx];
    nextAccount = {
      ...existing,
      email: cleanEmail || existing.email,
      name: (payload.name ?? '').trim() || existing.name,
      bio: payload.bio ?? existing.bio,
      work: payload.work ?? existing.work,
      location: payload.location ?? existing.location,
      mood: payload.mood ?? existing.mood,
      cover_style: payload.coverStyle ?? existing.cover_style ?? 'royal',
      cover_url: safeCover ?? existing.cover_url ?? null,
      avatar: payload.avatarUrl && isSafeUrl(payload.avatarUrl) ? payload.avatarUrl : existing.avatar,
    };
    const nextAccounts = [...accounts];
    nextAccounts[idx] = nextAccount;
    writeJson(ACCOUNTS_KEY, nextAccounts);
  }

  setStoredSessionUid(nextAccount.id, true);
  return hydrateAccountMedia(nextAccount);
}

export function signOutLocalAccount(): void {
  try {
    localStorage.removeItem(SESSION_KEY);
    sessionStorage.removeItem(SESSION_KEY);
  } catch {
    // Ignore storage errors
  }
}

export interface ProfileUpdateExtras {
  work?: string;
  location?: string;
  mood?: string;
  coverStyle?: StoryBgStyle;
  newCoverDataUrl?: string | null;
  resetCover?: boolean;
}

export async function updateLocalProfile(
  user: LocalUser,
  name: string,
  bio: string,
  newAvatarDataUrl?: string | null,
  resetAvatar = false,
  extras?: ProfileUpdateExtras
): Promise<{ user: LocalUser; cleanedPrevious: boolean }> {
  const accounts = readJson<StoredAccount[]>(ACCOUNTS_KEY, []);
  const accountIndex = accounts.findIndex((a) => a.id === user.id);
  if (accountIndex === -1) {
    throw new Error('Account not found');
  }

  const cleanName = name.trim();
  if (cleanName.length < 2) {
    throw new Error('Name must be at least 2 characters');
  }
  const cleanBio = bio.trim().slice(0, 240);
  const cleanWork =
    extras?.work !== undefined ? extras.work.trim().slice(0, 80) : (user.work ?? '');
  const cleanLocation =
    extras?.location !== undefined ? extras.location.trim().slice(0, 80) : (user.location ?? '');
  const cleanMood =
    extras?.mood !== undefined ? extras.mood.trim().slice(0, 80) : (user.mood ?? '');
  const cleanCoverStyle: StoryBgStyle =
    extras?.coverStyle ?? user.cover_style ?? 'royal';

  let nextAvatar = user.avatar;
  let nextAvatarPath = user.avatarPath;
  let cleanedPrevious = false;

  if (resetAvatar) {
    if (isOwnedLocalPath(user.avatarPath, user.id)) {
      await removeLocalMedia([user.avatarPath]);
      cleanedPrevious = true;
    }
    nextAvatar = isMasterAdmin(user) ? ADMIN_AVATAR_DATA_URL : DEFAULT_AVATAR;
    nextAvatarPath = undefined;
  } else if (newAvatarDataUrl && isSafeUrl(newAvatarDataUrl)) {
    if (newAvatarDataUrl.startsWith('data:image/svg+xml;utf8,')) {
      if (isOwnedLocalPath(user.avatarPath, user.id)) {
        await removeLocalMedia([user.avatarPath]);
        cleanedPrevious = true;
      }
      nextAvatar = newAvatarDataUrl;
      nextAvatarPath = undefined;
    } else {
      const path = `${user.id}/avatars/${Date.now()}.jpg`;
      const savedInIdb = await saveLocalMediaWithStatus(path, newAvatarDataUrl);
      if (savedInIdb) {
        if (isOwnedLocalPath(user.avatarPath, user.id) && user.avatarPath !== path) {
          await removeLocalMedia([user.avatarPath]);
          cleanedPrevious = true;
        }
        nextAvatar = newAvatarDataUrl;
        nextAvatarPath = path;
      } else {
        // Fallback when IndexedDB is unavailable (e.g. strict WebView/sandbox): keep dataUrl directly
        if (isOwnedLocalPath(user.avatarPath, user.id)) {
          await removeLocalMedia([user.avatarPath]);
          cleanedPrevious = true;
        }
        nextAvatar = newAvatarDataUrl;
        nextAvatarPath = undefined;
      }
    }
  }

  let nextCoverUrl: string | null = user.cover_url && isSafeUrl(user.cover_url) ? user.cover_url : null;
  let nextCoverPath: string | undefined = user.cover_path;

  if (extras?.resetCover) {
    if (isOwnedLocalPath(user.cover_path, user.id)) {
      await removeLocalMedia([user.cover_path]);
      cleanedPrevious = true;
    }
    nextCoverUrl = null;
    nextCoverPath = undefined;
  } else if (extras?.newCoverDataUrl && isSafeUrl(extras.newCoverDataUrl)) {
    const coverPath = `${user.id}/covers/${Date.now()}.jpg`;
    const savedCoverInIdb = await saveLocalMediaWithStatus(coverPath, extras.newCoverDataUrl);
    if (savedCoverInIdb) {
      if (isOwnedLocalPath(user.cover_path, user.id) && user.cover_path !== coverPath) {
        await removeLocalMedia([user.cover_path]);
        cleanedPrevious = true;
      }
      nextCoverUrl = extras.newCoverDataUrl;
      nextCoverPath = coverPath;
    } else {
      // Fallback when IndexedDB is unavailable (e.g. strict WebView/sandbox): keep dataUrl directly
      if (isOwnedLocalPath(user.cover_path, user.id)) {
        await removeLocalMedia([user.cover_path]);
        cleanedPrevious = true;
      }
      nextCoverUrl = extras.newCoverDataUrl;
      nextCoverPath = undefined;
    }
  }

  const updatedAccounts = accounts.map((acc) => {
    if (acc.id !== user.id) return acc;
    return {
      ...acc,
      name: cleanName,
      bio: cleanBio,
      work: cleanWork,
      location: cleanLocation,
      mood: cleanMood,
      cover_style: cleanCoverStyle,
      // Keep base64 out of localStorage only when safely stored in IndexedDB
      cover_url: nextCoverPath ? null : nextCoverUrl,
      cover_path: nextCoverPath,
      avatar: nextAvatarPath ? DEFAULT_AVATAR : nextAvatar,
      avatarPath: nextAvatarPath,
    };
  });
  writeJson(ACCOUNTS_KEY, updatedAccounts);

  // Sync updated author name/avatar onto user's existing posts and comments
  const posts = readJson<PostItem[]>(POSTS_KEY, []);
  const syncedPosts = posts.map((p) =>
    p.user_id === user.id
      ? {
          ...p,
          author_name: cleanName,
          author_avatar: nextAvatarPath ? nextAvatarPath : nextAvatar,
        }
      : p
  );
  writeJson(POSTS_KEY, syncedPosts);

  const commentsMap = readJson<Record<string, CommentItem[]>>(COMMENTS_KEY, {});
  const nextCommentsMap: Record<string, CommentItem[]> = {};
  for (const [pid, list] of Object.entries(commentsMap)) {
    nextCommentsMap[pid] = list.map((c) =>
      c.user_id === user.id
        ? {
            ...c,
            author_name: cleanName,
            author_avatar: nextAvatarPath ? nextAvatarPath : nextAvatar,
          }
        : c
    );
  }
  writeJson(COMMENTS_KEY, nextCommentsMap);

  const stories = readJson<StoryItem[]>(STORIES_KEY, []);
  const syncedStories = stories.map((s) =>
    s.user_id === user.id
      ? {
          ...s,
          author_name: cleanName,
          author_avatar: nextAvatarPath ? nextAvatarPath : nextAvatar,
        }
      : s
  );
  writeJson(STORIES_KEY, syncedStories);

  const notifications = readJson<NotificationItem[]>(NOTIFICATIONS_KEY, []);
  const syncedNotifications = notifications.map((n) =>
    n.actor_id === user.id
      ? {
          ...n,
          actor_name: cleanName,
          actor_avatar: nextAvatarPath ? nextAvatarPath : nextAvatar,
        }
      : n
  );
  writeJson(NOTIFICATIONS_KEY, syncedNotifications);

  broadcastLiveEvent({ type: 'profile_updated', userId: user.id });
  broadcastLiveEvent({ type: 'stories_updated' });
  broadcastLiveEvent({ type: 'notifications_updated' });

  return {
    user: {
      ...user,
      name: cleanName,
      bio: cleanBio,
      work: cleanWork,
      location: cleanLocation,
      mood: cleanMood,
      cover_style: cleanCoverStyle,
      cover_url: nextCoverUrl,
      cover_path: nextCoverPath,
      avatar: nextAvatar,
      avatarPath: nextAvatarPath,
    },
    cleanedPrevious,
  };
}

/* ---------------- Posts, Likes & Comments ---------------- */

async function resolveAvatarRef(raw: string | null | undefined): Promise<string | null> {
  if (!raw) return null;
  if (isSafeUrl(raw)) return raw;
  const loaded = await getLocalMedia(raw);
  return loaded;
}

export async function loadLocalPosts(): Promise<PostItem[]> {
  const stored = readJson<PostItem[]>(POSTS_KEY, []);
  const hydrated = await Promise.all(
    stored.map(async (p) => {
      const imageUrl = p.image_path ? await getLocalMedia(p.image_path) : p.image_url;
      const authorAvatar = await resolveAvatarRef(p.author_avatar);
      return {
        ...p,
        image_url: imageUrl && isSafeUrl(imageUrl) ? imageUrl : null,
        author_avatar: authorAvatar,
      };
    })
  );
  return hydrated.sort(
    (a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime()
  );
}

export async function createLocalPost(
  user: LocalUser,
  content: string,
  imageDataUrl: string | null
): Promise<PostItem> {
  if (!isMasterAdmin(user) && !loadAdminSettings().allowNewPosts) {
    throw new Error('অ্যাডমিন সাময়িকভাবে নতুন পোস্ট করা বন্ধ রেখেছেন');
  }
  const trimmed = content.trim();
  if (!trimmed && !imageDataUrl) {
    throw new Error('পোস্টের লেখা বা একটি ছবি দিন');
  }

  let imagePath: string | null = null;
  if (imageDataUrl) {
    const fileId = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
    imagePath = `${user.id}/posts/${fileId}.jpg`;
    await saveLocalMedia(imagePath, imageDataUrl);
  }

  const storedPost: PostItem = {
    id: generateId('post'),
    user_id: user.id,
    author_name: user.name,
    author_avatar: user.avatarPath || (isMasterAdmin(user) ? ADMIN_AVATAR_DATA_URL : null),
    content: trimmed,
    image_url: null, // Hydrated from IndexedDB via image_path
    image_path: imagePath,
    created_at: new Date().toISOString(),
  };

  const existing = readJson<PostItem[]>(POSTS_KEY, []);
  writeJson(POSTS_KEY, [storedPost, ...existing]);
  broadcastLiveEvent({ type: 'posts_updated' });

  return {
    ...storedPost,
    author_avatar: isSafeUrl(user.avatar) ? user.avatar : null,
    image_url: imageDataUrl,
  };
}

export async function deleteLocalPost(
  userId: string,
  post: PostItem
): Promise<{ storageCleaned: boolean }> {
  if (post.user_id !== userId) {
    throw new Error('শুধুমাত্র নিজের পোস্ট মুছে ফেলা যাবে');
  }

  const existing = readJson<PostItem[]>(POSTS_KEY, []);
  writeJson(
    POSTS_KEY,
    existing.filter((p) => p.id !== post.id)
  );

  const likesMap = readJson<Record<string, string[]>>(LIKES_KEY, {});
  delete likesMap[post.id];
  writeJson(LIKES_KEY, likesMap);

  const reactionsMap = readJson<Record<string, Record<string, PostReactionType>>>(
    POST_REACTIONS_KEY,
    {}
  );
  delete reactionsMap[post.id];
  writeJson(POST_REACTIONS_KEY, reactionsMap);

  const commentsMap = readJson<Record<string, CommentItem[]>>(COMMENTS_KEY, {});
  delete commentsMap[post.id];
  writeJson(COMMENTS_KEY, commentsMap);

  removePostFromAllBookmarks(post.id);

  let storageCleaned = false;
  if (isOwnedLocalPath(post.image_path, userId)) {
    await removeLocalMedia([post.image_path]);
    storageCleaned = true;
  }

  broadcastLiveEvent({ type: 'posts_updated' });
  broadcastLiveEvent({ type: 'likes_updated' });
  broadcastLiveEvent({ type: 'comments_updated' });

  return { storageCleaned };
}

export function loadLocalLikesMap(): Record<string, string[]> {
  return readJson<Record<string, string[]>>(LIKES_KEY, {});
}

export function loadLocalPostReactionsMap(): Record<string, Record<string, PostReactionType>> {
  const reactions = readJson<Record<string, Record<string, PostReactionType>>>(
    POST_REACTIONS_KEY,
    {}
  );
  const legacyLikes = readJson<Record<string, string[]>>(LIKES_KEY, {});
  const merged: Record<string, Record<string, PostReactionType>> = {};

  for (const [postId, users] of Object.entries(legacyLikes)) {
    if (!Array.isArray(users) || users.length === 0) continue;
    merged[postId] = {};
    for (const uid of users) {
      merged[postId][uid] = 'like';
    }
  }

  for (const [postId, map] of Object.entries(reactions)) {
    if (!map || typeof map !== 'object') continue;
    merged[postId] = { ...(merged[postId] ?? {}), ...map };
  }

  return merged;
}

export function setLocalPostReaction(
  postId: string,
  userId: string,
  reaction: PostReactionType
): {
  reactionsMap: Record<string, Record<string, PostReactionType>>;
  applied: PostReactionType | null;
} {
  const current = loadLocalPostReactionsMap();
  const postReactions: Record<string, PostReactionType> = { ...(current[postId] ?? {}) };
  let applied: PostReactionType | null = reaction;

  if (postReactions[userId] === reaction) {
    delete postReactions[userId];
    applied = null;
  } else {
    postReactions[userId] = reaction;
  }

  const updated = { ...current, [postId]: postReactions };
  writeJson(POST_REACTIONS_KEY, updated);

  // Keep legacy likes key synced for backward compatibility
  const legacyLikes = readJson<Record<string, string[]>>(LIKES_KEY, {});
  writeJson(LIKES_KEY, { ...legacyLikes, [postId]: Object.keys(postReactions) });

  broadcastLiveEvent({ type: 'likes_updated' });
  return { reactionsMap: updated, applied };
}

export function toggleLocalLike(postId: string, userId: string): Record<string, string[]> {
  const map = readJson<Record<string, string[]>>(LIKES_KEY, {});
  const list = map[postId] ?? [];
  const next = list.includes(userId)
    ? list.filter((id) => id !== userId)
    : [...list, userId];
  const updated = { ...map, [postId]: next };
  writeJson(LIKES_KEY, updated);
  broadcastLiveEvent({ type: 'likes_updated' });
  return updated;
}

export async function loadLocalCommentsMap(): Promise<Record<string, CommentItem[]>> {
  const stored = readJson<Record<string, CommentItem[]>>(COMMENTS_KEY, {});
  const result: Record<string, CommentItem[]> = {};
  for (const [postId, list] of Object.entries(stored)) {
    result[postId] = await Promise.all(
      list.map(async (c) => ({
        ...c,
        author_avatar: await resolveAvatarRef(c.author_avatar),
      }))
    );
  }
  return result;
}

export async function addLocalComment(
  postId: string,
  user: LocalUser,
  content: string
): Promise<CommentItem> {
  const trimmed = content.trim();
  if (!trimmed) throw new Error('মন্তব্য লিখুন');
  if (trimmed.length > 1000) throw new Error('মন্তব্য সর্বোচ্চ ১০০০ অক্ষরের মধ্যে রাখুন');

  const storedComment: CommentItem = {
    id: generateId('cmt'),
    post_id: postId,
    user_id: user.id,
    author_name: user.name,
    author_avatar: user.avatarPath || null,
    content: trimmed,
    created_at: new Date().toISOString(),
  };

  const map = readJson<Record<string, CommentItem[]>>(COMMENTS_KEY, {});
  const list = map[postId] ?? [];
  writeJson(COMMENTS_KEY, { ...map, [postId]: [...list, storedComment] });
  broadcastLiveEvent({ type: 'comments_updated' });

  return {
    ...storedComment,
    author_avatar: isSafeUrl(user.avatar) ? user.avatar : null,
  };
}

export function deleteLocalComment(postId: string, commentId: string, userId: string): void {
  const map = readJson<Record<string, CommentItem[]>>(COMMENTS_KEY, {});
  const list = map[postId] ?? [];
  const next = list.filter((c) => !(c.id === commentId && c.user_id === userId));
  writeJson(COMMENTS_KEY, { ...map, [postId]: next });
  broadcastLiveEvent({ type: 'comments_updated' });
}

/* ---------------- Messenger (Facebook-style Chat) ---------------- */

export function getConversationId(userA: string, userB: string): string {
  return [userA, userB].sort().join('__');
}

export async function listPublicAccounts(): Promise<LocalUser[]> {
  const accounts = ensurePermanentAdminAccount();
  return Promise.all(accounts.map((acc) => hydrateAccountMedia(acc)));
}

export async function loadMessagesForUser(userId: string): Promise<ChatMessage[]> {
  const all = readJson<ChatMessage[]>(MESSAGES_KEY, []);
  const mine = all.filter((m) => m.sender_id === userId || m.recipient_id === userId);
  const hydrated = await Promise.all(
    mine.map(async (m) => {
      const imageUrl = m.image_path ? await getLocalMedia(m.image_path) : m.image_url;
      const audioUrl = m.audio_path ? await getLocalMediaAny(m.audio_path) : m.audio_url;
      return {
        ...m,
        image_url: imageUrl && isSafeUrl(imageUrl) ? imageUrl : null,
        audio_url: audioUrl && isSafeAudioUrl(audioUrl) ? audioUrl : null,
        reactions: m.reactions && typeof m.reactions === 'object' ? m.reactions : {},
        read_by: Array.isArray(m.read_by) ? m.read_by : [m.sender_id],
      };
    })
  );
  return hydrated.sort(
    (a, b) => new Date(a.created_at).getTime() - new Date(b.created_at).getTime()
  );
}

export interface SendMessageOptions {
  text?: string;
  imageDataUrl?: string | null;
  audioDataUrl?: string | null;
  audioDuration?: number;
  callType?: 'audio';
  callDuration?: number;
  replyTo?: MessageReplyRef | null;
}

export async function sendLocalMessage(
  sender: LocalUser,
  recipientId: string,
  options: SendMessageOptions
): Promise<ChatMessage> {
  const trimmed = (options.text ?? '').trim();
  const imageDataUrl = options.imageDataUrl ?? null;
  const audioDataUrl = options.audioDataUrl ?? null;
  const isCallLog = Boolean(options.callType);

  if (!trimmed && !imageDataUrl && !audioDataUrl && !isCallLog) {
    throw new Error('Empty message');
  }

  let imagePath: string | null = null;
  if (imageDataUrl && isSafeUrl(imageDataUrl)) {
    const fileId = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
    imagePath = `${sender.id}/messages/${fileId}.jpg`;
    await saveLocalMedia(imagePath, imageDataUrl);
  }

  let audioPath: string | null = null;
  if (audioDataUrl && isSafeAudioUrl(audioDataUrl)) {
    const fileId = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
    audioPath = `${sender.id}/messages/${fileId}.audio`;
    await saveLocalMedia(audioPath, audioDataUrl);
  }

  const storedMsg: ChatMessage = {
    id: generateId('msg'),
    conversation_id: getConversationId(sender.id, recipientId),
    sender_id: sender.id,
    recipient_id: recipientId,
    text: trimmed,
    image_url: null,
    image_path: imagePath,
    audio_url: null,
    audio_path: audioPath,
    audio_duration: options.audioDuration,
    call_type: options.callType,
    call_duration: options.callDuration,
    reply_to: options.replyTo ?? null,
    reactions: {},
    read_by: [sender.id],
    created_at: new Date().toISOString(),
  };

  const existing = readJson<ChatMessage[]>(MESSAGES_KEY, []);
  writeJson(MESSAGES_KEY, [...existing, storedMsg]);
  broadcastLiveEvent({ type: 'messages_updated' });

  return {
    ...storedMsg,
    image_url: imageDataUrl,
    audio_url: audioDataUrl,
  };
}

export function toggleLocalMessageReaction(
  messageId: string,
  userId: string,
  emoji: string
): ChatMessage[] {
  const all = readJson<ChatMessage[]>(MESSAGES_KEY, []);
  const next = all.map((m) => {
    if (m.id !== messageId) return m;
    const reactions = { ...(m.reactions ?? {}) };
    if (reactions[userId] === emoji) {
      delete reactions[userId];
    } else {
      reactions[userId] = emoji;
    }
    return { ...m, reactions };
  });
  writeJson(MESSAGES_KEY, next);
  broadcastLiveEvent({ type: 'messages_updated' });
  return next;
}

export function markConversationAsRead(userId: string, peerId: string): boolean {
  const convId = getConversationId(userId, peerId);
  const all = readJson<ChatMessage[]>(MESSAGES_KEY, []);
  let changed = false;
  const next = all.map((m) => {
    if (m.conversation_id !== convId) return m;
    if (m.recipient_id !== userId) return m;
    const readBy = Array.isArray(m.read_by) ? m.read_by : [m.sender_id];
    if (readBy.includes(userId)) return m;
    changed = true;
    return { ...m, read_by: [...readBy, userId] };
  });
  if (changed) {
    writeJson(MESSAGES_KEY, next);
    broadcastLiveEvent({ type: 'messages_updated' });
  }
  return changed;
}

export async function deleteLocalMessage(
  messageId: string,
  userId: string
): Promise<boolean> {
  const all = readJson<ChatMessage[]>(MESSAGES_KEY, []);
  const target = all.find((m) => m.id === messageId);
  if (!target || target.sender_id !== userId) return false;

  writeJson(
    MESSAGES_KEY,
    all.filter((m) => m.id !== messageId)
  );

  const toRemove: string[] = [];
  if (isOwnedLocalPath(target.image_path, userId)) toRemove.push(target.image_path);
  if (isOwnedLocalPath(target.audio_path, userId)) toRemove.push(target.audio_path);
  if (toRemove.length > 0) {
    await removeLocalMedia(toRemove);
  }

  broadcastLiveEvent({ type: 'messages_updated' });
  return true;
}

/* ---------------- Advanced Friend Requests ---------------- */

export function loadAllFriendRequests(): FriendRequest[] {
  return readJson<FriendRequest[]>(FRIEND_REQUESTS_KEY, []).sort(
    (a, b) => new Date(b.updated_at).getTime() - new Date(a.updated_at).getTime()
  );
}

export function loadFriendRequestsForUser(userId: string): FriendRequest[] {
  const all = loadAllFriendRequests();
  return all.filter((r) => r.from_user_id === userId || r.to_user_id === userId);
}

export function getFriendIdsForUser(userId: string, requests: FriendRequest[]): string[] {
  const ids = new Set<string>();
  for (const r of requests) {
    if (r.status !== 'accepted') continue;
    if (r.from_user_id === userId) ids.add(r.to_user_id);
    else if (r.to_user_id === userId) ids.add(r.from_user_id);
  }
  return Array.from(ids);
}

export function getMutualFriendIds(
  userA: string,
  userB: string,
  allRequests: FriendRequest[]
): string[] {
  if (!userA || !userB || userA === userB) return [];
  const aFriends = new Set(getFriendIdsForUser(userA, allRequests));
  return getFriendIdsForUser(userB, allRequests).filter((id) => aFriends.has(id));
}

export function getFriendshipRelation(
  userId: string,
  peerId: string,
  requests: FriendRequest[]
): { status: FriendshipRelation; request: FriendRequest | null } {
  const match = requests.find(
    (r) =>
      r.status !== 'declined' &&
      ((r.from_user_id === userId && r.to_user_id === peerId) ||
        (r.from_user_id === peerId && r.to_user_id === userId))
  );
  if (!match) return { status: 'none', request: null };
  if (match.status === 'accepted') return { status: 'friends', request: match };
  if (match.from_user_id === userId) return { status: 'outgoing_pending', request: match };
  return { status: 'incoming_pending', request: match };
}

export function sendFriendRequest(
  senderId: string,
  recipientId: string,
  note?: string
): FriendRequest {
  if (!senderId || !recipientId || senderId === recipientId) {
    throw new Error('Invalid recipient');
  }
  const all = readJson<FriendRequest[]>(FRIEND_REQUESTS_KEY, []);
  const existing = all.find(
    (r) =>
      r.status !== 'declined' &&
      ((r.from_user_id === senderId && r.to_user_id === recipientId) ||
        (r.from_user_id === recipientId && r.to_user_id === senderId))
  );
  if (existing) {
    return existing;
  }

  const now = new Date().toISOString();
  const cleanNote = (note ?? '').trim().slice(0, 160);
  const req: FriendRequest = {
    id: generateId('fr'),
    from_user_id: senderId,
    to_user_id: recipientId,
    note: cleanNote || undefined,
    status: 'pending',
    created_at: now,
    updated_at: now,
  };

  writeJson(FRIEND_REQUESTS_KEY, [req, ...all]);
  broadcastLiveEvent({ type: 'friends_updated' });
  return req;
}

export function acceptFriendRequest(requestId: string, currentUserId: string): FriendRequest | null {
  const all = readJson<FriendRequest[]>(FRIEND_REQUESTS_KEY, []);
  const now = new Date().toISOString();
  let updated: FriendRequest | null = null;
  const next = all.map((r) => {
    if (r.id === requestId && r.to_user_id === currentUserId && r.status === 'pending') {
      updated = { ...r, status: 'accepted', updated_at: now };
      return updated;
    }
    return r;
  });
  if (updated) {
    writeJson(FRIEND_REQUESTS_KEY, next);
    broadcastLiveEvent({ type: 'friends_updated' });
  }
  return updated;
}

export function declineFriendRequest(requestId: string, currentUserId: string): boolean {
  const all = readJson<FriendRequest[]>(FRIEND_REQUESTS_KEY, []);
  const target = all.find(
    (r) => r.id === requestId && r.to_user_id === currentUserId && r.status === 'pending'
  );
  if (!target) return false;
  writeJson(
    FRIEND_REQUESTS_KEY,
    all.filter((r) => r.id !== requestId)
  );
  broadcastLiveEvent({ type: 'friends_updated' });
  return true;
}

export function cancelFriendRequest(requestId: string, currentUserId: string): boolean {
  const all = readJson<FriendRequest[]>(FRIEND_REQUESTS_KEY, []);
  const target = all.find(
    (r) => r.id === requestId && r.from_user_id === currentUserId && r.status === 'pending'
  );
  if (!target) return false;
  writeJson(
    FRIEND_REQUESTS_KEY,
    all.filter((r) => r.id !== requestId)
  );
  broadcastLiveEvent({ type: 'friends_updated' });
  return true;
}

export function unfriendPeer(currentUserId: string, peerId: string): boolean {
  const all = readJson<FriendRequest[]>(FRIEND_REQUESTS_KEY, []);
  const next = all.filter(
    (r) =>
      !(
        r.status === 'accepted' &&
        ((r.from_user_id === currentUserId && r.to_user_id === peerId) ||
          (r.from_user_id === peerId && r.to_user_id === currentUserId))
      )
  );
  if (next.length === all.length) return false;
  writeJson(FRIEND_REQUESTS_KEY, next);
  broadcastLiveEvent({ type: 'friends_updated' });
  return true;
}

/* ---------------- 24-Hour Disappearing Stories ---------------- */

export interface CreateStoryOptions {
  caption?: string;
  imageDataUrl?: string | null;
  bgStyle?: StoryBgStyle;
}

export async function loadActiveStories(): Promise<StoryItem[]> {
  const raw = readJson<StoryItem[]>(STORIES_KEY, []);
  const now = Date.now();
  const active: StoryItem[] = [];
  const expiredMediaPaths: string[] = [];

  for (const s of raw) {
    const exp = new Date(s.expires_at).getTime();
    if (!Number.isNaN(exp) && exp > now) {
      active.push(s);
    } else if (s.media_path) {
      expiredMediaPaths.push(s.media_path);
    }
  }

  if (active.length !== raw.length) {
    writeJson(STORIES_KEY, active);
    if (expiredMediaPaths.length > 0) {
      await removeLocalMedia(expiredMediaPaths);
    }
  }

  const hydrated = await Promise.all(
    active.map(async (s) => {
      const mediaUrl = s.media_path ? await getLocalMedia(s.media_path) : s.media_url;
      const authorAvatar = await resolveAvatarRef(s.author_avatar);
      return {
        ...s,
        media_url: mediaUrl && isSafeUrl(mediaUrl) ? mediaUrl : null,
        author_avatar: authorAvatar,
        viewed_by: Array.isArray(s.viewed_by) ? s.viewed_by : [],
        reactions: s.reactions && typeof s.reactions === 'object' ? s.reactions : {},
      };
    })
  );

  return hydrated.sort(
    (a, b) => new Date(a.created_at).getTime() - new Date(b.created_at).getTime()
  );
}

export function groupStoriesByUser(
  stories: StoryItem[],
  currentUserId: string
): StoryGroup[] {
  const map = new Map<string, StoryGroup>();
  for (const s of stories) {
    const existing = map.get(s.user_id);
    const isUnviewed = !s.viewed_by.includes(currentUserId);
    if (!existing) {
      map.set(s.user_id, {
        user_id: s.user_id,
        author_name: s.author_name,
        author_avatar: s.author_avatar,
        stories: [s],
        hasUnviewed: isUnviewed,
        latestAt: s.created_at,
      });
    } else {
      existing.stories.push(s);
      existing.author_name = s.author_name;
      existing.author_avatar = s.author_avatar;
      if (isUnviewed) existing.hasUnviewed = true;
      if (new Date(s.created_at).getTime() > new Date(existing.latestAt).getTime()) {
        existing.latestAt = s.created_at;
      }
    }
  }

  return Array.from(map.values()).sort((a, b) => {
    // Current user's group always first after Create Story card
    if (a.user_id === currentUserId) return -1;
    if (b.user_id === currentUserId) return 1;
    if (a.hasUnviewed !== b.hasUnviewed) return a.hasUnviewed ? -1 : 1;
    return new Date(b.latestAt).getTime() - new Date(a.latestAt).getTime();
  });
}

export async function createLocalStory(
  user: LocalUser,
  options: CreateStoryOptions
): Promise<StoryItem> {
  if (!isMasterAdmin(user) && !loadAdminSettings().allowNewStories) {
    throw new Error('অ্যাডমিন সাময়িকভাবে নতুন স্টোরি বন্ধ রেখেছেন');
  }
  const caption = (options.caption ?? '').trim().slice(0, 260);
  const imageDataUrl = options.imageDataUrl ?? null;

  if (!caption && !imageDataUrl) {
    throw new Error('Empty story');
  }

  let mediaPath: string | null = null;
  if (imageDataUrl && isSafeUrl(imageDataUrl)) {
    const fileId = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
    mediaPath = `${user.id}/stories/${fileId}.jpg`;
    await saveLocalMedia(mediaPath, imageDataUrl);
  }

  const now = Date.now();
  const stored: StoryItem = {
    id: generateId('story'),
    user_id: user.id,
    author_name: user.name,
    author_avatar: user.avatarPath || (isMasterAdmin(user) ? ADMIN_AVATAR_DATA_URL : null),
    media_url: null,
    media_path: mediaPath,
    caption,
    bg_style: options.bgStyle ?? 'royal',
    viewed_by: [user.id],
    reactions: {},
    created_at: new Date(now).toISOString(),
    expires_at: new Date(now + STORY_TTL_MS).toISOString(),
  };

  const existing = readJson<StoryItem[]>(STORIES_KEY, []);
  writeJson(STORIES_KEY, [...existing, stored]);
  broadcastLiveEvent({ type: 'stories_updated' });

  return {
    ...stored,
    author_avatar: isSafeUrl(user.avatar) ? user.avatar : null,
    media_url: imageDataUrl,
  };
}

export function markStoryViewed(storyId: string, viewerId: string): boolean {
  const all = readJson<StoryItem[]>(STORIES_KEY, []);
  let changed = false;
  const next = all.map((s) => {
    if (s.id !== storyId) return s;
    const viewed = Array.isArray(s.viewed_by) ? s.viewed_by : [];
    if (viewed.includes(viewerId)) return s;
    changed = true;
    return { ...s, viewed_by: [...viewed, viewerId] };
  });
  if (changed) {
    writeJson(STORIES_KEY, next);
    broadcastLiveEvent({ type: 'stories_updated' });
  }
  return changed;
}

export function reactToStory(storyId: string, userId: string, emoji: string): void {
  const all = readJson<StoryItem[]>(STORIES_KEY, []);
  const next = all.map((s) => {
    if (s.id !== storyId) return s;
    const reactions = { ...(s.reactions ?? {}) };
    if (reactions[userId] === emoji) {
      delete reactions[userId];
    } else {
      reactions[userId] = emoji;
    }
    return { ...s, reactions };
  });
  writeJson(STORIES_KEY, next);
  broadcastLiveEvent({ type: 'stories_updated' });
}

export async function deleteLocalStory(storyId: string, userId: string): Promise<boolean> {
  const all = readJson<StoryItem[]>(STORIES_KEY, []);
  const target = all.find((s) => s.id === storyId);
  if (!target || target.user_id !== userId) return false;

  writeJson(
    STORIES_KEY,
    all.filter((s) => s.id !== storyId)
  );
  if (isOwnedLocalPath(target.media_path, userId)) {
    await removeLocalMedia([target.media_path]);
  }
  broadcastLiveEvent({ type: 'stories_updated' });
  return true;
}

/* ---------------- Notifications ---------------- */

export async function loadNotificationsForUser(userId: string): Promise<NotificationItem[]> {
  const all = readJson<NotificationItem[]>(NOTIFICATIONS_KEY, []);
  const mine = all.filter((n) => n.recipient_id === userId);
  const hydrated = await Promise.all(
    mine.map(async (n) => ({
      ...n,
      actor_avatar: await resolveAvatarRef(n.actor_avatar),
    }))
  );
  return hydrated.sort(
    (a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime()
  );
}

export interface CreateNotificationInput {
  recipientId: string;
  actor: LocalUser;
  type: NotificationType;
  targetId: string;
  preview?: string;
  emoji?: string;
}

export function createLocalNotification(input: CreateNotificationInput): NotificationItem | null {
  if (!input.recipientId || input.recipientId === input.actor.id) {
    return null;
  }

  const all = readJson<NotificationItem[]>(NOTIFICATIONS_KEY, []);
  const item: NotificationItem = {
    id: generateId('ntf'),
    recipient_id: input.recipientId,
    actor_id: input.actor.id,
    actor_name: input.actor.name,
    actor_avatar: input.actor.avatarPath || (isSafeUrl(input.actor.avatar) ? input.actor.avatar : null),
    type: input.type,
    target_id: input.targetId,
    preview: input.preview?.trim().slice(0, 90),
    emoji: input.emoji,
    read: false,
    created_at: new Date().toISOString(),
  };

  // Deduplicate rapid repeated reactions on the same target by the same actor
  const deduped =
    input.type === 'reaction' || input.type === 'story_reaction'
      ? all.filter(
          (n) =>
            !(
              n.recipient_id === input.recipientId &&
              n.actor_id === input.actor.id &&
              n.type === input.type &&
              n.target_id === input.targetId
            )
        )
      : all;

  writeJson(NOTIFICATIONS_KEY, [item, ...deduped].slice(0, 120));
  broadcastLiveEvent({ type: 'notifications_updated' });
  return {
    ...item,
    actor_avatar: isSafeUrl(input.actor.avatar) ? input.actor.avatar : null,
  };
}

export function markNotificationRead(notificationId: string, userId: string): boolean {
  const all = readJson<NotificationItem[]>(NOTIFICATIONS_KEY, []);
  let changed = false;
  const next = all.map((n) => {
    if (n.id === notificationId && n.recipient_id === userId && !n.read) {
      changed = true;
      return { ...n, read: true };
    }
    return n;
  });
  if (changed) {
    writeJson(NOTIFICATIONS_KEY, next);
    broadcastLiveEvent({ type: 'notifications_updated' });
  }
  return changed;
}

export function markAllNotificationsRead(userId: string): boolean {
  const all = readJson<NotificationItem[]>(NOTIFICATIONS_KEY, []);
  let changed = false;
  const next = all.map((n) => {
    if (n.recipient_id === userId && !n.read) {
      changed = true;
      return { ...n, read: true };
    }
    return n;
  });
  if (changed) {
    writeJson(NOTIFICATIONS_KEY, next);
    broadcastLiveEvent({ type: 'notifications_updated' });
  }
  return changed;
}

/* ---------------- Post Bookmarks / Saved Posts ---------------- */

export function loadUserBookmarks(userId: string): string[] {
  if (!userId) return [];
  const map = readJson<Record<string, string[]>>(BOOKMARKS_KEY, {});
  const list = map[userId];
  return Array.isArray(list) ? list : [];
}

export function toggleLocalBookmark(userId: string, postId: string): {
  saved: boolean;
  bookmarks: string[];
} {
  if (!userId || !postId) return { saved: false, bookmarks: [] };
  const map = readJson<Record<string, string[]>>(BOOKMARKS_KEY, {});
  const current = Array.isArray(map[userId]) ? map[userId] : [];
  const exists = current.includes(postId);
  const next = exists ? current.filter((id) => id !== postId) : [postId, ...current];
  map[userId] = next;
  writeJson(BOOKMARKS_KEY, map);
  broadcastLiveEvent({ type: 'bookmarks_updated' });
  return { saved: !exists, bookmarks: next };
}

export function removePostFromAllBookmarks(postId: string): void {
  if (!postId) return;
  const map = readJson<Record<string, string[]>>(BOOKMARKS_KEY, {});
  let changed = false;
  for (const [uid, list] of Object.entries(map)) {
    if (Array.isArray(list) && list.includes(postId)) {
      map[uid] = list.filter((id) => id !== postId);
      changed = true;
    }
  }
  if (changed) {
    writeJson(BOOKMARKS_KEY, map);
    broadcastLiveEvent({ type: 'bookmarks_updated' });
  }
}

/* ---------------- Master Admin Control Panel (Zilani Exclusive) ---------------- */

const DEFAULT_ADMIN_SETTINGS: AdminSettings = {
  allowNewSignups: true,
  allowNewPosts: true,
  allowNewStories: true,
};

function assertMasterAdmin(actor: LocalUser | null | undefined): void {
  if (!isMasterAdmin(actor)) {
    throw new Error('Forbidden: Only the master Admin account (Zilani) has permission.');
  }
}

function appendAdminAudit(action: string, detail: string): void {
  const existing = readJson<AdminAuditEntry[]>(ADMIN_AUDIT_KEY, []);
  const entry: AdminAuditEntry = {
    id: generateId('audit'),
    action,
    detail: detail.slice(0, 180),
    created_at: new Date().toISOString(),
  };
  writeJson(ADMIN_AUDIT_KEY, [entry, ...existing].slice(0, 120));
}

export function loadAdminSettings(): AdminSettings {
  const raw = readJson<Partial<AdminSettings>>(ADMIN_SETTINGS_KEY, {});
  return {
    allowNewSignups:
      typeof raw.allowNewSignups === 'boolean'
        ? raw.allowNewSignups
        : DEFAULT_ADMIN_SETTINGS.allowNewSignups,
    allowNewPosts:
      typeof raw.allowNewPosts === 'boolean'
        ? raw.allowNewPosts
        : DEFAULT_ADMIN_SETTINGS.allowNewPosts,
    allowNewStories:
      typeof raw.allowNewStories === 'boolean'
        ? raw.allowNewStories
        : DEFAULT_ADMIN_SETTINGS.allowNewStories,
  };
}

export function updateAdminSettings(
  actor: LocalUser,
  patch: Partial<AdminSettings>
): AdminSettings {
  assertMasterAdmin(actor);
  const current = loadAdminSettings();
  const next: AdminSettings = {
    allowNewSignups: patch.allowNewSignups ?? current.allowNewSignups,
    allowNewPosts: patch.allowNewPosts ?? current.allowNewPosts,
    allowNewStories: patch.allowNewStories ?? current.allowNewStories,
  };
  writeJson(ADMIN_SETTINGS_KEY, next);
  appendAdminAudit(
    'settings_updated',
    `signups=${next.allowNewSignups}, posts=${next.allowNewPosts}, stories=${next.allowNewStories}`
  );
  broadcastLiveEvent({ type: 'admin_updated' });
  return next;
}

export function loadAdminAuditLog(actor: LocalUser): AdminAuditEntry[] {
  assertMasterAdmin(actor);
  return readJson<AdminAuditEntry[]>(ADMIN_AUDIT_KEY, []);
}

export function clearAdminAuditLog(actor: LocalUser): void {
  assertMasterAdmin(actor);
  writeJson(ADMIN_AUDIT_KEY, []);
  broadcastLiveEvent({ type: 'admin_updated' });
}

export function countAllMessagesForAdmin(actor: LocalUser): number {
  assertMasterAdmin(actor);
  return readJson<ChatMessage[]>(MESSAGES_KEY, []).length;
}

export function adminToggleUserSuspended(
  actor: LocalUser,
  targetUserId: string,
  suspended: boolean
): boolean {
  assertMasterAdmin(actor);
  if (!targetUserId || targetUserId === ADMIN_ACCOUNT_ID) {
    throw new Error('Permanent Admin account cannot be suspended.');
  }
  const accounts = ensurePermanentAdminAccount();
  let changed = false;
  let targetName = '';
  const next = accounts.map((acc) => {
    if (acc.id !== targetUserId) return acc;
    changed = true;
    targetName = acc.name;
    return { ...acc, suspended };
  });
  if (changed) {
    writeJson(ACCOUNTS_KEY, next);
    appendAdminAudit(suspended ? 'user_suspended' : 'user_unsuspended', targetName || targetUserId);
    broadcastLiveEvent({ type: 'admin_updated' });
    broadcastLiveEvent({ type: 'friends_updated' });
  }
  return changed;
}

export async function adminDeleteUserAccount(
  actor: LocalUser,
  targetUserId: string
): Promise<boolean> {
  assertMasterAdmin(actor);
  if (!targetUserId || targetUserId === ADMIN_ACCOUNT_ID) {
    throw new Error('Permanent Admin account cannot be deleted.');
  }
  const accounts = ensurePermanentAdminAccount();
  const target = accounts.find((a) => a.id === targetUserId);
  if (!target) return false;

  const mediaPathsToRemove: string[] = [];
  if (target.avatarPath) mediaPathsToRemove.push(target.avatarPath);
  if (target.cover_path) mediaPathsToRemove.push(target.cover_path);

  writeJson(
    ACCOUNTS_KEY,
    accounts.filter((a) => a.id !== targetUserId)
  );

  // Cascade delete posts & media
  const posts = readJson<PostItem[]>(POSTS_KEY, []);
  const deletedPostIds = new Set<string>();
  const keptPosts = posts.filter((p) => {
    if (p.user_id === targetUserId) {
      deletedPostIds.add(p.id);
      if (p.image_path) mediaPathsToRemove.push(p.image_path);
      return false;
    }
    return true;
  });
  writeJson(POSTS_KEY, keptPosts);

  // Cascade comments
  const commentsMap = readJson<Record<string, CommentItem[]>>(COMMENTS_KEY, {});
  const nextComments: Record<string, CommentItem[]> = {};
  for (const [pid, list] of Object.entries(commentsMap)) {
    if (deletedPostIds.has(pid)) continue;
    nextComments[pid] = list.filter((c) => c.user_id !== targetUserId);
  }
  writeJson(COMMENTS_KEY, nextComments);

  // Cascade reactions & likes
  const reactionsMap = readJson<Record<string, Record<string, PostReactionType>>>(
    POST_REACTIONS_KEY,
    {}
  );
  for (const pid of Object.keys(reactionsMap)) {
    if (deletedPostIds.has(pid)) {
      delete reactionsMap[pid];
    } else if (reactionsMap[pid]?.[targetUserId]) {
      delete reactionsMap[pid][targetUserId];
    }
  }
  writeJson(POST_REACTIONS_KEY, reactionsMap);

  const likesMap = readJson<Record<string, string[]>>(LIKES_KEY, {});
  for (const pid of Object.keys(likesMap)) {
    if (deletedPostIds.has(pid)) {
      delete likesMap[pid];
    } else {
      likesMap[pid] = (likesMap[pid] ?? []).filter((uid) => uid !== targetUserId);
    }
  }
  writeJson(LIKES_KEY, likesMap);

  // Cascade bookmarks
  const bookmarksMap = readJson<Record<string, string[]>>(BOOKMARKS_KEY, {});
  delete bookmarksMap[targetUserId];
  for (const pid of deletedPostIds) {
    for (const uid of Object.keys(bookmarksMap)) {
      bookmarksMap[uid] = (bookmarksMap[uid] ?? []).filter((id) => id !== pid);
    }
  }
  writeJson(BOOKMARKS_KEY, bookmarksMap);

  // Cascade friend requests
  const reqs = readJson<FriendRequest[]>(FRIEND_REQUESTS_KEY, []);
  writeJson(
    FRIEND_REQUESTS_KEY,
    reqs.filter((r) => r.from_user_id !== targetUserId && r.to_user_id !== targetUserId)
  );

  // Cascade stories
  const stories = readJson<StoryItem[]>(STORIES_KEY, []);
  const keptStories = stories.filter((s) => {
    if (s.user_id === targetUserId) {
      if (s.media_path) mediaPathsToRemove.push(s.media_path);
      return false;
    }
    return true;
  });
  writeJson(STORIES_KEY, keptStories);

  // Cascade messages
  const msgs = readJson<ChatMessage[]>(MESSAGES_KEY, []);
  writeJson(
    MESSAGES_KEY,
    msgs.filter((m) => {
      if (m.sender_id === targetUserId || m.recipient_id === targetUserId) {
        if (m.image_path) mediaPathsToRemove.push(m.image_path);
        if (m.audio_path) mediaPathsToRemove.push(m.audio_path);
        return false;
      }
      return true;
    })
  );

  // Cascade notifications
  const notifs = readJson<NotificationItem[]>(NOTIFICATIONS_KEY, []);
  writeJson(
    NOTIFICATIONS_KEY,
    notifs.filter((n) => n.recipient_id !== targetUserId && n.actor_id !== targetUserId)
  );

  if (mediaPathsToRemove.length > 0) {
    await removeLocalMedia(mediaPathsToRemove);
  }

  appendAdminAudit('user_deleted', target.name);
  broadcastLiveEvent({ type: 'admin_updated' });
  broadcastLiveEvent({ type: 'posts_updated' });
  broadcastLiveEvent({ type: 'comments_updated' });
  broadcastLiveEvent({ type: 'stories_updated' });
  broadcastLiveEvent({ type: 'messages_updated' });
  broadcastLiveEvent({ type: 'friends_updated' });
  broadcastLiveEvent({ type: 'notifications_updated' });
  return true;
}

export async function adminDeleteAnyPost(actor: LocalUser, post: PostItem): Promise<void> {
  assertMasterAdmin(actor);
  const existing = readJson<PostItem[]>(POSTS_KEY, []);
  writeJson(
    POSTS_KEY,
    existing.filter((p) => p.id !== post.id)
  );

  const likesMap = readJson<Record<string, string[]>>(LIKES_KEY, {});
  delete likesMap[post.id];
  writeJson(LIKES_KEY, likesMap);

  const reactionsMap = readJson<Record<string, Record<string, PostReactionType>>>(
    POST_REACTIONS_KEY,
    {}
  );
  delete reactionsMap[post.id];
  writeJson(POST_REACTIONS_KEY, reactionsMap);

  const commentsMap = readJson<Record<string, CommentItem[]>>(COMMENTS_KEY, {});
  delete commentsMap[post.id];
  writeJson(COMMENTS_KEY, commentsMap);

  removePostFromAllBookmarks(post.id);

  if (post.image_path) {
    await removeLocalMedia([post.image_path]);
  }

  appendAdminAudit('post_deleted', `${post.author_name}: ${(post.content || 'photo').slice(0, 60)}`);
  broadcastLiveEvent({ type: 'posts_updated' });
  broadcastLiveEvent({ type: 'likes_updated' });
  broadcastLiveEvent({ type: 'comments_updated' });
  broadcastLiveEvent({ type: 'admin_updated' });
}

export function adminDeleteAnyComment(
  actor: LocalUser,
  postId: string,
  commentId: string
): void {
  assertMasterAdmin(actor);
  const map = readJson<Record<string, CommentItem[]>>(COMMENTS_KEY, {});
  const list = map[postId] ?? [];
  const target = list.find((c) => c.id === commentId);
  writeJson(COMMENTS_KEY, {
    ...map,
    [postId]: list.filter((c) => c.id !== commentId),
  });
  appendAdminAudit(
    'comment_deleted',
    target ? `${target.author_name}: ${target.content.slice(0, 50)}` : commentId
  );
  broadcastLiveEvent({ type: 'comments_updated' });
  broadcastLiveEvent({ type: 'admin_updated' });
}

export async function adminDeleteAnyStory(actor: LocalUser, storyId: string): Promise<boolean> {
  assertMasterAdmin(actor);
  const all = readJson<StoryItem[]>(STORIES_KEY, []);
  const target = all.find((s) => s.id === storyId);
  if (!target) return false;
  writeJson(
    STORIES_KEY,
    all.filter((s) => s.id !== storyId)
  );
  if (target.media_path) {
    await removeLocalMedia([target.media_path]);
  }
  appendAdminAudit('story_deleted', target.author_name);
  broadcastLiveEvent({ type: 'stories_updated' });
  broadcastLiveEvent({ type: 'admin_updated' });
  return true;
}

export async function adminPruneExpiredStories(actor: LocalUser): Promise<number> {
  assertMasterAdmin(actor);
  const all = readJson<StoryItem[]>(STORIES_KEY, []);
  const now = Date.now();
  const active: StoryItem[] = [];
  const paths: string[] = [];
  for (const s of all) {
    const exp = new Date(s.expires_at).getTime();
    if (!Number.isNaN(exp) && exp > now) {
      active.push(s);
    } else if (s.media_path) {
      paths.push(s.media_path);
    }
  }
  const removedCount = all.length - active.length;
  if (removedCount > 0) {
    writeJson(STORIES_KEY, active);
    if (paths.length > 0) await removeLocalMedia(paths);
    appendAdminAudit('stories_pruned', `${removedCount} expired`);
    broadcastLiveEvent({ type: 'stories_updated' });
    broadcastLiveEvent({ type: 'admin_updated' });
  }
  return removedCount;
}

export function adminExportBackupJson(actor: LocalUser): string {
  assertMasterAdmin(actor);
  const safeAccounts = ensurePermanentAdminAccount().map((acc) => ({
    id: acc.id,
    name: acc.name,
    role: acc.id === ADMIN_ACCOUNT_ID ? 'admin' : 'user',
    suspended: Boolean(acc.suspended),
    created_at: acc.created_at,
  }));
  const payload = {
    exportedAt: new Date().toISOString(),
    app: 'ChatBC',
    settings: loadAdminSettings(),
    usersCount: safeAccounts.length,
    users: safeAccounts,
    posts: readJson<PostItem[]>(POSTS_KEY, []),
    comments: readJson<Record<string, CommentItem[]>>(COMMENTS_KEY, {}),
    stories: readJson<StoryItem[]>(STORIES_KEY, []),
    friendRequestsCount: readJson<FriendRequest[]>(FRIEND_REQUESTS_KEY, []).length,
    messagesCount: readJson<ChatMessage[]>(MESSAGES_KEY, []).length,
    auditLog: readJson<AdminAuditEntry[]>(ADMIN_AUDIT_KEY, []),
  };
  appendAdminAudit('backup_exported', `${safeAccounts.length} users`);
  return JSON.stringify(payload, null, 2);
}

