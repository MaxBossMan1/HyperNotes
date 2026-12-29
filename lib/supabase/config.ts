export function authConfig() {
  const url = process.env.SUPABASE_URL;
  const key = process.env.SUPABASE_PUBLISHABLE_KEY;
  const ownerId = process.env.HYPERNOTES_OWNER_ID?.trim().toLowerCase();

  return url && key && ownerId ? { url, key, ownerId } : null;
}

export const sessionCookie = {
  httpOnly: true,
  sameSite: "lax",
  secure: process.env.NODE_ENV === "production",
  path: "/",
} as const;
