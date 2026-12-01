import { createClient } from "@supabase/supabase-js";

const rawUrl = process.env.NEXT_PUBLIC_SUPABASE_URL || "https://szakewdobwqvwitramos.supabase.co";
// Normalize URL in case it has /rest/v1 appended or trailing slashes
export const supabaseUrl = rawUrl.replace(/\/rest\/v1\/?$/, "").replace(/\/+$/, "");
export const supabaseAnonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || "";

export const supabase = createClient(
  supabaseUrl,
  supabaseAnonKey || "placeholder-anon-key-for-build"
);

// Safe helper function to sanitize image URLs for Next.js Image component
export function sanitizeImageUrl(url: any, fallback = "/images/berita-1.svg"): string {
  if (!url || typeof url !== "string") return fallback;
  const trimmed = url.trim();
  if (!trimmed) return fallback;

  // Local relative path: must start with slash
  if (trimmed.startsWith("/")) return trimmed;

  // Base64 Data URL (e.g. data:image/png;base64,...)
  if (trimmed.startsWith("data:image/")) return trimmed;

  // Remote URL: must have valid protocol http:// or https://
  if (trimmed.startsWith("http://") || trimmed.startsWith("https://")) {
    try {
      new URL(trimmed);
      return trimmed;
    } catch {
      return fallback;
    }
  }

  // If user pasted something like 'example.com/image.jpg' or 'images/pic.png'
  if (trimmed.includes("/")) {
    if (trimmed.startsWith("images/")) {
      return `/${trimmed}`;
    }
    return `https://${trimmed}`;
  }

  return fallback;
}
