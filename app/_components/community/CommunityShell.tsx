
"use client";

import Image from "next/image";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { authClient } from "@/lib/auth-client";
import { UserDropdown } from "@/app/_components/UserDropdown";
import NotificationBell from "@/app/_components/NotificationBell";

import {
  Bell,
  GraduationCap,
  Home,
  Menu,
  Plus,
  PlusCircle,
  ShoppingBag,
  Search,
  Video,
  X,
  UserRound,
  Users,
  Trophy,
} from "lucide-react";

import { useCallback, useEffect, useRef, useState } from "react";

const navigation = [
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
  const isProfilePage = pathname.startsWith("/profile/");
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [mobileSearchOpen, setMobileSearchOpen] = useState(false);
  const [mobileChromeVisible, setMobileChromeVisible] = useState(true);
  const [dailyChallengeStatus, setDailyChallengeStatus] = useState<{
    userId: string;
    status: "available" | "empty" | "unknown";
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
// Apply a pure black background across the entire community page.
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
    element.style.backgroundColor = "#000000";
    element.style.backgroundImage = "none";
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
            status: "unknown",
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
          status: challenge ? "available" : "empty",
        });
      }
      } catch {
        if (active) {
          setDailyChallengeStatus({
            userId: authenticatedUserId,
            status: "unknown",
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
const challengeStatus =
  user?.id && dailyChallengeStatus?.userId === user.id
    ? dailyChallengeStatus.status
    : "unknown";

const hasOpenDailyChallenge = challengeStatus === "available";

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
// Open the existing post composer.
const openCreatePost = useCallback(() => {
  if (!createPostContent) return;

  createPostTriggerRef.current =
    document.activeElement instanceof HTMLElement
      ? document.activeElement
      : null;

  setCreatePostOpen(true);
}, [createPostContent]);

  // Allow the inline Classroom Wall composer launcher to open this same
  // accessible modal without duplicating the post-composer implementation.
useEffect(() => {
  function handleOpenComposer() {
    openCreatePost();
  }

  window.addEventListener("justdy:open-create-post", handleOpenComposer);

  return () => {
    window.removeEventListener(
      "justdy:open-create-post",
      handleOpenComposer,
    );
  };
}, [openCreatePost]);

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

const DesktopDailyChallengeIndicator = user ? (
  challengeStatus === "available" ? (
    <Link
      href="/daily-challenge"
      aria-label="Daily challenge ready. Join now."
      title="Daily challenge ready"
      className="daily-challenge-glow inline-flex h-9 shrink-0 items-center gap-1.5 rounded-lg border px-2.5 text-xs font-bold text-[#78B0FF] transition hover:brightness-125"
    >
      <Trophy className="h-4 w-4 shrink-0" />
      <span>Challenge ready</span>
    </Link>
  ) : challengeStatus === "empty" ? (
    <span
      aria-live="polite"
      title="Your daily challenge is coming soon"
      className="inline-flex h-9 shrink-0 items-center gap-1.5 rounded-lg border border-white/10 bg-[#141A24]/70 px-2.5 text-xs font-medium text-white/45"
    >
      <Trophy className="h-4 w-4 shrink-0" />
      <span>Challenge soon</span>
    </span>
  ) : null
) : null;

const MobileDailyChallengeIndicator = user ? (
  challengeStatus === "available" ? (
    <Link
      href="/daily-challenge"
      aria-label="Daily challenge ready. Join now."
      title="Challenge ready — join now"
      className="daily-challenge-glow relative flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-[#6ED5C4]/60 bg-[#141A24]/90 text-[#78B0FF] shadow-[2px_2px_0_rgba(0,0,0,0.45)] transition active:scale-95"
    >
      <Trophy className="h-4 w-4" />
      <span
        aria-hidden="true"
        className="absolute right-1 top-1 h-2 w-2 rounded-full bg-[#6ED5C4] shadow-[0_0_7px_2px_rgba(101,212,192,0.7)]"
      />
    </Link>
  ) : challengeStatus === "empty" ? (
    <span
      aria-live="polite"
      title="Your daily challenge is coming soon"
      className="flex h-9 w-9 shrink-0 cursor-default items-center justify-center rounded-lg border border-white/10 bg-[#141A24]/70 text-white/35"
    >
      <Trophy className="h-4 w-4" />
    </span>
  ) : null
) : null;

  return (
    <div className="min-h-screen bg-transparent text-[#F1F0EC]">
      <style jsx global>{`
        /* Justdy dark social theme: align legacy header chrome with feed panels. */
        header {
          border-color: rgba(255, 255, 255, 0.08) !important;
          color: #F4F6FA !important;
        }
        header .bg-[#000000] {
          background-color: #0B0D12 !important;
        }
        header [class*="border-[#FEF08A]"],
        header [class*="border-[#FDE047]"] {
          border-color: rgba(255, 255, 255, 0.12) !important;
        }
        header [class*="border-t-[#FEF08A]"],
        header [class*="border-t-[#FDE047]"] {
          border-top-color: rgba(57, 135, 255, 0.72) !important;
        }
        header [class*="bg-[#FEF08A]"],
        header [class*="bg-[#FDE047]"] {
          background-color: rgba(255, 255, 255, 0.06) !important;
        }
        header [class*="text-[#FEF08A]"],
        header [class*="text-[#FDE047]"] {
          color: #78B0FF !important;
        }
        header input::placeholder {
          color: #8993A4 !important;
        }
        header input:focus {
          --tw-ring-color: rgba(57, 135, 255, 0.25);
        }
        header [class*="bg-[#65D4C0]"],
        header [class*="bg-[#6ED5C4]"] {
          background-color: rgba(57, 135, 255, 0.15) !important;
        }
        header [class*="text-[#08221D]"] {
          color: #78B0FF !important;
        }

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
          className="sticky top-0 z-50 hidden overflow-visible border-b-2 border-dashed border-[#FDE047]/30 text-white shadow-[0_12px_32px_rgba(0,0,0,0.44)] backdrop-blur-xl lg:block"
        
        >
          {/* Scrim + Scrabble Board Surface */}
          <div className="relative bg-[#000000]">
            {/* Scrabble / study-grid underlay */}
            <div
              className="pointer-events-none absolute inset-0 opacity-[0.095]"
              aria-hidden="true"
            />
            <div className="relative mx-auto grid h-16 max-w-7xl grid-cols-[1fr_minmax(280px,460px)_1fr] items-center gap-4 px-4 sm:px-6 lg:px-8">

              {/* LEFT: Logo on a Stylish Sticky Note + Brand Name */}
              <div className="flex items-center justify-start">
                <Link
                  href="/"
                  className="group flex shrink-0 items-center gap-3 rounded-lg py-1 pr-2 focus:outline-none"
                  aria-label="Justdy Home"
                >
                  {/* Stylish Sticky Note housing the Logo */}
                  <div className="relative flex h-11 w-11 -rotate-0 items-center justify-center rounded-md border border-[#FEF08A]/45 border-t-4 border-t-[#FEF08A] bg-gradient-to-br from-[#FEF08A]/22 via-[#6ED5C4]/15 to-[#141A26]/90 p-1 shadow-[2px_4px_0_rgba(0,0,0,0.5)] transition-all duration-200 group-hover:rotate-0 group-hover:scale-105">
                    {/* Adhesive top strip */}
                    <span
                      className="pointer-events-none absolute -top-1.5 left-1/2 h-2 w-6 -translate-x-1/2 rounded-xs bg-white/35 shadow-2xs"
                      aria-hidden="true"
                    />
                    <Image
                      src="/images/logo.png"
                      alt="Justdy"
                      width={36}
                      height={36}
                      priority
                      className="h-full w-full rounded-xs object-contain"
                    />
                  </div>

                  {/* Scrabble-inspired wordmark */}
                  <div className="flex items-center gap-1.5">
                    <span className="text-xl font-extrabold tracking-tight text-white">
                      Justdy
                    </span>
                  </div>
                </Link>
              </div>

              {/* CENTER: Centered Sticky-Note & Scrabble Search Bar */}
              <div className="flex w-full items-center justify-center">
                <form
                  action="/explore"
                  method="GET"
                  role="search"
                  className="group relative flex h-12 w-full rotate-0 items-center gap-2.5 rounded-lg border border-[#FDE047]/35 border-t-2 border-t-[#FEF08A]/70 bg-[#121722]/90 px-3.5 shadow-[0_3px_0_rgba(0,0,0,0.48)] transition-all duration-200 hover:rotate-0 hover:border-[#6ED5C4]/55 focus-within:rotate-0 focus-within:border-[#6ED5C4] focus-within:bg-[#141A26] focus-within:ring-2 focus-within:ring-[#6ED5C4]/25"
                >
                  <Search className="h-4 w-4 shrink-0 text-[#FEF08A]/80 transition-colors duration-200 group-focus-within:text-[#6ED5C4]" />
                  <input
                    type="search"
                    name="q"
                    placeholder="Search posts, creators, study circles..."
                    aria-label="Search Justdy"
                    className="w-full min-w-0 bg-transparent text-sm text-white outline-none placeholder:text-white/45"
                  />
                
                </form>
              </div>

              {/* RIGHT: Sticky-Note Card (Create Post + Nav + Bell) & Profile/Login */}
              <div className="flex items-center justify-end gap-2.5 pr-5">
              {/* Action & Navigation Icons (all forced to h-9 w-9) */}
              <div className="flex items-center gap-1.5">
                  <nav
                    className="flex items-center gap-1.5"
                    aria-label="Primary navigation"
                  >
                    {createPostContent && (
                      <button
                        type="button"
                        onClick={openCreatePost}
                        title="Create Post"
                        aria-label="Create Post"
                        className="group relative inline-flex h-10 shrink-0 items-center justify-center gap-1.5 whitespace-nowrap rounded-lg border border-white/15 bg-white/[0.07] px-3.5 text-xs font-bold text-white/85 transition-all duration-200 hover:-translate-y-0.5 hover:border-[#FEF08A]/50 hover:bg-[#FEF08A]/15 hover:text-white active:translate-y-0"
                      >
                        <PlusCircle className="h-4 w-4 shrink-0 transition-transform duration-200 group-hover:rotate-90 group-hover:scale-110" />
                        <span>Create Post</span>

                        <span className="pointer-events-none absolute left-1/2 top-full z-[70] mt-2.5 -translate-x-1/2 whitespace-nowrap rounded-lg border border-white/10 bg-[#141822] px-2.5 py-1 text-xs font-semibold text-white opacity-0 shadow-xl transition-opacity group-hover:opacity-100 group-focus-visible:opacity-100">
                          Create Post
                        </span>
                      </button>
                    )}

                    {navigation.map((item) => {
                      const Icon = item.icon;
                      const active = isActive(pathname, item.href);

                      return (
                        <Link
                          key={item.href}
                          href={item.href}
                          title={item.label}
                          aria-label={item.label}
                          aria-current={active ? "page" : undefined}
                          className={`group relative inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-full border transition-all duration-200 ${
                            active
                              ? "border-[#6ED5C4]/75 bg-[#6ED5C4]/22 text-[#6ED5C4] shadow-[0_0_10px_rgba(110,213,196,0.28)]"
                              : "border-white/15 bg-white/[0.07] text-white/80 hover:-translate-y-0.5 hover:border-[#FEF08A]/50 hover:bg-[#FEF08A]/15 hover:text-white"
                          }`}
                        >
                          <Icon className="h-4 w-4 shrink-0 transition-transform duration-200 group-hover:scale-110" />

                          <span className="pointer-events-none absolute left-1/2 top-full z-[70] mt-2.5 -translate-x-1/2 whitespace-nowrap rounded-lg border border-white/10 bg-[#141822] px-2.5 py-1 text-xs font-semibold text-white opacity-0 shadow-xl transition-opacity group-hover:opacity-100 group-focus-visible:opacity-100">
                            {item.label}
                          </span>
                        </Link>
                      );
                    })}

                    {DesktopDailyChallengeIndicator}             
                    </nav>

                  {!sessionPending && user && (
                    <div className="ml-3 inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-full border border-[#FDE047]/40 bg-[#FEF08A]/15 text-[#FEF08A] transition-transform duration-200 hover:-translate-y-0.5 hover:bg-[#FEF08A]/25 [&>button]:inline-flex [&>button]:h-10 [&>button]:w-10 [&>button]:items-center [&>button]:justify-center [&>button]:rounded-full">
                      <NotificationBell />
                    </div>
                  )}
                </div>

                {/* Vertical line separator before Profile / Login */}
                <div className="h-6 w-px shrink-0 bg-white/15" aria-hidden="true" />

                {/* User Avatar or Single Login Button */}
                {sessionPending ? (
                  <div
                    className="h-9 w-9 shrink-0 animate-pulse rounded-full bg-white/15 ring-2 ring-white/15"
                    aria-hidden="true"
                  />
                ) : user ? (
                  <div className="inline-flex h-9 w-9 shrink-0 items-center justify-center [&>button]:h-9 [&>button]:w-9 [&>button]:rounded-full">
                    <UserDropdown
                      email={userEmail}
                      image={userImage}
                      name={userName}
                      role={userRole}
                      dashboardHref={dashboardHref}
                      settingsHref="/settings"
                      profileHref={profileHref}
                    />
                  </div>
                ) : (
                  <Link
                    href="/auth?mode=signin"
                    className="inline-flex h-9 shrink-0 items-center justify-center rounded-lg border border-[#FEF08A]/45 bg-[#FEF08A]/15 px-4 text-sm font-bold text-[#FEF08A] transition-colors duration-200 hover:bg-[#FEF08A]/25"
                  >
                    Login
                  </Link>
                )}
              </div>
            </div>
          </div>
        </header>



     {/* MOBILE HEADER - Sticky-Note & Scrabble Justdy layout */}
      <header
        className={`sticky top-0 z-[80] overflow-visible border-b-2 border-dashed border-[#FDE047]/30 text-white shadow-[0_10px_28px_rgba(0,0,0,0.45)] backdrop-blur-xl transition-transform duration-300 ease-in-out lg:hidden ${
          mobileChromeVisible
            ? "translate-y-0"
            : "-translate-y-[110%] pointer-events-none"
        }`}
       
      >
        <div className="relative bg-[#000000]">
          {/* Subtle scrabble / notebook grid underlay */}
          <div
            className="pointer-events-none absolute inset-0 opacity-[0.075]"
            
            aria-hidden="true"
          />

         

          <div className="relative flex h-12 items-center justify-between gap-2.5 px-2.5 sm:px-3">
            {/* Menu and Justdy sticky-note branding */}
            <div className="flex min-w-0 items-center gap-2.5">
              <button
                type="button"
                onClick={() => {
                  setMobileSearchOpen(false);
                  setMobileMenuOpen((open) => !open);
                }}
                aria-label={mobileMenuOpen ? "Close menu" : "Open menu"}
                aria-expanded={mobileMenuOpen}
                className="flex h-9 w-9 shrink-0 -rotate-0 items-center justify-center rounded-lg border border-[#FDE047]/35 border-t-2 border-t-[#FEF08A]/80 bg-[#141A24]/90 text-white shadow-[2px_2px_0_rgba(0,0,0,0.45)] transition hover:rotate-0 hover:border-[#6ED5C4]/60 active:scale-95"
              >
                {mobileMenuOpen ? (
                  <X className="h-5 w-5" strokeWidth={2.4} />
                ) : (
                  <Menu className="h-5 w-5" strokeWidth={2.5} />
                )}
              </button>

              <Link
                href="/"
                aria-label="Justdy Home"
                className="group relative flex min-w-0 items-center gap-1  py-1 -rotate-0 shadow-[2px_3px_0_rgba(0,0,0,0.48)] transition hover:rotate-0"
                onClick={() => setMobileMenuOpen(false)}
              >
                <span className="truncate text-[19px] font-black leading-none tracking-[0px] text-white sm:text-[24px]">
                  Justdy
                </span>
              </Link>
            </div>

            {/* Create, search and daily challenge */}
            <div className="flex shrink-0 items-center gap-1.5 sm:gap-2">
              {createPostContent && (
                <button
                  type="button"
                  onClick={openCreatePost}
                  aria-label="Create a post"
                  title="Create a post"
                  className="group flex h-9 w-9 rotate-0 items-center justify-center rounded-lg border border-[#6ED5C4]/70 bg-[#6ED5C4] text-[#08221D] shadow-[0_2px_0_#2C8C7C] transition hover:rotate-0 hover:bg-[#82e2d2] active:scale-95"
                >
                  <Plus
                    className="h-5 w-5 transition-transform duration-200 group-hover:rotate-90"
                    strokeWidth={2.6}
                  />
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
                className="flex h-9 w-9 -rotate-0 items-center justify-center rounded-lg border border-[#FDE047]/35 border-t-2 border-t-[#FEF08A]/75 bg-[#141A24]/90 text-white shadow-[2px_2px_0_rgba(0,0,0,0.45)] transition hover:rotate-0 hover:border-[#6ED5C4]/60 active:scale-95"
              >
                {mobileSearchOpen ? (
                  <X className="h-5 w-5" strokeWidth={2.2} />
                ) : (
                  <Search className="h-4 w-4 text-[#FEF08A]/85" strokeWidth={2.3} />
                )}
              </button>

                            {MobileDailyChallengeIndicator}
            </div>
          </div>

          {/* Expandable mobile search */}
          {mobileSearchOpen && (
            <div
              id="justdy-mobile-search"
              className="relative border-t-2 border-dashed border-[#FDE047]/25 bg-[#0C121B]/90 px-3 py-3 shadow-md backdrop-blur-md"
            >
              <form
                action="/explore"
                method="GET"
                role="search"
                onSubmit={() => setMobileSearchOpen(false)}
                className="relative flex h-11 items-center gap-3 rounded-lg border border-[#FDE047]/35 border-t-2 border-t-[#FEF08A]/75 bg-[#121824]/95 px-4 shadow-[0_3px_0_rgba(0,0,0,0.45)] focus-within:border-[#6ED5C4] focus-within:ring-2 focus-within:ring-[#6ED5C4]/25"
              >
                <span
                  className="pointer-events-none absolute -top-1.5 left-4 h-2 w-8 -rotate-2 rounded-[2px] bg-[#6ED5C4]/50"
                  aria-hidden="true"
                />
                <Search className="h-5 w-5 shrink-0 text-[#FEF08A]/80" />
                <input
                  autoFocus
                  type="search"
                  name="q"
                  placeholder="Search Justdy..."
                  aria-label="Search Justdy"
                  className="w-full min-w-0 bg-transparent text-sm text-white outline-none placeholder:text-white/55"
                />
                <span className="inline-flex h-5 w-5 shrink-0 rotate-3 items-center justify-center rounded border border-[#F5E6C8]/30 bg-[#F5E6C8]/12 text-[10px] font-black text-[#F5E6C8]/80">
                  Q
                </span>
              </form>
            </div>
          )}

          {/* Expandable mobile menu */}
          {mobileMenuOpen && (
            <div className="relative border-t-2 border-dashed border-[#FDE047]/25 bg-[#0C121B]/92 px-3 py-3 shadow-lg backdrop-blur-md">
              {!sessionPending && user && (
                <div className="mb-2.5 flex -rotate-[0.4deg] items-center justify-between rounded-lg border border-[#FDE047]/35 border-t-2 border-t-[#FEF08A]/80 bg-[#151B27]/95 px-3 py-2 shadow-[2px_3px_0_rgba(0,0,0,0.45)]">
                  <span className="text-sm font-bold text-[#FEF08A]">
                    Notifications
                  </span>
                  <NotificationBell />
                </div>
              )}
              <nav aria-label="Mobile community navigation" className="space-y-1.5">
                {navigation.map((item) => {
                  const Icon = item.icon;
                  const active = isActive(pathname, item.href);

                  return (
                    <Link
                      key={item.href}
                      href={item.href}
                      onClick={() => setMobileMenuOpen(false)}
                      aria-current={active ? "page" : undefined}
                      className={`flex min-h-11 items-center gap-3 rounded-lg border px-3 py-2.5 text-sm font-semibold transition ${
                        active
                          ? "border-[#6ED5C4]/60 bg-[#6ED5C4]/20 text-[#8BE4D4] shadow-[2px_2px_0_rgba(0,0,0,0.4)]"
                          : "border-white/10 bg-[#131924]/80 text-white/90 hover:border-[#FEF08A]/35 hover:bg-white/10"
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
                  className="flex min-h-11 items-center gap-3 rounded-lg border border-white/10 bg-[#131924]/80 px-3 py-2.5 text-sm font-semibold text-white/90 transition hover:border-[#FEF08A]/35 hover:bg-white/10"
                >
                  <GraduationCap className="h-5 w-5" />
                  Dashboard
                </Link>

                {user ? (
                  <Link
                    href={ownProfileHref}
                    onClick={() => setMobileMenuOpen(false)}
                    className="flex min-h-11 items-center gap-3 rounded-lg border border-white/10 bg-[#131924]/80 px-3 py-2.5 text-sm font-semibold text-white/90 transition hover:border-[#FEF08A]/35 hover:bg-white/10"
                  >
                    {displayedProfileImage ? (
                      <Image
                        src={displayedProfileImage}
                        alt=""
                        width={24}
                        height={24}
                        unoptimized
                        className="h-6 w-6 rounded-full object-cover ring-1 ring-[#FEF08A]/40"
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
                    className="flex min-h-11 items-center gap-3 rounded-lg border border-[#FEF08A]/40 border-t-2 border-t-[#FEF08A] bg-[#FEF08A]/15 px-3 py-2.5 text-sm font-bold text-[#FEF08A] shadow-[2px_2px_0_rgba(0,0,0,0.45)] transition hover:bg-[#FEF08A]/25"
                  >
                    <UserRound className="h-5 w-5" />
                    Login
                  </Link>
                )}
              </nav>
            </div>
          )}
        </div>
      </header>

      {/* PAGE CONTENT */}
      <div
        className={`mx-auto w-full max-w-7xl bg-transparent px-0 pt-0 ${
          isProfilePage
            ? "min-h-dvh pb-28 lg:min-h-dvh lg:h-auto lg:overflow-visible lg:p-0"
            : "min-h-dvh pb-28 lg:h-[calc(100dvh-68px)] lg:min-h-0 lg:overflow-hidden lg:p-0"
        }`}
      >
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
            // style={{ backgroundImage }}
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
