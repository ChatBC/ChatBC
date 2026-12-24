import type { Language } from '../types';

export const DEFAULT_AVATAR =
  'data:image/svg+xml;utf8,' +
  encodeURIComponent(
    '<svg xmlns="http://www.w3.org/2000/svg" width="96" height="96" viewBox="0 0 96 96"><rect width="96" height="96" rx="48" fill="#1877F2"/><text x="50%" y="55%" dominant-baseline="middle" text-anchor="middle" fill="#ffffff" font-size="40" font-weight="700" font-family="sans-serif">C</text></svg>'
  );

const MAX_UPLOAD_BYTES = 12 * 1024 * 1024;

export function isSafeUrl(url: string | null | undefined): url is string {
  if (typeof url !== 'string' || !url) return false;
  if (url.startsWith('https://')) return true;
  return (
    url.startsWith('data:image/jpeg;base64,') ||
    url.startsWith('data:image/png;base64,') ||
    url.startsWith('data:image/webp;base64,') ||
    url.startsWith('data:image/svg+xml;utf8,')
  );
}

export function isSafeAudioUrl(url: string | null | undefined): url is string {
  if (typeof url !== 'string' || !url) return false;
  if (url.startsWith('data:audio/')) {
    return (
      url.startsWith('data:audio/webm') ||
      url.startsWith('data:audio/mp4') ||
      url.startsWith('data:audio/ogg') ||
      url.startsWith('data:audio/wav') ||
      url.startsWith('data:audio/mpeg') ||
      url.startsWith('data:audio/aac')
    );
  }
  return false;
}

export function getSafeAvatar(url: string | null | undefined): string {
  return isSafeUrl(url) ? url : DEFAULT_AVATAR;
}

export interface CompressedImageResult {
  blob: Blob;
  dataUrl: string;
  sizeBytes: number;
}

export function compressImageFile(
  file: File,
  maxDim = 960,
  quality = 0.78
): Promise<CompressedImageResult> {
  return new Promise((resolve, reject) => {
    if (!file || !file.type.startsWith('image/')) {
      reject(new Error('Invalid image file'));
      return;
    }
    if (file.size > MAX_UPLOAD_BYTES) {
      reject(new Error('Image must be under 12 MB'));
      return;
    }

    const reader = new FileReader();
    reader.onload = () => {
      const result = reader.result;
      if (typeof result !== 'string') {
        reject(new Error('Could not read image'));
        return;
      }
      const img = new Image();
      img.onload = () => {
        const largest = Math.max(img.width, img.height, 1);
        const scale = Math.min(1, maxDim / largest);
        const canvas = document.createElement('canvas');
        canvas.width = Math.max(1, Math.round(img.width * scale));
        canvas.height = Math.max(1, Math.round(img.height * scale));
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          reject(new Error('Canvas unavailable'));
          return;
        }
        ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
        canvas.toBlob(
          (blob) => {
            if (!blob) {
              reject(new Error('Compression failed'));
              return;
            }
            const dataUrl = canvas.toDataURL('image/jpeg', quality);
            resolve({ blob, dataUrl, sizeBytes: blob.size });
          },
          'image/jpeg',
          quality
        );
      };
      img.onerror = () => reject(new Error('Could not load image'));
      img.src = result;
    };
    reader.onerror = () => reject(new Error('Could not read file'));
    reader.readAsDataURL(file);
  });
}

export function formatRelativeTime(iso: string, lang: Language = 'bn'): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return lang === 'bn' ? 'এইমাত্র' : 'Just now';
  const diffSec = Math.max(0, Math.floor((Date.now() - date.getTime()) / 1000));
  if (diffSec < 45) return lang === 'bn' ? 'এইমাত্র' : 'Just now';
  const diffMin = Math.floor(diffSec / 60);
  if (diffMin < 60) return lang === 'bn' ? `${diffMin} মিনিট আগে` : `${diffMin}m ago`;
  const diffHr = Math.floor(diffMin / 60);
  if (diffHr < 24) return lang === 'bn' ? `${diffHr} ঘণ্টা আগে` : `${diffHr}h ago`;
  const diffDay = Math.floor(diffHr / 24);
  if (diffDay < 7) return lang === 'bn' ? `${diffDay} দিন আগে` : `${diffDay}d ago`;
  return date.toLocaleDateString(lang === 'bn' ? 'bn-BD' : 'en-US', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  });
}

export function formatMessageTime(iso: string, lang: Language = 'bn'): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '';
  return date.toLocaleTimeString(lang === 'bn' ? 'bn-BD' : 'en-US', {
    hour: 'numeric',
    minute: '2-digit',
  });
}

export function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  const kb = bytes / 1024;
  if (kb < 1024) return `${kb.toFixed(1)} KB`;
  return `${(kb / 1024).toFixed(2)} MB`;
}

export function formatDuration(totalSeconds: number): string {
  const safe = Math.max(0, Math.floor(Number.isFinite(totalSeconds) ? totalSeconds : 0));
  const mins = Math.floor(safe / 60);
  const secs = safe % 60;
  return `${mins}:${secs.toString().padStart(2, '0')}`;
}

export function getInitials(name: string): string {
  const trimmed = name.trim();
  if (!trimmed) return 'C';
  const parts = trimmed.split(/\s+/);
  if (parts.length === 1) return parts[0].slice(0, 1).toUpperCase();
  return (parts[0][0] + parts[1][0]).toUpperCase();
}

export function formatJoinDate(iso: string, lang: Language = 'bn'): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) {
    return lang === 'bn' ? 'নতুন সদস্য' : 'New member';
  }
  return date.toLocaleDateString(lang === 'bn' ? 'bn-BD' : 'en-US', {
    month: 'long',
    year: 'numeric',
  });
}

export function formatStoryTimeLeft(expiresAtIso: string, lang: Language = 'bn'): string {
  const expires = new Date(expiresAtIso).getTime();
  if (Number.isNaN(expires)) return '';
  const remainingMs = Math.max(0, expires - Date.now());
  const remainingMin = Math.floor(remainingMs / 60000);
  if (remainingMin < 60) {
    const mins = Math.max(1, remainingMin);
    return lang === 'bn' ? `${mins} মি. বাকি` : `${mins}m left`;
  }
  const hours = Math.ceil(remainingMin / 60);
  return lang === 'bn' ? `${hours} ঘ. বাকি` : `${hours}h left`;
}
