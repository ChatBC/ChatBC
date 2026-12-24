import { useEffect, useRef, useState } from 'react';
import {
  Camera,
  Check,
  ImagePlus,
  Loader2,
  RotateCcw,
  Trash2,
  X,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import type { TranslationDict } from '../lib/i18n';
import { isSafeUrl } from '../lib/media';
import { STORY_BG_KEYS, STORY_BG_STYLES } from '../lib/storyStyles';
import type { StoryBgStyle } from '../types';
import { SafeAvatar } from './SafeImage';

const EXPORT_WIDTH = 1200;
const EXPORT_HEIGHT = 420;
const MAX_COVER_BYTES = 12 * 1024 * 1024;

export interface CoverSavePayload {
  dataUrl: string | null;
  resetCover: boolean;
  coverStyle: StoryBgStyle;
}

interface CoverPickerModalProps {
  open: boolean;
  currentCoverUrl?: string | null;
  currentCoverStyle: StoryBgStyle;
  userAvatar: string;
  userName: string;
  saving: boolean;
  t: TranslationDict;
  onClose: () => void;
  onSave: (payload: CoverSavePayload) => Promise<void>;
  onError: (msg: string) => void;
}

export function CoverPickerModal({
  open,
  currentCoverUrl,
  currentCoverStyle,
  userAvatar,
  userName,
  saving,
  t,
  onClose,
  onSave,
  onError,
}: CoverPickerModalProps) {
  const [sourceUrl, setSourceUrl] = useState<string | null>(currentCoverUrl ?? null);
  const [coverStyle, setCoverStyle] = useState<StoryBgStyle>(currentCoverStyle);
  const [isCustomPhoto, setIsCustomPhoto] = useState(false);
  const [resetRequested, setResetRequested] = useState(false);
  const [dragOver, setDragOver] = useState(false);
  const [zoom, setZoom] = useState(1);
  const [offset, setOffset] = useState({ x: 0, y: 0 });
  const [naturalSize, setNaturalSize] = useState({ w: 0, h: 0 });
  const [stageSize, setStageSize] = useState({ w: 420, h: 147 });

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const stageRef = useRef<HTMLDivElement | null>(null);
  const draggingRef = useRef<{ startX: number; startY: number; origX: number; origY: number } | null>(
    null
  );

  useEffect(() => {
    if (!open) return;
    setSourceUrl(currentCoverUrl ?? null);
    setCoverStyle(currentCoverStyle);
    setIsCustomPhoto(false);
    setResetRequested(false);
    setDragOver(false);
    setZoom(1);
    setOffset({ x: 0, y: 0 });
    setNaturalSize({ w: 0, h: 0 });
  }, [open, currentCoverUrl, currentCoverStyle]);

  useEffect(() => {
    if (!open) return;
    const el = stageRef.current;
    if (!el) return;
    const measure = () => {
      const rect = el.getBoundingClientRect();
      if (rect.width > 0 && rect.height > 0) {
        setStageSize({ w: rect.width, h: rect.height });
      }
    };
    measure();
    if (typeof ResizeObserver === 'undefined') return;
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
  }, [open]);

  if (!open) return null;

  const hasPhoto = Boolean(sourceUrl);
  const canAdjustCrop = hasPhoto && isCustomPhoto && naturalSize.w > 0 && naturalSize.h > 0;
  const activeGradient = STORY_BG_STYLES[coverStyle]?.gradient ?? STORY_BG_STYLES.royal.gradient;

  const computeBaseScale = (viewW = stageSize.w, viewH = stageSize.h) => {
    if (!naturalSize.w || !naturalSize.h) return 1;
    return Math.max(viewW / naturalSize.w, viewH / naturalSize.h);
  };

  const clampOffset = (nextX: number, nextY: number, nextZoom: number) => {
    if (!naturalSize.w || !naturalSize.h) return { x: 0, y: 0 };
    const base = computeBaseScale();
    const dispW = naturalSize.w * base * nextZoom;
    const dispH = naturalSize.h * base * nextZoom;
    const maxX = Math.max(0, (dispW - stageSize.w) / 2);
    const maxY = Math.max(0, (dispH - stageSize.h) / 2);
    return {
      x: Math.max(-maxX, Math.min(maxX, nextX)),
      y: Math.max(-maxY, Math.min(maxY, nextY)),
    };
  };

  const loadImageFile = (file: File | undefined | null) => {
    if (!file) return;
    if (!file.type.startsWith('image/') || file.size > MAX_COVER_BYTES) {
      onError(t.toastCoverPrepErr);
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string' && isSafeUrl(reader.result)) {
        setSourceUrl(reader.result);
        setIsCustomPhoto(true);
        setResetRequested(false);
        setZoom(1);
        setOffset({ x: 0, y: 0 });
      } else {
        onError(t.toastCoverPrepErr);
      }
    };
    reader.onerror = () => onError(t.toastCoverPrepErr);
    reader.readAsDataURL(file);
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    loadImageFile(e.target.files?.[0]);
    e.target.value = '';
  };

  const handleDragOver = (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    if (!dragOver) setDragOver(true);
  };

  const handleDragLeave = (e: React.DragEvent<HTMLDivElement>) => {
    if (e.currentTarget.contains(e.relatedTarget as Node | null)) return;
    setDragOver(false);
  };

  const handleDrop = (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setDragOver(false);
    const file = e.dataTransfer.files?.[0];
    loadImageFile(file);
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!canAdjustCrop) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    draggingRef.current = {
      startX: e.clientX,
      startY: e.clientY,
      origX: offset.x,
      origY: offset.y,
    };
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!draggingRef.current) return;
    const dx = e.clientX - draggingRef.current.startX;
    const dy = e.clientY - draggingRef.current.startY;
    setOffset(clampOffset(draggingRef.current.origX + dx, draggingRef.current.origY + dy, zoom));
  };

  const handlePointerUp = () => {
    draggingRef.current = null;
  };

  const handleZoomChange = (nextZoom: number) => {
    const safeZoom = Math.max(1, Math.min(2.5, nextZoom));
    setZoom(safeZoom);
    setOffset((prev) => clampOffset(prev.x, prev.y, safeZoom));
  };

  const handleSelectTheme = (style: StoryBgStyle) => {
    setCoverStyle(style);
    if (sourceUrl) {
      setSourceUrl(null);
      setIsCustomPhoto(false);
      setResetRequested(true);
      setZoom(1);
      setOffset({ x: 0, y: 0 });
    }
  };

  const handleRemovePhoto = () => {
    setSourceUrl(null);
    setIsCustomPhoto(false);
    setResetRequested(true);
    setZoom(1);
    setOffset({ x: 0, y: 0 });
  };

  const handleSaveClick = async () => {
    if (isCustomPhoto && sourceUrl) {
      try {
        const img = await new Promise<HTMLImageElement>((resolve, reject) => {
          const el = new Image();
          el.onload = () => resolve(el);
          el.onerror = () => reject(new Error('Image load failed'));
          el.src = sourceUrl;
        });

        const canvas = document.createElement('canvas');
        canvas.width = EXPORT_WIDTH;
        canvas.height = EXPORT_HEIGHT;
        const ctx = canvas.getContext('2d');
        if (!ctx) throw new Error('Canvas unavailable');

        const safeStageW = Math.max(1, stageSize.w);
        const safeStageH = Math.max(1, stageSize.h);
        const scaleX = EXPORT_WIDTH / safeStageW;
        const scaleY = EXPORT_HEIGHT / safeStageH;
        const base = Math.max(safeStageW / img.naturalWidth, safeStageH / img.naturalHeight);
        const drawW = img.naturalWidth * base * zoom * scaleX;
        const drawH = img.naturalHeight * base * zoom * scaleY;
        const centerX = EXPORT_WIDTH / 2 + offset.x * scaleX;
        const centerY = EXPORT_HEIGHT / 2 + offset.y * scaleY;

        ctx.fillStyle = '#0f172a';
        ctx.fillRect(0, 0, EXPORT_WIDTH, EXPORT_HEIGHT);
        ctx.drawImage(img, centerX - drawW / 2, centerY - drawH / 2, drawW, drawH);

        const dataUrl = canvas.toDataURL('image/jpeg', 0.84);
        await onSave({
          dataUrl,
          resetCover: false,
          coverStyle,
        });
      } catch {
        onError(t.toastCoverPrepErr);
      }
      return;
    }

    if (resetRequested) {
      await onSave({
        dataUrl: null,
        resetCover: true,
        coverStyle,
      });
      return;
    }

    if (coverStyle !== currentCoverStyle) {
      await onSave({
        dataUrl: null,
        resetCover: false,
        coverStyle,
      });
      return;
    }

    onClose();
  };

  const baseScale = computeBaseScale();
  const displayW = naturalSize.w ? naturalSize.w * baseScale * zoom : stageSize.w;
  const displayH = naturalSize.h ? naturalSize.h * baseScale * zoom : stageSize.h;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="cover-picker-title"
      onClick={() => {
        if (!saving) onClose();
      }}
      className="cb-cover-modal-backdrop"
    >
      <input
        ref={fileInputRef}
        type="file"
        accept="image/*"
        className="cb-hidden-input"
        onChange={handleFileChange}
      />

      <div
        onClick={(e) => e.stopPropagation()}
        className="cb-cover-modal-card animate-modal-in"
      >
        <div className="cb-cover-modal-handle" />

        <div className="cb-cover-modal-header">
          <h2 id="cover-picker-title" className="cb-cover-modal-title">
            {t.coverPhotoTitle}
          </h2>
          <button
            type="button"
            onClick={onClose}
            disabled={saving}
            aria-label={t.close}
            className="cb-cover-modal-close"
          >
            <X className="w-5 h-5" aria-hidden="true" />
          </button>
        </div>

        <div className="cb-cover-modal-body pb-safe">
          {/* Live Banner Preview + Drag & Drop Stage */}
          <div className="cb-cover-stage-wrap">
            <div
              ref={stageRef}
              onDragOver={handleDragOver}
              onDragLeave={handleDragLeave}
              onDrop={handleDrop}
              onPointerDown={handlePointerDown}
              onPointerMove={handlePointerMove}
              onPointerUp={handlePointerUp}
              onPointerCancel={handlePointerUp}
              className={`cb-cover-crop-stage ${canAdjustCrop ? 'cb-cover-crop-draggable' : ''} ${
                dragOver ? 'cb-cover-dropzone-active' : ''
              }`}
              style={{ background: activeGradient }}
            >
              {sourceUrl ? (
                <img
                  src={sourceUrl}
                  alt={t.coverPhotoAlt}
                  draggable={false}
                  referrerPolicy="no-referrer"
                  onLoad={(e) => {
                    const img = e.currentTarget;
                    setNaturalSize({ w: img.naturalWidth, h: img.naturalHeight });
                  }}
                  className={isCustomPhoto ? 'cb-cover-stage-img-crop' : 'cb-cover-stage-img-fit'}
                  style={
                    isCustomPhoto
                      ? {
                          width: `${displayW}px`,
                          height: `${displayH}px`,
                          transform: `translate(-50%, -50%) translate(${offset.x}px, ${offset.y}px)`,
                        }
                      : undefined
                  }
                />
              ) : (
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className="cb-cover-drop-cta"
                >
                  <ImagePlus className="w-5 h-5" aria-hidden="true" />
                  <span>{t.coverDropHint}</span>
                </button>
              )}

              <div className="cb-cover-avatar-mock" aria-hidden="true">
                <SafeAvatar src={userAvatar} name={userName} className="cb-cover-avatar-mock-img" />
              </div>
            </div>

            {canAdjustCrop && (
              <p className="cb-cover-hint-text">{t.coverDragHint}</p>
            )}

            {canAdjustCrop && (
              <div className="cb-cover-zoom-row">
                <button
                  type="button"
                  onClick={() => handleZoomChange(zoom - 0.15)}
                  aria-label={t.coverZoomLabel}
                  className="cb-cover-zoom-btn"
                >
                  <ZoomOut className="w-4 h-4" aria-hidden="true" />
                </button>
                <input
                  type="range"
                  min={1}
                  max={2.5}
                  step={0.05}
                  value={zoom}
                  onChange={(e) => handleZoomChange(parseFloat(e.target.value))}
                  aria-label={t.coverZoomLabel}
                  className="cb-cover-zoom-slider"
                />
                <button
                  type="button"
                  onClick={() => handleZoomChange(zoom + 0.15)}
                  aria-label={t.coverZoomLabel}
                  className="cb-cover-zoom-btn"
                >
                  <ZoomIn className="w-4 h-4" aria-hidden="true" />
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setZoom(1);
                    setOffset({ x: 0, y: 0 });
                  }}
                  title={t.resetCrop}
                  aria-label={t.resetCrop}
                  className="cb-cover-zoom-btn"
                >
                  <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
                </button>
              </div>
            )}
          </div>

          {/* Action Row: Upload + Remove */}
          <div className="cb-cover-action-row">
            <button
              type="button"
              disabled={saving}
              onClick={() => fileInputRef.current?.click()}
              className="cb-cover-upload-btn"
            >
              <Camera className="w-4 h-4" aria-hidden="true" />
              <span>{t.uploadCoverBtn}</span>
            </button>
            <button
              type="button"
              disabled={saving || !sourceUrl}
              onClick={handleRemovePhoto}
              title={t.coverRemovePhoto}
              aria-label={t.coverRemovePhoto}
              className="cb-cover-remove-btn"
            >
              <Trash2 className="w-4 h-4" aria-hidden="true" />
              <span>{t.coverRemovePhoto}</span>
            </button>
          </div>

          {/* Quick Gradient Theme Swatches */}
          <div className="cb-cover-themes-block">
            <p className="cb-cover-themes-label">{t.coverThemesHint}</p>
            <div className="cb-cover-swatches">
              {STORY_BG_KEYS.map((key) => {
                const selected = !sourceUrl && key === coverStyle;
                return (
                  <button
                    key={key}
                    type="button"
                    disabled={saving}
                    title={STORY_BG_STYLES[key].label}
                    aria-label={STORY_BG_STYLES[key].label}
                    aria-pressed={selected}
                    onClick={() => handleSelectTheme(key)}
                    className={`cb-cover-swatch cb-cover-swatch-lg ${
                      selected ? 'cb-cover-swatch-active' : ''
                    }`}
                    style={{ background: STORY_BG_STYLES[key].gradient }}
                  >
                    {selected && <Check className="w-4 h-4 text-white" aria-hidden="true" />}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Save Button */}
          <button
            type="button"
            disabled={saving}
            onClick={handleSaveClick}
            className="cb-cover-save-btn"
          >
            {saving && <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />}
            <span>{t.coverSaveBtn}</span>
          </button>
        </div>
      </div>
    </div>
  );
}
