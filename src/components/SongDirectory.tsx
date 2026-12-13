"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import {
  ArrowRight,
  Disc3,
  ExternalLink,
  FileText,
  Filter,
  Layers,
  PlayCircle,
  PlusCircle,
  Search,
  Sparkles,
  Video,
  X,
} from "lucide-react";
import type { SongRow } from "@/types/database";
import {
  getSongBannerUrl,
  getYouTubeThumbnailUrl,
  getYouTubeVideoId,
} from "@/lib/youtube";

interface SongDirectoryProps {
  songs: SongRow[];
  translationCounts: Record<string, number>;
  songVersions: Record<string, string[]>;
}

export function SongDirectory({
  songs,
  translationCounts,
  songVersions,
}: SongDirectoryProps) {
  const [searchQuery, setSearchQuery] = useState("");
  const [selectedProducer, setSelectedProducer] = useState("ALL");

  const producers = useMemo(() => {
    const unique = new Set<string>();
    for (const song of songs) {
      if (song.producer && song.producer.trim()) {
        unique.add(song.producer.trim());
      }
    }
    return Array.from(unique).sort((a, b) => a.localeCompare(b));
  }, [songs]);

  const linkedVideos = useMemo(
    () =>
      songs
        .map((song) => ({
          song,
          videoId: getYouTubeVideoId(song.youtube_url),
          thumbnailUrl: getYouTubeThumbnailUrl(song.youtube_url),
        }))
        .filter(
          (
            item
          ): item is {
            song: SongRow;
            videoId: string;
            thumbnailUrl: string;
          } => Boolean(item.videoId && item.thumbnailUrl)
        ),
    [songs]
  );

  const filteredSongs = useMemo(() => {
    const query = searchQuery.trim().toLowerCase();

    return songs.filter((song) => {
      if (selectedProducer !== "ALL") {
        if ((song.producer ?? "").trim() !== selectedProducer) {
          return false;
        }
      }

      if (!query) {
        return true;
      }

      const haystacks = [
        song.title_jp,
        song.title_romaji ?? "",
        song.title_en ?? "",
        song.producer ?? "",
        song.circle ?? "",
      ];

      return haystacks.some((field) => field.toLowerCase().includes(query));
    });
  }, [songs, searchQuery, selectedProducer]);

  const hasActiveFilters =
    searchQuery.trim().length > 0 || selectedProducer !== "ALL";

  function clearFilters() {
    setSearchQuery("");
    setSelectedProducer("ALL");
  }

  return (
    <div className="space-y-8">
      {/* Confetto Mint Liner-Notes Hero */}
      <section className="mint-card overflow-hidden rounded-2xl">
        <div className="bg-mint-stripe h-2 w-full" aria-hidden="true" />
        <div className="flex flex-col justify-between gap-6 p-6 sm:p-8 md:flex-row md:items-end">
          <div className="max-w-2xl space-y-3">
            <div className="inline-flex items-center gap-1.5 rounded-full border border-[#8fd7c1] bg-[#effbf7] px-3 py-1 text-xs font-bold text-[#0f3d33]">
              <Sparkles className="h-3.5 w-3.5 text-[#0d7a61]" />
              <span className="font-jp">収録歌詞インデックス</span>
              <span>·</span>
              <span>Nanahira Track Archive</span>
            </div>
            <h1 className="text-2xl font-extrabold tracking-tight text-[#1e292b] sm:text-3xl">
              <span className="font-jp text-[#0d7a61]">ななひら</span> Lyrics,
              Romaji &amp; Liner Notes
            </h1>
            <p className="text-sm leading-relaxed text-[#35524c] sm:text-base">
              Side-by-side Japanese, Romaji, and English lyrics with translator
              footnotes and linked YouTube video sync.
            </p>
          </div>

          <div className="flex shrink-0 flex-wrap items-center gap-3">
            <div className="rounded-xl border border-[#9adcc7] bg-[#f5fdfb] px-3.5 py-2 text-center">
              <div className="font-mono text-lg font-bold text-[#0f3d33]">
                {songs.length}
              </div>
              <div className="font-mono text-[10px] font-bold uppercase tracking-wider text-[#4b635e]">
                {songs.length === 1 ? "Track" : "Tracks"}
              </div>
            </div>
            <div className="rounded-xl border border-[#9adcc7] bg-[#f5fdfb] px-3.5 py-2 text-center">
              <div className="font-mono text-lg font-bold text-[#0f3d33]">
                {producers.length}
              </div>
              <div className="font-mono text-[10px] font-bold uppercase tracking-wider text-[#4b635e]">
                {producers.length === 1 ? "Producer" : "Producers"}
              </div>
            </div>
            <div className="rounded-xl border border-[#9adcc7] bg-[#f5fdfb] px-3.5 py-2 text-center">
              <div className="font-mono text-lg font-bold text-[#0f3d33]">
                {linkedVideos.length}
              </div>
              <div className="font-mono text-[10px] font-bold uppercase tracking-wider text-[#4b635e]">
                {linkedVideos.length === 1 ? "Video" : "Videos"}
              </div>
            </div>
            <Link
              href="/submit"
              className="inline-flex items-center gap-2 rounded-xl border-2 border-[#1e292b] bg-[#aaf2dc] px-4 py-3 text-sm font-bold text-[#0f3d33] shadow-[3px_3px_0px_#1e292b] transition-all hover:translate-x-[1px] hover:translate-y-[1px] hover:bg-[#95ead0] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#0d7a61]"
            >
              <PlusCircle className="h-4 w-4" />
              <span>Contribute Lyrics</span>
            </Link>
          </div>
        </div>
      </section>

      {/* Search & Filter Bar */}
      <section
        aria-label="Search and filter songs"
        className="mint-card space-y-4 rounded-2xl p-4 sm:p-5"
      >
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
          <div className="relative flex-1">
            <Search className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-[#4b635e]" />
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search Japanese (日本語), Romaji, English title, or circle..."
              aria-label="Search songs by Japanese, Romaji, or English title"
              className="w-full rounded-xl border border-[#9adcc7] bg-[#f5fdfb] py-2.5 pr-9 pl-10 text-sm text-[#1e292b] placeholder:text-[#6b8680] focus:border-[#0d7a61] focus:bg-white focus:ring-2 focus:ring-[#aaf2dc] focus:outline-none"
            />
            {searchQuery ? (
              <button
                type="button"
                onClick={() => setSearchQuery("")}
                aria-label="Clear search query"
                className="absolute top-1/2 right-2.5 -translate-y-1/2 rounded-md p-1 text-[#4b635e] hover:bg-[#daf9ef] hover:text-[#0f3d33]"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            ) : null}
          </div>

          <div className="flex items-center gap-2 sm:w-64">
            <div className="relative flex-1">
              <Filter className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-[#4b635e]" />
              <select
                value={selectedProducer}
                onChange={(e) => setSelectedProducer(e.target.value)}
                aria-label="Filter by producer"
                className="w-full appearance-none rounded-xl border border-[#9adcc7] bg-[#f5fdfb] py-2.5 pr-8 pl-9 text-sm font-semibold text-[#1e292b] focus:border-[#0d7a61] focus:bg-white focus:ring-2 focus:ring-[#aaf2dc] focus:outline-none"
              >
                <option value="ALL">All Producers ({producers.length})</option>
                {producers.map((producer) => (
                  <option key={producer} value={producer}>
                    {producer}
                  </option>
                ))}
              </select>
            </div>
          </div>
        </div>

        {/* Producer Quick Pills + Result Count */}
        <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
          <div className="flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              onClick={() => setSelectedProducer("ALL")}
              className={`rounded-full border px-3 py-1 text-xs font-bold transition-colors ${
                selectedProducer === "ALL"
                  ? "border-[#1e292b] bg-[#aaf2dc] text-[#0f3d33]"
                  : "border-[#bfeede] bg-[#f5fdfb] text-[#35524c] hover:bg-[#daf9ef]"
              }`}
            >
              All
            </button>
            {producers.map((producer) => (
              <button
                key={producer}
                type="button"
                onClick={() =>
                  setSelectedProducer(
                    selectedProducer === producer ? "ALL" : producer
                  )
                }
                className={`rounded-full border px-3 py-1 text-xs font-bold transition-colors ${
                  selectedProducer === producer
                    ? "border-[#1e292b] bg-[#aaf2dc] text-[#0f3d33]"
                    : "border-[#bfeede] bg-[#f5fdfb] text-[#35524c] hover:bg-[#daf9ef]"
                }`}
              >
                {producer}
              </button>
            ))}
          </div>

          <div className="flex items-center gap-3 text-xs text-[#4b635e]">
            <span>
              Showing{" "}
              <strong className="text-[#0f3d33]">{filteredSongs.length}</strong>{" "}
              of {songs.length}
            </span>
            {hasActiveFilters ? (
              <button
                type="button"
                onClick={clearFilters}
                className="font-bold text-[#0d7a61] hover:underline"
              >
                Reset filters
              </button>
            ) : null}
          </div>
        </div>
      </section>

      {/* Song Grid */}
      {filteredSongs.length > 0 ? (
        <section
          aria-label="Song results"
          className="grid gap-4 sm:grid-cols-2"
        >
          {filteredSongs.map((song, idx) => {
            const count = translationCounts[song.id] ?? 0;
            const versions = songVersions[song.id] ?? [];
            const displayMainTitle = song.title_en || song.title_jp;
            const hasVideo = Boolean(getYouTubeVideoId(song.youtube_url));
            const bannerSrc = getSongBannerUrl(
              song.banner_url,
              song.youtube_url
            );

            return (
              <Link
                key={song.id}
                href={`/songs/${song.slug}`}
                className="mint-card group relative flex flex-col justify-between overflow-hidden rounded-2xl p-5 transition-all hover:-translate-y-0.5 hover:border-[#0d7a61] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#0d7a61]"
              >
                {/* Half-transparent fading banner backdrop (custom banner or YouTube thumbnail fallback) */}
                {bannerSrc ? (
                  <div
                    aria-hidden="true"
                    className="pointer-events-none absolute inset-0 z-0 overflow-hidden"
                  >
                    <img
                      src={bannerSrc}
                      alt=""
                      loading="lazy"
                      className="h-full w-full object-cover object-center opacity-35 transition-transform duration-500 group-hover:scale-105"
                    />
                    <div className="absolute inset-0 bg-gradient-to-r from-white/95 via-white/82 to-white/35" />
                  </div>
                ) : null}

                <div className="relative z-10 space-y-3">
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="rounded-md bg-[#effbf7]/95 px-2 py-0.5 font-mono text-[10px] font-bold tracking-wider text-[#0d7a61] ring-1 ring-[#bfeede]">
                        NO.{String(idx + 1).padStart(2, "0")}
                      </span>
                      {versions.map((ver) => (
                        <span
                          key={ver}
                          className="inline-flex items-center gap-1 rounded-md bg-[#eef0ff]/95 px-2 py-0.5 font-mono text-[10px] font-bold text-[#373b78] ring-1 ring-[#c8cdfa]"
                        >
                          <Layers className="h-2.5 w-2.5" />
                          {ver}
                        </span>
                      ))}
                    </div>

                    {song.release_year ? (
                      <span className="rounded-lg bg-[#fffbe6]/95 px-2.5 py-0.5 font-mono text-xs font-bold text-[#5e5018] ring-1 ring-[#eadb96]">
                        {song.release_year}
                      </span>
                    ) : null}
                  </div>

                  <div className="min-w-0 space-y-1">
                    <p className="font-jp truncate text-lg font-extrabold text-[#1e292b] group-hover:text-[#0d7a61]">
                      {song.title_jp}
                    </p>
                    <h2 className="truncate text-base font-bold text-[#0f3d33]">
                      {displayMainTitle}
                    </h2>
                    {song.title_romaji ? (
                      <p className="font-romaji truncate text-xs font-medium text-[#35524c]">
                        {song.title_romaji}
                      </p>
                    ) : null}
                  </div>

                  <div className="flex flex-wrap items-center gap-2 pt-1 text-xs">
                    {song.producer ? (
                      <span className="inline-flex items-center gap-1 rounded-lg bg-[#aaf2dc]/85 px-2.5 py-1 font-bold text-[#0f3d33] ring-1 ring-[#8fd7c1] backdrop-blur-xs">
                        <Disc3 className="h-3 w-3" />
                        {song.producer}
                      </span>
                    ) : null}
                    {song.circle ? (
                      <span className="rounded-lg bg-white/90 px-2.5 py-1 font-semibold text-[#35524c] ring-1 ring-[#bfeede] backdrop-blur-xs">
                        {song.circle}
                      </span>
                    ) : null}
                  </div>
                </div>

                <div className="relative z-10 mt-5 flex items-center justify-between border-t border-[#d8f3ea] pt-3.5 text-xs">
                  <div className="flex items-center gap-3 text-[#35524c]">
                    <span className="inline-flex items-center gap-1 rounded-md bg-white/75 px-1.5 py-0.5 font-semibold text-[#1e292b]">
                      <FileText className="h-3.5 w-3.5 text-[#0d7a61]" />
                      {count} {count === 1 ? "translation" : "translations"}
                    </span>
                    {hasVideo ? (
                      <span className="inline-flex items-center gap-1 rounded-full bg-[#dff9f0]/95 px-2 py-0.5 font-bold text-[#0d7a61] ring-1 ring-[#9adcc7]">
                        <PlayCircle className="h-3.5 w-3.5" />
                        Synced MV
                      </span>
                    ) : null}
                  </div>

                  <span className="inline-flex items-center gap-1 rounded-lg bg-white/85 px-2 py-0.5 font-bold text-[#0f3d33] transition-transform group-hover:translate-x-0.5 group-hover:bg-[#aaf2dc]">
                    <span>Read lyrics</span>
                    <ArrowRight className="h-3.5 w-3.5" />
                  </span>
                </div>
              </Link>
            );
          })}
        </section>
      ) : (
        <section className="mint-card rounded-2xl border-dashed p-10 text-center">
          <p className="text-base font-bold text-[#1e292b]">
            No matching songs found
          </p>
          <p className="mt-1 text-sm text-[#4b635e]">
            {songs.length === 0
              ? "There are no approved songs in the archive yet."
              : "Try adjusting your search query or clearing the producer filter."}
          </p>
          <div className="mt-5 flex justify-center gap-3">
            {hasActiveFilters ? (
              <button
                type="button"
                onClick={clearFilters}
                className="rounded-xl border border-[#9adcc7] bg-white px-4 py-2 text-sm font-bold text-[#0f3d33] hover:bg-[#daf9ef]"
              >
                Clear filters
              </button>
            ) : null}
            <Link
              href="/submit"
              className="rounded-xl border-2 border-[#1e292b] bg-[#aaf2dc] px-4 py-2 text-sm font-bold text-[#0f3d33] shadow-[3px_3px_0px_#1e292b] hover:bg-[#95ead0]"
            >
              Submit a Song
            </Link>
          </div>
        </section>
      )}

      {/* Linked YouTube Videos Section */}
      {linkedVideos.length > 0 ? (
        <section
          aria-label="Linked YouTube Videos"
          className="mint-card overflow-hidden rounded-2xl"
        >
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#dff9f0] bg-[#effbf7] px-5 py-4 sm:px-6">
            <div className="flex items-center gap-2">
              <span className="flex h-8 w-8 items-center justify-center rounded-xl border border-[#1e292b]/20 bg-[#aaf2dc] text-[#0f3d33]">
                <Video className="h-4 w-4" />
              </span>
              <div>
                <h2 className="text-base font-extrabold text-[#1e292b]">
                  Linked YouTube Videos
                </h2>
                <p className="text-xs text-[#4b635e]">
                  Watch the linked MV or upload directly alongside synced
                  lyrics.
                </p>
              </div>
            </div>
            <span className="rounded-full bg-[#aaf2dc] px-3 py-1 font-mono text-xs font-bold text-[#0f3d33]">
              {linkedVideos.length}{" "}
              {linkedVideos.length === 1 ? "VIDEO" : "VIDEOS"}
            </span>
          </div>

          <div className="grid gap-4 p-5 sm:grid-cols-2 sm:p-6">
            {linkedVideos.map(({ song, thumbnailUrl }) => (
              <div
                key={`yt-${song.id}`}
                className="group overflow-hidden rounded-xl border border-[#bfeede] bg-[#f5fdfb] transition-colors hover:border-[#0d7a61]"
              >
                <Link
                  href={`/songs/${song.slug}#video-player`}
                  className="relative block aspect-video overflow-hidden bg-[#0f2420]"
                >
                  <img
                    src={thumbnailUrl}
                    alt={`${song.title_en || song.title_jp} YouTube thumbnail`}
                    className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-105"
                  />
                  <div className="absolute inset-0 flex items-center justify-center bg-black/20 transition-colors group-hover:bg-black/35">
                    <span className="inline-flex items-center gap-1.5 rounded-full border-2 border-[#1e292b] bg-[#aaf2dc] px-3.5 py-1.5 text-xs font-extrabold text-[#0f3d33] shadow-[2px_2px_0px_#1e292b]">
                      <PlayCircle className="h-4 w-4" />
                      <span>Play &amp; Sync Lyrics</span>
                    </span>
                  </div>
                </Link>

                <div className="flex items-center justify-between gap-3 p-3.5">
                  <div className="min-w-0">
                    <p className="font-jp truncate text-sm font-bold text-[#1e292b]">
                      {song.title_jp}
                    </p>
                    <p className="truncate text-xs text-[#4b635e]">
                      {song.producer ? `${song.producer} · ` : ""}
                      {song.circle ?? "YouTube Link"}
                    </p>
                  </div>
                  {song.youtube_url ? (
                    <a
                      href={song.youtube_url}
                      target="_blank"
                      rel="noopener noreferrer"
                      aria-label={`Open ${song.title_jp} on YouTube`}
                      className="inline-flex shrink-0 items-center gap-1 rounded-lg border border-[#9adcc7] bg-white px-2.5 py-1.5 text-xs font-bold text-[#0f3d33] hover:bg-[#aaf2dc]"
                    >
                      <span>YouTube</span>
                      <ExternalLink className="h-3 w-3" />
                    </a>
                  ) : null}
                </div>
              </div>
            ))}
          </div>
        </section>
      ) : null}
    </div>
  );
}
