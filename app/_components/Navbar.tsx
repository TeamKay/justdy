
"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { ChevronDown, Menu, X } from "lucide-react";
import { Inter } from "next/font/google";
import { authClient } from "@/lib/auth-client";
import { UserDropdown } from "@/app/_components/UserDropdown";
import LogoImg from "@/public/images/logo.png";
import Image from "next/image";

const inter = Inter({ subsets: ["latin"], display: "swap" });

const tutoringItems = [
  { label: "Free Assessment", href: "/tutoring" },
  { label: "My Journey", href: "/" },
  { label: "Homework Guide", href: "/" },
];

const resourceItems = [
  { label: "Math Worksheets", href: "/" },
  { label: "Coloring pages", href: "/" },
  { label: "Video lessons", href: "/videos" },
  { label: "Games & puzzles", href: "/games" },
  { label: "Create with AI", href: "/" },
];

const aboutItems = [
  { label: "View Tutors", href: "/tutors" },
  { label: "Our Results", href: "/" },
  { label: "Our Mission", href: "/" },
  { label: "Refund Policy ", href: "/" },
];

const menuItems = [
  { label: "Tutoring", items: tutoringItems },
  { label: "Resources", items: resourceItems },
  { label: "About Us", items: aboutItems },
];

export default function MarketingNavbar() {
  const [mobileOpen, setMobileOpen] = useState(false);
  const [openMenu, setOpenMenu] = useState<string | null>(null);
  const [isFloating, setIsFloating] = useState(false);

  const {
    data: session,
    isPending: sessionPending,
    refetch: refetchSession,
  } = authClient.useSession();

  useEffect(() => {
    const handleScroll = () => setIsFloating(window.scrollY > 24);
    handleScroll();

    window.addEventListener("scroll", handleScroll, { passive: true });

    return () => window.removeEventListener("scroll", handleScroll);
  }, []);

  useEffect(() => {
    const handleAuthStateChanged = () => void refetchSession();

    window.addEventListener(
      "justdy:auth-state-changed",
      handleAuthStateChanged
    );

    return () =>
      window.removeEventListener(
        "justdy:auth-state-changed",
        handleAuthStateChanged
      );
  }, [refetchSession]);

  const closeMenus = () => {
    setOpenMenu(null);
    setMobileOpen(false);
  };

  const user = session?.user;

  const userName =
    typeof user?.name === "string" && user.name.trim()
      ? user.name.trim()
      : "User";

  const userEmail = typeof user?.email === "string" ? user.email : "";
  const userImage = typeof user?.image === "string" ? user.image : "";

  const userRole =
    typeof (user as { role?: unknown } | null | undefined)?.role === "string"
      ? ((user as { role?: string }).role ?? "")
      : "";

  const isAdmin = userRole.trim().toUpperCase() === "ADMIN";
  const dashboardHref = isAdmin ? "/admin" : "/dashboard";
  const dashboardLabel = isAdmin ? "Admin dashboard" : "Go to dashboard";

  const showAuthenticatedUI = !sessionPending && !!user;
  const showUnauthenticatedUI = !sessionPending && !user;

  // Reusable dropdown menu renderer
  const renderMenu = (menu: (typeof menuItems)[number]) => (
    <div
      key={menu.label}
      className="relative flex h-full items-center"
      onMouseEnter={() => setOpenMenu(menu.label)}
      onMouseLeave={() =>
        setOpenMenu((current) =>
          current === menu.label ? null : current
        )
      }
    >
      <button
        type="button"
        className="inline-flex h-14 items-center gap-1.5 whitespace-nowrap px-4 text-[15px] font-semibold text-[#302044]/90 transition-colors hover:text-[#147D72] hover:bg-[#147D72]/10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#147D72]"
        aria-expanded={openMenu === menu.label}
        aria-haspopup="true"
        onClick={() =>
          setOpenMenu(openMenu === menu.label ? null : menu.label)
        }
        onFocus={() => setOpenMenu(menu.label)}
      >
        {menu.label}

        <ChevronDown
          className={`h-3.25 w-3.25 transition-transform ${
            openMenu === menu.label ? "rotate-180" : ""
          }`}
          strokeWidth={2}
        />
      </button>

      {openMenu === menu.label && (
        <div className="absolute left-0 top-full z-1100 w-50 border border-[#302044]/10 bg-white py-1 text-[#302044] shadow-[0_12px_28px_rgba(48,32,68,0.14)]">
          {menu.items.map((item) => (
            <Link
              key={item.label}
              href={item.href}
              onClick={closeMenus}
              className="flex min-h-9 items-center justify-between px-5 py-2.25 text-[14px] font-normal text-[#51465D] transition-colors hover:bg-[#FFD6A5] hover:text-[#302044] focus-visible:bg-[#FFD6A5] focus-visible:outline-none"
            >
              {item.label}

              {menu.label === "Math Tutoring" && (
                <span
                  aria-hidden="true"
                  className="ml-3 text-[17px] leading-none text-[#147D72]"
                >
                  ›
                </span>
              )}
            </Link>
          ))}
        </div>
      )}
    </div>
  );

  // Reusable mobile dropdown menu renderer
  const renderMobileMenu = (menu: (typeof menuItems)[number]) => (
    <div key={menu.label} className="border-b border-[#302044]/10">
      <button
        type="button"
        onClick={() =>
          setOpenMenu(openMenu === menu.label ? null : menu.label)
        }
        className="flex w-full items-center justify-between rounded px-3 py-3 text-left text-sm font-semibold text-[#302044] hover:bg-white/50"
        aria-expanded={openMenu === menu.label}
      >
        {menu.label}

        <ChevronDown
          className={`h-4 w-4 transition-transform ${
            openMenu === menu.label ? "rotate-180" : ""
          }`}
        />
      </button>

      {openMenu === menu.label && (
        <div className="mb-2 rounded-md border border-[#302044]/10 bg-white py-1">
          {menu.items.map((item) => (
            <Link
              key={item.label}
              href={item.href}
              onClick={closeMenus}
              className="block px-5 py-2.5 text-sm text-[#51465D] hover:bg-[#FFD6A5]"
            >
              {item.label}
            </Link>
          ))}
        </div>
      )}
    </div>
  );

  return (
    <>
      <header
        className={`${inter.className} fixed top-0 z-1000 isolate w-full text-[#302044] transition-all duration-200 ${
          isFloating
            ? "left-1/2 mt-2 w-full max-w-230 -translate-x-1/2 rounded-lg border border-[#302044]/10 shadow-[0_8px_28px_rgba(48,32,68,0.12)] sm:w-[calc(100%-0rem)]"
            : "inset-x-0"
        }`}
        style={{
          backgroundColor: "#ffffff",
          backgroundSize: "18px 18px",
          backgroundPosition: "0 0",
        }}
      >
        <div className="mx-auto flex h-14 max-w-7xl items-center justify-between gap-4 px-4 sm:px-6 lg:px-3">

          {/* Logo */}
          <Link
            href="/"
            className="group inline-flex flex-row items-center gap-2 rounded-lg px-2 py-2 text-sm font-medium text-[#302044]/90 transition hover:bg-[#147D72]/10 hover:text-[#147D72]"
            onClick={closeMenus}
          >
            <Image
              src={LogoImg}
              alt="Justdy logo"
              width={34}
              height={34}
              priority
              className="h-8 w-8 shrink-0 object-contain transition-transform duration-200 group-hover:scale-105"
            />

            <span className="text-[20px] font-chalkduster font-bold tracking-[-0.01em] text-[#302044] transition-colors duration-200">
              Justdy
            </span>
          </Link>

          {/* Desktop Navigation */}
          <nav
            className="hidden h-full items-center justify-center lg:flex"
            aria-label="Main navigation"
          >
            <Link
              href="/"
              className="inline-flex h-14 items-center gap-1.5 whitespace-nowrap px-4 text-[15px] font-semibold text-[#302044]/90 transition-colors hover:bg-[#147D72]/10 hover:text-[#147D72] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#147D72]"
              onClick={closeMenus}
            >
              Home
            </Link>

            {/* Tutoring and Resources */}
            {menuItems.slice(0, 2).map(renderMenu)}

            {/* Shop - explicitly between Resources and About Us */}
            <Link
             href="/shop"
              className="inline-flex h-14 items-center gap-1.5 whitespace-nowrap px-4 text-[15px] font-semibold text-[#302044]/90 transition-colors hover:bg-[#147D72]/10 hover:text-[#147D72] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#147D72]"
              onClick={closeMenus}
            >
              Shop
            </Link>

            {/* About Us */}
            {menuItems.slice(2).map(renderMenu)}
          </nav>

          {/* Right-side actions */}
          <div className="hidden shrink-0 items-center gap-3 lg:flex">
            {sessionPending ? (
              <div
                className="h-10 w-28 animate-pulse rounded-lg bg-[#147D72]"
                aria-hidden="true"
              />
            ) : showAuthenticatedUI ? (
              <>
                <Link
                  href={dashboardHref}
                  className="whitespace-nowrap rounded-lg px-3 py-2 text-[14px] bg-[#8c9112] font-semibold text-white transition-colors hover:bg-[#787a2c] hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#147D72]"
                >
                  {dashboardLabel}
                </Link>

               <UserDropdown
                  email={userEmail}
                  image={userImage}
                  name={userName}
                  role={userRole}
                  dashboardHref={dashboardHref}
                  settingsHref="/settings"
                />
              </>
            ) : showUnauthenticatedUI ? (
              <Link
                href="/auth?mode=signin"
                className="inline-flex h-9 items-center justify-center whitespace-nowrap rounded-lg bg-[#8c9112] px-7 text-[15px] font-semibold text-white shadow-sm transition-colors hover:bg-[#787a2c] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#147D72]"
              >
                Sign in
              </Link>
            ) : null}
          </div>

          {/* Mobile actions */}
          <div className="flex items-center gap-2 lg:hidden">
            {showAuthenticatedUI && (
             <UserDropdown
                email={userEmail}
                image={userImage}
                name={userName}
                role={userRole}
                dashboardHref={dashboardHref}
                settingsHref="/settings"
              />
            )}

            <button
              type="button"
              aria-label={mobileOpen ? "Close menu" : "Open menu"}
              aria-expanded={mobileOpen}
              onClick={() => setMobileOpen((open) => !open)}
              className="flex h-10 w-10 items-center justify-center rounded-[5px] border border-[#302044]/15 text-[#302044] hover:bg-[#147D72]/10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#147D72]"
            >
              {mobileOpen ? (
                <X className="h-5 w-5" />
              ) : (
                <Menu className="h-5 w-5" />
              )}
            </button>
          </div>
        </div>

        {/* Mobile Navigation */}
        {mobileOpen && (
          <div className="border-t border-[#302044]/10 bg-[#FFD6A5] px-4 pb-5 pt-2 text-[#302044] shadow-xl lg:hidden">

            {/* Tutoring and Resources */}
            {menuItems.slice(0, 2).map(renderMobileMenu)}

            {/* Shop - explicitly between Resources and About Us */}
            <div className="border-b border-[#302044]/10">
              <Link
               href="/shop"
                onClick={closeMenus}
                className="flex w-full items-center rounded px-3 py-3 text-sm font-semibold text-[#302044] hover:bg-white/50"
              >
                Shop
              </Link>
            </div>

            {/* About Us */}
            {menuItems.slice(2).map(renderMobileMenu)}

            {/* Authentication actions */}
            <div className="mt-3 border-t border-[#302044]/10 pt-4">
              {sessionPending ? (
                <div
                  className="h-11 w-full animate-pulse rounded-lg bg-[#147D72]/15"
                  aria-hidden="true"
                />
              ) : showAuthenticatedUI ? (
                <Link
                  href={dashboardHref}
                  onClick={closeMenus}
                  className="inline-flex h-11 w-full items-center justify-center rounded-lg bg-[#147D72] px-5 text-sm font-semibold text-white transition-colors hover:bg-[#0F625A] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#147D72] focus-visible:ring-offset-2"
                >
                  {dashboardLabel}
                </Link>
              ) : showUnauthenticatedUI ? (
                <Link
                  href="/auth?mode=signin"
                  onClick={closeMenus}
                  className="inline-flex h-11 w-full items-center justify-center rounded-lg bg-[#55984A] px-5 text-sm font-semibold text-white transition-colors hover:bg-[#427D3A] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#147D72]"
                >
                  Sign in
                  <span className="ml-2" aria-hidden="true">
                    →
                  </span>
                </Link>
              ) : null}
            </div>
          </div>
        )}
      </header>

      <div aria-hidden="true" className="h-14.5" />
    </>
  );
}
