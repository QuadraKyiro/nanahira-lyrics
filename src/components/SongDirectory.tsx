"use client";

import Link from "next/link";
import { useMemo, useRef, useState } from "react";
import {
  ArrowRight,
  ChevronDown,
  ChevronUp,
  Disc3,
  ExternalLink,
  FileText,
  Filter,
  Gamepad2,
  Layers,
  Library,
  PlayCircle,
  PlusCircle,
  Search,
  Sparkles,
  UserCheck,
  Video,
  X,
} from "lucide-react";
import type { AlbumRow, SongRow } from "@/types/database";
import {
  getSongBannerUrl,
  getYouTubeThumbnailUrl,
  getYouTubeVideoId,
} from "@/lib/youtube";

interface SongDirectoryProps {
  songs: SongRow[];
  albums: AlbumRow[];
  translationCounts: Record<string, number>;
  songVersions: Record<string, string[]>;
  songTranslators: Record<string, string[]>;
}

export function SongDirectory({
  songs,
  albums,
  translationCounts,
  songVersions,
  songTranslators,
}: SongDirectoryProps) {
  const [searchQuery, setSearchQuery] = useState("");
  const [selectedProducer, setSelectedProducer] = useState("ALL");
  const [selectedAlbumId, setSelectedAlbumId] = useState("ALL");
  const [selectedGame, setSelectedGame] = useState("ALL");
  const [albumSearchQuery, setAlbumSearchQuery] = useState("");
  const [showAllAlbums, setShowAllAlbums] = useState(false);

  const directorySectionRef = useRef<HTMLElement>(null);

  const albumById = useMemo(() => {
    const map = new Map<string, AlbumRow>();
    for (const album of albums) {
      map.set(album.id, album);
    }
    return map;
  }, [albums]);

  const songCountByAlbum = useMemo(() => {
    const counts: Record<string, number> = {};
    for (const song of songs) {
      if (song.album_id) {
        counts[song.album_id] = (counts[song.album_id] ?? 0) + 1;
      }
    }
    return counts;
  }, [songs]);

  const sortedAlbumsForDropdown = useMemo(() => {
    return [...albums].sort((a, b) => {
      const aCount = songCountByAlbum[a.id] ?? 0;
      const bCount = songCountByAlbum[b.id] ?? 0;
      if ((aCount > 0) !== (bCount > 0)) {
        return aCount > 0 ? -1 : 1;
      }
      return (b.release_year ?? 0) - (a.release_year ?? 0);
    });
  }, [albums, songCountByAlbum]);

  const allGames = useMemo(() => {
    const unique = new Set<string>();
    for (const song of songs) {
      for (const game of song.games ?? []) {
        if (game.trim()) {
          unique.add(game.trim());
        }
      }
    }
    return Array.from(unique).sort((a, b) => a.localeCompare(b));
  }, [songs]);

  const filteredAlbums = useMemo(() => {
    const q = albumSearchQuery.trim().toLowerCase();
    if (!q) {
      return albums;
    }
    return albums.filter((album) =>
      [
        album.title,
        album.label ?? "",
        album.artist ?? "",
        String(album.release_year ?? ""),
      ].some((field) => field.toLowerCase().includes(q))
    );
  }, [albums, albumSearchQuery]);

  const displayedAlbums = useMemo(() => {
    if (showAllAlbums || albumSearchQuery.trim().length > 0) {
      return filteredAlbums;
    }
    return filteredAlbums.slice(0, 12);
  }, [filteredAlbums, showAllAlbums, albumSearchQuery]);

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

      if (selectedAlbumId !== "ALL") {
        if (song.album_id !== selectedAlbumId) {
          return false;
        }
      }

      if (selectedGame !== "ALL") {
        if (!(song.games ?? []).includes(selectedGame)) {
          return false;
        }
      }

      if (!query) {
        return true;
      }

      const linkedAlbum = song.album_id ? albumById.get(song.album_id) : null;
      const translators = songTranslators[song.id] ?? [];
      const haystacks = [
        song.title_jp,
        song.title_romaji ?? "",
        song.title_en ?? "",
        song.producer ?? "",
        song.circle ?? "",
        linkedAlbum?.title ?? "",
        ...(song.games ?? []),
        ...translators,
      ];

      return haystacks.some((field) => field.toLowerCase().includes(query));
    });
  }, [
    songs,
    searchQuery,
    selectedProducer,
    selectedAlbumId,
    selectedGame,
    albumById,
    songTranslators,
  ]);

  const hasActiveFilters =
    searchQuery.trim().length > 0 ||
    selectedProducer !== "ALL" ||
    selectedAlbumId !== "ALL" ||
    selectedGame !== "ALL";

  function clearFilters() {
    setSearchQuery("");
    setSelectedProducer("ALL");
    setSelectedAlbumId("ALL");
    setSelectedGame("ALL");
  }

  function handleSelectAlbumFromDiscography(albumId: string) {
    setSelectedAlbumId((prev) => (prev === albumId ? "ALL" : albumId));
    directorySectionRef.current?.scrollIntoView({
      behavior: "smooth",
      block: "start",
    });
  }

  const activeAlbum =
    selectedAlbumId !== "ALL" ? albumById.get(selectedAlbumId) ?? null : null;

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
              credits, rhythm game appearances, album sorting, and YouTube sync.
            </p>
          </div>

          <div className="flex shrink-0 flex-wrap items-center gap-2.5">
            <div className="rounded-xl border border-[#9adcc7] bg-[#f5fdfb] px-3 py-2 text-center">
              <div className="font-mono text-lg font-bold text-[#0f3d33]">
                {songs.length}
              </div>
              <div className="font-mono text-[10px] font-bold uppercase tracking-wider text-[#4b635e]">
                {songs.length === 1 ? "Track" : "Tracks"}
              </div>
            </div>
            <div className="rounded-xl border border-[#9adcc7] bg-[#f5fdfb] px-3 py-2 text-center">
              <div className="font-mono text-lg font-bold text-[#0f3d33]">
                {albums.length}
              </div>
              <div className="font-mono text-[10px] font-bold uppercase tracking-wider text-[#4b635e]">
                {albums.length === 1 ? "Album" : "Albums"}
              </div>
            </div>
            <div className="rounded-xl border border-[#9adcc7] bg-[#f5fdfb] px-3 py-2 text-center">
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
        ref={directorySectionRef}
        aria-label="Search and filter songs"
        className="mint-card space-y-4 rounded-2xl p-4 sm:p-5"
      >
        <div className="grid gap-3 md:grid-cols-2 lg:grid-cols-[1fr_11.5rem_12.5rem_12.5rem]">
          <div className="relative md:col-span-2 lg:col-span-1">
            <Search className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-[#4b635e]" />
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search title, album, game, or translator..."
              aria-label="Search songs by Japanese, Romaji, English title, album, game, or translator"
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

          <div className="relative">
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

          <div className="relative">
            <Library className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-[#4b635e]" />
            <select
              value={selectedAlbumId}
              onChange={(e) => setSelectedAlbumId(e.target.value)}
              aria-label="Filter by album"
              className="w-full appearance-none rounded-xl border border-[#9adcc7] bg-[#f5fdfb] py-2.5 pr-8 pl-9 text-sm font-semibold text-[#1e292b] focus:border-[#0d7a61] focus:bg-white focus:ring-2 focus:ring-[#aaf2dc] focus:outline-none"
            >
              <option value="ALL">All Albums ({albums.length})</option>
              {sortedAlbumsForDropdown.map((album) => {
                const sc = songCountByAlbum[album.id] ?? 0;
                return (
                  <option key={album.id} value={album.id}>
                    {album.title}
                    {album.release_year ? ` (${album.release_year})` : ""}
                    {sc > 0 ? ` [${sc}]` : ""}
                  </option>
                );
              })}
            </select>
          </div>

          <div className="relative">
            <Gamepad2 className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-[#4b635e]" />
            <select
              value={selectedGame}
              onChange={(e) => setSelectedGame(e.target.value)}
              aria-label="Filter by game"
              className="w-full appearance-none rounded-xl border border-[#9adcc7] bg-[#f5fdfb] py-2.5 pr-8 pl-9 text-sm font-semibold text-[#1e292b] focus:border-[#0d7a61] focus:bg-white focus:ring-2 focus:ring-[#aaf2dc] focus:outline-none"
            >
              <option value="ALL">All Games ({allGames.length})</option>
              {allGames.map((game) => (
                <option key={game} value={game}>
                  {game}
                </option>
              ))}
            </select>
          </div>
        </div>

        {/* Producer Quick Pills + Active Filter Chips + Result Count */}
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

            {activeAlbum ? (
              <button
                type="button"
                onClick={() => setSelectedAlbumId("ALL")}
                className="inline-flex items-center gap-1 rounded-full border border-[#1e292b] bg-[#0f3d33] px-3 py-1 text-xs font-bold text-[#aaf2dc]"
              >
                <Library className="h-3 w-3" />
                <span>Album: {activeAlbum.title}</span>
                <X className="h-3 w-3" />
              </button>
            ) : null}

            {selectedGame !== "ALL" ? (
              <button
                type="button"
                onClick={() => setSelectedGame("ALL")}
                className="inline-flex items-center gap-1 rounded-full border border-[#1e292b] bg-[#0f3d33] px-3 py-1 text-xs font-bold text-[#aaf2dc]"
              >
                <Gamepad2 className="h-3 w-3" />
                <span>Game: {selectedGame}</span>
                <X className="h-3 w-3" />
              </button>
            ) : null}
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
            const translators = songTranslators[song.id] ?? [];
            const games = song.games ?? [];
            const linkedAlbum = song.album_id
              ? albumById.get(song.album_id)
              : null;
            const displayMainTitle = song.title_en || song.title_jp;
            const hasVideo = Boolean(getYouTubeVideoId(song.youtube_url));
            const bannerSrc = getSongBannerUrl(
              song.banner_url,
              song.youtube_url,
              linkedAlbum?.cover_url
            );

            return (
              <Link
                key={song.id}
                href={`/songs/${song.slug}`}
                className="mint-card group relative flex flex-col justify-between overflow-hidden rounded-2xl p-5 transition-all hover:-translate-y-0.5 hover:border-[#0d7a61] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#0d7a61]"
              >
                {/* Half-transparent fading banner backdrop */}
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

                  <div className="flex flex-wrap items-center gap-1.5 pt-1 text-xs">
                    {song.producer ? (
                      <span className="inline-flex items-center gap-1 rounded-lg bg-[#aaf2dc]/85 px-2.5 py-1 font-bold text-[#0f3d33] ring-1 ring-[#8fd7c1] backdrop-blur-xs">
                        <Disc3 className="h-3 w-3" />
                        {song.producer}
                      </span>
                    ) : null}
                    {linkedAlbum ? (
                      <span className="inline-flex max-w-[190px] items-center gap-1 truncate rounded-lg bg-white/90 px-2.5 py-1 font-semibold text-[#0f3d33] ring-1 ring-[#9adcc7] backdrop-blur-xs">
                        <Library className="h-3 w-3 shrink-0 text-[#0d7a61]" />
                        <span className="truncate">{linkedAlbum.title}</span>
                      </span>
                    ) : null}
                    {games.slice(0, 2).map((game) => (
                      <span
                        key={game}
                        className="inline-flex max-w-[195px] items-center gap-1 truncate rounded-lg bg-[#fffbe6]/95 px-2 py-1 text-[11px] font-bold text-[#5e5018] ring-1 ring-[#eadb96]"
                      >
                        <Gamepad2 className="h-3 w-3 shrink-0" />
                        <span className="truncate">{game}</span>
                      </span>
                    ))}
                    {games.length > 2 ? (
                      <span className="rounded-lg bg-white/90 px-2 py-1 font-mono text-[10px] font-bold text-[#5e5018] ring-1 ring-[#eadb96]">
                        +{games.length - 2} games
                      </span>
                    ) : null}
                  </div>

                  {translators.length > 0 ? (
                    <div className="flex items-center gap-1.5 text-xs font-semibold text-[#0f3d33]">
                      <UserCheck className="h-3.5 w-3.5 shrink-0 text-[#0d7a61]" />
                      <span className="truncate">
                        Translated by {translators.join(", ")}
                      </span>
                    </div>
                  ) : null}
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
              : "Try adjusting your search query or clearing your producer, album, or game filter."}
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

      {/* Albums Discography Section (Discogs Releases) */}
      {albums.length > 0 ? (
        <section
          aria-label="Albums Discography"
          className="mint-card overflow-hidden rounded-2xl"
        >
          <div className="flex flex-col justify-between gap-3 border-b border-[#dff9f0] bg-[#effbf7] px-5 py-4 sm:flex-row sm:items-center sm:px-6">
            <div className="flex items-center gap-2.5">
              <span className="flex h-8 w-8 items-center justify-center rounded-xl border border-[#1e292b]/20 bg-[#aaf2dc] text-[#0f3d33]">
                <Library className="h-4 w-4" />
              </span>
              <div>
                <h2 className="text-base font-extrabold text-[#1e292b]">
                  <span className="font-jp">収録アルバム</span> · Nanahira
                  Discography
                </h2>
                <p className="text-xs text-[#4b635e]">
                  Click any album cover to filter tracks in the directory above.
                </p>
              </div>
            </div>

            <div className="flex items-center gap-2">
              <div className="relative">
                <Search className="pointer-events-none absolute top-1/2 left-2.5 h-3.5 w-3.5 -translate-y-1/2 text-[#4b635e]" />
                <input
                  type="search"
                  value={albumSearchQuery}
                  onChange={(e) => setAlbumSearchQuery(e.target.value)}
                  placeholder="Filter albums..."
                  aria-label="Filter albums in discography"
                  className="w-44 rounded-lg border border-[#9adcc7] bg-white py-1.5 pr-2.5 pl-8 text-xs text-[#1e292b] focus:border-[#0d7a61] focus:outline-none sm:w-52"
                />
              </div>
              <span className="rounded-full bg-[#aaf2dc] px-2.5 py-1 font-mono text-xs font-bold text-[#0f3d33]">
                {albums.length}
              </span>
            </div>
          </div>

          <div className="p-5 sm:p-6">
            <div className="grid grid-cols-2 gap-3.5 sm:grid-cols-3 md:grid-cols-4">
              {displayedAlbums.map((album) => {
                const linkedCount = songCountByAlbum[album.id] ?? 0;
                const isSelected = selectedAlbumId === album.id;

                return (
                  <div
                    key={album.id}
                    className={`group flex flex-col justify-between overflow-hidden rounded-xl border transition-all ${
                      isSelected
                        ? "border-2 border-[#1e292b] bg-[#effbf7] shadow-[3px_3px_0px_#aaf2dc]"
                        : "border-[#bfeede] bg-[#f5fdfb] hover:border-[#0d7a61]"
                    }`}
                  >
                    <button
                      type="button"
                      onClick={() => handleSelectAlbumFromDiscography(album.id)}
                      className="flex flex-1 flex-col text-left focus:outline-none"
                    >
                      <div className="relative aspect-square w-full overflow-hidden bg-[#dff9f0]">
                        {album.cover_url ? (
                          <img
                            src={album.cover_url}
                            alt={`${album.title} album cover`}
                            loading="lazy"
                            className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-105"
                          />
                        ) : (
                          <div className="flex h-full w-full items-center justify-center text-[#0d7a61]">
                            <Disc3 className="h-10 w-10 opacity-40" />
                          </div>
                        )}
                        {album.release_year ? (
                          <span className="absolute top-2 left-2 rounded-md bg-[#1e292b]/85 px-2 py-0.5 font-mono text-[10px] font-bold text-[#aaf2dc]">
                            {album.release_year}
                          </span>
                        ) : null}
                        {linkedCount > 0 ? (
                          <span className="absolute right-2 bottom-2 rounded-full border border-[#1e292b] bg-[#aaf2dc] px-2 py-0.5 font-mono text-[10px] font-extrabold text-[#0f3d33]">
                            {linkedCount} {linkedCount === 1 ? "song" : "songs"}
                          </span>
                        ) : null}
                      </div>

                      <div className="space-y-0.5 p-2.5">
                        <p className="font-jp line-clamp-2 text-xs font-extrabold text-[#1e292b] group-hover:text-[#0d7a61]">
                          {album.title}
                        </p>
                        {album.label ? (
                          <p className="truncate text-[11px] text-[#4b635e]">
                            {album.label}
                          </p>
                        ) : null}
                      </div>
                    </button>

                    {album.discogs_url ? (
                      <div className="border-t border-[#e3f8f1] px-2.5 py-1.5">
                        <a
                          href={album.discogs_url}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1 text-[10px] font-bold text-[#0d7a61] hover:underline"
                        >
                          <span>Discogs</span>
                          <ExternalLink className="h-2.5 w-2.5" />
                        </a>
                      </div>
                    ) : null}
                  </div>
                );
              })}
            </div>

            {filteredAlbums.length > 12 &&
            albumSearchQuery.trim().length === 0 ? (
              <div className="mt-5 flex justify-center">
                <button
                  type="button"
                  onClick={() => setShowAllAlbums((prev) => !prev)}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-[#9adcc7] bg-white px-4 py-2 text-xs font-bold text-[#0f3d33] hover:bg-[#aaf2dc]"
                >
                  {showAllAlbums ? (
                    <>
                      <ChevronUp className="h-4 w-4" />
                      <span>Show fewer albums</span>
                    </>
                  ) : (
                    <>
                      <ChevronDown className="h-4 w-4" />
                      <span>Show all {filteredAlbums.length} albums</span>
                    </>
                  )}
                </button>
              </div>
            ) : null}
          </div>
        </section>
      ) : null}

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
