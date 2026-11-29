import React, { useState, useRef, useEffect } from 'react';
import { Play, Pause, Volume2, Loader2 } from 'lucide-react';
import { attachmentService } from '@/services/attachment.service';
import { cn } from '@/lib/utils';

interface WhatsAppAudioPlayerProps {
  src: string; // storage path or http url
  fileName?: string;
  isMe?: boolean;
}

export function WhatsAppAudioPlayer({ src, isMe = false }: WhatsAppAudioPlayerProps) {
  const [signedUrl, setSignedUrl] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [isPlaying, setIsPlaying] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const [playbackRate, setPlaybackRate] = useState<1 | 1.5 | 2>(1);

  const audioRef = useRef<HTMLAudioElement | null>(null);

  // Fetch signed URL if needed
  useEffect(() => {
    let active = true;
    if (src.startsWith('http://') || src.startsWith('https://') || src.startsWith('blob:')) {
      setSignedUrl(src);
      setLoading(false);
      return;
    }

    setLoading(true);
    attachmentService
      .getSignedUrl(src)
      .then((url) => {
        if (active) {
          setSignedUrl(url);
          setLoading(false);
        }
      })
      .catch((err) => {
        console.warn('Failed to get signed URL for audio:', err);
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [src]);

  const togglePlay = () => {
    const audio = audioRef.current;
    if (!audio) return;

    if (isPlaying) {
      audio.pause();
      setIsPlaying(false);
    } else {
      audio.play().then(() => setIsPlaying(true)).catch(console.warn);
    }
  };

  const handleTimeUpdate = () => {
    if (audioRef.current) {
      setCurrentTime(audioRef.current.currentTime);
    }
  };

  const handleLoadedMetadata = () => {
    if (audioRef.current) {
      setDuration(audioRef.current.duration || 0);
    }
  };

  const handleEnded = () => {
    setIsPlaying(false);
    setCurrentTime(0);
    if (audioRef.current) {
      audioRef.current.currentTime = 0;
    }
  };

  const handleSeek = (e: React.ChangeEvent<HTMLInputElement>) => {
    const newTime = parseFloat(e.target.value);
    setCurrentTime(newTime);
    if (audioRef.current) {
      audioRef.current.currentTime = newTime;
    }
  };

  const cyclePlaybackRate = () => {
    const nextRate: 1 | 1.5 | 2 = playbackRate === 1 ? 1.5 : playbackRate === 1.5 ? 2 : 1;
    setPlaybackRate(nextRate);
    if (audioRef.current) {
      audioRef.current.playbackRate = nextRate;
    }
  };

  const formatTime = (seconds: number) => {
    if (!seconds || isNaN(seconds) || seconds < 0) return '0:00';
    const m = Math.floor(seconds / 60);
    const s = Math.floor(seconds % 60);
    return `${m}:${s < 10 ? '0' : ''}${s}`;
  };

  const progressPercent = duration > 0 ? (currentTime / duration) * 100 : 0;

  return (
    <div
      className={cn(
        'flex items-center gap-2.5 py-1 px-1 rounded-xl max-w-[280px] sm:max-w-[320px] select-none',
        isMe ? 'text-white' : 'text-foreground'
      )}
    >
      {signedUrl && (
        <audio
          ref={audioRef}
          src={signedUrl}
          preload="metadata"
          onTimeUpdate={handleTimeUpdate}
          onLoadedMetadata={handleLoadedMetadata}
          onEnded={handleEnded}
        />
      )}

      {/* Play/Pause Button */}
      <button
        type="button"
        onClick={togglePlay}
        disabled={loading || !signedUrl}
        className={cn(
          'h-10 w-10 rounded-full flex items-center justify-center shrink-0 shadow-xs transition-transform active:scale-95',
          isMe
            ? 'bg-white text-emerald-700 hover:bg-white/90'
            : 'bg-emerald-600 text-white hover:bg-emerald-700'
        )}
        title={isPlaying ? 'Pause' : 'Play voice note'}
      >
        {loading ? (
          <Loader2 className="h-5 w-5 animate-spin" />
        ) : isPlaying ? (
          <Pause className="h-5 w-5 fill-current" />
        ) : (
          <Play className="h-5 w-5 fill-current ml-0.5" />
        )}
      </button>

      {/* Scrubber and Time */}
      <div className="flex-1 min-w-0 flex flex-col justify-center">
        {/* Progress track */}
        <div className="relative flex items-center h-5 w-full cursor-pointer">
          <input
            type="range"
            min={0}
            max={duration || 1}
            step={0.1}
            value={currentTime}
            onChange={handleSeek}
            disabled={loading || !signedUrl}
            className="w-full h-1.5 rounded-lg appearance-none cursor-pointer bg-black/20 dark:bg-white/20 accent-emerald-500"
          />
        </div>

        {/* Timers */}
        <div
          className={cn(
            'flex items-center justify-between text-[11px] font-mono leading-none mt-0.5',
            isMe ? 'text-white/80' : 'text-muted-foreground'
          )}
        >
          <span>{formatTime(currentTime)}</span>
          <span>{formatTime(duration)}</span>
        </div>
      </div>

      {/* Speed Multiplier Pill (WhatsApp 1x, 1.5x, 2x) */}
      <button
        type="button"
        onClick={cyclePlaybackRate}
        className={cn(
          'text-[10px] font-bold px-1.5 py-0.5 rounded-md shrink-0 transition-colors',
          isMe
            ? 'bg-black/20 text-white hover:bg-black/30'
            : 'bg-muted text-muted-foreground hover:bg-muted/80'
        )}
        title="Playback speed"
      >
        {playbackRate}x
      </button>
    </div>
  );
}
