"use client";

import { useEffect, useState, useRef } from "react";
import { X, ShieldAlert, User, Lock, KeyRound, ArrowRight, CheckCircle2, AlertCircle, RefreshCw } from "lucide-react";
import { supabase } from "@/lib/supabase";

const SESSION_DURATION_MS = 72 * 60 * 60 * 1000; // 72 jam
const SESSION_STORAGE_KEY = "super_admin_login_at";
const SESSION_TOKEN_KEY = "admin_session_token";
const SESSION_USER_KEY = "admin_session_user";

export default function SuperAdminModal() {
  const [isOpen, setIsOpen] = useState(false);
  const [step, setStep] = useState<"credentials" | "otp">("credentials");
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [matchedUser, setMatchedUser] = useState<{
    id: number;
    nama: string;
    email: string;
    role: string;
  } | null>(null);
  // 8-digit OTP state
  const [otp, setOtp] = useState(["", "", "", "", "", "", "", ""]);
  const [isLoading, setIsLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState("");
  const [successMsg, setSuccessMsg] = useState("");
  const [resendCooldown, setResendCooldown] = useState(0);

  const otpInputsRef = useRef<(HTMLInputElement | null)[]>([]);

  // 1. Shortcut listener: Alt + A + D
  useEffect(() => {
    const pressedKeys = new Set<string>();

    const handleKeyDown = async (e: KeyboardEvent) => {
      const key = e.key.toLowerCase();
      pressedKeys.add(key);

      const isAlt = e.altKey || pressedKeys.has("alt");
      const hasA = pressedKeys.has("a");
      const hasD = pressedKeys.has("d");

      if (isAlt && hasA && hasD) {
        e.preventDefault();
        pressedKeys.clear();

        // Cek apakah session 72 jam masih aktif di localStorage & database admin_sessions
        const loginAtStr = localStorage.getItem(SESSION_STORAGE_KEY);
        const sessionToken = localStorage.getItem(SESSION_TOKEN_KEY);
        const isWithin72Hours =
          loginAtStr !== null && Date.now() - Number(loginAtStr) < SESSION_DURATION_MS;

        if (isWithin72Hours && sessionToken) {
          const { data: authData } = await supabase.auth.getSession();
          const { data: dbSession } = await supabase
            .from("admin_sessions")
            .select("is_active, expires_at")
            .eq("token_hash", sessionToken)
            .maybeSingle();

          if (
            authData.session &&
            dbSession &&
            dbSession.is_active &&
            new Date(dbSession.expires_at).getTime() > Date.now()
          ) {
            window.location.href = "/super-admin";
            return;
          }
        }

        // Jika expired, dihentikan oleh super-admin, atau belum login, bersihkan session lama & buka modal login
        if (loginAtStr !== null || sessionToken !== null) {
          localStorage.removeItem(SESSION_STORAGE_KEY);
          localStorage.removeItem(SESSION_TOKEN_KEY);
          localStorage.removeItem(SESSION_USER_KEY);
          await supabase.auth.signOut();
        }

        setIsOpen((prev) => !prev);
        setStep("credentials");
        setErrorMsg("");
        setSuccessMsg("");
      }
    };

    const handleKeyUp = (e: KeyboardEvent) => {
      pressedKeys.delete(e.key.toLowerCase());
      if (e.key === "Alt") {
        pressedKeys.delete("alt");
      }
    };

    window.addEventListener("keydown", handleKeyDown);
    window.addEventListener("keyup", handleKeyUp);

    return () => {
      window.removeEventListener("keydown", handleKeyDown);
      window.removeEventListener("keyup", handleKeyUp);
    };
  }, []);

  // Timer cooldown for OTP resend
  useEffect(() => {
    if (resendCooldown > 0) {
      const timer = setTimeout(() => setResendCooldown((c) => c - 1), 1000);
      return () => clearTimeout(timer);
    }
  }, [resendCooldown]);

  // Handle closing modal
  const handleClose = () => {
    setIsOpen(false);
    setStep("credentials");
    setErrorMsg("");
    setSuccessMsg("");
    setUsername("");
    setPassword("");
    setMatchedUser(null);
    setOtp(["", "", "", "", "", "", "", ""]);
  };

  // Step 1: Verify Nama Akun & Password against public.user, then Send OTP to user's email
  const handleCredentialsSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg("");
    setSuccessMsg("");

    const cleanUsername = username.trim();
    const cleanPassword = password;

    if (!cleanUsername || !cleanPassword) {
      setErrorMsg("Harap masukkan nama akun dan password.");
      return;
    }

    setIsLoading(true);
    try {
      const { data: rpcData, error: userError } = await supabase.rpc("verify_admin_credentials", {
        p_nama: cleanUsername,
        p_password: cleanPassword,
      });

      if (userError) {
        setErrorMsg("Gagal memeriksa akun: " + userError.message);
        return;
      }

      const userRecord = Array.isArray(rpcData) ? rpcData[0] : rpcData;

      if (!userRecord) {
        setErrorMsg("Nama akun atau password salah.");
        return;
      }

      if (!userRecord.email) {
        setErrorMsg("Akun ini belum memiliki email untuk pengiriman kode OTP.");
        return;
      }

      const cleanEmail = userRecord.email.trim().toLowerCase();

      // Send OTP to user's registered email via Supabase Auth
      // shouldCreateUser: true agar akun baru yang dibuat Super Admin otomatis terdaftar di Supabase Auth
      const { error } = await supabase.auth.signInWithOtp({
        email: cleanEmail,
        options: {
          shouldCreateUser: true,
        },
      });

      if (error) {
        const msg = error.message.toLowerCase();
        if (
          msg.includes("user not found") ||
          msg.includes("signups not allowed") ||
          msg.includes("user_not_found") ||
          error.status === 400 ||
          error.status === 422
        ) {
          setErrorMsg(
            "Email akun belum terdaftar / belum dikonfirmasi di Supabase Auth. Pastikan akun email telah dibuat di Authentication > Users."
          );
        } else if (msg.includes("rate limit") || msg.includes("over_email_send_rate_limit")) {
          setErrorMsg("Batas pengiriman email terlampaui. Mohon tunggu beberapa saat sebelum mencoba lagi.");
        } else {
          setErrorMsg(error.message || "Gagal mengirim kode OTP.");
        }
      } else {
        setMatchedUser({
          id: userRecord.id,
          nama: userRecord.nama,
          email: cleanEmail,
          role: userRecord.role || "admin",
        });
        setSuccessMsg(`Kode OTP (8 digit) telah dikirimkan ke email ${cleanEmail}`);
        setStep("otp");
        setOtp(["", "", "", "", "", "", "", ""]);
        setResendCooldown(60);
      }
    } catch (err: any) {
      setErrorMsg(err.message || "Terjadi kesalahan koneksi ke server Supabase.");
    } finally {
      setIsLoading(false);
    }
  };

  // Step 2: Handle 8-Digit OTP input typing & auto-focus
  const handleOtpChange = (index: number, value: string) => {
    if (value.length > 1) {
      // If pasted full OTP (e.g. 8 digits)
      const pasted = value.replace(/\D/g, "").slice(0, 8).split("");
      const newOtp = [...otp];
      pasted.forEach((char, i) => {
        newOtp[i] = char;
      });
      setOtp(newOtp);
      const nextIdx = Math.min(pasted.length, 7);
      otpInputsRef.current[nextIdx]?.focus();
      return;
    }

    const digit = value.replace(/\D/g, "");
    const newOtp = [...otp];
    newOtp[index] = digit;
    setOtp(newOtp);

    // Auto focus next input
    if (digit && index < 7) {
      otpInputsRef.current[index + 1]?.focus();
    }
  };

  const handleOtpKeyDown = (index: number, e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === "Backspace" && !otp[index] && index > 0) {
      otpInputsRef.current[index - 1]?.focus();
    }
  };

  const handleOtpPaste = (e: React.ClipboardEvent<HTMLInputElement>) => {
    e.preventDefault();
    const pasted = e.clipboardData.getData("text").replace(/\D/g, "").slice(0, 8);
    if (!pasted) return;
    const newOtp = ["", "", "", "", "", "", "", ""];
    pasted.split("").forEach((char, i) => {
      newOtp[i] = char;
    });
    setOtp(newOtp);
    const nextIdx = Math.min(pasted.length - 1, 7);
    otpInputsRef.current[nextIdx]?.focus();
  };

  // Step 2: Verify 8-Digit OTP
  const handleOtpSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg("");
    setSuccessMsg("");

    const token = otp.join("");
    if (token.length < 8) {
      setErrorMsg("Harap masukkan 8 digit kode OTP secara lengkap.");
      return;
    }

    if (!matchedUser) {
      setErrorMsg("Sesi login tidak valid. Silakan ulangi dari awal.");
      setStep("credentials");
      return;
    }

    setIsLoading(true);
    try {
      const { error } = await supabase.auth.verifyOtp({
        email: matchedUser.email,
        token,
        type: "email",
      });

      if (error) {
        setErrorMsg("Kode OTP salah atau telah kadaluarsa. Silakan periksa kembali email Anda.");
      } else {
        const now = Date.now();
        const sessionToken = crypto.randomUUID();
        const expiresAt = new Date(now + SESSION_DURATION_MS).toISOString();

        // Catat riwayat login ke tabel admin_sessions
        await supabase.from("admin_sessions").insert([
          {
            token_hash: sessionToken,
            user_email: matchedUser.email,
            user_name: matchedUser.nama,
            user_role: matchedUser.role,
            is_active: true,
            login_at: new Date(now).toISOString(),
            last_seen_at: new Date(now).toISOString(),
            expires_at: expiresAt,
            user_agent: typeof navigator !== "undefined" ? navigator.userAgent : "unknown",
            ip_address: "client",
          },
        ]);

        localStorage.setItem(SESSION_STORAGE_KEY, now.toString());
        localStorage.setItem(SESSION_TOKEN_KEY, sessionToken);
        localStorage.setItem(
          SESSION_USER_KEY,
          JSON.stringify({
            id: matchedUser.id,
            nama: matchedUser.nama,
            email: matchedUser.email,
            role: matchedUser.role,
          })
        );

        setSuccessMsg("Verifikasi Berhasil! Mengalihkan ke Dashboard Admin...");
        setTimeout(() => {
          window.location.href = "/super-admin";
        }, 800);
      }
    } catch (err: any) {
      setErrorMsg(err.message || "Gagal memverifikasi OTP.");
    } finally {
      setIsLoading(false);
    }
  };

  // Resend OTP
  const handleResendOtp = async () => {
    if (resendCooldown > 0 || isLoading || !matchedUser) return;
    setIsLoading(true);
    setErrorMsg("");
    try {
      const { error } = await supabase.auth.signInWithOtp({
        email: matchedUser.email,
        options: { shouldCreateUser: false },
      });
      if (error) {
        setErrorMsg(error.message);
      } else {
        setSuccessMsg("Kode OTP baru (8 digit) telah dikirim.");
        setResendCooldown(60);
      }
    } catch (err: any) {
      setErrorMsg("Gagal mengirim ulang OTP.");
    } finally {
      setIsLoading(false);
    }
  };

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-[999999] flex items-center justify-center p-3 sm:p-4 bg-black/80 backdrop-blur-md transition-all animate-in fade-in duration-200">
      {/* Modal Box */}
      <div className="relative w-full max-w-lg bg-[#0B1220] border-2 border-[#C40000] rounded-2xl p-5 sm:p-7 text-white shadow-2xl shadow-red-950/50 overflow-hidden">
        {/* Glow decoration */}
        <div className="absolute -top-24 -right-24 w-48 h-48 bg-[#C40000]/20 rounded-full blur-3xl pointer-events-none" />
        <div className="absolute -bottom-24 -left-24 w-48 h-48 bg-[#03A9F4]/20 rounded-full blur-3xl pointer-events-none" />

        {/* Close button */}
        <button
          onClick={handleClose}
          className="absolute top-4 right-4 text-gray-400 hover:text-white p-1 rounded-lg bg-gray-800/50 hover:bg-gray-800 transition-colors"
          aria-label="Tutup"
        >
          <X className="w-5 h-5" />
        </button>

        {/* Header icon & badge */}
        <div className="flex items-center gap-3 mb-4">
          <div className="w-10 h-10 rounded-xl bg-[#C40000]/20 border border-[#C40000] flex items-center justify-center text-[#C40000]">
            <ShieldAlert className="w-5 h-5" />
          </div>
          <div>
            <span className="text-[10px] font-bold tracking-widest text-[#03A9F4] uppercase">
              Akses Khusus Terbatas
            </span>
            <h3 className="text-xl font-bold tracking-tight text-white">Super Admin Portal</h3>
          </div>
        </div>

        {/* Dynamic Step description */}
        <p className="text-xs text-gray-300 leading-relaxed mb-5">
          {step === "credentials"
            ? "Masukkan Nama Akun dan Password Admin/Super Admin. Kode OTP akan dikirim ke email yang terhubung dengan akun tersebut."
            : `Masukkan 8 digit kode OTP yang telah dikirim ke ${matchedUser?.email || "email Anda"}.`}
        </p>

        {/* Notifications */}
        {errorMsg && (
          <div className="mb-4 p-3 rounded-lg bg-red-950/70 border border-red-500/50 flex items-start gap-2.5 text-xs text-red-200 leading-relaxed">
            <AlertCircle className="w-4 h-4 text-red-400 flex-shrink-0 mt-0.5" />
            <span>{errorMsg}</span>
          </div>
        )}
        {successMsg && (
          <div className="mb-4 p-3 rounded-lg bg-emerald-950/70 border border-emerald-500/50 flex items-start gap-2.5 text-xs text-emerald-200">
            <CheckCircle2 className="w-4 h-4 text-emerald-400 flex-shrink-0 mt-0.5" />
            <span>{successMsg}</span>
          </div>
        )}

        {/* POPUP 1: FORM INPUT NAMA AKUN & PASSWORD */}
        {step === "credentials" && (
          <form onSubmit={handleCredentialsSubmit} className="space-y-4">
            <div>
              <label htmlFor="admin-username" className="block text-xs font-semibold text-gray-300 mb-1.5">
                Nama Akun
              </label>
              <div className="relative">
                <User className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400" />
                <input
                  id="admin-username"
                  type="text"
                  required
                  placeholder="Contoh: Super Admin 1"
                  value={username}
                  onChange={(e) => setUsername(e.target.value)}
                  disabled={isLoading}
                  autoFocus
                  className="w-full pl-10 pr-4 py-2.5 rounded-lg bg-[#141E33] border border-gray-700 text-sm text-white placeholder-gray-500 focus:outline-none focus:border-[#C40000] focus:ring-1 focus:ring-[#C40000] transition-colors"
                />
              </div>
            </div>

            <div>
              <label htmlFor="admin-password" className="block text-xs font-semibold text-gray-300 mb-1.5">
                Password
              </label>
              <div className="relative">
                <Lock className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400" />
                <input
                  id="admin-password"
                  type="password"
                  required
                  placeholder="Masukkan password akun"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  disabled={isLoading}
                  className="w-full pl-10 pr-4 py-2.5 rounded-lg bg-[#141E33] border border-gray-700 text-sm text-white placeholder-gray-500 focus:outline-none focus:border-[#C40000] focus:ring-1 focus:ring-[#C40000] transition-colors"
                />
              </div>
            </div>

            <button
              type="submit"
              disabled={isLoading}
              className="w-full mt-2 py-3 rounded-lg bg-[#C40000] hover:bg-[#a30000] active:scale-[0.99] disabled:opacity-50 text-white font-semibold text-sm transition-all flex items-center justify-center gap-2 shadow-lg shadow-red-900/30"
            >
              {isLoading ? (
                <>
                  <RefreshCw className="w-4 h-4 animate-spin" />
                  <span>Memverifikasi Database Supabase...</span>
                </>
              ) : (
                <>
                  <span>Kirim Kode OTP (8 Digit)</span>
                  <ArrowRight className="w-4 h-4" />
                </>
              )}
            </button>
          </form>
        )}

        {/* POPUP 2: FORM INPUT 8 DIGIT KODE OTP */}
        {step === "otp" && (
          <form onSubmit={handleOtpSubmit} className="space-y-5">
            <div>
              <label className="block text-xs font-semibold text-gray-300 mb-2.5 text-center">
                Masukkan 8 Digit Kode OTP
              </label>
              {/* 8 boxes layout: responsive gap and size */}
              <div className="grid grid-cols-8 gap-1.5 sm:gap-2 justify-center">
                {otp.map((digit, idx) => (
                  <input
                    key={idx}
                    ref={(el) => {
                      otpInputsRef.current[idx] = el;
                    }}
                    type="text"
                    inputMode="numeric"
                    maxLength={1}
                    value={digit}
                    onChange={(e) => handleOtpChange(idx, e.target.value)}
                    onKeyDown={(e) => handleOtpKeyDown(idx, e)}
                    onPaste={handleOtpPaste}
                    disabled={isLoading}
                    autoFocus={idx === 0}
                    className="w-full aspect-[4/5] sm:aspect-square text-center text-lg sm:text-xl font-bold bg-[#141E33] border border-gray-700 rounded-lg text-white focus:outline-none focus:border-[#03A9F4] focus:ring-2 focus:ring-[#03A9F4]/40 transition-all p-0"
                  />
                ))}
              </div>
            </div>

            <button
              type="submit"
              disabled={isLoading || otp.join("").length < 8}
              className="w-full py-3 rounded-lg bg-[#009038] hover:bg-[#00732c] active:scale-[0.99] disabled:opacity-50 text-white font-semibold text-sm transition-all flex items-center justify-center gap-2 shadow-lg shadow-green-900/30"
            >
              {isLoading ? (
                <>
                  <RefreshCw className="w-4 h-4 animate-spin" />
                  <span>Memverifikasi OTP...</span>
                </>
              ) : (
                <>
                  <KeyRound className="w-4 h-4" />
                  <span>Konfirmasi & Masuk</span>
                </>
              )}
            </button>

            {/* Actions: Resend or Change Email */}
            <div className="flex items-center justify-between text-xs text-gray-400 pt-2 border-t border-gray-800">
              <button
                type="button"
                onClick={() => {
                  setStep("credentials");
                  setErrorMsg("");
                  setSuccessMsg("");
                }}
                className="hover:text-white transition-colors"
              >
                ← Ganti Email
              </button>

              <button
                type="button"
                onClick={handleResendOtp}
                disabled={resendCooldown > 0 || isLoading}
                className="hover:text-[#03A9F4] disabled:opacity-40 transition-colors"
              >
                {resendCooldown > 0 ? `Kirim ulang (${resendCooldown}s)` : "Kirim Ulang Kode"}
              </button>
            </div>
          </form>
        )}

        {/* Footer info badge */}
        <div className="mt-5 pt-3 border-t border-gray-800/80 text-[11px] text-gray-500 text-center">
          Pintasan: <kbd className="px-1.5 py-0.5 rounded bg-gray-800 text-gray-300 font-mono text-[10px]">Alt</kbd> + <kbd className="px-1.5 py-0.5 rounded bg-gray-800 text-gray-300 font-mono text-[10px]">A</kbd> + <kbd className="px-1.5 py-0.5 rounded bg-gray-800 text-gray-300 font-mono text-[10px]">D</kbd>
        </div>
      </div>
    </div>
  );
}
