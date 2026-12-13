import { createClient } from "@/lib/supabase/server";
import { SongDirectory } from "@/components/SongDirectory";

export const dynamic = "force-dynamic";

export default async function HomePage() {
  const supabase = await createClient();

  const [songsResult, translationsResult, albumsResult] = await Promise.all([
    supabase
      .from("songs")
      .select("*")
      .eq("status", "approved")
      .order("release_year", { ascending: false, nullsFirst: false })
      .order("title_en", { ascending: true }),
    supabase
      .from("translations")
      .select("song_id, song_version")
      .eq("status", "approved"),
    supabase
      .from("albums")
      .select("*")
      .order("release_year", { ascending: false, nullsFirst: false })
      .order("title", { ascending: true }),
  ]);

  if (songsResult.error) {
    return (
      <div className="mint-card rounded-2xl p-6 text-sm text-[#1e292b]">
        <p className="font-bold">Unable to load songs from Supabase.</p>
        <p className="mt-1 text-[#4b635e]">{songsResult.error.message}</p>
      </div>
    );
  }

  const translationCounts: Record<string, number> = {};
  const versionSets: Record<string, Set<string>> = {};

  for (const row of translationsResult.data ?? []) {
    translationCounts[row.song_id] = (translationCounts[row.song_id] ?? 0) + 1;
    if (!versionSets[row.song_id]) {
      versionSets[row.song_id] = new Set();
    }
    const ver = row.song_version?.trim() || "Full";
    versionSets[row.song_id].add(ver);
  }

  const songVersions: Record<string, string[]> = {};
  for (const [songId, set] of Object.entries(versionSets)) {
    songVersions[songId] = Array.from(set);
  }

  return (
    <SongDirectory
      songs={songsResult.data ?? []}
      albums={albumsResult.data ?? []}
      translationCounts={translationCounts}
      songVersions={songVersions}
    />
  );
}
