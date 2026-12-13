"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useMemo, useState } from "react";
import {
  AlertTriangle,
  Check,
  CheckCircle2,
  Edit3,
  ExternalLink,
  Plus,
  Save,
  Search,
  ShieldCheck,
  Split,
  Trash2,
  X,
  XCircle,
} from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { toSlug } from "@/lib/slugify";
import { getSongBannerUrl } from "@/lib/youtube";
import {
  RHYTHM_GAME_PRESETS,
  SONG_VERSION_PRESETS,
  parseGamesInput,
  parseLyricLines,
  type AlbumRow,
  type Json,
  type SongRow,
  type TranslationRow,
} from "@/types/database";

interface AdminDashboardProps {
  initialSongs: SongRow[];
  initialTranslations: TranslationRow[];
  initialAlbums: AlbumRow[];
  initialSongId?: string;
  adminEmail: string;
}

type AdminTab = "pending" | "all" | "add" | "rejected";
type StatusFilter = "ALL" | "approved" | "pending" | "rejected";

interface SongDraft {
  title_jp: string;
  title_en: string;
  title_romaji: string;
  slug: string;
  producer: string;
  circle: string;
  release_year: string;
  youtube_url: string;
  banner_url: string;
  album_id: string;
  gamesInput: string;
  status: string;
}

interface EditableLyricLine {
  id: string;
  jp: string;
  romaji: string;
  en: string;
  note: string;
  time: string;
}

interface TranslationDraft {
  translator_name: string;
  translator_url: string;
  source_url: string;
  version_label: string;
  song_version: string;
  youtube_url: string;
  status: string;
  lines: EditableLyricLine[];
}

function StatusBadge({ status }: { status: string }) {
  if (status === "approved") {
    return (
      <span className="rounded-full bg-[#aaf2dc] px-2.5 py-0.5 font-mono text-[10px] font-bold uppercase tracking-wider text-[#0f3d33]">
        approved
      </span>
    );
  }
  if (status === "rejected") {
    return (
      <span className="rounded-full bg-rose-100 px-2.5 py-0.5 font-mono text-[10px] font-bold uppercase tracking-wider text-rose-800">
        rejected
      </span>
    );
  }
  return (
    <span className="rounded-full bg-[#fffbe6] px-2.5 py-0.5 font-mono text-[10px] font-bold uppercase tracking-wider text-[#5e5018] ring-1 ring-[#eadb96]">
      pending
    </span>
  );
}

export function AdminDashboard({
  initialSongs,
  initialTranslations,
  initialAlbums,
  initialSongId,
  adminEmail,
}: AdminDashboardProps) {
  const router = useRouter();
  const [songs, setSongs] = useState<SongRow[]>(initialSongs);
  const [translations, setTranslations] =
    useState<TranslationRow[]>(initialTranslations);

  const pendingSongsCount = useMemo(
    () => songs.filter((s) => s.status === "pending").length,
    [songs]
  );
  const pendingTranslationsCount = useMemo(
    () => translations.filter((t) => t.status === "pending").length,
    [translations]
  );
  const totalPendingCount = pendingSongsCount + pendingTranslationsCount;

  const [activeTab, setActiveTab] = useState<AdminTab>(
    initialSongId
      ? "all"
      : totalPendingCount > 0
        ? "pending"
        : "all"
  );
  const [searchQuery, setSearchQuery] = useState("");
  const [statusFilter, setStatusFilter] = useState<StatusFilter>("ALL");

  const [busyKey, setBusyKey] = useState<string | null>(null);
  const [banner, setBanner] = useState<{
    type: "success" | "error";
    text: string;
  } | null>(null);

  // Confirm delete state
  const [confirmDeleteSongId, setConfirmDeleteSongId] = useState<string | null>(
    null
  );
  const [confirmDeleteTranslationId, setConfirmDeleteTranslationId] = useState<
    string | null
  >(null);

  // Editing song metadata state
  const [editingSongId, setEditingSongId] = useState<string | null>(
    initialSongId ?? null
  );
  const [songDraft, setSongDraft] = useState<SongDraft | null>(() => {
    if (!initialSongId) {
      return null;
    }
    const found = initialSongs.find((s) => s.id === initialSongId);
    if (!found) {
      return null;
    }
    return {
      title_jp: found.title_jp,
      title_en: found.title_en ?? "",
      title_romaji: found.title_romaji ?? "",
      slug: found.slug,
      producer: found.producer ?? "",
      circle: found.circle ?? "",
      release_year: found.release_year ? String(found.release_year) : "",
      youtube_url: found.youtube_url ?? "",
      banner_url: found.banner_url ?? "",
      album_id: found.album_id ?? "",
      gamesInput: (found.games ?? []).join(", "),
      status: found.status,
    };
  });

  // Editing translation lyrics state
  const [editingTranslationId, setEditingTranslationId] = useState<
    string | null
  >(null);
  const [translationDraft, setTranslationDraft] =
    useState<TranslationDraft | null>(null);

  // Admin Quick Add (+ Publish directly as approved) state
  const [qaMode, setQaMode] = useState<"new-song" | "existing-song">(
    "new-song"
  );
  const [qaExistingSongId, setQaExistingSongId] = useState<string>(
    initialSongs[0]?.id ?? ""
  );
  const [qaTitleJp, setQaTitleJp] = useState("");
  const [qaTitleEn, setQaTitleEn] = useState("");
  const [qaTitleRomaji, setQaTitleRomaji] = useState("");
  const [qaSlug, setQaSlug] = useState("");
  const [qaProducer, setQaProducer] = useState("");
  const [qaCircle, setQaCircle] = useState("");
  const [qaReleaseYear, setQaReleaseYear] = useState("");
  const [qaYoutubeUrl, setQaYoutubeUrl] = useState("");
  const [qaBannerUrl, setQaBannerUrl] = useState("");
  const [qaAlbumId, setQaAlbumId] = useState("");
  const [qaGamesInput, setQaGamesInput] = useState("");
  const [qaSongVersion, setQaSongVersion] = useState("Full");
  const [qaVersionLabel, setQaVersionLabel] = useState("Standard");
  const [qaTranslatorName, setQaTranslatorName] = useState("");
  const [qaTranslatorUrl, setQaTranslatorUrl] = useState("");
  const [qaSourceUrl, setQaSourceUrl] = useState("");
  const [qaVersionYoutubeUrl, setQaVersionYoutubeUrl] = useState("");
  const [qaBulkJp, setQaBulkJp] = useState("");
  const [qaBulkRomaji, setQaBulkRomaji] = useState("");
  const [qaBulkEn, setQaBulkEn] = useState("");
  const [qaSkipBlank, setQaSkipBlank] = useState(true);

  const translationsBySong = useMemo(() => {
    const map = new Map<string, TranslationRow[]>();
    for (const t of translations) {
      const list = map.get(t.song_id) ?? [];
      list.push(t);
      map.set(t.song_id, list);
    }
    return map;
  }, [translations]);

  const albumById = useMemo(() => {
    const map = new Map<string, AlbumRow>();
    for (const a of initialAlbums) {
      map.set(a.id, a);
    }
    return map;
  }, [initialAlbums]);

  const songById = useMemo(() => {
    const map = new Map<string, SongRow>();
    for (const s of songs) {
      map.set(s.id, s);
    }
    return map;
  }, [songs]);

  const pendingSongs = useMemo(
    () => songs.filter((s) => s.status === "pending"),
    [songs]
  );
  const pendingTranslations = useMemo(
    () => translations.filter((t) => t.status === "pending"),
    [translations]
  );

  const rejectedSongs = useMemo(
    () => songs.filter((s) => s.status === "rejected"),
    [songs]
  );
  const rejectedTranslations = useMemo(
    () => translations.filter((t) => t.status === "rejected"),
    [translations]
  );

  const filteredSongs = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return songs.filter((song) => {
      if (statusFilter !== "ALL" && song.status !== statusFilter) {
        return false;
      }
      if (!q) {
        return true;
      }
      return [
        song.title_jp,
        song.title_en ?? "",
        song.title_romaji ?? "",
        song.slug,
        song.producer ?? "",
        song.circle ?? "",
      ].some((v) => v.toLowerCase().includes(q));
    });
  }, [songs, searchQuery, statusFilter]);

  function startEditSong(song: SongRow) {
    setEditingSongId(song.id);
    setSongDraft({
      title_jp: song.title_jp,
      title_en: song.title_en ?? "",
      title_romaji: song.title_romaji ?? "",
      slug: song.slug,
      producer: song.producer ?? "",
      circle: song.circle ?? "",
      release_year: song.release_year ? String(song.release_year) : "",
      youtube_url: song.youtube_url ?? "",
      banner_url: song.banner_url ?? "",
      album_id: song.album_id ?? "",
      gamesInput: (song.games ?? []).join(", "),
      status: song.status,
    });
  }

  function startEditTranslation(t: TranslationRow) {
    const parsed = parseLyricLines(t.lines);
    setEditingTranslationId(t.id);
    setTranslationDraft({
      translator_name: t.translator_name ?? "",
      translator_url: t.translator_url ?? "",
      source_url: t.source_url ?? "",
      version_label: t.version_label,
      song_version: t.song_version || "Full",
      youtube_url: t.youtube_url ?? "",
      status: t.status,
      lines: parsed.map((line) => ({
        id: crypto.randomUUID(),
        jp: line.jp,
        romaji: line.romaji,
        en: line.en,
        note: line.note ?? "",
        time: typeof line.time === "number" ? String(line.time) : "",
      })),
    });
  }

  async function updateSongStatus(
    songId: string,
    nextStatus: "approved" | "rejected" | "pending",
    alsoApproveTranslations = false
  ) {
    setBusyKey(`song-status-${songId}`);
    setBanner(null);
    try {
      const supabase = createClient();
      const { error } = await supabase
        .from("songs")
        .update({ status: nextStatus })
        .eq("id", songId);

      if (error) {
        setBanner({ type: "error", text: `Song update failed: ${error.message}` });
        return;
      }

      setSongs((prev) =>
        prev.map((s) => (s.id === songId ? { ...s, status: nextStatus } : s))
      );

      if (alsoApproveTranslations && nextStatus === "approved") {
        const { error: transErr } = await supabase
          .from("translations")
          .update({ status: "approved" })
          .eq("song_id", songId)
          .eq("status", "pending");
        if (transErr) {
          setBanner({
            type: "error",
            text: `Song approved, but translation update failed: ${transErr.message}`,
          });
          return;
        }
        setTranslations((prev) =>
          prev.map((t) =>
            t.song_id === songId && t.status === "pending"
              ? { ...t, status: "approved" }
              : t
          )
        );
      }

      setBanner({
        type: "success",
        text: alsoApproveTranslations
          ? `Song and its pending translations set to "${nextStatus}".`
          : `Song status updated to "${nextStatus}".`,
      });
      router.refresh();
    } finally {
      setBusyKey(null);
    }
  }

  async function updateTranslationStatus(
    translationId: string,
    nextStatus: "approved" | "rejected" | "pending"
  ) {
    setBusyKey(`trans-status-${translationId}`);
    setBanner(null);
    try {
      const supabase = createClient();
      const { error } = await supabase
        .from("translations")
        .update({ status: nextStatus })
        .eq("id", translationId);

      if (error) {
        setBanner({
          type: "error",
          text: `Translation update failed: ${error.message}`,
        });
        return;
      }

      setTranslations((prev) =>
        prev.map((t) =>
          t.id === translationId ? { ...t, status: nextStatus } : t
        )
      );
      setBanner({
        type: "success",
        text: `Translation status updated to "${nextStatus}".`,
      });
      router.refresh();
    } finally {
      setBusyKey(null);
    }
  }

  async function saveSongEdit(songId: string) {
    if (!songDraft) {
      return;
    }
    if (!songDraft.title_jp.trim() || !songDraft.slug.trim()) {
      setBanner({
        type: "error",
        text: "Japanese title and slug are required.",
      });
      return;
    }

    let parsedYear: number | null = null;
    if (songDraft.release_year.trim()) {
      const n = Number(songDraft.release_year.trim());
      if (!Number.isInteger(n) || n < 1990 || n > 2100) {
        setBanner({
          type: "error",
          text: "Release year must be an integer between 1990 and 2100.",
        });
        return;
      }
      parsedYear = n;
    }

    setBusyKey(`save-song-${songId}`);
    setBanner(null);
    try {
      const supabase = createClient();
      const updates = {
        title_jp: songDraft.title_jp.trim(),
        title_en: songDraft.title_en.trim() || null,
        title_romaji: songDraft.title_romaji.trim() || null,
        slug: toSlug(songDraft.slug) || songDraft.slug.trim(),
        producer: songDraft.producer.trim() || null,
        circle: songDraft.circle.trim() || null,
        release_year: parsedYear,
        youtube_url: songDraft.youtube_url.trim() || null,
        banner_url: songDraft.banner_url.trim() || null,
        album_id: songDraft.album_id || null,
        games: parseGamesInput(songDraft.gamesInput),
        status: songDraft.status,
      };

      const { error } = await supabase
        .from("songs")
        .update(updates)
        .eq("id", songId);

      if (error) {
        setBanner({
          type: "error",
          text: `Failed to save song changes: ${error.message}`,
        });
        return;
      }

      setSongs((prev) =>
        prev.map((s) => (s.id === songId ? { ...s, ...updates } : s))
      );
      setEditingSongId(null);
      setSongDraft(null);
      setBanner({ type: "success", text: "Song metadata updated." });
      router.refresh();
    } finally {
      setBusyKey(null);
    }
  }

  async function saveTranslationEdit(translationId: string) {
    if (!translationDraft) {
      return;
    }

    const formattedLines = translationDraft.lines
      .filter(
        (l) =>
          l.jp.trim() || l.romaji.trim() || l.en.trim() || l.note.trim()
      )
      .map((l, idx) => {
        const parsedTime = l.time.trim() ? Number(l.time.trim()) : NaN;
        const hasValidTime = Number.isFinite(parsedTime) && parsedTime >= 0;
        return {
          line: idx + 1,
          jp: l.jp.trim(),
          romaji: l.romaji.trim(),
          en: l.en.trim(),
          ...(l.note.trim() ? { note: l.note.trim() } : {}),
          ...(hasValidTime ? { time: parsedTime } : {}),
        };
      });

    setBusyKey(`save-trans-${translationId}`);
    setBanner(null);
    try {
      const supabase = createClient();
      const updates = {
        translator_name: translationDraft.translator_name.trim() || null,
        translator_url: translationDraft.translator_url.trim() || null,
        source_url: translationDraft.source_url.trim() || null,
        version_label: translationDraft.version_label.trim() || "Standard",
        song_version: translationDraft.song_version.trim() || "Full",
        youtube_url: translationDraft.youtube_url.trim() || null,
        status: translationDraft.status,
        lines: formattedLines as unknown as NonNullable<Json>,
      };

      const { error } = await supabase
        .from("translations")
        .update(updates)
        .eq("id", translationId);

      if (error) {
        setBanner({
          type: "error",
          text: `Failed to save lyrics changes: ${error.message}`,
        });
        return;
      }

      setTranslations((prev) =>
        prev.map((t) =>
          t.id === translationId ? { ...t, ...updates } : t
        )
      );
      setEditingTranslationId(null);
      setTranslationDraft(null);
      setBanner({
        type: "success",
        text: `Lyrics updated (${formattedLines.length} lines saved).`,
      });
      router.refresh();
    } finally {
      setBusyKey(null);
    }
  }

  async function deleteEntireSong(songId: string) {
    setBusyKey(`delete-song-${songId}`);
    setBanner(null);
    try {
      const supabase = createClient();
      const { error } = await supabase.from("songs").delete().eq("id", songId);

      if (error) {
        setBanner({
          type: "error",
          text: `Failed to delete song: ${error.message}`,
        });
        return;
      }

      setSongs((prev) => prev.filter((s) => s.id !== songId));
      setTranslations((prev) => prev.filter((t) => t.song_id !== songId));
      setConfirmDeleteSongId(null);
      if (editingSongId === songId) {
        setEditingSongId(null);
        setSongDraft(null);
      }
      setBanner({
        type: "success",
        text: "Song and all linked translations were permanently deleted.",
      });
      router.refresh();
    } finally {
      setBusyKey(null);
    }
  }

  async function deleteTranslation(translationId: string) {
    setBusyKey(`delete-trans-${translationId}`);
    setBanner(null);
    try {
      const supabase = createClient();
      const { error } = await supabase
        .from("translations")
        .delete()
        .eq("id", translationId);

      if (error) {
        setBanner({
          type: "error",
          text: `Failed to delete translation: ${error.message}`,
        });
        return;
      }

      setTranslations((prev) => prev.filter((t) => t.id !== translationId));
      setConfirmDeleteTranslationId(null);
      if (editingTranslationId === translationId) {
        setEditingTranslationId(null);
        setTranslationDraft(null);
      }
      setBanner({
        type: "success",
        text: "Translation permanently deleted.",
      });
      router.refresh();
    } finally {
      setBusyKey(null);
    }
  }

  const qaPreviewLines = useMemo(() => {
    const splitBlock = (text: string) => {
      const raw = text.split(/\r?\n/);
      if (!qaSkipBlank) {
        while (raw.length > 0 && raw[raw.length - 1].trim() === "") {
          raw.pop();
        }
        return raw;
      }
      return raw.map((l) => l.trim()).filter((l) => l.length > 0);
    };

    const jpArr = splitBlock(qaBulkJp);
    const romArr = splitBlock(qaBulkRomaji);
    const enArr = splitBlock(qaBulkEn);
    const count = Math.max(jpArr.length, romArr.length, enArr.length);

    return Array.from({ length: count }, (_, idx) => ({
      line: idx + 1,
      jp: jpArr[idx] ?? "",
      romaji: romArr[idx] ?? "",
      en: enArr[idx] ?? "",
    }));
  }, [qaBulkJp, qaBulkRomaji, qaBulkEn, qaSkipBlank]);

  async function handleQuickPublish() {
    setBanner(null);
    if (qaPreviewLines.length === 0) {
      setBanner({
        type: "error",
        text: "Paste at least one line of lyrics in Quick Add before publishing.",
      });
      return;
    }

    let targetSongId = qaExistingSongId;
    if (qaMode === "new-song") {
      if (!qaTitleJp.trim()) {
        setBanner({ type: "error", text: "Japanese title is required." });
        return;
      }
      const finalSlug =
        toSlug(qaSlug.trim() || qaTitleEn.trim() || qaTitleRomaji.trim()) ||
        `song-${Date.now()}`;

      let parsedYear: number | null = null;
      if (qaReleaseYear.trim()) {
        const y = Number(qaReleaseYear.trim());
        if (!Number.isInteger(y) || y < 1990 || y > 2100) {
          setBanner({
            type: "error",
            text: "Release year must be between 1990 and 2100.",
          });
          return;
        }
        parsedYear = y;
      }

      setBusyKey("quick-add");
      try {
        const supabase = createClient();
        const { data: insertedSong, error: songErr } = await supabase
          .from("songs")
          .insert({
            slug: finalSlug,
            title_jp: qaTitleJp.trim(),
            title_en: qaTitleEn.trim() || null,
            title_romaji: qaTitleRomaji.trim() || null,
            producer: qaProducer.trim() || null,
            circle: qaCircle.trim() || null,
            release_year: parsedYear,
            youtube_url: qaYoutubeUrl.trim() || null,
            banner_url: qaBannerUrl.trim() || null,
            album_id: qaAlbumId || null,
            games: parseGamesInput(qaGamesInput),
            status: "approved",
          })
          .select("*")
          .single();

        if (songErr || !insertedSong) {
          setBanner({
            type: "error",
            text: `Failed to publish song: ${songErr?.message ?? "Unknown error"}`,
          });
          return;
        }

        targetSongId = insertedSong.id;
        setSongs((prev) => [insertedSong, ...prev]);
      } finally {
        setBusyKey(null);
      }
    }

    if (!targetSongId) {
      setBanner({ type: "error", text: "Please select an existing song." });
      return;
    }

    setBusyKey("quick-add");
    try {
      const supabase = createClient();
      const { data: insertedTrans, error: transErr } = await supabase
        .from("translations")
        .insert({
          song_id: targetSongId,
          translator_name: qaTranslatorName.trim() || null,
          translator_url: qaTranslatorUrl.trim() || null,
          source_url: qaSourceUrl.trim() || null,
          version_label: qaVersionLabel.trim() || "Standard",
          song_version: qaSongVersion.trim() || "Full",
          youtube_url:
            qaMode === "existing-song"
              ? qaVersionYoutubeUrl.trim() || null
              : null,
          lines: qaPreviewLines as unknown as NonNullable<Json>,
          status: "approved",
        })
        .select("*")
        .single();

      if (transErr || !insertedTrans) {
        setBanner({
          type: "error",
          text: `Failed to publish lyrics: ${transErr?.message ?? "Unknown error"}`,
        });
        return;
      }

      setTranslations((prev) => [insertedTrans, ...prev]);
      setQaTitleJp("");
      setQaTitleEn("");
      setQaTitleRomaji("");
      setQaSlug("");
      setQaProducer("");
      setQaCircle("");
      setQaReleaseYear("");
      setQaYoutubeUrl("");
      setQaBannerUrl("");
      setQaAlbumId("");
      setQaGamesInput("");
      setQaSongVersion("Full");
      setQaVersionLabel("Standard");
      setQaTranslatorName("");
      setQaTranslatorUrl("");
      setQaSourceUrl("");
      setQaVersionYoutubeUrl("");
      setQaBulkJp("");
      setQaBulkRomaji("");
      setQaBulkEn("");
      setBanner({
        type: "success",
        text: `Published "${insertedTrans.song_version} · ${insertedTrans.version_label}" (${qaPreviewLines.length} lines) directly as approved!`,
      });
      router.refresh();
    } finally {
      setBusyKey(null);
    }
  }

  function renderTranslationEditor(t: TranslationRow) {
    if (editingTranslationId !== t.id || !translationDraft) {
      return null;
    }

    return (
      <div className="mt-4 space-y-4 rounded-xl border-2 border-[#0d7a61] bg-[#f5fdfb] p-4">
        <div className="flex items-center justify-between gap-2">
          <h4 className="text-sm font-extrabold text-[#0f3d33]">
            Editing Lyrics ({translationDraft.lines.length} lines)
          </h4>
          <button
            type="button"
            onClick={() => {
              setEditingTranslationId(null);
              setTranslationDraft(null);
            }}
            className="rounded-lg p-1 text-[#4b635e] hover:bg-[#daf9ef] hover:text-[#0f3d33]"
            aria-label="Close lyrics editor"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <div>
            <label className="mb-1 block text-[11px] font-bold uppercase text-[#4b635e]">
              Song Version
            </label>
            <input
              type="text"
              list="admin-song-version-presets"
              value={translationDraft.song_version}
              onChange={(e) =>
                setTranslationDraft({
                  ...translationDraft,
                  song_version: e.target.value,
                })
              }
              placeholder="Full / Game / Long"
              className="w-full rounded-lg border border-[#9adcc7] bg-white px-3 py-1.5 text-sm font-semibold"
            />
            <datalist id="admin-song-version-presets">
              {SONG_VERSION_PRESETS.map((preset) => (
                <option key={preset} value={preset} />
              ))}
            </datalist>
          </div>
          <div>
            <label className="mb-1 block text-[11px] font-bold uppercase text-[#4b635e]">
              Version Label
            </label>
            <input
              type="text"
              value={translationDraft.version_label}
              onChange={(e) =>
                setTranslationDraft({
                  ...translationDraft,
                  version_label: e.target.value,
                })
              }
              className="w-full rounded-lg border border-[#9adcc7] bg-white px-3 py-1.5 text-sm"
            />
          </div>
          <div>
            <label className="mb-1 block text-[11px] font-bold uppercase text-[#4b635e]">
              Translator Name
            </label>
            <input
              type="text"
              value={translationDraft.translator_name}
              onChange={(e) =>
                setTranslationDraft({
                  ...translationDraft,
                  translator_name: e.target.value,
                })
              }
              className="w-full rounded-lg border border-[#9adcc7] bg-white px-3 py-1.5 text-sm"
            />
          </div>
          <div>
            <label className="mb-1 block text-[11px] font-bold uppercase text-[#4b635e]">
              Status
            </label>
            <select
              value={translationDraft.status}
              onChange={(e) =>
                setTranslationDraft({
                  ...translationDraft,
                  status: e.target.value,
                })
              }
              className="w-full rounded-lg border border-[#9adcc7] bg-white px-3 py-1.5 text-sm font-semibold"
            >
              <option value="approved">approved</option>
              <option value="pending">pending</option>
              <option value="rejected">rejected</option>
            </select>
          </div>
          <div className="sm:col-span-2 lg:col-span-2">
            <label className="mb-1 block text-[11px] font-bold uppercase text-[#4b635e]">
              Translator Profile URL (optional)
            </label>
            <input
              type="url"
              value={translationDraft.translator_url}
              onChange={(e) =>
                setTranslationDraft({
                  ...translationDraft,
                  translator_url: e.target.value,
                })
              }
              placeholder="https://lyricstranslate.com/en/translator/..."
              className="w-full rounded-lg border border-[#9adcc7] bg-white px-3 py-1.5 text-sm"
            />
          </div>
          <div className="sm:col-span-2 lg:col-span-2">
            <label className="mb-1 block text-[11px] font-bold uppercase text-[#4b635e]">
              Source / Reference URL (optional)
            </label>
            <input
              type="url"
              value={translationDraft.source_url}
              onChange={(e) =>
                setTranslationDraft({
                  ...translationDraft,
                  source_url: e.target.value,
                })
              }
              placeholder="https://remywiki.com/..."
              className="w-full rounded-lg border border-[#9adcc7] bg-white px-3 py-1.5 text-sm"
            />
          </div>
          <div className="sm:col-span-2 lg:col-span-4">
            <label className="mb-1 block text-[11px] font-bold uppercase text-[#4b635e]">
              Version-Specific YouTube URL (optional — overrides song default)
            </label>
            <input
              type="url"
              value={translationDraft.youtube_url}
              onChange={(e) =>
                setTranslationDraft({
                  ...translationDraft,
                  youtube_url: e.target.value,
                })
              }
              placeholder="https://youtu.be/..."
              className="w-full rounded-lg border border-[#9adcc7] bg-white px-3 py-1.5 text-sm"
            />
          </div>
        </div>

        <div className="max-h-[480px] space-y-3 overflow-y-auto pr-1">
          {translationDraft.lines.map((line, idx) => (
            <div
              key={line.id}
              className="rounded-xl border border-[#bfeede] bg-white p-3"
            >
              <div className="mb-2 flex items-center justify-between">
                <span className="font-mono text-xs font-bold text-[#0d7a61]">
                  LINE {String(idx + 1).padStart(2, "0")}
                </span>
                <button
                  type="button"
                  onClick={() =>
                    setTranslationDraft({
                      ...translationDraft,
                      lines: translationDraft.lines.filter(
                        (item) => item.id !== line.id
                      ),
                    })
                  }
                  className="inline-flex items-center gap-1 rounded px-2 py-0.5 text-xs font-bold text-rose-700 hover:bg-rose-50"
                >
                  <Trash2 className="h-3 w-3" />
                  <span>Remove</span>
                </button>
              </div>

              <div className="grid gap-2.5 md:grid-cols-2">
                <input
                  type="text"
                  value={line.jp}
                  onChange={(e) =>
                    setTranslationDraft({
                      ...translationDraft,
                      lines: translationDraft.lines.map((item) =>
                        item.id === line.id
                          ? { ...item, jp: e.target.value }
                          : item
                      ),
                    })
                  }
                  placeholder="Japanese"
                  className="font-jp rounded-lg border border-[#bfeede] px-2.5 py-1.5 text-sm"
                />
                <input
                  type="text"
                  value={line.romaji}
                  onChange={(e) =>
                    setTranslationDraft({
                      ...translationDraft,
                      lines: translationDraft.lines.map((item) =>
                        item.id === line.id
                          ? { ...item, romaji: e.target.value }
                          : item
                      ),
                    })
                  }
                  placeholder="Romaji"
                  className="font-romaji rounded-lg border border-[#bfeede] px-2.5 py-1.5 text-sm"
                />
                <input
                  type="text"
                  value={line.en}
                  onChange={(e) =>
                    setTranslationDraft({
                      ...translationDraft,
                      lines: translationDraft.lines.map((item) =>
                        item.id === line.id
                          ? { ...item, en: e.target.value }
                          : item
                      ),
                    })
                  }
                  placeholder="English"
                  className="rounded-lg border border-[#bfeede] px-2.5 py-1.5 text-sm"
                />
                <div className="grid grid-cols-[1fr_6.5rem] gap-2">
                  <textarea
                    rows={1}
                    value={line.note}
                    onChange={(e) =>
                      setTranslationDraft({
                        ...translationDraft,
                        lines: translationDraft.lines.map((item) =>
                          item.id === line.id
                            ? { ...item, note: e.target.value }
                            : item
                        ),
                      })
                    }
                    placeholder="Footnotes (1 per line)"
                    className="rounded-lg border border-[#bfeede] px-2.5 py-1.5 text-xs"
                  />
                  <input
                    type="number"
                    min={0}
                    step="0.1"
                    value={line.time}
                    onChange={(e) =>
                      setTranslationDraft({
                        ...translationDraft,
                        lines: translationDraft.lines.map((item) =>
                          item.id === line.id
                            ? { ...item, time: e.target.value }
                            : item
                        ),
                      })
                    }
                    placeholder="Sec"
                    className="rounded-lg border border-[#bfeede] px-2 py-1.5 font-mono text-xs"
                  />
                </div>
              </div>
            </div>
          ))}
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[#bfeede] pt-3">
          <button
            type="button"
            onClick={() =>
              setTranslationDraft({
                ...translationDraft,
                lines: [
                  ...translationDraft.lines,
                  {
                    id: crypto.randomUUID(),
                    jp: "",
                    romaji: "",
                    en: "",
                    note: "",
                    time: "",
                  },
                ],
              })
            }
            className="inline-flex items-center gap-1 rounded-lg border border-[#9adcc7] bg-white px-3 py-1.5 text-xs font-bold text-[#0f3d33] hover:bg-[#daf9ef]"
          >
            <Plus className="h-3.5 w-3.5" />
            <span>Add Line</span>
          </button>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => {
                setEditingTranslationId(null);
                setTranslationDraft(null);
              }}
              className="rounded-lg border border-[#bfeede] bg-white px-3 py-1.5 text-xs font-bold text-[#4b635e] hover:bg-[#daf9ef]"
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={() => saveTranslationEdit(t.id)}
              disabled={busyKey === `save-trans-${t.id}`}
              className="inline-flex items-center gap-1.5 rounded-xl border-2 border-[#1e292b] bg-[#aaf2dc] px-4 py-1.5 text-xs font-extrabold text-[#0f3d33] shadow-[2px_2px_0px_#1e292b] hover:bg-[#95ead0] disabled:opacity-50"
            >
              <Save className="h-3.5 w-3.5" />
              <span>
                {busyKey === `save-trans-${t.id}`
                  ? "Saving..."
                  : "Save Lyrics"}
              </span>
            </button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-8">
      {/* Header */}
      <section className="mint-card overflow-hidden rounded-2xl">
        <div className="bg-mint-stripe h-2 w-full" aria-hidden="true" />
        <div className="flex flex-col justify-between gap-4 p-6 sm:flex-row sm:items-center sm:p-7">
          <div className="space-y-1.5">
            <div className="inline-flex items-center gap-1.5 rounded-full bg-[#0f3d33] px-3 py-1 text-xs font-bold text-[#aaf2dc]">
              <ShieldCheck className="h-3.5 w-3.5" />
              <span>Admin Console · {adminEmail}</span>
            </div>
            <h1 className="text-2xl font-extrabold tracking-tight text-[#1e292b]">
              Moderation &amp; Archive Manager
            </h1>
            <p className="text-xs text-[#4b635e] sm:text-sm">
              Approve or reject pending submissions, edit song metadata &amp;
              lyrics, or delete entire songs.
            </p>
          </div>

          <div className="flex shrink-0 items-center gap-2.5">
            <div className="rounded-xl border border-[#eadb96] bg-[#fffbe6] px-3.5 py-2 text-center">
              <div className="font-mono text-lg font-bold text-[#5e5018]">
                {totalPendingCount}
              </div>
              <div className="font-mono text-[10px] font-bold uppercase text-[#5e5018]">
                Pending
              </div>
            </div>
            <div className="rounded-xl border border-[#9adcc7] bg-[#f5fdfb] px-3.5 py-2 text-center">
              <div className="font-mono text-lg font-bold text-[#0f3d33]">
                {songs.length}
              </div>
              <div className="font-mono text-[10px] font-bold uppercase text-[#4b635e]">
                Songs
              </div>
            </div>
            <div className="rounded-xl border border-[#9adcc7] bg-[#f5fdfb] px-3.5 py-2 text-center">
              <div className="font-mono text-lg font-bold text-[#0f3d33]">
                {translations.length}
              </div>
              <div className="font-mono text-[10px] font-bold uppercase text-[#4b635e]">
                Lyrics
              </div>
            </div>
          </div>
        </div>
      </section>

      {banner ? (
        <div
          role={banner.type === "error" ? "alert" : "status"}
          className={`flex items-center justify-between gap-3 rounded-2xl border px-4 py-3 text-sm font-bold ${
            banner.type === "error"
              ? "border-rose-200 bg-rose-50 text-rose-800"
              : "border-[#8fd7c1] bg-[#effbf7] text-[#0f3d33]"
          }`}
        >
          <span className="inline-flex items-center gap-2">
            {banner.type === "success" ? (
              <CheckCircle2 className="h-4 w-4 text-[#0d7a61]" />
            ) : (
              <AlertTriangle className="h-4 w-4 text-rose-600" />
            )}
            <span>{banner.text}</span>
          </span>
          <button
            type="button"
            onClick={() => setBanner(null)}
            aria-label="Dismiss notification"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      ) : null}

      {/* Tabs */}
      <div className="flex flex-wrap items-center gap-2">
        <button
          type="button"
          onClick={() => setActiveTab("pending")}
          className={`rounded-xl border px-4 py-2 text-xs font-bold transition-all sm:text-sm ${
            activeTab === "pending"
              ? "border-[#1e292b] bg-[#aaf2dc] text-[#0f3d33] shadow-[2px_2px_0px_#1e292b]"
              : "border-[#bfeede] bg-white text-[#35524c] hover:bg-[#daf9ef]"
          }`}
        >
          Pending Queue ({totalPendingCount})
        </button>
        <button
          type="button"
          onClick={() => setActiveTab("all")}
          className={`rounded-xl border px-4 py-2 text-xs font-bold transition-all sm:text-sm ${
            activeTab === "all"
              ? "border-[#1e292b] bg-[#aaf2dc] text-[#0f3d33] shadow-[2px_2px_0px_#1e292b]"
              : "border-[#bfeede] bg-white text-[#35524c] hover:bg-[#daf9ef]"
          }`}
        >
          All Songs &amp; Lyrics ({songs.length})
        </button>
        <button
          type="button"
          onClick={() => setActiveTab("add")}
          className={`inline-flex items-center gap-1.5 rounded-xl border px-4 py-2 text-xs font-bold transition-all sm:text-sm ${
            activeTab === "add"
              ? "border-[#1e292b] bg-[#aaf2dc] text-[#0f3d33] shadow-[2px_2px_0px_#1e292b]"
              : "border-[#bfeede] bg-white text-[#35524c] hover:bg-[#daf9ef]"
          }`}
        >
          <Plus className="h-3.5 w-3.5" />
          <span>Quick Add (+ Publish)</span>
        </button>
        <button
          type="button"
          onClick={() => setActiveTab("rejected")}
          className={`rounded-xl border px-4 py-2 text-xs font-bold transition-all sm:text-sm ${
            activeTab === "rejected"
              ? "border-[#1e292b] bg-[#aaf2dc] text-[#0f3d33] shadow-[2px_2px_0px_#1e292b]"
              : "border-[#bfeede] bg-white text-[#35524c] hover:bg-[#daf9ef]"
          }`}
        >
          Rejected ({rejectedSongs.length + rejectedTranslations.length})
        </button>
      </div>

      {/* TAB 1: PENDING QUEUE */}
      {activeTab === "pending" ? (
        <div className="space-y-6">
          {totalPendingCount === 0 ? (
            <div className="mint-card rounded-2xl border-dashed p-10 text-center">
              <p className="text-base font-bold text-[#1e292b]">
                Moderation queue is clear!
              </p>
              <p className="mt-1 text-sm text-[#4b635e]">
                There are no pending song or lyric submissions right now.
              </p>
            </div>
          ) : null}

          {pendingSongs.length > 0 ? (
            <section className="space-y-3">
              <h2 className="text-sm font-extrabold uppercase tracking-wider text-[#0d7a61]">
                Pending Songs ({pendingSongs.length})
              </h2>
              {pendingSongs.map((song) => {
                const attached = translationsBySong.get(song.id) ?? [];
                return (
                  <div
                    key={song.id}
                    className="mint-card space-y-3 rounded-2xl p-5"
                  >
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <div>
                        <div className="flex items-center gap-2">
                          <StatusBadge status={song.status} />
                          <span className="font-mono text-xs text-[#4b635e]">
                            /{song.slug}
                          </span>
                        </div>
                        <h3 className="font-jp mt-1 text-lg font-extrabold text-[#1e292b]">
                          {song.title_jp}
                        </h3>
                        <p className="text-sm font-semibold text-[#35524c]">
                          {song.title_en ?? "—"} ·{" "}
                          {song.producer ?? "Unknown producer"} ·{" "}
                          {song.release_year ?? "No year"}
                        </p>
                        <p className="mt-1 text-xs text-[#4b635e]">
                          Attached translations: {attached.length}
                        </p>
                      </div>

                      <div className="flex flex-wrap items-center gap-2">
                        <button
                          type="button"
                          onClick={() =>
                            updateSongStatus(song.id, "approved", true)
                          }
                          disabled={busyKey === `song-status-${song.id}`}
                          className="inline-flex items-center gap-1 rounded-xl border-2 border-[#1e292b] bg-[#aaf2dc] px-3 py-1.5 text-xs font-extrabold text-[#0f3d33] shadow-[2px_2px_0px_#1e292b] hover:bg-[#95ead0]"
                        >
                          <Check className="h-3.5 w-3.5" />
                          <span>Approve Song + Lyrics</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => updateSongStatus(song.id, "rejected")}
                          disabled={busyKey === `song-status-${song.id}`}
                          className="inline-flex items-center gap-1 rounded-xl border border-rose-300 bg-rose-50 px-3 py-1.5 text-xs font-bold text-rose-800 hover:bg-rose-100"
                        >
                          <XCircle className="h-3.5 w-3.5" />
                          <span>Reject</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteSongId(song.id)}
                          className="inline-flex items-center gap-1 rounded-xl border border-stone-300 bg-white px-3 py-1.5 text-xs font-bold text-rose-700 hover:bg-rose-50"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                          <span>Delete Song</span>
                        </button>
                      </div>
                    </div>

                    {confirmDeleteSongId === song.id ? (
                      <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-rose-300 bg-rose-50 px-3.5 py-2.5 text-xs text-rose-900">
                        <span className="font-bold">
                          Permanently delete &ldquo;{song.title_jp}&rdquo; and
                          all {attached.length} linked translations?
                        </span>
                        <div className="flex items-center gap-2">
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteSongId(null)}
                            className="rounded-lg border border-stone-300 bg-white px-2.5 py-1 font-bold text-zinc-700"
                          >
                            Cancel
                          </button>
                          <button
                            type="button"
                            onClick={() => deleteEntireSong(song.id)}
                            disabled={busyKey === `delete-song-${song.id}`}
                            className="rounded-lg bg-rose-700 px-3 py-1 font-bold text-white hover:bg-rose-800"
                          >
                            Confirm Delete
                          </button>
                        </div>
                      </div>
                    ) : null}
                  </div>
                );
              })}
            </section>
          ) : null}

          {pendingTranslations.length > 0 ? (
            <section className="space-y-3">
              <h2 className="text-sm font-extrabold uppercase tracking-wider text-[#0d7a61]">
                Pending Translations ({pendingTranslations.length})
              </h2>
              {pendingTranslations.map((t) => {
                const parentSong = songById.get(t.song_id);
                const parsedLines = parseLyricLines(t.lines);
                return (
                  <div
                    key={t.id}
                    className="mint-card space-y-3 rounded-2xl p-5"
                  >
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <div>
                        <div className="flex items-center gap-2">
                          <StatusBadge status={t.status} />
                          <span className="rounded bg-[#eef0ff] px-2 py-0.5 font-mono text-[10px] font-bold text-[#373b78] ring-1 ring-[#c8cdfa]">
                            {t.song_version || "Full"}
                          </span>
                          <span className="text-xs font-bold text-[#0f3d33]">
                            {t.version_label}
                          </span>
                          {t.translator_name ? (
                            <span className="text-xs text-[#4b635e]">
                              by {t.translator_name}
                            </span>
                          ) : null}
                        </div>
                        <p className="font-jp mt-1 text-base font-extrabold text-[#1e292b]">
                          Song: {parentSong?.title_jp ?? t.song_id}
                          {parentSong?.status === "pending" ? (
                            <span className="ml-2 font-mono text-[11px] font-normal text-[#5e5018]">
                              (parent song also pending)
                            </span>
                          ) : null}
                        </p>
                        <p className="mt-0.5 text-xs text-[#4b635e]">
                          {parsedLines.length} lines · Preview:{" "}
                          <span className="font-jp">
                            {parsedLines[0]?.jp || parsedLines[0]?.en || "—"}
                          </span>
                        </p>
                      </div>

                      <div className="flex flex-wrap items-center gap-2">
                        <button
                          type="button"
                          onClick={() =>
                            updateTranslationStatus(t.id, "approved")
                          }
                          disabled={busyKey === `trans-status-${t.id}`}
                          className="inline-flex items-center gap-1 rounded-xl border-2 border-[#1e292b] bg-[#aaf2dc] px-3 py-1.5 text-xs font-extrabold text-[#0f3d33] shadow-[2px_2px_0px_#1e292b] hover:bg-[#95ead0]"
                        >
                          <Check className="h-3.5 w-3.5" />
                          <span>Approve</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => startEditTranslation(t)}
                          className="inline-flex items-center gap-1 rounded-xl border border-[#9adcc7] bg-white px-3 py-1.5 text-xs font-bold text-[#0f3d33] hover:bg-[#daf9ef]"
                        >
                          <Edit3 className="h-3.5 w-3.5" />
                          <span>Edit Lyrics</span>
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            updateTranslationStatus(t.id, "rejected")
                          }
                          disabled={busyKey === `trans-status-${t.id}`}
                          className="inline-flex items-center gap-1 rounded-xl border border-rose-300 bg-rose-50 px-3 py-1.5 text-xs font-bold text-rose-800 hover:bg-rose-100"
                        >
                          <XCircle className="h-3.5 w-3.5" />
                          <span>Reject</span>
                        </button>
                      </div>
                    </div>

                    {renderTranslationEditor(t)}
                  </div>
                );
              })}
            </section>
          ) : null}
        </div>
      ) : null}

      {/* TAB 2: ALL SONGS & LYRICS */}
      {activeTab === "all" ? (
        <div className="space-y-5">
          <div className="mint-card flex flex-col gap-3 rounded-2xl p-4 sm:flex-row sm:items-center">
            <div className="relative flex-1">
              <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-[#4b635e]" />
              <input
                type="search"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Filter by title, slug, producer, or circle..."
                className="w-full rounded-xl border border-[#9adcc7] bg-[#f5fdfb] py-2 pr-3 pl-9 text-sm text-[#1e292b] focus:border-[#0d7a61] focus:bg-white focus:outline-none"
              />
            </div>
            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value as StatusFilter)}
              className="rounded-xl border border-[#9adcc7] bg-[#f5fdfb] px-3 py-2 text-sm font-semibold text-[#1e292b]"
            >
              <option value="ALL">All Statuses</option>
              <option value="approved">approved</option>
              <option value="pending">pending</option>
              <option value="rejected">rejected</option>
            </select>
          </div>

          <div className="space-y-4">
            {filteredSongs.map((song) => {
              const songTranslations = translationsBySong.get(song.id) ?? [];
              const isEditingThisSong =
                editingSongId === song.id && songDraft !== null;

              return (
                <div
                  key={song.id}
                  className="mint-card space-y-4 rounded-2xl p-5 sm:p-6"
                >
                  <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-start">
                    <div className="space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <StatusBadge status={song.status} />
                        <span className="font-mono text-xs text-[#4b635e]">
                          /{song.slug}
                        </span>
                        <Link
                          href={`/songs/${song.slug}`}
                          className="inline-flex items-center gap-1 text-xs font-bold text-[#0d7a61] hover:underline"
                        >
                          <span>View Page</span>
                          <ExternalLink className="h-3 w-3" />
                        </Link>
                      </div>
                      <h3 className="font-jp text-xl font-extrabold text-[#1e292b]">
                        {song.title_jp}
                      </h3>
                      <p className="text-sm font-semibold text-[#35524c]">
                        {song.title_en ?? "—"} ·{" "}
                        {song.producer ?? "No producer"} ·{" "}
                        {song.circle ?? "No circle"} ·{" "}
                        {song.release_year ?? "No year"}
                        {song.album_id && albumById.get(song.album_id)
                          ? ` · Album: ${albumById.get(song.album_id)?.title}`
                          : ""}
                      </p>
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        onClick={() =>
                          isEditingThisSong
                            ? (setEditingSongId(null), setSongDraft(null))
                            : startEditSong(song)
                        }
                        className="inline-flex items-center gap-1.5 rounded-xl border border-[#9adcc7] bg-white px-3 py-1.5 text-xs font-bold text-[#0f3d33] hover:bg-[#daf9ef]"
                      >
                        <Edit3 className="h-3.5 w-3.5" />
                        <span>
                          {isEditingThisSong ? "Close Edit" : "Edit Song"}
                        </span>
                      </button>

                      <button
                        type="button"
                        onClick={() =>
                          setConfirmDeleteSongId(
                            confirmDeleteSongId === song.id ? null : song.id
                          )
                        }
                        className="inline-flex items-center gap-1.5 rounded-xl border border-rose-300 bg-rose-50 px-3 py-1.5 text-xs font-bold text-rose-800 hover:bg-rose-100"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                        <span>Delete Song</span>
                      </button>
                    </div>
                  </div>

                  {confirmDeleteSongId === song.id ? (
                    <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-rose-300 bg-rose-50 px-4 py-3 text-xs text-rose-900">
                      <span className="font-bold">
                        Permanently delete &ldquo;{song.title_jp}&rdquo; and
                        all {songTranslations.length} attached translations?
                        This cannot be undone.
                      </span>
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteSongId(null)}
                          className="rounded-lg border border-stone-300 bg-white px-3 py-1 font-bold text-zinc-700"
                        >
                          Cancel
                        </button>
                        <button
                          type="button"
                          onClick={() => deleteEntireSong(song.id)}
                          disabled={busyKey === `delete-song-${song.id}`}
                          className="rounded-lg bg-rose-700 px-3 py-1 font-bold text-white hover:bg-rose-800 disabled:opacity-50"
                        >
                          {busyKey === `delete-song-${song.id}`
                            ? "Deleting..."
                            : "Confirm Delete Entire Song"}
                        </button>
                      </div>
                    </div>
                  ) : null}

                  {/* Edit Song Metadata Drawer */}
                  {isEditingThisSong && songDraft ? (
                    <div className="space-y-4 rounded-xl border-2 border-[#0d7a61] bg-[#f5fdfb] p-4">
                      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                        <div>
                          <label className="mb-1 block text-[11px] font-bold uppercase text-[#4b635e]">
                            Japanese Title *
                          </label>
                          <input
                            type="text"
                            value={songDraft.title_jp}
                            onChange={(e) =>
                              setSongDraft({
                                ...songDraft,
                                title_jp: e.target.value,
                              })
                            }
                            className="font-jp w-full rounded-lg border border-[#9adcc7] bg-white px-3 py-1.5 text-sm"
                          />
                        </div>
                        <div>
                          <label className="mb-1 block text-[11px] font-bold uppercase text-[#4b635e]">
                            English Title
                          </label>
                          <input
                            type="text"
                            value={songDraft.title_en}
                            onChange={(e) =>
                              setSongDraft({
                                ...songDraft,
                                title_en: e.target.value,
                              })
                            }
                            className="w-full rounded-lg border border-[#9adcc7] bg-white px-3 py-1.5 text-sm"
                          />
                        </div>
                        <div>
                          <label className="mb-1 block text-[11px] font-bold uppercase text-[#4b635e]">
                            Romaji Title
                          </label>
                          <input
                            type="text"
                            value={songDraft.title_romaji}
                            onChange={(e) =>
                              setSongDraft({
                                ...songDraft,
                                title_romaji: e.target.value,
                              })
                            }
                            className="w-full rounded-lg border border-[#9adcc7] bg-white px-3 py-1.5 text-sm"
                          />
                        </div>
                        <div>
                          <label className="mb-1 block text-[11px] font-bold uppercase text-[#4b635e]">
                            Slug *
                          </label>
                          <input
                            type="text"
                            value={songDraft.slug}
                            onChange={(e) =>
                              setSongDraft({
                                ...songDraft,
                                slug: e.target.value,
                              })
                            }
                            className="w-full rounded-lg border border-[#9adcc7] bg-white px-3 py-1.5 font-mono text-sm"
                          />
                        </div>
                        <div>
                          <label className="mb-1 block text-[11px] font-bold uppercase text-[#4b635e]">
                            Producer
                          </label>
                          <input
                            type="text"
                            value={songDraft.producer}
                            onChange={(e) =>
                              setSongDraft({
                                ...songDraft,
                                producer: e.target.value,
                              })
                            }
                            className="w-full rounded-lg border border-[#9adcc7] bg-white px-3 py-1.5 text-sm"
                          />
                        </div>
                        <div>
                          <label className="mb-1 block text-[11px] font-bold uppercase text-[#4b635e]">
                            Circle
                          </label>
                          <input
                            type="text"
                            value={songDraft.circle}
                            onChange={(e) =>
                              setSongDraft({
                                ...songDraft,
                                circle: e.target.value,
                              })
                            }
                            className="w-full rounded-lg border border-[#9adcc7] bg-white px-3 py-1.5 text-sm"
                          />
                        </div>
                        <div>
                          <label className="mb-1 block text-[11px] font-bold uppercase text-[#4b635e]">
                            Release Year
                          </label>
                          <input
                            type="number"
                            min={1990}
                            max={2100}
                            value={songDraft.release_year}
                            onChange={(e) =>
                              setSongDraft({
                                ...songDraft,
                                release_year: e.target.value,
                              })
                            }
                            className="w-full rounded-lg border border-[#9adcc7] bg-white px-3 py-1.5 font-mono text-sm"
                          />
                        </div>
                        <div>
                          <label className="mb-1 block text-[11px] font-bold uppercase text-[#4b635e]">
                            YouTube URL
                          </label>
                          <input
                            type="url"
                            value={songDraft.youtube_url}
                            onChange={(e) =>
                              setSongDraft({
                                ...songDraft,
                                youtube_url: e.target.value,
                              })
                            }
                            className="w-full rounded-lg border border-[#9adcc7] bg-white px-3 py-1.5 text-sm"
                          />
                        </div>
                        <div>
                          <label className="mb-1 block text-[11px] font-bold uppercase text-[#4b635e]">
                            Status
                          </label>
                          <select
                            value={songDraft.status}
                            onChange={(e) =>
                              setSongDraft({
                                ...songDraft,
                                status: e.target.value,
                              })
                            }
                            className="w-full rounded-lg border border-[#9adcc7] bg-white px-3 py-1.5 text-sm font-semibold"
                          >
                            <option value="approved">approved</option>
                            <option value="pending">pending</option>
                            <option value="rejected">rejected</option>
                          </select>
                        </div>
                        <div className="sm:col-span-2 lg:col-span-3">
                          <label className="mb-1 block text-[11px] font-bold uppercase text-[#4b635e]">
                            Album ({initialAlbums.length} Discogs releases)
                          </label>
                          <select
                            value={songDraft.album_id}
                            onChange={(e) =>
                              setSongDraft({
                                ...songDraft,
                                album_id: e.target.value,
                              })
                            }
                            className="w-full rounded-lg border border-[#9adcc7] bg-white px-3 py-1.5 text-sm font-semibold"
                          >
                            <option value="">No Album / Standalone</option>
                            {initialAlbums.map((album) => (
                              <option key={album.id} value={album.id}>
                                {album.title}
                                {album.release_year
                                  ? ` (${album.release_year})`
                                  : ""}
                              </option>
                            ))}
                          </select>
                        </div>
                        <div className="sm:col-span-2 lg:col-span-3">
                          <label className="mb-1 block text-[11px] font-bold uppercase text-[#4b635e]">
                            Featured in Games (comma-separated)
                          </label>
                          <div className="flex flex-wrap gap-1 pb-1.5">
                            {RHYTHM_GAME_PRESETS.map((preset) => (
                              <button
                                key={preset}
                                type="button"
                                onClick={() => {
                                  const existing = parseGamesInput(
                                    songDraft.gamesInput
                                  );
                                  if (!existing.includes(preset)) {
                                    setSongDraft({
                                      ...songDraft,
                                      gamesInput:
                                        existing.length > 0
                                          ? `${existing.join(", ")}, ${preset}`
                                          : preset,
                                    });
                                  }
                                }}
                                className="rounded-full border border-[#eadb96] bg-[#fffbe6] px-2 py-0.5 text-[10px] font-bold text-[#5e5018] hover:bg-[#f7eeae]"
                              >
                                + {preset}
                              </button>
                            ))}
                          </div>
                          <input
                            type="text"
                            value={songDraft.gamesInput}
                            onChange={(e) =>
                              setSongDraft({
                                ...songDraft,
                                gamesInput: e.target.value,
                              })
                            }
                            placeholder="beatmania IIDX 22 PENDUAL, DanceDanceRevolution A"
                            className="w-full rounded-lg border border-[#9adcc7] bg-white px-3 py-1.5 text-sm"
                          />
                        </div>
                        <div className="sm:col-span-2 lg:col-span-3">
                          <label className="mb-1 block text-[11px] font-bold uppercase text-[#4b635e]">
                            Banner / Jacket Image URL (defaults to Album cover
                            or YouTube thumbnail if blank)
                          </label>
                          <input
                            type="url"
                            value={songDraft.banner_url}
                            onChange={(e) =>
                              setSongDraft({
                                ...songDraft,
                                banner_url: e.target.value,
                              })
                            }
                            placeholder="https://... (custom cover, jacket, or thumbnail)"
                            className="w-full rounded-lg border border-[#9adcc7] bg-white px-3 py-1.5 text-sm"
                          />
                          {(() => {
                            const selectedAlbum = songDraft.album_id
                              ? albumById.get(songDraft.album_id)
                              : null;
                            const previewUrl = getSongBannerUrl(
                              songDraft.banner_url,
                              songDraft.youtube_url,
                              selectedAlbum?.cover_url
                            );
                            if (!previewUrl) {
                              return null;
                            }
                            const label = songDraft.banner_url.trim()
                              ? "Custom Banner Preview"
                              : selectedAlbum?.cover_url
                                ? "Linked Album Cover Fallback Preview"
                                : "YouTube Thumbnail Fallback Preview";
                            return (
                              <div className="relative mt-2 h-12 overflow-hidden rounded-lg border border-[#bfeede] bg-white">
                                <img
                                  src={previewUrl}
                                  alt="Song banner preview"
                                  className="h-full w-full object-cover opacity-40"
                                />
                                <div className="absolute inset-0 bg-gradient-to-r from-white/95 via-white/80 to-white/30" />
                                <span className="relative z-10 flex h-full items-center px-3 text-[11px] font-bold text-[#0f3d33]">
                                  {label}
                                </span>
                              </div>
                            );
                          })()}
                        </div>
                      </div>

                      <div className="flex justify-end gap-2">
                        <button
                          type="button"
                          onClick={() => {
                            setEditingSongId(null);
                            setSongDraft(null);
                          }}
                          className="rounded-lg border border-[#bfeede] bg-white px-3 py-1.5 text-xs font-bold text-[#4b635e]"
                        >
                          Cancel
                        </button>
                        <button
                          type="button"
                          onClick={() => saveSongEdit(song.id)}
                          disabled={busyKey === `save-song-${song.id}`}
                          className="inline-flex items-center gap-1.5 rounded-xl border-2 border-[#1e292b] bg-[#aaf2dc] px-4 py-1.5 text-xs font-extrabold text-[#0f3d33] shadow-[2px_2px_0px_#1e292b] hover:bg-[#95ead0]"
                        >
                          <Save className="h-3.5 w-3.5" />
                          <span>
                            {busyKey === `save-song-${song.id}`
                              ? "Saving..."
                              : "Save Song Metadata"}
                          </span>
                        </button>
                      </div>
                    </div>
                  ) : null}

                  {/* Attached Translations */}
                  <div className="space-y-2.5 border-t border-[#e3f8f1] pt-3">
                    <p className="font-mono text-[11px] font-bold uppercase tracking-wider text-[#0d7a61]">
                      Translations ({songTranslations.length})
                    </p>

                    {songTranslations.length === 0 ? (
                      <p className="text-xs text-[#4b635e]">
                        No translations attached to this song.
                      </p>
                    ) : (
                      songTranslations.map((t) => {
                        const lineCount = parseLyricLines(t.lines).length;
                        return (
                          <div
                            key={t.id}
                            className="rounded-xl border border-[#bfeede] bg-[#f5fdfb] p-3.5"
                          >
                            <div className="flex flex-wrap items-center justify-between gap-2">
                              <div className="flex flex-wrap items-center gap-2 text-xs">
                                <StatusBadge status={t.status} />
                                <span className="rounded bg-[#eef0ff] px-2 py-0.5 font-mono text-[10px] font-bold text-[#373b78] ring-1 ring-[#c8cdfa]">
                                  {t.song_version || "Full"}
                                </span>
                                <span className="font-bold text-[#1e292b]">
                                  {t.version_label}
                                </span>
                                {t.translator_name ? (
                                  <span className="text-[#4b635e]">
                                    — {t.translator_name}
                                  </span>
                                ) : null}
                                <span className="rounded bg-white px-2 py-0.5 font-mono text-[11px] text-[#0d7a61] ring-1 ring-[#bfeede]">
                                  {lineCount} lines
                                </span>
                              </div>

                              <div className="flex flex-wrap items-center gap-1.5">
                                {t.status !== "approved" ? (
                                  <button
                                    type="button"
                                    onClick={() =>
                                      updateTranslationStatus(t.id, "approved")
                                    }
                                    className="rounded-lg bg-[#aaf2dc] px-2.5 py-1 text-xs font-bold text-[#0f3d33] hover:bg-[#95ead0]"
                                  >
                                    Approve
                                  </button>
                                ) : null}
                                <button
                                  type="button"
                                  onClick={() => startEditTranslation(t)}
                                  className="inline-flex items-center gap-1 rounded-lg border border-[#9adcc7] bg-white px-2.5 py-1 text-xs font-bold text-[#0f3d33] hover:bg-[#daf9ef]"
                                >
                                  <Edit3 className="h-3 w-3" />
                                  <span>Edit Lyrics</span>
                                </button>
                                <button
                                  type="button"
                                  onClick={() =>
                                    setConfirmDeleteTranslationId(
                                      confirmDeleteTranslationId === t.id
                                        ? null
                                        : t.id
                                    )
                                  }
                                  className="inline-flex items-center gap-1 rounded-lg border border-rose-200 bg-white px-2.5 py-1 text-xs font-bold text-rose-700 hover:bg-rose-50"
                                >
                                  <Trash2 className="h-3 w-3" />
                                  <span>Delete</span>
                                </button>
                              </div>
                            </div>

                            {confirmDeleteTranslationId === t.id ? (
                              <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2 rounded-lg border border-rose-300 bg-rose-50 px-3 py-2 text-xs text-rose-900">
                                <span className="font-bold">
                                  Delete &ldquo;{t.version_label}&rdquo;
                                  translation?
                                </span>
                                <div className="flex items-center gap-2">
                                  <button
                                    type="button"
                                    onClick={() =>
                                      setConfirmDeleteTranslationId(null)
                                    }
                                    className="rounded border border-stone-300 bg-white px-2 py-0.5 font-bold text-zinc-700"
                                  >
                                    Cancel
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => deleteTranslation(t.id)}
                                    className="rounded bg-rose-700 px-2.5 py-0.5 font-bold text-white"
                                  >
                                    Confirm
                                  </button>
                                </div>
                              </div>
                            ) : null}

                            {renderTranslationEditor(t)}
                          </div>
                        );
                      })
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      ) : null}

      {/* TAB 3: QUICK ADD (+ PUBLISH DIRECTLY AS APPROVED) */}
      {activeTab === "add" ? (
        <div className="mint-card space-y-5 rounded-2xl p-5 sm:p-6">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-base font-extrabold text-[#1e292b]">
                Quick Add &amp; Publish Directly (Approved)
              </h2>
              <p className="text-xs text-[#4b635e]">
                Paste lyrics from RemyWiki or another source and publish
                straight to the live archive without waiting in the pending
                queue.
              </p>
            </div>

            <div className="inline-flex rounded-xl border border-[#9adcc7] bg-[#effbf7] p-1 text-xs">
              <button
                type="button"
                onClick={() => setQaMode("new-song")}
                className={`rounded-lg px-3 py-1.5 font-bold ${
                  qaMode === "new-song"
                    ? "bg-[#aaf2dc] text-[#0f3d33]"
                    : "text-[#4b635e]"
                }`}
              >
                New Song + Lyrics
              </button>
              <button
                type="button"
                onClick={() => setQaMode("existing-song")}
                className={`rounded-lg px-3 py-1.5 font-bold ${
                  qaMode === "existing-song"
                    ? "bg-[#aaf2dc] text-[#0f3d33]"
                    : "text-[#4b635e]"
                }`}
              >
                Add to Existing Song
              </button>
            </div>
          </div>

          {qaMode === "new-song" ? (
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
              <input
                type="text"
                value={qaTitleJp}
                onChange={(e) => setQaTitleJp(e.target.value)}
                placeholder="Japanese Title *"
                className="font-jp rounded-lg border border-[#9adcc7] bg-[#f5fdfb] px-3 py-2 text-sm"
              />
              <input
                type="text"
                value={qaTitleEn}
                onChange={(e) => {
                  const next = e.target.value;
                  setQaTitleEn(next);
                  if (!qaSlug) {
                    setQaSlug(toSlug(next));
                  }
                }}
                placeholder="English Title"
                className="rounded-lg border border-[#9adcc7] bg-[#f5fdfb] px-3 py-2 text-sm"
              />
              <input
                type="text"
                value={qaTitleRomaji}
                onChange={(e) => setQaTitleRomaji(e.target.value)}
                placeholder="Romaji Title"
                className="rounded-lg border border-[#9adcc7] bg-[#f5fdfb] px-3 py-2 text-sm"
              />
              <input
                type="text"
                value={qaSlug}
                onChange={(e) => setQaSlug(toSlug(e.target.value))}
                placeholder="URL Slug (auto)"
                className="rounded-lg border border-[#9adcc7] bg-[#f5fdfb] px-3 py-2 font-mono text-sm"
              />
              <input
                type="text"
                value={qaProducer}
                onChange={(e) => setQaProducer(e.target.value)}
                placeholder="Producer (e.g. Camellia)"
                className="rounded-lg border border-[#9adcc7] bg-[#f5fdfb] px-3 py-2 text-sm"
              />
              <input
                type="text"
                value={qaCircle}
                onChange={(e) => setQaCircle(e.target.value)}
                placeholder="Circle / Label"
                className="rounded-lg border border-[#9adcc7] bg-[#f5fdfb] px-3 py-2 text-sm"
              />
              <input
                type="number"
                min={1990}
                max={2100}
                value={qaReleaseYear}
                onChange={(e) => setQaReleaseYear(e.target.value)}
                placeholder="Release Year"
                className="rounded-lg border border-[#9adcc7] bg-[#f5fdfb] px-3 py-2 font-mono text-sm"
              />
              <select
                value={qaAlbumId}
                onChange={(e) => setQaAlbumId(e.target.value)}
                className="rounded-lg border border-[#9adcc7] bg-[#f5fdfb] px-3 py-2 text-sm font-semibold"
              >
                <option value="">No Album / Standalone</option>
                {initialAlbums.map((album) => (
                  <option key={album.id} value={album.id}>
                    {album.title}
                    {album.release_year ? ` (${album.release_year})` : ""}
                  </option>
                ))}
              </select>
              <input
                type="url"
                value={qaYoutubeUrl}
                onChange={(e) => setQaYoutubeUrl(e.target.value)}
                placeholder="YouTube URL (optional)"
                className="rounded-lg border border-[#9adcc7] bg-[#f5fdfb] px-3 py-2 text-sm"
              />
              <input
                type="url"
                value={qaBannerUrl}
                onChange={(e) => setQaBannerUrl(e.target.value)}
                placeholder="Custom Banner / Jacket URL (optional)"
                className="rounded-lg border border-[#9adcc7] bg-[#f5fdfb] px-3 py-2 text-sm sm:col-span-2 lg:col-span-3"
              />
              <div className="space-y-1.5 sm:col-span-2 lg:col-span-3">
                <div className="flex flex-wrap gap-1">
                  {RHYTHM_GAME_PRESETS.map((preset) => (
                    <button
                      key={preset}
                      type="button"
                      onClick={() => {
                        const existing = parseGamesInput(qaGamesInput);
                        if (!existing.includes(preset)) {
                          setQaGamesInput(
                            existing.length > 0
                              ? `${existing.join(", ")}, ${preset}`
                              : preset
                          );
                        }
                      }}
                      className="rounded-full border border-[#eadb96] bg-[#fffbe6] px-2 py-0.5 text-[10px] font-bold text-[#5e5018] hover:bg-[#f7eeae]"
                    >
                      + {preset}
                    </button>
                  ))}
                </div>
                <input
                  type="text"
                  value={qaGamesInput}
                  onChange={(e) => setQaGamesInput(e.target.value)}
                  placeholder="Featured in Games (comma-separated, e.g. beatmania IIDX 22 PENDUAL)"
                  className="w-full rounded-lg border border-[#9adcc7] bg-[#f5fdfb] px-3 py-2 text-sm"
                />
              </div>
            </div>
          ) : (
            <select
              value={qaExistingSongId}
              onChange={(e) => setQaExistingSongId(e.target.value)}
              className="w-full rounded-xl border border-[#9adcc7] bg-[#f5fdfb] px-3.5 py-2.5 text-sm font-semibold"
            >
              {songs.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.title_jp}
                  {s.title_en ? ` (${s.title_en})` : ""}
                </option>
              ))}
            </select>
          )}

          {/* Translation Metadata */}
          <div className="grid gap-3 border-t border-[#e3f8f1] pt-4 sm:grid-cols-2 lg:grid-cols-3">
            <div>
              <div className="mb-1 flex flex-wrap gap-1">
                {SONG_VERSION_PRESETS.map((preset) => (
                  <button
                    key={preset}
                    type="button"
                    onClick={() => setQaSongVersion(preset)}
                    className={`rounded-full border px-2 py-0.5 text-[10px] font-bold ${
                      qaSongVersion === preset
                        ? "border-[#1e292b] bg-[#aaf2dc] text-[#0f3d33]"
                        : "border-[#c8cdfa] bg-[#eef0ff] text-[#373b78]"
                    }`}
                  >
                    {preset}
                  </button>
                ))}
              </div>
              <input
                type="text"
                value={qaSongVersion}
                onChange={(e) => setQaSongVersion(e.target.value)}
                placeholder="Song Version (Full / Game / Long)"
                className="w-full rounded-lg border border-[#9adcc7] bg-[#f5fdfb] px-3 py-2 text-sm"
              />
            </div>
            <input
              type="text"
              value={qaVersionLabel}
              onChange={(e) => setQaVersionLabel(e.target.value)}
              placeholder="Translation Label (Standard)"
              className="self-end rounded-lg border border-[#9adcc7] bg-[#f5fdfb] px-3 py-2 text-sm"
            />
            <input
              type="text"
              value={qaTranslatorName}
              onChange={(e) => setQaTranslatorName(e.target.value)}
              placeholder="Translator / Credit Name"
              className="self-end rounded-lg border border-[#9adcc7] bg-[#f5fdfb] px-3 py-2 text-sm"
            />
            <input
              type="url"
              value={qaTranslatorUrl}
              onChange={(e) => setQaTranslatorUrl(e.target.value)}
              placeholder="Translator Profile URL (optional)"
              className="rounded-lg border border-[#9adcc7] bg-[#f5fdfb] px-3 py-2 text-sm"
            />
            <input
              type="url"
              value={qaSourceUrl}
              onChange={(e) => setQaSourceUrl(e.target.value)}
              placeholder="Source URL (e.g. https://remywiki.com/...)"
              className="rounded-lg border border-[#9adcc7] bg-[#f5fdfb] px-3 py-2 text-sm"
            />
            {qaMode === "existing-song" ? (
              <input
                type="url"
                value={qaVersionYoutubeUrl}
                onChange={(e) => setQaVersionYoutubeUrl(e.target.value)}
                placeholder="Version YouTube URL (optional)"
                className="rounded-lg border border-[#9adcc7] bg-[#f5fdfb] px-3 py-2 text-sm"
              />
            ) : null}
          </div>

          {/* Bulk Lyrics Paste */}
          <div className="space-y-3 border-t border-[#e3f8f1] pt-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="inline-flex items-center gap-1.5 text-xs font-extrabold uppercase tracking-wider text-[#0d7a61]">
                <Split className="h-3.5 w-3.5" />
                <span>Paste Lyrics Blocks ({qaPreviewLines.length} lines)</span>
              </span>
              <label className="inline-flex cursor-pointer items-center gap-2 text-xs font-bold text-[#0f3d33]">
                <input
                  type="checkbox"
                  checked={qaSkipBlank}
                  onChange={(e) => setQaSkipBlank(e.target.checked)}
                  className="h-4 w-4 accent-[#0d7a61]"
                />
                <span>Skip blank lines</span>
              </label>
            </div>

            <div className="grid gap-3 md:grid-cols-3">
              <textarea
                rows={7}
                value={qaBulkJp}
                onChange={(e) => setQaBulkJp(e.target.value)}
                placeholder="Japanese block..."
                className="font-jp rounded-xl border border-[#9adcc7] bg-[#f5fdfb] p-3 text-sm"
              />
              <textarea
                rows={7}
                value={qaBulkRomaji}
                onChange={(e) => setQaBulkRomaji(e.target.value)}
                placeholder="Romaji block..."
                className="font-romaji rounded-xl border border-[#9adcc7] bg-[#f5fdfb] p-3 text-sm"
              />
              <textarea
                rows={7}
                value={qaBulkEn}
                onChange={(e) => setQaBulkEn(e.target.value)}
                placeholder="English block..."
                className="rounded-xl border border-[#9adcc7] bg-[#f5fdfb] p-3 text-sm"
              />
            </div>
          </div>

          <div className="flex justify-end">
            <button
              type="button"
              onClick={handleQuickPublish}
              disabled={busyKey === "quick-add"}
              className="inline-flex items-center gap-2 rounded-xl border-2 border-[#1e292b] bg-[#aaf2dc] px-5 py-2.5 text-sm font-extrabold text-[#0f3d33] shadow-[3px_3px_0px_#1e292b] hover:bg-[#95ead0] disabled:opacity-50"
            >
              <CheckCircle2 className="h-4 w-4" />
              <span>
                {busyKey === "quick-add"
                  ? "Publishing..."
                  : `Publish Directly (${qaPreviewLines.length} lines)`}
              </span>
            </button>
          </div>
        </div>
      ) : null}

      {/* TAB 4: REJECTED */}
      {activeTab === "rejected" ? (
        <div className="space-y-4">
          {rejectedSongs.length === 0 && rejectedTranslations.length === 0 ? (
            <div className="mint-card rounded-2xl border-dashed p-10 text-center">
              <p className="text-base font-bold text-[#1e292b]">
                No rejected items
              </p>
            </div>
          ) : null}

          {rejectedSongs.map((song) => (
            <div
              key={song.id}
              className="mint-card flex flex-wrap items-center justify-between gap-3 rounded-2xl p-5"
            >
              <div>
                <StatusBadge status={song.status} />
                <p className="font-jp mt-1 text-base font-extrabold text-[#1e292b]">
                  {song.title_jp} ({song.slug})
                </p>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => updateSongStatus(song.id, "approved")}
                  className="rounded-xl bg-[#aaf2dc] px-3 py-1.5 text-xs font-bold text-[#0f3d33]"
                >
                  Restore &amp; Approve
                </button>
                <button
                  type="button"
                  onClick={() => deleteEntireSong(song.id)}
                  className="rounded-xl border border-rose-300 bg-rose-50 px-3 py-1.5 text-xs font-bold text-rose-800"
                >
                  Delete Permanently
                </button>
              </div>
            </div>
          ))}

          {rejectedTranslations.map((t) => {
            const parentSong = songById.get(t.song_id);
            return (
              <div
                key={t.id}
                className="mint-card flex flex-wrap items-center justify-between gap-3 rounded-2xl p-5"
              >
                <div>
                  <StatusBadge status={t.status} />
                  <p className="mt-1 text-sm font-bold text-[#1e292b]">
                    {t.version_label} — {parentSong?.title_jp ?? t.song_id}
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => updateTranslationStatus(t.id, "approved")}
                    className="rounded-xl bg-[#aaf2dc] px-3 py-1.5 text-xs font-bold text-[#0f3d33]"
                  >
                    Restore &amp; Approve
                  </button>
                  <button
                    type="button"
                    onClick={() => deleteTranslation(t.id)}
                    className="rounded-xl border border-rose-300 bg-rose-50 px-3 py-1.5 text-xs font-bold text-rose-800"
                  >
                    Delete Permanently
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      ) : null}
    </div>
  );
}
