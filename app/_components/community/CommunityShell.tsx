
"use client";

import Image from "next/image";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { authClient } from "@/lib/auth-client";
import { UserDropdown } from "@/app/_components/UserDropdown";
import NotificationBell from "@/app/_components/NotificationBell";

import {
  Bell,
  Compass,
  GraduationCap,
  Home,
  Menu,
  MessageCircle,
  Plus,
  PlusCircle,
  ShoppingBag,
  Search,
  Video,
  X,
  UserRound,
  Users,
} from "lucide-react";

import { useEffect, useRef, useState } from "react";

const backgroundImage =
  "linear-gradient(rgba(13, 18, 25, 0.48), rgba(13, 18, 25, 0.56)), url('/images/justdy-chalkboard-background.webp')";

const navigation = [
  { label: "Home", href: "/", icon: Home },
  { label: "Explore", href: "/explore", icon: Compass },
  { label: "Videos", href: "/videos", icon: Video },
  { label: "Tutoring", href: "/tutoring", icon: GraduationCap },
  { label: "Shop", href: "/shop", icon: ShoppingBag },
];

function isActive(pathname: string, href: string) {
  if (href === "/") {
    return pathname === "/";
  }

  return pathname === href || pathname.startsWith(`${href}/`);
}

export default function CommunityShell({
  children,
  createPostContent,
  profileHref,
  profileImage,
}: {
  children: React.ReactNode;
  createPostContent?: React.ReactNode;
  profileHref?: string | null;
  profileImage?: string | null;
}) {
  const pathname = usePathname();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [mobileSearchOpen, setMobileSearchOpen] = useState(false);
  const [mobileChromeVisible, setMobileChromeVisible] = useState(true);
  const [dailyChallengeStatus, setDailyChallengeStatus] = useState<{
    userId: string;
    isOpen: boolean;
  } | null>(null);

  // On mobile, hide the top header and floating navigation while scrolling
  // upward; reveal both while scrolling downward. Keep them visible at page top.
  useEffect(() => {
    let previousScrollY = Math.max(
      window.scrollY,
      document.documentElement.scrollTop,
      0,
    );
    let ticking = false;

    function updateVisibility() {
      const currentScrollY = Math.max(
        window.scrollY,
        document.documentElement.scrollTop,
        0,
      );
      const delta = currentScrollY - previousScrollY;

      if (currentScrollY <= 24) {
        setMobileChromeVisible(true);
      } else if (Math.abs(delta) >= 4) {
        // Hide the header and floating navigation while scrolling upward;
        // reveal them while scrolling downward.
        setMobileChromeVisible(delta > 0);
      }

      previousScrollY = currentScrollY;
      ticking = false;
    }

    function handleScroll() {
      if (window.matchMedia("(min-width: 1024px)").matches) return;
      if (ticking) return;

      ticking = true;
      window.requestAnimationFrame(updateVisibility);
    }

    window.addEventListener("scroll", handleScroll, { passive: true });
    window.addEventListener("resize", handleScroll);

    return () => {
      window.removeEventListener("scroll", handleScroll);
      window.removeEventListener("resize", handleScroll);
    };
  }, []);

  // Preserve the existing chalkboard document background.
  useEffect(() => {
    const elements = [document.documentElement, document.body];

    const previous = elements.map((element) => ({
      backgroundColor: element.style.backgroundColor,
      backgroundImage: element.style.backgroundImage,
      backgroundSize: element.style.backgroundSize,
      backgroundPosition: element.style.backgroundPosition,
      backgroundRepeat: element.style.backgroundRepeat,
      backgroundAttachment: element.style.backgroundAttachment,
    }));

    for (const element of elements) {
      element.style.backgroundColor = "#20242b";
      element.style.backgroundImage = backgroundImage;
      element.style.backgroundSize = "cover";
      element.style.backgroundPosition = "center top";
      element.style.backgroundRepeat = "no-repeat";
      element.style.backgroundAttachment = "fixed";
    }

    return () => {
      elements.forEach((element, index) => {
        const styles = previous[index];

        element.style.backgroundColor = styles.backgroundColor;
        element.style.backgroundImage = styles.backgroundImage;
        element.style.backgroundSize = styles.backgroundSize;
        element.style.backgroundPosition = styles.backgroundPosition;
        element.style.backgroundRepeat = styles.backgroundRepeat;
        element.style.backgroundAttachment = styles.backgroundAttachment;
      });
    };
  }, []);

  // Create-post modal state.
  const [createPostOpen, setCreatePostOpen] = useState(false);
  const [postSubmitting, setPostSubmitting] = useState(false);

  const postSubmittingRef = useRef(false);
  const closeButtonRef = useRef<HTMLButtonElement>(null);
  const dialogRef = useRef<HTMLElement>(null);
  const createPostTriggerRef = useRef<HTMLElement | null>(null);

  // Authenticated user.
  const { data: session, isPending: sessionPending } =
    authClient.useSession();

  const user = session?.user;

  // Check whether a challenge is currently published for this learner.
  // The API returns challenge: null when no challenge is open for today.

const userId = user?.id;

  useEffect(() => {
    if (typeof userId !== "string" || userId.length === 0) {
      return;
    }

    // Capture the narrowed ID as a stable string for async callbacks.
    const authenticatedUserId: string = userId;
    let active = true;

    async function checkDailyChallenge() {
      try {
        const response = await fetch("/api/daily-challenge", {
          method: "GET",
          cache: "no-store",
          headers: { Accept: "application/json" },
        });

        if (!response.ok) {
          if (active) {
            setDailyChallengeStatus({
              userId: authenticatedUserId,
              isOpen: false,
            });
          }
          return;
        }

        const data: unknown = await response.json();

        const challenge =
          data &&
          typeof data === "object" &&
          "challenge" in data
            ? (data as { challenge?: unknown }).challenge
            : null;

        if (active) {
          setDailyChallengeStatus({
            userId: authenticatedUserId,
            isOpen: Boolean(challenge),
          });
        }
      } catch {
        if (active) {
          setDailyChallengeStatus({
            userId: authenticatedUserId,
            isOpen: false,
          });
        }
      }
    }

    void checkDailyChallenge();

    const intervalId = window.setInterval(
      () => void checkDailyChallenge(),
      60_000,
    );

    window.addEventListener("focus", checkDailyChallenge);

    return () => {
      active = false;
      window.clearInterval(intervalId);
      window.removeEventListener("focus", checkDailyChallenge);
    };
  }, [userId]);

  // Only show the indicator for the currently signed-in account. This also
  // prevents a previous account's challenge status flashing after an account switch.
  const hasOpenDailyChallenge = Boolean(
    user?.id &&
      dailyChallengeStatus?.userId === user.id &&
      dailyChallengeStatus.isOpen,
  );

  const userName =
    typeof user?.name === "string" && user.name.trim()
      ? user.name.trim()
      : "User";

  const userEmail =
    typeof user?.email === "string" ? user.email : "";

  const userImage =
    typeof user?.image === "string" ? user.image : "";

  const userRole =
    typeof (user as { role?: unknown } | null | undefined)?.role ===
    "string"
      ? ((user as { role?: string }).role ?? "")
      : "";

  const isAdmin = userRole.trim().toUpperCase() === "ADMIN";

  const dashboardHref = isAdmin ? "/admin" : "/dashboard";

  // Open the existing post composer.
  function openCreatePost() {
    if (!createPostContent) return;

    createPostTriggerRef.current =
      document.activeElement instanceof HTMLElement
        ? document.activeElement
        : null;

    setCreatePostOpen(true);
  }

  // Allow the inline Classroom Wall composer launcher to open this same
  // accessible modal without duplicating the post-composer implementation.
  useEffect(() => {
    function handleOpenComposer() {
      openCreatePost();
    }

    window.addEventListener("justdy:open-create-post", handleOpenComposer);
    return () =>
      window.removeEventListener("justdy:open-create-post", handleOpenComposer);
  }, [createPostContent]);

  function closeCreatePost() {
    if (postSubmittingRef.current) return;

    setCreatePostOpen(false);
  }

  // Allow other community components to open the same composer.
  useEffect(() => {
    function handleOpenPostComposer() {
      createPostTriggerRef.current =
        document.activeElement instanceof HTMLElement
          ? document.activeElement
          : null;

      setCreatePostOpen(true);
    }

    window.addEventListener(
      "justdy:open-post-composer",
      handleOpenPostComposer,
    );

    return () => {
      window.removeEventListener(
        "justdy:open-post-composer",
        handleOpenPostComposer,
      );
    };
  }, []);

  // Modal accessibility, keyboard handling and submission events.
  useEffect(() => {
    if (!createPostOpen) return;

    const previousBodyOverflow = document.body.style.overflow;

    document.body.style.overflow = "hidden";
    closeButtonRef.current?.focus();

    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") {
        if (!postSubmittingRef.current) {
          setCreatePostOpen(false);
        }

        return;
      }

      if (event.key !== "Tab") return;

      const focusableElements =
        dialogRef.current?.querySelectorAll<HTMLElement>(
          'a[href], button:not([disabled]), textarea:not([disabled]), input:not([disabled]), select:not([disabled]), [tabindex]:not([tabindex="-1"])',
        );

      if (!focusableElements?.length) return;

      const firstElement = focusableElements[0];
      const lastElement =
        focusableElements[focusableElements.length - 1];

      if (
        event.shiftKey &&
        document.activeElement === firstElement
      ) {
        event.preventDefault();
        lastElement.focus();
      } else if (
        !event.shiftKey &&
        document.activeElement === lastElement
      ) {
        event.preventDefault();
        firstElement.focus();
      }
    }

    function handlePostPublished() {
      postSubmittingRef.current = false;
      setPostSubmitting(false);
      setCreatePostOpen(false);
    }

    function handlePostSubmitting() {
      postSubmittingRef.current = true;
      setPostSubmitting(true);
    }

    function handlePostSubmissionFinished() {
      postSubmittingRef.current = false;
      setPostSubmitting(false);
    }

    document.addEventListener("keydown", handleKeyDown);

    window.addEventListener(
      "justdy:post-published",
      handlePostPublished,
    );

    window.addEventListener(
      "justdy:post-submitting",
      handlePostSubmitting,
    );

    window.addEventListener(
      "justdy:post-submission-finished",
      handlePostSubmissionFinished,
    );

    return () => {
      document.removeEventListener("keydown", handleKeyDown);

      window.removeEventListener(
        "justdy:post-published",
        handlePostPublished,
      );

      window.removeEventListener(
        "justdy:post-submitting",
        handlePostSubmitting,
      );

      window.removeEventListener(
        "justdy:post-submission-finished",
        handlePostSubmissionFinished,
      );

      document.body.style.overflow = previousBodyOverflow;

      createPostTriggerRef.current?.focus();
    };
  }, [createPostOpen]);

  const ownProfileHref = user
    ? profileHref ?? "/settings"
    : "/auth?mode=signin";

  const displayedProfileImage = profileImage || userImage;

  return (
    <div className="min-h-screen bg-transparent text-[#F1F0EC]">
      <style jsx global>{`
        @keyframes daily-challenge-pulse {
          0%, 100% {
            box-shadow: 0 0 0 0 rgba(101, 212, 192, 0.0),
              0 0 7px 1px rgba(101, 212, 192, 0.38);
          }
          50% {
            box-shadow: 0 0 0 5px rgba(101, 212, 192, 0.12),
              0 0 17px 4px rgba(101, 212, 192, 0.72);
          }
        }
        .daily-challenge-glow {
          border: 1px solid rgba(101, 212, 192, 0.75);
          background: rgba(101, 212, 192, 0.12);
          animation: daily-challenge-pulse 1.8s ease-in-out infinite;
        }
      `}</style>

      {/* DESKTOP HEADER - preserved */}
      <header
        className="sticky top-0 z-50 hidden border-b border-white/15 text-white shadow-[0_8px_24px_rgba(0,0,0,0.28)] backdrop-blur-md lg:block"
        style={{ backgroundImage, backgroundSize: "cover", backgroundPosition: "center" }}
      >
        <div className="mx-auto flex h-16 max-w-7xl items-center gap-3 px-4 sm:px-6 lg:gap-4 lg:px-8">

          {/* Logo */}
          <Link
            href="/"
            className="flex shrink-0 items-center gap-2"
            aria-label="Justdy Home"
          >
            <Image
              src="/images/logo.png"
              alt="Justdy"
              width={38}
              height={38}
              priority
              className="h-9 w-9 rounded-full object-contain ring-2 ring-white/10"
            />

            <span className="text-xl font-extrabold tracking-tight text-white">
              Justdy
            </span>
          </Link>

          {/* Desktop navigation and search */}
          <div className="hidden min-w-0 flex-1 items-center gap-3 lg:flex">
            <div className="flex min-w-0 flex-1 items-center gap-3">

              <nav
                className="flex shrink-0 items-center"
                aria-label="Primary navigation"
              >
                {navigation.slice(0, 1).map((item) => {
                  const Icon = item.icon;
                  const active = isActive(pathname, item.href);

                  return (
                    <Link
                      key={item.href}
                      href={item.href}
                      title={item.label}
                      aria-label={item.label}
                      aria-current={active ? "page" : undefined}
                      className={`group relative inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-full border transition-all ${
                        active
                          ? "border-[#6ED5C4]/60 bg-[#6ED5C4]/20 text-[#6ED5C4] shadow-[0_0_0_2px_rgba(110,213,196,0.10)]"
                          : "border-white/15 bg-white/10 text-white/85 hover:border-white/30 hover:bg-white/20 hover:text-white"
                      }`}
                    >
                      <Icon className="h-5 w-5" />

                      <span className="pointer-events-none absolute left-1/2 top-full z-[70] mt-2 -translate-x-1/2 whitespace-nowrap rounded-md bg-[#17131D] px-2.5 py-1.5 text-xs font-semibold text-white opacity-0 shadow-lg transition-opacity group-hover:opacity-100 group-focus-visible:opacity-100">
                        {item.label}
                      </span>
                    </Link>
                  );
                })}
              </nav>

              {/* Desktop search */}
              <form
                action="/explore"
                method="GET"
                role="search"
                className="flex h-10 min-w-[180px] max-w-sm flex-1 items-center gap-2 rounded-full border border-white/15 bg-white/10 px-4 transition-colors focus-within:border-[#6ED5C4] focus-within:bg-white/15"
              >
                <Search className="h-4 w-4 shrink-0 text-white/65" />

                <input
                  type="search"
                  name="q"
                  placeholder="Search Justdy..."
                  aria-label="Search Justdy"
                  className="w-full min-w-0 bg-transparent text-sm text-white outline-none placeholder:text-white/55"
                />
              </form>
            </div>

            {/* Desktop right-side actions */}
            <div className="ml-auto flex shrink-0 items-center gap-2">

              <nav
                className="flex shrink-0 items-center gap-2"
                aria-label="Learning and shopping navigation"
              >
                {navigation.slice(1).map((item) => {
                  const Icon = item.icon;
                  const active = isActive(pathname, item.href);

                  return (
                    <Link
                      key={item.href}
                      href={item.href}
                      title={item.label}
                      aria-label={item.label}
                      aria-current={active ? "page" : undefined}
                      className={`group relative inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-full border transition-all ${
                        active
                          ? "border-[#6ED5C4]/60 bg-[#6ED5C4]/20 text-[#6ED5C4] shadow-[0_0_0_2px_rgba(110,213,196,0.10)]"
                          : "border-white/15 bg-white/10 text-white/85 hover:border-white/30 hover:bg-white/20 hover:text-white"
                      }`}
                    >
                      <Icon className="h-5 w-5" />

                      <span className="pointer-events-none absolute left-1/2 top-full z-[70] mt-2 -translate-x-1/2 whitespace-nowrap rounded-md bg-[#17131D] px-2.5 py-1.5 text-xs font-semibold text-white opacity-0 shadow-lg transition-opacity group-hover:opacity-100 group-focus-visible:opacity-100">
                        {item.label}
                      </span>
                    </Link>
                  );
                })}
              </nav>

              {/* Desktop create post */}
              {createPostContent && (
                <button
                  type="button"
                  onClick={openCreatePost}
                  title="Create Post"
                  aria-label="Create Post"
                  className="group relative inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-full border border-[#6ED5C4]/50 bg-[#6ED5C4] text-[#173D35] shadow-sm transition-all hover:scale-105 hover:bg-white hover:shadow-md"
                >
                  <PlusCircle className="h-5 w-5" />

                  <span className="pointer-events-none absolute left-1/2 top-full z-[70] mt-2 -translate-x-1/2 whitespace-nowrap rounded-md bg-[#17131D] px-2.5 py-1.5 text-xs font-semibold text-white opacity-0 shadow-lg transition-opacity group-hover:opacity-100 group-focus-visible:opacity-100">
                    Create Post
                  </span>
                </button>
              )}

              {!sessionPending && user && <NotificationBell />}

              {sessionPending ? (
                <div
                  className="h-10 w-10 shrink-0 animate-pulse rounded-full bg-white/15"
                  aria-hidden="true"
                />
              ) : user ? (
                <UserDropdown
                  email={userEmail}
                  image={userImage}
                  name={userName}
                  role={userRole}
                  dashboardHref={dashboardHref}
                  settingsHref="/settings"
                />
              ) : (
                <Link
                  href="/auth?mode=signin"
                  className="shrink-0 rounded-full bg-[#0F766E] px-4 py-2.5 text-sm font-bold text-white shadow-sm transition-colors hover:bg-[#115E59]"
                >
                  Sign in
                </Link>
              )}
            </div>
          </div>
        </div>
      </header>

      {/* MOBILE HEADER - Facebook-inspired Justdy layout */}
      <header
        className={`sticky top-0 z-[80] border-b border-white/15 text-white shadow-lg transition-transform duration-300 ease-in-out lg:hidden ${
          mobileChromeVisible
            ? "translate-y-0"
            : "-translate-y-[110%] pointer-events-none"
        }`}
        style={{
          backgroundImage,
          backgroundSize: "cover",
          backgroundPosition: "center top",
        }}
      >
        <div className="flex h-12 items-center justify-between gap-3 px-2 sm:px-2">
          {/* Menu and Justdy branding */}
          <div className="flex min-w-0 items-center gap-3">
            <button
              type="button"
              onClick={() => {
                setMobileSearchOpen(false);
                setMobileMenuOpen((open) => !open);
              }}
              aria-label={mobileMenuOpen ? "Close menu" : "Open menu"}
              aria-expanded={mobileMenuOpen}
              className="flex h-8 w-6 shrink-0 items-center justify-center rounded-lg text-white transition active:scale-95"
            >
              {mobileMenuOpen ? (
                <X className="h-8 w-8" strokeWidth={2.4} />
              ) : (
                <Menu className="h-9 w-9" strokeWidth={2.5} />
              )}
            </button>

            <Link
              href="/"
              aria-label="Justdy Home"
              className="flex min-w-0 items-center gap-1"
              onClick={() => setMobileMenuOpen(false)}
            >

              <span className="truncate text-[20px] font-black leading-none tracking-[0px] text-white sm:text-[34px]">
                Justdy
              </span>
            </Link>
          </div>

          {/* Create, search and messages */}
          <div className="flex shrink-0 items-center gap-2 sm:gap-3">
            {createPostContent && (
              <button
                type="button"
                onClick={openCreatePost}
                aria-label="Create a post"
                title="Create a post"
                className="flex h-11 w-11 items-center justify-center rounded-xl text-white transition hover:bg-white/15 active:scale-95"
              >
                <Plus className="h-6 w-6" strokeWidth={2.5} />
              </button>
            )}

            <button
              type="button"
              onClick={() => {
                setMobileMenuOpen(false);
                setMobileSearchOpen((open) => !open);
              }}
              aria-label={mobileSearchOpen ? "Close search" : "Search Justdy"}
              aria-expanded={mobileSearchOpen}
              aria-controls="justdy-mobile-search"
              className="flex h-11 w-11 items-center justify-center rounded-full text-white transition hover:bg-white/15 active:scale-95"
            >
              {mobileSearchOpen ? (
                <X className="h-9 w-9" strokeWidth={2.2} />
              ) : (
                <Search className="h-5 w-5" strokeWidth={2.2} />
              )}
            </button>

            <Link
              href="/daily-challenge"
              aria-label={
                hasOpenDailyChallenge
                  ? "Daily challenge is ready"
                  : "Daily challenge"
              }
              title="Daily Challenge"
              className={`relative flex h-11 w-11 items-center justify-center rounded-full text-white transition hover:bg-white/15 active:scale-95 ${
                hasOpenDailyChallenge
                  ? "daily-challenge-glow"
                  : ""
              }`}
            >
              <MessageCircle
                className="h-5 w-5 fill-white text-white"
                strokeWidth={1.8}
              />
              {hasOpenDailyChallenge && (
                <span
                  aria-hidden="true"
                  className="absolute right-[7px] top-[7px] h-2.5 w-2.5 rounded-full border-2 border-[#17212B] bg-[#65D4C0] shadow-[0_0_8px_2px_rgba(101,212,192,0.9)]"
                />
              )}
            </Link>
          </div>
        </div>

        {/* Expandable mobile search */}
        {mobileSearchOpen && (
          <div
            id="justdy-mobile-search"
            className="border-t border-white/15 bg-[#101820]/75 px-3 py-3 shadow-md backdrop-blur-md"
          >
            <form
              action="/explore"
              method="GET"
              role="search"
              onSubmit={() => setMobileSearchOpen(false)}
              className="flex h-11 items-center gap-3 rounded-lg border border-white/15 bg-black/25 px-4"
            >
              <Search className="h-5 w-5 shrink-0 text-white/70" />
              <input
                autoFocus
                type="search"
                name="q"
                placeholder="Search Justdy..."
                aria-label="Search Justdy"
                className="w-full min-w-0 bg-transparent text-sm text-white outline-none placeholder:text-white/60"
              />
            </form>
          </div>
        )}

        {/* Expandable mobile menu */}
        {mobileMenuOpen && (
          <div className="border-t border-white/15 bg-[#101820]/80 px-3 py-3 shadow-lg backdrop-blur-md">
            {!sessionPending && user && (
              <div className="mb-2 flex items-center justify-between rounded-xl border border-white/10 bg-white/10 px-3 py-2">
                <span className="text-sm font-semibold text-white">
                  Notifications
                </span>
                <NotificationBell />
              </div>
            )}
            <nav aria-label="Mobile community navigation" className="space-y-1">
              {navigation.map((item) => {
                const Icon = item.icon;
                const active = isActive(pathname, item.href);

                return (
                  <Link
                    key={item.href}
                    href={item.href}
                    onClick={() => setMobileMenuOpen(false)}
                    aria-current={active ? "page" : undefined}
                    className={`flex min-h-11 items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-semibold transition ${
                      active
                        ? "bg-[#6ED5C4]/20 text-[#8BE4D4]"
                        : "text-white/90 hover:bg-white/10"
                    }`}
                  >
                    <Icon className="h-5 w-5" />
                    {item.label}
                  </Link>
                );
              })}

              <Link
                href={dashboardHref}
                onClick={() => setMobileMenuOpen(false)}
                className="flex min-h-11 items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-semibold text-white/90 transition hover:bg-white/10"
              >
                <GraduationCap className="h-5 w-5" />
                Dashboard
              </Link>

              {user ? (
                <Link
                  href={ownProfileHref}
                  onClick={() => setMobileMenuOpen(false)}
                  className="flex min-h-11 items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-semibold text-white/90 transition hover:bg-white/10"
                >
                  {displayedProfileImage ? (
                    <Image
                      src={displayedProfileImage}
                      alt=""
                      width={24}
                      height={24}
                      unoptimized
                      className="h-6 w-6 rounded-full object-cover"
                    />
                  ) : (
                    <UserRound className="h-5 w-5" />
                  )}
                  My profile
                </Link>
              ) : (
                <Link
                  href="/auth?mode=signin"
                  onClick={() => setMobileMenuOpen(false)}
                  className="flex min-h-11 items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-semibold text-[#8BE4D4] transition hover:bg-white/10"
                >
                  <UserRound className="h-5 w-5" />
                  Sign in
                </Link>
              )}
            </nav>
          </div>
        )}
      </header>

      {/* PAGE CONTENT */}
      <div className="mx-auto min-h-dvh w-full max-w-7xl bg-transparent px-0 pb-28 pt-0 lg:h-[calc(100dvh-68px)] lg:min-h-0 lg:overflow-hidden lg:p-0">
        {children}
      </div>

      {/* SLEEK SIX-ITEM FLOATING MOBILE NAVIGATION */}
      <nav
        className={`fixed inset-x-3 bottom-[calc(env(safe-area-inset-bottom)+7px)] z-[70] mx-auto max-w-[420px] rounded-[18px] border border-white/10 bg-[#0B121A]/[0.97] px-1.5 py-1 shadow-[0_5px_22px_rgba(0,0,0,0.48)] backdrop-blur-2xl transition-all duration-300 ease-in-out lg:hidden ${
          mobileChromeVisible
            ? "translate-y-0 opacity-100"
            : "translate-y-[150%] opacity-0 pointer-events-none"
        }`}
        aria-label="Mobile navigation"
      >
        <div className="grid grid-cols-6 items-center gap-0.5">
          {/* Home */}
          <Link
            href="/"
            aria-label="Home"
            aria-current={isActive(pathname, "/") ? "page" : undefined}
            className={`flex h-[43px] flex-col items-center justify-center gap-0.5 rounded-xl transition-colors active:scale-95 ${
              isActive(pathname, "/")
                ? "bg-[#65D4C0]/18 text-[#A8F0E2]"
                : "text-white/85 hover:bg-white/10 hover:text-white"
            }`}
          >
            <Home
              className="h-[18px] w-[18px]"
              fill={isActive(pathname, "/") ? "currentColor" : "none"}
              strokeWidth={2.2}
            />
            <span className="text-[8px] font-semibold leading-none">Home</span>
          </Link>

          {/* Videos */}
          <Link
            href="/videos"
            aria-label="Videos"
            aria-current={isActive(pathname, "/videos") ? "page" : undefined}
            className={`flex h-[43px] flex-col items-center justify-center gap-0.5 rounded-xl transition-colors active:scale-95 ${
              isActive(pathname, "/videos")
                ? "bg-[#65D4C0]/18 text-[#A8F0E2]"
                : "text-white/85 hover:bg-white/10 hover:text-white"
            }`}
          >
            <Video className="h-[18px] w-[18px]" strokeWidth={2.1} />
            <span className="text-[8px] font-semibold leading-none">Videos</span>
          </Link>

          {/* Friends */}
          <Link
            href="/friends"
            aria-label="Friends"
            aria-current={isActive(pathname, "/friends") ? "page" : undefined}
            className={`flex h-[43px] flex-col items-center justify-center gap-0.5 rounded-xl transition-colors active:scale-95 ${
              isActive(pathname, "/friends")
                ? "bg-[#65D4C0]/18 text-[#A8F0E2]"
                : "text-white/85 hover:bg-white/10 hover:text-white"
            }`}
          >
            <Users className="h-[18px] w-[18px]" strokeWidth={2.1} />
            <span className="text-[8px] font-semibold leading-none">Friends</span>
          </Link>

          {/* Shop */}
          <Link
            href="/shop"
            aria-label="Shop"
            aria-current={isActive(pathname, "/shop") ? "page" : undefined}
            className={`flex h-[43px] flex-col items-center justify-center gap-0.5 rounded-xl transition-colors active:scale-95 ${
              isActive(pathname, "/shop")
                ? "bg-[#65D4C0]/18 text-[#A8F0E2]"
                : "text-white/85 hover:bg-white/10 hover:text-white"
            }`}
          >
            <ShoppingBag className="h-[18px] w-[18px]" strokeWidth={2.1} />
            <span className="text-[8px] font-semibold leading-none">Shop</span>
          </Link>

          {/* Notifications: reuse the existing notification component */}
          <div className="flex h-[43px] flex-col items-center justify-center gap-0.5 text-white/75">
            <div className="flex h-[20px] items-center justify-center">
              {!sessionPending && user ? (
                <NotificationBell />
              ) : (
                <Link
                  href="/auth?mode=signin"
                  aria-label="Sign in to view notifications"
                  className="flex h-7 w-7 items-center justify-center rounded-full text-white/70 hover:bg-white/10"
                >
                  <Bell className="h-[18px] w-[18px]" />
                </Link>
              )}
            </div>
            <span className="text-[8px] font-semibold leading-none">Notifications</span>
          </div>

          {/* Profile */}
          <Link
            href={ownProfileHref}
            aria-label="My profile"
            aria-current={
              profileHref && pathname === profileHref ? "page" : undefined
            }
            className={`flex h-[43px] flex-col items-center justify-center gap-0.5 rounded-xl transition-colors active:scale-95 ${
              profileHref && pathname === profileHref
                ? "bg-[#65D4C0]/15"
                : "hover:bg-white/10"
            }`}
          >
            {user && displayedProfileImage ? (
              <Image
                src={displayedProfileImage}
                alt={`${userName}'s profile`}
                width={23}
                height={23}
                unoptimized
                className={`h-[23px] w-[23px] rounded-full border object-cover ${
                  profileHref && pathname === profileHref
                    ? "border-[#65D4C0]"
                    : "border-white/65"
                }`}
              />
            ) : (
              <span className="flex h-[23px] w-[23px] items-center justify-center rounded-full border border-white/60 bg-white/10">
                <UserRound className="h-3.5 w-3.5 text-white" />
              </span>
            )}
            <span className="text-[8px] font-semibold leading-none text-white/75">
              Profile
            </span>
          </Link>
        </div>
      </nav>

      {/* CREATE POST MODAL - existing functionality preserved */}
      {createPostContent && (
        <div
          className={`fixed inset-0 z-[100] items-center justify-center bg-black/65 p-0 backdrop-blur-sm lg:p-4 ${
            createPostOpen ? "flex" : "hidden"
          }`}
          onMouseDown={(event) => {
            if (event.target === event.currentTarget) {
              closeCreatePost();
            }
          }}
          aria-hidden={!createPostOpen}
        >
          <section
            ref={dialogRef}
            role="dialog"
            aria-modal="true"
            aria-label="Post composer"
            tabIndex={-1}
            style={{ backgroundImage }}
            className="relative flex h-[100dvh] w-full flex-col overflow-hidden rounded-none border-0 bg-[#111923] bg-cover bg-center bg-no-repeat text-[#F1F0EC] shadow-2xl lg:h-auto lg:max-h-[90dvh] lg:max-w-2xl lg:rounded-2xl lg:border lg:border-white/15"
          >
            <button
              ref={closeButtonRef}
              type="button"
              onClick={closeCreatePost}
              disabled={postSubmitting}
              aria-label="Close post composer"
              className="absolute right-4 top-3 z-30 flex h-9 w-9 items-center justify-center rounded-full border border-white/15 bg-[#15202B]/85 text-[#F1F0EC] shadow-lg transition-colors hover:border-[#8AD7C5]/50 hover:bg-[#1B2A37] disabled:cursor-not-allowed disabled:opacity-40"
            >
              <X className="h-5 w-5" />
            </button>

            <p className="sr-only">Create a post for the Justdy community.</p>

            <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain">
              {createPostContent}
            </div>
          </section>
        </div>
      )}
    </div>
  );
}
