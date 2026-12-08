"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  Lock,
  AlertTriangle,
  RefreshCw,
  Eye,
  EyeOff,
  CheckCircle,
  Home,
} from "lucide-react";
import { useAuth } from "@/context/AuthContext";
import VassgoLogo from "@/components/VassgoLogo";

export default function AdminLoginPage() {
  const router = useRouter();
  const { setAdminToken, showToast } = useAuth();

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const handleAdminAuthenticate = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMessage(null);
    if (!email.trim() || !password.trim()) {
      setErrorMessage("Please enter both Admin email and password.");
      return;
    }

    setLoading(true);
    try {
      const res = await fetch("/api/admin/auth", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          email: email.trim(),
          password: password.trim(),
        }),
      });

      const data = await res.json();
      if (res.ok && data.success && data.token) {
        localStorage.setItem("pc_admin_token", data.token);
        if (setAdminToken) setAdminToken(data.token);
        showToast("Admin Access Granted", "success");
        router.push("/admin");
      } else {
        setErrorMessage(data.error || "Invalid email or password.");
        showToast(data.error || "Access Denied", "error");
      }
    } catch {
      setErrorMessage("Network error during sign in.");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen flex items-center justify-center px-4 py-12 bg-[#1A1E1F] text-slate-100">
      <div className="w-full max-w-md space-y-6">
        <div className="text-center space-y-3">
          <div className="flex justify-center mx-auto">
            <VassgoLogo size="lg" variant="full-white" />
          </div>
          <div className="inline-flex items-center gap-1.5 px-3.5 py-1 rounded-full bg-[#51A7B0]/20 border border-[#51A7B0]/40 text-[#B8DCE0] text-[11px] font-extrabold uppercase tracking-widest">
            <Lock size={12} className="text-[#51A7B0]" /> Admin Portal
          </div>
          <h1 className="text-2xl font-black tracking-tight text-white">
            Property Clinic Admin Login
          </h1>
          <p className="text-xs text-slate-400 max-w-xs mx-auto">
            Sign in with your Admin Email and Password to manage Nagpur Sale Schemes &amp; Rentals.
          </p>
        </div>

        <div className="card p-6 bg-[#232728] border border-[#3C4446] shadow-2xl rounded-3xl space-y-5">
          {errorMessage && (
            <div className="p-3.5 bg-rose-950/80 border border-rose-800/80 rounded-2xl text-xs text-rose-200 flex items-start gap-2.5">
              <AlertTriangle size={16} className="text-rose-400 flex-shrink-0 mt-0.5" />
              <p className="font-semibold leading-relaxed">{errorMessage}</p>
            </div>
          )}

          <form onSubmit={handleAdminAuthenticate} className="space-y-4">
            <div>
              <label className="block text-xs font-bold text-slate-200 mb-1.5">
                Admin Email
              </label>
              <input
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="Enter admin email"
                className="w-full bg-[#1A1E1F] border border-[#3C4446] rounded-xl px-3.5 py-3 text-xs font-bold text-white outline-none focus:border-[#51A7B0] transition"
              />
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-200 mb-1.5">
                Password
              </label>
              <div className="relative">
                <input
                  type={showPassword ? "text" : "password"}
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Enter admin password"
                  className="w-full bg-[#1A1E1F] border border-[#3C4446] rounded-xl pl-3.5 pr-10 py-3 text-xs font-bold text-white outline-none focus:border-[#51A7B0] transition"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword(!showPassword)}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-200"
                >
                  {showPassword ? <EyeOff size={15} /> : <Eye size={15} />}
                </button>
              </div>
            </div>

            <button
              type="submit"
              disabled={loading}
              className="w-full py-3 px-4 rounded-xl bg-[#51A7B0] hover:bg-[#3F9099] text-white font-black text-xs flex items-center justify-center gap-2 shadow-lg transition disabled:opacity-50"
            >
              {loading ? (
                <>
                  <RefreshCw size={15} className="animate-spin" /> Signing in...
                </>
              ) : (
                <>
                  <CheckCircle size={15} /> Sign In to Admin Panel
                </>
              )}
            </button>
          </form>

          <div className="pt-2 border-t border-[#3C4446] text-center">
            <Link
              href="/"
              className="inline-flex items-center gap-1.5 text-xs text-slate-400 hover:text-white transition font-semibold"
            >
              <Home size={14} /> Back to Property Clinic
            </Link>
          </div>
        </div>
      </div>
    </div>
  );
}
