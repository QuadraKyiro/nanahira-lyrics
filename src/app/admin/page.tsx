import type { Metadata } from "next";
import { createClient } from "@/lib/supabase/server";
import { getServerAuthState } from "@/lib/supabase/admin";
import { AdminDashboard } from "@/components/AdminDashboard";
import { AdminGate } from "@/components/AdminGate";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Admin Moderation",
};

interface AdminPageProps {
  searchParams: Promise<{ song?: string }>;
}

export default async function AdminPage({ searchParams }: AdminPageProps) {
  const { song: initialSongId } = await searchParams;
  const supabase = await createClient();
  const { email, isAdmin } = await getServerAuthState(supabase);

  if (!isAdmin || !email) {
    return <AdminGate signedInEmail={email} />;
  }

  const [songsResult, translationsResult, albumsResult] = await Promise.all([
    supabase
      .from("songs")
      .select("*")
      .order("created_at", { ascending: false }),
    supabase
      .from("translations")
      .select("*")
      .order("created_at", { ascending: false }),
    supabase
      .from("albums")
      .select("*")
      .order("release_year", { ascending: false, nullsFirst: false })
      .order("title", { ascending: true }),
  ]);

  if (songsResult.error || translationsResult.error) {
    return (
      <div className="mint-card rounded-2xl p-6 text-sm text-[#1e292b]">
        <p className="font-bold">Failed to load moderation data.</p>
        <p className="mt-1 text-[#4b635e]">
          {songsResult.error?.message || translationsResult.error?.message}
        </p>
      </div>
    );
  }

  return (
    <AdminDashboard
      initialSongs={songsResult.data ?? []}
      initialTranslations={translationsResult.data ?? []}
      initialAlbums={albumsResult.data ?? []}
      initialSongId={initialSongId}
      adminEmail={email}
    />
  );
}
