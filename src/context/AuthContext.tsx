"use client";

import React, { createContext, useContext, useState, useEffect } from "react";
import { useRouter } from "next/navigation";
import { User, UserRole } from "@/types";

interface ToastMessage {
  id: string;
  type: "success" | "error" | "info" | "warning";
  text: string;
}

interface AuthContextType {
  user: User | null;
  role: UserRole | null;
  favorites: string[];
  toasts: ToastMessage[];
  adminToken: string | null;
  isAdminAuthenticated: boolean;
  login: (
    email: string,
    password: string,
    role?: UserRole
  ) => Promise<{ success: boolean; error?: string; notRegistered?: boolean; suspended?: boolean; user?: User; redirectUrl?: string }>;
  register: (
    name: string,
    email: string,
    password: string,
    phone?: string,
    role?: UserRole
  ) => Promise<{ success: boolean; error?: string; alreadyExists?: boolean; user?: User; redirectUrl?: string }>;
  logout: (redirectUrl?: string) => void | Promise<void>;
  setAdminToken: (token: string | null) => void;
  adminLogout: () => Promise<void>;
  switchRole: (newRole: UserRole) => void;
  toggleFavorite: (propertyId: string) => Promise<boolean>;
  isFavorite: (propertyId: string) => boolean;
  showToast: (text: string, type?: ToastMessage["type"]) => void;
  dismissToast: (id: string) => void;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const router = useRouter();
  const [user, setUser] = useState<User | null>(null);
  const [adminToken, setAdminTokenState] = useState<string | null>(null);
  const [favorites, setFavorites] = useState<string[]>([]);
  const [toasts, setToasts] = useState<ToastMessage[]>([]);

  // Hydrate and validate user and admin token on mount against live database
  useEffect(() => {
    async function validateSessions() {
      try {
        const savedUser = localStorage.getItem("pc_user");
        const savedUserToken = localStorage.getItem("pc_user_token");
        if (savedUser) {
          const parsedUser = JSON.parse(savedUser) as User;
          setUser(parsedUser); // Optimistic immediate render

          // Verify if this user still exists in the active database
          try {
            const headers: Record<string, string> = {};
            if (savedUserToken) {
              headers["x-user-token"] = savedUserToken;
            }
            const res = await fetch(`/api/auth?userId=${parsedUser.id}`, { headers });
            if (res.ok) {
              const data = await res.json();
              if (data.user) {
                // User is valid & active
                setUser(data.user);
                localStorage.setItem("pc_user", JSON.stringify(data.user));
              }
            }
            // Keep local user session persistent until user explicitly clicks Log Out (Rule 2: One OTP is enough)
          } catch {
            // Network failure fallback
          }
        } else {
          setUser(null);
        }

        const savedToken = localStorage.getItem("pc_admin_token");
        if (savedToken) {
          setAdminTokenState(savedToken);
          // Verify admin token validity
          try {
            const adminRes = await fetch("/api/admin/auth", {
              headers: { "x-admin-token": savedToken },
              cache: "no-store",
            });
            if (adminRes.ok) {
              const adminData = await adminRes.json();
              if (!adminData.authenticated) {
                setAdminTokenState(null);
                localStorage.removeItem("pc_admin_token");
              }
            } else if (adminRes.status === 401) {
              setAdminTokenState(null);
              localStorage.removeItem("pc_admin_token");
            }
          } catch {
            // network failure fallback - keep existing token
          }
        }

        const savedFavs = localStorage.getItem("pc_favs");
        if (savedFavs) {
          setFavorites(JSON.parse(savedFavs));
        }
      } catch {
        setUser(null);
      }
    }

    validateSessions();
  }, []);

  const showToast = (text: string, type: ToastMessage["type"] = "success") => {
    const id = Math.random().toString(36).substring(2, 9);
    setToasts((prev) => [...prev, { id, type, text }]);
    setTimeout(() => {
      dismissToast(id);
    }, 4000);
  };

  const dismissToast = (id: string) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  };

  const setAdminToken = (token: string | null) => {
    setAdminTokenState(token);
    if (token) {
      localStorage.setItem("pc_admin_token", token);
    } else {
      localStorage.removeItem("pc_admin_token");
    }
  };

  // Real Admin Logout
  const adminLogout = async () => {
    try {
      await fetch("/api/admin/auth", {
        method: "DELETE",
        headers: {
          "x-admin-token": adminToken || "",
        },
      });
    } catch (err) {
      console.error("Admin logout request error:", err);
    } finally {
      setAdminToken(null);
      showToast("Logged out from Admin Security Gateway", "info");
      router.push("/admin/login");
    }
  };

  // Real Customer / Landlord Login (Email & Password — no 2FA/OTP)
  const login = async (
    email: string,
    password: string,
    preferredRole: UserRole = "customer"
  ): Promise<{ success: boolean; error?: string; notRegistered?: boolean; suspended?: boolean; user?: User; redirectUrl?: string }> => {
    try {
      const res = await fetch("/api/auth", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "login",
          email: email.trim().toLowerCase(),
          password,
          role: preferredRole,
        }),
      });
      const data = await res.json();
      if (res.ok && data.user) {
        setUser(data.user);
        localStorage.setItem("pc_user", JSON.stringify(data.user));
        if (data.token) {
          localStorage.setItem("pc_user_token", data.token);
        }
        if (data.user.role !== "admin") {
          localStorage.removeItem("pc_admin_token");
          setAdminTokenState(null);
        }
        showToast(`Welcome back, ${data.user.name}!`);
        return { success: true, user: data.user, redirectUrl: data.redirectUrl };
      } else {
        return {
          success: false,
          error: data.error || "Login failed",
          notRegistered: data.notRegistered || res.status === 404,
          suspended: data.suspended || res.status === 403,
        };
      }
    } catch {
      return { success: false, error: "Network error during authentication." };
    }
  };

  // Real Customer / Landlord Registration (Email & Password — Admin approves in Admin Panel)
  const register = async (
    name: string,
    email: string,
    password: string,
    phone: string = "",
    role: UserRole = "customer"
  ): Promise<{ success: boolean; error?: string; alreadyExists?: boolean; user?: User; redirectUrl?: string }> => {
    try {
      const cleanPhone = phone ? phone.replace(/\D/g, "").slice(-10) : "";
      const res = await fetch("/api/auth", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "register",
          name,
          email: email.trim().toLowerCase(),
          password,
          phone: cleanPhone,
          role,
        }),
      });
      const data = await res.json();
      if (res.ok && data.user) {
        setUser(data.user);
        localStorage.setItem("pc_user", JSON.stringify(data.user));
        if (data.token) {
          localStorage.setItem("pc_user_token", data.token);
        }
        if (data.user.role !== "admin") {
          localStorage.removeItem("pc_admin_token");
          setAdminTokenState(null);
        }
        showToast("Account created successfully on Property Clinic!", "success");
        return { success: true, user: data.user, redirectUrl: data.redirectUrl };
      } else {
        return {
          success: false,
          error: data.error || "Registration failed",
          alreadyExists: data.alreadyExists || res.status === 409,
        };
      }
    } catch {
      return { success: false, error: "Network error during registration." };
    }
  };

  // Real Customer / Landlord Logout
  const logout = async (redirectUrl: string = "/login") => {
    try {
      const savedToken = localStorage.getItem("pc_user_token");
      await fetch("/api/auth", {
        method: "DELETE",
        headers: savedToken ? { "x-user-token": savedToken } : {},
      });
    } catch (err) {
      console.error("[Property Clinic Auth] Server logout error:", err);
    } finally {
      setUser(null);
      localStorage.removeItem("pc_user");
      localStorage.removeItem("pc_user_token");
      showToast("You have been signed out successfully", "info");
      if (redirectUrl) {
        router.push(redirectUrl);
      }
    }
  };

  const switchRole = async (newRole: UserRole) => {
    if (newRole === "admin") return;
    if (!user) return;

    const updatedUser: User = {
      ...user,
      role: newRole,
      activeRole: newRole,
    };
    setUser(updatedUser);
    localStorage.setItem("pc_user", JSON.stringify(updatedUser));
    showToast(`Switched active mode to ${newRole === "landlord" ? "Property Owner (Landlord)" : "Tenant & Home Seeker"}`, "info");

    // Persist mode switch to backend and Supabase Cloud
    try {
      await fetch("/api/users/profile", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ userId: user.id, role: newRole, activeRole: newRole }),
      });
    } catch {
      // Background sync fallback
    }
  };

  const toggleFavorite = async (propertyId: string): Promise<boolean> => {
    const isFav = favorites.includes(propertyId);
    let next: string[];
    if (isFav) {
      next = favorites.filter((id) => id !== propertyId);
      showToast("Removed from favourites", "info");
    } else {
      next = [...favorites, propertyId];
      showToast("Saved to favourites!", "success");
    }
    setFavorites(next);
    localStorage.setItem("pc_favs", JSON.stringify(next));

    if (user?.id) {
      try {
        // The endpoint authorises from the session, so the request must carry
        // it. The httpOnly cookie set at login already rides along on a
        // same-origin fetch; the header is sent too because it is this app's
        // established transport and the two have different lifetimes — the
        // saved token can outlive the cookie, and the sync must not break then.
        const userToken = localStorage.getItem("pc_user_token");
        await fetch("/api/favorites", {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            ...(userToken ? { "x-user-token": userToken } : {}),
          },
          body: JSON.stringify({ userId: user.id, propertyId }),
        });
      } catch {
        // client-side state is already updated
      }
    }

    return !isFav;
  };

  const isFavorite = (propertyId: string) => {
    return favorites.includes(propertyId);
  };

  return (
    <AuthContext.Provider
      value={{
        user,
        role: user ? (user.activeRole || user.role) : null,
        favorites,
        toasts,
        adminToken,
        isAdminAuthenticated: Boolean(adminToken),
        login,
        register,
        logout,
        setAdminToken,
        adminLogout,
        switchRole,
        toggleFavorite,
        isFavorite,
        showToast,
        dismissToast,
      }}
    >
      {children}
      {/* Toast Notification Container */}
      <div className="fixed bottom-5 right-5 z-[9999] flex flex-col gap-2 max-w-sm w-full pointer-events-none px-4">
        {toasts.map((toast) => (
          <div
            key={toast.id}
            className={`pointer-events-auto flex items-center justify-between p-4 rounded-xl shadow-xl text-sm font-medium text-white transition-all transform animate-in slide-in-from-bottom-2 ${
              toast.type === "error"
                ? "bg-rose-600"
                : toast.type === "warning"
                ? "bg-amber-600"
                : toast.type === "info"
                ? "bg-cyan-700"
                : "bg-emerald-600"
            }`}
          >
            <span>{toast.text}</span>
            <button
              onClick={() => dismissToast(toast.id)}
              className="ml-3 text-white/80 hover:text-white text-xs font-bold"
            >
              ✕
            </button>
          </div>
        ))}
      </div>
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error("useAuth must be used within an AuthProvider");
  }
  return context;
}
