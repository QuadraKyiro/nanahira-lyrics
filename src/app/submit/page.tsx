import { createClient } from "@/lib/supabase/server";
import { SubmitLyricsForm } from "@/components/SubmitLyricsForm";

export const dynamic = "force-dynamic";

interface SubmitPageProps {
  searchParams: Promise<{ song?: string }>;
}

export default async function SubmitPage({ searchParams }: SubmitPageProps) {
  const { song: preselectedSlug } = await searchParams;
  const supabase = await createClient();

  const [songsResult, albumsResult] = await Promise.all([
    supabase
      .from("songs")
      .select("id, slug, title_jp, title_romaji, title_en, producer")
      .eq("status", "approved")
      .order("title_en", { ascending: true, nullsFirst: false }),
    supabase
      .from("albums")
      .select("id, title, release_year, label, cover_url")
      .order("release_year", { ascending: false, nullsFirst: false })
      .order("title", { ascending: true }),
  ]);

  return (
    <SubmitLyricsForm
      existingSongs={songsResult.data ?? []}
      albums={albumsResult.data ?? []}
      initialSongSlug={preselectedSlug}
    />
  );
}
