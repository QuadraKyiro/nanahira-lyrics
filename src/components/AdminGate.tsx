"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import {
  AlertCircle,
  ArrowLeft,
  Lock,
  LogOut,
  ShieldAlert,
  ShieldCheck,
} from "lucide-react";
import { createClient } from "@/lib/supabase/client";

interface AdminGateProps {
  signedInEmail: string | null;
}

export function AdminGate({ signedInEmail }: AdminGateProps) {
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  async function handleSignIn(e: FormEvent) {
    e.preventDefault();
    setErrorMsg(null);
    setSubmitting(true);
    try {
      const supabase = createClient();
      const { error } = await supabase.auth.signInWithPassword({
        email: email.trim(),
        password,
      });
      if (error) {
        setErrorMsg(error.message);
        return;
      }
      router.refresh();
    } finally {
      setSubmitting(false);
    }
  }

  async function handleSignOut() {
    setSubmitting(true);
    try {
      const supabase = createClient();
      await supabase.auth.signOut();
      router.refresh();
    } finally {
      setSubmitting(false);
    }
  }

  if (signedInEmail) {
    return (
      <div className="mint-card mx-auto max-w-lg overflow-hidden rounded-2xl">
        <div className="bg-mint-stripe h-2 w-full" aria-hidden="true" />
        <div className="space-y-4 p-6 sm:p-8">
          <div className="flex items-start gap-3">
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-[#eadb96] bg-[#fffbe6] text-[#5e5018]">
              <ShieldAlert className="h-5 w-5" />
            </span>
            <div>
              <p className="font-mono text-xs font-bold uppercase tracking-wider text-[#0d7a61]">
                403 · Admin Access Required
              </p>
              <h1 className="text-xl font-extrabold text-[#1e292b]">
                Restricted Moderation Area
              </h1>
              <p className="mt-1 text-sm text-[#35524c]">
                Signed in as{" "}
                <strong className="text-[#0f3d33]">{signedInEmail}</strong>,
                which does not carry an active{" "}
                <code className="font-mono">admin</code> role in its current
                session token.
              </p>
              <p className="mt-2 text-xs text-[#4b635e]">
                If you were just granted admin permissions, sign out and sign
                back in to refresh your JWT claims.
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-3 pt-2">
            <button
              type="button"
              onClick={handleSignOut}
              disabled={submitting}
              className="inline-flex items-center gap-1.5 rounded-xl border-2 border-[#1e292b] bg-[#aaf2dc] px-4 py-2 text-xs font-bold text-[#0f3d33] shadow-[2px_2px_0px_#1e292b] hover:bg-[#95ead0] disabled:opacity-50"
            >
              <LogOut className="h-3.5 w-3.5" />
              <span>Sign out &amp; switch account</span>
            </button>
            <Link
              href="/"
              className="inline-flex items-center gap-1.5 rounded-xl border border-[#9adcc7] bg-white px-4 py-2 text-xs font-bold text-[#0f3d33] hover:bg-[#daf9ef]"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              <span>Back to Directory</span>
            </Link>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="mint-card mx-auto max-w-md overflow-hidden rounded-2xl">
      <div className="bg-mint-stripe h-2 w-full" aria-hidden="true" />
      <div className="space-y-5 p-6 sm:p-8">
        <div className="flex items-start gap-3">
          <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-[#1e292b]/20 bg-[#aaf2dc] text-[#0f3d33] shadow-[2px_2px_0px_#1e292b]">
            <ShieldCheck className="h-5 w-5" />
          </span>
          <div>
            <p className="font-mono text-[11px] font-bold uppercase tracking-wider text-[#0d7a61]">
              Moderation Console
            </p>
            <h1 className="text-xl font-extrabold text-[#1e292b]">
              Admin Sign In
            </h1>
            <p className="mt-1 text-xs text-[#4b635e]">
              Sign in with your administrator account to approve, reject, edit,
              or delete songs and lyrics.
            </p>
          </div>
        </div>

        <form onSubmit={handleSignIn} className="space-y-3.5">
          <div>
            <label
              htmlFor="admin-email"
              className="mb-1 block text-xs font-bold text-[#0f3d33]"
            >
              Admin Email
            </label>
            <input
              id="admin-email"
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="admin@example.com"
              className="w-full rounded-xl border border-[#9adcc7] bg-[#f5fdfb] px-3.5 py-2 text-sm text-[#1e292b] focus:border-[#0d7a61] focus:bg-white focus:ring-2 focus:ring-[#aaf2dc] focus:outline-none"
            />
          </div>

          <div>
            <label
              htmlFor="admin-password"
              className="mb-1 block text-xs font-bold text-[#0f3d33]"
            >
              Password
            </label>
            <input
              id="admin-password"
              type="password"
              required
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="Password"
              className="w-full rounded-xl border border-[#9adcc7] bg-[#f5fdfb] px-3.5 py-2 text-sm text-[#1e292b] focus:border-[#0d7a61] focus:bg-white focus:ring-2 focus:ring-[#aaf2dc] focus:outline-none"
            />
          </div>

          {errorMsg ? (
            <p className="inline-flex items-center gap-1.5 text-xs font-bold text-amber-800">
              <AlertCircle className="h-3.5 w-3.5 shrink-0" />
              <span>{errorMsg}</span>
            </p>
          ) : null}

          <button
            type="submit"
            disabled={submitting}
            className="inline-flex w-full items-center justify-center gap-2 rounded-xl border-2 border-[#1e292b] bg-[#aaf2dc] px-4 py-2.5 text-sm font-extrabold text-[#0f3d33] shadow-[3px_3px_0px_#1e292b] hover:bg-[#95ead0] disabled:opacity-50"
          >
            <Lock className="h-4 w-4" />
            <span>{submitting ? "Signing in..." : "Sign in to Admin"}</span>
          </button>
        </form>
      </div>
    </div>
  );
}
