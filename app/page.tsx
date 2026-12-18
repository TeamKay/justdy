import Link from "next/link";
import {
  ArrowRight,
  BookOpen,
  Bookmark,
  Compass,
  GraduationCap,
  Home,
  Lightbulb,
  Video,
} from "lucide-react";

import CommunityInfiniteFeed from "@/app/_components/community/CommunityInfiniteFeed";
import CommunityShell from "@/app/_components/community/CommunityShell";
import SocialPostComposer from "@/app/_components/community/SocialPostComposer";
import CommunityFeedRefreshBoundary from "@/app/_components/community/CommunityFeedRefreshBoundary";
import CommunityFeedAutoRefresh from "@/app/_components/community/CommunityFeedAutoRefresh";
import Image from "next/image";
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

// Release 62: consistent black canvas, charcoal navigation panels, and blue accents.
const panelClass =
  "rounded-2xl border border-[#292929] bg-[#141414] p-4 text-[#E8EEF6] shadow-[0_8px_24px_rgba(0,0,0,0.28)]";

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
      <main className="min-h-screen w-full bg-black px-3 pt-3 pb-28 text-[#E8EEF6] sm:px-4 sm:pt-4 sm:pb-28 lg:h-[calc(100dvh-68px)] lg:min-h-0 lg:overflow-hidden lg:px-5 lg:py-5">
        <h1 className="sr-only">Justdy Learning Community</h1>

        <div className="mx-auto grid w-full max-w-6xl grid-cols-1 items-start gap-4 lg:h-full lg:min-h-0 lg:grid-rows-[minmax(0,1fr)] lg:grid-cols-[220px_minmax(0,1fr)] lg:gap-6 xl:grid-cols-[240px_minmax(0,1fr)] xl:gap-8 lg:px-8 xl:px-6">
          {/* COMPACT LEFT NAVIGATION — TikTok-inspired desktop layout */}
          <aside aria-label="Learning navigation" className="hidden min-w-0 lg:block">
            <div className="sticky top-5 space-y-5">
            <section className={`${panelClass} overflow-hidden !p-0`}>
              <div className="overflow-hidden rounded-lg">
                <div className="relative h-40 w-full overflow-hidden">
                    <Image
                      src="/images/justdy-sidebar-banner.png"
                      alt="Justdy Learning Space"
                      fill
                      priority
                      className="object-cover"
                      sizes="(min-width: 1024px) 280px, 100vw"
                    />
                  </div>
                </div>
                
              <div className="p-2">
                  <nav aria-label="Community navigation" className="space-y-1">
                  {primaryLinks.map(({ href, label, icon: Icon, active }) => (
                    <Link
                      key={href}
                      href={href}
                      aria-current={active ? "page" : undefined}
                      className={`flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm transition ${
                        active
                          ? "border border-[#3987FF]/30 bg-[#3987FF]/10 font-extrabold text-[#7DB2FF]"
                          : "font-semibold text-[#F1F5F9]/80 hover:bg-white/[0.05] hover:text-[#F1F5F9]"
                      }`}
                    >
                      <Icon
                        className={`h-[18px] w-[18px] shrink-0 ${
                          active ? "text-[#7DB2FF]" : "text-[#F1F5F9]/70"
                        }`}
                        aria-hidden="true"
                      />
                      {label}
                    </Link>
                  ))}

                  <div className="my-2.5 border-t border-[#292929]" />

                  <Link
                    href="/dashboard"
                    className="flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-semibold text-[#F1F5F9]/80 transition hover:bg-white/[0.05] hover:text-[#F1F5F9]"
                  >
                    <GraduationCap className="h-[18px] w-[18px] shrink-0 text-[#7DB2FF]" aria-hidden="true" />
                    Dashboard
                  </Link>
                </nav>
              </div>

              
              </section>

              <section className={panelClass}>
                <div className="flex items-center gap-2 text-[#7DB2FF]">
                  <Lightbulb className="h-5 w-5" aria-hidden="true" />
                  <span className="text-xs font-extrabold uppercase tracking-[0.14em]">
                    A little inspiration
                  </span>
                </div>
                <h2 className="mt-2.5 text-lg font-extrabold tracking-tight text-[#F1F5F9]">
                  Keep curiosity moving.
                </h2>
                <p className="mt-1.5 text-xs leading-5 text-[#F1F5F9]/75">
                  Ask a question, share what you know or learn something new with the
                  Justdy community.
                </p>
                <Link
                  href="/explore"
                  className="mt-4 inline-flex items-center gap-2 rounded-lg border border-[#3987FF]/30 bg-[#2563EB] px-3.5 py-2 text-xs font-extrabold text-white transition hover:bg-[#1D4ED8]"
                >
                  Explore Justdy <ArrowRight className="h-4 w-4" aria-hidden="true" />
                </Link>
              </section>
            </div>
          </aside>

          {/* WIDE MAIN FEED — mobile full-width; desktop independently scrollable */}
          <section
            aria-label="Community feed"
            data-feed-scroll-root
            className="relative mx-auto min-w-0 w-full space-y-3 lg:mx-0 lg:h-full lg:min-h-0 lg:overflow-y-auto lg:overscroll-contain lg:px-1 lg:pr-2"
            style={{ scrollbarWidth: "none", msOverflowStyle: "none" }}
          >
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

        </div>
      </main>
    </CommunityShell>
  );
}
