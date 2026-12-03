import React, { useEffect, useRef, useState } from 'react';
import { Pause, Play } from 'lucide-react';
import { formatAudioDuration } from '../utils/encoding';

interface VoiceNotePlayerProps {
  url: string;
}

const BAR_HEIGHTS = [
  38, 68, 32, 90, 50, 78, 100, 62, 40, 84, 94, 46, 60, 76, 52, 34, 80, 64, 42, 24
];
const SPEEDS = [1, 1.25, 1.5, 2] as const;

export const VoiceNotePlayer = React.memo(function VoiceNotePlayer({
  url
}: VoiceNotePlayerProps) {
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const [isPlaying, setIsPlaying] = useState(false);
  const [duration, setDuration] = useState(0);
  const [currentTime, setCurrentTime] = useState(0);
  const [speedIdx, setSpeedIdx] = useState(0);

  useEffect(() => {
    const audio = new Audio(url);
    audioRef.current = audio;

    const onLoaded = () => setDuration(audio.duration || 0);
    const onTimeUpdate = () => setCurrentTime(audio.currentTime || 0);
    const onPlay = () => setIsPlaying(true);
    const onPause = () => setIsPlaying(false);
    const onEnded = () => {
      setIsPlaying(false);
      setCurrentTime(0);
    };

    audio.addEventListener('loadedmetadata', onLoaded);
    audio.addEventListener('timeupdate', onTimeUpdate);
    audio.addEventListener('play', onPlay);
    audio.addEventListener('pause', onPause);
    audio.addEventListener('ended', onEnded);

    return () => {
      audio.pause();
      audio.removeEventListener('loadedmetadata', onLoaded);
      audio.removeEventListener('timeupdate', onTimeUpdate);
      audio.removeEventListener('play', onPlay);
      audio.removeEventListener('pause', onPause);
      audio.removeEventListener('ended', onEnded);
      audioRef.current = null;
    };
  }, [url]);

  const togglePlay = () => {
    const audio = audioRef.current;
    if (!audio) return;
    if (audio.paused) {
      audio.play().catch(() => {});
    } else {
      audio.pause();
    }
  };

  const cycleSpeed = (e: React.MouseEvent) => {
    e.stopPropagation();
    const next = (speedIdx + 1) % SPEEDS.length;
    setSpeedIdx(next);
    if (audioRef.current) {
      audioRef.current.playbackRate = SPEEDS[next];
    }
  };

  const handleSeek = (e: React.MouseEvent<HTMLDivElement>) => {
    const audio = audioRef.current;
    if (!audio || !duration) return;
    const rect = e.currentTarget.getBoundingClientRect();
    const ratio = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
    audio.currentTime = ratio * duration;
    setCurrentTime(audio.currentTime);
  };

  const progressRatio = duration > 0 ? currentTime / duration : 0;
  const activeBars = Math.floor(progressRatio * BAR_HEIGHTS.length);

  return (
    <div className="flex items-center gap-2.5 px-3 py-2 rounded-[18px] w-[260px] bg-[var(--bg-secondary)] border border-[var(--border-color)]">
      <button
        type="button"
        onClick={togglePlay}
        aria-label={isPlaying ? 'Pause voice note' : 'Play voice note'}
        className="w-8 h-8 rounded-full bg-[var(--accent)] hover:bg-[var(--accent-hover)] text-white flex items-center justify-center shrink-0 cursor-pointer transition-colors"
      >
        {isPlaying ? <Pause className="w-4 h-4" /> : <Play className="w-4 h-4 ml-0.5" />}
      </button>

      <div className="flex-1 flex flex-col gap-1 min-w-0">
        <div
          onClick={handleSeek}
          role="slider"
          aria-label="Voice note progress"
          aria-valuemin={0}
          aria-valuemax={Math.round(duration)}
          aria-valuenow={Math.round(currentTime)}
          tabIndex={0}
          className="h-5 flex items-center gap-[2px] cursor-pointer"
        >
          {BAR_HEIGHTS.map((height, idx) => (
            <div
              key={idx}
              className={`flex-1 rounded-sm transition-colors ${
                idx <= activeBars && currentTime > 0
                  ? 'bg-[var(--accent)] opacity-100'
                  : 'bg-[var(--text-sub)] opacity-45'
              }`}
              style={{ height: `${height}%` }}
            />
          ))}
        </div>

        <div className="flex items-center justify-between text-[10.5px] font-semibold text-[var(--text-sub)] tabular-nums">
          <span>{formatAudioDuration(currentTime > 0 ? currentTime : duration)}</span>
          <button
            type="button"
            onClick={cycleSpeed}
            className="px-1.5 py-0.5 rounded text-[10px] font-bold hover:bg-[var(--bg-hover)] hover:text-[var(--text-main)] cursor-pointer"
          >
            {SPEEDS[speedIdx]}x
          </button>
        </div>
      </div>
    </div>
  );
});
