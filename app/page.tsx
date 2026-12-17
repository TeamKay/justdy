import Link from "next/link";
import {
  ArrowRight,
  BookOpen,
  Bookmark,
  Compass,
  GraduationCap,
  Home,
  Lightbulb,
  MessageCircle,
  Users,
  Video,
  Zap,
} from "lucide-react";

import CommunityInfiniteFeed from "@/app/_components/community/CommunityInfiniteFeed";
import CommunityShell from "@/app/_components/community/CommunityShell";
import SocialPostComposer from "@/app/_components/community/SocialPostComposer";
import SocialStoriesBar from "@/app/_components/community/SocialStoriesBar";
import CommunityFeedRefreshBoundary from "@/app/_components/community/CommunityFeedRefreshBoundary";
import CommunityFeedAutoRefresh from "@/app/_components/community/CommunityFeedAutoRefresh";

import { getSocialFeedPosts } from "@/lib/social/feed";

export const dynamic = "force-dynamic";
export const revalidate = 0;

const primaryLinks = [
  { href: "/", label: "Community feed", icon: Home, active: true },
  { href: "/explore", label: "Explore learning", icon: Compass },
  { href: "/videos", label: "Learning videos", icon: Video },
  { href: "/tutors", label: "Find a tutor", icon: GraduationCap },
  { href: "/saved", label: "Saved posts", icon: Bookmark },
];

const discoveryLinks = [
  {
    href: "/explore",
    title: "Explore topics",
    description: "Discover ideas and conversations across subjects.",
    icon: Lightbulb,
  },
  {
    href: "/videos",
    title: "Watch lessons",
    description: "Learn from educational videos and tutorials.",
    icon: Video,
  },
  {
    href: "/tutors",
    title: "Meet educators",
    description: "Find tutors and subject specialists.",
    icon: Users,
  },
];


const LEFT_STICKY_NOTE_A =
  "polygon(0% 2.5%, 10% 0%, 23% 2%, 37% 0.5%, 51% 2.5%, 65% 0%, 79% 2%, 91% 0.5%, 100% 3%, 98.5% 24%, 100% 50%, 98.5% 76%, 100% 97%, 87% 100%, 72% 97.5%, 56% 100%, 40% 98%, 24% 100%, 10% 97.5%, 0% 99%, 1.5% 72%, 0% 45%, 1.5% 20%)";

const LEFT_STICKY_NOTE_B =
  "polygon(1% 2%, 14% 0.5%, 28% 2.5%, 43% 0%, 57% 2%, 72% 0.5%, 86% 2.5%, 99% 0.5%, 100% 26%, 98% 53%, 100% 79%, 99% 98%, 83% 100%, 67% 97.5%, 51% 100%, 34% 98%, 18% 100%, 5% 97.5%, 0% 96%, 2% 68%, 0% 41%, 1.5% 16%)";
const STICKY_NOTE_A =
  "polygon(0% 2.5%, 9% 0%, 21% 2%, 34% 0.5%, 48% 2.5%, 63% 0%, 77% 2%, 90% 0.5%, 100% 3%, 98.5% 22%, 100% 48%, 98.5% 74%, 100% 96.5%, 88% 100%, 73% 97.5%, 57% 100%, 41% 98%, 25% 100%, 11% 97.5%, 0% 99%, 1.5% 73%, 0% 46%, 1.5% 21%)";

const STICKY_NOTE_B =
  "polygon(1% 2%, 13% 0.5%, 27% 2.5%, 42% 0%, 56% 2%, 71% 0.5%, 85% 2.5%, 99% 0.5%, 100% 25%, 98% 52%, 100% 78%, 99% 98%, 84% 100%, 68% 97.5%, 52% 100%, 35% 98%, 19% 100%, 5% 97.5%, 0% 96%, 2% 69%, 0% 42%, 1.5% 17%)";

const STICKY_NOTE_C =
  "polygon(0% 3%, 11% 0.5%, 25% 2%, 40% 0%, 55% 2.5%, 70% 0.5%, 84% 2%, 100% 1%, 98.5% 28%, 100% 56%, 98.5% 82%, 100% 97.5%, 86% 100%, 70% 98%, 54% 100%, 38% 97.5%, 22% 100%, 8% 98%, 0% 97%, 1.5% 68%, 0% 39%, 1.5% 15%)";

const panelClass =
  "rounded-2xl border border-white/15 bg-[#111B23]/95 p-4 text-[#F3F0E8] shadow-[0_10px_28px_rgba(0,0,0,.24)]";
const mutedTextClass = "text-[#C5C9C8]";

export default async function CommunityHomePage() {
  const { viewer, posts, hasMore, nextCursor } = await getSocialFeedPosts();
  const feedRefreshKey = `${posts.length}:${posts[0]?.id ?? "empty"}`;

  return (
    <CommunityShell
      profileHref={
        viewer.username
          ? `/profile/${encodeURIComponent(viewer.username)}`
          : null
      }
      profileImage={viewer.imageUrl}
      createPostContent={
        <SocialPostComposer
          canParticipate={viewer.canParticipate}
          isAuthenticated={viewer.isAuthenticated}
          participationMessage={viewer.participationMessage}
        />
      }
    >
      <main className="min-h-screen w-full bg-[#000000] px-3 pt-3 pb-28 text-[#F4F1E8] sm:px-4 sm:pt-4 sm:pb-28 lg:h-[calc(100dvh-68px)] lg:min-h-0 lg:overflow-hidden lg:px-5 lg:py-5">
        <div className="mx-auto grid w-full max-w-[1440px] grid-cols-1 items-start gap-4 lg:h-full lg:min-h-0 lg:grid-rows-[minmax(0,1fr)] lg:grid-cols-[minmax(180px,210px)_minmax(0,640px)_minmax(200px,250px)] xl:gap-6 2xl:gap-7">
          {/* LEFT CLASSROOM NAVIGATION — retained on desktop */}
         <aside className="hidden min-w-0 lg:block">
            <div className="sticky top-5 space-y-5">
              {/* 1. Your learning space — Canary Sticky Note */}
              <section
                className="relative px-5 pb-5 pt-6 text-[#231F1A] drop-shadow-[0_14px_24px_rgba(0,0,0,0.45)] transition-all duration-200 hover:-translate-y-0.5 hover:rotate-0"
                style={{
                  clipPath: LEFT_STICKY_NOTE_A,
                  backgroundColor: "#FBF0D2",
                }}
              >
                {/* Washi tape strip */}
                <span
                  className="pointer-events-none mx-auto -mt-3 mb-2.5 block h-3 w-16 rotate-2 rounded-[2px] bg-[#6ED5C4]/55"
                  aria-hidden="true"
                />

                <div className="mb-3.5 flex items-center gap-3 border-b border-dashed border-[#231F1A]/15 pb-3">
                  <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-[#147D72]/25 bg-[#147D72]/15 text-[#11665D]">
                    <BookOpen className="h-5 w-5" />
                  </div>
                  <div>
                    <p className="text-sm font-extrabold tracking-tight text-[#231F1A]">
                      Your learning space
                    </p>
                    <p className="text-xs font-medium text-[#231F1A]/65">
                      Learn. Share. Connect.
                    </p>
                  </div>
                </div>

                <nav aria-label="Community navigation" className="space-y-1">
                  {primaryLinks.map(({ href, label, icon: Icon, active }) => (
                    <Link
                      key={href}
                      href={href}
                      aria-current={active ? "page" : undefined}
                      className={`flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm transition ${
                        active
                          ? "border border-[#147D72]/30 bg-[#147D72]/15 font-extrabold text-[#0F5E55] shadow-2xs"
                          : "font-semibold text-[#231F1A]/80 hover:bg-[#231F1A]/[0.06] hover:text-[#231F1A]"
                      }`}
                    >
                      <Icon
                        className={`h-[18px] w-[18px] shrink-0 ${
                          active ? "text-[#147D72]" : "text-[#231F1A]/70"
                        }`}
                      />
                      {label}
                    </Link>
                  ))}

                  <div className="my-2.5 border-t border-dashed border-[#231F1A]/15" />

                  <Link
                    href="/dashboard"
                    className="flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-semibold text-[#231F1A]/80 transition hover:bg-[#231F1A]/[0.06] hover:text-[#231F1A]"
                  >
                    <GraduationCap className="h-[18px] w-[18px] shrink-0 text-[#147D72]" />
                    Dashboard
                  </Link>
                </nav>
              </section>

              {/* 2. A little inspiration — Mint Sticky Note */}
              <section
                className="relative rotate-[0.6deg] px-5 pb-5 pt-6 text-[#182421] drop-shadow-[0_14px_24px_rgba(0,0,0,0.45)] transition-all duration-200 hover:-translate-y-0.5 hover:rotate-0"
                style={{
                  clipPath: LEFT_STICKY_NOTE_B,
                  backgroundColor: "#E4F7F2",
                  backgroundImage:
                    "linear-gradient(to bottom, rgba(110, 213, 196, 0.32) 0%, rgba(255, 255, 255, 0.45) 16%, rgba(228, 247, 242, 0.96) 100%)",
                }}
              >
                {/* Washi tape strip */}
                <span
                  className="pointer-events-none mx-auto -mt-3 mb-2.5 block h-3 w-14 -rotate-2 rounded-[2px] bg-[#FDE047]/65"
                  aria-hidden="true"
                />

                <div className="flex items-center gap-2 text-[#11665D]">
                  <Lightbulb className="h-5 w-5" />
                  <span className="text-xs font-extrabold uppercase tracking-[0.14em]">
                    A little inspiration
                  </span>
                </div>

                <h2 className="mt-2.5 text-lg font-extrabold tracking-tight text-[#182421]">
                  Keep curiosity moving.
                </h2>

                <p className="mt-1.5 text-xs leading-5 text-[#182421]/75">
                  Ask a question, share what you know or learn something new with the
                  Justdy community.
                </p>

                <Link
                  href="/explore"
                  className="mt-4 inline-flex items-center gap-2 rounded-lg border border-[#0F5E55]/20 bg-[#147D72] px-3.5 py-2 text-xs font-extrabold text-white shadow-[2px_2px_0_rgba(24,36,33,0.25)] transition hover:bg-[#198C80]"
                >
                  Explore Justdy <ArrowRight className="h-4 w-4" />
                </Link>
              </section>
            </div>
          </aside>

          {/* CENTRAL FEED — one vertical column on desktop and mobile */}
          <section
            data-feed-scroll-root
            className="relative mx-auto min-w-0 w-full max-w-[640px] space-y-3 lg:mx-0 lg:h-full lg:max-w-none lg:min-h-0 lg:overflow-y-auto lg:overscroll-contain lg:px-1 lg:pr-2"
            style={{ scrollbarWidth: "none", msOverflowStyle: "none" }}
          >
           
            <SocialStoriesBar
              canParticipate={viewer.canParticipate}
              isAuthenticated={viewer.isAuthenticated}
              participationMessage={viewer.participationMessage}
              currentUserImage={viewer.imageUrl}
              currentUserName={viewer.name}
            />

            <CommunityFeedRefreshBoundary refreshKey={feedRefreshKey}>
              <CommunityFeedAutoRefresh latestPostId={posts[0]?.id ?? null} />
              <CommunityInfiniteFeed
                key={feedRefreshKey}
                initialPosts={posts}
                viewer={viewer}
                initialHasMore={hasMore}
                initialNextCursor={nextCursor}
              />
            </CommunityFeedRefreshBoundary>
          </section>

          {/* RIGHT DISCOVERY SIDEBAR — retained on desktop */}
         <aside className="hidden min-w-0 lg:block">
            <div className="sticky top-5 space-y-5">
              {/* 1. Discover on Justdy — Canary Sticky Note */}
              <section
                className="relative rotate-[0.6deg] px-5 pb-5 pt-6 text-[#231F1A] drop-shadow-[0_14px_24px_rgba(0,0,0,0.45)] transition-all duration-200 hover:-translate-y-0.5 hover:rotate-0"
                style={{
                  clipPath: STICKY_NOTE_A,
                  backgroundColor: "#FBF0D2",
                }}
              >
                {/* Washi tape strip */}
                <span
                  className="pointer-events-none mx-auto -mt-3 mb-2 block h-3 w-16 -rotate-2 rounded-[2px] bg-[#6ED5C4]/55"
                  aria-hidden="true"
                />

                <div className="mb-3 flex items-center justify-between border-b border-dashed border-[#231F1A]/15 pb-2.5">
                  <h2 className="text-sm font-extrabold tracking-tight text-[#231F1A]">
                    Discover on Justdy
                  </h2>
                  <Compass className="h-4 w-4 text-[#147D72]" />
                </div>

                <div className="space-y-1">
                  {discoveryLinks.map(({ href, title, description, icon: Icon }) => (
                    <Link
                      key={title}
                      href={href}
                      className="group flex items-start gap-3 rounded-lg p-2 transition hover:bg-[#231F1A]/[0.06]"
                    >
                      <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-[#147D72]/25 bg-[#147D72]/12 text-[#11665D] transition group-hover:bg-[#147D72]/20">
                        <Icon className="h-[18px] w-[18px]" />
                      </span>
                      <span className="min-w-0">
                        <span className="block text-sm font-bold text-[#231F1A] group-hover:text-[#11665D]">
                          {title}
                        </span>
                        <span className="mt-0.5 block text-xs leading-5 text-[#231F1A]/70">
                          {description}
                        </span>
                      </span>
                    </Link>
                  ))}
                </div>
              </section>

              {/* 2. Learn by participating — Mint Sticky Note */}
              <section
                className="relative px-5 pb-5 pt-6 text-[#182421] drop-shadow-[0_14px_24px_rgba(0,0,0,0.45)] transition-all duration-200 hover:-translate-y-0.5 hover:rotate-0"
                style={{
                  clipPath: STICKY_NOTE_B,
                  backgroundColor: "#E4F7F2",
                }}
              >
                {/* Washi tape strip */}
                <span
                  className="pointer-events-none mx-auto -mt-3 mb-2 block h-3 w-14 rotate-2 rounded-[2px] bg-[#FDE047]/65"
                  aria-hidden="true"
                />

                <div className="flex items-center gap-2">
                  <Zap className="h-5 w-5 text-[#147D72]" />
                  <h2 className="text-sm font-extrabold tracking-tight text-[#182421]">
                    Learn by participating
                  </h2>
                </div>

                <p className="mt-2 text-xs leading-5 text-[#182421]/75">
                  Help someone solve a problem, explain an idea or share a useful lesson.
                </p>

                <Link
                  href="/explore"
                  className="mt-4 inline-flex items-center gap-2 rounded-lg border border-[#0F5E55]/20 bg-[#147D72] px-3.5 py-2 text-xs font-extrabold text-white shadow-[2px_2px_0_rgba(24,36,33,0.25)] transition hover:bg-[#198C80]"
                >
                  Find a conversation <ArrowRight className="h-4 w-4" />
                </Link>
              </section>

              {/* 3. A community that helps — Warm Apricot Sticky Note */}
              <section
                className="relative px-5 pb-5 pt-6 text-[#2A2016] drop-shadow-[0_14px_24px_rgba(0,0,0,0.45)] transition-all duration-200 hover:-translate-y-0.5 hover:rotate-0"
                style={{
                  clipPath: STICKY_NOTE_C,
                  backgroundColor: "#FDE8CF",
                }}
              >
                {/* Washi tape strip */}
                <span
                  className="pointer-events-none mx-auto -mt-3 mb-2 block h-3 w-16 -rotate-1 rounded-[2px] bg-[#6ED5C4]/50"
                  aria-hidden="true"
                />

                <div className="flex items-center gap-2">
                  <MessageCircle className="h-5 w-5 text-[#B45309]" />
                  <h2 className="text-sm font-extrabold tracking-tight text-[#2A2016]">
                    A community that helps
                  </h2>
                </div>

                <p className="mt-2 text-xs leading-5 text-[#2A2016]/75">
                  Every explanation can help another learner understand something new.
                </p>
              </section>
            </div>
          </aside>
        </div>
      </main>
    </CommunityShell>
  );
}
