import Link from "next/link";
import { notFound } from "next/navigation";
import {
  ArrowLeft,
  Calendar,
  Disc3,
  ExternalLink,
  Gamepad2,
  Library,
  PlusCircle,
  ShieldCheck,
  Tag,
  Video,
} from "lucide-react";
import { createClient } from "@/lib/supabase/server";
import { getServerAuthState } from "@/lib/supabase/admin";
import { getSongBannerUrl, getYouTubeVideoId } from "@/lib/youtube";
import { LyricsViewer } from "@/components/LyricsViewer";

export const dynamic = "force-dynamic";

interface SongDetailPageProps {
  params: Promise<{ slug: string }>;
}

export default async function SongDetailPage({ params }: SongDetailPageProps) {
  const { slug } = await params;
  const supabase = await createClient();
  const { isAdmin } = await getServerAuthState(supabase);

  let songQuery = supabase.from("songs").select("*").eq("slug", slug);
  if (!isAdmin) {
    songQuery = songQuery.eq("status", "approved");
  }

  const { data: song, error: songError } = await songQuery.maybeSingle();

  if (songError) {
    return (
      <div className="mint-card rounded-2xl p-6 text-sm text-[#1e292b]">
        <p className="font-bold">Failed to load song details.</p>
        <p className="mt-1 text-[#4b635e]">{songError.message}</p>
      </div>
    );
  }

  if (!song) {
    notFound();
  }

  let translationsQuery = supabase
    .from("translations")
    .select("*")
    .eq("song_id", song.id)
    .order("created_at", { ascending: true });
  if (!isAdmin) {
    translationsQuery = translationsQuery.eq("status", "approved");
  }

  const [translationsResult, albumResult] = await Promise.all([
    translationsQuery,
    song.album_id
      ? supabase
          .from("albums")
          .select("*")
          .eq("id", song.album_id)
          .maybeSingle()
      : Promise.resolve({ data: null }),
  ]);

  const translations = translationsResult.data ?? [];
  const album = albumResult.data;

  const hasVideo = Boolean(
    getYouTubeVideoId(song.youtube_url) ||
      translations.some((t) => Boolean(getYouTubeVideoId(t.youtube_url)))
  );
  const headerBanner = getSongBannerUrl(
    song.banner_url,
    song.youtube_url,
    album?.cover_url
  );
  const displayTitle = song.title_en || song.title_jp;

  return (
    <div className="space-y-8">
      {/* Breadcrumb */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Link
          href="/"
          className="inline-flex items-center gap-1.5 rounded-xl border border-[#bfeede] bg-white px-3.5 py-2 text-xs font-bold text-[#0f3d33] transition-colors hover:bg-[#daf9ef]"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          <span>Back to Directory</span>
        </Link>

        <div className="flex flex-wrap items-center gap-2">
          {isAdmin ? (
            <Link
              href={`/admin?song=${encodeURIComponent(song.id)}`}
              className="inline-flex items-center gap-1.5 rounded-xl border border-[#1e292b] bg-[#0f3d33] px-3.5 py-2 text-xs font-bold text-[#aaf2dc] hover:bg-[#175548]"
            >
              <ShieldCheck className="h-3.5 w-3.5" />
              <span>Edit in Admin</span>
            </Link>
          ) : null}
          {hasVideo ? (
            <a
              href="#video-player"
              className="inline-flex items-center gap-1.5 rounded-xl border border-[#9adcc7] bg-[#dff9f0] px-3.5 py-2 text-xs font-bold text-[#0f3d33] hover:bg-[#aaf2dc]"
            >
              <Video className="h-3.5 w-3.5" />
              <span>Jump to Video</span>
            </a>
          ) : null}
          <Link
            href={`/submit?song=${encodeURIComponent(song.slug)}`}
            className="inline-flex items-center gap-1.5 rounded-xl border border-[#1e292b] bg-[#aaf2dc] px-3.5 py-2 text-xs font-bold text-[#0f3d33] shadow-[2px_2px_0px_#1e292b] transition-transform hover:-translate-y-0.5"
          >
            <PlusCircle className="h-3.5 w-3.5" />
            <span>Add Translation</span>
          </Link>
        </div>
      </div>

      {isAdmin && song.status !== "approved" ? (
        <div className="rounded-2xl border border-[#eadb96] bg-[#fffbe6] px-4 py-3 text-xs font-bold text-[#5e5018]">
          Admin Preview: This song currently has status{" "}
          <code className="font-mono uppercase">{song.status}</code> and is
          hidden from public visitors.
        </div>
      ) : null}

      {/* Song Header Card with half-transparent fading banner */}
      <section className="mint-card relative overflow-hidden rounded-2xl">
        <div
          className="bg-mint-stripe relative z-10 h-2 w-full"
          aria-hidden="true"
        />

        {headerBanner ? (
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 z-0 overflow-hidden"
          >
            <img
              src={headerBanner}
              alt=""
              className="h-full w-full object-cover object-center opacity-25"
            />
            <div className="absolute inset-0 bg-gradient-to-r from-white/95 via-white/85 to-white/40" />
          </div>
        ) : null}

        <div className="relative z-10 space-y-4 p-6 sm:p-8">
          <div className="inline-flex items-center gap-2 rounded-full border border-[#9adcc7] bg-[#effbf7]/95 px-3 py-1 font-mono text-[11px] font-bold uppercase tracking-wider text-[#0d7a61]">
            <span>Liner Notes</span>
            <span>·</span>
            <span>{song.slug}</span>
          </div>

          <h1 className="font-jp text-2xl font-extrabold tracking-tight text-[#1e292b] sm:text-3xl">
            {song.title_jp}
          </h1>

          <div className="space-y-1">
            {song.title_en ? (
              <p className="text-lg font-bold text-[#0f3d33] sm:text-xl">
                {song.title_en}
              </p>
            ) : null}
            {song.title_romaji ? (
              <p className="font-romaji text-sm font-medium text-[#35524c] sm:text-base">
                {song.title_romaji}
              </p>
            ) : null}
          </div>

          <div className="flex flex-wrap items-center gap-2.5 pt-2 text-xs font-bold">
            {song.producer ? (
              <span className="inline-flex items-center gap-1.5 rounded-lg border border-[#9adcc7] bg-[#aaf2dc]/80 px-3 py-1.5 text-[#0f3d33] backdrop-blur-xs">
                <Disc3 className="h-3.5 w-3.5" />
                <span>Producer: {song.producer}</span>
              </span>
            ) : null}
            {album ? (
              <span className="inline-flex items-center gap-2 rounded-lg border border-[#9adcc7] bg-white/95 px-2.5 py-1 text-[#0f3d33] backdrop-blur-xs">
                {album.cover_url ? (
                  <img
                    src={album.cover_url}
                    alt={`${album.title} cover`}
                    className="h-5 w-5 rounded object-cover"
                  />
                ) : (
                  <Library className="h-3.5 w-3.5 text-[#0d7a61]" />
                )}
                <span>Album: {album.title}</span>
                {album.discogs_url ? (
                  <a
                    href={album.discogs_url}
                    target="_blank"
                    rel="noopener noreferrer"
                    aria-label={`View ${album.title} on Discogs`}
                    className="text-[#0d7a61] hover:text-[#0f3d33]"
                  >
                    <ExternalLink className="h-3 w-3" />
                  </a>
                ) : null}
              </span>
            ) : null}
            {song.circle ? (
              <span className="inline-flex items-center gap-1.5 rounded-lg border border-[#bfeede] bg-white/90 px-3 py-1.5 text-[#35524c] backdrop-blur-xs">
                <Tag className="h-3.5 w-3.5 text-[#0d7a61]" />
                <span>Circle: {song.circle}</span>
              </span>
            ) : null}
            {song.release_year ? (
              <span className="inline-flex items-center gap-1.5 rounded-lg border border-[#bfeede] bg-white/90 px-3 py-1.5 font-mono text-[#35524c] backdrop-blur-xs">
                <Calendar className="h-3.5 w-3.5 text-[#0d7a61]" />
                <span>{song.release_year}</span>
              </span>
            ) : null}
          </div>

          {song.games && song.games.length > 0 ? (
            <div className="flex flex-wrap items-center gap-2 pt-1">
              <span className="inline-flex items-center gap-1 text-[11px] font-extrabold uppercase tracking-wider text-[#5e5018]">
                <Gamepad2 className="h-3.5 w-3.5" />
                <span>Featured in Games:</span>
              </span>
              {song.games.map((game) => (
                <span
                  key={game}
                  className="rounded-lg border border-[#eadb96] bg-[#fffbe6]/95 px-2.5 py-1 text-xs font-bold text-[#5e5018]"
                >
                  {game}
                </span>
              ))}
            </div>
          ) : null}
        </div>
      </section>

      {/* Interactive Video Sync + Lyrics Viewer */}
      <LyricsViewer
        songSlug={song.slug}
        songTitle={displayTitle}
        youtubeUrl={song.youtube_url}
        translations={translations}
        isAdmin={isAdmin}
      />
    </div>
  );
}
