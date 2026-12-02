import { supabase, sanitizeImageUrl } from "@/lib/supabase";
import { articlesData, galleryData, Article, GalleryItem } from "@/data/siteData";

// Fetch articles from Supabase with fallback to local siteData
export async function getArticles(): Promise<Article[]> {
  try {
    const { data, error } = await supabase
      .from("articles")
      .select("*")
      .order("published_at", { ascending: false });

    if (!error && data && data.length > 0) {
      return data.map((item: any) => ({
        slug: item.slug,
        title: item.title,
        date: new Date(item.published_at).toLocaleDateString("id-ID", {
          day: "numeric",
          month: "long",
          year: "numeric",
        }),
        category: item.category as any,
        excerpt: item.excerpt,
        content: typeof item.content === "string" ? item.content.split("\n\n").filter(Boolean) : item.content,
        image: sanitizeImageUrl(item.image, "/images/berita-1.svg"),
        featured: item.featured,
      }));
    }
  } catch (err) {
    console.error("Error reading articles from Supabase, using local fallback:", err);
  }
  return articlesData;
}

// Fetch single article by slug
export async function getArticleBySlug(slug: string): Promise<Article | null> {
  try {
    const { data, error } = await supabase
      .from("articles")
      .select("*")
      .eq("slug", slug)
      .single();

    if (!error && data) {
      return {
        slug: data.slug,
        title: data.title,
        date: new Date(data.published_at).toLocaleDateString("id-ID", {
          day: "numeric",
          month: "long",
          year: "numeric",
        }),
        category: data.category as any,
        excerpt: data.excerpt,
        content: typeof data.content === "string" ? data.content.split("\n\n").filter(Boolean) : data.content,
        image: sanitizeImageUrl(data.image, "/images/berita-1.svg"),
        featured: data.featured,
      };
    }
  } catch (err) {
    console.error("Error fetching article by slug, using local fallback:", err);
  }

  const found = articlesData.find((a) => a.slug === slug);
  return found || null;
}

// Fetch galleries from Supabase with fallback to local siteData
export async function getGalleries(): Promise<GalleryItem[]> {
  try {
    const { data, error } = await supabase
      .from("galleries")
      .select("*")
      .order("created_at", { ascending: false });

    if (!error && data && data.length > 0) {
      return data.map((item: any) => ({
        id: item.id,
        title: item.title,
        category: item.category as any,
        year: item.year,
        image: sanitizeImageUrl(item.image, "/images/galeri-1.svg"),
        caption: item.caption || "",
      }));
    }
  } catch (err) {
    console.error("Error reading galleries from Supabase, using local fallback:", err);
  }
  return galleryData;
}

export async function getHeroSlides(): Promise<{ src: string; alt: string }[]> {
  const fallbackSlides = [
    { src: "/images/slide 1.png", alt: "Sansidam Jaya Slide 1" },
    { src: "/images/slide 2.jpg", alt: "Sansidam Jaya Slide 2" },
    { src: "/images/slide 3.png", alt: "Sansidam Jaya Slide 3" },
    { src: "/images/slide 4.jpg", alt: "Sansidam Jaya Slide 4" },
  ];

  try {
    const { data, error } = await supabase
      .from("hero_slides")
      .select("title, image, sort_order")
      .order("sort_order", { ascending: true })
      .order("created_at", { ascending: true });

    if (!error && data && data.length > 0) {
      return data.map((item: any) => ({
        src: sanitizeImageUrl(item.image, "/images/slide 1.png"),
        alt: item.title || "Sansidam Jaya Slide",
      }));
    }
  } catch (err) {
    console.error("Error reading hero_slides from Supabase, using local fallback:", err);
  }
  return fallbackSlides;
}
