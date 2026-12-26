import { createServerClient } from "@supabase/ssr";
import { cookies } from "next/headers";

// Public values only (URL and anon key). The service-role key is never used in the app.
function config(): { url: string; anonKey: string } {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!url || !anonKey) {
    throw new Error("Supabase is not configured. Fill NEXT_PUBLIC_SUPABASE_URL and NEXT_PUBLIC_SUPABASE_ANON_KEY in .env.local.");
  }
  return { url, anonKey };
}

export async function serverSupabase() {
  const { url, anonKey } = config();
  const store = await cookies();
  return createServerClient(url, anonKey, {
    cookies: {
      getAll: () => store.getAll(),
      setAll: (items) => {
        try {
          for (const { name, value, options } of items) store.set(name, value, options);
        } catch {
          // Called from a Server Component: cookies are read-only there. The route handlers refresh them.
        }
      },
    },
  });
}
