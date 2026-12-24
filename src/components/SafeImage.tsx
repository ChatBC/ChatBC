import { useEffect, useState } from 'react';
import { ImageOff } from 'lucide-react';
import { getInitials, isSafeUrl } from '../lib/media';

interface SafeAvatarProps {
  src: string | null | undefined;
  name: string;
  className?: string;
}

export function SafeAvatar({ src, name, className = 'w-10 h-10' }: SafeAvatarProps) {
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    setFailed(false);
  }, [src]);

  if (!src || !isSafeUrl(src) || failed) {
    return (
      <div
        aria-label={name}
        className={`${className} rounded-full bg-[#1877F2] text-white font-semibold flex items-center justify-center shrink-0 select-none text-sm`}
      >
        {getInitials(name)}
      </div>
    );
  }

  return (
    <img
      src={src}
      alt={name}
      referrerPolicy="no-referrer"
      onError={() => setFailed(true)}
      className={`${className} rounded-full object-cover shrink-0 bg-[#E4E6EB] dark:bg-slate-700`}
    />
  );
}

interface SafePostImageProps {
  src: string | null | undefined;
  alt: string;
  className?: string;
  errorLabel?: string;
  onClick?: () => void;
}

export function SafePostImage({
  src,
  alt,
  className = '',
  errorLabel = 'ছবিটি লোড করা যায়নি',
  onClick,
}: SafePostImageProps) {
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    setFailed(false);
  }, [src]);

  if (!src || !isSafeUrl(src)) return null;

  if (failed) {
    return (
      <div
        className={`w-full py-12 px-4 rounded-xl bg-[#F0F2F5] dark:bg-slate-800 border border-[#E4E6EB] dark:border-slate-700 flex flex-col items-center justify-center gap-2 text-[#65676B] dark:text-slate-400 ${className}`}
      >
        <ImageOff className="w-6 h-6" aria-hidden="true" />
        <span className="text-xs font-medium">{errorLabel}</span>
      </div>
    );
  }

  return (
    <img
      src={src}
      alt={alt}
      referrerPolicy="no-referrer"
      loading="lazy"
      onError={() => setFailed(true)}
      onClick={onClick}
      className={`w-full object-cover bg-[#F0F2F5] dark:bg-slate-800 ${onClick ? 'cursor-pointer' : ''} ${className}`}
    />
  );
}
