"use client";

import Link from "next/link";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  Check,
  Clock,
  Columns2,
  Copy,
  Languages,
  MessageSquareText,
  PlusCircle,
  RotateCcw,
  Rows3,
  Sparkles,
  Timer,
  Video,
  X,
} from "lucide-react";
import {
  parseFootnotes,
  parseLyricLines,
  type TranslationRow,
} from "@/types/database";
import { formatTimestamp, getYouTubeVideoId } from "@/lib/youtube";
import {
  YouTubeSyncPlayer,
  type SeekRequest,
} from "@/components/YouTubeSyncPlayer";

interface LyricsViewerProps {
  songSlug: string;
  songTitle: string;
  youtubeUrl: string | null;
  translations: TranslationRow[];
}

type ViewMode = "stacked" | "side-by-side";
type TimingMap = Record<number, number>;

export function LyricsViewer({
  songSlug,
  songTitle,
  youtubeUrl,
  translations,
}: LyricsViewerProps) {
  const [selectedTranslationId, setSelectedTranslationId] = useState<string>(
    translations[0]?.id ?? ""
  );
  const [showJp, setShowJp] = useState(true);
  const [showRomaji, setShowRomaji] = useState(true);
  const [showEn, setShowEn] = useState(true);
  const [viewMode, setViewMode] = useState<ViewMode>("side-by-side");
  const [openNoteLine, setOpenNoteLine] = useState<number | null>(null);

  // YouTube Video & Lyric Sync state
  const videoId = getYouTubeVideoId(youtubeUrl);
  const [currentTime, setCurrentTime] = useState(0);
  const [isPlaying, setIsPlaying] = useState(false);
  const [duration, setDuration] = useState(0);
  const [seekRequest, setSeekRequest] = useState<SeekRequest | null>(null);
  const [autoScroll, setAutoScroll] = useState(true);
  const [syncMode, setSyncMode] = useState(false);
  const [customTimings, setCustomTimings] = useState<TimingMap>({});
  const [syncCursor, setSyncCursor] = useState(0);
  const [copiedSyncJson, setCopiedSyncJson] = useState(false);

  const lineRefs = useRef<Record<number, HTMLDivElement | null>>({});

  const activeTranslation = useMemo(
    () =>
      translations.find((t) => t.id === selectedTranslationId) ??
      translations[0] ??
      null,
    [translations, selectedTranslationId]
  );

  const lines = useMemo(
    () => (activeTranslation ? parseLyricLines(activeTranslation.lines) : []),
    [activeTranslation]
  );

  const storageKey = activeTranslation
    ? `nanahira-sync:${songSlug}:${activeTranslation.id}`
    : null;

  // Load saved local timings for the active translation
  useEffect(() => {
    if (!storageKey || typeof window === "undefined") {
      setCustomTimings({});
      setSyncCursor(0);
      return;
    }
    try {
      const saved = window.localStorage.getItem(storageKey);
      if (saved) {
        const parsed = JSON.parse(saved) as Record<string, number>;
        const cleaned: TimingMap = {};
        for (const [k, v] of Object.entries(parsed)) {
          const lineNum = Number(k);
          if (Number.isInteger(lineNum) && typeof v === "number" && v >= 0) {
            cleaned[lineNum] = v;
          }
        }
        setCustomTimings(cleaned);
      } else {
        setCustomTimings({});
      }
    } catch {
      setCustomTimings({});
    }
    setSyncCursor(0);
  }, [storageKey]);

  function persistTimings(next: TimingMap) {
    setCustomTimings(next);
    if (storageKey && typeof window !== "undefined") {
      try {
        if (Object.keys(next).length === 0) {
          window.localStorage.removeItem(storageKey);
        } else {
          window.localStorage.setItem(storageKey, JSON.stringify(next));
        }
      } catch {
        // Ignore storage quota errors
      }
    }
  }

  // Merge DB `time` with local sync overrides
  const effectiveTimings = useMemo(() => {
    const map: TimingMap = {};
    for (const entry of lines) {
      if (typeof customTimings[entry.line] === "number") {
        map[entry.line] = customTimings[entry.line];
      } else if (typeof entry.time === "number") {
        map[entry.line] = entry.time;
      }
    }
    return map;
  }, [lines, customTimings]);

  const timedEntries = useMemo(
    () =>
      lines
        .filter((entry) => typeof effectiveTimings[entry.line] === "number")
        .map((entry) => ({
          line: entry.line,
          time: effectiveTimings[entry.line],
        }))
        .sort((a, b) => a.time - b.time),
    [lines, effectiveTimings]
  );

  // Determine the currently active synced lyric line
  const activeSyncedLine = useMemo(() => {
    if (timedEntries.length === 0) {
      return null;
    }
    if (!isPlaying && currentTime === 0) {
      return null;
    }
    let matched: number | null = null;
    for (const item of timedEntries) {
      if (currentTime >= item.time) {
        matched = item.line;
      } else {
        break;
      }
    }
    return matched;
  }, [timedEntries, currentTime, isPlaying]);

  // Auto-scroll active lyric line into view during playback
  useEffect(() => {
    if (!autoScroll || !isPlaying || activeSyncedLine === null) {
      return;
    }
    const el = lineRefs.current[activeSyncedLine];
    if (el) {
      el.scrollIntoView({ behavior: "smooth", block: "center" });
    }
  }, [activeSyncedLine, autoScroll, isPlaying]);

  const stampNextLine = useCallback(() => {
    if (lines.length === 0) {
      return;
    }
    const target = lines[Math.min(syncCursor, lines.length - 1)];
    if (!target) {
      return;
    }
    const rounded = Math.round(currentTime * 10) / 10;
    const next = { ...customTimings, [target.line]: rounded };
    persistTimings(next);
    setSyncCursor((prev) => Math.min(prev + 1, lines.length - 1));
  }, [lines, syncCursor, currentTime, customTimings]);

  // Keyboard shortcut (Space) when Sync Mode is active
  useEffect(() => {
    if (!syncMode) {
      return;
    }
    function handleKeyDown(e: KeyboardEvent) {
      const target = e.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === "INPUT" ||
          target.tagName === "TEXTAREA" ||
          target.tagName === "SELECT")
      ) {
        return;
      }
      if (e.code === "Space") {
        e.preventDefault();
        stampNextLine();
      }
    }
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [syncMode, stampNextLine]);

  // Close footnote popover on Escape or outside click
  useEffect(() => {
    if (openNoteLine === null) {
      return;
    }

    function handleKeyDown(e: KeyboardEvent) {
      if (e.key === "Escape") {
        setOpenNoteLine(null);
      }
    }

    function handleMouseDown(e: MouseEvent) {
      const target = e.target as HTMLElement | null;
      if (target && !target.closest("[data-footnote-container='true']")) {
        setOpenNoteLine(null);
      }
    }

    document.addEventListener("keydown", handleKeyDown);
    document.addEventListener("mousedown", handleMouseDown);
    return () => {
      document.removeEventListener("keydown", handleKeyDown);
      document.removeEventListener("mousedown", handleMouseDown);
    };
  }, [openNoteLine]);

  const enabledCount = Number(showJp) + Number(showRomaji) + Number(showEn);

  function toggleScript(
    current: boolean,
    setter: (next: boolean) => void
  ): void {
    if (current && enabledCount <= 1) {
      return;
    }
    setter(!current);
  }

  function handleSeekToLine(time: number) {
    setSeekRequest((prev) => ({
      time,
      seq: (prev?.seq ?? 0) + 1,
    }));
  }

  function handleEstimateTimings() {
    if (lines.length === 0) {
      return;
    }
    const span = duration > 20 ? duration - 6 : lines.length * 4.5;
    const step = span / lines.length;
    const next: TimingMap = {};
    lines.forEach((entry, idx) => {
      next[entry.line] = Math.round((4 + idx * step) * 10) / 10;
    });
    persistTimings(next);
    setSyncCursor(0);
  }

  function handleUndoLastStamp() {
    const prevIdx = Math.max(0, syncCursor - 1);
    const target = lines[prevIdx];
    if (!target) {
      return;
    }
    const next = { ...customTimings };
    delete next[target.line];
    persistTimings(next);
    setSyncCursor(prevIdx);
  }

  async function handleCopySyncedJson() {
    const payload = lines.map((entry) => ({
      ...entry,
      ...(typeof effectiveTimings[entry.line] === "number"
        ? { time: effectiveTimings[entry.line] }
        : {}),
    }));
    try {
      await navigator.clipboard.writeText(JSON.stringify(payload, null, 2));
      setCopiedSyncJson(true);
      window.setTimeout(() => setCopiedSyncJson(false), 2000);
    } catch {
      // Ignore clipboard failures
    }
  }

  if (translations.length === 0) {
    return (
      <section className="mint-card rounded-2xl border-dashed p-10 text-center">
        <p className="text-base font-bold text-[#1e292b]">
          No approved translations yet
        </p>
        <p className="mt-1 text-sm text-[#4b635e]">
          Be the first to contribute Japanese, Romaji, and English lyrics for
          this track.
        </p>
        <Link
          href={`/submit?song=${encodeURIComponent(songSlug)}`}
          className="mt-5 inline-flex items-center gap-2 rounded-xl border-2 border-[#1e292b] bg-[#aaf2dc] px-4 py-2.5 text-sm font-bold text-[#0f3d33] shadow-[3px_3px_0px_#1e292b] hover:bg-[#95ead0]"
        >
          <PlusCircle className="h-4 w-4" />
          <span>Add Translation</span>
        </Link>
      </section>
    );
  }

  const sideBySideGridClass =
    enabledCount === 3
      ? "md:grid-cols-3"
      : enabledCount === 2
        ? "md:grid-cols-2"
        : "md:grid-cols-1";

  return (
    <div className="space-y-6">
      {/* Dedicated Linked YouTube Video & Lyric Sync Section */}
      {videoId && youtubeUrl ? (
        <section
          id="video-player"
          aria-label="Linked YouTube video and lyric sync"
          className="mint-card overflow-hidden rounded-2xl"
        >
          <div className="bg-mint-stripe h-1.5 w-full" aria-hidden="true" />
          <div className="grid gap-6 p-5 lg:grid-cols-[1.15fr_0.85fr] lg:p-6">
            <YouTubeSyncPlayer
              videoId={videoId}
              youtubeUrl={youtubeUrl}
              songTitle={songTitle}
              seekRequest={seekRequest}
              onTimeUpdate={(t, playing, dur) => {
                setCurrentTime(t);
                setIsPlaying(playing);
                if (dur > 0) {
                  setDuration(dur);
                }
              }}
            />

            {/* Lyric Sync Control Panel */}
            <div className="flex flex-col justify-between gap-4 rounded-xl border border-[#bfeede] bg-[#f5fdfb] p-4">
              <div className="space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <div className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-[#0d7a61]">
                    <Video className="h-4 w-4" />
                    <span>Linked YouTube &amp; Lyric Sync</span>
                  </div>
                  <span className="rounded-full bg-[#aaf2dc] px-2.5 py-0.5 font-mono text-[11px] font-bold text-[#0f3d33]">
                    {timedEntries.length}/{lines.length} synced
                  </span>
                </div>

                <p className="text-xs leading-relaxed text-[#35524c]">
                  {timedEntries.length > 0
                    ? "Lyrics highlight automatically while the video plays. Click any line's timestamp pill to jump straight to that moment."
                    : "No timestamps are saved for this track yet. Turn on Sync Mode to tap along as the video plays, or estimate starter timings."}
                </p>

                <label className="inline-flex cursor-pointer items-center gap-2 text-xs font-semibold text-[#1e292b] select-none">
                  <input
                    type="checkbox"
                    checked={autoScroll}
                    onChange={(e) => setAutoScroll(e.target.checked)}
                    className="h-4 w-4 rounded border-[#8fd7c1] accent-[#0d7a61]"
                  />
                  <span>Auto-scroll active line while playing</span>
                </label>
              </div>

              <div className="space-y-2.5 border-t border-[#bfeede] pt-3">
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setSyncMode((prev) => !prev)}
                    aria-pressed={syncMode}
                    className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs font-bold transition-all ${
                      syncMode
                        ? "border-[#1e292b] bg-[#aaf2dc] text-[#0f3d33] shadow-[2px_2px_0px_#1e292b]"
                        : "border-[#9adcc7] bg-white text-[#0f3d33] hover:bg-[#daf9ef]"
                    }`}
                  >
                    <Timer className="h-3.5 w-3.5" />
                    <span>{syncMode ? "Exit Sync Mode" : "Live Sync Mode"}</span>
                  </button>

                  {timedEntries.length === 0 ? (
                    <button
                      type="button"
                      onClick={handleEstimateTimings}
                      className="inline-flex items-center gap-1.5 rounded-xl border border-[#9adcc7] bg-white px-3 py-1.5 text-xs font-bold text-[#0f3d33] hover:bg-[#daf9ef]"
                    >
                      <Sparkles className="h-3.5 w-3.5" />
                      <span>Estimate Timings</span>
                    </button>
                  ) : null}
                </div>

                {syncMode ? (
                  <div className="space-y-2 rounded-xl border border-[#8fd7c1] bg-white p-3">
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-bold text-[#0f3d33]">
                        Next: Line {lines[syncCursor]?.line ?? 1}
                      </span>
                      <span className="font-mono text-[#0d7a61]">
                        Press Space or click Stamp
                      </span>
                    </div>
                    <p className="font-jp truncate text-xs text-[#35524c]">
                      {lines[syncCursor]?.jp || lines[syncCursor]?.en}
                    </p>
                    <div className="flex flex-wrap items-center gap-2 pt-1">
                      <button
                        type="button"
                        onClick={stampNextLine}
                        className="rounded-lg border border-[#1e292b] bg-[#aaf2dc] px-3 py-1 text-xs font-bold text-[#0f3d33] shadow-[2px_2px_0px_#1e292b] active:translate-y-0.5"
                      >
                        Stamp Line {lines[syncCursor]?.line ?? 1} (
                        {formatTimestamp(currentTime)})
                      </button>
                      <button
                        type="button"
                        onClick={handleUndoLastStamp}
                        className="rounded-lg border border-[#bfeede] bg-[#f5fdfb] px-2.5 py-1 text-xs font-semibold text-[#35524c] hover:bg-[#daf9ef]"
                      >
                        Undo
                      </button>
                    </div>
                  </div>
                ) : null}

                {Object.keys(customTimings).length > 0 ? (
                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={handleCopySyncedJson}
                      className="inline-flex items-center gap-1 rounded-lg border border-[#9adcc7] bg-white px-2.5 py-1 text-[11px] font-bold text-[#0f3d33] hover:bg-[#daf9ef]"
                    >
                      {copiedSyncJson ? (
                        <Check className="h-3 w-3 text-[#0d7a61]" />
                      ) : (
                        <Copy className="h-3 w-3" />
                      )}
                      <span>
                        {copiedSyncJson ? "Copied JSON!" : "Copy Timed JSON"}
                      </span>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        persistTimings({});
                        setSyncCursor(0);
                      }}
                      className="inline-flex items-center gap-1 rounded-lg border border-[#bfeede] bg-white px-2.5 py-1 text-[11px] font-semibold text-[#4b635e] hover:bg-[#daf9ef]"
                    >
                      <RotateCcw className="h-3 w-3" />
                      <span>Clear Local Timings</span>
                    </button>
                  </div>
                ) : null}
              </div>
            </div>
          </div>
        </section>
      ) : null}

      {/* Controls Toolbar */}
      <section className="space-y-5">
        <div className="mint-card flex flex-col gap-4 rounded-2xl p-4 lg:flex-row lg:items-center lg:justify-between">
          {/* Script Toggles & Layout Mode */}
          <div className="flex flex-wrap items-center gap-2">
            <span className="mr-1 inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-[#0d7a61]">
              <Languages className="h-3.5 w-3.5" />
              Scripts
            </span>

            <button
              type="button"
              aria-pressed={showJp}
              onClick={() => toggleScript(showJp, setShowJp)}
              className={`rounded-xl px-3 py-1.5 text-xs font-bold transition-all ${
                showJp
                  ? "border border-[#1e292b]/20 bg-[#aaf2dc] text-[#0f3d33] shadow-[2px_2px_0px_#1e292b]"
                  : "border border-[#bfeede] bg-[#f5fdfb] text-[#4b635e] hover:bg-[#daf9ef]"
              }`}
            >
              <span className="font-jp">日本語</span>
            </button>

            <button
              type="button"
              aria-pressed={showRomaji}
              onClick={() => toggleScript(showRomaji, setShowRomaji)}
              className={`rounded-xl px-3 py-1.5 text-xs font-bold transition-all ${
                showRomaji
                  ? "border border-[#1e292b]/20 bg-[#aaf2dc] text-[#0f3d33] shadow-[2px_2px_0px_#1e292b]"
                  : "border border-[#bfeede] bg-[#f5fdfb] text-[#4b635e] hover:bg-[#daf9ef]"
              }`}
            >
              Romaji
            </button>

            <button
              type="button"
              aria-pressed={showEn}
              onClick={() => toggleScript(showEn, setShowEn)}
              className={`rounded-xl px-3 py-1.5 text-xs font-bold transition-all ${
                showEn
                  ? "border border-[#1e292b]/20 bg-[#aaf2dc] text-[#0f3d33] shadow-[2px_2px_0px_#1e292b]"
                  : "border border-[#bfeede] bg-[#f5fdfb] text-[#4b635e] hover:bg-[#daf9ef]"
              }`}
            >
              English
            </button>

            <div className="mx-1 hidden h-5 w-px bg-[#bfeede] sm:block" />

            <div
              role="group"
              aria-label="Lyrics layout view"
              className="inline-flex rounded-xl border border-[#9adcc7] bg-[#effbf7] p-0.5"
            >
              <button
                type="button"
                onClick={() => setViewMode("side-by-side")}
                aria-pressed={viewMode === "side-by-side"}
                className={`inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1 text-xs font-bold transition-colors ${
                  viewMode === "side-by-side"
                    ? "bg-[#aaf2dc] text-[#0f3d33] shadow-xs"
                    : "text-[#4b635e] hover:text-[#0f3d33]"
                }`}
              >
                <Columns2 className="h-3.5 w-3.5" />
                <span>Side-by-side</span>
              </button>
              <button
                type="button"
                onClick={() => setViewMode("stacked")}
                aria-pressed={viewMode === "stacked"}
                className={`inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1 text-xs font-bold transition-colors ${
                  viewMode === "stacked"
                    ? "bg-[#aaf2dc] text-[#0f3d33] shadow-xs"
                    : "text-[#4b635e] hover:text-[#0f3d33]"
                }`}
              >
                <Rows3 className="h-3.5 w-3.5" />
                <span>Stacked</span>
              </button>
            </div>
          </div>

          {/* Translation Selector Dropdown */}
          <div className="flex flex-wrap items-center gap-2.5">
            <label
              htmlFor="translation-select"
              className="text-xs font-bold uppercase tracking-wider text-[#0d7a61]"
            >
              Translation ({translations.length})
            </label>
            <select
              id="translation-select"
              value={activeTranslation?.id ?? ""}
              onChange={(e) => {
                setSelectedTranslationId(e.target.value);
                setOpenNoteLine(null);
              }}
              className="min-w-[230px] rounded-xl border border-[#9adcc7] bg-[#f5fdfb] px-3 py-1.5 text-sm font-semibold text-[#1e292b] focus:border-[#0d7a61] focus:bg-white focus:ring-2 focus:ring-[#aaf2dc] focus:outline-none"
            >
              {translations.map((translation) => (
                <option key={translation.id} value={translation.id}>
                  {translation.version_label}
                  {translation.translator_name
                    ? ` — ${translation.translator_name}`
                    : ""}
                </option>
              ))}
            </select>
          </div>
        </div>

        {/* Side-by-side Column Header */}
        {viewMode === "side-by-side" && lines.length > 0 ? (
          <div className="hidden rounded-xl border border-[#9adcc7] bg-[#dff9f0] px-5 py-2.5 text-xs font-bold uppercase tracking-wider text-[#0f3d33] md:grid md:grid-cols-[4rem_1fr_auto] md:items-center md:gap-4">
            <span>Line</span>
            <div className={`grid gap-6 ${sideBySideGridClass}`}>
              {showJp ? <span className="font-jp">日本語</span> : null}
              {showRomaji ? <span>Romaji</span> : null}
              {showEn ? <span>English</span> : null}
            </div>
            <span className="w-16 text-right">Notes</span>
          </div>
        ) : null}

        {/* Lyrics Lines */}
        <div className="mint-card divide-y divide-[#e3f8f1] overflow-visible rounded-2xl">
          {lines.length === 0 ? (
            <div className="p-8 text-center text-sm text-[#4b635e]">
              This translation has no lyric lines recorded yet.
            </div>
          ) : (
            lines.map((entry, index) => {
              const footnotes = parseFootnotes(entry.note);
              const noteCount = footnotes.length;
              const isOpen = openNoteLine === entry.line;
              const lineTime = effectiveTimings[entry.line];
              const hasTime = typeof lineTime === "number";
              const isCurrentSynced = activeSyncedLine === entry.line;

              return (
                <div
                  key={`${activeTranslation?.id}-${entry.line}-${index}`}
                  ref={(el) => {
                    lineRefs.current[entry.line] = el;
                  }}
                  className={`group relative grid grid-cols-[3.5rem_1fr_auto] items-start gap-3 px-4 py-4 transition-colors sm:grid-cols-[4rem_1fr_auto] sm:gap-4 sm:px-6 sm:py-5 ${
                    isCurrentSynced
                      ? "bg-[#aaf2dc]/45 ring-2 ring-[#0d7a61] ring-inset"
                      : "hover:bg-[#f5fdfb]"
                  }`}
                >
                  {/* Line Number + Optional Sync Timestamp */}
                  <div className="flex flex-col items-start gap-1.5 pt-1 select-none">
                    <span className="font-mono text-xs font-bold text-[#4b635e]">
                      {String(entry.line).padStart(2, "0")}
                    </span>

                    {isCurrentSynced ? (
                      <span className="rounded bg-[#0f3d33] px-1.5 py-0.5 font-mono text-[9px] font-bold tracking-wider text-[#aaf2dc]">
                        NOW
                      </span>
                    ) : null}

                    {hasTime && videoId ? (
                      <button
                        type="button"
                        onClick={() => handleSeekToLine(lineTime)}
                        title={`Jump video to ${formatTimestamp(lineTime)}`}
                        className="inline-flex items-center gap-1 rounded-md border border-[#9adcc7] bg-[#effbf7] px-1.5 py-0.5 font-mono text-[10px] font-bold text-[#0d7a61] hover:bg-[#aaf2dc] hover:text-[#0f3d33]"
                      >
                        <Clock className="h-2.5 w-2.5" />
                        <span>{formatTimestamp(lineTime)}</span>
                      </button>
                    ) : syncMode && videoId ? (
                      <button
                        type="button"
                        onClick={() => {
                          const rounded = Math.round(currentTime * 10) / 10;
                          persistTimings({
                            ...customTimings,
                            [entry.line]: rounded,
                          });
                          setSyncCursor(Math.min(index + 1, lines.length - 1));
                        }}
                        className="rounded-md border border-dashed border-[#0d7a61] px-1.5 py-0.5 font-mono text-[10px] font-semibold text-[#0d7a61] hover:bg-[#aaf2dc]"
                      >
                        +stamp
                      </button>
                    ) : null}
                  </div>

                  {/* Script Content */}
                  {viewMode === "stacked" ? (
                    <div className="min-w-0 space-y-1.5">
                      {showJp ? (
                        <p className="font-jp text-lg font-medium text-[#1e292b] sm:text-xl">
                          {entry.jp || (
                            <span className="text-sm text-[#74938c] italic">
                              —
                            </span>
                          )}
                        </p>
                      ) : null}
                      {showRomaji ? (
                        <p className="font-romaji text-sm font-semibold text-[#0d7a61] sm:text-[15px]">
                          {entry.romaji || (
                            <span className="text-[#74938c] italic">—</span>
                          )}
                        </p>
                      ) : null}
                      {showEn ? (
                        <p className="font-en text-sm text-[#2d403d] sm:text-base">
                          {entry.en || (
                            <span className="text-[#74938c] italic">—</span>
                          )}
                        </p>
                      ) : null}
                    </div>
                  ) : (
                    <div
                      className={`grid min-w-0 grid-cols-1 gap-3 md:gap-6 ${sideBySideGridClass}`}
                    >
                      {showJp ? (
                        <p className="font-jp text-base font-medium text-[#1e292b] sm:text-lg">
                          {entry.jp || (
                            <span className="text-sm text-[#74938c] italic">
                              —
                            </span>
                          )}
                        </p>
                      ) : null}
                      {showRomaji ? (
                        <p className="font-romaji text-sm font-semibold text-[#0d7a61] sm:text-[15px]">
                          {entry.romaji || (
                            <span className="text-[#74938c] italic">—</span>
                          )}
                        </p>
                      ) : null}
                      {showEn ? (
                        <p className="font-en text-sm text-[#2d403d] sm:text-[15px]">
                          {entry.en || (
                            <span className="text-[#74938c] italic">—</span>
                          )}
                        </p>
                      ) : null}
                    </div>
                  )}

                  {/* Footnote Popover Trigger (displays footnote COUNT on this line) */}
                  <div
                    data-footnote-container="true"
                    className="relative flex w-16 justify-end pt-0.5"
                  >
                    {noteCount > 0 ? (
                      <>
                        <button
                          type="button"
                          onClick={() =>
                            setOpenNoteLine(isOpen ? null : entry.line)
                          }
                          aria-expanded={isOpen}
                          aria-label={`${noteCount} ${noteCount === 1 ? "footnote" : "footnotes"} on line ${entry.line}`}
                          className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-1 text-xs font-bold transition-all focus:outline-none focus-visible:ring-2 focus-visible:ring-[#0d7a61] ${
                            isOpen
                              ? "border-[#1e292b] bg-[#aaf2dc] text-[#0f3d33] shadow-[2px_2px_0px_#1e292b]"
                              : "border-[#9adcc7] bg-[#effbf7] text-[#0f3d33] hover:bg-[#aaf2dc]"
                          }`}
                        >
                          <MessageSquareText className="h-3 w-3" />
                          <span>{noteCount}</span>
                        </button>

                        {isOpen ? (
                          <div
                            role="dialog"
                            aria-label={`${noteCount} ${noteCount === 1 ? "footnote" : "footnotes"} for line ${entry.line}`}
                            className="absolute top-9 right-0 z-30 w-72 rounded-2xl border-2 border-[#1e292b] bg-white p-4 text-left shadow-[4px_4px_0px_#aaf2dc] sm:w-84"
                          >
                            <div className="flex items-center justify-between gap-2 border-b border-[#dff9f0] pb-2">
                              <div className="flex items-center gap-2">
                                <span className="text-xs font-bold uppercase tracking-wider text-[#0d7a61]">
                                  {noteCount}{" "}
                                  {noteCount === 1 ? "Footnote" : "Footnotes"}
                                </span>
                                <span className="font-mono text-[11px] text-[#5e7872]">
                                  Line {entry.line}
                                </span>
                              </div>
                              <button
                                type="button"
                                onClick={() => setOpenNoteLine(null)}
                                aria-label="Close footnote"
                                className="rounded-md p-1 text-[#4b635e] hover:bg-[#daf9ef] hover:text-[#0f3d33]"
                              >
                                <X className="h-3.5 w-3.5" />
                              </button>
                            </div>
                            <ul className="mt-2.5 space-y-2 text-sm leading-relaxed text-[#1e292b]">
                              {footnotes.map((footnoteText, fnIdx) => (
                                <li
                                  key={fnIdx}
                                  className="rounded-lg bg-[#f5fdfb] px-2.5 py-1.5 ring-1 ring-[#dff9f0]"
                                >
                                  {footnoteText}
                                </li>
                              ))}
                            </ul>
                          </div>
                        ) : null}
                      </>
                    ) : null}
                  </div>
                </div>
              );
            })
          )}
        </div>
      </section>
    </div>
  );
}
