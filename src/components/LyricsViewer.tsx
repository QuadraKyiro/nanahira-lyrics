"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  BookOpen,
  Check,
  CheckCircle2,
  Clock,
  Columns2,
  Copy,
  ExternalLink,
  FileText,
  Languages,
  Layers,
  MessageSquareText,
  PlusCircle,
  RotateCcw,
  Save,
  ShieldCheck,
  Sparkles,
  Timer,
  UserCheck,
  Video,
  X,
} from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import {
  parseFootnotes,
  parseLyricLines,
  parseTranslationCredits,
  type Json,
  type TranslationRow,
} from "@/types/database";
import {
  formatTimestamp,
  getSafeExternalUrl,
  getYouTubeVideoId,
} from "@/lib/youtube";
import {
  YouTubeSyncPlayer,
  type SeekRequest,
} from "@/components/YouTubeSyncPlayer";

interface LyricsViewerProps {
  songSlug: string;
  songTitle: string;
  youtubeUrl: string | null;
  translations: TranslationRow[];
  isAdmin: boolean;
}

type ViewMode = "side-by-side" | "raw";
type TimingMap = Record<number, number>;

export function LyricsViewer({
  songSlug,
  songTitle,
  youtubeUrl,
  translations,
  isAdmin: initialIsAdmin,
}: LyricsViewerProps) {
  const router = useRouter();
  const [isAdmin, setIsAdmin] = useState(initialIsAdmin);

  const availableVersions = useMemo(() => {
    const seen = new Set<string>();
    const list: string[] = [];
    for (const t of translations) {
      const ver = t.song_version?.trim() || "Full";
      if (!seen.has(ver)) {
        seen.add(ver);
        list.push(ver);
      }
    }
    return list;
  }, [translations]);

  const [selectedVersion, setSelectedVersion] = useState<string>(
    availableVersions[0] ?? "Full"
  );

  const versionTranslations = useMemo(
    () =>
      translations.filter(
        (t) => (t.song_version?.trim() || "Full") === selectedVersion
      ),
    [translations, selectedVersion]
  );

  const [selectedTranslationId, setSelectedTranslationId] = useState<string>(
    versionTranslations[0]?.id ?? translations[0]?.id ?? ""
  );

  // Keep selectedTranslationId aligned when switching song versions
  useEffect(() => {
    if (
      versionTranslations.length > 0 &&
      !versionTranslations.some((t) => t.id === selectedTranslationId)
    ) {
      setSelectedTranslationId(versionTranslations[0].id);
      setOpenNoteLine(null);
    }
  }, [versionTranslations, selectedTranslationId]);

  const [showJp, setShowJp] = useState(true);
  const [showRomaji, setShowRomaji] = useState(true);
  const [showEn, setShowEn] = useState(true);
  const [viewMode, setViewMode] = useState<ViewMode>("side-by-side");
  const [openNoteLine, setOpenNoteLine] = useState<number | null>(null);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  // YouTube Video & Lyric Sync state
  const [currentTime, setCurrentTime] = useState(0);
  const [isPlaying, setIsPlaying] = useState(false);
  const [duration, setDuration] = useState(0);
  const [seekRequest, setSeekRequest] = useState<SeekRequest | null>(null);
  const [autoScroll, setAutoScroll] = useState(true);

  // Admin-only sync studio state
  const [syncMode, setSyncMode] = useState(false);
  const [customTimings, setCustomTimings] = useState<TimingMap>({});
  const [savedTimingsOverride, setSavedTimingsOverride] = useState<
    Record<string, TimingMap>
  >({});
  const [syncCursor, setSyncCursor] = useState(0);
  const [savingSync, setSavingSync] = useState(false);
  const [syncSaveStatus, setSyncSaveStatus] = useState<{
    type: "success" | "error";
    text: string;
  } | null>(null);

  const lineRefs = useRef<Record<number, HTMLDivElement | null>>({});

  useEffect(() => {
    const supabase = createClient();
    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((_event, session) => {
      const nextAdmin = session?.user?.app_metadata?.role === "admin";
      setIsAdmin(nextAdmin);
      if (!nextAdmin) {
        setSyncMode(false);
        setCustomTimings({});
      }
    });
    return () => subscription.unsubscribe();
  }, []);

  const activeTranslation = useMemo(
    () =>
      versionTranslations.find((t) => t.id === selectedTranslationId) ??
      versionTranslations[0] ??
      translations[0] ??
      null,
    [versionTranslations, selectedTranslationId, translations]
  );

  const activeYoutubeUrl = activeTranslation?.youtube_url || youtubeUrl;
  const videoId = getYouTubeVideoId(activeYoutubeUrl);

  const lines = useMemo(
    () => (activeTranslation ? parseLyricLines(activeTranslation.lines) : []),
    [activeTranslation]
  );

  const storageKey =
    isAdmin && activeTranslation
      ? `nanahira-sync:${songSlug}:${activeTranslation.id}`
      : null;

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
    setSyncSaveStatus(null);
  }, [storageKey]);

  function persistTimings(next: TimingMap) {
    setCustomTimings(next);
    setSyncSaveStatus(null);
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

  const effectiveTimings = useMemo(() => {
    const map: TimingMap = {};
    const savedOverride = activeTranslation
      ? savedTimingsOverride[activeTranslation.id]
      : undefined;

    for (const entry of lines) {
      if (isAdmin && typeof customTimings[entry.line] === "number") {
        map[entry.line] = customTimings[entry.line];
      } else if (
        savedOverride &&
        typeof savedOverride[entry.line] === "number"
      ) {
        map[entry.line] = savedOverride[entry.line];
      } else if (typeof entry.time === "number") {
        map[entry.line] = entry.time;
      }
    }
    return map;
  }, [lines, isAdmin, customTimings, activeTranslation, savedTimingsOverride]);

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
    if (!isAdmin || lines.length === 0) {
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
  }, [isAdmin, lines, syncCursor, currentTime, customTimings]);

  useEffect(() => {
    if (!isAdmin || !syncMode) {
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
  }, [isAdmin, syncMode, stampNextLine]);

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

  const rawBlocks = useMemo(() => {
    const jpText = lines.map((l) => l.jp || "—").join("\n");
    const romajiText = lines.map((l) => l.romaji || "—").join("\n");
    const enText = lines.map((l) => l.en || "—").join("\n");
    const allFootnotes = lines.flatMap((l) =>
      parseFootnotes(l.note).map((noteText) => ({
        line: l.line,
        noteText,
      }))
    );

    const sections: Array<{ label: string; text: string }> = [];
    if (showJp) {
      sections.push({ label: "Japanese (日本語)", text: jpText });
    }
    if (showRomaji) {
      sections.push({ label: "Romaji", text: romajiText });
    }
    if (showEn) {
      sections.push({ label: "English", text: enText });
    }

    const combinedText = sections
      .map((sec) => `[${sec.label}]\n${sec.text}`)
      .join("\n\n");

    return { jpText, romajiText, enText, allFootnotes, combinedText };
  }, [lines, showJp, showRomaji, showEn]);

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
    if (!isAdmin || lines.length === 0) {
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
    if (!isAdmin) {
      return;
    }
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

  async function handleCopyText(key: string, text: string) {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedKey(key);
      window.setTimeout(() => setCopiedKey(null), 1800);
    } catch {
      // Ignore clipboard failures
    }
  }

  async function handleSaveSyncToDatabase() {
    if (!isAdmin || !activeTranslation) {
      return;
    }

    setSavingSync(true);
    setSyncSaveStatus(null);
    try {
      const updatedLines = lines.map((entry) => {
        const timeValue = effectiveTimings[entry.line];
        return {
          line: entry.line,
          jp: entry.jp,
          romaji: entry.romaji,
          en: entry.en,
          ...(entry.note ? { note: entry.note } : {}),
          ...(typeof timeValue === "number" ? { time: timeValue } : {}),
        };
      });

      const supabase = createClient();
      const { error } = await supabase
        .from("translations")
        .update({ lines: updatedLines as unknown as NonNullable<Json> })
        .eq("id", activeTranslation.id);

      if (error) {
        setSyncSaveStatus({
          type: "error",
          text: `Failed to save sync: ${error.message}`,
        });
        return;
      }

      const savedSnapshot: TimingMap = { ...effectiveTimings };
      setSavedTimingsOverride((prev) => ({
        ...prev,
        [activeTranslation.id]: savedSnapshot,
      }));
      persistTimings({});
      setSyncSaveStatus({
        type: "success",
        text: `Saved ${timedEntries.length} synced line timestamps to Supabase!`,
      });
      router.refresh();
    } finally {
      setSavingSync(false);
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
      {/* Dedicated Linked YouTube Video Section */}
      {videoId && activeYoutubeUrl ? (
        <section
          id="video-player"
          aria-label="Linked YouTube video and lyric sync"
          className="mint-card overflow-hidden rounded-2xl"
        >
          <div className="bg-mint-stripe h-1.5 w-full" aria-hidden="true" />
          <div className="grid gap-6 p-5 lg:grid-cols-[1.15fr_0.85fr] lg:p-6">
            <YouTubeSyncPlayer
              videoId={videoId}
              youtubeUrl={activeYoutubeUrl}
              songTitle={`${songTitle} (${selectedVersion})`}
              seekRequest={seekRequest}
              onTimeUpdate={(t, playing, dur) => {
                setCurrentTime(t);
                setIsPlaying(playing);
                if (dur > 0) {
                  setDuration(dur);
                }
              }}
            />

            {/* Right Panel: Public Playback Info OR Admin Sync Studio */}
            <div className="flex flex-col justify-between gap-4 rounded-xl border border-[#bfeede] bg-[#f5fdfb] p-4">
              <div className="space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <div className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-[#0d7a61]">
                    <Video className="h-4 w-4" />
                    <span>Linked YouTube Video</span>
                  </div>
                  {timedEntries.length > 0 ? (
                    <span className="rounded-full bg-[#aaf2dc] px-2.5 py-0.5 font-mono text-[11px] font-bold text-[#0f3d33]">
                      {timedEntries.length}/{lines.length} synced
                    </span>
                  ) : null}
                </div>

                <p className="text-xs leading-relaxed text-[#35524c]">
                  {timedEntries.length > 0
                    ? "Lyrics highlight automatically while the video plays. Click any line's timestamp pill to jump straight to that moment."
                    : isAdmin
                      ? "No timestamps are saved on this version yet. Use Admin Sync Studio below to stamp timings and save them for all visitors."
                      : "Watch the linked video directly alongside the lyrics below."}
                </p>

                {timedEntries.length > 0 ? (
                  <label className="inline-flex cursor-pointer items-center gap-2 text-xs font-semibold text-[#1e292b] select-none">
                    <input
                      type="checkbox"
                      checked={autoScroll}
                      onChange={(e) => setAutoScroll(e.target.checked)}
                      className="h-4 w-4 rounded border-[#8fd7c1] accent-[#0d7a61]"
                    />
                    <span>Auto-scroll active line while playing</span>
                  </label>
                ) : null}
              </div>

              {isAdmin ? (
                <div className="space-y-3 border-t border-[#bfeede] pt-3">
                  <div className="flex items-center gap-1.5 text-[11px] font-extrabold uppercase tracking-wider text-[#0f3d33]">
                    <ShieldCheck className="h-3.5 w-3.5 text-[#0d7a61]" />
                    <span>Admin Sync Studio</span>
                  </div>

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
                      <span>
                        {syncMode ? "Exit Sync Mode" : "Live Sync Mode"}
                      </span>
                    </button>

                    <button
                      type="button"
                      onClick={handleEstimateTimings}
                      className="inline-flex items-center gap-1.5 rounded-xl border border-[#9adcc7] bg-white px-3 py-1.5 text-xs font-bold text-[#0f3d33] hover:bg-[#daf9ef]"
                    >
                      <Sparkles className="h-3.5 w-3.5" />
                      <span>Estimate Timings</span>
                    </button>
                  </div>

                  {syncMode ? (
                    <div className="space-y-2 rounded-xl border border-[#8fd7c1] bg-white p-3">
                      <div className="flex items-center justify-between text-xs">
                        <span className="font-bold text-[#0f3d33]">
                          Next: Line {lines[syncCursor]?.line ?? 1}
                        </span>
                        <span className="font-mono text-[#0d7a61]">
                          Space or Stamp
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

                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={handleSaveSyncToDatabase}
                      disabled={savingSync}
                      className="inline-flex items-center gap-1.5 rounded-xl border-2 border-[#1e292b] bg-[#aaf2dc] px-3.5 py-1.5 text-xs font-extrabold text-[#0f3d33] shadow-[2px_2px_0px_#1e292b] hover:bg-[#95ead0] disabled:opacity-50"
                    >
                      <Save className="h-3.5 w-3.5" />
                      <span>
                        {savingSync ? "Saving..." : "Save Sync to Database"}
                      </span>
                    </button>

                    {Object.keys(customTimings).length > 0 ? (
                      <button
                        type="button"
                        onClick={() => {
                          persistTimings({});
                          setSyncCursor(0);
                        }}
                        className="inline-flex items-center gap-1 rounded-lg border border-[#bfeede] bg-white px-2.5 py-1.5 text-[11px] font-semibold text-[#4b635e] hover:bg-[#daf9ef]"
                      >
                        <RotateCcw className="h-3 w-3" />
                        <span>Discard Draft</span>
                      </button>
                    ) : null}
                  </div>

                  {syncSaveStatus ? (
                    <p
                      className={`inline-flex items-center gap-1.5 text-xs font-bold ${
                        syncSaveStatus.type === "error"
                          ? "text-amber-800"
                          : "text-[#0d7a61]"
                      }`}
                    >
                      {syncSaveStatus.type === "success" ? (
                        <CheckCircle2 className="h-3.5 w-3.5 shrink-0" />
                      ) : null}
                      <span>{syncSaveStatus.text}</span>
                    </p>
                  ) : null}
                </div>
              ) : null}
            </div>
          </div>
        </section>
      ) : null}

      {/* Controls Toolbar */}
      <section className="space-y-5">
        <div className="mint-card flex flex-col gap-4 rounded-2xl p-4">
          <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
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
                  onClick={() => setViewMode("raw")}
                  aria-pressed={viewMode === "raw"}
                  className={`inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1 text-xs font-bold transition-colors ${
                    viewMode === "raw"
                      ? "bg-[#aaf2dc] text-[#0f3d33] shadow-xs"
                      : "text-[#4b635e] hover:text-[#0f3d33]"
                  }`}
                >
                  <FileText className="h-3.5 w-3.5" />
                  <span>Raw</span>
                </button>
              </div>
            </div>

            {/* Translation Selector Dropdown */}
            <div className="flex flex-wrap items-center gap-2.5">
              <label
                htmlFor="translation-select"
                className="text-xs font-bold uppercase tracking-wider text-[#0d7a61]"
              >
                Translation ({versionTranslations.length})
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
                {versionTranslations.map((translation) => (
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

          {/* Song Version Switcher */}
          <div className="flex flex-wrap items-center gap-2 border-t border-[#e3f8f1] pt-3">
            <span className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-[#0d7a61]">
              <Layers className="h-3.5 w-3.5" />
              Version
            </span>
            {availableVersions.map((ver) => {
              const isSelected = ver === selectedVersion;
              return (
                <button
                  key={ver}
                  type="button"
                  aria-pressed={isSelected}
                  onClick={() => {
                    setSelectedVersion(ver);
                    setOpenNoteLine(null);
                  }}
                  className={`rounded-full border px-3 py-1 text-xs font-bold transition-all ${
                    isSelected
                      ? "border-[#1e292b] bg-[#aaf2dc] text-[#0f3d33] shadow-[2px_2px_0px_#1e292b]"
                      : "border-[#c8cdfa] bg-[#eef0ff] text-[#373b78] hover:bg-[#dfe3ff]"
                  }`}
                >
                  {ver}
                </button>
              );
            })}
          </div>
        </div>

        {/* Prominent Translation Credits & Source Banner */}
        {activeTranslation ? (() => {
          const structuredCredits = parseTranslationCredits(
            activeTranslation.credits
          );
          const safeTranslatorUrl = getSafeExternalUrl(
            activeTranslation.translator_url
          );
          const safeSourceUrl = getSafeExternalUrl(
            activeTranslation.source_url
          );
          const translatorLabel =
            activeTranslation.translator_name?.trim() || "Community Contributor";

          const creditSourceLinks = structuredCredits
            .map((credit) => {
              const safeUrl = getSafeExternalUrl(credit.source_url);
              return safeUrl
                ? { label: `${credit.role} Source`, url: safeUrl }
                : null;
            })
            .filter(
              (entry): entry is { label: string; url: string } => entry !== null
            );

          return (
            <div
              aria-label="Translation Credits"
              className="mint-card flex flex-col justify-between gap-3 rounded-2xl bg-[#effbf7]/90 px-5 py-3.5 sm:flex-row sm:items-center"
            >
              <div className="flex flex-wrap items-center gap-2.5 text-xs">
                <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg border border-[#8fd7c1] bg-[#aaf2dc] text-[#0f3d33]">
                  <UserCheck className="h-4 w-4" />
                </span>
                <span className="font-bold uppercase tracking-wider text-[#0d7a61]">
                  Translation Credits:
                </span>
                {structuredCredits.length > 0 ? (
                  structuredCredits.map((credit) => {
                    const safeCreditUrl = getSafeExternalUrl(credit.url);
                    const chipContent = (
                      <>
                        <span className="text-[11px] font-bold uppercase tracking-wide text-[#0d7a61]">
                          {credit.role}:
                        </span>
                        <span>{credit.name}</span>
                      </>
                    );

                    return safeCreditUrl ? (
                      <a
                        key={`${credit.role}-${credit.name}`}
                        href={safeCreditUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1.5 rounded-lg border border-[#1e292b]/20 bg-white px-2.5 py-1 text-sm font-extrabold text-[#0f3d33] shadow-[2px_2px_0px_#aaf2dc] hover:bg-[#aaf2dc]"
                      >
                        {chipContent}
                        <ExternalLink className="h-3.5 w-3.5 text-[#0d7a61]" />
                      </a>
                    ) : (
                      <span
                        key={`${credit.role}-${credit.name}`}
                        className="inline-flex items-center gap-1.5 rounded-lg border border-[#bfeede] bg-white px-2.5 py-1 text-sm font-extrabold text-[#1e292b]"
                      >
                        {chipContent}
                      </span>
                    );
                  })
                ) : safeTranslatorUrl ? (
                  <a
                    href={safeTranslatorUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1 rounded-lg border border-[#1e292b]/20 bg-white px-2.5 py-1 text-sm font-extrabold text-[#0f3d33] shadow-[2px_2px_0px_#aaf2dc] hover:bg-[#aaf2dc]"
                  >
                    <span>{translatorLabel}</span>
                    <ExternalLink className="h-3.5 w-3.5 text-[#0d7a61]" />
                  </a>
                ) : (
                  <span className="rounded-lg border border-[#bfeede] bg-white px-2.5 py-1 text-sm font-extrabold text-[#1e292b]">
                    {translatorLabel}
                  </span>
                )}
                <span className="rounded-md bg-[#eef0ff] px-2 py-0.5 font-mono text-[11px] font-bold text-[#373b78] ring-1 ring-[#c8cdfa]">
                  {activeTranslation.song_version || "Full"} ·{" "}
                  {activeTranslation.version_label}
                </span>
              </div>

              <div className="flex flex-wrap items-center gap-2 text-xs">
                {creditSourceLinks.length > 0 ? (
                  creditSourceLinks.map((item) => (
                    <a
                      key={`${item.label}-${item.url}`}
                      href={item.url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 rounded-lg border border-[#9adcc7] bg-white px-2.5 py-1 font-bold text-[#0f3d33] hover:bg-[#aaf2dc]"
                    >
                      <BookOpen className="h-3.5 w-3.5 text-[#0d7a61]" />
                      <span>{item.label}</span>
                      <ExternalLink className="h-3 w-3" />
                    </a>
                  ))
                ) : safeSourceUrl ? (
                  <a
                    href={safeSourceUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1 rounded-lg border border-[#9adcc7] bg-white px-2.5 py-1 font-bold text-[#0f3d33] hover:bg-[#aaf2dc]"
                  >
                    <BookOpen className="h-3.5 w-3.5 text-[#0d7a61]" />
                    <span>Source</span>
                    <ExternalLink className="h-3 w-3" />
                  </a>
                ) : null}
                <Link
                  href="/credits"
                  className="font-bold text-[#0d7a61] hover:underline"
                >
                  All Credits →
                </Link>
              </div>
            </div>
          );
        })() : null}

        {/* Side-by-side View */}
        {viewMode === "side-by-side" ? (
          <>
            {lines.length > 0 ? (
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
                        ) : isAdmin && syncMode && videoId ? (
                          <button
                            type="button"
                            onClick={() => {
                              const rounded = Math.round(currentTime * 10) / 10;
                              persistTimings({
                                ...customTimings,
                                [entry.line]: rounded,
                              });
                              setSyncCursor(
                                Math.min(index + 1, lines.length - 1)
                              );
                            }}
                            className="rounded-md border border-dashed border-[#0d7a61] px-1.5 py-0.5 font-mono text-[10px] font-semibold text-[#0d7a61] hover:bg-[#aaf2dc]"
                          >
                            +stamp
                          </button>
                        ) : null}
                      </div>

                      {/* Script Content */}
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

                      {/* Footnote Popover Trigger */}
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
                                      {noteCount === 1
                                        ? "Footnote"
                                        : "Footnotes"}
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
          </>
        ) : (
          /* Raw Plain-Text View */
          <div className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2 px-1">
              <p className="text-xs font-bold text-[#4b635e]">
                Plain-text copyable blocks ({selectedVersion} ·{" "}
                {lines.length} lines)
              </p>
              <button
                type="button"
                onClick={() => handleCopyText("all", rawBlocks.combinedText)}
                className="inline-flex items-center gap-1.5 rounded-xl border border-[#9adcc7] bg-white px-3 py-1.5 text-xs font-bold text-[#0f3d33] hover:bg-[#aaf2dc]"
              >
                {copiedKey === "all" ? (
                  <Check className="h-3.5 w-3.5 text-[#0d7a61]" />
                ) : (
                  <Copy className="h-3.5 w-3.5" />
                )}
                <span>
                  {copiedKey === "all" ? "Copied All!" : "Copy All Enabled"}
                </span>
              </button>
            </div>

            <div className={`grid gap-4 ${sideBySideGridClass}`}>
              {showJp ? (
                <div className="mint-card flex flex-col rounded-2xl p-5">
                  <div className="mb-3 flex items-center justify-between border-b border-[#e3f8f1] pb-2">
                    <span className="font-jp text-xs font-extrabold uppercase tracking-wider text-[#0d7a61]">
                      日本語 (Original)
                    </span>
                    <button
                      type="button"
                      onClick={() => handleCopyText("jp", rawBlocks.jpText)}
                      className="inline-flex items-center gap-1 rounded-lg border border-[#bfeede] bg-[#f5fdfb] px-2 py-1 text-[11px] font-bold text-[#0f3d33] hover:bg-[#aaf2dc]"
                    >
                      {copiedKey === "jp" ? (
                        <Check className="h-3 w-3 text-[#0d7a61]" />
                      ) : (
                        <Copy className="h-3 w-3" />
                      )}
                      <span>{copiedKey === "jp" ? "Copied" : "Copy"}</span>
                    </button>
                  </div>
                  <pre className="font-jp overflow-x-auto whitespace-pre-wrap text-sm text-[#1e292b]">
                    {rawBlocks.jpText}
                  </pre>
                </div>
              ) : null}

              {showRomaji ? (
                <div className="mint-card flex flex-col rounded-2xl p-5">
                  <div className="mb-3 flex items-center justify-between border-b border-[#e3f8f1] pb-2">
                    <span className="text-xs font-extrabold uppercase tracking-wider text-[#0d7a61]">
                      Romaji
                    </span>
                    <button
                      type="button"
                      onClick={() =>
                        handleCopyText("romaji", rawBlocks.romajiText)
                      }
                      className="inline-flex items-center gap-1 rounded-lg border border-[#bfeede] bg-[#f5fdfb] px-2 py-1 text-[11px] font-bold text-[#0f3d33] hover:bg-[#aaf2dc]"
                    >
                      {copiedKey === "romaji" ? (
                        <Check className="h-3 w-3 text-[#0d7a61]" />
                      ) : (
                        <Copy className="h-3 w-3" />
                      )}
                      <span>{copiedKey === "romaji" ? "Copied" : "Copy"}</span>
                    </button>
                  </div>
                  <pre className="font-romaji overflow-x-auto whitespace-pre-wrap text-sm text-[#0f3d33]">
                    {rawBlocks.romajiText}
                  </pre>
                </div>
              ) : null}

              {showEn ? (
                <div className="mint-card flex flex-col rounded-2xl p-5">
                  <div className="mb-3 flex items-center justify-between border-b border-[#e3f8f1] pb-2">
                    <span className="text-xs font-extrabold uppercase tracking-wider text-[#0d7a61]">
                      English
                    </span>
                    <button
                      type="button"
                      onClick={() => handleCopyText("en", rawBlocks.enText)}
                      className="inline-flex items-center gap-1 rounded-lg border border-[#bfeede] bg-[#f5fdfb] px-2 py-1 text-[11px] font-bold text-[#0f3d33] hover:bg-[#aaf2dc]"
                    >
                      {copiedKey === "en" ? (
                        <Check className="h-3 w-3 text-[#0d7a61]" />
                      ) : (
                        <Copy className="h-3 w-3" />
                      )}
                      <span>{copiedKey === "en" ? "Copied" : "Copy"}</span>
                    </button>
                  </div>
                  <pre className="font-en overflow-x-auto whitespace-pre-wrap text-sm text-[#2d403d]">
                    {rawBlocks.enText}
                  </pre>
                </div>
              ) : null}
            </div>

            {rawBlocks.allFootnotes.length > 0 ? (
              <div className="mint-card rounded-2xl p-5">
                <h3 className="mb-3 text-xs font-extrabold uppercase tracking-wider text-[#0d7a61]">
                  Translator Footnotes ({rawBlocks.allFootnotes.length})
                </h3>
                <ul className="space-y-1.5 text-sm text-[#1e292b]">
                  {rawBlocks.allFootnotes.map((fn, idx) => (
                    <li key={idx} className="flex gap-2">
                      <span className="shrink-0 font-mono text-xs font-bold text-[#0d7a61]">
                        Line {fn.line}:
                      </span>
                      <span>{fn.noteText}</span>
                    </li>
                  ))}
                </ul>
              </div>
            ) : null}
          </div>
        )}
      </section>
    </div>
  );
}
