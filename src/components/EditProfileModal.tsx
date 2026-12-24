import { useState } from 'react';
import { AlertCircle, Camera, Check, Loader2, X } from 'lucide-react';
import type { TranslationDict } from '../lib/i18n';
import { STORY_BG_KEYS, STORY_BG_STYLES } from '../lib/storyStyles';
import type { ProfileMeta, StoryBgStyle } from '../types';
import { SafeAvatar } from './SafeImage';

export interface EditProfileDraft {
  name: string;
  bio: string;
  work: string;
  location: string;
  mood: string;
  coverStyle: StoryBgStyle;
}

interface EditProfileModalProps {
  profile: ProfileMeta;
  draft?: EditProfileDraft | null;
  avatarPreview: string | null;
  coverPreview?: string | null;
  saving: boolean;
  error?: string | null;
  t: TranslationDict;
  onDraftChange?: (draft: EditProfileDraft) => void;
  onPickAvatar: (currentDraft: EditProfileDraft) => void;
  onPickCover: (currentDraft: EditProfileDraft) => void;
  onClose: () => void;
  onSave: (details: EditProfileDraft) => void;
}

export function EditProfileModal({
  profile,
  draft,
  avatarPreview,
  coverPreview,
  saving,
  error,
  t,
  onDraftChange,
  onPickAvatar,
  onPickCover,
  onClose,
  onSave,
}: EditProfileModalProps) {
  const [name, setName] = useState(draft?.name ?? profile.name);
  const [bio, setBio] = useState(draft?.bio ?? profile.bio);
  const [work, setWork] = useState(draft?.work ?? profile.work ?? '');
  const [location, setLocation] = useState(draft?.location ?? profile.location ?? '');
  const [mood, setMood] = useState(draft?.mood ?? profile.mood ?? '');
  const [coverStyle, setCoverStyle] = useState<StoryBgStyle>(
    draft?.coverStyle ?? profile.cover_style ?? 'royal'
  );
  const [localError, setLocalError] = useState<string | null>(null);

  const currentDraft = (override?: Partial<EditProfileDraft>): EditProfileDraft => ({
    name,
    bio,
    work,
    location,
    mood,
    coverStyle,
    ...override,
  });

  const syncDraft = (override: Partial<EditProfileDraft>) => {
    setLocalError(null);
    onDraftChange?.(currentDraft(override));
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const cleanName = name.trim();
    if (cleanName.length < 2) {
      setLocalError(t.profileNameMinError);
      return;
    }
    setLocalError(null);
    onSave({
      name: cleanName,
      bio: bio.trim().slice(0, 240),
      work: work.trim().slice(0, 80),
      location: location.trim().slice(0, 80),
      mood: mood.trim().slice(0, 80),
      coverStyle,
    });
  };

  const activeError = localError || error;
  const activeCover = STORY_BG_STYLES[coverStyle] ?? STORY_BG_STYLES.royal;

  return (
    <div
      className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-end sm:items-center justify-center p-0 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="edit-profile-title"
      onClick={onClose}
    >
      <div
        className="w-full max-w-md bg-white dark:bg-slate-900 rounded-t-3xl sm:rounded-2xl border border-transparent dark:border-slate-800 max-h-[90vh] flex flex-col animate-modal-in overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="w-10 h-1.5 bg-[#D0D3D8] dark:bg-slate-700 rounded-full mx-auto mt-3 sm:hidden" />

        <div className="flex items-center justify-between px-5 py-3.5 border-b border-[#E4E6EB] dark:border-slate-800">
          <h2 id="edit-profile-title" className="text-base font-bold text-[#050505] dark:text-slate-100">
            {t.editProfile}
          </h2>
          <button
            type="button"
            onClick={onClose}
            disabled={saving}
            aria-label={t.close}
            className="min-w-[44px] min-h-[44px] -mr-2 rounded-full flex items-center justify-center text-[#65676B] dark:text-slate-400 hover:bg-[#F0F2F5] dark:hover:bg-slate-800 transition-colors cursor-pointer disabled:opacity-50"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-5 space-y-4 overflow-y-auto pb-safe" noValidate>
          {/* Live mini cover + avatar preview */}
          <div className="cb-edit-preview">
            <div className="cb-edit-cover" style={{ background: activeCover.gradient }}>
              {(coverPreview ?? profile.cover_url) && (
                <img
                  src={(coverPreview ?? profile.cover_url) as string}
                  alt={t.coverPhotoAlt}
                  referrerPolicy="no-referrer"
                  className="cb-edit-cover-img"
                />
              )}
              <button
                type="button"
                disabled={saving}
                onClick={() => onPickCover(currentDraft())}
                className="cb-edit-cover-btn"
              >
                <Camera className="w-3.5 h-3.5" aria-hidden="true" />
                <span>{t.updateCoverPhoto}</span>
              </button>
            </div>
            <div className="cb-edit-avatar-row">
              <SafeAvatar
                src={avatarPreview || profile.avatar}
                name={name || profile.name}
                className="w-16 h-16 border-2 border-[#E4E6EB] dark:border-slate-700"
              />
              <button
                type="button"
                disabled={saving}
                onClick={() => onPickAvatar(currentDraft())}
                className="min-h-[40px] px-3.5 py-2 bg-[#F0F2F5] dark:bg-slate-800 hover:bg-[#E4E6EB] dark:hover:bg-slate-700 text-[#050505] dark:text-slate-100 rounded-xl text-xs font-semibold flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap disabled:opacity-50"
              >
                <Camera className="w-4 h-4 text-[#1877F2]" aria-hidden="true" />
                {t.changeAvatar}
              </button>
            </div>
          </div>

          {activeError && (
            <div
              role="alert"
              className="cb-inline-error"
            >
              <AlertCircle className="w-4 h-4 shrink-0" aria-hidden="true" />
              <span>{activeError}</span>
            </div>
          )}

          {/* Cover Banner Theme Picker */}
          <div className="space-y-1">
            <span className="text-xs font-semibold text-[#050505] dark:text-slate-200 block">
              {t.profileCoverLabel}
            </span>
            <div className="cb-cover-swatches">
              {STORY_BG_KEYS.map((key) => {
                const selected = key === coverStyle;
                return (
                  <button
                    key={key}
                    type="button"
                    disabled={saving}
                    title={STORY_BG_STYLES[key].label}
                    aria-label={STORY_BG_STYLES[key].label}
                    aria-pressed={selected}
                    onClick={() => {
                      setCoverStyle(key);
                      syncDraft({ coverStyle: key });
                    }}
                    className={`cb-cover-swatch ${selected ? 'cb-cover-swatch-active' : ''}`}
                    style={{ background: STORY_BG_STYLES[key].gradient }}
                  >
                    {selected && <Check className="w-4 h-4 text-white" aria-hidden="true" />}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="space-y-1">
            <label
              htmlFor="edit-profile-name"
              className="text-xs font-semibold text-[#050505] dark:text-slate-200"
            >
              {t.nameLabel}
            </label>
            <input
              id="edit-profile-name"
              type="text"
              value={name}
              onChange={(e) => {
                setName(e.target.value);
                syncDraft({ name: e.target.value });
              }}
              placeholder={t.nameInputPlaceholder}
              maxLength={60}
              required
              disabled={saving}
              className="w-full min-h-[44px] px-3.5 bg-[#F5F6F7] dark:bg-slate-800 border border-[#D0D3D8] dark:border-slate-700 rounded-xl text-sm text-[#050505] dark:text-slate-100 focus:bg-white dark:focus:bg-slate-900 focus:border-[#1877F2] transition-colors disabled:opacity-60"
            />
          </div>

          <div className="space-y-1">
            <div className="flex items-center justify-between gap-2">
              <label
                htmlFor="edit-profile-bio"
                className="text-xs font-semibold text-[#050505] dark:text-slate-200"
              >
                {t.bioLabel}
              </label>
              <span className="text-[11px] text-[#65676B] dark:text-slate-400 tabular-nums">
                {bio.length}/240
              </span>
            </div>
            <textarea
              id="edit-profile-bio"
              rows={2}
              value={bio}
              onChange={(e) => {
                setBio(e.target.value);
                syncDraft({ bio: e.target.value });
              }}
              placeholder={t.bioPlaceholder}
              maxLength={240}
              disabled={saving}
              className="w-full p-3.5 bg-[#F5F6F7] dark:bg-slate-800 border border-[#D0D3D8] dark:border-slate-700 rounded-xl text-sm text-[#050505] dark:text-slate-100 focus:bg-white dark:focus:bg-slate-900 focus:border-[#1877F2] resize-none transition-colors disabled:opacity-60"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="space-y-1">
              <label
                htmlFor="edit-profile-work"
                className="text-xs font-semibold text-[#050505] dark:text-slate-200"
              >
                {t.aboutWorkLabel}
              </label>
              <input
                id="edit-profile-work"
                type="text"
                value={work}
                onChange={(e) => {
                  setWork(e.target.value);
                  syncDraft({ work: e.target.value });
                }}
                placeholder={t.aboutWorkPlaceholder}
                maxLength={80}
                disabled={saving}
                className="w-full min-h-[42px] px-3.5 bg-[#F5F6F7] dark:bg-slate-800 border border-[#D0D3D8] dark:border-slate-700 rounded-xl text-sm text-[#050505] dark:text-slate-100 focus:bg-white dark:focus:bg-slate-900 focus:border-[#1877F2] transition-colors disabled:opacity-60"
              />
            </div>
            <div className="space-y-1">
              <label
                htmlFor="edit-profile-location"
                className="text-xs font-semibold text-[#050505] dark:text-slate-200"
              >
                {t.aboutLocationLabel}
              </label>
              <input
                id="edit-profile-location"
                type="text"
                value={location}
                onChange={(e) => {
                  setLocation(e.target.value);
                  syncDraft({ location: e.target.value });
                }}
                placeholder={t.aboutLocationPlaceholder}
                maxLength={80}
                disabled={saving}
                className="w-full min-h-[42px] px-3.5 bg-[#F5F6F7] dark:bg-slate-800 border border-[#D0D3D8] dark:border-slate-700 rounded-xl text-sm text-[#050505] dark:text-slate-100 focus:bg-white dark:focus:bg-slate-900 focus:border-[#1877F2] transition-colors disabled:opacity-60"
              />
            </div>
          </div>

          <div className="space-y-1">
            <label
              htmlFor="edit-profile-mood"
              className="text-xs font-semibold text-[#050505] dark:text-slate-200"
            >
              {t.aboutMoodLabel}
            </label>
            <input
              id="edit-profile-mood"
              type="text"
              value={mood}
              onChange={(e) => {
                setMood(e.target.value);
                syncDraft({ mood: e.target.value });
              }}
              placeholder={t.aboutMoodPlaceholder}
              maxLength={80}
              disabled={saving}
              className="w-full min-h-[42px] px-3.5 bg-[#F5F6F7] dark:bg-slate-800 border border-[#D0D3D8] dark:border-slate-700 rounded-xl text-sm text-[#050505] dark:text-slate-100 focus:bg-white dark:focus:bg-slate-900 focus:border-[#1877F2] transition-colors disabled:opacity-60"
            />
          </div>

          <button
            type="submit"
            disabled={saving}
            className="w-full min-h-[46px] bg-[#1877F2] hover:bg-[#166FE5] disabled:opacity-60 text-white rounded-xl text-sm font-semibold flex items-center justify-center gap-2 transition-colors cursor-pointer"
          >
            {saving && <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />}
            {t.saveChanges}
          </button>
        </form>
      </div>
    </div>
  );
}

