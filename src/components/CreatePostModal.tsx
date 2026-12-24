import { ImagePlus, Loader2, X } from 'lucide-react';
import type { TranslationDict } from '../lib/i18n';
import { formatBytes } from '../lib/media';
import type { ProfileMeta } from '../types';
import { SafeAvatar } from './SafeImage';

interface CreatePostModalProps {
  open: boolean;
  profile: ProfileMeta;
  content: string;
  previewUrl: string | null;
  previewBytes: number | null;
  publishing: boolean;
  t: TranslationDict;
  onContentChange: (value: string) => void;
  onPickImage: () => void;
  onClearImage: () => void;
  onClose: () => void;
  onSubmit: () => void;
}

export function CreatePostModal({
  open,
  profile,
  content,
  previewUrl,
  previewBytes,
  publishing,
  t,
  onContentChange,
  onPickImage,
  onClearImage,
  onClose,
  onSubmit,
}: CreatePostModalProps) {
  if (!open) return null;

  const canSubmit = !publishing && (content.trim().length > 0 || Boolean(previewUrl));

  return (
    <div
      className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-end sm:items-center justify-center p-0 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="create-post-title"
      onClick={onClose}
    >
      <div
        className="w-full max-w-lg bg-white dark:bg-slate-900 rounded-t-3xl sm:rounded-2xl border border-transparent dark:border-slate-800 max-h-[90vh] flex flex-col animate-modal-in overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="w-10 h-1.5 bg-[#D0D3D8] dark:bg-slate-700 rounded-full mx-auto mt-3 sm:hidden" />

        <div className="flex items-center justify-between px-5 py-3.5 border-b border-[#E4E6EB] dark:border-slate-800">
          <h2 id="create-post-title" className="text-base font-bold text-[#050505] dark:text-slate-100">
            {t.createPostTitle}
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label={t.close}
            className="min-w-[44px] min-h-[44px] -mr-2 rounded-full flex items-center justify-center text-[#65676B] dark:text-slate-400 hover:bg-[#F0F2F5] dark:hover:bg-slate-800 transition-colors cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="overflow-y-auto p-5 space-y-4">
          <div className="flex items-center gap-3">
            <SafeAvatar src={profile.avatar} name={profile.name} className="w-10 h-10" />
            <div className="min-w-0">
              <p className="text-sm font-bold text-[#050505] dark:text-slate-100 truncate">
                {profile.name}
              </p>
              <p className="text-xs text-[#65676B] dark:text-slate-400">{t.publicFeedHint}</p>
            </div>
          </div>

          <textarea
            value={content}
            onChange={(e) => onContentChange(e.target.value)}
            rows={4}
            placeholder={t.whatsOnMind}
            autoFocus
            className="w-full p-3.5 bg-[#F5F6F7] dark:bg-slate-800 border border-[#E4E6EB] dark:border-slate-700 rounded-xl text-[15px] leading-relaxed text-[#050505] dark:text-slate-100 placeholder:text-[#65676B] dark:placeholder:text-slate-400 focus:bg-white dark:focus:bg-slate-900 focus:border-[#1877F2] resize-none transition-colors"
          />

          {previewUrl && (
            <div className="relative rounded-xl overflow-hidden border border-[#E4E6EB] dark:border-slate-700 bg-[#F0F2F5] dark:bg-slate-800">
              <img
                src={previewUrl}
                alt={t.selectedImagePreview}
                className="w-full max-h-64 object-cover"
              />
              <button
                type="button"
                onClick={onClearImage}
                aria-label={t.removeImage}
                className="absolute top-2.5 right-2.5 w-9 h-9 rounded-full bg-black/70 hover:bg-black text-white flex items-center justify-center transition-colors cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
              {previewBytes !== null && (
                <div className="px-3 py-1.5 bg-white dark:bg-slate-900 border-t border-[#E4E6EB] dark:border-slate-800 text-[11px] text-[#65676B] dark:text-slate-400 tabular-nums">
                  {t.compressedJpeg} · {formatBytes(previewBytes)}
                </div>
              )}
            </div>
          )}
        </div>

        <div className="px-5 py-3.5 border-t border-[#E4E6EB] dark:border-slate-800 flex items-center justify-between gap-3 bg-white dark:bg-slate-900 pb-safe">
          <button
            type="button"
            disabled={publishing}
            onClick={onPickImage}
            className="min-h-[44px] px-4 py-2 bg-[#F0F2F5] dark:bg-slate-800 hover:bg-[#E4E6EB] dark:hover:bg-slate-700 text-[#050505] dark:text-slate-100 rounded-xl text-xs font-semibold flex items-center gap-2 transition-colors cursor-pointer whitespace-nowrap disabled:opacity-50"
          >
            <ImagePlus className="w-4 h-4 text-[#16A34A] dark:text-emerald-400" aria-hidden="true" />
            {previewUrl ? t.changePhoto : t.selectPhoto}
          </button>

          <button
            type="button"
            disabled={!canSubmit}
            onClick={onSubmit}
            className="min-h-[44px] px-6 py-2 bg-[#1877F2] hover:bg-[#166FE5] disabled:opacity-50 text-white rounded-xl text-sm font-semibold flex items-center gap-2 transition-colors cursor-pointer whitespace-nowrap"
          >
            {publishing && <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />}
            {t.publishPost}
          </button>
        </div>
      </div>
    </div>
  );
}
