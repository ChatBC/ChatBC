import { useEffect, useRef, useState } from 'react';
import {
  Camera,
  ImagePlus,
  Loader2,
  RotateCcw,
  RotateCw,
  Trash2,
  X,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import type { TranslationDict } from '../lib/i18n';
import { DEFAULT_AVATAR, isSafeUrl } from '../lib/media';

const CROP_VIEW_SIZE = 228;
const EXPORT_SIZE = 400;
const MAX_AVATAR_BYTES = 12 * 1024 * 1024;

interface AvatarPickerModalProps {
  open: boolean;
  currentAvatar: string;
  userName: string;
  saving: boolean;
  t: TranslationDict;
  onClose: () => void;
  onSave: (dataUrl: string | null, resetToDefault?: boolean) => Promise<void>;
  onError: (msg: string) => void;
}

export function AvatarPickerModal({
  open,
  currentAvatar,
  userName,
  saving,
  t,
  onClose,
  onSave,
  onError,
}: AvatarPickerModalProps) {
  const [sourceUrl, setSourceUrl] = useState<string>(currentAvatar);
  const [isCustomPhoto, setIsCustomPhoto] = useState(false);
  const [dragOver, setDragOver] = useState(false);
  const [zoom, setZoom] = useState(1);
  const [rotation, setRotation] = useState(0);
  const [offset, setOffset] = useState({ x: 0, y: 0 });
  const [naturalSize, setNaturalSize] = useState<{ w: number; h: number }>({ w: 0, h: 0 });
  const [resetRequested, setResetRequested] = useState(false);

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const draggingRef = useRef<{ startX: number; startY: number; origX: number; origY: number } | null>(
    null
  );

  useEffect(() => {
    if (!open) return;
    setSourceUrl(currentAvatar);
    setIsCustomPhoto(false);
    setResetRequested(false);
    setDragOver(false);
    setZoom(1);
    setRotation(0);
    setOffset({ x: 0, y: 0 });
    setNaturalSize({ w: 0, h: 0 });
  }, [open, currentAvatar]);

  if (!open) return null;

  const isDefaultSvg = sourceUrl.startsWith('data:image/svg+xml;utf8,');
  const isSideways = Math.abs(rotation % 180) === 90;
  const effW = isSideways ? naturalSize.h : naturalSize.w;
  const effH = isSideways ? naturalSize.w : naturalSize.h;

  const computeBaseScale = () => {
    if (!effW || !effH) return 1;
    return Math.max(CROP_VIEW_SIZE / effW, CROP_VIEW_SIZE / effH);
  };

  const clampOffset = (nextX: number, nextY: number, nextZoom: number) => {
    if (!effW || !effH) return { x: 0, y: 0 };
    const base = computeBaseScale();
    const dispW = effW * base * nextZoom;
    const dispH = effH * base * nextZoom;
    const maxX = Math.max(0, (dispW - CROP_VIEW_SIZE) / 2);
    const maxY = Math.max(0, (dispH - CROP_VIEW_SIZE) / 2);
    return {
      x: Math.max(-maxX, Math.min(maxX, nextX)),
      y: Math.max(-maxY, Math.min(maxY, nextY)),
    };
  };

  const loadImageFile = (file: File | undefined | null) => {
    if (!file) return;
    if (!file.type.startsWith('image/') || file.size > MAX_AVATAR_BYTES) {
      onError(t.toastAvatarPrepErr);
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string' && isSafeUrl(reader.result)) {
        setSourceUrl(reader.result);
        setIsCustomPhoto(true);
        setResetRequested(false);
        setZoom(1);
        setRotation(0);
        setOffset({ x: 0, y: 0 });
      } else {
        onError(t.toastAvatarPrepErr);
      }
    };
    reader.onerror = () => onError(t.toastAvatarPrepErr);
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
    loadImageFile(e.dataTransfer.files?.[0]);
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!isCustomPhoto || isDefaultSvg) return;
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

  const handleRotate = () => {
    setRotation((prev) => (prev + 90) % 360);
    setOffset({ x: 0, y: 0 });
  };

  const handleResetToDefault = () => {
    setSourceUrl(DEFAULT_AVATAR);
    setIsCustomPhoto(false);
    setResetRequested(true);
    setZoom(1);
    setRotation(0);
    setOffset({ x: 0, y: 0 });
  };

  const handleSaveClick = async () => {
    if (resetRequested) {
      await onSave(null, true);
      return;
    }
    if (!isCustomPhoto || isDefaultSvg) {
      fileInputRef.current?.click();
      return;
    }

    try {
      const img = await new Promise<HTMLImageElement>((resolve, reject) => {
        const el = new Image();
        el.onload = () => resolve(el);
        el.onerror = () => reject(new Error('Image load failed'));
        el.src = sourceUrl;
      });
      const canvas = document.createElement('canvas');
      canvas.width = EXPORT_SIZE;
      canvas.height = EXPORT_SIZE;
      const ctx = canvas.getContext('2d');
      if (!ctx) throw new Error('Canvas unavailable');

      const sideways = Math.abs(rotation % 180) === 90;
      const srcW = sideways ? img.naturalHeight : img.naturalWidth;
      const srcH = sideways ? img.naturalWidth : img.naturalHeight;
      const base = Math.max(CROP_VIEW_SIZE / srcW, CROP_VIEW_SIZE / srcH);
      const scaleRatio = EXPORT_SIZE / CROP_VIEW_SIZE;
      const drawW = img.naturalWidth * base * zoom * scaleRatio;
      const drawH = img.naturalHeight * base * zoom * scaleRatio;

      ctx.fillStyle = '#ffffff';
      ctx.fillRect(0, 0, EXPORT_SIZE, EXPORT_SIZE);
      ctx.save();
      ctx.translate(
        EXPORT_SIZE / 2 + offset.x * scaleRatio,
        EXPORT_SIZE / 2 + offset.y * scaleRatio
      );
      ctx.rotate((rotation * Math.PI) / 180);
      ctx.drawImage(img, -drawW / 2, -drawH / 2, drawW, drawH);
      ctx.restore();

      const dataUrl = canvas.toDataURL('image/jpeg', 0.86);
      await onSave(dataUrl, false);
    } catch {
      onError(t.toastAvatarPrepErr);
    }
  };

  const baseScale = computeBaseScale();
  const displayW = naturalSize.w ? naturalSize.w * baseScale * zoom : CROP_VIEW_SIZE;
  const displayH = naturalSize.h ? naturalSize.h * baseScale * zoom : CROP_VIEW_SIZE;
  const hasRealSavedPhoto = !isDefaultSvg && !resetRequested;
  const showSaveAction = isCustomPhoto || resetRequested;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="avatar-updater-title"
      onClick={() => {
        if (!saving) onClose();
      }}
      className="cb-avatar-modal-backdrop"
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
        className="cb-avatar-modal-card animate-modal-in"
      >
        <div className="cb-cover-modal-handle" />

        <div className="cb-cover-modal-header">
          <h2 id="avatar-updater-title" className="cb-cover-modal-title">
            {t.updateProfilePic}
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

        <div className="cb-avatar-modal-body pb-safe">
          {/* Interactive Circular Crop & Drag-and-Drop Viewport */}
          <div className="cb-avatar-stage-wrap">
            <div
              onDragOver={handleDragOver}
              onDragLeave={handleDragLeave}
              onDrop={handleDrop}
              onPointerDown={handlePointerDown}
              onPointerMove={handlePointerMove}
              onPointerUp={handlePointerUp}
              onPointerCancel={handlePointerUp}
              onClick={() => {
                if (!isCustomPhoto && !saving) {
                  fileInputRef.current?.click();
                }
              }}
              className={`cb-avatar-crop-circle ${
                isCustomPhoto && !isDefaultSvg ? 'cb-cover-crop-draggable' : 'cb-avatar-click-upload'
              } ${dragOver ? 'cb-avatar-dropzone-active' : ''}`}
              style={{ width: `${CROP_VIEW_SIZE}px`, height: `${CROP_VIEW_SIZE}px` }}
            >
              {isDefaultSvg ? (
                <div className="cb-avatar-empty-prompt">
                  <ImagePlus className="w-8 h-8" aria-hidden="true" />
                  <span>{t.avatarDropHint}</span>
                </div>
              ) : (
                <img
                  src={sourceUrl}
                  alt={userName}
                  draggable={false}
                  referrerPolicy="no-referrer"
                  onLoad={(e) => {
                    const img = e.currentTarget;
                    setNaturalSize({ w: img.naturalWidth, h: img.naturalHeight });
                  }}
                  className="cb-avatar-crop-img"
                  style={{
                    width: `${displayW}px`,
                    height: `${displayH}px`,
                    transform: `translate(-50%, -50%) translate(${offset.x}px, ${offset.y}px) rotate(${rotation}deg)`,
                  }}
                />
              )}

              {!isCustomPhoto && !isDefaultSvg && (
                <div className="cb-avatar-hover-overlay" aria-hidden="true">
                  <Camera className="w-6 h-6" />
                  <span>{t.changePhotoInstant}</span>
                </div>
              )}
            </div>

            <p className="cb-cover-hint-text">
              {isCustomPhoto && !isDefaultSvg ? t.dragToReposition : t.avatarDropHint}
            </p>

            {/* Real Quick Controls: Zoom, Rotate 90°, Reset Framing */}
            {isCustomPhoto && !isDefaultSvg && (
              <div className="cb-cover-zoom-row cb-avatar-controls-row">
                <button
                  type="button"
                  onClick={() => handleZoomChange(zoom - 0.15)}
                  aria-label={t.zoomLabel}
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
                  aria-label={t.zoomLabel}
                  className="cb-cover-zoom-slider"
                />
                <button
                  type="button"
                  onClick={() => handleZoomChange(zoom + 0.15)}
                  aria-label={t.zoomLabel}
                  className="cb-cover-zoom-btn"
                >
                  <ZoomIn className="w-4 h-4" aria-hidden="true" />
                </button>
                <button
                  type="button"
                  onClick={handleRotate}
                  title={t.rotatePhoto}
                  aria-label={t.rotatePhoto}
                  className="cb-cover-zoom-btn"
                >
                  <RotateCw className="w-4 h-4" aria-hidden="true" />
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setZoom(1);
                    setRotation(0);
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

          {/* Primary Upload & Remove Buttons */}
          <div className="cb-cover-action-row">
            <button
              type="button"
              disabled={saving}
              onClick={() => fileInputRef.current?.click()}
              className="cb-cover-upload-btn"
            >
              <Camera className="w-4 h-4" aria-hidden="true" />
              <span>{t.uploadNewPhoto}</span>
            </button>
            <button
              type="button"
              disabled={saving || !hasRealSavedPhoto}
              onClick={handleResetToDefault}
              aria-label={t.removePhoto}
              title={t.removePhoto}
              className="cb-cover-remove-btn"
            >
              <Trash2 className="w-4 h-4" aria-hidden="true" />
              <span>{t.removePhoto}</span>
            </button>
          </div>

          {/* Primary Save / Choose Action */}
          <button
            type="button"
            disabled={saving}
            onClick={handleSaveClick}
            className="cb-cover-save-btn"
          >
            {saving && <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />}
            <span>{showSaveAction ? t.savePhoto : t.uploadNewPhoto}</span>
          </button>
        </div>
      </div>
    </div>
  );
}
