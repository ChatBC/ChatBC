import { useCallback, useEffect, useRef, useState } from 'react';
import { Mic, MicOff, Phone, PhoneOff, Volume2, VolumeX } from 'lucide-react';
import type { TranslationDict } from '../lib/i18n';
import { formatDuration } from '../lib/media';
import type { LocalUser } from '../types';
import { SafeAvatar } from './SafeImage';

interface CallModalProps {
  peer: LocalUser;
  t: TranslationDict;
  onEnd: (durationSeconds: number) => void;
  onNotify: (msg: string) => void;
}

const EQ_BARS = [0.45, 0.72, 1, 0.85, 0.95, 0.65, 0.42];

export function CallModal({ peer, t, onEnd, onNotify }: CallModalProps) {
  const [status, setStatus] = useState<'calling' | 'connected'>('calling');
  const [elapsed, setElapsed] = useState(0);
  const [muted, setMuted] = useState(false);
  const [speakerOn, setSpeakerOn] = useState(true);
  const [audioLevel, setAudioLevel] = useState(0);

  const streamRef = useRef<MediaStream | null>(null);
  const audioCtxRef = useRef<AudioContext | null>(null);
  const rafRef = useRef<number | null>(null);
  const elapsedRef = useRef(0);
  const endingRef = useRef(false);

  const cleanupMedia = useCallback(() => {
    if (rafRef.current !== null) {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
    if (audioCtxRef.current) {
      audioCtxRef.current.close().catch(() => {});
      audioCtxRef.current = null;
    }
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((track) => track.stop());
      streamRef.current = null;
    }
  }, []);

  useEffect(() => {
    const connectTimer = window.setTimeout(() => {
      setStatus('connected');
    }, 1000);
    return () => window.clearTimeout(connectTimer);
  }, []);

  useEffect(() => {
    if (status !== 'connected') return;
    const interval = window.setInterval(() => {
      setElapsed((prev) => {
        const next = prev + 1;
        elapsedRef.current = next;
        return next;
      });
    }, 1000);
    return () => window.clearInterval(interval);
  }, [status]);

  useEffect(() => {
    let cancelled = false;

    const startAudio = async () => {
      if (typeof navigator === 'undefined' || !navigator.mediaDevices?.getUserMedia) {
        onNotify(t.micDeniedErr);
        return;
      }

      let stream: MediaStream | null = null;
      try {
        stream = await navigator.mediaDevices.getUserMedia({ audio: true, video: false });
      } catch {
        if (!cancelled) onNotify(t.micDeniedErr);
        return;
      }

      if (cancelled) {
        stream.getTracks().forEach((track) => track.stop());
        return;
      }

      streamRef.current = stream;

      try {
        const AudioCtx =
          window.AudioContext ||
          (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
        if (AudioCtx && stream.getAudioTracks().length > 0) {
          const ctx = new AudioCtx();
          audioCtxRef.current = ctx;
          const analyser = ctx.createAnalyser();
          analyser.fftSize = 64;
          const source = ctx.createMediaStreamSource(stream);
          source.connect(analyser);
          const data = new Uint8Array(analyser.frequencyBinCount);

          const tick = () => {
            if (cancelled) return;
            analyser.getByteFrequencyData(data);
            let sum = 0;
            for (let i = 0; i < data.length; i += 1) sum += data[i];
            const avg = sum / Math.max(data.length, 1);
            setAudioLevel(Math.min(1, avg / 110));
            rafRef.current = requestAnimationFrame(tick);
          };
          rafRef.current = requestAnimationFrame(tick);
        }
      } catch {
        // Ignore AudioContext limitations
      }
    };

    startAudio();
    return () => {
      cancelled = true;
      cleanupMedia();
    };
  }, [cleanupMedia, onNotify, t.micDeniedErr]);

  useEffect(() => {
    if (!streamRef.current) return;
    streamRef.current.getAudioTracks().forEach((track) => {
      track.enabled = !muted;
    });
  }, [muted]);

  const handleHangUp = useCallback(() => {
    if (endingRef.current) return;
    endingRef.current = true;
    cleanupMedia();
    onEnd(elapsedRef.current);
  }, [cleanupMedia, onEnd]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') handleHangUp();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [handleHangUp]);

  const effectiveLevel = muted ? 0 : audioLevel;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={t.audioCallLabel}
      className="fixed inset-0 z-50 bg-slate-950 text-white flex flex-col overflow-hidden"
      style={{
        background:
          'radial-gradient(circle at 50% 35%, #1d4ed8 0%, #0f172a 58%, #020617 100%)',
      }}
    >
      {/* Top Header */}
      <div className="relative z-10 px-5 pt-6 pb-3 flex items-center justify-between gap-3">
        <p className="text-sm font-bold flex items-center gap-2 text-blue-200">
          <Phone className="w-4 h-4 shrink-0" aria-hidden="true" />
          <span>{t.audioCallLabel}</span>
        </p>
      </div>

      {/* Center Stage */}
      <div className="relative z-10 flex-1 flex flex-col items-center justify-center px-6 text-center space-y-5">
        <div className="relative flex items-center justify-center">
          <span
            aria-hidden="true"
            className="absolute w-36 h-36 sm:w-40 sm:h-40 rounded-full border border-white/25 transition-transform duration-150"
            style={{
              transform: `scale(${1 + effectiveLevel * 0.28})`,
              opacity: status === 'calling' ? 0.55 : 0.25 + effectiveLevel * 0.5,
            }}
          />
          <span
            aria-hidden="true"
            className="absolute w-44 h-44 sm:w-52 sm:h-52 rounded-full border border-blue-400/20 transition-transform duration-200"
            style={{
              transform: `scale(${1 + effectiveLevel * 0.42})`,
              opacity: status === 'calling' ? 0.35 : 0.12 + effectiveLevel * 0.35,
            }}
          />
          <SafeAvatar
            src={peer.avatar}
            name={peer.name}
            className="w-28 h-28 sm:w-32 sm:h-32 border-4 border-white/25 shadow-2xl relative z-10"
          />
        </div>

        <div className="space-y-1.5">
          <h2 className="text-2xl sm:text-3xl font-bold tracking-tight">{peer.name}</h2>
          <p className="text-sm text-white/80 font-medium tabular-nums">
            {status === 'calling'
              ? t.callingStatus
              : `${t.connectedStatus} · ${formatDuration(elapsed)}`}
          </p>
        </div>

        <div className="flex items-center justify-center gap-1.5 h-8 pt-1" aria-hidden="true">
          {EQ_BARS.map((factor, idx) => {
            const heightPx = Math.max(6, Math.round(6 + effectiveLevel * 24 * factor));
            return (
              <span
                key={idx}
                className={`w-1.5 rounded-full transition-all duration-100 ${
                  muted ? 'bg-white/30' : 'bg-blue-300'
                }`}
                style={{ height: `${heightPx}px` }}
              />
            );
          })}
        </div>
      </div>

      {/* Bottom Floating Controls */}
      <div className="relative z-10 px-6 pb-8 pt-4 pb-safe flex items-center justify-center gap-4">
        <button
          type="button"
          onClick={() => setSpeakerOn((prev) => !prev)}
          aria-label={speakerOn ? t.speakerOff : t.speakerOn}
          title={speakerOn ? t.speakerOff : t.speakerOn}
          className={`w-13 h-13 min-w-[52px] min-h-[52px] rounded-full flex items-center justify-center backdrop-blur-md transition-all active:scale-95 cursor-pointer ${
            speakerOn
              ? 'bg-white/20 hover:bg-white/30 text-white'
              : 'bg-white text-slate-900'
          }`}
        >
          {speakerOn ? <Volume2 className="w-5 h-5" /> : <VolumeX className="w-5 h-5" />}
        </button>

        <button
          type="button"
          onClick={() => setMuted((prev) => !prev)}
          aria-label={muted ? t.unmuteMic : t.muteMic}
          title={muted ? t.unmuteMic : t.muteMic}
          className={`w-13 h-13 min-w-[52px] min-h-[52px] rounded-full flex items-center justify-center backdrop-blur-md transition-all active:scale-95 cursor-pointer ${
            muted
              ? 'bg-white text-slate-900'
              : 'bg-white/20 hover:bg-white/30 text-white'
          }`}
        >
          {muted ? <MicOff className="w-5 h-5" /> : <Mic className="w-5 h-5" />}
        </button>

        <button
          type="button"
          onClick={handleHangUp}
          aria-label={t.endCall}
          title={t.endCall}
          className="w-16 h-13 min-w-[64px] min-h-[52px] rounded-full bg-[#EF4444] hover:bg-[#DC2626] text-white flex items-center justify-center shadow-lg transition-all active:scale-95 cursor-pointer"
        >
          <PhoneOff className="w-5 h-5" />
        </button>
      </div>
    </div>
  );
}
