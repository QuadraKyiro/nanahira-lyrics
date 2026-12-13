"use client";

import Link from "next/link";
import { useEffect, useMemo, useState, type FormEvent } from "react";
import {
  AlertCircle,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Code2,
  Lock,
  LogOut,
  Plus,
  Send,
  Sparkles,
  Split,
  Trash2,
  UserCheck,
} from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { toSlug } from "@/lib/slugify";
import { getSongBannerUrl } from "@/lib/youtube";
import {
  RHYTHM_GAME_PRESETS,
  SONG_VERSION_PRESETS,
  parseGamesInput,
  type AlbumRow,
  type Json,
  type SongRow,
} from "@/types/database";

type SongSummary = Pick<
  SongRow,
  "id" | "slug" | "title_jp" | "title_romaji" | "title_en" | "producer"
>;

type AlbumSummary = Pick<
  AlbumRow,
  "id" | "title" | "release_year" | "label" | "cover_url"
>;

interface SubmitLyricsFormProps {
  existingSongs: SongSummary[];
  albums: AlbumSummary[];
  initialSongSlug?: string;
}

type SubmitMode = "new-song" | "existing-song";

interface DraftLine {
  id: string;
  jp: string;
  romaji: string;
  en: string;
  note: string;
}

function createEmptyLine(): DraftLine {
  return {
    id: crypto.randomUUID(),
    jp: "",
    romaji: "",
    en: "",
    note: "",
  };
}

function splitLines(text: string, skipBlank: boolean): string[] {
  const raw = text.split(/\r?\n/);
  if (!skipBlank) {
    while (raw.length > 0 && raw[raw.length - 1].trim() === "") {
      raw.pop();
    }
    return raw;
  }
  return raw.map((line) => line.trim()).filter((line) => line.length > 0);
}

export function SubmitLyricsForm({
  existingSongs,
  albums,
  initialSongSlug,
}: SubmitLyricsFormProps) {
  const matchedInitialSong = useMemo(
    () =>
      initialSongSlug
        ? existingSongs.find((s) => s.slug === initialSongSlug) ?? null
        : null,
    [existingSongs, initialSongSlug]
  );

  // Auth state
  const [userEmail, setUserEmail] = useState<string | null>(null);
  const [authLoading, setAuthLoading] = useState(true);
  const [authMode, setAuthMode] = useState<"signin" | "signup">("signin");
  const [authEmail, setAuthEmail] = useState("");
  const [authPassword, setAuthPassword] = useState("");
  const [authSubmitting, setAuthSubmitting] = useState(false);
  const [authMessage, setAuthMessage] = useState<{
    type: "error" | "success";
    text: string;
  } | null>(null);

  // Submission mode
  const [mode, setMode] = useState<SubmitMode>(
    matchedInitialSong ? "existing-song" : "new-song"
  );
  const [selectedSongId, setSelectedSongId] = useState<string>(
    matchedInitialSong?.id ?? existingSongs[0]?.id ?? ""
  );

  // New song metadata
  const [titleJp, setTitleJp] = useState("");
  const [titleEn, setTitleEn] = useState("");
  const [titleRomaji, setTitleRomaji] = useState("");
  const [slug, setSlug] = useState("");
  const [slugManuallyEdited, setSlugManuallyEdited] = useState(false);
  const [producer, setProducer] = useState("");
  const [circle, setCircle] = useState("");
  const [releaseYear, setReleaseYear] = useState("");
  const [youtubeUrl, setYoutubeUrl] = useState("");
  const [bannerUrl, setBannerUrl] = useState("");
  const [albumId, setAlbumId] = useState("");
  const [gamesInput, setGamesInput] = useState("");

  // Translation metadata
  const [translatorName, setTranslatorName] = useState("");
  const [translatorUrl, setTranslatorUrl] = useState("");
  const [sourceUrl, setSourceUrl] = useState("");
  const [versionLabel, setVersionLabel] = useState("Standard");
  const [songVersion, setSongVersion] = useState("Full");
  const [versionYoutubeUrl, setVersionYoutubeUrl] = useState("");

  // Bulk lyrics helper
  const [bulkJp, setBulkJp] = useState("");
  const [bulkRomaji, setBulkRomaji] = useState("");
  const [bulkEn, setBulkEn] = useState("");
  const [skipBlankLines, setSkipBlankLines] = useState(true);
  const [bulkNotice, setBulkNotice] = useState<string | null>(null);

  // Structured lines editor
  const [draftLines, setDraftLines] = useState<DraftLine[]>([
    createEmptyLine(),
  ]);
  const [showJsonPreview, setShowJsonPreview] = useState(false);

  // Submission status
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [submitSuccess, setSubmitSuccess] = useState<string | null>(null);

  useEffect(() => {
    const supabase = createClient();
    let active = true;

    supabase.auth.getUser().then(({ data }) => {
      if (active) {
        setUserEmail(data.user?.email ?? null);
        setAuthLoading(false);
      }
    });

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((_event, session) => {
      setUserEmail(session?.user?.email ?? null);
      setAuthLoading(false);
    });

    return () => {
      active = false;
      subscription.unsubscribe();
    };
  }, []);

  useEffect(() => {
    if (slugManuallyEdited) {
      return;
    }
    const source = titleEn.trim() || titleRomaji.trim();
    setSlug(source ? toSlug(source) : "");
  }, [titleEn, titleRomaji, slugManuallyEdited]);

  const bulkCounts = useMemo(
    () => ({
      jp: splitLines(bulkJp, skipBlankLines).length,
      romaji: splitLines(bulkRomaji, skipBlankLines).length,
      en: splitLines(bulkEn, skipBlankLines).length,
    }),
    [bulkJp, bulkRomaji, bulkEn, skipBlankLines]
  );

  const normalizedPayloadLines = useMemo(() => {
    return draftLines
      .filter(
        (line) =>
          line.jp.trim() ||
          line.romaji.trim() ||
          line.en.trim() ||
          line.note.trim()
      )
      .map((line, index) => ({
        line: index + 1,
        jp: line.jp.trim(),
        romaji: line.romaji.trim(),
        en: line.en.trim(),
        ...(line.note.trim() ? { note: line.note.trim() } : {}),
      }));
  }, [draftLines]);

  async function handleAuthSubmit(e: FormEvent) {
    e.preventDefault();
    setAuthMessage(null);
    setAuthSubmitting(true);

    try {
      const supabase = createClient();
      if (authMode === "signin") {
        const { error } = await supabase.auth.signInWithPassword({
          email: authEmail.trim(),
          password: authPassword,
        });
        if (error) {
          setAuthMessage({ type: "error", text: error.message });
        } else {
          setAuthMessage({
            type: "success",
            text: "Signed in. You can now submit entries for review.",
          });
          setAuthPassword("");
        }
      } else {
        const { data, error } = await supabase.auth.signUp({
          email: authEmail.trim(),
          password: authPassword,
        });
        if (error) {
          setAuthMessage({ type: "error", text: error.message });
        } else if (data.session) {
          setAuthMessage({
            type: "success",
            text: "Account created and signed in!",
          });
          setAuthPassword("");
        } else {
          setAuthMessage({
            type: "success",
            text: "Account created! Check your email to confirm your address before signing in.",
          });
        }
      }
    } finally {
      setAuthSubmitting(false);
    }
  }

  async function handleSignOut() {
    const supabase = createClient();
    await supabase.auth.signOut();
    setAuthMessage(null);
  }

  function handleSplitBulkLyrics() {
    const jpLines = splitLines(bulkJp, skipBlankLines);
    const romajiLines = splitLines(bulkRomaji, skipBlankLines);
    const enLines = splitLines(bulkEn, skipBlankLines);

    const maxLen = Math.max(
      jpLines.length,
      romajiLines.length,
      enLines.length
    );

    if (maxLen === 0) {
      setBulkNotice(
        "Paste at least one line of Japanese, Romaji, or English lyrics above first."
      );
      return;
    }

    const nextLines: DraftLine[] = Array.from({ length: maxLen }, (_, idx) => ({
      id: crypto.randomUUID(),
      jp: jpLines[idx] ?? "",
      romaji: romajiLines[idx] ?? "",
      en: enLines[idx] ?? "",
      note: draftLines[idx]?.note ?? "",
    }));

    setDraftLines(nextLines);

    const nonZeroCounts = [
      jpLines.length,
      romajiLines.length,
      enLines.length,
    ].filter((c) => c > 0);
    const hasMismatch =
      nonZeroCounts.length > 1 && new Set(nonZeroCounts).size > 1;

    if (hasMismatch) {
      setBulkNotice(
        `Split ${maxLen} lines. Line counts differed (JP: ${jpLines.length}, Romaji: ${romajiLines.length}, EN: ${enLines.length}) — double-check alignment below.`
      );
    } else {
      setBulkNotice(`Split ${maxLen} lines into the editor below.`);
    }
  }

  function updateDraftLine(
    id: string,
    field: keyof Omit<DraftLine, "id">,
    value: string
  ) {
    setDraftLines((prev) =>
      prev.map((item) => (item.id === id ? { ...item, [field]: value } : item))
    );
  }

  function removeDraftLine(id: string) {
    setDraftLines((prev) => {
      if (prev.length <= 1) {
        return [createEmptyLine()];
      }
      return prev.filter((item) => item.id !== id);
    });
  }

  function resetSubmissionForm() {
    setTitleJp("");
    setTitleEn("");
    setTitleRomaji("");
    setSlug("");
    setSlugManuallyEdited(false);
    setProducer("");
    setCircle("");
    setReleaseYear("");
    setYoutubeUrl("");
    setBannerUrl("");
    setAlbumId("");
    setGamesInput("");
    setTranslatorName("");
    setTranslatorUrl("");
    setSourceUrl("");
    setVersionLabel("Standard");
    setSongVersion("Full");
    setVersionYoutubeUrl("");
    setBulkJp("");
    setBulkRomaji("");
    setBulkEn("");
    setBulkNotice(null);
    setDraftLines([createEmptyLine()]);
    setSubmitError(null);
  }

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setSubmitError(null);
    setSubmitSuccess(null);

    if (!userEmail) {
      setSubmitError(
        "Please sign in above before submitting. Row-level security requires an authenticated account to submit pending entries."
      );
      return;
    }

    if (normalizedPayloadLines.length === 0) {
      setSubmitError(
        "Please enter at least one lyric line (or use Paste Bulk Lyrics -> Split into Lines)."
      );
      return;
    }

    if (mode === "new-song") {
      if (!titleJp.trim()) {
        setSubmitError("Japanese title (title_jp) is required.");
        return;
      }
      if (!slug.trim()) {
        setSubmitError("URL slug is required for a new song.");
        return;
      }
    } else if (!selectedSongId) {
      setSubmitError("Please select an existing song.");
      return;
    }

    let parsedYear: number | null = null;
    if (releaseYear.trim()) {
      const n = Number(releaseYear.trim());
      if (!Number.isInteger(n) || n < 1990 || n > 2100) {
        setSubmitError(
          "Release year must be a valid integer between 1990 and 2100."
        );
        return;
      }
      parsedYear = n;
    }

    setSubmitting(true);
    try {
      const supabase = createClient();
      let targetSongId = selectedSongId;

      if (mode === "new-song") {
        targetSongId = crypto.randomUUID();

        const { error: songInsertError } = await supabase.from("songs").insert({
          id: targetSongId,
          slug: slug.trim(),
          title_jp: titleJp.trim(),
          title_romaji: titleRomaji.trim() || null,
          title_en: titleEn.trim() || null,
          producer: producer.trim() || null,
          circle: circle.trim() || null,
          release_year: parsedYear,
          youtube_url: youtubeUrl.trim() || null,
          banner_url: bannerUrl.trim() || null,
          album_id: albumId || null,
          games: parseGamesInput(gamesInput),
          status: "pending",
        });

        if (songInsertError) {
          if (songInsertError.code === "23505") {
            setSubmitError(
              `A song with slug "${slug.trim()}" already exists. Choose a different slug or switch to "Add Translation to Existing Song".`
            );
          } else {
            setSubmitError(`Song insert failed: ${songInsertError.message}`);
          }
          return;
        }
      }

      const { error: translationInsertError } = await supabase
        .from("translations")
        .insert({
          song_id: targetSongId,
          translator_name: translatorName.trim() || null,
          translator_url: translatorUrl.trim() || null,
          source_url: sourceUrl.trim() || null,
          version_label: versionLabel.trim() || "Standard",
          song_version: songVersion.trim() || "Full",
          youtube_url:
            mode === "existing-song"
              ? versionYoutubeUrl.trim() || null
              : null,
          lines: normalizedPayloadLines as unknown as NonNullable<Json>,
          status: "pending",
        });

      if (translationInsertError) {
        setSubmitError(
          `Translation insert failed: ${translationInsertError.message}`
        );
        return;
      }

      setSubmitSuccess(
        mode === "new-song"
          ? `Submitted "${titleEn.trim() || titleJp.trim()}" and ${normalizedPayloadLines.length} lyric lines with status "pending". Once approved, it will appear in the directory.`
          : `Submitted "${versionLabel.trim() || "Standard"}" translation (${normalizedPayloadLines.length} lines) with status "pending" for review.`
      );
      resetSubmissionForm();
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="space-y-8">
      {/* Header */}
      <section className="space-y-2">
        <div className="inline-flex items-center gap-1.5 rounded-full border border-[#8fd7c1] bg-[#effbf7] px-3 py-1 text-xs font-bold text-[#0f3d33]">
          <Sparkles className="h-3.5 w-3.5 text-[#0d7a61]" />
          <span>Community Contribution</span>
        </div>
        <h1 className="text-2xl font-extrabold tracking-tight text-[#1e292b] sm:text-3xl">
          Submit Song &amp; Lyrics
        </h1>
        <p className="max-w-2xl text-sm leading-relaxed text-[#35524c]">
          Add a new Nanahira track with lyrics or contribute another translation
          version to an existing song. All submissions are saved with status{" "}
          <code className="rounded bg-[#dff9f0] px-1.5 py-0.5 font-mono text-xs font-bold text-[#0f3d33]">
            pending
          </code>{" "}
          for moderation.
        </p>
      </section>

      {/* Contributor Authentication Card */}
      <section className="mint-card rounded-2xl p-5 sm:p-6">
        {authLoading ? (
          <p className="text-sm text-[#4b635e]">Checking session status...</p>
        ) : userEmail ? (
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2.5 text-sm">
              <span className="flex h-8 w-8 items-center justify-center rounded-full border border-[#8fd7c1] bg-[#aaf2dc] text-[#0f3d33]">
                <UserCheck className="h-4 w-4" />
              </span>
              <div>
                <p className="font-bold text-[#1e292b]">
                  Signed in as {userEmail}
                </p>
                <p className="text-xs text-[#4b635e]">
                  Ready to submit pending songs and translations.
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={handleSignOut}
              className="inline-flex items-center gap-1.5 rounded-lg border border-[#9adcc7] bg-white px-3 py-1.5 text-xs font-bold text-[#0f3d33] hover:bg-[#daf9ef]"
            >
              <LogOut className="h-3.5 w-3.5" />
              <span>Sign out</span>
            </button>
          </div>
        ) : (
          <div className="space-y-4">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div className="flex items-start gap-2.5">
                <span className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-full border border-[#eadb96] bg-[#fffbe6] text-[#5e5018]">
                  <Lock className="h-4 w-4" />
                </span>
                <div>
                  <h2 className="text-sm font-bold text-[#1e292b]">
                    Sign in required to submit
                  </h2>
                  <p className="text-xs text-[#4b635e]">
                    Database RLS allows authenticated contributors to insert{" "}
                    <code className="font-mono">pending</code> rows. You can
                    still test the Paste Bulk Lyrics helper below while signed
                    out.
                  </p>
                </div>
              </div>

              <div className="inline-flex rounded-lg border border-[#9adcc7] bg-[#effbf7] p-0.5 text-xs">
                <button
                  type="button"
                  onClick={() => {
                    setAuthMode("signin");
                    setAuthMessage(null);
                  }}
                  className={`rounded-md px-3 py-1 font-bold ${
                    authMode === "signin"
                      ? "bg-[#aaf2dc] text-[#0f3d33]"
                      : "text-[#4b635e] hover:text-[#0f3d33]"
                  }`}
                >
                  Sign in
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setAuthMode("signup");
                    setAuthMessage(null);
                  }}
                  className={`rounded-md px-3 py-1 font-bold ${
                    authMode === "signup"
                      ? "bg-[#aaf2dc] text-[#0f3d33]"
                      : "text-[#4b635e] hover:text-[#0f3d33]"
                  }`}
                >
                  Create account
                </button>
              </div>
            </div>

            <form
              onSubmit={handleAuthSubmit}
              className="grid gap-3 sm:grid-cols-[1fr_1fr_auto]"
            >
              <input
                type="email"
                required
                value={authEmail}
                onChange={(e) => setAuthEmail(e.target.value)}
                placeholder="you@example.com"
                aria-label="Email address"
                className="rounded-xl border border-[#9adcc7] bg-[#f5fdfb] px-3.5 py-2 text-sm text-[#1e292b] focus:border-[#0d7a61] focus:bg-white focus:ring-2 focus:ring-[#aaf2dc] focus:outline-none"
              />
              <input
                type="password"
                required
                minLength={6}
                value={authPassword}
                onChange={(e) => setAuthPassword(e.target.value)}
                placeholder="Password (min 6 chars)"
                aria-label="Password"
                className="rounded-xl border border-[#9adcc7] bg-[#f5fdfb] px-3.5 py-2 text-sm text-[#1e292b] focus:border-[#0d7a61] focus:bg-white focus:ring-2 focus:ring-[#aaf2dc] focus:outline-none"
              />
              <button
                type="submit"
                disabled={authSubmitting}
                className="rounded-xl border border-[#1e292b] bg-[#aaf2dc] px-4 py-2 text-sm font-bold text-[#0f3d33] shadow-[2px_2px_0px_#1e292b] hover:bg-[#95ead0] disabled:opacity-50"
              >
                {authSubmitting
                  ? "Working..."
                  : authMode === "signin"
                    ? "Sign in"
                    : "Sign up"}
              </button>
            </form>

            {authMessage ? (
              <p
                className={`text-xs font-bold ${
                  authMessage.type === "error"
                    ? "text-amber-800"
                    : "text-[#0d7a61]"
                }`}
              >
                {authMessage.text}
              </p>
            ) : null}
          </div>
        )}
      </section>

      {/* Main Submission Form */}
      <form onSubmit={handleSubmit} className="space-y-8">
        {/* Submission Mode Toggle */}
        <section className="mint-card rounded-2xl p-5 sm:p-6">
          <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <h2 className="text-base font-bold text-[#1e292b]">
                1. Contribution Type
              </h2>
              <p className="text-xs text-[#4b635e]">
                Choose whether to register a new song or attach a translation to
                an existing entry.
              </p>
            </div>
            <div
              role="group"
              aria-label="Contribution type"
              className="inline-flex rounded-xl border border-[#9adcc7] bg-[#effbf7] p-1"
            >
              <button
                type="button"
                onClick={() => setMode("new-song")}
                aria-pressed={mode === "new-song"}
                className={`rounded-lg px-3.5 py-2 text-xs font-bold transition-colors sm:text-sm ${
                  mode === "new-song"
                    ? "bg-[#aaf2dc] text-[#0f3d33] shadow-xs"
                    : "text-[#4b635e] hover:text-[#0f3d33]"
                }`}
              >
                New Song + Lyrics
              </button>
              <button
                type="button"
                onClick={() => setMode("existing-song")}
                aria-pressed={mode === "existing-song"}
                className={`rounded-lg px-3.5 py-2 text-xs font-bold transition-colors sm:text-sm ${
                  mode === "existing-song"
                    ? "bg-[#aaf2dc] text-[#0f3d33] shadow-xs"
                    : "text-[#4b635e] hover:text-[#0f3d33]"
                }`}
              >
                Add Translation to Existing Song
              </button>
            </div>
          </div>

          {mode === "new-song" ? (
            <div className="mt-6 grid gap-4 sm:grid-cols-2">
              <div>
                <label
                  htmlFor="title-jp"
                  className="mb-1.5 block text-xs font-bold text-[#0f3d33]"
                >
                  Japanese Title <span className="text-[#0d7a61]">*</span>
                </label>
                <input
                  id="title-jp"
                  type="text"
                  required
                  value={titleJp}
                  onChange={(e) => setTitleJp(e.target.value)}
                  placeholder="例: ベィスドロップ・フリークス"
                  className="font-jp w-full rounded-xl border border-[#9adcc7] bg-[#f5fdfb] px-3.5 py-2 text-sm text-[#1e292b] focus:border-[#0d7a61] focus:bg-white focus:ring-2 focus:ring-[#aaf2dc] focus:outline-none"
                />
              </div>

              <div>
                <label
                  htmlFor="title-en"
                  className="mb-1.5 block text-xs font-bold text-[#0f3d33]"
                >
                  English Title
                </label>
                <input
                  id="title-en"
                  type="text"
                  value={titleEn}
                  onChange={(e) => setTitleEn(e.target.value)}
                  placeholder="e.g. Bassdrop Freaks"
                  className="w-full rounded-xl border border-[#9adcc7] bg-[#f5fdfb] px-3.5 py-2 text-sm text-[#1e292b] focus:border-[#0d7a61] focus:bg-white focus:ring-2 focus:ring-[#aaf2dc] focus:outline-none"
                />
              </div>

              <div>
                <label
                  htmlFor="title-romaji"
                  className="mb-1.5 block text-xs font-bold text-[#0f3d33]"
                >
                  Romaji Title
                </label>
                <input
                  id="title-romaji"
                  type="text"
                  value={titleRomaji}
                  onChange={(e) => setTitleRomaji(e.target.value)}
                  placeholder="e.g. Beisudoroppu Furiikusu"
                  className="font-romaji w-full rounded-xl border border-[#9adcc7] bg-[#f5fdfb] px-3.5 py-2 text-sm text-[#1e292b] focus:border-[#0d7a61] focus:bg-white focus:ring-2 focus:ring-[#aaf2dc] focus:outline-none"
                />
              </div>

              <div>
                <label
                  htmlFor="song-slug"
                  className="mb-1.5 block text-xs font-bold text-[#0f3d33]"
                >
                  URL Slug <span className="text-[#0d7a61]">*</span>
                </label>
                <input
                  id="song-slug"
                  type="text"
                  required
                  value={slug}
                  onChange={(e) => {
                    setSlugManuallyEdited(true);
                    setSlug(toSlug(e.target.value));
                  }}
                  placeholder="bassdrop-freaks"
                  className="w-full rounded-xl border border-[#9adcc7] bg-[#f5fdfb] px-3.5 py-2 font-mono text-sm text-[#1e292b] focus:border-[#0d7a61] focus:bg-white focus:ring-2 focus:ring-[#aaf2dc] focus:outline-none"
                />
              </div>

              <div>
                <label
                  htmlFor="producer"
                  className="mb-1.5 block text-xs font-bold text-[#0f3d33]"
                >
                  Producer / Composer
                </label>
                <input
                  id="producer"
                  type="text"
                  value={producer}
                  onChange={(e) => setProducer(e.target.value)}
                  placeholder="e.g. Camellia"
                  className="w-full rounded-xl border border-[#9adcc7] bg-[#f5fdfb] px-3.5 py-2 text-sm text-[#1e292b] focus:border-[#0d7a61] focus:bg-white focus:ring-2 focus:ring-[#aaf2dc] focus:outline-none"
                />
              </div>

              <div>
                <label
                  htmlFor="circle"
                  className="mb-1.5 block text-xs font-bold text-[#0f3d33]"
                >
                  Circle / Label
                </label>
                <input
                  id="circle"
                  type="text"
                  value={circle}
                  onChange={(e) => setCircle(e.target.value)}
                  placeholder="e.g. Confetto / EXIT TUNES"
                  className="w-full rounded-xl border border-[#9adcc7] bg-[#f5fdfb] px-3.5 py-2 text-sm text-[#1e292b] focus:border-[#0d7a61] focus:bg-white focus:ring-2 focus:ring-[#aaf2dc] focus:outline-none"
                />
              </div>

              <div>
                <label
                  htmlFor="release-year"
                  className="mb-1.5 block text-xs font-bold text-[#0f3d33]"
                >
                  Release Year
                </label>
                <input
                  id="release-year"
                  type="number"
                  min={1990}
                  max={2100}
                  value={releaseYear}
                  onChange={(e) => setReleaseYear(e.target.value)}
                  placeholder="2014"
                  className="w-full rounded-xl border border-[#9adcc7] bg-[#f5fdfb] px-3.5 py-2 font-mono text-sm text-[#1e292b] focus:border-[#0d7a61] focus:bg-white focus:ring-2 focus:ring-[#aaf2dc] focus:outline-none"
                />
              </div>

              <div>
                <label
                  htmlFor="youtube-url"
                  className="mb-1.5 block text-xs font-bold text-[#0f3d33]"
                >
                  YouTube URL (optional)
                </label>
                <input
                  id="youtube-url"
                  type="url"
                  value={youtubeUrl}
                  onChange={(e) => setYoutubeUrl(e.target.value)}
                  placeholder="https://youtu.be/..."
                  className="w-full rounded-xl border border-[#9adcc7] bg-[#f5fdfb] px-3.5 py-2 text-sm text-[#1e292b] focus:border-[#0d7a61] focus:bg-white focus:ring-2 focus:ring-[#aaf2dc] focus:outline-none"
                />
              </div>

              <div>
                <label
                  htmlFor="album-select"
                  className="mb-1.5 block text-xs font-bold text-[#0f3d33]"
                >
                  Album (optional)
                </label>
                <select
                  id="album-select"
                  value={albumId}
                  onChange={(e) => setAlbumId(e.target.value)}
                  className="w-full rounded-xl border border-[#9adcc7] bg-[#f5fdfb] px-3.5 py-2 text-sm font-semibold text-[#1e292b] focus:border-[#0d7a61] focus:bg-white focus:ring-2 focus:ring-[#aaf2dc] focus:outline-none"
                >
                  <option value="">No Album / Standalone</option>
                  {albums.map((album) => (
                    <option key={album.id} value={album.id}>
                      {album.title}
                      {album.release_year ? ` (${album.release_year})` : ""}
                    </option>
                  ))}
                </select>
              </div>

              <div className="sm:col-span-2">
                <label
                  htmlFor="games-input"
                  className="mb-1.5 block text-xs font-bold text-[#0f3d33]"
                >
                  Featured in Games (optional, comma-separated)
                </label>
                <div className="flex flex-wrap items-center gap-1.5 pb-2">
                  {RHYTHM_GAME_PRESETS.map((preset) => (
                    <button
                      key={preset}
                      type="button"
                      onClick={() => {
                        const existing = parseGamesInput(gamesInput);
                        if (!existing.includes(preset)) {
                          setGamesInput(
                            existing.length > 0
                              ? `${existing.join(", ")}, ${preset}`
                              : preset
                          );
                        }
                      }}
                      className="rounded-full border border-[#eadb96] bg-[#fffbe6] px-2.5 py-0.5 text-[11px] font-bold text-[#5e5018] hover:bg-[#f7eeae]"
                    >
                      + {preset}
                    </button>
                  ))}
                </div>
                <input
                  id="games-input"
                  type="text"
                  value={gamesInput}
                  onChange={(e) => setGamesInput(e.target.value)}
                  placeholder="e.g. beatmania IIDX 22 PENDUAL, DanceDanceRevolution A, BeatStream"
                  className="w-full rounded-xl border border-[#9adcc7] bg-[#f5fdfb] px-3.5 py-2 text-sm text-[#1e292b] focus:border-[#0d7a61] focus:bg-white focus:ring-2 focus:ring-[#aaf2dc] focus:outline-none"
                />
              </div>

              <div className="sm:col-span-2">
                <label
                  htmlFor="banner-url"
                  className="mb-1.5 block text-xs font-bold text-[#0f3d33]"
                >
                  Banner / Jacket Image URL (optional — defaults to Album cover
                  or YouTube thumbnail if blank)
                </label>
                <input
                  id="banner-url"
                  type="url"
                  value={bannerUrl}
                  onChange={(e) => setBannerUrl(e.target.value)}
                  placeholder="https://... (rhythm game jacket, album cover, or custom thumbnail)"
                  className="w-full rounded-xl border border-[#9adcc7] bg-[#f5fdfb] px-3.5 py-2 text-sm text-[#1e292b] focus:border-[#0d7a61] focus:bg-white focus:ring-2 focus:ring-[#aaf2dc] focus:outline-none"
                />
                {(() => {
                  const selectedAlbum = albumId
                    ? albums.find((a) => a.id === albumId)
                    : null;
                  const previewUrl = getSongBannerUrl(
                    bannerUrl,
                    youtubeUrl,
                    selectedAlbum?.cover_url
                  );
                  if (!previewUrl) {
                    return null;
                  }
                  const label = bannerUrl.trim()
                    ? "Custom Image"
                    : selectedAlbum?.cover_url
                      ? "Linked Album Cover Fallback"
                      : "YouTube Thumbnail Fallback";
                  return (
                    <div className="relative mt-2.5 h-16 overflow-hidden rounded-xl border border-[#bfeede] bg-white">
                      <img
                        src={previewUrl}
                        alt="Banner preview"
                        className="h-full w-full object-cover opacity-40"
                      />
                      <div className="absolute inset-0 bg-gradient-to-r from-white/95 via-white/80 to-white/30" />
                      <span className="relative z-10 flex h-full items-center px-3 text-xs font-bold text-[#0f3d33]">
                        Banner Preview ({label})
                      </span>
                    </div>
                  );
                })()}
              </div>
            </div>
          ) : (
            <div className="mt-6">
              <label
                htmlFor="existing-song-select"
                className="mb-1.5 block text-xs font-bold text-[#0f3d33]"
              >
                Select Song <span className="text-[#0d7a61]">*</span>
              </label>
              {existingSongs.length > 0 ? (
                <select
                  id="existing-song-select"
                  value={selectedSongId}
                  onChange={(e) => setSelectedSongId(e.target.value)}
                  className="w-full rounded-xl border border-[#9adcc7] bg-[#f5fdfb] px-3.5 py-2.5 text-sm font-semibold text-[#1e292b] focus:border-[#0d7a61] focus:bg-white focus:ring-2 focus:ring-[#aaf2dc] focus:outline-none"
                >
                  {existingSongs.map((song) => (
                    <option key={song.id} value={song.id}>
                      {song.title_jp}
                      {song.title_en ? ` (${song.title_en})` : ""}
                      {song.producer ? ` — ${song.producer}` : ""}
                    </option>
                  ))}
                </select>
              ) : (
                <p className="rounded-xl border border-[#eadb96] bg-[#fffbe6] p-3 text-xs text-[#5e5018]">
                  No approved songs exist yet. Switch to &ldquo;New Song +
                  Lyrics&rdquo; to submit the first track.
                </p>
              )}
            </div>
          )}

          {/* Translation Metadata */}
          <div className="mt-6 grid gap-4 border-t border-[#e3f8f1] pt-5 sm:grid-cols-2">
            <div>
              <label
                htmlFor="translator-name"
                className="mb-1.5 block text-xs font-bold text-[#0f3d33]"
              >
                Translator Name / Credit
              </label>
              <input
                id="translator-name"
                type="text"
                value={translatorName}
                onChange={(e) => setTranslatorName(e.target.value)}
                placeholder="Your handle or credit"
                className="w-full rounded-xl border border-[#9adcc7] bg-[#f5fdfb] px-3.5 py-2 text-sm text-[#1e292b] focus:border-[#0d7a61] focus:bg-white focus:ring-2 focus:ring-[#aaf2dc] focus:outline-none"
              />
            </div>

            <div>
              <label
                htmlFor="version-label"
                className="mb-1.5 block text-xs font-bold text-[#0f3d33]"
              >
                Translation Version Label
              </label>
              <input
                id="version-label"
                type="text"
                value={versionLabel}
                onChange={(e) => setVersionLabel(e.target.value)}
                placeholder="Standard"
                className="w-full rounded-xl border border-[#9adcc7] bg-[#f5fdfb] px-3.5 py-2 text-sm text-[#1e292b] focus:border-[#0d7a61] focus:bg-white focus:ring-2 focus:ring-[#aaf2dc] focus:outline-none"
              />
            </div>

            <div>
              <label
                htmlFor="translator-url"
                className="mb-1.5 block text-xs font-bold text-[#0f3d33]"
              >
                Translator Profile URL (optional)
              </label>
              <input
                id="translator-url"
                type="url"
                value={translatorUrl}
                onChange={(e) => setTranslatorUrl(e.target.value)}
                placeholder="https://lyricstranslate.com/en/translator/..."
                className="w-full rounded-xl border border-[#9adcc7] bg-[#f5fdfb] px-3.5 py-2 text-sm text-[#1e292b] focus:border-[#0d7a61] focus:bg-white focus:ring-2 focus:ring-[#aaf2dc] focus:outline-none"
              />
            </div>

            <div>
              <label
                htmlFor="source-url"
                className="mb-1.5 block text-xs font-bold text-[#0f3d33]"
              >
                Lyrics Source / Reference URL (optional)
              </label>
              <input
                id="source-url"
                type="url"
                value={sourceUrl}
                onChange={(e) => setSourceUrl(e.target.value)}
                placeholder="https://remywiki.com/..."
                className="w-full rounded-xl border border-[#9adcc7] bg-[#f5fdfb] px-3.5 py-2 text-sm text-[#1e292b] focus:border-[#0d7a61] focus:bg-white focus:ring-2 focus:ring-[#aaf2dc] focus:outline-none"
              />
            </div>

            <div className="sm:col-span-2">
              <label
                htmlFor="song-version"
                className="mb-1.5 block text-xs font-bold text-[#0f3d33]"
              >
                Song Version (e.g. Full, Game, Long)
              </label>
              <div className="flex flex-wrap items-center gap-1.5 pb-2">
                {SONG_VERSION_PRESETS.map((preset) => (
                  <button
                    key={preset}
                    type="button"
                    onClick={() => setSongVersion(preset)}
                    className={`rounded-full border px-3 py-1 text-xs font-bold transition-colors ${
                      songVersion === preset
                        ? "border-[#1e292b] bg-[#aaf2dc] text-[#0f3d33]"
                        : "border-[#c8cdfa] bg-[#eef0ff] text-[#373b78] hover:bg-[#dfe3ff]"
                    }`}
                  >
                    {preset}
                  </button>
                ))}
              </div>
              <input
                id="song-version"
                type="text"
                value={songVersion}
                onChange={(e) => setSongVersion(e.target.value)}
                placeholder="Full"
                className="w-full rounded-xl border border-[#9adcc7] bg-[#f5fdfb] px-3.5 py-2 text-sm text-[#1e292b] focus:border-[#0d7a61] focus:bg-white focus:ring-2 focus:ring-[#aaf2dc] focus:outline-none sm:max-w-xs"
              />
            </div>

            {mode === "existing-song" ? (
              <div className="sm:col-span-2">
                <label
                  htmlFor="version-youtube-url"
                  className="mb-1.5 block text-xs font-bold text-[#0f3d33]"
                >
                  Version-Specific YouTube URL (optional)
                </label>
                <input
                  id="version-youtube-url"
                  type="url"
                  value={versionYoutubeUrl}
                  onChange={(e) => setVersionYoutubeUrl(e.target.value)}
                  placeholder="https://youtu.be/... (only if this version has its own upload)"
                  className="w-full rounded-xl border border-[#9adcc7] bg-[#f5fdfb] px-3.5 py-2 text-sm text-[#1e292b] focus:border-[#0d7a61] focus:bg-white focus:ring-2 focus:ring-[#aaf2dc] focus:outline-none"
                />
              </div>
            ) : null}
          </div>
        </section>

        {/* Paste Bulk Lyrics Helper Box */}
        <section className="mint-card overflow-hidden rounded-2xl">
          <div className="bg-mint-stripe h-1.5 w-full" aria-hidden="true" />
          <div className="bg-[#effbf7]/70 p-5 sm:p-6">
            <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <h2 className="text-base font-bold text-[#1e292b]">
                  2. Paste Bulk Lyrics Helper
                </h2>
                <p className="text-xs text-[#35524c]">
                  Paste multi-line Japanese, Romaji, and English lyrics blocks
                  below and split them line-by-line into the{" "}
                  <code className="font-mono">lines</code> JSONB array.
                </p>
              </div>
              <label className="inline-flex cursor-pointer items-center gap-2 text-xs font-bold text-[#0f3d33] select-none">
                <input
                  type="checkbox"
                  checked={skipBlankLines}
                  onChange={(e) => setSkipBlankLines(e.target.checked)}
                  className="h-4 w-4 rounded border-[#8fd7c1] accent-[#0d7a61]"
                />
                <span>Skip blank lines</span>
              </label>
            </div>

            <div className="mt-4 grid gap-4 md:grid-cols-3">
              <div className="space-y-1.5">
                <div className="flex items-center justify-between text-xs">
                  <label
                    htmlFor="bulk-jp"
                    className="font-jp font-bold text-[#0f3d33]"
                  >
                    Japanese Block (日本語)
                  </label>
                  <span className="rounded bg-white px-2 py-0.5 font-mono text-[11px] font-bold text-[#0d7a61] ring-1 ring-[#9adcc7]">
                    {bulkCounts.jp} {bulkCounts.jp === 1 ? "line" : "lines"}
                  </span>
                </div>
                <textarea
                  id="bulk-jp"
                  rows={7}
                  value={bulkJp}
                  onChange={(e) => setBulkJp(e.target.value)}
                  placeholder={"1行目の歌詞\n2行目の歌詞\n3行目の歌詞"}
                  className="font-jp w-full rounded-xl border border-[#9adcc7] bg-white p-3 text-sm text-[#1e292b] focus:border-[#0d7a61] focus:ring-2 focus:ring-[#aaf2dc] focus:outline-none"
                />
              </div>

              <div className="space-y-1.5">
                <div className="flex items-center justify-between text-xs">
                  <label
                    htmlFor="bulk-romaji"
                    className="font-bold text-[#0f3d33]"
                  >
                    Romaji Block
                  </label>
                  <span className="rounded bg-white px-2 py-0.5 font-mono text-[11px] font-bold text-[#0d7a61] ring-1 ring-[#9adcc7]">
                    {bulkCounts.romaji}{" "}
                    {bulkCounts.romaji === 1 ? "line" : "lines"}
                  </span>
                </div>
                <textarea
                  id="bulk-romaji"
                  rows={7}
                  value={bulkRomaji}
                  onChange={(e) => setBulkRomaji(e.target.value)}
                  placeholder={
                    "Ichigyoume no kashi\nNigyoume no kashi\nSangyoume no kashi"
                  }
                  className="font-romaji w-full rounded-xl border border-[#9adcc7] bg-white p-3 text-sm text-[#1e292b] focus:border-[#0d7a61] focus:ring-2 focus:ring-[#aaf2dc] focus:outline-none"
                />
              </div>

              <div className="space-y-1.5">
                <div className="flex items-center justify-between text-xs">
                  <label
                    htmlFor="bulk-en"
                    className="font-bold text-[#0f3d33]"
                  >
                    English Block
                  </label>
                  <span className="rounded bg-white px-2 py-0.5 font-mono text-[11px] font-bold text-[#0d7a61] ring-1 ring-[#9adcc7]">
                    {bulkCounts.en} {bulkCounts.en === 1 ? "line" : "lines"}
                  </span>
                </div>
                <textarea
                  id="bulk-en"
                  rows={7}
                  value={bulkEn}
                  onChange={(e) => setBulkEn(e.target.value)}
                  placeholder={
                    "First lyric line\nSecond lyric line\nThird lyric line"
                  }
                  className="w-full rounded-xl border border-[#9adcc7] bg-white p-3 text-sm text-[#1e292b] focus:border-[#0d7a61] focus:ring-2 focus:ring-[#aaf2dc] focus:outline-none"
                />
              </div>
            </div>

            <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
              <button
                type="button"
                onClick={handleSplitBulkLyrics}
                className="inline-flex items-center gap-2 rounded-xl border-2 border-[#1e292b] bg-[#aaf2dc] px-4 py-2.5 text-sm font-bold text-[#0f3d33] shadow-[3px_3px_0px_#1e292b] transition-all hover:bg-[#95ead0]"
              >
                <Split className="h-4 w-4" />
                <span>Split into Lines</span>
              </button>

              {bulkNotice ? (
                <p className="text-xs font-bold text-[#0f3d33]">{bulkNotice}</p>
              ) : null}
            </div>
          </div>
        </section>

        {/* Line-by-Line Editor & JSONB Preview */}
        <section className="mint-card rounded-2xl p-5 sm:p-6">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-base font-bold text-[#1e292b]">
                3. Line-by-Line Editor ({draftLines.length})
              </h2>
              <p className="text-xs text-[#4b635e]">
                Edit individual lines or attach optional translator footnotes.
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => setShowJsonPreview((prev) => !prev)}
                className="inline-flex items-center gap-1.5 rounded-lg border border-[#9adcc7] bg-[#f5fdfb] px-3 py-1.5 text-xs font-bold text-[#0f3d33] hover:bg-[#daf9ef]"
              >
                <Code2 className="h-3.5 w-3.5" />
                <span>Preview lines JSONB</span>
                {showJsonPreview ? (
                  <ChevronUp className="h-3.5 w-3.5" />
                ) : (
                  <ChevronDown className="h-3.5 w-3.5" />
                )}
              </button>
              <button
                type="button"
                onClick={() => setDraftLines([createEmptyLine()])}
                className="rounded-lg border border-[#bfeede] bg-white px-3 py-1.5 text-xs font-bold text-[#4b635e] hover:bg-[#daf9ef]"
              >
                Clear All
              </button>
            </div>
          </div>

          {showJsonPreview ? (
            <pre className="mt-4 max-h-72 overflow-auto rounded-xl bg-[#0f2420] p-4 font-mono text-xs text-[#aaf2dc]">
              {JSON.stringify(normalizedPayloadLines, null, 2)}
            </pre>
          ) : null}

          <div className="mt-5 space-y-3">
            {draftLines.map((line, index) => (
              <div
                key={line.id}
                className="rounded-xl border border-[#bfeede] bg-[#f5fdfb] p-4"
              >
                <div className="mb-3 flex items-center justify-between">
                  <span className="font-mono text-xs font-bold text-[#0d7a61]">
                    LINE {String(index + 1).padStart(2, "0")}
                  </span>
                  <button
                    type="button"
                    onClick={() => removeDraftLine(line.id)}
                    aria-label={`Remove line ${index + 1}`}
                    className="inline-flex items-center gap-1 rounded-md px-2 py-1 text-xs font-bold text-[#4b635e] hover:bg-[#daf9ef] hover:text-[#0f3d33]"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                    <span>Remove</span>
                  </button>
                </div>

                <div className="grid gap-3 md:grid-cols-2">
                  <div>
                    <label className="mb-1 block text-[11px] font-bold uppercase tracking-wider text-[#4b635e]">
                      Japanese
                    </label>
                    <input
                      type="text"
                      value={line.jp}
                      onChange={(e) =>
                        updateDraftLine(line.id, "jp", e.target.value)
                      }
                      placeholder="日本語"
                      className="font-jp w-full rounded-lg border border-[#9adcc7] bg-white px-3 py-2 text-sm text-[#1e292b] focus:border-[#0d7a61] focus:outline-none"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-[11px] font-bold uppercase tracking-wider text-[#4b635e]">
                      Romaji
                    </label>
                    <input
                      type="text"
                      value={line.romaji}
                      onChange={(e) =>
                        updateDraftLine(line.id, "romaji", e.target.value)
                      }
                      placeholder="Romaji"
                      className="font-romaji w-full rounded-lg border border-[#9adcc7] bg-white px-3 py-2 text-sm text-[#1e292b] focus:border-[#0d7a61] focus:outline-none"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-[11px] font-bold uppercase tracking-wider text-[#4b635e]">
                      English
                    </label>
                    <input
                      type="text"
                      value={line.en}
                      onChange={(e) =>
                        updateDraftLine(line.id, "en", e.target.value)
                      }
                      placeholder="English translation"
                      className="w-full rounded-lg border border-[#9adcc7] bg-white px-3 py-2 text-sm text-[#1e292b] focus:border-[#0d7a61] focus:outline-none"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-[11px] font-bold uppercase tracking-wider text-[#4b635e]">
                      Footnotes (optional)
                    </label>
                    <input
                      type="text"
                      value={line.note}
                      onChange={(e) =>
                        updateDraftLine(line.id, "note", e.target.value)
                      }
                      placeholder="Wordplay or cultural note..."
                      className="w-full rounded-lg border border-[#9adcc7] bg-white px-3 py-2 text-sm text-[#1e292b] focus:border-[#0d7a61] focus:outline-none"
                    />
                  </div>
                </div>
              </div>
            ))}
          </div>

          <button
            type="button"
            onClick={() =>
              setDraftLines((prev) => [...prev, createEmptyLine()])
            }
            className="mt-4 inline-flex items-center gap-1.5 rounded-xl border border-[#9adcc7] bg-white px-4 py-2 text-xs font-bold text-[#0f3d33] hover:bg-[#daf9ef]"
          >
            <Plus className="h-3.5 w-3.5" />
            <span>Add Line</span>
          </button>
        </section>

        {/* Feedback & Submit Button */}
        {submitError ? (
          <div
            role="alert"
            className="flex items-start gap-2.5 rounded-2xl border border-[#eadb96] bg-[#fffbe6] p-4 text-sm text-[#5e5018]"
          >
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-[#8a7013]" />
            <p>{submitError}</p>
          </div>
        ) : null}

        {submitSuccess ? (
          <div
            role="status"
            className="mint-card flex flex-col gap-3 rounded-2xl bg-[#effbf7] p-5 text-sm text-[#0f3d33] sm:flex-row sm:items-center sm:justify-between"
          >
            <div className="flex items-start gap-2.5">
              <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-[#0d7a61]" />
              <p className="font-semibold">{submitSuccess}</p>
            </div>
            <Link
              href="/"
              className="shrink-0 rounded-xl border border-[#1e292b] bg-[#aaf2dc] px-3.5 py-2 text-xs font-bold text-[#0f3d33] hover:bg-[#95ead0]"
            >
              Back to Directory
            </Link>
          </div>
        ) : null}

        <div className="flex flex-wrap items-center justify-between gap-4">
          <p className="text-xs text-[#4b635e]">
            Ready payload:{" "}
            <strong className="text-[#0f3d33]">
              {normalizedPayloadLines.length}
            </strong>{" "}
            non-empty {normalizedPayloadLines.length === 1 ? "line" : "lines"}
          </p>

          <button
            type="submit"
            disabled={submitting}
            className="inline-flex items-center gap-2 rounded-xl border-2 border-[#1e292b] bg-[#aaf2dc] px-6 py-3 text-sm font-extrabold text-[#0f3d33] shadow-[3px_3px_0px_#1e292b] transition-all hover:translate-x-[1px] hover:translate-y-[1px] hover:bg-[#95ead0] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#0d7a61] disabled:opacity-50"
          >
            <Send className="h-4 w-4" />
            <span>
              {submitting ? "Submitting..." : "Submit as Pending Review"}
            </span>
          </button>
        </div>
      </form>
    </div>
  );
}
