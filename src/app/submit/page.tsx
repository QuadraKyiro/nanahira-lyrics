import { createClient } from "@/lib/supabase/server";
import { SubmitLyricsForm } from "@/components/SubmitLyricsForm";

export const dynamic = "force-dynamic";

interface SubmitPageProps {
  searchParams: Promise<{ song?: string }>;
}

export default async function SubmitPage({ searchParams }: SubmitPageProps) {
  const { song: preselectedSlug } = await searchParams;
  const supabase = await createClient();

  const { data: songs } = await supabase
    .from("songs")
    .select("id, slug, title_jp, title_romaji, title_en, producer")
    .eq("status", "approved")
    .order("title_en", { ascending: true, nullsFirst: false });

  return (
    <SubmitLyricsForm
      existingSongs={songs ?? []}
      initialSongSlug={preselectedSlug}
    />
  );
}
