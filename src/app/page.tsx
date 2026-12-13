import { createClient } from "@/lib/supabase/server";
import { SongDirectory } from "@/components/SongDirectory";

export const dynamic = "force-dynamic";

export default async function HomePage() {
  const supabase = await createClient();

  const [songsResult, translationsResult] = await Promise.all([
    supabase
      .from("songs")
      .select("*")
      .eq("status", "approved")
      .order("release_year", { ascending: false, nullsFirst: false })
      .order("title_en", { ascending: true }),
    supabase.from("translations").select("song_id").eq("status", "approved"),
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
  for (const row of translationsResult.data ?? []) {
    translationCounts[row.song_id] = (translationCounts[row.song_id] ?? 0) + 1;
  }

  return (
    <SongDirectory
      songs={songsResult.data ?? []}
      translationCounts={translationCounts}
    />
  );
}
