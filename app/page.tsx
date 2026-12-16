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
import CommunityQuickComposer from "@/app/_components/community/CommunityQuickComposer";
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
      <main className="min-h-screen w-full bg-transparent px-3 pt-3 pb-28 text-[#F4F1E8] sm:px-4 sm:pt-4 sm:pb-28 lg:h-[calc(100dvh-68px)] lg:min-h-0 lg:overflow-hidden lg:px-5 lg:py-5">
        <div className="mx-auto grid w-full max-w-[1440px] grid-cols-1 items-start gap-4 lg:h-full lg:min-h-0 lg:grid-rows-[minmax(0,1fr)] lg:grid-cols-[minmax(190px,220px)_minmax(0,680px)_minmax(220px,260px)] xl:gap-6">
          {/* LEFT CLASSROOM NAVIGATION — retained on desktop */}
          <aside className="hidden min-w-0 lg:block">
            <div className="sticky top-5 space-y-4">
              <section className={panelClass}>
                <div className="mb-4 flex items-center gap-3">
                  <div className="flex h-10 w-10 items-center justify-center rounded-xl border border-[#6EC9B9]/25 bg-[#147D72]/20 text-[#A8E7DC]">
                    <BookOpen className="h-5 w-5" />
                  </div>
                  <div>
                    <p className="text-sm font-extrabold text-[#F6F1E6]">Your learning space</p>
                    <p className={`text-xs ${mutedTextClass}`}>Learn. Share. Connect.</p>
                  </div>
                </div>

                <nav aria-label="Community navigation" className="space-y-1">
                  {primaryLinks.map(({ href, label, icon: Icon, active }) => (
                    <Link
                      key={href}
                      href={href}
                      aria-current={active ? "page" : undefined}
                      className={`flex items-center gap-3 rounded-xl px-3 py-3 text-sm transition ${
                        active
                          ? "border border-[#5DC4B3]/30 bg-[#147D72]/30 font-bold text-[#B8F0E5] shadow-inner"
                          : "font-semibold text-[#E1E4E1] hover:bg-white/10 hover:text-white"
                      }`}
                    >
                      <Icon className="h-[18px] w-[18px] shrink-0" />
                      {label}
                    </Link>
                  ))}

                  <div className="my-3 border-t border-white/10" />
                  <Link
                    href="/dashboard"
                    className="flex items-center gap-3 rounded-xl px-3 py-3 text-sm font-semibold text-[#E1E4E1] transition hover:bg-white/10 hover:text-white"
                  >
                    <GraduationCap className="h-[18px] w-[18px]" />
                    Dashboard
                  </Link>
                </nav>
              </section>

              <section className="rounded-2xl border border-[#4EAA9B]/30 bg-gradient-to-br from-[#123C3A] to-[#10272D] p-4 text-white shadow-[0_10px_28px_rgba(0,0,0,.24)]">
                <div className="flex items-center gap-2 text-[#A8E7DC]">
                  <Lightbulb className="h-5 w-5" />
                  <span className="text-xs font-bold uppercase tracking-[0.14em]">A little inspiration</span>
                </div>
                <h2 className="mt-3 text-lg font-extrabold">Keep curiosity moving.</h2>
                <p className="mt-2 text-xs leading-5 text-white/80">
                  Ask a question, share what you know or learn something new with the Justdy community.
                </p>
                <Link href="/explore" className="mt-4 inline-flex items-center gap-2 text-sm font-bold text-[#A8E7DC] hover:text-white">
                  Explore Justdy <ArrowRight className="h-4 w-4" />
                </Link>
              </section>
            </div>
          </aside>

          {/* CENTRAL FEED — one vertical column on desktop and mobile */}
          <section
            data-feed-scroll-root
            className="relative mx-auto min-w-0 w-full max-w-[760px] space-y-4 lg:mx-0 lg:h-full lg:max-w-none lg:min-h-0 lg:overflow-y-auto lg:overscroll-contain lg:px-1 lg:pr-2"
            style={{ scrollbarWidth: "none", msOverflowStyle: "none" }}
          >
            <CommunityQuickComposer profileImage={viewer.imageUrl} profileName={viewer.name} />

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
            <div className="sticky top-5 space-y-4">
              <section className={panelClass}>
                <div className="mb-3 flex items-center justify-between">
                  <h2 className="text-sm font-extrabold text-[#F6F1E6]">Discover on Justdy</h2>
                  <Compass className="h-4 w-4 text-[#8BD8CA]" />
                </div>
                <div className="space-y-1">
                  {discoveryLinks.map(({ href, title, description, icon: Icon }) => (
                    <Link key={title} href={href} className="group flex items-start gap-3 rounded-lg p-2.5 transition hover:bg-white/10">
                      <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-[#6EC9B9]/20 bg-[#147D72]/20 text-[#A8E7DC]">
                        <Icon className="h-[18px] w-[18px]" />
                      </span>
                      <span className="min-w-0">
                        <span className="block text-sm font-bold text-[#F3F0E8] group-hover:text-[#A8E7DC]">{title}</span>
                        <span className={`mt-0.5 block text-xs leading-5 ${mutedTextClass}`}>{description}</span>
                      </span>
                    </Link>
                  ))}
                </div>
              </section>

              <section className={panelClass}>
                <div className="flex items-center gap-2">
                  <Zap className="h-5 w-5 text-[#8BD8CA]" />
                  <h2 className="text-sm font-extrabold text-[#F6F1E6]">Learn by participating</h2>
                </div>
                <p className={`mt-2 text-xs leading-5 ${mutedTextClass}`}>
                  Help someone solve a problem, explain an idea or share a useful lesson.
                </p>
                <Link href="/explore" className="mt-4 inline-flex items-center gap-2 rounded-lg bg-[#147D72] px-3 py-2 text-xs font-extrabold text-white transition hover:bg-[#198C80]">
                  Find a conversation <ArrowRight className="h-4 w-4" />
                </Link>
              </section>

              <section className={panelClass}>
                <div className="flex items-center gap-2">
                  <MessageCircle className="h-5 w-5 text-[#8BD8CA]" />
                  <h2 className="text-sm font-extrabold text-[#F6F1E6]">A community that helps</h2>
                </div>
                <p className={`mt-2 text-xs leading-5 ${mutedTextClass}`}>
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
