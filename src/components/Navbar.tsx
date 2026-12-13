"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import {
  Heart,
  LogOut,
  Music2,
  PlusCircle,
  ShieldCheck,
  UserCheck,
} from "lucide-react";
import { createClient } from "@/lib/supabase/client";

export function Navbar() {
  const pathname = usePathname();
  const [userEmail, setUserEmail] = useState<string | null>(null);
  const [isAdmin, setIsAdmin] = useState(false);
  const [signingOut, setSigningOut] = useState(false);

  useEffect(() => {
    const supabase = createClient();

    let active = true;
    supabase.auth.getUser().then(({ data }) => {
      if (active) {
        setUserEmail(data.user?.email ?? null);
        setIsAdmin(data.user?.app_metadata?.role === "admin");
      }
    });

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((_event, session) => {
      setUserEmail(session?.user?.email ?? null);
      setIsAdmin(session?.user?.app_metadata?.role === "admin");
    });

    return () => {
      active = false;
      subscription.unsubscribe();
    };
  }, []);

  async function handleSignOut() {
    setSigningOut(true);
    try {
      const supabase = createClient();
      await supabase.auth.signOut();
      setUserEmail(null);
      setIsAdmin(false);
    } finally {
      setSigningOut(false);
    }
  }

  const isDirectoryActive = pathname === "/" || pathname.startsWith("/songs");
  const isCreditsActive = pathname.startsWith("/credits");
  const isSubmitActive = pathname.startsWith("/submit");
  const isAdminActive = pathname.startsWith("/admin");

  return (
    <header className="sticky top-0 z-50 border-b border-[#bfeede] bg-[#f5fdfb]/95 backdrop-blur-md">
      <div className="mx-auto flex max-w-5xl items-center justify-between gap-3 px-4 py-3 sm:px-6">
        <Link
          href="/"
          className="group flex items-center gap-3 rounded-xl focus:outline-none focus-visible:ring-2 focus-visible:ring-[#0d7a61]"
        >
          <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-[#1e292b]/20 bg-[#aaf2dc] text-[#0f3d33] shadow-[2px_2px_0px_#1e292b] transition-transform group-hover:-translate-y-0.5">
            <Music2 className="h-4.5 w-4.5" />
          </span>
          <span className="flex flex-col">
            <span className="font-jp text-sm font-bold tracking-tight text-[#1e292b] sm:text-base">
              ななひら歌詞アーカイブ
            </span>
            <span className="font-mono text-[10px] font-medium uppercase tracking-widest text-[#0d7a61]">
              Nanahira Lyrics · Confetto Mint
            </span>
          </span>
        </Link>

        <nav
          aria-label="Primary navigation"
          className="flex items-center gap-1.5 sm:gap-2"
        >
          <Link
            href="/"
            className={`rounded-xl px-3 py-1.5 text-sm font-bold transition-all focus:outline-none focus-visible:ring-2 focus-visible:ring-[#0d7a61] ${
              isDirectoryActive
                ? "border border-[#1e292b]/20 bg-[#aaf2dc] text-[#0f3d33] shadow-[2px_2px_0px_#1e292b]"
                : "text-[#35524c] hover:bg-[#daf9ef] hover:text-[#0f3d33]"
            }`}
          >
            Directory
          </Link>

          <Link
            href="/credits"
            className={`inline-flex items-center gap-1 rounded-xl px-3 py-1.5 text-sm font-bold transition-all focus:outline-none focus-visible:ring-2 focus-visible:ring-[#0d7a61] ${
              isCreditsActive
                ? "border border-[#1e292b]/20 bg-[#aaf2dc] text-[#0f3d33] shadow-[2px_2px_0px_#1e292b]"
                : "text-[#35524c] hover:bg-[#daf9ef] hover:text-[#0f3d33]"
            }`}
          >
            <Heart className="h-3.5 w-3.5" />
            <span>Credits</span>
          </Link>

          <Link
            href="/submit"
            className={`inline-flex items-center gap-1.5 rounded-xl px-3 py-1.5 text-sm font-bold transition-all focus:outline-none focus-visible:ring-2 focus-visible:ring-[#0d7a61] ${
              isSubmitActive
                ? "border border-[#1e292b] bg-[#aaf2dc] text-[#0f3d33] shadow-[2px_2px_0px_#1e292b]"
                : "border border-[#8fd7c1] bg-white text-[#0f3d33] hover:bg-[#daf9ef]"
            }`}
          >
            <PlusCircle className="h-3.5 w-3.5" />
            <span>Submit</span>
          </Link>

          {isAdmin ? (
            <Link
              href="/admin"
              className={`inline-flex items-center gap-1.5 rounded-xl px-3 py-1.5 text-sm font-bold transition-all focus:outline-none focus-visible:ring-2 focus-visible:ring-[#0d7a61] ${
                isAdminActive
                  ? "border border-[#1e292b] bg-[#0f3d33] text-[#aaf2dc] shadow-[2px_2px_0px_#aaf2dc]"
                  : "border border-[#1e292b]/25 bg-[#dff9f0] text-[#0f3d33] hover:bg-[#aaf2dc]"
              }`}
            >
              <ShieldCheck className="h-3.5 w-3.5" />
              <span>Admin</span>
            </Link>
          ) : null}

          {userEmail ? (
            <div className="ml-1 hidden items-center gap-2 border-l border-[#bfeede] pl-3 sm:flex">
              <span
                className="inline-flex max-w-[150px] items-center gap-1.5 truncate rounded-full border border-[#8fd7c1] bg-[#daf9ef] px-2.5 py-1 text-xs font-semibold text-[#0f3d33]"
                title={`Signed in as ${userEmail}`}
              >
                <UserCheck className="h-3 w-3 shrink-0" />
                <span className="truncate">{userEmail}</span>
              </span>
              <button
                type="button"
                onClick={handleSignOut}
                disabled={signingOut}
                className="inline-flex items-center gap-1 rounded-lg px-2 py-1 text-xs font-semibold text-[#4b635e] transition-colors hover:bg-[#daf9ef] hover:text-[#0f3d33] disabled:opacity-50"
                title="Sign out"
              >
                <LogOut className="h-3.5 w-3.5" />
                <span>Sign out</span>
              </button>
            </div>
          ) : null}
        </nav>
      </div>
    </header>
  );
}
