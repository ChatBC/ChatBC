import { useEffect, useRef, useState } from 'react';
import { Clock, ImagePlus, Loader2, Type, X } from 'lucide-react';
import type { TranslationDict } from '../lib/i18n';
import { compressImageFile } from '../lib/media';
import { STORY_BG_KEYS, STORY_BG_STYLES } from '../lib/storyStyles';
import type { StoryBgStyle } from '../types';

interface CreateStoryModalProps {
  open: boolean;
  saving: boolean;
  t: TranslationDict;
  onClose: () => void;
  onPublish: (payload: {
    caption: string;
    imageDataUrl: string | null;
    bgStyle: StoryBgStyle;
  }) => Promise<void>;
  onError: (msg: string) => void;
}

export function CreateStoryModal({
  open,
  saving,
  t,
  onClose,
  onPublish,
  onError,
}: CreateStoryModalProps) {
  const [mode, setMode] = useState<'photo' | 'text'>('photo');
  const [imageDataUrl, setImageDataUrl] = useState<string | null>(null);
  const [caption, setCaption] = useState('');
  const [bgStyle, setBgStyle] = useState<StoryBgStyle>('royal');

  const fileInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (!open) return;
    setMode('photo');
    setImageDataUrl(null);
    setCaption('');
    setBgStyle('royal');
  }, [open]);

  if (!open) return null;

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const compressed = await compressImageFile(file, 1080, 0.82);
      setImageDataUrl(compressed.dataUrl);
      setMode('photo');
    } catch {
      onError(t.toastImagePrepErr);
    } finally {
      e.target.value = '';
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = caption.trim();
    const media = mode === 'photo' ? imageDataUrl : null;
    if (!media && !trimmed) {
      onError(t.storyNeedContent);
      return;
    }
    await onPublish({
      caption: trimmed,
      imageDataUrl: media,
      bgStyle,
    });
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="create-story-title"
      onClick={() => !saving && onClose()}
      className="fixed inset-0 z-50 bg-black/65 backdrop-blur-xs flex items-end sm:items-center justify-center p-0 sm:p-4"
    >
      <input
        ref={fileInputRef}
        type="file"
        accept="image/*"
        className="hidden"
        onChange={handleFileChange}
      />

      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-md bg-white dark:bg-slate-900 rounded-t-3xl sm:rounded-2xl border border-transparent dark:border-slate-800 max-h-[92vh] flex flex-col overflow-hidden animate-modal-in"
      >
        <div className="w-10 h-1.5 bg-[#D0D3D8] dark:bg-slate-700 rounded-full mx-auto mt-3 sm:hidden" />

        <div className="flex items-center justify-between px-5 py-3.5 border-b border-[#E4E6EB] dark:border-slate-800">
          <h2
            id="create-story-title"
            className="text-base font-bold text-[#050505] dark:text-slate-100"
          >
            {t.storyModalTitle}
          </h2>
          <button
            type="button"
            onClick={() => !saving && onClose()}
            aria-label={t.close}
            className="min-w-[40px] min-h-[40px] -mr-2 rounded-full flex items-center justify-center text-[#65676B] dark:text-slate-400 hover:bg-[#F0F2F5] dark:hover:bg-slate-800 transition-colors cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-5 space-y-4 overflow-y-auto pb-safe">
          {/* Mode Switch: Photo / Text */}
          <div className="flex rounded-xl bg-[#F0F2F5] dark:bg-slate-800 p-1 text-xs font-semibold">
            <button
              type="button"
              onClick={() => setMode('photo')}
              className={`flex-1 min-h-[38px] rounded-lg flex items-center justify-center gap-1.5 transition-colors cursor-pointer ${
                mode === 'photo'
                  ? 'bg-white dark:bg-slate-900 text-[#1877F2] dark:text-blue-400 shadow-xs'
                  : 'text-[#65676B] dark:text-slate-400'
              }`}
            >
              <ImagePlus className="w-4 h-4" aria-hidden="true" />
              {t.storyTabPhoto}
            </button>
            <button
              type="button"
              onClick={() => setMode('text')}
              className={`flex-1 min-h-[38px] rounded-lg flex items-center justify-center gap-1.5 transition-colors cursor-pointer ${
                mode === 'text'
                  ? 'bg-white dark:bg-slate-900 text-[#1877F2] dark:text-blue-400 shadow-xs'
                  : 'text-[#65676B] dark:text-slate-400'
              }`}
            >
              <Type className="w-4 h-4" aria-hidden="true" />
              {t.storyTabText}
            </button>
          </div>

          {/* Live Story Preview */}
          <div
            className="relative w-full h-[270px] rounded-2xl overflow-hidden flex items-center justify-center"
            style={
              mode === 'text' || !imageDataUrl
                ? { background: STORY_BG_STYLES[bgStyle].gradient }
                : undefined
            }
          >
            {mode === 'photo' && imageDataUrl ? (
              <>
                <img
                  src={imageDataUrl}
                  alt={t.selectedImagePreview}
                  className="absolute inset-0 w-full h-full object-cover"
                />
                <div className="absolute inset-0 bg-gradient-to-t from-black/75 via-transparent to-black/20" />
                {caption.trim() && (
                  <p className="relative z-10 mt-auto w-full px-4 pb-4 text-center text-white text-sm font-semibold drop-shadow-sm break-words">
                    {caption}
                  </p>
                )}
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className="absolute top-3 right-3 min-h-[34px] px-3 rounded-full bg-black/55 hover:bg-black/70 text-white text-xs font-semibold backdrop-blur-xs cursor-pointer"
                >
                  {t.storyChangePhoto}
                </button>
              </>
            ) : mode === 'photo' ? (
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="flex flex-col items-center gap-2.5 text-white cursor-pointer p-6 text-center"
              >
                <span className="w-14 h-14 rounded-full bg-white/20 backdrop-blur-xs flex items-center justify-center">
                  <ImagePlus className="w-7 h-7" aria-hidden="true" />
                </span>
                <span className="text-sm font-bold">{t.storyChoosePhoto}</span>
              </button>
            ) : (
              <textarea
                value={caption}
                onChange={(e) => setCaption(e.target.value)}
                maxLength={220}
                rows={4}
                placeholder={t.storyTextPlaceholder}
                className="w-full h-full bg-transparent text-white placeholder:text-white/65 text-center font-bold text-xl px-6 py-14 resize-none flex items-center justify-center focus:outline-none"
              />
            )}
          </div>

          {/* Caption input for Photo mode */}
          {mode === 'photo' && (
            <input
              type="text"
              value={caption}
              onChange={(e) => setCaption(e.target.value)}
              maxLength={200}
              placeholder={t.storyCaptionPlaceholder}
              className="w-full min-h-[42px] px-3.5 bg-[#F5F6F7] dark:bg-slate-800 border border-[#D0D3D8] dark:border-slate-700 rounded-xl text-sm text-[#050505] dark:text-slate-100 placeholder:text-[#65676B] dark:placeholder:text-slate-400"
            />
          )}

          {/* Background color swatches */}
          <div className="space-y-1.5">
            <p className="text-xs font-semibold text-[#65676B] dark:text-slate-400">
              {t.storyBgStyleLabel}
            </p>
            <div className="flex items-center gap-2.5">
              {STORY_BG_KEYS.map((key) => (
                <button
                  key={key}
                  type="button"
                  onClick={() => setBgStyle(key)}
                  aria-label={STORY_BG_STYLES[key].label}
                  className={`w-9 h-9 rounded-full cursor-pointer transition-transform active:scale-95 ${
                    bgStyle === key
                      ? 'ring-2 ring-offset-2 ring-[#1877F2] dark:ring-offset-slate-900 scale-105'
                      : 'opacity-85 hover:opacity-100'
                  }`}
                  style={{ background: STORY_BG_STYLES[key].gradient }}
                />
              ))}
            </div>
          </div>

          {/* 24h auto-disappear notice */}
          <p className="flex items-center gap-1.5 text-xs text-[#65676B] dark:text-slate-400">
            <Clock className="w-3.5 h-3.5 text-[#1877F2] shrink-0" aria-hidden="true" />
            <span>{t.storyExpireHint}</span>
          </p>

          <button
            type="submit"
            disabled={saving}
            className="w-full min-h-[46px] bg-[#1877F2] hover:bg-[#166FE5] disabled:opacity-60 text-white rounded-xl text-sm font-semibold flex items-center justify-center gap-2 transition-colors cursor-pointer"
          >
            {saving && <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />}
            {t.storyPublishBtn}
          </button>
        </form>
      </div>
    </div>
  );
}
