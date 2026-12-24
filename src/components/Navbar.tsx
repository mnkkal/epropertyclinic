"use client";

import Link from "next/link";
import { useState, useEffect, useRef } from "react";
import { usePathname, useRouter } from "next/navigation";
import {
  Menu,
  X,
  PlusCircle,
  Search,
  Heart,
  ShieldCheck,
  User,
  LogOut,
  Building,
  ChevronDown,
  Inbox,
  LayoutDashboard,
  MapPin,
  Home,
  Bell,
  Check,
  Sliders,
  MessageCircle,
  Building2,
  KeyRound,
} from "lucide-react";
import { useAuth } from "@/context/AuthContext";
import { NAGPUR_LOCALITIES, formatTimeAgo, formatPhoneNumber } from "@/lib/utils";
import { BUSINESS_PHONE_DISPLAY, RENTAL_PORTAL_URL, SITE_URL, buildWhatsAppUrl } from "@/lib/site";
import { AppNotification } from "@/types";
import VassgoLogo from "@/components/VassgoLogo";
import { subscribeNeedHelpContext } from "@/lib/need-help-context";

export default function Navbar() {
  const pathname = usePathname();
  const router = useRouter();
  const { user, role, favorites, switchRole, logout } = useAuth();

  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [mobileNotifModalOpen, setMobileNotifModalOpen] = useState(false);
  const [userDropdownOpen, setUserDropdownOpen] = useState(false);
  const [localityDropdownOpen, setLocalityDropdownOpen] = useState(false);
  const [notifDropdownOpen, setNotifDropdownOpen] = useState(false);
  const [selectedLocality, setSelectedLocality] = useState("All Nagpur Localities");
  const [localitySearchText, setLocalitySearchText] = useState("");
  const [scrolled, setScrolled] = useState(false);

  const [isRentalSubdomain, setIsRentalSubdomain] = useState(false);
  const [rentalPortalHref, setRentalPortalHref] = useState("/findhome");
  const [mainBrokerHref, setMainBrokerHref] = useState("/");

  // In-App Notifications State
  const [notifications, setNotifications] = useState<AppNotification[]>([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const [helpOtpScreen, setHelpOtpScreen] = useState(false);

  useEffect(() => {
    setHelpOtpScreen(window.location.search.includes("step=otp"));
    return subscribeNeedHelpContext((ctx) => {
      setHelpOtpScreen(ctx?.screen === "otp");
    });
  }, [pathname]);

  useEffect(() => {
    const host = window.location.hostname.toLowerCase();
    const onSubdomain = host.startsWith("findhome.");
    setIsRentalSubdomain(onSubdomain);

    if (host === "epropertyclinic.in" || host === "www.epropertyclinic.in") {
      setRentalPortalHref(RENTAL_PORTAL_URL);
    } else {
      setRentalPortalHref("/findhome");
    }

    if (onSubdomain && host.includes("epropertyclinic.in")) {
      setMainBrokerHref(SITE_URL);
    } else {
      setMainBrokerHref("/");
    }
  }, []);

  const localityRef = useRef<HTMLDivElement>(null);
  const userDropdownRef = useRef<HTMLDivElement>(null);
  const notifRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const handleScroll = () => setScrolled(window.scrollY > 15);
    window.addEventListener("scroll", handleScroll);
    return () => window.removeEventListener("scroll", handleScroll);
  }, []);

  // Fetch in-app notifications
  useEffect(() => {
    async function loadNotifications() {
      if (!user) return;
      try {
        const res = await fetch(`/api/notifications?userId=${user.id}`);
        const data = await res.json();
        if (data.success) {
          setNotifications(data.notifications || []);
          setUnreadCount(data.unreadCount || 0);
        }
      } catch {
        // silent fallback
      }
    }
    loadNotifications();
    const interval = setInterval(loadNotifications, 12000);
    return () => clearInterval(interval);
  }, [user]);

  // Close dropdowns on route change
  useEffect(() => {
    setMobileMenuOpen(false);
    setMobileNotifModalOpen(false);
    setUserDropdownOpen(false);
    setLocalityDropdownOpen(false);
    setNotifDropdownOpen(false);
  }, [pathname]);

  // Click outside to close dropdowns
  useEffect(() => {
    function handleClickOutside(event: MouseEvent) {
      if (localityRef.current && !localityRef.current.contains(event.target as Node)) {
        setLocalityDropdownOpen(false);
      }
      if (userDropdownRef.current && !userDropdownRef.current.contains(event.target as Node)) {
        setUserDropdownOpen(false);
      }
      if (notifRef.current && !notifRef.current.contains(event.target as Node)) {
        setNotifDropdownOpen(false);
      }
    }
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, []);

  const handleLocalitySelect = (locality: string) => {
    setSelectedLocality(locality);
    setLocalityDropdownOpen(false);
    setLocalitySearchText("");
    if (locality === "All Nagpur Localities") {
      router.push("/search");
    } else {
      router.push(`/search?locality=${encodeURIComponent(locality)}`);
    }
  };

  const handleMarkAllNotifsRead = async () => {
    if (!user) return;
    try {
      await fetch("/api/notifications", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ userId: user.id, markAllRead: true }),
      });
      setNotifications((prev) => prev.map((n) => ({ ...n, read: true })));
      setUnreadCount(0);
    } catch {
      // silent fallback
    }
  };

  const filteredLocalities = NAGPUR_LOCALITIES.filter((loc) =>
    loc.toLowerCase().includes(localitySearchText.toLowerCase())
  );

  const isOtpPage = pathname?.includes("/otp") || helpOtpScreen;

  // Hide Consumer Navbar + Bottom Dock on Admin Portal, authenticated Listing Wizard, Signup OTP screen, and Maintenance Page
  if (
    pathname?.startsWith("/admin") ||
    pathname === "/maintenance" ||
    (pathname?.startsWith("/app/landlord/listings/new") && Boolean(user)) ||
    (pathname === "/signup" && isOtpPage)
  ) {
    return null;
  }

  const isBrokerHome = !isRentalSubdomain && pathname === "/";
  const whatsappEnquiryHref = buildWhatsAppUrl(
    "Hello Property Clinic Nagpur, I am interested in Property / Flat Sell or Schemes in Nagpur."
  );

  return (
    <>
      {pathname !== "/signup" && (
        <header
          className={`sticky top-0 z-50 transition-all duration-300 ${
            scrolled
              ? "bg-white/95 backdrop-blur-2xl shadow-md border-b border-[#CCE2E5]"
              : "bg-white/90 backdrop-blur-xl border-b border-[#D5E7E9]"
          }`}
        >
          <div className="max-w-content mx-auto px-3 sm:px-6 flex items-center justify-between h-16 sm:h-[74px]">
            {/* ── Brand Logo & Nagpur Locality Picker ── */}
            <div className="flex items-center gap-2.5 sm:gap-4 flex-shrink-0 min-w-0">
              <Link
                href={isBrokerHome ? "/" : isRentalSubdomain ? "/" : "/findhome"}
                aria-label="Property Clinic home"
                className="flex items-center group flex-shrink-0 py-1.5"
              >
                <VassgoLogo size="navbar" variant="full" eager />
              </Link>

              {/* Nagpur Locality Quick-Selector (shown in Rental Portal) */}
              {!isBrokerHome && (
                <div className="relative hidden lg:block flex-shrink-0" ref={localityRef}>
                  <button
                    type="button"
                    onClick={() => setLocalityDropdownOpen(!localityDropdownOpen)}
                    className="flex items-center gap-1.5 px-3 py-1.5 rounded-2xl bg-[#EFF7F8] hover:bg-[#E2F1F3] border border-[#CCE2E5] text-xs font-bold text-[#343434] transition shadow-2xs group"
                  >
                    <MapPin
                      size={13}
                      className="text-[#51A7B0] group-hover:scale-110 transition-transform flex-shrink-0"
                    />
                    <span className="truncate max-w-[125px] xl:max-w-[145px]">
                      {selectedLocality}
                    </span>
                    <ChevronDown
                      size={13}
                      className={`text-[#616D6E] transition-transform duration-200 flex-shrink-0 ${
                        localityDropdownOpen ? "rotate-180 text-[#51A7B0]" : ""
                      }`}
                    />
                  </button>

                  {localityDropdownOpen && (
                    <div className="absolute top-full left-0 mt-2 w-72 bg-white rounded-3xl shadow-2xl border-2 border-[#CCE2E5] p-3 z-50 animate-in fade-in slide-in-from-top-2">
                      <div className="relative mb-2">
                        <Search
                          size={14}
                          className="absolute left-3 top-1/2 -translate-y-1/2 text-[#616D6E] pointer-events-none"
                        />
                        <input
                          type="text"
                          placeholder="Search locality in Nagpur..."
                          value={localitySearchText}
                          onChange={(e) => setLocalitySearchText(e.target.value)}
                          className="w-full pl-9 pr-3 py-2 rounded-xl bg-[#F5FAFB] text-xs font-bold text-[#262A2B] outline-none border border-[#CCE2E5] focus:border-[#51A7B0] transition placeholder:text-[#7D8B8C]"
                          autoFocus
                        />
                      </div>

                      <div className="max-h-60 overflow-y-auto space-y-0.5 pr-1">
                        <button
                          onClick={() => handleLocalitySelect("All Nagpur Localities")}
                          className={`w-full text-left px-3 py-2 rounded-xl text-xs font-bold transition flex items-center justify-between ${
                            selectedLocality === "All Nagpur Localities"
                              ? "bg-[#51A7B0] text-white"
                              : "hover:bg-[#EFF7F8] text-[#343434]"
                          }`}
                        >
                          <span>All Nagpur Localities</span>
                          {selectedLocality === "All Nagpur Localities" && <Check size={14} />}
                        </button>
                        {filteredLocalities.map((loc) => (
                          <button
                            key={loc}
                            onClick={() => handleLocalitySelect(loc)}
                            className={`w-full text-left px-3 py-2 rounded-xl text-xs font-bold transition flex items-center justify-between ${
                              selectedLocality === loc
                                ? "bg-[#51A7B0] text-white"
                                : "hover:bg-[#EFF7F8] text-[#343434]"
                            }`}
                          >
                            <span className="truncate">{loc}</span>
                            {selectedLocality === loc && <Check size={14} />}
                          </button>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              )}

              {/* Desktop Navigation Links */}
              {isBrokerHome ? (
                <nav className="hidden lg:flex items-center gap-1 ml-2 flex-shrink-0">
                  <Link
                    href="/#schemes"
                    className="px-3 py-1.5 rounded-2xl text-xs font-bold text-[#343434] hover:text-[#2B6E76] hover:bg-[#EFF7F8] transition flex items-center gap-1.5"
                  >
                    <Building2 size={14} className="text-[#51A7B0]" />
                    Property &amp; Flat Schemes
                  </Link>
                  <Link
                    href="/#localities"
                    className="px-3 py-1.5 rounded-2xl text-xs font-bold text-[#343434] hover:text-[#2B6E76] hover:bg-[#EFF7F8] transition flex items-center gap-1.5"
                  >
                    <MapPin size={14} className="text-[#51A7B0]" />
                    Nagpur Localities
                  </Link>
                  <Link
                    href="/#contact"
                    className="px-3 py-1.5 rounded-2xl text-xs font-bold text-[#343434] hover:text-[#2B6E76] hover:bg-[#EFF7F8] transition"
                  >
                    Nagpur Office
                  </Link>
                </nav>
              ) : (
                <nav className="hidden xl:flex items-center gap-1 ml-1 flex-shrink-0">
                  <a
                    href={mainBrokerHref}
                    className="px-2.5 py-1.5 rounded-2xl text-xs font-bold text-[#343434] hover:text-[#2B6E76] hover:bg-[#EFF7F8] transition flex items-center gap-1.5 whitespace-nowrap"
                  >
                    <Building2 size={14} className="text-[#51A7B0]" />
                    Buy / Schemes
                  </a>
                  <Link
                    href="/search"
                    className={`px-2.5 py-1.5 rounded-2xl text-xs font-bold transition flex items-center gap-1.5 whitespace-nowrap ${
                      pathname.startsWith("/search")
                        ? "text-[#2B6E76] bg-[#EAF6F7] border border-[#A8D6DB] shadow-2xs"
                        : "text-[#343434] hover:text-[#2B6E76] hover:bg-[#EFF7F8]"
                    }`}
                  >
                    <Search size={14} className="text-[#51A7B0]" />
                    Explore Rentals
                  </Link>
                  <Link
                    href="/about"
                    className={`hidden 2xl:flex px-2.5 py-1.5 rounded-2xl text-xs font-bold transition items-center gap-1.5 whitespace-nowrap ${
                      pathname === "/about"
                        ? "text-[#2B6E76] bg-[#EAF6F7] border border-[#A8D6DB] shadow-2xs"
                        : "text-[#343434] hover:text-[#2B6E76] hover:bg-[#EFF7F8]"
                    }`}
                  >
                    About Us
                  </Link>
                  <Link
                    href="/how-it-works"
                    className={`hidden 2xl:flex px-2.5 py-1.5 rounded-2xl text-xs font-bold transition items-center gap-1.5 whitespace-nowrap ${
                      pathname === "/how-it-works"
                        ? "text-[#2B6E76] bg-[#EAF6F7] border border-[#A8D6DB] shadow-2xs"
                        : "text-[#343434] hover:text-[#2B6E76] hover:bg-[#EFF7F8]"
                    }`}
                  >
                    <ShieldCheck size={14} className="text-[#51A7B0]" />
                    How It Works
                  </Link>
                </nav>
              )}
            </div>

            {/* ── DESKTOP RIGHT ACTIONS ── */}
            {isBrokerHome ? (
              <div className="hidden md:flex items-center gap-2.5 flex-shrink-0">
                <Link
                  href="/app/tenant/shortlist"
                  className="relative p-2.5 rounded-2xl text-[#343434] hover:text-[#2B6E76] hover:bg-[#EFF7F8] border border-[#CCE2E5] bg-white transition shadow-2xs group"
                  title="Saved Favorites"
                  aria-label="Saved Favorites"
                >
                  <Heart
                    size={18}
                    className={`group-hover:scale-110 transition-transform ${
                      favorites.length > 0
                        ? "text-[#51A7B0] fill-[#51A7B0]"
                        : "text-[#616D6E]"
                    }`}
                  />
                  {favorites.length > 0 && (
                    <span className="absolute -top-1 -right-1 w-4.5 h-4.5 rounded-full bg-[#51A7B0] text-white text-[9px] font-black flex items-center justify-center border-2 border-white shadow-sm">
                      {favorites.length}
                    </span>
                  )}
                </Link>
                <a
                  href={rentalPortalHref}
                  className="btn-terracotta text-xs py-2 px-4 rounded-2xl flex items-center gap-2 font-black shadow-md"
                >
                  <Home size={15} />
                  <span>Find Rented Home</span>
                  <span className="text-[10px] bg-white text-[#2B6E76] px-1.5 py-0.5 rounded-md font-black uppercase">
                    Nagpur
                  </span>
                </a>
                <a
                  href={whatsappEnquiryHref}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="btn-royal-green text-xs py-2 px-4 rounded-2xl flex items-center gap-1.5 font-extrabold"
                >
                  <MessageCircle size={15} className="text-[#7AC6CE]" />
                  <span>WhatsApp Enquiry</span>
                </a>
              </div>
            ) : (
              <div className="hidden md:flex items-center gap-2 lg:gap-2.5 flex-shrink-0">
                {/* In-App Notifications Bell */}
                {user && (
                  <div className="relative" ref={notifRef}>
                    <button
                      type="button"
                      onClick={() => setNotifDropdownOpen(!notifDropdownOpen)}
                      className="relative p-2 sm:p-2.5 rounded-2xl text-[#343434] hover:text-[#2B6E76] hover:bg-[#EFF7F8] border border-[#CCE2E5] bg-white transition shadow-2xs group"
                      title="In-App Notifications"
                    >
                      <Bell
                        size={18}
                        className="group-hover:rotate-12 transition-transform text-[#51A7B0]"
                      />
                      {unreadCount > 0 && (
                        <span className="absolute -top-1 -right-1 w-4.5 h-4.5 rounded-full bg-[#343434] text-white text-[9px] font-black flex items-center justify-center border-2 border-white shadow-sm animate-pulse">
                          {unreadCount}
                        </span>
                      )}
                    </button>

                    {notifDropdownOpen && (
                      <div className="absolute right-0 mt-2 w-80 bg-white rounded-3xl shadow-2xl border-2 border-[#CCE2E5] p-3 z-50 animate-in fade-in slide-in-from-top-2">
                        <div className="flex items-center justify-between pb-2 border-b border-[#D5E7E9] px-1">
                          <span className="font-black text-xs text-[#262A2B]">Notifications</span>
                          {unreadCount > 0 && (
                            <button
                              onClick={handleMarkAllNotifsRead}
                              className="text-[10px] text-[#51A7B0] font-bold hover:underline"
                            >
                              Mark all as read
                            </button>
                          )}
                        </div>

                        <div className="max-h-72 overflow-y-auto space-y-1.5 py-2 pr-1">
                          {notifications.length === 0 ? (
                            <p className="text-center py-6 text-xs text-[#616D6E] font-medium">
                              No notifications yet
                            </p>
                          ) : (
                            notifications.slice(0, 8).map((notif) => (
                              <div
                                key={notif.id}
                                className={`p-2.5 rounded-2xl border text-xs space-y-1 transition ${
                                  notif.read
                                    ? "bg-[#F5FAFB] border-transparent text-[#485051]"
                                    : "bg-[#EAF6F7] border-[#B8DCE0] text-[#262A2B] font-bold"
                                }`}
                              >
                                <p className="leading-tight">{notif.title}</p>
                                <p className="text-[11px] font-normal opacity-85 leading-snug">
                                  {notif.message}
                                </p>
                              </div>
                            ))
                          )}
                        </div>
                      </div>
                    )}
                  </div>
                )}

                {/* Saved Shortlist */}
                <Link
                  href="/app/tenant/shortlist"
                  className="relative p-2 sm:p-2.5 rounded-2xl text-[#343434] hover:text-[#2B6E76] hover:bg-[#EFF7F8] border border-[#CCE2E5] bg-white transition shadow-2xs group"
                  title="Saved Properties in Nagpur"
                >
                  <Heart
                    size={18}
                    className={`group-hover:scale-110 transition-transform ${
                      favorites.length > 0
                        ? "text-[#51A7B0] fill-[#51A7B0]"
                        : "text-[#616D6E]"
                    }`}
                  />
                  {favorites.length > 0 && (
                    <span className="absolute -top-1 -right-1 w-4.5 h-4.5 rounded-full bg-[#51A7B0] text-white text-[9px] font-black flex items-center justify-center border-2 border-white shadow-sm animate-pulse">
                      {favorites.length}
                    </span>
                  )}
                </Link>

                {/* Quick Mode Switcher for Logged In Users */}
                {user && (
                  <button
                    type="button"
                    onClick={() => switchRole(role === "landlord" ? "customer" : "landlord")}
                    className={`hidden 2xl:flex items-center gap-1.5 px-3 py-1.5 rounded-2xl text-xs font-black transition border shadow-2xs ${
                      role === "landlord"
                        ? "bg-[#EFF7F8] hover:bg-[#E2F1F3] text-[#343434] border-[#CCE2E5]"
                        : "bg-[#EAF6F7] hover:bg-[#D5ECEF] text-[#2B6E76] border-[#A8D6DB]"
                    }`}
                    title={
                      role === "landlord"
                        ? "Switch to Tenant Mode"
                        : "Switch to Property Owner Mode"
                    }
                  >
                    <span>{role === "landlord" ? "Tenant Mode" : "Owner Mode"}</span>
                  </button>
                )}

                {/* List Property CTA */}
                <Link
                  href={user ? "/app/landlord/listings/new" : "/signup?role=landlord"}
                  onClick={() => {
                    if (user && role !== "landlord") {
                      switchRole("landlord");
                    }
                  }}
                  className="btn-terracotta text-xs py-2 px-3 sm:px-3.5 rounded-2xl flex items-center gap-1.5 font-black shadow-md hover:shadow-lg transition-all duration-200 group flex-shrink-0"
                >
                  <PlusCircle
                    size={15}
                    className="group-hover:rotate-90 transition-transform duration-300"
                  />
                  <span>List Property</span>
                  <span className="text-[10px] bg-white text-[#2B6E76] px-1.5 py-0.5 rounded-md font-black tracking-wider uppercase">
                    FREE
                  </span>
                </Link>

                {/* User Account / Owner + Admin Sign In State */}
                {user ? (
                  <div className="relative flex-shrink-0" ref={userDropdownRef}>
                    <button
                      type="button"
                      onClick={() => setUserDropdownOpen(!userDropdownOpen)}
                      className="flex items-center gap-2 py-1 px-2.5 sm:py-1.5 sm:px-3 rounded-2xl border-2 border-[#CCE2E5] hover:border-[#51A7B0] bg-white hover:bg-[#EFF7F8] transition shadow-sm"
                    >
                      <div className="w-7 h-7 sm:w-8 sm:h-8 rounded-xl bg-gradient-to-tr from-[#51A7B0] to-[#2B6E76] text-white text-xs font-black flex items-center justify-center shadow-2xs flex-shrink-0">
                        {user.name ? user.name.charAt(0).toUpperCase() : "U"}
                      </div>
                      <div className="text-left hidden xl:block">
                        <p className="text-xs font-bold text-[#262A2B] leading-tight truncate max-w-[95px]">
                          {user.name}
                        </p>
                        <p className="text-[10px] text-[#2B6E76] font-semibold uppercase tracking-wider">
                          {role === "landlord" ? "Owner" : "Tenant"}
                        </p>
                      </div>
                      <ChevronDown
                        size={13}
                        className={`text-[#616D6E] transition-transform duration-200 flex-shrink-0 ${
                          userDropdownOpen ? "rotate-180 text-[#51A7B0]" : ""
                        }`}
                      />
                    </button>

                    {userDropdownOpen && (
                      <div className="absolute right-0 mt-2 w-64 bg-white rounded-3xl shadow-2xl border-2 border-[#CCE2E5] p-2 z-50 animate-in fade-in slide-in-from-top-2">
                        <div className="px-3.5 py-3 border-b border-[#D5E7E9] bg-[#F5FAFB] rounded-2xl">
                          <p className="text-[10px] text-[#616D6E] font-bold uppercase tracking-wider">
                            Signed in as
                          </p>
                          <p className="text-sm font-black text-[#262A2B] truncate mt-0.5">
                            {user.name}
                          </p>
                          <p className="text-xs text-[#485051] truncate font-medium">
                            {user.email || "Verified Member"}
                          </p>
                          <span className="inline-block mt-1.5 text-[10px] px-2 py-0.5 rounded-md font-bold uppercase bg-[#EAF6F7] text-[#2B6E76] border border-[#B8DCE0]">
                            {role === "landlord" ? "Verified Owner" : "Tenant Member"}
                          </span>
                        </div>

                        <div className="py-2 px-1">
                          <p className="px-3 py-1 text-[10px] font-bold text-[#616D6E] uppercase tracking-wider">
                            Switch Mode
                          </p>
                          <div className="grid grid-cols-2 gap-1 px-1">
                            <button
                              onClick={() => {
                                switchRole("customer");
                                setUserDropdownOpen(false);
                              }}
                              className={`p-2 rounded-xl text-xs font-bold transition text-center ${
                                role === "customer"
                                  ? "bg-[#51A7B0] text-white shadow-2xs"
                                  : "bg-[#EFF7F8] text-[#343434] hover:bg-[#E2F1F3]"
                              }`}
                            >
                              Tenant
                            </button>
                            <button
                              onClick={() => {
                                switchRole("landlord");
                                setUserDropdownOpen(false);
                              }}
                              className={`p-2 rounded-xl text-xs font-bold transition text-center ${
                                role === "landlord"
                                  ? "bg-[#51A7B0] text-white shadow-2xs"
                                  : "bg-[#EFF7F8] text-[#343434] hover:bg-[#E2F1F3]"
                              }`}
                            >
                              Owner
                            </button>
                          </div>
                        </div>

                        <div className="h-px bg-[#D5E7E9] my-1" />

                        <div className="py-1 space-y-0.5">
                          {role === "landlord" ? (
                            <>
                              <Link
                                href="/app/landlord/home"
                                className="flex items-center gap-2.5 px-3 py-2 rounded-xl text-xs font-bold text-[#343434] hover:bg-[#EFF7F8] transition"
                              >
                                <LayoutDashboard size={15} className="text-[#51A7B0]" />
                                Owner Dashboard
                              </Link>
                              <Link
                                href="/app/landlord/listings"
                                className="flex items-center gap-2.5 px-3 py-2 rounded-xl text-xs font-bold text-[#343434] hover:bg-[#EFF7F8] transition"
                              >
                                <Building size={15} className="text-[#51A7B0]" />
                                My Properties
                              </Link>
                              <Link
                                href="/app/landlord/enquiries"
                                className="flex items-center gap-2.5 px-3 py-2 rounded-xl text-xs font-bold text-[#343434] hover:bg-[#EFF7F8] transition"
                              >
                                <Inbox size={15} className="text-[#51A7B0]" />
                                Tenant Inquiries &amp; Visits
                              </Link>
                            </>
                          ) : (
                            <>
                              <Link
                                href="/app/tenant/home"
                                className="flex items-center gap-2.5 px-3 py-2 rounded-xl text-xs font-bold text-[#343434] hover:bg-[#EFF7F8] transition"
                              >
                                <LayoutDashboard size={15} className="text-[#51A7B0]" />
                                Tenant Hub
                              </Link>
                              <Link
                                href="/app/tenant/profile"
                                className="flex items-center gap-2.5 px-3 py-2 rounded-xl text-xs font-bold text-[#343434] hover:bg-[#EFF7F8] transition"
                              >
                                <User size={15} className="text-[#51A7B0]" />
                                My Preferences
                              </Link>
                              <Link
                                href="/app/tenant/enquiries"
                                className="flex items-center gap-2.5 px-3 py-2 rounded-xl text-xs font-bold text-[#343434] hover:bg-[#EFF7F8] transition"
                              >
                                <Inbox size={15} className="text-[#51A7B0]" />
                                My Viewing Visits
                              </Link>
                            </>
                          )}
                        </div>

                        <div className="h-px bg-[#D5E7E9] my-1" />

                        <div className="p-1">
                          <button
                            onClick={() => {
                              setUserDropdownOpen(false);
                              logout();
                            }}
                            className="w-full flex items-center gap-2.5 px-3 py-2 rounded-xl text-xs font-bold text-rose-700 hover:bg-rose-50 transition"
                          >
                            <LogOut size={15} />
                            Sign Out
                          </button>
                        </div>
                      </div>
                    )}
                  </div>
                ) : (
                  <div className="flex items-center gap-1.5 flex-shrink-0">
                    <Link
                      href="/login"
                      className="px-3 py-2 rounded-2xl text-xs font-bold text-[#343434] hover:bg-[#EFF7F8] border border-[#CCE2E5] transition whitespace-nowrap"
                      title="Owner & Tenant Login"
                    >
                      Owner / Tenant
                    </Link>
                    <Link
                      href="/admin/login"
                      className="px-3 py-2 rounded-2xl text-xs font-bold text-[#2B6E76] bg-[#EAF6F7] hover:bg-[#D5ECEF] border border-[#B8DCE0] transition flex items-center gap-1 whitespace-nowrap"
                      title="Admin Portal Login"
                    >
                      <KeyRound size={13} />
                      <span>Admin</span>
                    </Link>
                  </div>
                )}
              </div>
            )}

            {/* ── MOBILE RIGHT ACTIONS ── */}
            <div className="flex items-center gap-1.5 md:hidden">
              {isBrokerHome ? (
                <a
                  href={rentalPortalHref}
                  className="px-2.5 py-1.5 rounded-xl bg-[#51A7B0] text-white text-[11px] font-black flex items-center gap-1 shadow-xs"
                >
                  <Home size={13} />
                  <span>Find Rented Home</span>
                </a>
              ) : (
                user && (
                  <button
                    type="button"
                    onClick={() => setMobileNotifModalOpen(true)}
                    className="relative p-2 rounded-xl bg-white text-[#343434] border border-[#CCE2E5] shadow-2xs"
                    title="Notifications"
                    aria-label="View In-App Notifications"
                  >
                    <Bell size={18} className="text-[#51A7B0]" />
                    {unreadCount > 0 && (
                      <span className="absolute -top-1 -right-1 w-4 h-4 rounded-full bg-[#343434] text-white text-[9px] font-black flex items-center justify-center border border-white animate-pulse">
                        {unreadCount}
                      </span>
                    )}
                  </button>
                )
              )}

              <button
                type="button"
                onClick={() => setMobileMenuOpen(!mobileMenuOpen)}
                className="p-2 rounded-xl bg-[#EFF7F8] text-[#262A2B] hover:bg-[#E2F1F3] border border-[#CCE2E5] transition"
                aria-label="Toggle navigation menu"
              >
                {mobileMenuOpen ? <X size={20} className="text-[#51A7B0]" /> : <Menu size={20} />}
              </button>
            </div>
          </div>

          {/* ── MOBILE SLIDE-IN NAVIGATION DRAWER ── */}
          {mobileMenuOpen && (
            <div className="md:hidden bg-white border-b-2 border-[#CCE2E5] px-4 py-5 space-y-4 animate-in slide-in-from-top-2 shadow-2xl max-h-[85vh] overflow-y-auto">
              {isBrokerHome ? (
                <div className="space-y-2">
                  <Link
                    href="/#schemes"
                    onClick={() => setMobileMenuOpen(false)}
                    className="flex items-center gap-3 px-3.5 py-2.5 rounded-2xl font-bold text-sm text-[#262A2B] hover:bg-[#EFF7F8]"
                  >
                    <Building2 size={17} className="text-[#51A7B0]" />
                    Property &amp; Flat Schemes (Nagpur)
                  </Link>
                  <Link
                    href="/#localities"
                    onClick={() => setMobileMenuOpen(false)}
                    className="flex items-center gap-3 px-3.5 py-2.5 rounded-2xl font-bold text-sm text-[#262A2B] hover:bg-[#EFF7F8]"
                  >
                    <MapPin size={17} className="text-[#51A7B0]" />
                    Nagpur Localities
                  </Link>
                  <Link
                    href="/#contact"
                    onClick={() => setMobileMenuOpen(false)}
                    className="flex items-center gap-3 px-3.5 py-2.5 rounded-2xl font-bold text-sm text-[#262A2B] hover:bg-[#EFF7F8]"
                  >
                    <ShieldCheck size={17} className="text-[#51A7B0]" />
                    Nagpur Office &amp; Contact
                  </Link>
                  <a
                    href={rentalPortalHref}
                    className="flex items-center justify-between px-4 py-3 rounded-2xl font-black text-sm bg-[#51A7B0] text-white shadow-md"
                  >
                    <span className="flex items-center gap-2.5">
                      <Home size={18} />
                      Find Rented Home
                    </span>
                    <span className="text-[10px] bg-white text-[#2B6E76] px-2 py-0.5 rounded font-black uppercase">
                      Portal
                    </span>
                  </a>
                  <a
                    href={whatsappEnquiryHref}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="flex items-center justify-center gap-2 px-4 py-3 rounded-2xl font-black text-sm bg-[#343434] text-white"
                  >
                    <MessageCircle size={17} className="text-[#7AC6CE]" />
                    WhatsApp Enquiry ({BUSINESS_PHONE_DISPLAY})
                  </a>
                </div>
              ) : (
                <>
                  {user ? (
                    <div className="p-3.5 bg-[#F5FAFB] rounded-2xl border border-[#CCE2E5] space-y-3">
                      <div className="flex items-center justify-between">
                        <div className="flex items-center gap-2.5">
                          <div className="w-10 h-10 rounded-xl bg-gradient-to-tr from-[#51A7B0] to-[#2B6E76] text-white text-sm font-black flex items-center justify-center">
                            {user.name ? user.name.charAt(0).toUpperCase() : "U"}
                          </div>
                          <div>
                            <p className="font-black text-sm text-[#262A2B]">{user.name}</p>
                            <p className="text-xs text-[#485051] font-medium">
                              {formatPhoneNumber(user.phone)}
                            </p>
                          </div>
                        </div>
                        <span className="text-[10px] font-black px-2.5 py-1 rounded-lg bg-[#EAF6F7] text-[#2B6E76] uppercase border border-[#B8DCE0]">
                          {role === "landlord" ? "Owner" : "Tenant"}
                        </span>
                      </div>

                      <div className="grid grid-cols-2 gap-1.5 p-1 bg-white rounded-xl border border-[#CCE2E5]">
                        <button
                          onClick={() => switchRole("customer")}
                          className={`py-1.5 rounded-lg text-xs font-bold transition text-center ${
                            role === "customer"
                              ? "bg-[#51A7B0] text-white shadow-2xs"
                              : "text-[#485051] hover:text-[#262A2B]"
                          }`}
                        >
                          Tenant Mode
                        </button>
                        <button
                          onClick={() => switchRole("landlord")}
                          className={`py-1.5 rounded-lg text-xs font-bold transition text-center ${
                            role === "landlord"
                              ? "bg-[#51A7B0] text-white shadow-2xs"
                              : "text-[#485051] hover:text-[#262A2B]"
                          }`}
                        >
                          Owner Mode
                        </button>
                      </div>
                    </div>
                  ) : (
                    <div className="grid grid-cols-2 gap-2">
                      <Link
                        href="/login"
                        className="btn-sandstone text-xs py-2.5 justify-center font-bold"
                      >
                        Owner / Tenant Login
                      </Link>
                      <Link
                        href="/admin/login"
                        className="btn-royal-green text-xs py-2.5 justify-center font-bold shadow-md"
                      >
                        Admin Login
                      </Link>
                    </div>
                  )}

                  {/* Quick Nagpur Localities Horizontal Slider */}
                  <div>
                    <p className="text-[11px] font-bold text-[#616D6E] uppercase tracking-wider mb-2 flex items-center gap-1">
                      <MapPin size={12} className="text-[#51A7B0]" /> Top Nagpur Localities
                    </p>
                    <div className="flex items-center gap-1.5 overflow-x-auto pb-1 no-scrollbar">
                      {NAGPUR_LOCALITIES.slice(0, 8).map((loc) => (
                        <button
                          key={loc}
                          onClick={() => handleLocalitySelect(loc)}
                          className={`px-3 py-1.5 rounded-full text-xs font-bold whitespace-nowrap transition flex-shrink-0 ${
                            selectedLocality === loc
                              ? "bg-[#51A7B0] text-white shadow-2xs"
                              : "bg-[#EFF7F8] text-[#343434] border border-[#CCE2E5] hover:bg-[#E2F1F3]"
                          }`}
                        >
                          {loc}
                        </button>
                      ))}
                    </div>
                  </div>

                  {/* Mobile Navigation Links */}
                  <div className="space-y-1 pt-2 border-t border-[#D5E7E9]">
                    <a
                      href={mainBrokerHref}
                      className="flex items-center gap-3 px-3.5 py-2.5 rounded-2xl font-bold text-xs sm:text-sm text-[#262A2B] hover:bg-[#EFF7F8] hover:text-[#2B6E76] transition"
                    >
                      <Building2 size={17} className="text-[#51A7B0]" />
                      Buy Property &amp; Flat Schemes
                    </a>
                    <Link
                      href="/search"
                      className="flex items-center gap-3 px-3.5 py-2.5 rounded-2xl font-bold text-xs sm:text-sm text-[#262A2B] hover:bg-[#EFF7F8] hover:text-[#2B6E76] transition"
                    >
                      <Search size={17} className="text-[#51A7B0]" />
                      Explore Nagpur Verified Rentals
                    </Link>
                    <Link
                      href="/how-it-works"
                      className="flex items-center gap-3 px-3.5 py-2.5 rounded-2xl font-bold text-xs sm:text-sm text-[#262A2B] hover:bg-[#EFF7F8] hover:text-[#2B6E76] transition"
                    >
                      <ShieldCheck size={17} className="text-[#51A7B0]" />
                      How Rental Verification Works
                    </Link>

                    {user && (
                      <button
                        onClick={() => setMobileNotifModalOpen(true)}
                        className="w-full flex items-center justify-between px-3.5 py-2.5 rounded-2xl font-bold text-xs sm:text-sm text-[#262A2B] hover:bg-[#EFF7F8] transition"
                      >
                        <span className="flex items-center gap-3">
                          <Bell size={17} className="text-[#51A7B0]" />
                          In-App Notifications
                        </span>
                        {unreadCount > 0 && (
                          <span className="text-[10px] font-black bg-[#343434] text-white px-2 py-0.5 rounded-full">
                            {unreadCount} New
                          </span>
                        )}
                      </button>
                    )}

                    {user && role === "landlord" && (
                      <>
                        <Link
                          href="/app/landlord/home"
                          className="flex items-center gap-3 px-3.5 py-2.5 rounded-2xl font-bold text-xs sm:text-sm text-[#262A2B] hover:bg-[#EFF7F8] transition"
                        >
                          <LayoutDashboard size={17} className="text-[#51A7B0]" />
                          Owner Dashboard
                        </Link>
                        <Link
                          href="/app/landlord/listings"
                          className="flex items-center gap-3 px-3.5 py-2.5 rounded-2xl font-bold text-xs sm:text-sm text-[#262A2B] hover:bg-[#EFF7F8] transition"
                        >
                          <Building size={17} className="text-[#51A7B0]" />
                          My Property Listings
                        </Link>
                        <Link
                          href="/app/landlord/enquiries"
                          className="flex items-center gap-3 px-3.5 py-2.5 rounded-2xl font-bold text-xs sm:text-sm text-[#262A2B] hover:bg-[#EFF7F8] transition"
                        >
                          <Inbox size={17} className="text-[#51A7B0]" />
                          Tenant Inquiries &amp; Visits
                        </Link>
                      </>
                    )}

                    {user && role === "customer" && (
                      <>
                        <Link
                          href="/app/tenant/home"
                          className="flex items-center gap-3 px-3.5 py-2.5 rounded-2xl font-bold text-xs sm:text-sm text-[#262A2B] hover:bg-[#EFF7F8] transition"
                        >
                          <LayoutDashboard size={17} className="text-[#51A7B0]" />
                          Tenant Hub
                        </Link>
                        <Link
                          href="/app/tenant/profile"
                          className="flex items-center gap-3 px-3.5 py-2.5 rounded-2xl font-bold text-xs sm:text-sm text-[#262A2B] hover:bg-[#EFF7F8] transition"
                        >
                          <Sliders size={17} className="text-[#51A7B0]" />
                          Rental Preferences (Nagpur)
                        </Link>
                        <Link
                          href="/app/tenant/enquiries"
                          className="flex items-center gap-3 px-3.5 py-2.5 rounded-2xl font-bold text-xs sm:text-sm text-[#262A2B] hover:bg-[#EFF7F8] transition"
                        >
                          <Inbox size={17} className="text-[#51A7B0]" />
                          My Viewing Requests
                        </Link>
                      </>
                    )}

                    <Link
                      href={user ? "/app/landlord/listings/new" : "/signup?role=landlord"}
                      className="flex items-center justify-between px-3.5 py-3 rounded-2xl font-black text-sm bg-gradient-to-tr from-[#51A7B0] to-[#2B6E76] text-white shadow-md mt-2"
                    >
                      <span className="flex items-center gap-2.5">
                        <PlusCircle size={18} />
                        List Rental Property in Nagpur
                      </span>
                      <span className="text-[10px] bg-white text-[#2B6E76] px-2 py-0.5 rounded font-black">
                        FREE
                      </span>
                    </Link>
                  </div>

                  {user && (
                    <div className="pt-2 border-t border-[#D5E7E9]">
                      <button
                        onClick={() => logout()}
                        className="w-full flex items-center justify-center gap-2 py-2.5 rounded-xl bg-rose-50 text-rose-700 hover:bg-rose-100 text-xs font-bold transition border border-rose-200"
                      >
                        <LogOut size={15} />
                        Sign Out
                      </button>
                    </div>
                  )}
                </>
              )}
            </div>
          )}
        </header>
      )}

      {/* ── FULL-SCREEN MOBILE NOTIFICATION MODAL ── */}
      {mobileNotifModalOpen && (
        <div className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-end sm:items-center justify-center p-0 sm:p-4">
          <div className="w-full max-w-lg bg-white rounded-t-3xl sm:rounded-3xl border-t-2 sm:border-2 border-[#CCE2E5] shadow-2xl p-5 space-y-4 max-h-[85vh] flex flex-col animate-in slide-in-from-bottom-4">
            <div className="flex items-center justify-between border-b border-[#D5E7E9] pb-3">
              <div className="flex items-center gap-2">
                <div className="w-8 h-8 rounded-xl bg-[#EAF6F7] text-[#51A7B0] flex items-center justify-center">
                  <Bell size={16} />
                </div>
                <div>
                  <h3 className="font-black text-base text-[#262A2B]">In-App Notifications</h3>
                  <p className="text-[11px] text-[#616D6E]">
                    {unreadCount > 0 ? `${unreadCount} unread alerts` : "All notifications caught up"}
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-2">
                {unreadCount > 0 && (
                  <button
                    onClick={handleMarkAllNotifsRead}
                    className="text-[11px] text-[#51A7B0] font-bold hover:underline"
                  >
                    Mark all read
                  </button>
                )}
                <button
                  onClick={() => setMobileNotifModalOpen(false)}
                  className="w-7 h-7 rounded-full bg-[#EFF7F8] text-[#343434] font-bold flex items-center justify-center text-xs"
                >
                  ✕
                </button>
              </div>
            </div>

            <div className="overflow-y-auto space-y-2 flex-1 pr-1">
              {notifications.length === 0 ? (
                <div className="py-12 text-center text-xs text-[#616D6E] space-y-2">
                  <Bell size={32} className="mx-auto text-[#CCE2E5]" />
                  <p className="font-bold text-[#262A2B]">No notifications yet</p>
                  <p>Updates regarding your Nagpur listings and viewings will appear here.</p>
                </div>
              ) : (
                notifications.map((notif) => (
                  <Link
                    key={notif.id}
                    href={notif.linkUrl || "#"}
                    onClick={() => setMobileNotifModalOpen(false)}
                    className={`block p-3 rounded-2xl border text-xs space-y-1 transition ${
                      notif.read
                        ? "bg-white border-[#CCE2E5] text-[#485051]"
                        : "bg-[#EAF6F7] border-[#B8DCE0] text-[#262A2B] font-bold shadow-2xs"
                    }`}
                  >
                    <div className="flex items-center justify-between">
                      <span className="font-black text-xs text-[#2B6E76]">{notif.title}</span>
                      <span className="text-[10px] text-[#616D6E]">
                        {formatTimeAgo(notif.createdAt)}
                      </span>
                    </div>
                    <p className="text-[11px] font-normal leading-relaxed">{notif.message}</p>
                  </Link>
                ))
              )}
            </div>
          </div>
        </div>
      )}

      {/* ── MOBILE BOTTOM NAVIGATION DOCK (Rental Portal) ── */}
      {(() => {
        const isListingStep = pathname?.startsWith("/app/landlord/listings/new") && Boolean(user);
        const isRentalDockPath =
          pathname === "/findhome" ||
          (isRentalSubdomain && pathname === "/") ||
          pathname?.startsWith("/search") ||
          (pathname?.startsWith("/app/") && !isListingStep) ||
          pathname === "/dashboard" ||
          (pathname === "/signup" && !isOtpPage) ||
          (pathname === "/login" && !isOtpPage);

        if (!isRentalDockPath || isListingStep || isOtpPage || pathname?.startsWith("/admin")) {
          return null;
        }

        const isHome = pathname === "/findhome" || (isRentalSubdomain && pathname === "/");
        const isExplore = pathname?.startsWith("/search");
        const isSaved = pathname?.startsWith("/app/tenant/shortlist");
        const isDashboard =
          !isHome &&
          !isExplore &&
          !isSaved &&
          pathname !== "/signup" &&
          (pathname?.startsWith("/app/") || pathname === "/dashboard" || pathname === "/login");
        const dashboardHref = user
          ? user.role === "admin"
            ? "/admin"
            : user.role === "landlord" || user.isLandlord || user.activeRole === "landlord"
            ? "/app/landlord/home"
            : "/app/tenant/home"
          : "/login";
        const postHref = user ? "/app/landlord/listings/new" : "/signup?role=landlord";

        return (
          <nav
            aria-label="Mobile Navigation"
            className="md:hidden fixed bottom-0 left-0 right-0 z-50 h-[72px] bg-[#E8F3F4] border-t border-[#C5DFE2] px-2 pt-1.5 pb-2 flex items-center justify-between font-sans select-none"
          >
            <Link
              href={isRentalSubdomain ? "/" : "/findhome"}
              className="flex flex-col items-center justify-center flex-1 h-full"
            >
              <div
                className={`w-12 h-8 rounded-full flex items-center justify-center ${
                  isHome ? "bg-white shadow-xs" : ""
                }`}
              >
                <Home size={20} className={isHome ? "text-[#51A7B0]" : "text-[#485051]"} />
              </div>
              <span
                className={`text-[11px] mt-0.5 ${
                  isHome ? "font-extrabold text-[#2B6E76]" : "font-semibold text-[#485051]"
                }`}
              >
                Rentals
              </span>
            </Link>

            <Link
              href="/search"
              className="flex flex-col items-center justify-center flex-1 h-full"
            >
              <div
                className={`w-12 h-8 rounded-full flex items-center justify-center ${
                  isExplore ? "bg-white shadow-xs" : ""
                }`}
              >
                <Search size={20} className={isExplore ? "text-[#51A7B0]" : "text-[#485051]"} />
              </div>
              <span
                className={`text-[11px] mt-0.5 ${
                  isExplore ? "font-extrabold text-[#2B6E76]" : "font-semibold text-[#485051]"
                }`}
              >
                Explore
              </span>
            </Link>

            <Link
              href={postHref}
              className="flex flex-col items-center justify-center flex-1 h-full"
            >
              <div className="w-11 h-11 -mt-5 rounded-full bg-gradient-to-tr from-[#51A7B0] to-[#2B6E76] text-white flex items-center justify-center shadow-lg border-2 border-white">
                <PlusCircle size={22} />
              </div>
              <span className="text-[11px] font-black text-[#2B6E76] uppercase mt-0.5">
                POST
              </span>
            </Link>

            <Link
              href="/app/tenant/shortlist"
              className="flex flex-col items-center justify-center flex-1 h-full relative"
            >
              <div
                className={`w-12 h-8 rounded-full flex items-center justify-center relative ${
                  isSaved ? "bg-white shadow-xs" : ""
                }`}
              >
                <Heart size={20} className={isSaved ? "text-[#51A7B0]" : "text-[#485051]"} />
                {favorites.length > 0 && (
                  <span className="absolute -top-0.5 right-1 min-w-[15px] h-[15px] px-1 rounded-full bg-[#51A7B0] text-white text-[9px] font-bold flex items-center justify-center">
                    {favorites.length}
                  </span>
                )}
              </div>
              <span
                className={`text-[11px] mt-0.5 ${
                  isSaved ? "font-extrabold text-[#2B6E76]" : "font-semibold text-[#485051]"
                }`}
              >
                Saved
              </span>
            </Link>

            <Link
              href={dashboardHref}
              className="flex flex-col items-center justify-center flex-1 h-full"
            >
              <div
                className={`w-12 h-8 rounded-full flex items-center justify-center ${
                  isDashboard ? "bg-white shadow-xs" : ""
                }`}
              >
                <LayoutDashboard
                  size={20}
                  className={isDashboard ? "text-[#51A7B0]" : "text-[#485051]"}
                />
              </div>
              <span
                className={`text-[11px] mt-0.5 ${
                  isDashboard ? "font-extrabold text-[#2B6E76]" : "font-semibold text-[#485051]"
                }`}
              >
                Account
              </span>
            </Link>
          </nav>
        );
      })()}
    </>
  );
}
