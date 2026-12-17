
"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import Image from "next/image";
import {
  Eye,
  Globe,
  Lock,
  MessageCircle,
  Users,
} from "lucide-react";

import SocialReportButton from "@/app/_components/community/SocialReportButton";
import SocialPostReactions from "@/app/_components/community/SocialPostReactions";
import SocialPostComments from "@/app/_components/community/SocialPostComments";
import SocialPostBookmark from "@/app/_components/community/SocialPostBookmark";
import SocialPostShare from "@/app/_components/community/SocialPostShare";
import SocialPostDeleteButton from "@/app/_components/community/SocialPostDeleteButton";
import SocialPostVideoPlayer from "@/app/_components/community/SocialPostVideoPlayer";
import SocialQuestionThread from "@/app/_components/community/SocialQuestionThread";
import SocialChallengeParticipation from "@/app/_components/community/SocialChallengeParticipation";

import { getSocialPostText } from "@/lib/social/rich-text";
import type {
  SocialFeedPost,
  SocialFeedViewer,
} from "@/lib/social/feed";

type Props = {
  initialPosts: SocialFeedPost[];
  viewer: SocialFeedViewer;
  initialHasMore: boolean;
  initialNextCursor: string | null;
};

type FeedPageResponse = {
  posts: SocialFeedPost[];
  hasMore: boolean;
  nextCursor: string | null;
};

function formatPostDate(date: Date | string) {
  return new Intl.DateTimeFormat("en", {
    dateStyle: "medium",
    timeStyle: "short",
  }).format(new Date(date));
}

function formatRelativeTime(date: Date | string) {
  const seconds = Math.floor(
    (Date.now() - new Date(date).getTime()) / 1000,
  );

  if (seconds < 60) return "Just now";

  if (seconds < 3600) {
    const minutes = Math.floor(seconds / 60);
    return `${minutes} minute${minutes === 1 ? "" : "s"} ago`;
  }

  if (seconds < 86400) {
    const hours = Math.floor(seconds / 3600);
    return `${hours} hour${hours === 1 ? "" : "s"} ago`;
  }

  if (seconds < 604800) {
    const days = Math.floor(seconds / 86400);
    return `${days} day${days === 1 ? "" : "s"} ago`;
  }

  if (seconds < 2592000) {
    const weeks = Math.floor(seconds / 604800);
    return `${weeks} week${weeks === 1 ? "" : "s"} ago`;
  }

  if (seconds < 31536000) {
    const months = Math.floor(seconds / 2592000);
    return `${months} month${months === 1 ? "" : "s"} ago`;
  }

  const years = Math.floor(seconds / 31536000);
  return `${years} year${years === 1 ? "" : "s"} ago`;
}

function getInitials(name: string) {
  return (
    name
      .trim()
      .split(/\s+/)
      .slice(0, 2)
      .map((part) => part[0]?.toUpperCase() ?? "")
      .join("") || "J"
  );
}

const classroomNotes = [
  { paper: "#F8E7A1", ink: "#292719", muted: "#625A3C", accent: "#8A6417" },
  { paper: "#CDEBDD", ink: "#17352C", muted: "#426457", accent: "#176B55" },
  { paper: "#D7EAF7", ink: "#1C3446", muted: "#4B6476", accent: "#285F85" },
  { paper: "#F5D9D5", ink: "#482B2A", muted: "#76504D", accent: "#9A4E48" },
];

export default function CommunityInfiniteFeed({
  initialPosts,
  viewer,
  initialHasMore,
  initialNextCursor,
}: Props) {
  const [posts, setPosts] = useState<SocialFeedPost[]>(initialPosts);
  const [openPanels, setOpenPanels] = useState<
    Record<string, "comments" | "question" | null>
  >({});
  const [hasMore, setHasMore] = useState(initialHasMore);
  const [nextCursor, setNextCursor] = useState<string | null>(
    initialNextCursor,
  );
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [previousInitialPosts, setPreviousInitialPosts] =
    useState(initialPosts);

  const sentinelRef = useRef<HTMLDivElement | null>(null);
  const loadingRef = useRef(false);

  // Adjust local feed state during render when Next.js supplies refreshed
  // server data. This avoids a synchronous setState call inside an effect.
  if (initialPosts !== previousInitialPosts) {
    setPreviousInitialPosts(initialPosts);
    setPosts(initialPosts);
    setHasMore(initialHasMore);
    setNextCursor(initialNextCursor);
    setError(null);
  }

  const loadMore = useCallback(async () => {
    if (!hasMore || !nextCursor || loadingRef.current) return;

    loadingRef.current = true;
    setLoading(true);
    setError(null);

    try {
      const response = await fetch(
        `/api/social/feed?cursor=${encodeURIComponent(nextCursor)}`,
        {
          method: "GET",
          cache: "no-store",
          headers: {
            Accept: "application/json",
          },
        },
      );

      if (!response.ok) {
        throw new Error(
          "We couldn't load more posts. Please try again.",
        );
      }

      const data = (await response.json()) as FeedPageResponse;

      setPosts((current) => {
        const existing = new Set(current.map((post) => post.id));

        return [
          ...current,
          ...data.posts.filter((post) => !existing.has(post.id)),
        ];
      });

      setHasMore(data.hasMore);
      setNextCursor(data.nextCursor);
    } catch (loadError) {
      setError(
        loadError instanceof Error
          ? loadError.message
          : "Unable to load more posts.",
      );
    } finally {
      loadingRef.current = false;
      setLoading(false);
    }
  }, [hasMore, nextCursor]);


  // The homepage column marked data-feed-scroll-root owns desktop scrolling.
  // The feed itself must remain content-sized to avoid nested scroll areas.
  // On mobile, the document viewport remains the scroll root.
  useEffect(() => {
    const sentinel = sentinelRef.current;
    if (!sentinel || !hasMore) return;

    const desktopQuery = window.matchMedia("(min-width: 1024px)");
    const desktopScrollRoot = document.querySelector<HTMLElement>(
      "[data-feed-scroll-root]",
    );

    let observer: IntersectionObserver | null = null;

    function observeSentinel() {
      observer?.disconnect();

      observer = new IntersectionObserver(
        (entries) => {
          if (entries.some((entry) => entry.isIntersecting)) {
            void loadMore();
          }
        },
        {
          root: desktopQuery.matches ? desktopScrollRoot : null,
          rootMargin: "700px 0px",
          threshold: 0,
        },
      );

     const currentSentinel = sentinelRef.current;

if (currentSentinel) {
  observer.observe(currentSentinel);
}
    }

    observeSentinel();

    desktopQuery.addEventListener("change", observeSentinel);

    return () => {
      observer?.disconnect();
      desktopQuery.removeEventListener("change", observeSentinel);
    };
  }, [hasMore, loadMore, posts.length]);

  return (
    <section className="min-w-0 space-y-5">
      {posts.length === 0 ? (
        <section className="rounded-lg border border-white/15 bg-[#111923]/85 px-6 py-12 text-center text-[#F1F0EC] shadow-[0_12px_35px_rgba(0,0,0,0.28)] backdrop-blur-md">
          <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-full border border-[#8AD7C5]/25 bg-[#147D72]/15">
            <MessageCircle className="h-7 w-7 text-[#8AD7C5]" />
          </div>

          <h3 className="mt-4 text-lg font-bold text-[#F1F0EC]">
            Be part of the first conversations
          </h3>

          <p className="mx-auto mt-2 max-w-sm text-sm leading-6 text-[#C4C7CC]">
            There are no public posts to display yet. Start a conversation
            and help the community grow.
          </p>
        </section>
      ) : (
        <div className="mt-3 grid grid-cols-1 items-start gap-4 sm:mt-5 sm:gap-5">
          {posts.map((post, postIndex) => {
            const note = classroomNotes[postIndex % classroomNotes.length];
            const activePanel = openPanels[post.id] ?? null;

            const authorName =
              post.author.displayName ||
              post.author.name ||
              "Justdy member";

            const postText = getSocialPostText(post.content);
            const hasText = Boolean(postText.trim());
            const hasMedia = post.media.length > 0;

            const textContent = hasText ? (
              <div
                className="whitespace-pre-wrap break-words text-[18px] font-semibold leading-[1.48] tracking-[-0.02em] sm:text-[21px] sm:leading-[1.42]"
                style={{
                  color: note.ink,
                  fontFamily: "'Comic Sans MS', 'Segoe Print', 'Bradley Hand', cursive",
                }}
              >
                {postText}
              </div>
            ) : null;

            const mediaContent = hasMedia ? (
              <div className="flex w-full min-w-0 flex-col gap-3 sm:gap-4">
                {post.media.map((media) => (
                  <div
                    key={media.id}
                    className={`flex w-full min-w-0 items-center justify-center overflow-hidden rounded-lg border border-black/15 shadow-[0_3px_10px_rgba(45,38,22,0.10)] ${
                      media.type === "VIDEO"
                        ? "bg-[#17232B]"
                        : "bg-[#26343A]/10"
                    }`}
                  >
                    {media.type === "VIDEO" ? (
                      <SocialPostVideoPlayer
                        key={media.id}
                        postId={post.id}
                        src={media.url}
                        preload="metadata"
                        className="mx-auto block h-auto max-h-140 w-full max-w-full object-contain"
                      />
                    ) : media.type === "IMAGE" ? (
                      <Image
                        src={media.url}
                        alt={media.fileName || "Community post image"}
                        width={1200}
                        height={900}
                        unoptimized
                        sizes="(max-width: 768px) 100vw, 720px"
                        className="mx-auto block h-auto max-h-140 w-full max-w-full object-contain"
                      />
                    ) : (
                      <a
                        href={media.url}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="flex w-full items-center justify-between gap-3 p-4 text-sm font-semibold text-[#8AD7C5] transition hover:bg-white/5"
                      >
                        <span className="min-w-0 break-all">
                          {media.fileName || "Open attachment"}
                        </span>

                        <span className="shrink-0 rounded-full bg-[#17443E]/70 px-3 py-1.5 text-xs text-[#B8F0E2]">
                          Open file
                        </span>
                      </a>
                    )}
                  </div>
                ))}
              </div>
            ) : null;

            return (
              <article
                key={post.id}
                className="group relative isolate overflow-visible border-0 shadow-none transition-all duration-300 hover:z-10"
                style={{
                  color: "#28271F",
                  filter: "drop-shadow(0 12px 13px rgba(0,0,0,0.30))",
                }}
              >
                <div
                  aria-hidden="true"
                  className="pointer-events-none absolute inset-0 z-0"
                  style={{
                    backgroundColor: note.paper,
                    backgroundImage:
                      "linear-gradient(145deg, rgba(255,255,255,0.30), transparent 46%), radial-gradient(ellipse at 18% 10%, rgba(255,255,255,0.18), transparent 42%), repeating-linear-gradient(0deg, transparent, transparent 32px, rgba(65,55,35,0.045) 33px), repeating-linear-gradient(92deg, rgba(120,96,45,0.009) 0px, rgba(120,96,45,0.009) 1px, transparent 1px, transparent 6px)",
                    clipPath: "polygon(1.2% 2.2%, 5% 1.1%, 13% 1.5%, 22% 0.8%, 31% 1.3%, 42% 0.7%, 53% 1.2%, 64% 0.8%, 75% 1.3%, 86% 0.8%, 95% 1.5%, 98.8% 3.2%, 99.4% 12%, 98.9% 23%, 99.5% 35%, 98.9% 48%, 99.4% 61%, 98.8% 74%, 99.3% 87%, 98.4% 96.8%, 94% 98.6%, 84% 98%, 73% 98.8%, 62% 98.2%, 50% 99%, 38% 98.3%, 26% 98.9%, 15% 98.2%, 5% 99%, 1.3% 96.5%, 0.8% 86%, 1.3% 74%, 0.7% 62%, 1.2% 50%, 0.7% 38%, 1.3% 26%, 0.8% 14%)",
                    boxShadow: "inset 0 0 0 1px rgba(105,83,42,0.25), inset 0 1px 0 rgba(255,255,255,0.34), inset 0 -1px 0 rgba(85,67,35,0.08)",
                  }}
                />
                <div
                  aria-hidden="true"
                  className="pointer-events-none absolute inset-x-0 bottom-0 z-[1] h-px bg-black/10"
                />
                <div className="relative z-10 p-4 pt-4 sm:px-6 sm:pb-5 sm:pt-5">
                  <div className="flex items-center justify-between gap-3">
                    <div className="flex min-w-0 items-center gap-3">
                      {post.author.username ? (
                        <Link
                          href={`/profile/${encodeURIComponent(post.author.username)}`}
                          aria-label={`View ${authorName}'s profile`}
                          className="relative flex h-11 w-11 shrink-0 items-center justify-center overflow-hidden rounded-full border border-black/20 bg-white/35 text-sm font-extrabold shadow-[0_2px_5px_rgba(40,32,15,0.16)] ring-2 ring-white/35 sm:h-12 sm:w-12"
                          style={{ color: note.ink }}
                        >
                          {post.author.imageUrl ? (
                            <Image
                              src={post.author.imageUrl}
                              alt={authorName}
                              fill
                              unoptimized
                              sizes="44px"
                              className="object-cover"
                            />
                          ) : (
                            getInitials(authorName)
                          )}
                        </Link>
                      ) : (
                        <div
                          aria-hidden="true"
                          className="relative flex h-11 w-11 shrink-0 items-center justify-center overflow-hidden rounded-full border border-black/20 bg-white/35 text-sm font-extrabold shadow-[0_2px_5px_rgba(40,32,15,0.16)] ring-2 ring-white/35 sm:h-12 sm:w-12"
                          style={{ color: note.ink }}
                        >
                          {getInitials(authorName)}
                        </div>
                      )}

                      <div className="min-w-0">
                        {post.author.username ? (
                          <Link
                            href={`/profile/${encodeURIComponent(post.author.username)}`}
                            className="block truncate text-[15px] font-extrabold leading-tight tracking-[-0.01em] transition hover:underline sm:text-base"
                            style={{ color: note.ink }}
                          >
                            {authorName}
                          </Link>
                        ) : (
                          <p className="truncate text-[15px] font-extrabold leading-tight tracking-[-0.01em] sm:text-base"
                            style={{ color: note.ink }}>
                            {authorName}
                          </p>
                        )}

                        <div className="mt-1.5 flex min-h-5 flex-wrap items-center gap-x-2 gap-y-1 text-[11px] font-semibold leading-none sm:text-xs"
                          style={{ color: note.muted }}>
                          <time
                            dateTime={new Date(
                              post.publishedAt ?? post.createdAt,
                            ).toISOString()}
                            title={formatPostDate(
                              post.publishedAt ?? post.createdAt,
                            )}
                            className="shrink-0 whitespace-nowrap"
                          >
                            {formatRelativeTime(
                              post.publishedAt ?? post.createdAt,
                            )}
                          </time>

                          <span aria-hidden="true">·</span>

                          {post.visibility === "PUBLIC" && (
                            <span
                              className="inline-flex items-center gap-1 rounded-full border border-black/[0.07] bg-white/25 px-2.5 py-1 text-[11px] font-bold leading-none shadow-[0_1px_1px_rgba(55,45,25,0.05)] sm:text-xs"
                              style={{ color: note.accent }}
                              title="Public"
                              aria-label="Public"
                            >
                              <Globe aria-hidden="true" className="h-3 w-3" />
                              <span>Public</span>
                            </span>
                          )}

                          {post.visibility === "FOLLOWERS" && (
                            <span
                              className="inline-flex items-center gap-1 rounded-full border border-black/[0.07] bg-white/25 px-2.5 py-1 text-[11px] font-bold leading-none shadow-[0_1px_1px_rgba(55,45,25,0.05)] sm:text-xs"
                              style={{ color: note.accent }}
                              title="Followers"
                              aria-label="Followers"
                            >
                              <Users aria-hidden="true" className="h-3 w-3" />
                              <span>Followers</span>
                            </span>
                          )}

                          {post.visibility === "ONLY_ME" && (
                            <span
                              className="inline-flex items-center gap-1 rounded-full border border-black/[0.07] bg-white/25 px-2.5 py-1 text-[11px] font-bold leading-none shadow-[0_1px_1px_rgba(55,45,25,0.05)] sm:text-xs"
                              style={{ color: note.accent }}
                              title="Only me"
                              aria-label="Only me"
                            >
                              <Lock aria-hidden="true" className="h-3 w-3" />
                              <span>Only me</span>
                            </span>
                          )}

                        </div>
                      </div>
                    </div>

                    <div className="flex shrink-0 items-center gap-1">
                      <Link
                        href={`/post/${post.id}`}
                        aria-label="View post"
                        title="View post"
                        className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-black/55 transition-colors hover:bg-black/[0.07] hover:text-black focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-black/35"
                      >
                        <Eye className="size-4" />
                      </Link>

                      {viewer.isAuthenticated &&
                        viewer.id === post.author.id && (
                          <SocialPostDeleteButton
                            postId={post.id}
                            content={post.content}
                            visibility={post.visibility}
                            layout={post.layout}
                            media={post.media}
                          />
                        )}
                    </div>
                  </div>

                  {post.layout === "IMAGE_TOP" ? (
                    <div className="mt-4 space-y-4">
                      {mediaContent}
                      {textContent}
                    </div>
                  ) : post.layout === "IMAGE_LEFT" ? (
                    <div className="mt-4 grid min-w-0 grid-cols-1 items-start gap-3 md:grid-cols-2">
                      {mediaContent}
                      {textContent}
                    </div>
                  ) : post.layout === "TEXT_LEFT" ? (
                    <div className="mt-4 grid min-w-0 grid-cols-1 items-start gap-3 md:grid-cols-2">
                      {textContent}
                      {mediaContent}
                    </div>
                  ) : (
                    <div className="mt-4 space-y-3">
                      {textContent}
                      {mediaContent}
                    </div>
                  )}

                </div>

                <div
                  className="relative z-10 grid min-w-0 mb-5 grid-cols-[repeat(4,minmax(0,auto))_minmax(0,1fr)] grid-rows-[auto_auto] items-center gap-x-1.5 gap-y-0 border-t px-2.5 py-3 sm:gap-x-4 sm:px-6 sm:py-3.5"
                  style={{
                    borderColor: "rgba(75,65,40,0.24)",
                    color: "#292719",
                    background: "linear-gradient(180deg, rgba(255,255,255,0.12), rgba(255,255,255,0.035))",
                  }}
                >
                  <div className="col-start-1 row-start-1 flex min-w-0 items-center [&_button]:!text-[#292719] [&_button_svg]:!text-[#292719] [&_span]:!text-[#292719]">
                    <SocialPostReactions
                      postId={post.id}
                      reactionCount={post.reactionCount}
                      viewerReaction={post.viewerReaction}
                      isAuthenticated={viewer.isAuthenticated}
                      canParticipate={viewer.canParticipate}
                    />
                  </div>

                  <SocialPostComments
                    isOpen={activePanel === "comments"}
                    onOpenChange={(open) =>
                      setOpenPanels((current) => ({
                        ...current,
                        [post.id]: open ? "comments" : null,
                      }))
                    }
                    postId={post.id}
                    postAuthorId={post.author.id}
                    currentUserId={viewer.id}
                    commentCount={post.commentCount}
                    commentsEnabled={post.commentsEnabled}
                    isAuthenticated={viewer.isAuthenticated}
                    canParticipate={viewer.canParticipate}
                  />

                  <div className="col-start-3 row-start-1 flex items-center [&_button]:!text-[#292719] [&_button_svg]:!text-[#292719] [&_span]:!text-[#292719]">
                    <SocialPostShare
                      postId={post.id}
                      isAuthenticated={viewer.isAuthenticated}
                      canParticipate={viewer.canParticipate}
                      initialShareCount={post.shareCount}
                    />
                  </div>

                  <div className="col-start-4 row-start-1 flex items-center [&_button]:!text-[#292719] [&_button_svg]:!text-[#292719]">
                    <SocialPostBookmark
                      postId={post.id}
                      isBookmarked={post.isBookmarked}
                      isAuthenticated={viewer.isAuthenticated}
                      canParticipate={viewer.canParticipate}
                    />
                  </div>

                  <div className="col-start-5 row-start-1 ml-auto flex min-w-0 items-center gap-1 sm:gap-2 [&_button]:!text-[#292719] [&_button_svg]:!text-[#292719]">
                    {viewer.id !== post.author.id && (
                      <SocialReportButton
                        targetType="POST"
                        targetId={post.id}
                        isAuthenticated={viewer.isAuthenticated}
                        canParticipate={viewer.canParticipate}
                      />
                    )}

                  </div>

                  {post.postType === "CHALLENGE" && post.challenge && (
                    <SocialChallengeParticipation
                      challenge={post.challenge}
                      viewer={viewer}
                    />
                  )}

                  {post.postType === "QUESTION" && (
                    <SocialQuestionThread
                      isOpen={activePanel === "question"}
                      onOpenChange={(open) =>
                        setOpenPanels((current) => ({
                          ...current,
                          [post.id]: open ? "question" : null,
                        }))
                      }
                      postId={post.id}
                      isAuthenticated={viewer.isAuthenticated}
                      canParticipate={viewer.canParticipate}
                    />
                  )}
                </div>
              </article>
            );
          })}
        </div>
      )}

      {hasMore && (
        <div
          ref={sentinelRef}
          className="flex min-h-14 items-center justify-center py-4"
          aria-hidden="true"
        >
          {loading && (
            <span className="h-5 w-5 animate-spin rounded-full border-2 border-[#147D72]/25 border-t-[#147D72]" />
          )}
        </div>
      )}

      {error && (
        <div
          className="rounded-xl border border-red-300/20 bg-[#241719]/90 px-4 py-3 text-center text-sm text-red-200 shadow-lg"
          role="status"
        >
          {error}

          <button
            type="button"
            onClick={() => void loadMore()}
            disabled={loading}
            className="ml-2 font-bold text-[#B8F0E2] underline disabled:opacity-50"
          >
            Retry
          </button>
        </div>
      )}

      {!hasMore && posts.length > 0 && (
        <p className="py-5 text-center text-xs text-[#AEB8C2]">
          You’re all caught up.
        </p>
      )}
    </section>
  );
}
