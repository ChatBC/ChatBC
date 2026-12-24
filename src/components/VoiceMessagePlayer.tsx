import { useEffect, useRef, useState } from 'react';
import { Pause, Play } from 'lucide-react';
import { formatDuration, isSafeAudioUrl } from '../lib/media';

const WAVEFORM_BARS = [
  28, 48, 34, 72, 92, 56, 40, 82, 66, 98, 52, 38, 76, 88, 60, 44, 90, 70, 50, 36, 62, 30,
];

interface VoiceMessagePlayerProps {
  src: string;
  duration?: number;
  isMine: boolean;
  playAria: string;
  pauseAria: string;
}

export function VoiceMessagePlayer({
  src,
  duration = 0,
  isMine,
  playAria,
  pauseAria,
}: VoiceMessagePlayerProps) {
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const [playing, setPlaying] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [metaDuration, setMetaDuration] = useState(duration);

  useEffect(() => {
    setMetaDuration((prev) => (duration > 0 ? duration : prev));
  }, [duration]);

  useEffect(() => {
    const audio = audioRef.current;
    return () => {
      if (audio) {
        audio.pause();
      }
    };
  }, []);

  if (!isSafeAudioUrl(src)) {
    return null;
  }

  const resolvedDuration =
    Number.isFinite(metaDuration) && metaDuration > 0 ? metaDuration : duration;
  const progress =
    resolvedDuration > 0 ? Math.min(1, Math.max(0, currentTime / resolvedDuration)) : 0;

  const handleTogglePlay = async (e: React.MouseEvent) => {
    e.stopPropagation();
    const audio = audioRef.current;
    if (!audio) return;

    if (playing) {
      audio.pause();
      setPlaying(false);
      return;
    }

    try {
      await audio.play();
      setPlaying(true);
    } catch {
      setPlaying(false);
    }
  };

  const handleSeek = (e: React.MouseEvent<HTMLDivElement>) => {
    e.stopPropagation();
    const audio = audioRef.current;
    if (!audio || resolvedDuration <= 0) return;
    const rect = e.currentTarget.getBoundingClientRect();
    const ratio = Math.min(1, Math.max(0, (e.clientX - rect.left) / Math.max(rect.width, 1)));
    const targetTime = ratio * resolvedDuration;
    try {
      audio.currentTime = targetTime;
    } catch {
      // Ignore seek errors on streaming WebM blobs
    }
    setCurrentTime(targetTime);
  };

  const displayedSeconds = playing || currentTime > 0 ? currentTime : resolvedDuration;

  return (
    <div className="flex items-center gap-2.5 px-3 py-2.5 min-w-[216px] sm:min-w-[244px] max-w-full">
      <audio
        ref={audioRef}
        src={src}
        preload="metadata"
        onLoadedMetadata={(e) => {
          const d = e.currentTarget.duration;
          if (Number.isFinite(d) && d > 0) {
            setMetaDuration(d);
          }
        }}
        onTimeUpdate={(e) => {
          setCurrentTime(e.currentTarget.currentTime);
        }}
        onEnded={() => {
          setPlaying(false);
          setCurrentTime(0);
        }}
        onPause={() => setPlaying(false)}
        onPlay={() => setPlaying(true)}
      />

      <button
        type="button"
        onClick={handleTogglePlay}
        aria-label={playing ? pauseAria : playAria}
        className={`w-9 h-9 rounded-full flex items-center justify-center shrink-0 transition-transform active:scale-95 cursor-pointer ${
          isMine
            ? 'bg-white text-[#1877F2] hover:bg-blue-50'
            : 'bg-[#1877F2] text-white hover:bg-[#166FE5]'
        }`}
      >
        {playing ? (
          <Pause className="w-4 h-4 fill-current" aria-hidden="true" />
        ) : (
          <Play className="w-4 h-4 fill-current ml-0.5" aria-hidden="true" />
        )}
      </button>

      <div
        role="slider"
        tabIndex={0}
        aria-label={playAria}
        aria-valuemin={0}
        aria-valuemax={Math.max(1, Math.round(resolvedDuration))}
        aria-valuenow={Math.round(currentTime)}
        onClick={handleSeek}
        onKeyDown={(e) => {
          const audio = audioRef.current;
          if (!audio || resolvedDuration <= 0) return;
          if (e.key === 'ArrowRight') {
            audio.currentTime = Math.min(resolvedDuration, audio.currentTime + 2);
          } else if (e.key === 'ArrowLeft') {
            audio.currentTime = Math.max(0, audio.currentTime - 2);
          }
        }}
        className="flex-1 flex items-center gap-[2.5px] h-8 cursor-pointer select-none"
      >
        {WAVEFORM_BARS.map((heightPct, idx) => {
          const barProgress = (idx + 0.5) / WAVEFORM_BARS.length;
          const isFilled = barProgress <= progress;
          return (
            <span
              key={idx}
              className={`flex-1 min-w-[2.5px] max-w-[4px] rounded-full transition-colors ${
                isMine
                  ? isFilled
                    ? 'bg-white'
                    : 'bg-white/40'
                  : isFilled
                    ? 'bg-[#1877F2] dark:bg-blue-400'
                    : 'bg-[#1877F2]/25 dark:bg-slate-600'
              }`}
              style={{ height: `${heightPct}%` }}
            />
          );
        })}
      </div>

      <span
        className={`text-[11px] font-semibold tabular-nums shrink-0 min-w-[32px] text-right ${
          isMine ? 'text-white/95' : 'text-[#65676B] dark:text-slate-300'
        }`}
      >
        {formatDuration(displayedSeconds)}
      </span>
    </div>
  );
}
