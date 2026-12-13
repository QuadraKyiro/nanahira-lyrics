import type { Metadata } from "next";
import Link from "next/link";
import {
  ExternalLink,
  Globe,
  Heart,
  Languages,
  MessageCircle,
  Music,
  PlayCircle,
  PlusCircle,
  Sparkles,
  Tv,
  User,
} from "lucide-react";
import { CopyHandleButton } from "@/components/CopyHandleButton";
import { createClient } from "@/lib/supabase/server";
import { getSafeExternalUrl } from "@/lib/youtube";
import { parseTranslationCredits } from "@/types/database";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Credits",
  description:
    "Credits for Nanahira (ななひら), archive creator quadrakyiro, and community lyric translators.",
};

const NANAHIRA_SOCIALS = [
  {
    label: "Official Website",
    handle: "nanahira.jp",
    href: "https://nanahira.jp/",
    icon: Globe,
  },
  {
    label: "YouTube",
    handle: "@Nanahira_Confetto",
    href: "https://www.youtube.com/@Nanahira_Confetto",
    icon: PlayCircle,
  },
  {
    label: "Niconico",
    handle: "user/2524526",
    href: "https://www.nicovideo.jp/user/2524526",
    icon: Tv,
  },
  {
    label: "X / Twitter",
    handle: "@nanahira",
    href: "https://x.com/nanahira",
    icon: ExternalLink,
  },
];

interface ContributorEntry {
  name: string;
  url: string | null;
  versions: Set<string>;
  songs: Map<string, { slug: string; title_jp: string }>;
}

export default async function CreditsPage() {
  const supabase = await createClient();

  const [translationsResult, songsResult] = await Promise.all([
    supabase
      .from("translations")
      .select(
        "song_id, translator_name, translator_url, version_label, song_version, credits"
      )
      .eq("status", "approved"),
    supabase
      .from("songs")
      .select("id, slug, title_jp, title_en")
      .eq("status", "approved"),
  ]);

  const songById = new Map(
    (songsResult.data ?? []).map((song) => [song.id, song])
  );

  const contributorsMap = new Map<string, ContributorEntry>();

  const registerContributor = (
    name: string,
    rawUrl: string | null | undefined,
    tag: string,
    parentSong: { id: string; slug: string; title_jp: string } | undefined
  ) => {
    const trimmedName = name.trim();
    if (!trimmedName || trimmedName === "Sample Archive") {
      return;
    }

    const existing = contributorsMap.get(trimmedName) ?? {
      name: trimmedName,
      url: null,
      versions: new Set<string>(),
      songs: new Map<string, { slug: string; title_jp: string }>(),
    };

    const safeUrl = getSafeExternalUrl(rawUrl);
    if (safeUrl && !existing.url) {
      existing.url = safeUrl;
    }

    existing.versions.add(tag);

    if (parentSong) {
      existing.songs.set(parentSong.id, {
        slug: parentSong.slug,
        title_jp: parentSong.title_jp,
      });
    }

    contributorsMap.set(trimmedName, existing);
  };

  for (const row of translationsResult.data ?? []) {
    const parentSong = songById.get(row.song_id);
    const structuredCredits = parseTranslationCredits(row.credits);

    if (structuredCredits.length > 0) {
      for (const credit of structuredCredits) {
        // Maintainer quadrakyiro already has a dedicated spotlight card above.
        if (credit.name.trim().toLowerCase() === "quadrakyiro") {
          continue;
        }
        registerContributor(credit.name, credit.url, credit.role, parentSong);
      }
      continue;
    }

    if (row.translator_name) {
      registerContributor(
        row.translator_name,
        row.translator_url,
        row.song_version || "Full",
        parentSong
      );
    }
  }

  const contributors = Array.from(contributorsMap.values()).sort((a, b) =>
    a.name.localeCompare(b.name)
  );

  return (
    <div className="space-y-8">
      {/* Page Title */}
      <section className="space-y-2">
        <div className="inline-flex items-center gap-1.5 rounded-full border border-[#8fd7c1] bg-[#effbf7] px-3 py-1 text-xs font-bold text-[#0f3d33]">
          <Heart className="h-3.5 w-3.5 text-[#0d7a61]" />
          <span>Credits &amp; Attributions</span>
        </div>
        <h1 className="text-2xl font-extrabold tracking-tight text-[#1e292b] sm:text-3xl">
          Archive Credits
        </h1>
        <p className="max-w-2xl text-sm leading-relaxed text-[#35524c]">
          Celebrating Nanahira&apos;s music and the translators, romanizers, and
          fans who help make these lyrics accessible across languages.
        </p>
      </section>

      {/* 1. Featured Spotlight — Nanahira */}
      <section
        aria-label="Nanahira featured artist credits"
        className="mint-card overflow-hidden rounded-2xl"
      >
        <div className="bg-mint-stripe h-2.5 w-full" aria-hidden="true" />
        <div className="space-y-6 p-6 sm:p-8">
          <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
            <div className="flex items-start gap-4">
              <div className="flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl border-2 border-[#1e292b] bg-[#aaf2dc] text-[#0f3d33] shadow-[3px_3px_0px_#1e292b]">
                <Music className="h-7 w-7" />
              </div>
              <div className="space-y-1">
                <div className="inline-flex items-center gap-1.5 rounded-full bg-[#aaf2dc] px-2.5 py-0.5 text-[11px] font-extrabold uppercase tracking-wider text-[#0f3d33]">
                  <Sparkles className="h-3 w-3" />
                  <span>Featured Artist</span>
                </div>
                <h2 className="font-jp text-2xl font-extrabold text-[#1e292b] sm:text-3xl">
                  ななひら{" "}
                  <span className="text-lg font-bold text-[#0d7a61] sm:text-xl">
                    (Nanahira)
                  </span>
                </h2>
                <p className="text-sm font-medium text-[#35524c]">
                  Vocalist · Independent Circle{" "}
                  <span className="font-bold text-[#0f3d33]">Confetto</span>
                </p>
              </div>
            </div>
          </div>

          <p className="max-w-3xl text-sm leading-relaxed text-[#2d403d]">
            All songs, vocals, and original Japanese lyric works archived on
            this site belong to Nanahira and their respective composers,
            producers, and circles. Please support her directly through her
            official channels below:
          </p>

          <div className="grid gap-3 sm:grid-cols-2">
            {NANAHIRA_SOCIALS.map((social) => {
              const Icon = social.icon;
              return (
                <a
                  key={social.href}
                  href={social.href}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="group flex items-center justify-between gap-3 rounded-xl border border-[#9adcc7] bg-[#f5fdfb] p-4 transition-all hover:-translate-y-0.5 hover:border-[#1e292b] hover:bg-[#aaf2dc]/50 hover:shadow-[3px_3px_0px_#1e292b]"
                >
                  <div className="flex items-center gap-3">
                    <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-[#9adcc7] bg-white text-[#0d7a61] group-hover:border-[#1e292b] group-hover:bg-[#aaf2dc] group-hover:text-[#0f3d33]">
                      <Icon className="h-5 w-5" />
                    </span>
                    <div>
                      <p className="text-xs font-bold uppercase tracking-wider text-[#4b635e]">
                        {social.label}
                      </p>
                      <p className="font-mono text-sm font-bold text-[#1e292b]">
                        {social.handle}
                      </p>
                    </div>
                  </div>
                  <ExternalLink className="h-4 w-4 text-[#0d7a61]" />
                </a>
              );
            })}
          </div>
        </div>
      </section>

      {/* 2. Archive Creator — quadrakyiro */}
      <section
        aria-label="Archive creator quadrakyiro"
        className="mint-card rounded-2xl p-6 sm:p-8"
      >
        <div className="flex flex-col gap-5 sm:flex-row sm:items-start sm:justify-between">
          <div className="flex items-start gap-3.5">
            <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-[#9adcc7] bg-[#dff9f0] text-[#0f3d33]">
              <User className="h-5 w-5" />
            </span>
            <div className="space-y-1">
              <span className="font-mono text-[11px] font-bold uppercase tracking-wider text-[#0d7a61]">
                Archive Maintainer &amp; Creator
              </span>
              <h2 className="text-xl font-extrabold text-[#1e292b]">
                quadrakyiro
              </h2>
              <p className="text-sm text-[#35524c]">
                Site builder &amp; curator. Reach out if you spot a lyric error,
                want to add synced timestamps, or need a submission approved.
              </p>
            </div>
          </div>
        </div>

        <div className="mt-5 grid gap-3 sm:grid-cols-3">
          <a
            href="https://www.youtube.com/@quadrakyiro"
            target="_blank"
            rel="noopener noreferrer"
            className="flex items-center justify-between gap-2 rounded-xl border border-[#bfeede] bg-[#f5fdfb] p-3.5 transition-colors hover:border-[#0d7a61] hover:bg-[#dff9f0]"
          >
            <div className="flex items-center gap-2.5">
              <PlayCircle className="h-4.5 w-4.5 text-[#0d7a61]" />
              <div>
                <p className="text-[11px] font-bold uppercase tracking-wider text-[#4b635e]">
                  YouTube
                </p>
                <p className="font-mono text-xs font-bold text-[#1e292b]">
                  @quadrakyiro
                </p>
              </div>
            </div>
            <ExternalLink className="h-3.5 w-3.5 text-[#0d7a61]" />
          </a>

          <a
            href="https://x.com/quadrakyiro1"
            target="_blank"
            rel="noopener noreferrer"
            className="flex items-center justify-between gap-2 rounded-xl border border-[#bfeede] bg-[#f5fdfb] p-3.5 transition-colors hover:border-[#0d7a61] hover:bg-[#dff9f0]"
          >
            <div className="flex items-center gap-2.5">
              <ExternalLink className="h-4.5 w-4.5 text-[#0d7a61]" />
              <div>
                <p className="text-[11px] font-bold uppercase tracking-wider text-[#4b635e]">
                  X / Twitter
                </p>
                <p className="font-mono text-xs font-bold text-[#1e292b]">
                  @quadrakyiro1
                </p>
              </div>
            </div>
            <ExternalLink className="h-3.5 w-3.5 text-[#0d7a61]" />
          </a>

          <div className="flex items-center justify-between gap-2 rounded-xl border border-[#bfeede] bg-[#f5fdfb] p-3.5">
            <div className="flex items-center gap-2.5">
              <MessageCircle className="h-4.5 w-4.5 text-[#0d7a61]" />
              <div>
                <p className="text-[11px] font-bold uppercase tracking-wider text-[#4b635e]">
                  Discord Contact
                </p>
                <p className="font-mono text-xs font-bold text-[#1e292b]">
                  quadrakyir0
                </p>
              </div>
            </div>
            <CopyHandleButton value="quadrakyir0" />
          </div>
        </div>
      </section>

      {/* 3. Contributors & Translators (dynamically sourced from approved translations) */}
      <section aria-label="Contributors and Translators" className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-lg font-extrabold text-[#1e292b]">
              Contributors &amp; Translators ({contributors.length})
            </h2>
            <p className="text-xs text-[#4b635e]">
              Community translators credited across approved archive entries.
            </p>
          </div>
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          {contributors.map((contributor) => (
            <div
              key={contributor.name}
              className="mint-card flex flex-col justify-between rounded-2xl p-5"
            >
              <div className="space-y-3">
                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-center gap-2.5">
                    <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#aaf2dc] text-[#0f3d33]">
                      <Languages className="h-4.5 w-4.5" />
                    </span>
                    <div>
                      <h3 className="text-base font-extrabold text-[#1e292b]">
                        {contributor.name}
                      </h3>
                      <p className="text-xs font-semibold text-[#0d7a61]">
                        {contributor.songs.size}{" "}
                        {contributor.songs.size === 1 ? "song" : "songs"} ·{" "}
                        {Array.from(contributor.versions).join(", ")}
                      </p>
                    </div>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-1.5">
                  {Array.from(contributor.songs.values()).map((song) => (
                    <Link
                      key={song.slug}
                      href={`/songs/${song.slug}`}
                      className="font-jp rounded-lg border border-[#9adcc7] bg-[#effbf7] px-2.5 py-1 text-xs font-bold text-[#0f3d33] hover:bg-[#aaf2dc]"
                    >
                      {song.title_jp}
                    </Link>
                  ))}
                </div>
              </div>

              {contributor.url ? (
                <div className="mt-4 border-t border-[#e3f8f1] pt-3">
                  <a
                    href={contributor.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1.5 text-xs font-bold text-[#0d7a61] hover:underline"
                  >
                    <span>Translator Profile</span>
                    <ExternalLink className="h-3.5 w-3.5" />
                  </a>
                </div>
              ) : null}
            </div>
          ))}

          <div className="mint-card flex flex-col justify-between rounded-2xl border-dashed bg-[#f5fdfb]/80 p-5">
            <div className="space-y-2">
              <h3 className="text-base font-extrabold text-[#1e292b]">
                Want to contribute?
              </h3>
              <p className="text-xs leading-relaxed text-[#4b635e]">
                Submit your own Romanization or English translation with
                footnotes and your profile link via the submission form to be
                credited here.
              </p>
            </div>
            <div className="mt-4">
              <Link
                href="/submit"
                className="inline-flex items-center gap-1.5 rounded-xl border-2 border-[#1e292b] bg-[#aaf2dc] px-3.5 py-2 text-xs font-bold text-[#0f3d33] shadow-[2px_2px_0px_#1e292b] hover:bg-[#95ead0]"
              >
                <PlusCircle className="h-3.5 w-3.5" />
                <span>Submit Lyrics</span>
              </Link>
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}
