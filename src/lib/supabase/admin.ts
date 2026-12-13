import type { createClient } from "@/lib/supabase/server";

export interface ServerAuthState {
  email: string | null;
  isAdmin: boolean;
}

/**
 * Checks whether an `app_metadata` object grants the `admin` role.
 * Never read `user_metadata` for authorization decisions.
 */
export function isAdminFromAppMetadata(
  appMetadata: Record<string, unknown> | null | undefined
): boolean {
  return appMetadata?.role === "admin";
}

/**
 * Verifies the current request's JWT claims on the server via `getClaims()`.
 */
export async function getServerAuthState(
  supabase: Awaited<ReturnType<typeof createClient>>
): Promise<ServerAuthState> {
  const { data, error } = await supabase.auth.getClaims();
  if (error || !data?.claims) {
    return { email: null, isAdmin: false };
  }

  const claims = data.claims;
  const email = typeof claims.email === "string" ? claims.email : null;
  const appMetadata =
    claims.app_metadata && typeof claims.app_metadata === "object"
      ? (claims.app_metadata as Record<string, unknown>)
      : null;

  return {
    email,
    isAdmin: isAdminFromAppMetadata(appMetadata),
  };
}
