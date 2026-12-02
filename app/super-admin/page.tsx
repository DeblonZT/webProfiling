"use client";

import { useEffect, useState, useRef } from "react";
import Image from "next/image";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  ShieldAlert,
  Newspaper,
  Image as ImageIcon,
  Plus,
  Edit,
  Trash2,
  LogOut,
  ExternalLink,
  CheckCircle2,
  AlertCircle,
  Upload,
  Calendar,
  Eye,
  RefreshCw,
  Search,
  ChevronRight,
  X,
  Users,
  Activity,
  PowerOff,
  SlidersHorizontal,
} from "lucide-react";
import { supabase, sanitizeImageUrl } from "@/lib/supabase";

export interface ArticleItem {
  id: string;
  title: string;
  slug: string;
  category: string;
  excerpt: string;
  content: string;
  image: string;
  published_at: string;
  featured: boolean;
}

export interface GalleryRecord {
  id: string;
  title: string;
  category: string;
  year: string;
  image: string;
  caption: string;
  created_at?: string;
}

export interface AdminSessionRecord {
  id: string;
  token_hash: string;
  user_email: string;
  user_name: string;
  user_role: string;
  is_active: boolean;
  login_at: string;
  last_seen_at: string;
  expires_at: string;
  logout_at: string | null;
  user_agent: string;
  ip_address: string;
}

export interface AdminUserRecord {
  id: number;
  nama: string;
  role: string;
  email: string;
  password?: string;
}

export interface HeroSlideRecord {
  id: string;
  title: string;
  image: string;
  sort_order: number;
  created_at?: string;
}

export default function SuperAdminDashboard() {
  const router = useRouter();

  // Auth & Role state
  const [user, setUser] = useState<any>(null);
  const [userRole, setUserRole] = useState<string>("admin");
  const [userName, setUserName] = useState<string>("");
  const [currentSessionToken, setCurrentSessionToken] = useState<string | null>(null);
  const [sessionFilter, setSessionFilter] = useState<"all" | "active" | "history">("all");
  const [checkingAuth, setCheckingAuth] = useState(true);

  // Active Tab: 'articles' | 'galleries' | 'hero' | 'sessions' | 'users'
  const [activeTab, setActiveTab] = useState<"articles" | "galleries" | "hero" | "sessions" | "users">("articles");

  // Data states
  const [articles, setArticles] = useState<ArticleItem[]>([]);
  const [galleries, setGalleries] = useState<GalleryRecord[]>([]);
  const [heroSlides, setHeroSlides] = useState<HeroSlideRecord[]>([]);
  const [sessions, setSessions] = useState<AdminSessionRecord[]>([]);
  const [adminUsers, setAdminUsers] = useState<AdminUserRecord[]>([]);
  const [loadingData, setLoadingData] = useState(false);
  const [searchTerm, setSearchTerm] = useState("");

  // Modals
  const [articleModalOpen, setArticleModalOpen] = useState(false);
  const [galleryModalOpen, setGalleryModalOpen] = useState(false);
  const [heroModalOpen, setHeroModalOpen] = useState(false);
  const [userModalOpen, setUserModalOpen] = useState(false);
  const [deleteConfirmOpen, setDeleteConfirmOpen] = useState(false);
  const [itemToDelete, setItemToDelete] = useState<{ id: string | number; type: "article" | "gallery" | "hero" | "user"; title: string } | null>(null);
  const [sessionToTerminate, setSessionToTerminate] = useState<AdminSessionRecord | null>(null);

  // Form states for Hero Slide
  const [heroForm, setHeroForm] = useState<{
    id?: string;
    title: string;
    image: string;
    sort_order: number;
  }>({
    title: "",
    image: "",
    sort_order: 1,
  });

  // Form states for Admin User
  const [userForm, setUserForm] = useState<{
    id?: number;
    nama: string;
    email: string;
    password: string;
    role: string;
  }>({
    nama: "",
    email: "",
    password: "",
    role: "admin",
  });

  // Form states for Article
  const [articleForm, setArticleForm] = useState<{
    id?: string;
    title: string;
    slug: string;
    category: string;
    excerpt: string;
    content: string;
    image: string;
    featured: boolean;
  }>({
    title: "",
    slug: "",
    category: "Kegiatan",
    excerpt: "",
    content: "",
    image: "",
    featured: false,
  });

  // Form states for Gallery
  const [galleryForm, setGalleryForm] = useState<{
    id?: string;
    title: string;
    category: string;
    year: string;
    image: string;
    caption: string;
  }>({
    title: "",
    category: "Kegiatan Resmi",
    year: new Date().getFullYear().toString(),
    image: "",
    caption: "",
  });

  // Upload state & Alert feedback
  const [uploadingImage, setUploadingImage] = useState(false);
  const [formLoading, setFormLoading] = useState(false);
  const [feedback, setFeedback] = useState<{ type: "success" | "error"; message: string } | null>(null);

  // 1. Check Authentication on Mount (termasuk batas session 72 jam & status aktif di admin_sessions)
  useEffect(() => {
    const SESSION_DURATION_MS = 72 * 60 * 60 * 1000;
    const SESSION_STORAGE_KEY = "super_admin_login_at";
    const SESSION_TOKEN_KEY = "admin_session_token";
    const SESSION_USER_KEY = "admin_session_user";

    async function getSession() {
      const loginAtStr = localStorage.getItem(SESSION_STORAGE_KEY);
      const sessionToken = localStorage.getItem(SESSION_TOKEN_KEY);
      const sessionUserStr = localStorage.getItem(SESSION_USER_KEY);
      const isWithin72Hours =
        loginAtStr !== null && Date.now() - Number(loginAtStr) < SESSION_DURATION_MS;

      const { data, error } = await supabase.auth.getSession();

      let dbSessionValid = true;
      let resolvedRole = "admin";
      let resolvedName = "";

      if (sessionToken && data.session) {
        const { data: dbSession, error: dbErr } = await supabase
          .from("tracking_sessions")
          .select("is_active, expires_at, user_role, user_name")
          .eq("token_hash", sessionToken)
          .maybeSingle();

        if (!dbErr && dbSession) {
          if (!dbSession.is_active || new Date(dbSession.expires_at).getTime() <= Date.now()) {
            dbSessionValid = false;
          } else {
            resolvedRole = dbSession.user_role || "admin";
            resolvedName = dbSession.user_name || "";
            // Update last_seen_at
            await supabase
              .from("tracking_sessions")
              .update({ last_seen_at: new Date().toISOString() })
              .eq("token_hash", sessionToken);
          }
        } else if (!dbErr && !dbSession) {
          // Jika belum tercatat di admin_sessions (misal login sebelum tabel siap), daftarkan sekarang
          let fallbackName = data.session.user?.email || "Admin";
          let fallbackRole = "admin";
          if (sessionUserStr) {
            try {
              const parsed = JSON.parse(sessionUserStr);
              fallbackName = parsed.nama || fallbackName;
              fallbackRole = parsed.role || fallbackRole;
            } catch {}
          }
          resolvedName = fallbackName;
          resolvedRole = fallbackRole;
          const { error: insertErr } = await supabase.from("tracking_sessions").insert([
            {
              token_hash: sessionToken,
              user_email: data.session.user?.email || "",
              user_name: fallbackName,
              user_role: fallbackRole,
              is_active: true,
              login_at: new Date(Number(loginAtStr || Date.now())).toISOString(),
              last_seen_at: new Date().toISOString(),
              expires_at: new Date(Number(loginAtStr || Date.now()) + SESSION_DURATION_MS).toISOString(),
              user_agent: typeof navigator !== "undefined" ? navigator.userAgent : "unknown",
            },
          ]);
          if (insertErr) {
            setFeedback({ type: "error", message: "Gagal mencatat session ke database: " + insertErr.message });
          }
        }
      }

      if (error || !data.session || !isWithin72Hours || !dbSessionValid) {
        localStorage.removeItem(SESSION_STORAGE_KEY);
        localStorage.removeItem(SESSION_TOKEN_KEY);
        localStorage.removeItem(SESSION_USER_KEY);
        if (data.session) {
          await supabase.auth.signOut();
        }
        router.push("/");
      } else {
        if (!resolvedName && sessionUserStr) {
          try {
            const parsed = JSON.parse(sessionUserStr);
            resolvedRole = parsed.role || resolvedRole;
            resolvedName = parsed.nama || "";
          } catch {}
        }
        setUser(data.session.user);
        setUserRole(resolvedRole);
        setUserName(resolvedName);
        setCurrentSessionToken(sessionToken);
        setCheckingAuth(false);
        fetchData(resolvedRole);
      }
    }
    getSession();

    const { data: authListener } = supabase.auth.onAuthStateChange((_event, session) => {
      if (!session) {
        router.push("/");
      } else {
        setUser(session.user);
      }
    });

    return () => {
      authListener.subscription.unsubscribe();
    };
  }, [router]);

  // Auto-refresh khusus tabel Tracking Session setiap 15 detik (dan langsung fetch saat tab dibuka)
  useEffect(() => {
    if (activeTab !== "sessions" || userRole !== "super-admin") return;

    const refreshSessions = async () => {
      const { data, error } = await supabase
        .from("tracking_sessions")
        .select("*")
        .order("login_at", { ascending: false });
      if (error) {
        setFeedback({ type: "error", message: "Gagal memuat Tracking Session: " + error.message });
      } else if (data) {
        setSessions(data as AdminSessionRecord[]);
      }
    };

    refreshSessions();
    const intervalId = setInterval(refreshSessions, 15000);
    return () => clearInterval(intervalId);
  }, [activeTab, userRole]);

  // 2. Fetch Data from Supabase
  const fetchData = async (roleOverride?: string) => {
    setLoadingData(true);
    const activeRole = roleOverride || userRole;
    try {
      const [artRes, galRes, heroRes] = await Promise.all([
        supabase.from("articles").select("*").order("published_at", { ascending: false }),
        supabase.from("galleries").select("*").order("created_at", { ascending: false }),
        supabase.from("hero_slides").select("*").order("sort_order", { ascending: true }).order("created_at", { ascending: true }),
      ]);

      if (artRes.data) setArticles(artRes.data as ArticleItem[]);
      if (galRes.data) setGalleries(galRes.data as GalleryRecord[]);
      if (heroRes.data) setHeroSlides(heroRes.data as HeroSlideRecord[]);

      if (activeRole === "super-admin") {
        const [sessRes, usersRes] = await Promise.all([
          supabase.from("tracking_sessions").select("*").order("login_at", { ascending: false }),
          supabase.from("user").select("id, nama, role, email, password").order("id", { ascending: true }),
        ]);
        if (sessRes.data) setSessions(sessRes.data as AdminSessionRecord[]);
        if (usersRes.data) setAdminUsers(usersRes.data as AdminUserRecord[]);
      }
      if (galRes.data) setGalleries(galRes.data as GalleryRecord[]);
    } catch (err: any) {
      console.error("Error fetching admin data:", err);
    } finally {
      setLoadingData(false);
    }
  };

  // Auto generate slug from title
  const handleTitleChange = (val: string) => {
    const slug = val
      .toLowerCase()
      .replace(/[^\w\s-]/g, "")
      .replace(/[\s_-]+/g, "-")
      .replace(/^-+|-+$/g, "");
    setArticleForm((prev) => ({ ...prev, title: val, slug }));
  };

  // Image Uploader Handler (Supports Supabase Storage 'media' bucket, with fallback to URL)
  const handleImageUpload = async (e: React.ChangeEvent<HTMLInputElement>, target: "article" | "gallery" | "hero") => {
    const file = e.target.files?.[0];
    if (!file) return;

    setUploadingImage(true);
    try {
      const cleanName = file.name.replace(/[^\w.-]/g, "_");
      const fileName = `${target}-${Date.now()}-${cleanName}`;
      const filePath = `${fileName}`;

      // Upload to Supabase Storage bucket 'media'
      const { data: uploadData, error: uploadError } = await supabase.storage.from("media").upload(filePath, file, {
        cacheControl: "3600",
        upsert: true,
      });

      if (!uploadError && uploadData) {
        // Successfully uploaded to Supabase Storage
        const { data: publicUrlData } = supabase.storage.from("media").getPublicUrl(filePath);
        const validUrl = publicUrlData?.publicUrl || "";
        if (target === "article") {
          setArticleForm((prev) => ({ ...prev, image: validUrl }));
        } else if (target === "gallery") {
          setGalleryForm((prev) => ({ ...prev, image: validUrl }));
        } else {
          setHeroForm((prev) => ({ ...prev, image: validUrl }));
        }
        setFeedback({ type: "success", message: "Foto berhasil diunggah ke Supabase Storage!" });
      } else {
        // Fallback: If bucket 'media' doesn't exist yet or RLS blocked, convert to high-quality Base64 Data URL
        console.warn("Supabase Storage upload notice:", uploadError?.message);
        const reader = new FileReader();
        reader.onloadend = () => {
          const base64String = reader.result as string;
          if (target === "article") {
            setArticleForm((prev) => ({ ...prev, image: base64String }));
          } else if (target === "gallery") {
            setGalleryForm((prev) => ({ ...prev, image: base64String }));
          } else {
            setHeroForm((prev) => ({ ...prev, image: base64String }));
          }
          setFeedback({
            type: "success",
            message: "Foto berhasil dimuat dan siap disimpan!",
          });
        };
        reader.readAsDataURL(file);
      }
    } catch (err: any) {
      setFeedback({ type: "error", message: err.message || "Gagal mengunggah gambar." });
    } finally {
      setUploadingImage(false);
    }
  };

  // Handle Save Article
  const handleSaveArticle = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormLoading(true);
    setFeedback(null);

    try {
      const sanitizedImg = sanitizeImageUrl(articleForm.image, "/images/berita-1.svg");

      if (articleForm.id) {
        // Update
        const { error } = await supabase
          .from("articles")
          .update({
            title: articleForm.title,
            slug: articleForm.slug,
            category: articleForm.category,
            excerpt: articleForm.excerpt,
            content: articleForm.content,
            image: sanitizedImg,
            featured: articleForm.featured,
            updated_at: new Date().toISOString(),
          })
          .eq("id", articleForm.id);

        if (error) throw error;
        setFeedback({ type: "success", message: "Berita berhasil diperbarui!" });
      } else {
        // Insert
        const { error } = await supabase.from("articles").insert([
          {
            title: articleForm.title,
            slug: articleForm.slug,
            category: articleForm.category,
            excerpt: articleForm.excerpt,
            content: articleForm.content,
            image: sanitizedImg,
            featured: articleForm.featured,
            published_at: new Date().toISOString(),
          },
        ]);

        if (error) throw error;
        setFeedback({ type: "success", message: "Berita baru berhasil ditambahkan!" });
      }

      setArticleModalOpen(false);
      fetchData();
    } catch (err: any) {
      setFeedback({ type: "error", message: err.message || "Gagal menyimpan artikel berita." });
    } finally {
      setFormLoading(false);
    }
  };

  // Handle Save Gallery
  const handleSaveGallery = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormLoading(true);
    setFeedback(null);

    try {
      const sanitizedImg = sanitizeImageUrl(galleryForm.image, "/images/galeri-1.svg");

      if (galleryForm.id) {
        // Update
        const { error } = await supabase
          .from("galleries")
          .update({
            title: galleryForm.title,
            category: galleryForm.category,
            year: galleryForm.year,
            image: sanitizedImg,
            caption: galleryForm.caption,
          })
          .eq("id", galleryForm.id);

        if (error) throw error;
        setFeedback({ type: "success", message: "Dokumentasi galeri berhasil diperbarui!" });
      } else {
        // Insert
        const { error } = await supabase.from("galleries").insert([
          {
            title: galleryForm.title,
            category: galleryForm.category,
            year: galleryForm.year,
            image: sanitizedImg,
            caption: galleryForm.caption,
          },
        ]);

        if (error) throw error;
        setFeedback({ type: "success", message: "Foto galeri baru berhasil ditambahkan!" });
      }

      setGalleryModalOpen(false);
      fetchData();
    } catch (err: any) {
      setFeedback({ type: "error", message: err.message || "Gagal menyimpan foto galeri." });
    } finally {
      setFormLoading(false);
    }
  };

  // Handle Delete
  const confirmDelete = async () => {
    if (!itemToDelete) return;
    setFormLoading(true);

    try {
      const table =
        itemToDelete.type === "article"
          ? "articles"
          : itemToDelete.type === "gallery"
          ? "galleries"
          : itemToDelete.type === "hero"
          ? "hero_slides"
          : "user";
      const { error } = await supabase.from(table).delete().eq("id", itemToDelete.id);

      if (error) throw error;

      const label =
        itemToDelete.type === "article"
          ? "Berita"
          : itemToDelete.type === "gallery"
          ? "Galeri"
          : itemToDelete.type === "hero"
          ? "Slide Hero"
          : "Akun admin";
      setFeedback({
        type: "success",
        message: `${label} berhasil dihapus!`,
      });
      setDeleteConfirmOpen(false);
      setItemToDelete(null);
      fetchData();
    } catch (err: any) {
      setFeedback({ type: "error", message: err.message || "Gagal menghapus data." });
    } finally {
      setFormLoading(false);
    }
  };

  // Handle Save Hero Slide (Create / Update)
  const handleSaveHero = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormLoading(true);
    setFeedback(null);

    try {
      const payload = {
        title: heroForm.title.trim(),
        image: heroForm.image || "/images/slide 1.png",
        sort_order: Number(heroForm.sort_order) || 1,
      };

      if (heroForm.id) {
        const { error } = await supabase.from("hero_slides").update(payload).eq("id", heroForm.id);
        if (error) throw error;
        setFeedback({ type: "success", message: "Slide Hero berhasil diperbarui!" });
      } else {
        const { error } = await supabase.from("hero_slides").insert([payload]);
        if (error) throw error;
        setFeedback({ type: "success", message: "Slide Hero baru berhasil ditambahkan!" });
      }

      setHeroModalOpen(false);
      fetchData();
    } catch (err: any) {
      setFeedback({ type: "error", message: "Gagal menyimpan Slide Hero: " + err.message });
    } finally {
      setFormLoading(false);
    }
  };

  // Handle Terminate Session (Super Admin only)
  const handleTerminateSession = async (sessionId: string) => {
    setFormLoading(true);
    try {
      const { error } = await supabase
        .from("tracking_sessions")
        .update({ is_active: false, logout_at: new Date().toISOString() })
        .eq("id", sessionId);

      if (error) throw error;
      setFeedback({ type: "success", message: "Session admin berhasil dihentikan." });
      fetchData();
    } catch (err: any) {
      setFeedback({ type: "error", message: "Gagal menghentikan session: " + err.message });
    } finally {
      setFormLoading(false);
    }
  };

  // Handle Save Admin User (Create / Update)
  const handleSaveUser = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormLoading(true);
    setFeedback(null);

    try {
      const cleanEmail = userForm.email.trim().toLowerCase();
      const payload = {
        nama: userForm.nama.trim(),
        email: cleanEmail,
        password: userForm.password,
        role: userForm.role,
      };

      // Validasi email harus unik (tidak boleh ada 2 akun dengan email yang sama)
      let dupQuery = supabase
        .from("user")
        .select("id")
        .ilike("email", cleanEmail);

      if (userForm.id) {
        dupQuery = dupQuery.neq("id", userForm.id);
      }

      const { data: existingUsers, error: dupError } = await dupQuery;
      if (dupError) throw dupError;

      if (existingUsers && existingUsers.length > 0) {
        setFeedback({
          type: "error",
          message: `Email "${cleanEmail}" sudah terdaftar pada akun lain. Gunakan email yang unik.`,
        });
        setFormLoading(false);
        return;
      }

      if (userForm.id) {
        const { error } = await supabase.from("user").update(payload).eq("id", userForm.id);
        if (error) throw error;
        setFeedback({ type: "success", message: "Akun admin berhasil diperbarui!" });
      } else {
        const { error } = await supabase.from("user").insert([payload]);
        if (error) throw error;
        setFeedback({ type: "success", message: "Akun admin baru berhasil ditambahkan!" });
      }

      setUserModalOpen(false);
      fetchData();
    } catch (err: any) {
      setFeedback({ type: "error", message: "Gagal menyimpan akun admin: " + err.message });
    } finally {
      setFormLoading(false);
    }
  };

  // Handle Logout
  const handleLogout = async () => {
    const sessionToken = localStorage.getItem("admin_session_token");
    if (sessionToken) {
      await supabase
        .from("tracking_sessions")
        .update({ is_active: false, logout_at: new Date().toISOString() })
        .eq("token_hash", sessionToken);
    }
    localStorage.removeItem("super_admin_login_at");
    localStorage.removeItem("admin_session_token");
    localStorage.removeItem("admin_session_user");
    await supabase.auth.signOut();
    router.push("/");
  };

  // Filtered lists
  const filteredArticles = articles.filter(
    (a) =>
      a.title.toLowerCase().includes(searchTerm.toLowerCase()) ||
      a.category.toLowerCase().includes(searchTerm.toLowerCase())
  );

  const filteredGalleries = galleries.filter(
    (g) =>
      g.title.toLowerCase().includes(searchTerm.toLowerCase()) ||
      g.category.toLowerCase().includes(searchTerm.toLowerCase())
  );

  if (checkingAuth) {
    return (
      <div className="min-h-screen bg-[#070C16] text-white flex flex-col items-center justify-center p-6 text-center">
        <RefreshCw className="w-8 h-8 text-[#C40000] animate-spin mb-3" />
        <p className="text-sm font-semibold tracking-wider text-gray-300">Memverifikasi Otorisasi Super Admin...</p>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-[#0B1220] text-gray-100 flex flex-col">
      {/* Top Navbar Admin */}
      <header className="bg-[#070C16] border-b border-[#1E293B] sticky top-0 z-40 px-4 sm:px-8 py-3.5">
        <div className="max-w-7xl mx-auto flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-xl bg-[#C40000]/20 border border-[#C40000] flex items-center justify-center text-[#C40000]">
              <ShieldAlert className="w-5 h-5" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <span className="font-extrabold text-sm sm:text-base text-white tracking-wide">
                  SANSIDAM JAYA
                </span>
                <span className={`text-[10px] font-bold px-2 py-0.5 rounded ${userRole === "super-admin" ? "bg-[#C40000] text-white" : "bg-[#03A9F4] text-black"}`}>
                  {userRole === "super-admin" ? "SUPER ADMIN" : "ADMIN"}
                </span>
              </div>
              <p className="text-xs text-gray-400">Portal Pengelolaan Konten Website Resmi</p>
            </div>
          </div>

          <div className="flex items-center gap-4 text-xs">
            <span className="hidden sm:inline text-gray-400">
              Masuk sebagai: <strong className="text-white">{userName || user?.email}</strong>
            </span>
            <Link
              href="/"
              target="_blank"
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md bg-[#162238] hover:bg-[#20304f] text-[#03A9F4] font-medium transition-colors"
            >
              <span>Lihat Website</span>
              <ExternalLink className="w-3.5 h-3.5" />
            </Link>
            <button
              onClick={handleLogout}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md bg-red-950/60 border border-red-800/60 hover:bg-red-900 text-red-200 font-medium transition-colors"
            >
              <LogOut className="w-3.5 h-3.5" />
              <span>Keluar</span>
            </button>
          </div>
        </div>
      </header>

      {/* Main Container */}
      <main className="flex-1 max-w-7xl w-full mx-auto p-4 sm:p-8 space-y-6">
        {/* Feedback Alert */}
        {feedback && (
          <div
            className={`p-4 rounded-xl flex items-start justify-between gap-3 text-xs sm:text-sm border ${
              feedback.type === "success"
                ? "bg-emerald-950/80 border-emerald-500/50 text-emerald-200"
                : "bg-red-950/80 border-red-500/50 text-red-200"
            }`}
          >
            <div className="flex items-center gap-2">
              {feedback.type === "success" ? (
                <CheckCircle2 className="w-5 h-5 text-emerald-400 flex-shrink-0" />
              ) : (
                <AlertCircle className="w-5 h-5 text-red-400 flex-shrink-0" />
              )}
              <span>{feedback.message}</span>
            </div>
            <button onClick={() => setFeedback(null)} className="text-gray-400 hover:text-white">
              <X className="w-4 h-4" />
            </button>
          </div>
        )}

        {/* Dashboard Title & Stats */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 bg-[#0e1726] border border-[#1E293B] p-6 rounded-2xl shadow-xl">
          <div>
            <h1 className="text-xl sm:text-2xl font-extrabold text-white">Dashboard Pengelolaan Konten</h1>
            <p className="text-xs sm:text-sm text-gray-400 mt-1">
              Kelola warta berita, liputan kegiatan, dan dokumentasi foto galeri secara langsung ke basis data Supabase.
            </p>
          </div>

          <div className="flex items-center gap-3">
            {activeTab !== "sessions" && (
              <button
                onClick={() => {
                  if (activeTab === "articles") {
                    setArticleForm({
                      title: "",
                      slug: "",
                      category: "Kegiatan",
                      excerpt: "",
                      content: "",
                      image: "",
                      featured: false,
                    });
                    setArticleModalOpen(true);
                  } else if (activeTab === "galleries") {
                    setGalleryForm({
                      title: "",
                      category: "Kegiatan Resmi",
                      year: new Date().getFullYear().toString(),
                      image: "",
                      caption: "",
                    });
                    setGalleryModalOpen(true);
                  } else if (activeTab === "hero") {
                    setHeroForm({
                      title: "",
                      image: "",
                      sort_order: heroSlides.length + 1,
                    });
                    setHeroModalOpen(true);
                  } else if (activeTab === "users") {
                    setUserForm({
                      nama: "",
                      email: "",
                      password: "",
                      role: "admin",
                    });
                    setUserModalOpen(true);
                  }
                }}
                className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg bg-[#C40000] hover:bg-[#a30000] text-white font-semibold text-xs sm:text-sm shadow-lg shadow-red-950/50 transition-all active:scale-[0.98]"
              >
                <Plus className="w-4 h-4" />
                <span>
                  {activeTab === "articles"
                    ? "Tambah Berita Baru"
                    : activeTab === "galleries"
                    ? "Tambah Foto Galeri"
                    : activeTab === "hero"
                    ? "Tambah Slide Hero"
                    : "Tambah Akun Admin"}
                </span>
              </button>
            )}
          </div>
        </div>

        {/* Tab Navigation & Search */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-[#1E293B] pb-4">
          <div className="flex items-center gap-2">
            <button
              onClick={() => setActiveTab("articles")}
              className={`inline-flex items-center gap-2 px-4 py-2 rounded-lg text-xs sm:text-sm font-semibold transition-all ${
                activeTab === "articles"
                  ? "bg-[#C40000] text-white shadow-md shadow-red-950/40"
                  : "bg-[#141E33] text-gray-300 hover:bg-[#1A263D] hover:text-white"
              }`}
            >
              <Newspaper className="w-4 h-4" />
              <span>Warta Berita ({articles.length})</span>
            </button>

            <button
              onClick={() => setActiveTab("galleries")}
              className={`inline-flex items-center gap-2 px-4 py-2 rounded-lg text-xs sm:text-sm font-semibold transition-all ${
                activeTab === "galleries"
                  ? "bg-[#03A9F4] text-black shadow-md shadow-cyan-950/40"
                  : "bg-[#141E33] text-gray-300 hover:bg-[#1A263D] hover:text-white"
              }`}
            >
              <ImageIcon className="w-4 h-4" />
              <span>Galeri Foto ({galleries.length})</span>
            </button>

            <button
              onClick={() => setActiveTab("hero")}
              className={`inline-flex items-center gap-2 px-4 py-2 rounded-lg text-xs sm:text-sm font-semibold transition-all ${
                activeTab === "hero"
                  ? "bg-purple-500 text-white shadow-md shadow-purple-950/40"
                  : "bg-[#141E33] text-gray-300 hover:bg-[#1A263D] hover:text-white"
              }`}
            >
              <SlidersHorizontal className="w-4 h-4" />
              <span>Hero Banner ({heroSlides.length})</span>
            </button>

            {userRole === "super-admin" && (
              <>
                <button
                  onClick={() => setActiveTab("sessions")}
                  className={`inline-flex items-center gap-2 px-4 py-2 rounded-lg text-xs sm:text-sm font-semibold transition-all ${
                    activeTab === "sessions"
                      ? "bg-amber-500 text-black shadow-md shadow-amber-950/40"
                      : "bg-[#141E33] text-gray-300 hover:bg-[#1A263D] hover:text-white"
                  }`}
                >
                  <Activity className="w-4 h-4" />
                  <span>Tracking Session ({sessions.filter((s) => s.is_active && new Date(s.expires_at).getTime() > Date.now()).length})</span>
                </button>

                <button
                  onClick={() => setActiveTab("users")}
                  className={`inline-flex items-center gap-2 px-4 py-2 rounded-lg text-xs sm:text-sm font-semibold transition-all ${
                    activeTab === "users"
                      ? "bg-emerald-500 text-black shadow-md shadow-emerald-950/40"
                      : "bg-[#141E33] text-gray-300 hover:bg-[#1A263D] hover:text-white"
                  }`}
                >
                  <Users className="w-4 h-4" />
                  <span>Kelola Admin ({adminUsers.length})</span>
                </button>
              </>
            )}
          </div>

          <div className="relative w-full sm:w-64">
            <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" />
            <input
              type="text"
              placeholder={`Cari ${
                activeTab === "articles"
                  ? "berita"
                  : activeTab === "galleries"
                    ? "galeri"
                    : "Akun"
              }...`}
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              className="w-full pl-9 pr-4 py-2 rounded-lg bg-[#141E33] border border-gray-700 text-xs text-white placeholder-gray-400 focus:outline-none focus:border-[#C40000]"
            />
          </div>
        </div>

        {/* TABLE 1: ARTICLES CRUD */}
        {activeTab === "articles" && (
          <div className="bg-[#0e1726] border border-[#1E293B] rounded-2xl overflow-hidden shadow-xl">
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs sm:text-sm text-gray-300">
                <thead className="bg-[#070C16] text-gray-400 uppercase text-[11px] tracking-wider border-b border-[#1E293B]">
                  <tr>
                    <th className="py-3.5 px-4">Foto</th>
                    <th className="py-3.5 px-4">Judul & Kategori</th>
                    <th className="py-3.5 px-4 hidden md:table-cell">Ringkasan</th>
                    <th className="py-3.5 px-4">Tanggal</th>
                    <th className="py-3.5 px-4 text-center">Aksi</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#1A263D]">
                  {loadingData ? (
                    <tr>
                      <td colSpan={5} className="py-12 text-center text-gray-400">
                        <RefreshCw className="w-6 h-6 animate-spin mx-auto mb-2 text-[#C40000]" />
                        <span>Memuat data berita...</span>
                      </td>
                    </tr>
                  ) : filteredArticles.length === 0 ? (
                    <tr>
                      <td colSpan={5} className="py-12 text-center text-gray-400">
                        Belum ada data berita. Klik &quot;Tambah Berita Baru&quot; di atas untuk memasukkan artikel.
                      </td>
                    </tr>
                  ) : (
                    filteredArticles.map((art) => (
                      <tr key={art.id} className="hover:bg-[#131E33] transition-colors">
                        <td className="py-3 px-4">
                          <div className="relative w-16 h-12 rounded-lg overflow-hidden bg-black/50 border border-gray-700 flex-shrink-0">
                            {/* eslint-disable-next-line @next/next/no-img-element */}
                            <img
                              src={art.image || "/images/berita-1.svg"}
                              alt={art.title}
                              className="w-full h-full object-cover"
                              onError={(e) => {
                                (e.currentTarget as HTMLImageElement).src = "/images/berita-1.svg";
                              }}
                            />
                          </div>
                        </td>
                        <td className="py-3 px-4 max-w-xs">
                          <div className="flex items-center gap-2 mb-1">
                            <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-[#C40000]/20 text-red-300 border border-[#C40000]/40">
                              {art.category}
                            </span>
                            {art.featured && (
                              <span className="px-1.5 py-0.5 rounded text-[10px] font-bold bg-amber-500/20 text-amber-300 border border-amber-500/40">
                                Featured
                              </span>
                            )}
                          </div>
                          <p className="font-bold text-white line-clamp-1">{art.title}</p>
                          <span className="text-[10px] text-gray-400 font-mono">slug: {art.slug}</span>
                        </td>
                        <td className="py-3 px-4 hidden md:table-cell max-w-sm">
                          <p className="text-gray-400 line-clamp-2 text-xs">{art.excerpt}</p>
                        </td>
                        <td className="py-3 px-4 whitespace-nowrap text-xs text-gray-400">
                          {new Date(art.published_at).toLocaleDateString("id-ID", {
                            day: "numeric",
                            month: "short",
                            year: "numeric",
                          })}
                        </td>
                        <td className="py-3 px-4 text-center">
                          <div className="inline-flex items-center gap-1.5">
                            <button
                              onClick={() => {
                                setArticleForm({
                                  id: art.id,
                                  title: art.title,
                                  slug: art.slug,
                                  category: art.category,
                                  excerpt: art.excerpt,
                                  content: art.content,
                                  image: art.image,
                                  featured: art.featured,
                                });
                                setArticleModalOpen(true);
                              }}
                              className="p-1.5 rounded-lg bg-[#14213d] hover:bg-[#1f325c] text-[#03A9F4] transition-colors"
                              title="Edit Berita"
                            >
                              <Edit className="w-4 h-4" />
                            </button>
                            <button
                              onClick={() => {
                                setItemToDelete({ id: art.id, type: "article", title: art.title });
                                setDeleteConfirmOpen(true);
                              }}
                              className="p-1.5 rounded-lg bg-red-950/60 hover:bg-red-900 text-red-300 transition-colors"
                              title="Hapus Berita"
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          </div>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* TABLE 2: GALLERIES CRUD */}
        {activeTab === "galleries" && (
          <div className="bg-[#0e1726] border border-[#1E293B] rounded-2xl overflow-hidden shadow-xl">
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs sm:text-sm text-gray-300">
                <thead className="bg-[#070C16] text-gray-400 uppercase text-[11px] tracking-wider border-b border-[#1E293B]">
                  <tr>
                    <th className="py-3.5 px-4">Foto</th>
                    <th className="py-3.5 px-4">Judul Dokumentasi</th>
                    <th className="py-3.5 px-4">Kategori</th>
                    <th className="py-3.5 px-4">Tanggal</th>
                    <th className="py-3.5 px-4 hidden md:table-cell">Keterangan</th>
                    <th className="py-3.5 px-4 text-center">Aksi</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#1A263D]">
                  {loadingData ? (
                    <tr>
                      <td colSpan={6} className="py-12 text-center text-gray-400">
                        <RefreshCw className="w-6 h-6 animate-spin mx-auto mb-2 text-[#03A9F4]" />
                        <span>Memuat data galeri...</span>
                      </td>
                    </tr>
                  ) : filteredGalleries.length === 0 ? (
                    <tr>
                      <td colSpan={6} className="py-12 text-center text-gray-400">
                        Belum ada data galeri. Klik &quot;Tambah Foto Galeri&quot; di atas untuk memasukkan dokumentasi.
                      </td>
                    </tr>
                  ) : (
                    filteredGalleries.map((gal) => (
                      <tr key={gal.id} className="hover:bg-[#131E33] transition-colors">
                        <td className="py-3 px-4">
                          <div className="relative w-16 h-12 rounded-lg overflow-hidden bg-black/50 border border-gray-700 flex-shrink-0">
                            {/* eslint-disable-next-line @next/next/no-img-element */}
                            <img
                              src={gal.image || "/images/galeri-1.svg"}
                              alt={gal.title}
                              className="w-full h-full object-cover"
                              onError={(e) => {
                                (e.currentTarget as HTMLImageElement).src = "/images/galeri-1.svg";
                              }}
                            />
                          </div>
                        </td>
                        <td className="py-3 px-4 max-w-xs">
                          <p className="font-bold text-white line-clamp-1">{gal.title}</p>
                        </td>
                        <td className="py-3 px-4 whitespace-nowrap">
                          <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-[#03A9F4]/20 text-[#03A9F4] border border-[#03A9F4]/40">
                            {gal.category}
                          </span>
                        </td>
                        <td className="py-3 px-4 whitespace-nowrap text-xs text-gray-300">
                          {gal.year && /^\d{4}-\d{2}-\d{2}$/.test(gal.year)
                            ? new Date(gal.year).toLocaleDateString("id-ID", {
                                day: "numeric",
                                month: "long",
                                year: "numeric",
                              })
                            : gal.created_at
                            ? new Date(gal.created_at).toLocaleDateString("id-ID", {
                                day: "numeric",
                                month: "long",
                                year: "numeric",
                              })
                            : gal.year}
                        </td>
                        <td className="py-3 px-4 hidden md:table-cell max-w-sm">
                          <p className="text-gray-400 line-clamp-2 text-xs">{gal.caption || "-"}</p>
                        </td>
                        <td className="py-3 px-4 text-center">
                          <div className="inline-flex items-center gap-1.5">
                            <button
                              onClick={() => {
                                setGalleryForm({
                                  id: gal.id,
                                  title: gal.title,
                                  category: gal.category,
                                  year: gal.year,
                                  image: gal.image,
                                  caption: gal.caption,
                                });
                                setGalleryModalOpen(true);
                              }}
                              className="p-1.5 rounded-lg bg-[#14213d] hover:bg-[#1f325c] text-[#03A9F4] transition-colors"
                              title="Edit Galeri"
                            >
                              <Edit className="w-4 h-4" />
                            </button>
                            <button
                              onClick={() => {
                                setItemToDelete({ id: gal.id, type: "gallery", title: gal.title });
                                setDeleteConfirmOpen(true);
                              }}
                              className="p-1.5 rounded-lg bg-red-950/60 hover:bg-red-900 text-red-300 transition-colors"
                              title="Hapus Galeri"
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          </div>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* TABLE 3: HERO BANNER SLIDESHOW */}
        {activeTab === "hero" && (
          <div className="bg-[#0e1726] border border-[#1E293B] rounded-2xl overflow-hidden shadow-xl">
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs sm:text-sm text-gray-300">
                <thead className="bg-[#070C16] text-gray-400 uppercase text-[11px] tracking-wider border-b border-[#1E293B]">
                  <tr>
                    <th className="py-3.5 px-4">Gambar</th>
                    <th className="py-3.5 px-4">Judul / Alt</th>
                    <th className="py-3.5 px-4">Urutan</th>
                    <th className="py-3.5 px-4 text-center">Aksi</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#1A263D]">
                  {heroSlides.length === 0 ? (
                    <tr>
                      <td colSpan={4} className="py-12 text-center text-gray-400">
                        Belum ada slide hero di database (menggunakan 4 gambar default). Klik &quot;Tambah Slide Hero&quot; untuk mengatur gambar beranda.
                      </td>
                    </tr>
                  ) : (
                    heroSlides
                      .filter((h) => h.title.toLowerCase().includes(searchTerm.toLowerCase()))
                      .map((slide) => (
                        <tr key={slide.id} className="hover:bg-[#131E33] transition-colors">
                          <td className="py-3 px-4">
                            <div className="relative w-24 h-14 rounded-lg overflow-hidden bg-black/50 border border-gray-700 flex-shrink-0">
                              {/* eslint-disable-next-line @next/next/no-img-element */}
                              <img
                                src={slide.image || "/images/slide 1.png"}
                                alt={slide.title}
                                className="w-full h-full object-cover"
                                onError={(e) => {
                                  (e.currentTarget as HTMLImageElement).src = "/images/slide 1.png";
                                }}
                              />
                            </div>
                          </td>
                          <td className="py-3 px-4 font-bold text-white">{slide.title}</td>
                          <td className="py-3 px-4 font-mono text-xs text-purple-300">#{slide.sort_order}</td>
                          <td className="py-3 px-4 text-center">
                            <div className="inline-flex items-center gap-1.5">
                              <button
                                onClick={() => {
                                  setHeroForm({
                                    id: slide.id,
                                    title: slide.title,
                                    image: slide.image,
                                    sort_order: slide.sort_order,
                                  });
                                  setHeroModalOpen(true);
                                }}
                                className="p-1.5 rounded-lg bg-[#14213d] hover:bg-[#1f325c] text-[#03A9F4] transition-colors"
                                title="Edit Slide Hero"
                              >
                                <Edit className="w-4 h-4" />
                              </button>
                              <button
                                onClick={() => {
                                  setItemToDelete({ id: slide.id, type: "hero", title: slide.title });
                                  setDeleteConfirmOpen(true);
                                }}
                                className="p-1.5 rounded-lg bg-red-950/60 hover:bg-red-900 text-red-300 transition-colors"
                                title="Hapus Slide Hero"
                              >
                                <Trash2 className="w-4 h-4" />
                              </button>
                            </div>
                          </td>
                        </tr>
                      ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* TABLE 4: RIWAYAT LOGIN & SESSION ADMIN (SUPER ADMIN ONLY) */}
        {activeTab === "sessions" && userRole === "super-admin" && (
          <div className="space-y-4">
            {/* Filter Sorting: Semua | Sedang Login | Riwayat */}
            <div className="flex flex-wrap items-center gap-2">
              <button
                onClick={() => setSessionFilter("all")}
                className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold transition-all ${
                  sessionFilter === "all"
                    ? "bg-amber-500 text-black"
                    : "bg-[#141E33] text-gray-300 hover:bg-[#1A263D]"
                }`}
              >
                Semua ({sessions.length})
              </button>
              <button
                onClick={() => setSessionFilter("active")}
                className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold transition-all ${
                  sessionFilter === "active"
                    ? "bg-emerald-500 text-black"
                    : "bg-[#141E33] text-gray-300 hover:bg-[#1A263D]"
                }`}
              >
                Sedang Login ({sessions.filter((s) => s.is_active && new Date(s.expires_at).getTime() > Date.now()).length})
              </button>
              <button
                onClick={() => setSessionFilter("history")}
                className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold transition-all ${
                  sessionFilter === "history"
                    ? "bg-gray-500 text-white"
                    : "bg-[#141E33] text-gray-300 hover:bg-[#1A263D]"
                }`}
              >
                Riwayat ({sessions.filter((s) => !s.is_active || new Date(s.expires_at).getTime() <= Date.now()).length})
              </button>
            </div>

            <div className="bg-[#0e1726] border border-[#1E293B] rounded-2xl overflow-hidden shadow-xl">
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs sm:text-sm text-gray-300">
                  <thead className="bg-[#070C16] text-gray-400 uppercase text-[11px] tracking-wider border-b border-[#1E293B]">
                    <tr>
                      <th className="py-3.5 px-4">Akun & Role</th>
                      <th className="py-3.5 px-4">Status</th>
                      <th className="py-3.5 px-4">Waktu Login</th>
                      <th className="py-3.5 px-4 hidden md:table-cell">Kadaluarsa</th>
                      <th className="py-3.5 px-4 text-center">Aksi</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#1A263D]">
                    {sessions.length === 0 ? (
                      <tr>
                        <td colSpan={5} className="py-12 text-center text-gray-400">
                          Belum ada riwayat login admin.
                        </td>
                      </tr>
                    ) : (
                      [...sessions]
                        .filter((s) => {
                          const matchesSearch =
                            s.user_name?.toLowerCase().includes(searchTerm.toLowerCase()) ||
                            s.user_email?.toLowerCase().includes(searchTerm.toLowerCase());
                          if (!matchesSearch) return false;
                          const isExpired = new Date(s.expires_at).getTime() <= Date.now();
                          const activeNow = s.is_active && !isExpired;
                          if (sessionFilter === "active") return activeNow;
                          if (sessionFilter === "history") return !activeNow;
                          return true;
                        })
                        .sort((a, b) => {
                          const aIsSelf = currentSessionToken && a.token_hash === currentSessionToken ? 1 : 0;
                          const bIsSelf = currentSessionToken && b.token_hash === currentSessionToken ? 1 : 0;
                          return bIsSelf - aIsSelf;
                        })
                        .map((sess) => {
                          const isExpired = new Date(sess.expires_at).getTime() <= Date.now();
                          const activeNow = sess.is_active && !isExpired;
                          const isSelf = Boolean(currentSessionToken && sess.token_hash === currentSessionToken);
                          return (
                            <tr
                              key={sess.id}
                              className={`transition-colors ${
                                isSelf
                                  ? "bg-emerald-950/40 hover:bg-emerald-950/60 border-l-4 border-l-emerald-400"
                                  : "hover:bg-[#131E33]"
                              }`}
                            >
                              <td className="py-3 px-4">
                                <div className="flex items-center gap-2">
                                  <p className="font-bold text-white">{sess.user_name || "-"}</p>
                                  {isSelf && (
                                    <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-500 text-black">
                                      Sesi Anda
                                    </span>
                                  )}
                                </div>
                                <p className="text-[11px] text-gray-400">{sess.user_email}</p>
                                <span
                                  className={`inline-block mt-1 px-2 py-0.5 rounded text-[10px] font-bold ${
                                    sess.user_role === "super-admin"
                                      ? "bg-[#C40000]/20 text-red-300 border border-[#C40000]/40"
                                      : "bg-[#03A9F4]/20 text-[#03A9F4] border border-[#03A9F4]/40"
                                  }`}
                                >
                                  {sess.user_role}
                                </span>
                              </td>
                              <td className="py-3 px-4 whitespace-nowrap">
                                {activeNow ? (
                                  <span className="px-2.5 py-1 rounded-full text-[11px] font-bold bg-emerald-500/20 text-emerald-300 border border-emerald-500/40">
                                    Aktif
                                  </span>
                                ) : (
                                  <span className="px-2.5 py-1 rounded-full text-[11px] font-bold bg-gray-700/50 text-gray-400 border border-gray-600">
                                    {sess.logout_at ? "Dihentikan / Logout" : "Kadaluarsa"}
                                  </span>
                                )}
                              </td>
                              <td className="py-3 px-4 whitespace-nowrap text-xs text-gray-400">
                                {new Date(sess.login_at).toLocaleString("id-ID")}
                              </td>
                              <td className="py-3 px-4 whitespace-nowrap text-xs text-gray-400 hidden md:table-cell">
                                {new Date(sess.expires_at).toLocaleString("id-ID")}
                              </td>
                              <td className="py-3 px-4 text-center">
                                {isSelf ? (
                                  <span className="text-[11px] font-semibold text-emerald-400">Sedang Digunakan</span>
                                ) : activeNow ? (
                                  <button
                                    onClick={() => setSessionToTerminate(sess)}
                                    disabled={formLoading}
                                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-red-950/70 hover:bg-red-900 text-red-200 text-xs font-semibold border border-red-700/50 transition-colors"
                                    title="Hentikan Session Ini"
                                  >
                                    <PowerOff className="w-3.5 h-3.5" />
                                    <span>Hentikan</span>
                                  </button>
                                ) : (
                                  <span className="text-xs text-gray-500">-</span>
                                )}
                              </td>
                            </tr>
                          );
                        })
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        )}

        {/* TABLE 4: KELOLA AKUN ADMIN (SUPER ADMIN ONLY) */}
        {activeTab === "users" && userRole === "super-admin" && (
          <div className="bg-[#0e1726] border border-[#1E293B] rounded-2xl overflow-hidden shadow-xl">
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs sm:text-sm text-gray-300">
                <thead className="bg-[#070C16] text-gray-400 uppercase text-[11px] tracking-wider border-b border-[#1E293B]">
                  <tr>
                    <th className="py-3.5 px-4">ID</th>
                    <th className="py-3.5 px-4">Nama Akun</th>
                    <th className="py-3.5 px-4">Email (OTP)</th>
                    <th className="py-3.5 px-4">Role</th>
                    <th className="py-3.5 px-4 text-center">Aksi</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#1A263D]">
                  {adminUsers.length === 0 ? (
                    <tr>
                      <td colSpan={5} className="py-12 text-center text-gray-400">
                        Belum ada data akun admin.
                      </td>
                    </tr>
                  ) : (
                    adminUsers
                      .filter(
                        (u) =>
                          u.nama.toLowerCase().includes(searchTerm.toLowerCase()) ||
                          u.email.toLowerCase().includes(searchTerm.toLowerCase())
                      )
                      .map((u) => (
                        <tr key={u.id} className="hover:bg-[#131E33] transition-colors">
                          <td className="py-3 px-4 font-mono text-xs text-gray-400">{u.id}</td>
                          <td className="py-3 px-4 font-bold text-white">{u.nama}</td>
                          <td className="py-3 px-4 text-xs text-gray-300">{u.email}</td>
                          <td className="py-3 px-4">
                            <span
                              className={`px-2 py-0.5 rounded text-[10px] font-bold ${
                                u.role === "super-admin"
                                  ? "bg-[#C40000]/20 text-red-300 border border-[#C40000]/40"
                                  : "bg-[#03A9F4]/20 text-[#03A9F4] border border-[#03A9F4]/40"
                              }`}
                            >
                              {u.role}
                            </span>
                          </td>
                          <td className="py-3 px-4 text-center">
                            <div className="inline-flex items-center gap-1.5">
                              <button
                                onClick={() => {
                                  setUserForm({
                                    id: u.id,
                                    nama: u.nama,
                                    email: u.email,
                                    password: u.password || "",
                                    role: u.role,
                                  });
                                  setUserModalOpen(true);
                                }}
                                className="p-1.5 rounded-lg bg-[#14213d] hover:bg-[#1f325c] text-[#03A9F4] transition-colors"
                                title="Edit Akun / Ganti Password"
                              >
                                <Edit className="w-4 h-4" />
                              </button>
                              <button
                                onClick={() => {
                                  setItemToDelete({ id: u.id, type: "user", title: u.nama });
                                  setDeleteConfirmOpen(true);
                                }}
                                className="p-1.5 rounded-lg bg-red-950/60 hover:bg-red-900 text-red-300 transition-colors"
                                title="Hapus Akun"
                              >
                                <Trash2 className="w-4 h-4" />
                              </button>
                            </div>
                          </td>
                        </tr>
                      ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        )}
      </main>

      {/* MODAL: FORM TAMBAH / EDIT HERO SLIDE */}
      {heroModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm animate-in fade-in">
          <div className="bg-[#0B1220] border border-gray-700 rounded-2xl w-full max-w-lg p-6 text-white shadow-2xl relative">
            <button
              onClick={() => setHeroModalOpen(false)}
              className="absolute top-4 right-4 text-gray-400 hover:text-white p-1 rounded-lg bg-gray-800/50"
            >
              <X className="w-5 h-5" />
            </button>

            <h3 className="text-lg font-bold mb-5 flex items-center gap-2">
              <SlidersHorizontal className="w-5 h-5 text-purple-400" />
              <span>{heroForm.id ? "Edit Slide Hero Beranda" : "Tambah Slide Hero Beranda"}</span>
            </h3>

            <form onSubmit={handleSaveHero} className="space-y-4 text-xs sm:text-sm">
              <div>
                <label className="block font-semibold text-gray-300 mb-1">Judul / Keterangan Slide</label>
                <input
                  type="text"
                  required
                  value={heroForm.title}
                  onChange={(e) => setHeroForm({ ...heroForm, title: e.target.value })}
                  placeholder="Contoh: Upacara Pembukaan Latihan Siber"
                  className="w-full px-3.5 py-2.5 rounded-lg bg-[#141E33] border border-gray-700 text-white focus:outline-none focus:border-purple-500"
                />
              </div>

              <div>
                <label className="block font-semibold text-gray-300 mb-1">Urutan Tampil</label>
                <input
                  type="number"
                  min={1}
                  required
                  value={heroForm.sort_order}
                  onChange={(e) => setHeroForm({ ...heroForm, sort_order: Number(e.target.value) })}
                  className="w-full px-3.5 py-2.5 rounded-lg bg-[#141E33] border border-gray-700 text-white font-mono focus:outline-none focus:border-purple-500"
                />
              </div>

              <div>
                <label className="block font-semibold text-gray-300 mb-1">Gambar Banner Hero</label>
                <div className="flex flex-col sm:flex-row gap-4 items-start">
                  <div className="relative w-32 h-20 rounded-xl border-2 border-dashed border-gray-600 bg-[#141E33] flex flex-col items-center justify-center overflow-hidden flex-shrink-0 group">
                    {heroForm.image ? (
                      <>
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img
                          src={heroForm.image}
                          alt="Preview Hero"
                          className="w-full h-full object-cover"
                          onError={(e) => {
                            (e.currentTarget as HTMLImageElement).src = "/images/slide 1.png";
                          }}
                        />
                        <div className="absolute inset-0 bg-black/60 opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center">
                          <button
                            type="button"
                            onClick={() => setHeroForm((prev) => ({ ...prev, image: "" }))}
                            className="p-1 rounded bg-red-600 text-white text-xs hover:bg-red-700"
                            title="Hapus gambar"
                          >
                            <X className="w-4 h-4" />
                          </button>
                        </div>
                      </>
                    ) : (
                      <div className="flex flex-col items-center justify-center p-2 text-center text-gray-500">
                        <ImageIcon className="w-6 h-6 mb-1 text-gray-400" />
                        <span className="text-[10px]">Preview</span>
                      </div>
                    )}
                  </div>

                  <div className="flex-1 w-full space-y-2.5">
                    <label className="cursor-pointer inline-flex items-center justify-center gap-2 px-4 py-2 rounded-lg bg-[#1A263D] hover:bg-[#233352] border border-gray-600 text-white font-medium text-xs transition-colors">
                      <Upload className="w-4 h-4 text-purple-400" />
                      <span>{uploadingImage ? "Mengunggah..." : "Upload File Gambar"}</span>
                      <input
                        type="file"
                        accept="image/*"
                        className="hidden"
                        disabled={uploadingImage}
                        onChange={(e) => handleImageUpload(e, "hero")}
                      />
                    </label>
                    <input
                      type="text"
                      value={heroForm.image}
                      onChange={(e) => setHeroForm({ ...heroForm, image: e.target.value })}
                      placeholder="Atau masukkan URL gambar (https://... atau /images/slide 1.png)"
                      className="w-full px-3 py-2 rounded-lg bg-[#141E33] border border-gray-700 text-white text-xs focus:outline-none focus:border-purple-500"
                    />
                  </div>
                </div>
              </div>

              <div className="pt-2 flex justify-end gap-3">
                <button
                  type="button"
                  onClick={() => setHeroModalOpen(false)}
                  className="px-4 py-2 rounded-lg bg-gray-800 hover:bg-gray-700 text-gray-300 font-semibold"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={formLoading || uploadingImage}
                  className="px-5 py-2 rounded-lg bg-purple-600 hover:bg-purple-700 text-white font-semibold disabled:opacity-50"
                >
                  {formLoading ? "Menyimpan..." : "Simpan Slide"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL KONFIRMASI HENTIKAN SESSION */}
      {sessionToTerminate && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm animate-in fade-in">
          <div className="bg-[#0B1220] border border-red-800/60 rounded-2xl w-full max-w-md p-6 text-white shadow-2xl">
            <div className="flex items-center gap-3 text-red-400 mb-3">
              <PowerOff className="w-6 h-6" />
              <h3 className="text-lg font-bold">Konfirmasi Hentikan Session</h3>
            </div>
            <p className="text-xs sm:text-sm text-gray-300 leading-relaxed mb-6">
              Apakah Anda yakin ingin menghentikan session akun{" "}
              <strong className="text-white">{sessionToTerminate.user_name}</strong> (
              {sessionToTerminate.user_email})? Admin tersebut akan langsung keluar dari halaman admin.
            </p>
            <div className="flex justify-end gap-3 text-xs sm:text-sm">
              <button
                type="button"
                onClick={() => setSessionToTerminate(null)}
                className="px-4 py-2 rounded-lg bg-gray-800 hover:bg-gray-700 text-gray-300 font-semibold"
              >
                Batal
              </button>
              <button
                type="button"
                disabled={formLoading}
                onClick={async () => {
                  const id = sessionToTerminate.id;
                  setSessionToTerminate(null);
                  await handleTerminateSession(id);
                }}
                className="px-5 py-2 rounded-lg bg-red-600 hover:bg-red-700 text-white font-semibold disabled:opacity-50"
              >
                {formLoading ? "Menghentikan..." : "Ya, Hentikan Session"}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* MODAL 3: FORM TAMBAH / EDIT AKUN ADMIN */}
      {userModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm animate-in fade-in">
          <div className="bg-[#0B1220] border border-gray-700 rounded-2xl w-full max-w-md p-6 text-white shadow-2xl relative">
            <button
              onClick={() => setUserModalOpen(false)}
              className="absolute top-4 right-4 text-gray-400 hover:text-white p-1 rounded-lg bg-gray-800/50"
            >
              <X className="w-5 h-5" />
            </button>

            <h3 className="text-lg font-bold mb-5 flex items-center gap-2">
              <Users className="w-5 h-5 text-emerald-400" />
              <span>{userForm.id ? "Edit Akun Admin" : "Tambah Akun Admin Baru"}</span>
            </h3>

            <form onSubmit={handleSaveUser} className="space-y-4 text-xs sm:text-sm">
              <div>
                <label className="block font-semibold text-gray-300 mb-1">Nama Akun (untuk Login)</label>
                <input
                  type="text"
                  required
                  value={userForm.nama}
                  onChange={(e) => setUserForm({ ...userForm, nama: e.target.value })}
                  placeholder="Contoh: Admin 1"
                  className="w-full px-3.5 py-2.5 rounded-lg bg-[#141E33] border border-gray-700 text-white focus:outline-none focus:border-emerald-500"
                />
              </div>

              <div>
                <label className="block font-semibold text-gray-300 mb-1">Email (untuk Kode OTP)</label>
                <input
                  type="email"
                  required
                  value={userForm.email}
                  onChange={(e) => setUserForm({ ...userForm, email: e.target.value })}
                  placeholder="admin@gmail.com"
                  className="w-full px-3.5 py-2.5 rounded-lg bg-[#141E33] border border-gray-700 text-white focus:outline-none focus:border-emerald-500"
                />
              </div>

              <div>
                <label className="block font-semibold text-gray-300 mb-1">Password</label>
                <input
                  type="text"
                  required
                  value={userForm.password}
                  onChange={(e) => setUserForm({ ...userForm, password: e.target.value })}
                  placeholder="Masukkan password akun"
                  className="w-full px-3.5 py-2.5 rounded-lg bg-[#141E33] border border-gray-700 text-white focus:outline-none focus:border-emerald-500"
                />
              </div>

              <div>
                <label className="block font-semibold text-gray-300 mb-1">Role</label>
                <select
                  value={userForm.role}
                  onChange={(e) => setUserForm({ ...userForm, role: e.target.value })}
                  className="w-full px-3.5 py-2.5 rounded-lg bg-[#141E33] border border-gray-700 text-white focus:outline-none focus:border-emerald-500"
                >
                  <option value="admin">admin</option>
                  <option value="super-admin">super-admin</option>
                </select>
              </div>

              <div className="pt-2 flex justify-end gap-3">
                <button
                  type="button"
                  onClick={() => setUserModalOpen(false)}
                  className="px-4 py-2 rounded-lg bg-gray-800 hover:bg-gray-700 text-gray-300 font-semibold"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={formLoading}
                  className="px-5 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white font-semibold disabled:opacity-50"
                >
                  {formLoading ? "Menyimpan..." : "Simpan Akun"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL 1: FORM TAMBAH / EDIT BERITA */}
      {articleModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm animate-in fade-in">
          <div className="relative w-full max-w-2xl bg-[#0e1726] border-2 border-[#C40000] rounded-2xl p-6 sm:p-8 text-white shadow-2xl max-h-[90vh] overflow-y-auto">
            <button
              onClick={() => setArticleModalOpen(false)}
              className="absolute top-4 right-4 text-gray-400 hover:text-white p-1 rounded-lg bg-gray-800"
            >
              <X className="w-5 h-5" />
            </button>

            <h3 className="text-lg sm:text-xl font-bold mb-4 flex items-center gap-2">
              <Newspaper className="w-5 h-5 text-[#C40000]" />
              <span>{articleForm.id ? "Edit Artikel Berita" : "Tambah Artikel Berita Baru"}</span>
            </h3>

            <form onSubmit={handleSaveArticle} className="space-y-4 text-xs sm:text-sm">
              <div>
                <label className="block font-semibold text-gray-300 mb-1">Judul Berita</label>
                <input
                  type="text"
                  required
                  value={articleForm.title}
                  onChange={(e) => handleTitleChange(e.target.value)}
                  placeholder="Contoh: Sansidam Jaya Gelar Sosialisasi Keamanan Siber"
                  className="w-full px-3.5 py-2.5 rounded-lg bg-[#141E33] border border-gray-700 text-white focus:outline-none focus:border-[#C40000]"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block font-semibold text-gray-300 mb-1">Slug URL</label>
                  <input
                    type="text"
                    required
                    value={articleForm.slug}
                    onChange={(e) => setArticleForm({ ...articleForm, slug: e.target.value })}
                    className="w-full px-3.5 py-2.5 rounded-lg bg-[#141E33] border border-gray-700 text-white font-mono text-xs focus:outline-none focus:border-[#C40000]"
                  />
                </div>

                <div>
                  <label className="block font-semibold text-gray-300 mb-1">Kategori</label>
                  <select
                    value={articleForm.category}
                    onChange={(e) => setArticleForm({ ...articleForm, category: e.target.value })}
                    className="w-full px-3.5 py-2.5 rounded-lg bg-[#141E33] border border-gray-700 text-white focus:outline-none focus:border-[#C40000]"
                  >
                    <option value="Kegiatan">Kegiatan</option>
                    <option value="Sosialisasi">Sosialisasi</option>
                    <option value="Persit">Persit</option>
                    <option value="Edukasi">Edukasi</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="block font-semibold text-gray-300 mb-1">Ringkasan Singkat (Excerpt)</label>
                <textarea
                  rows={2}
                  required
                  value={articleForm.excerpt}
                  onChange={(e) => setArticleForm({ ...articleForm, excerpt: e.target.value })}
                  placeholder="Ringkasan 1-2 kalimat untuk kartu preview..."
                  className="w-full px-3.5 py-2 rounded-lg bg-[#141E33] border border-gray-700 text-white focus:outline-none focus:border-[#C40000]"
                />
              </div>

              <div>
                <label className="block font-semibold text-gray-300 mb-1">Isi Lengkap Berita (Content)</label>
                <textarea
                  rows={6}
                  required
                  value={articleForm.content}
                  onChange={(e) => setArticleForm({ ...articleForm, content: e.target.value })}
                  placeholder="Tuliskan isi berita lengkap di sini (paragraf bisa dipisah dengan enter)..."
                  className="w-full px-3.5 py-2 rounded-lg bg-[#141E33] border border-gray-700 text-white focus:outline-none focus:border-[#C40000]"
                />
              </div>

              {/* Upload Foto atau Masukkan URL + Kotak Preview 1:1 */}
              <div>
                <label className="block font-semibold text-gray-300 mb-1">Foto Berita</label>
                <div className="flex flex-col sm:flex-row gap-4 items-start">
                  {/* Kotak Preview 1:1 */}
                  <div className="relative w-28 h-28 sm:w-32 sm:h-32 rounded-xl border-2 border-dashed border-gray-600 bg-[#141E33] flex flex-col items-center justify-center overflow-hidden flex-shrink-0 group">
                    {articleForm.image ? (
                      <>
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img
                          src={articleForm.image}
                          alt="Preview Foto Berita"
                          className="w-full h-full object-cover"
                          onError={(e) => {
                            (e.currentTarget as HTMLImageElement).src = "/images/berita-1.svg";
                          }}
                        />
                        <div className="absolute inset-0 bg-black/60 opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center">
                          <button
                            type="button"
                            onClick={() => setArticleForm((prev) => ({ ...prev, image: "" }))}
                            className="p-1 rounded bg-red-600 text-white text-xs hover:bg-red-700"
                            title="Hapus foto"
                          >
                            <X className="w-4 h-4" />
                          </button>
                        </div>
                      </>
                    ) : (
                      <div className="flex flex-col items-center justify-center p-2 text-center text-gray-500">
                        <ImageIcon className="w-7 h-7 mb-1 text-gray-400" />
                        <span className="text-[10px] leading-tight font-medium">Kotak 1:1 Preview</span>
                      </div>
                    )}
                  </div>

                  {/* Input URL & Tombol Upload */}
                  <div className="flex-1 w-full space-y-2">
                    <div className="flex flex-col sm:flex-row gap-2 items-center">
                      <input
                        type="text"
                        required
                        value={articleForm.image}
                        onChange={(e) => setArticleForm({ ...articleForm, image: e.target.value })}
                        placeholder="Ketik URL gambar atau klik Upload File..."
                        className="w-full px-3.5 py-2.5 rounded-lg bg-[#141E33] border border-gray-700 text-white text-xs font-mono focus:outline-none focus:border-[#C40000]"
                      />
                      <label className="w-full sm:w-auto justify-center flex-shrink-0 cursor-pointer inline-flex items-center gap-1.5 px-3.5 py-2.5 rounded-lg bg-[#1a263d] hover:bg-[#253759] text-gray-200 text-xs font-semibold border border-gray-700 transition-colors">
                        <Upload className="w-4 h-4 text-[#03A9F4]" />
                        <span>{uploadingImage ? "Mengunggah..." : "Upload File"}</span>
                        <input
                          type="file"
                          accept="image/*"
                          onChange={(e) => handleImageUpload(e, "article")}
                          className="hidden"
                          disabled={uploadingImage}
                        />
                      </label>
                    </div>
                    <p className="text-[11px] text-gray-400">
                      Format didukung: JPG, PNG, WebP, SVG. File otomatis terpasang dan dapat langsung dilihat pada kotak preview 1:1.
                    </p>
                  </div>
                </div>
              </div>

              <div className="flex items-center gap-2 pt-1">
                <input
                  type="checkbox"
                  id="featured-check"
                  checked={articleForm.featured}
                  onChange={(e) => setArticleForm({ ...articleForm, featured: e.target.checked })}
                  className="w-4 h-4 rounded text-[#C40000] focus:ring-[#C40000] bg-gray-800 border-gray-700"
                />
                <label htmlFor="featured-check" className="text-xs text-gray-300 cursor-pointer">
                  Jadikan sebagai Berita Utama (Featured di Beranda)
                </label>
              </div>

              <div className="flex justify-end gap-3 pt-4 border-t border-gray-800">
                <button
                  type="button"
                  onClick={() => setArticleModalOpen(false)}
                  className="px-4 py-2 rounded-lg bg-gray-800 hover:bg-gray-700 text-gray-300 font-semibold"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={formLoading}
                  className="px-5 py-2 rounded-lg bg-[#C40000] hover:bg-[#a30000] text-white font-semibold flex items-center gap-2 shadow-lg shadow-red-950/50"
                >
                  {formLoading && <RefreshCw className="w-4 h-4 animate-spin" />}
                  <span>Simpan Berita</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL 2: FORM TAMBAH / EDIT GALERI */}
      {galleryModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm animate-in fade-in">
          <div className="relative w-full max-w-lg bg-[#0e1726] border-2 border-[#03A9F4] rounded-2xl p-6 sm:p-8 text-white shadow-2xl max-h-[90vh] overflow-y-auto">
            <button
              onClick={() => setGalleryModalOpen(false)}
              className="absolute top-4 right-4 text-gray-400 hover:text-white p-1 rounded-lg bg-gray-800"
            >
              <X className="w-5 h-5" />
            </button>

            <h3 className="text-lg sm:text-xl font-bold mb-4 flex items-center gap-2">
              <ImageIcon className="w-5 h-5 text-[#03A9F4]" />
              <span>{galleryForm.id ? "Edit Foto Galeri" : "Tambah Foto Galeri Baru"}</span>
            </h3>

            <form onSubmit={handleSaveGallery} className="space-y-4 text-xs sm:text-sm">
              <div>
                <label className="block font-semibold text-gray-300 mb-1">Judul Dokumentasi</label>
                <input
                  type="text"
                  required
                  value={galleryForm.title}
                  onChange={(e) => setGalleryForm({ ...galleryForm, title: e.target.value })}
                  placeholder="Contoh: Apel Pagi dan Kesiapsiagaan Anggota"
                  className="w-full px-3.5 py-2.5 rounded-lg bg-[#141E33] border border-gray-700 text-white focus:outline-none focus:border-[#03A9F4]"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block font-semibold text-gray-300 mb-1">Kategori</label>
                  <select
                    value={galleryForm.category}
                    onChange={(e) => setGalleryForm({ ...galleryForm, category: e.target.value })}
                    className="w-full px-3.5 py-2.5 rounded-lg bg-[#141E33] border border-gray-700 text-white focus:outline-none focus:border-[#03A9F4]"
                  >
                    <option value="Kegiatan Resmi">Kegiatan Resmi</option>
                    <option value="Persit KCK">Persit KCK</option>
                    <option value="Olahraga & Bintal">Olahraga & Bintal</option>
                    <option value="Sosialisasi">Sosialisasi</option>
                  </select>
                </div>

                <div>
                  <label className="block font-semibold text-gray-300 mb-1">Tanggal Kegiatan</label>
                  <input
                    type="date"
                    required
                    value={galleryForm.year}
                    onChange={(e) => setGalleryForm({ ...galleryForm, year: e.target.value })}
                    className="w-full px-3.5 py-2.5 rounded-lg bg-[#141E33] border border-gray-700 text-white font-mono focus:outline-none focus:border-[#03A9F4]"
                  />
                </div>
              </div>

              {/* Upload Foto atau Masukkan URL + Kotak Preview 1:1 */}
              <div>
                <label className="block font-semibold text-gray-300 mb-1">Foto Dokumentasi</label>
                <div className="flex flex-col sm:flex-row gap-4 items-start">
                  {/* Kotak Preview 1:1 */}
                  <div className="relative w-28 h-28 sm:w-32 sm:h-32 rounded-xl border-2 border-dashed border-gray-600 bg-[#141E33] flex flex-col items-center justify-center overflow-hidden flex-shrink-0 group">
                    {galleryForm.image ? (
                      <>
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img
                          src={galleryForm.image}
                          alt="Preview Foto Galeri"
                          className="w-full h-full object-cover"
                          onError={(e) => {
                            (e.currentTarget as HTMLImageElement).src = "/images/galeri-1.svg";
                          }}
                        />
                        <div className="absolute inset-0 bg-black/60 opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center">
                          <button
                            type="button"
                            onClick={() => setGalleryForm((prev) => ({ ...prev, image: "" }))}
                            className="p-1 rounded bg-red-600 text-white text-xs hover:bg-red-700"
                            title="Hapus foto"
                          >
                            <X className="w-4 h-4" />
                          </button>
                        </div>
                      </>
                    ) : (
                      <div className="flex flex-col items-center justify-center p-2 text-center text-gray-500">
                        <ImageIcon className="w-7 h-7 mb-1 text-gray-400" />
                        <span className="text-[10px] leading-tight font-medium">Kotak 1:1 Preview</span>
                      </div>
                    )}
                  </div>

                  {/* Input URL & Tombol Upload */}
                  <div className="flex-1 w-full space-y-2">
                    <div className="flex flex-col sm:flex-row gap-2 items-center">
                      <input
                        type="text"
                        required
                        value={galleryForm.image}
                        onChange={(e) => setGalleryForm({ ...galleryForm, image: e.target.value })}
                        placeholder="Ketik URL gambar atau klik Upload File..."
                        className="w-full px-3.5 py-2.5 rounded-lg bg-[#141E33] border border-gray-700 text-white text-xs font-mono focus:outline-none focus:border-[#03A9F4]"
                      />
                      <label className="w-full sm:w-auto justify-center flex-shrink-0 cursor-pointer inline-flex items-center gap-1.5 px-3.5 py-2.5 rounded-lg bg-[#1a263d] hover:bg-[#253759] text-gray-200 text-xs font-semibold border border-gray-700 transition-colors">
                        <Upload className="w-4 h-4 text-[#03A9F4]" />
                        <span>{uploadingImage ? "Mengunggah..." : "Upload File"}</span>
                        <input
                          type="file"
                          accept="image/*"
                          onChange={(e) => handleImageUpload(e, "gallery")}
                          className="hidden"
                          disabled={uploadingImage}
                        />
                      </label>
                    </div>
                    <p className="text-[11px] text-gray-400">
                      Format didukung: JPG, PNG, WebP, SVG. File otomatis terpasang dan dapat langsung dilihat pada kotak preview 1:1.
                    </p>
                  </div>
                </div>
              </div>

              <div>
                <label className="block font-semibold text-gray-300 mb-1">Keterangan Foto (Caption)</label>
                <textarea
                  rows={3}
                  value={galleryForm.caption}
                  onChange={(e) => setGalleryForm({ ...galleryForm, caption: e.target.value })}
                  placeholder="Keterangan singkat saat foto dilihat di preview..."
                  className="w-full px-3.5 py-2 rounded-lg bg-[#141E33] border border-gray-700 text-white focus:outline-none focus:border-[#03A9F4]"
                />
              </div>

              <div className="flex justify-end gap-3 pt-4 border-t border-gray-800">
                <button
                  type="button"
                  onClick={() => setGalleryModalOpen(false)}
                  className="px-4 py-2 rounded-lg bg-gray-800 hover:bg-gray-700 text-gray-300 font-semibold"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={formLoading}
                  className="px-5 py-2 rounded-lg bg-[#009038] hover:bg-[#00732c] text-white font-semibold flex items-center gap-2 shadow-lg shadow-green-950/50"
                >
                  {formLoading && <RefreshCw className="w-4 h-4 animate-spin" />}
                  <span>Simpan Foto</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL 3: KONFIRMASI HAPUS */}
      {deleteConfirmOpen && itemToDelete && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm animate-in fade-in">
          <div className="w-full max-w-sm bg-[#0e1726] border border-red-700/80 rounded-2xl p-6 text-white shadow-2xl text-center space-y-4">
            <div className="w-12 h-12 rounded-full bg-red-950/80 border border-red-600 flex items-center justify-center text-red-400 mx-auto">
              <Trash2 className="w-6 h-6" />
            </div>
            <h4 className="text-base font-bold">Hapus {itemToDelete.type === "article" ? "Berita" : "Galeri"}?</h4>
            <p className="text-xs text-gray-300 leading-relaxed">
              Apakah Anda yakin ingin menghapus <strong>&quot;{itemToDelete.title}&quot;</strong>? Tindakan ini tidak dapat
              dibatalkan.
            </p>
            <div className="flex justify-center gap-3 pt-2">
              <button
                onClick={() => setDeleteConfirmOpen(false)}
                className="px-4 py-2 rounded-lg bg-gray-800 hover:bg-gray-700 text-xs font-semibold text-gray-300"
              >
                Batal
              </button>
              <button
                onClick={confirmDelete}
                disabled={formLoading}
                className="px-4 py-2 rounded-lg bg-red-600 hover:bg-red-700 text-xs font-semibold text-white flex items-center gap-1.5"
              >
                {formLoading && <RefreshCw className="w-3.5 h-3.5 animate-spin" />}
                <span>Ya, Hapus</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
