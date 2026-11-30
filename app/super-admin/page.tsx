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
}

export default function SuperAdminDashboard() {
  const router = useRouter();

  // Auth state
  const [user, setUser] = useState<any>(null);
  const [checkingAuth, setCheckingAuth] = useState(true);

  // Active Tab: 'articles' or 'galleries'
  const [activeTab, setActiveTab] = useState<"articles" | "galleries">("articles");

  // Data states
  const [articles, setArticles] = useState<ArticleItem[]>([]);
  const [galleries, setGalleries] = useState<GalleryRecord[]>([]);
  const [loadingData, setLoadingData] = useState(false);
  const [searchTerm, setSearchTerm] = useState("");

  // Modals
  const [articleModalOpen, setArticleModalOpen] = useState(false);
  const [galleryModalOpen, setGalleryModalOpen] = useState(false);
  const [deleteConfirmOpen, setDeleteConfirmOpen] = useState(false);
  const [itemToDelete, setItemToDelete] = useState<{ id: string; type: "article" | "gallery"; title: string } | null>(null);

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

  // 1. Check Authentication on Mount
  useEffect(() => {
    async function getSession() {
      const { data, error } = await supabase.auth.getSession();
      if (error || !data.session) {
        // Not authenticated, redirect to home
        router.push("/");
      } else {
        setUser(data.session.user);
        setCheckingAuth(false);
        fetchData();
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

  // 2. Fetch Data from Supabase
  const fetchData = async () => {
    setLoadingData(true);
    try {
      const [artRes, galRes] = await Promise.all([
        supabase.from("articles").select("*").order("published_at", { ascending: false }),
        supabase.from("galleries").select("*").order("created_at", { ascending: false }),
      ]);

      if (artRes.data) setArticles(artRes.data as ArticleItem[]);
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
  const handleImageUpload = async (e: React.ChangeEvent<HTMLInputElement>, target: "article" | "gallery") => {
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
        } else {
          setGalleryForm((prev) => ({ ...prev, image: validUrl }));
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
          } else {
            setGalleryForm((prev) => ({ ...prev, image: base64String }));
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
      const table = itemToDelete.type === "article" ? "articles" : "galleries";
      const { error } = await supabase.from(table).delete().eq("id", itemToDelete.id);

      if (error) throw error;

      setFeedback({
        type: "success",
        message: `${itemToDelete.type === "article" ? "Berita" : "Galeri"} berhasil dihapus!`,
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

  // Handle Logout
  const handleLogout = async () => {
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
                <span className="text-[10px] bg-[#C40000] text-white font-bold px-2 py-0.5 rounded">
                  SUPER ADMIN
                </span>
              </div>
              <p className="text-xs text-gray-400">Portal Pengelolaan Konten Website Resmi</p>
            </div>
          </div>

          <div className="flex items-center gap-4 text-xs">
            <span className="hidden sm:inline text-gray-400">
              Masuk sebagai: <strong className="text-white">{user?.email}</strong>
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
                } else {
                  setGalleryForm({
                    title: "",
                    category: "Kegiatan Resmi",
                    year: new Date().getFullYear().toString(),
                    image: "",
                    caption: "",
                  });
                  setGalleryModalOpen(true);
                }
              }}
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg bg-[#C40000] hover:bg-[#a30000] text-white font-semibold text-xs sm:text-sm shadow-lg shadow-red-950/50 transition-all active:scale-[0.98]"
            >
              <Plus className="w-4 h-4" />
              <span>{activeTab === "articles" ? "Tambah Berita Baru" : "Tambah Foto Galeri"}</span>
            </button>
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
          </div>

          <div className="relative w-full sm:w-64">
            <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" />
            <input
              type="text"
              placeholder={`Cari ${activeTab === "articles" ? "berita" : "galeri"}...`}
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
                    <th className="py-3.5 px-4">Tahun</th>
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
                        <td className="py-3 px-4 whitespace-nowrap font-mono text-xs">{gal.year}</td>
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
      </main>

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
                  <label className="block font-semibold text-gray-300 mb-1">Tahun Kegiatan</label>
                  <input
                    type="text"
                    required
                    value={galleryForm.year}
                    onChange={(e) => setGalleryForm({ ...galleryForm, year: e.target.value })}
                    placeholder="2026"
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
