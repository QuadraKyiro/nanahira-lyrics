"use client";

import { useEffect, useId, useRef, useState } from "react";
import { ExternalLink, Play, Radio } from "lucide-react";
import { formatTimestamp } from "@/lib/youtube";

interface YTPlayerInstance {
  destroy: () => void;
  getCurrentTime: () => number;
  getDuration: () => number;
  seekTo: (seconds: number, allowSeekAhead?: boolean) => void;
  playVideo: () => void;
}

interface YTNamespace {
  Player: new (
    element: HTMLElement | string,
    options: {
      videoId: string;
      playerVars?: Record<string, string | number>;
      events?: {
        onReady?: (event: { target: YTPlayerInstance }) => void;
        onStateChange?: (event: {
          data: number;
          target: YTPlayerInstance;
        }) => void;
      };
    }
  ) => YTPlayerInstance;
  PlayerState?: {
    PLAYING: number;
    PAUSED: number;
    ENDED: number;
  };
}

declare global {
  interface Window {
    YT?: YTNamespace;
    onYouTubeIframeAPIReady?: () => void;
  }
}

let ytApiPromise: Promise<YTNamespace> | null = null;

function loadYouTubeIframeApi(): Promise<YTNamespace> {
  if (typeof window === "undefined") {
    return Promise.reject(new Error("Browser environment required"));
  }
  if (window.YT?.Player) {
    return Promise.resolve(window.YT);
  }
  if (ytApiPromise) {
    return ytApiPromise;
  }

  ytApiPromise = new Promise<YTNamespace>((resolve, reject) => {
    const previousReady = window.onYouTubeIframeAPIReady;
    window.onYouTubeIframeAPIReady = () => {
      if (previousReady) {
        previousReady();
      }
      if (window.YT?.Player) {
        resolve(window.YT);
      } else {
        reject(new Error("YouTube IFrame API failed to initialize"));
      }
    };

    const existing = document.querySelector<HTMLScriptElement>(
      'script[src="https://www.youtube.com/iframe_api"]'
    );
    if (!existing) {
      const script = document.createElement("script");
      script.src = "https://www.youtube.com/iframe_api";
      script.async = true;
      script.onerror = () =>
        reject(new Error("Failed to load YouTube IFrame API script"));
      document.head.appendChild(script);
    }
  });

  return ytApiPromise;
}

export interface SeekRequest {
  time: number;
  seq: number;
}

interface YouTubeSyncPlayerProps {
  videoId: string;
  youtubeUrl: string;
  songTitle: string;
  seekRequest: SeekRequest | null;
  onTimeUpdate: (time: number, isPlaying: boolean, duration: number) => void;
}

export function YouTubeSyncPlayer({
  videoId,
  youtubeUrl,
  songTitle,
  seekRequest,
  onTimeUpdate,
}: YouTubeSyncPlayerProps) {
  const containerId = useId().replace(/:/g, "");
  const mountRef = useRef<HTMLDivElement>(null);
  const playerRef = useRef<YTPlayerInstance | null>(null);
  const onTimeUpdateRef = useRef(onTimeUpdate);
  onTimeUpdateRef.current = onTimeUpdate;

  const [ready, setReady] = useState(false);
  const [isPlaying, setIsPlaying] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const [apiFailed, setApiFailed] = useState(false);

  useEffect(() => {
    let cancelled = false;
    let pollTimer: number | null = null;

    function stopPolling() {
      if (pollTimer !== null) {
        window.clearInterval(pollTimer);
        pollTimer = null;
      }
    }

    function readAndEmit(playing: boolean) {
      const player = playerRef.current;
      if (!player) {
        return;
      }
      try {
        const nextTime = player.getCurrentTime?.() ?? 0;
        const nextDur = player.getDuration?.() ?? 0;
        setCurrentTime(nextTime);
        if (nextDur > 0) {
          setDuration(nextDur);
        }
        onTimeUpdateRef.current(nextTime, playing, nextDur);
      } catch {
        // Ignore transient player teardown errors
      }
    }

    loadYouTubeIframeApi()
      .then((YT) => {
        if (cancelled || !mountRef.current) {
          return;
        }
        mountRef.current.innerHTML = "";
        const targetEl = document.createElement("div");
        targetEl.id = `yt-player-${containerId}`;
        mountRef.current.appendChild(targetEl);

        playerRef.current = new YT.Player(targetEl, {
          videoId,
          playerVars: {
            rel: 0,
            modestbranding: 1,
            playsinline: 1,
          },
          events: {
            onReady: (event) => {
              if (cancelled) {
                return;
              }
              setReady(true);
              const dur = event.target.getDuration?.() ?? 0;
              setDuration(dur);
              onTimeUpdateRef.current(0, false, dur);
            },
            onStateChange: (event) => {
              if (cancelled) {
                return;
              }
              const playingState = YT.PlayerState?.PLAYING ?? 1;
              const nowPlaying = event.data === playingState;
              setIsPlaying(nowPlaying);
              readAndEmit(nowPlaying);
              stopPolling();
              if (nowPlaying) {
                pollTimer = window.setInterval(() => {
                  readAndEmit(true);
                }, 200);
              }
            },
          },
        });
      })
      .catch(() => {
        if (!cancelled) {
          setApiFailed(true);
        }
      });

    return () => {
      cancelled = true;
      stopPolling();
      try {
        playerRef.current?.destroy();
      } catch {
        // Ignore cleanup errors
      }
      playerRef.current = null;
    };
  }, [videoId, containerId]);

  useEffect(() => {
    if (!seekRequest || !playerRef.current || !ready) {
      return;
    }
    try {
      playerRef.current.seekTo(seekRequest.time, true);
      playerRef.current.playVideo();
      setCurrentTime(seekRequest.time);
      setIsPlaying(true);
      onTimeUpdateRef.current(seekRequest.time, true, duration);
    } catch {
      // Ignore if player isn't ready
    }
  }, [seekRequest, ready, duration]);

  return (
    <div className="relative z-0 space-y-3">
      <div className="relative aspect-video w-full overflow-hidden rounded-xl border-2 border-[#1e292b] bg-[#0f2420] shadow-[3px_3px_0px_#aaf2dc]">
        {apiFailed ? (
          <iframe
            src={`https://www.youtube-nocookie.com/embed/${videoId}`}
            title={`${songTitle} YouTube video`}
            allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
            allowFullScreen
            className="h-full w-full"
          />
        ) : (
          <div
            ref={mountRef}
            aria-label={`${songTitle} YouTube player`}
            className="h-full w-full [&>iframe]:h-full [&>iframe]:w-full"
          />
        )}
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
        <div className="flex items-center gap-2">
          <span
            className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 font-semibold ${
              isPlaying
                ? "border-[#0d7a61] bg-[#aaf2dc] text-[#0f3d33]"
                : "border-[#9adcc7] bg-[#f5fdfb] text-[#35524c]"
            }`}
          >
            {isPlaying ? (
              <Radio className="h-3 w-3 animate-pulse" />
            ) : (
              <Play className="h-3 w-3" />
            )}
            <span>
              {apiFailed
                ? "Embed Ready"
                : !ready
                  ? "Loading Player..."
                  : isPlaying
                    ? "Playing"
                    : "Paused"}
            </span>
          </span>

          <span className="rounded-lg bg-[#effbf7] px-2.5 py-0.5 font-mono font-semibold text-[#0f3d33] ring-1 ring-[#9adcc7]">
            {formatTimestamp(currentTime)}
            {duration > 0 ? ` / ${formatTimestamp(duration)}` : ""}
          </span>
        </div>

        <a
          href={youtubeUrl}
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex items-center gap-1 font-semibold text-[#0d7a61] hover:underline"
        >
          <span>Open on YouTube</span>
          <ExternalLink className="h-3 w-3" />
        </a>
      </div>
    </div>
  );
}
