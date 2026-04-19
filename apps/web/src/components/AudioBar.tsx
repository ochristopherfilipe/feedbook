import { Pause, Play } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { usePlayerStore } from "../store/player";

interface AudioBarProps {
  slug: string;
  durationSeconds: number;
  audioUrl?: string;
}

export function AudioBar({ slug, durationSeconds, audioUrl }: AudioBarProps) {
  const { currentSlug, isPlaying, progress, toggle, seek } = usePlayerStore();
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const [realProgress, setRealProgress] = useState(0);
  const [realDuration, setRealDuration] = useState(durationSeconds);
  const active = currentSlug === slug && isPlaying;
  const visibleProgress = audioUrl ? realProgress : progress;
  const visibleDuration = audioUrl ? realDuration : durationSeconds;
  const elapsed = Math.round(visibleDuration * visibleProgress);

  useEffect(() => {
    const audio = audioRef.current;
    if (!audio) return;

    if (active) {
      audio.play().catch(() => undefined);
    } else {
      audio.pause();
    }
  }, [active]);

  return (
    <div className="audio-bar">
      <button className="play-button" onClick={() => toggle(slug)} aria-label={active ? "Pausar audio" : "Tocar audio"}>
        {active ? <Pause size={20} fill="currentColor" /> : <Play size={20} fill="currentColor" />}
      </button>
      <span className="time-label">{formatTime(elapsed)}</span>
      <input
        aria-label="Progresso do audio"
        className="progress-input"
        type="range"
        min="0"
        max="100"
        value={Math.round(visibleProgress * 100)}
        onChange={(event) => {
          const nextProgress = Number(event.target.value) / 100;
          if (audioRef.current && audioUrl) {
            audioRef.current.currentTime = nextProgress * visibleDuration;
            setRealProgress(nextProgress);
          } else {
            seek(nextProgress);
          }
        }}
      />
      <span className="time-label">{formatTime(visibleDuration)}</span>
      {audioUrl ? (
        <audio
          ref={audioRef}
          src={audioUrl}
          preload="metadata"
          onLoadedMetadata={(event) => setRealDuration(Math.round(event.currentTarget.duration || durationSeconds))}
          onTimeUpdate={(event) => {
            const audio = event.currentTarget;
            if (audio.duration) setRealProgress(audio.currentTime / audio.duration);
          }}
          onEnded={() => toggle(slug)}
        />
      ) : null}
    </div>
  );
}

function formatTime(totalSeconds: number) {
  const minutes = Math.floor(totalSeconds / 60);
  const seconds = totalSeconds % 60;
  return `${String(minutes).padStart(2, "0")}:${String(seconds).padStart(2, "0")}`;
}
