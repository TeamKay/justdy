
"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { Eye, MessageCircle, Search, X, RefreshCw, GraduationCap, BookOpen, Users, ArrowRight } from "lucide-react";
import { useCommunityFeedSearch } from "@/app/_components/community/CommunityShell";

import SocialReportButton from "@/app/_components/community/SocialReportButton";
import SocialPostReactions from "@/app/_components/community/SocialPostReactions";
import SocialPostComments from "@/app/_components/community/SocialPostComments";
import SocialPostBookmark from "@/app/_components/community/SocialPostBookmark";
import SocialPostShare from "@/app/_components/community/SocialPostShare";
import SocialPostDeleteButton from "@/app/_components/community/SocialPostDeleteButton";
import SocialPostContent from "@/app/_components/community/SocialPostContent";
import SocialPostCardShell from "@/app/_components/community/SocialPostCardShell";
import SocialPostAuthorHeader from "@/app/_components/community/SocialPostAuthorHeader";
import SocialPostActionBar from "@/app/_components/community/SocialPostActionBar";
import SocialQuestionThread from "@/app/_components/community/SocialQuestionThread";
import SocialChallengeParticipation from "@/app/_components/community/SocialChallengeParticipation";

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

function isFeedPageResponse(value: unknown): value is FeedPageResponse {
  if (!value || typeof value !== "object") {
    return false;
  }

  const data = value as Record<string, unknown>;

  return (
    Array.isArray(data.posts) &&
    typeof data.hasMore === "boolean" &&
    (typeof data.nextCursor === "string" || data.nextCursor === null)
  );
}

export default function CommunityInfiniteFeed({
  initialPosts,
  viewer,
  initialHasMore,
  initialNextCursor,
}: Props) {
  const [posts, setPosts] = useState<SocialFeedPost[]>(initialPosts);
  const [feedFilter, setFeedFilter] = useState<"ALL" | "POSTS" | "QUESTIONS" | "CHALLENGES">("ALL");
  const [feedSort, setFeedSort] = useState<"NEWEST" | "OLDEST">("NEWEST");
  const { feedSearch, setFeedSearch, feedSearchInputRef, setFeedSearchSuggestions } = useCommunityFeedSearch();
  const [feedDensity, setFeedDensity] = useState<"COMFORTABLE" | "COMPACT">("COMFORTABLE");
  const normalizedSearch = feedSearch.trim().toLocaleLowerCase();

  // Keep header autocomplete grounded in posts currently loaded in the feed.
  // Choosing a suggestion sets a query that the feed's existing filter applies.
  useEffect(() => {
    if (!normalizedSearch) {
      setFeedSearchSuggestions([]);
      return;
    }

    const suggestions = posts
      .filter((post) => {
        const authorName = post.author.displayName || post.author.name || "";
        const searchableText = [
          post.content,
          authorName,
          post.author.username,
          post.postType,
        ].filter(Boolean).join(" ").toLocaleLowerCase();
        return searchableText.includes(normalizedSearch);
      })
      .slice(0, 6)
      .map((post) => {
        const authorName = post.author.displayName || post.author.name || "Community member";
        const content = (post.content || post.postType || "Community post").replace(/\\s+/g, " ").trim();
        const title = content.length > 72 ? `${content.slice(0, 69)}…` : content;
        return {
          id: post.id,
          title: title || "Community post",
          subtitle: `By ${authorName}${post.author.username ? ` · @${post.author.username}` : ""}`,
          query: content.slice(0, 90),
        };
      });

    setFeedSearchSuggestions(suggestions);
  }, [posts, normalizedSearch, setFeedSearchSuggestions]);

  // Cmd/Ctrl+K gives keyboard users a quick way to jump to feed search.
  useEffect(() => {
    function handleFeedSearchShortcut(event: KeyboardEvent) {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "k") {
        event.preventDefault();
        feedSearchInputRef.current?.focus();
      }
    }

    window.addEventListener("keydown", handleFeedSearchShortcut);
    return () => window.removeEventListener("keydown", handleFeedSearchShortcut);
  }, []);

  // Filtering and sorting can be expensive as the feed grows. Memoize the
  // derived list so unrelated UI state changes (loading, open panels, errors)
  // don't repeat the full search/filter/sort pass.
  const filteredPosts = useMemo(() => {
    return posts
      .filter((post) => {
        if (feedFilter === "QUESTIONS" && post.postType !== "QUESTION") return false;
        if (feedFilter === "CHALLENGES" && post.postType !== "CHALLENGE") return false;
        if (feedFilter === "POSTS" && (post.postType === "QUESTION" || post.postType === "CHALLENGE")) return false;
        if (!normalizedSearch) return true;

        const authorName = post.author.displayName || post.author.name || "";
        const searchableText = [
          post.content,
          authorName,
          post.author.username,
          post.postType,
        ].filter(Boolean).join(" ").toLocaleLowerCase();

        return searchableText.includes(normalizedSearch);
      })
      .sort((a, b) => {
        const dateA = new Date(a.publishedAt ?? a.createdAt).getTime();
        const dateB = new Date(b.publishedAt ?? b.createdAt).getTime();
        return feedSort === "NEWEST" ? dateB - dateA : dateA - dateB;
      });
  }, [posts, feedFilter, normalizedSearch, feedSort]);

  const [openPanels, setOpenPanels] = useState<
    Record<string, "comments" | "question" | null>
  >({});

  const [hasMore, setHasMore] = useState(initialHasMore);
  const [nextCursor, setNextCursor] = useState<string | null>(
    initialNextCursor,
  );
  const [loading, setLoading] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [pendingNewPosts, setPendingNewPosts] = useState<SocialFeedPost[]>([]);
  const [error, setError] = useState<string | null>(null);

  const [previousInitialPosts, setPreviousInitialPosts] =
    useState(initialPosts);

  const sentinelRef = useRef<HTMLDivElement | null>(null);
  const loadingRef = useRef(false);
  const feedRequestRef = useRef(0);

  // Preserve the feed's scroll position when navigating to a post and back.
  // Supports the desktop feed's dedicated scroll container and mobile window scroll.
  useEffect(() => {
    const storageKey = `justdy-community-feed-scroll:${window.location.pathname}`;
    const scrollRoot = document.querySelector<HTMLElement>("[data-feed-scroll-root]");

    try {
      const saved = sessionStorage.getItem(storageKey);
      if (saved) {
        const position = JSON.parse(saved) as { windowY?: number; rootY?: number };
        requestAnimationFrame(() => {
          if (scrollRoot && typeof position.rootY === "number") {
            scrollRoot.scrollTop = position.rootY;
          }
          if (typeof position.windowY === "number") {
            window.scrollTo({ top: position.windowY, behavior: "auto" });
          }
        });
      }
    } catch {
      // Scroll restoration is an enhancement; feed browsing still works if storage is unavailable.
    }

    let saveFrame = 0;
    const savePosition = () => {
      if (saveFrame) return;
      saveFrame = window.requestAnimationFrame(() => {
        saveFrame = 0;
        try {
          sessionStorage.setItem(
            storageKey,
            JSON.stringify({ windowY: window.scrollY, rootY: scrollRoot?.scrollTop ?? 0 }),
          );
        } catch {
          // Ignore storage restrictions or quota errors.
        }
      });
    };

    const saveImmediately = () => {
      if (saveFrame) {
        window.cancelAnimationFrame(saveFrame);
        saveFrame = 0;
      }
      try {
        sessionStorage.setItem(
          storageKey,
          JSON.stringify({ windowY: window.scrollY, rootY: scrollRoot?.scrollTop ?? 0 }),
        );
      } catch {
        // Ignore storage restrictions or quota errors.
      }
    };

    window.addEventListener("scroll", savePosition, { passive: true });
    scrollRoot?.addEventListener("scroll", savePosition, { passive: true });
    window.addEventListener("pagehide", saveImmediately);

    return () => {
      saveImmediately();
      window.removeEventListener("scroll", savePosition);
      scrollRoot?.removeEventListener("scroll", savePosition);
      window.removeEventListener("pagehide", saveImmediately);
    };
  }, []);

  // Invalidate pagination requests when server-provided feed data changes or
  // this component unmounts, so an older page cannot append to a refreshed feed.
  useEffect(() => {
    return () => {
      feedRequestRef.current += 1;
      loadingRef.current = false;
    };
  }, [initialPosts]);

  // Sync local feed state when Next.js supplies refreshed server data.
  if (initialPosts !== previousInitialPosts) {
    setPreviousInitialPosts(initialPosts);
    setPosts(initialPosts);
    setHasMore(initialHasMore);
    setNextCursor(initialNextCursor);
    setError(null);
  }

  const refreshFeed = useCallback(async () => {
    if (loadingRef.current) {
      return;
    }

    loadingRef.current = true;
    const requestId = ++feedRequestRef.current;
    setRefreshing(true);
    setError(null);

    try {
      // No cursor requests the newest page from the existing feed API.
      const response = await fetch("/api/social/feed", {
        method: "GET",
        cache: "no-store",
        headers: { Accept: "application/json" },
      });

      if (!response.ok) {
        throw new Error("We couldn't refresh the feed. Please try again.");
      }

      const result: unknown = await response.json();
      if (!isFeedPageResponse(result)) {
        throw new Error("The feed returned an invalid response. Please try again.");
      }

      if (requestId !== feedRequestRef.current) {
        return;
      }

      setPosts((current) => {
        const currentIds = new Set(current.map((post) => post.id));
        const unseenPosts = result.posts.filter((post) => !currentIds.has(post.id));
        if (unseenPosts.length > 0) {
          setPendingNewPosts((pending) => {
            const pendingIds = new Set(pending.map((post) => post.id));
            return [...unseenPosts.filter((post) => !pendingIds.has(post.id)), ...pending];
          });
        }
        return current;
      });
      setHasMore(result.hasMore);
      setNextCursor(result.nextCursor);
    } catch (refreshError) {
      if (requestId === feedRequestRef.current) {
        setError(
          refreshError instanceof Error
            ? refreshError.message
            : "Unable to refresh the feed.",
        );
      }
    } finally {
      if (requestId === feedRequestRef.current) {
        loadingRef.current = false;
        setRefreshing(false);
      }
    }
  }, []);

  const loadMore = useCallback(async () => {
    const requestedCursor = nextCursor;

    if (
      !hasMore ||
      !requestedCursor ||
      loadingRef.current
    ) {
      return;
    }

    loadingRef.current = true;
    const requestId = ++feedRequestRef.current;
    setLoading(true);
    setError(null);

    try {
      const response = await fetch(
        `/api/social/feed?cursor=${encodeURIComponent(requestedCursor)}`,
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

      const result: unknown = await response.json();

      if (!isFeedPageResponse(result)) {
        throw new Error(
          "The feed returned an invalid response. Please try again.",
        );
      }

      const data = result;

      // Ignore responses belonging to an older feed generation.
      if (requestId !== feedRequestRef.current) {
        return;
      }

      // Prevent a broken pagination response from creating an endless
      // request loop with the same cursor.
      if (
        data.hasMore &&
        data.nextCursor &&
        data.nextCursor === requestedCursor
      ) {
        throw new Error(
          "Feed pagination could not continue. Please try again later.",
        );
      }

      setPosts((current) => {
        const existingIds = new Set(
          current.map((post) => post.id),
        );

        const newPosts: SocialFeedPost[] = [];

        for (const post of data.posts) {
          if (existingIds.has(post.id)) {
            continue;
          }

          // Add accepted IDs immediately so duplicates inside this API page
          // are excluded as well as IDs already present in the feed.
          existingIds.add(post.id);
          newPosts.push(post);
        }

        return newPosts.length > 0
          ? [...current, ...newPosts]
          : current;
      });

      setHasMore(data.hasMore);
      setNextCursor(data.nextCursor);
    } catch (loadError) {
      if (requestId === feedRequestRef.current) {
        setError(
          loadError instanceof Error
            ? loadError.message
            : "Unable to load more posts.",
        );
      }
    } finally {
      if (requestId === feedRequestRef.current) {
        loadingRef.current = false;
        setLoading(false);
      }
    }
  }, [hasMore, nextCursor]);

  // The homepage column marked data-feed-scroll-root owns desktop scrolling.
  // The feed itself remains content-sized to avoid nested scroll areas.
  // On mobile, the document viewport remains the scroll root.
  useEffect(() => {
    const sentinel = sentinelRef.current;

    if (!sentinel || !hasMore) {
      return;
    }

    const desktopQuery = window.matchMedia(
      "(min-width: 1024px)",
    );

    const desktopScrollRoot =
      document.querySelector<HTMLElement>(
        "[data-feed-scroll-root]",
      );

    let observer: IntersectionObserver | null = null;

    function observeSentinel() {
      observer?.disconnect();

      observer = new IntersectionObserver(
        (entries) => {
          if (
            entries.some((entry) => entry.isIntersecting) &&
            !loadingRef.current
          ) {
            void loadMore();
          }
        },
        {
          root: desktopQuery.matches
            ? desktopScrollRoot
            : null,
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

    desktopQuery.addEventListener(
      "change",
      observeSentinel,
    );

    return () => {
      observer?.disconnect();

      desktopQuery.removeEventListener(
        "change",
        observeSentinel,
      );
    };
  }, [hasMore, loadMore, posts.length]);

  return (
    <section aria-label="Community feed" role="region" className="min-w-0 space-y-4 text-[#202124]">
      <style>{`
        .feed-card-light > * {
          background: #191919 !important;
          border-color: rgba(255, 255, 255, 0.10) !important;
          color: #F4F6FA !important;
          box-shadow: 0 8px 24px rgba(0, 0, 0, 0.30) !important;
          border-radius: 16px !important;
        }
        .feed-card-light > * > * { color: #F4F6FA; }
        .feed-card-light button, .feed-card-light svg { color: #CBD5E1; }
        .feed-card-light a { color: #78B0FF; }
        .justdy-feed-card {
          transform: none;
          overflow: hidden;
          position: relative;
          isolation: isolate;
          border: 1px solid rgba(255, 255, 255, .10);
          background: #191919;
          transition: none;
          will-change: auto;
        }

        /* Scroll stability: keep card geometry and paint behavior steady while scrolling. */
        .justdy-feed-card,
        .justdy-feed-card:hover,
        .justdy-feed-card:focus-within {
          transform: none !important;
          transition: none !important;
          animation: none !important;
          will-change: auto !important;
        }

        .justdy-feed-card > * { border-radius: 16px !important; }
        .justdy-feed-card:hover {
          border-color: rgba(120, 176, 255, .32);
          box-shadow: 0 12px 30px rgba(0, 0, 0, .24);
        }
        .justdy-feed-card:focus-within {
          border-color: rgba(56, 135, 255, .65);
          box-shadow: 0 0 0 2px rgba(56, 135, 255, .16);
        }
        .justdy-feed-card :where(a, button, input, textarea, select):focus-visible {
          outline: 2px solid #3987FF;
          outline-offset: 2px;
        }
        .justdy-feed-card :where(img, video, iframe) {
          background-color: #080808;
        }
        .justdy-feed-card :where(p, h1, h2, h3, li, a) {
          overflow-wrap: anywhere;
        }
        .justdy-feed-card > * {
          min-width: 0;
        }
        .justdy-feed-actions {
          display: flex;
          flex-wrap: wrap;
          align-items: center;
          gap: 8px;
          min-width: 0;
        }
        .justdy-feed-status {
          display: flex;
          align-items: center;
          justify-content: center;
          gap: 10px;
          flex-wrap: wrap;
          text-align: center;
          max-width: 100%;
        }
        .justdy-feed-status :where(button, a) {
          min-height: 36px;
        }
        .justdy-feed-error {
          overflow-wrap: anywhere;
        }
        @media (max-width: 639px) {
          .justdy-feed-status {
            padding-inline: 12px;
            font-size: 12px;
          }
          .justdy-feed-actions {
            gap: 6px;
          }
        }
        [aria-live="polite"] {
          color: #CBD5E1;
        }
        [role="status"] {
          max-width: 100%;
        }
        [aria-live="polite"] :where(button, a):focus-visible {
          outline: 2px solid #3987FF;
          outline-offset: 3px;
          border-radius: 8px;
        }
        .justdy-feed-error {
          border: 1px solid rgba(248, 113, 113, .28);
          border-radius: 14px;
          background: rgba(127, 29, 29, .22);
          color: #FECACA;
          padding: 12px 14px;
        }
        .justdy-post-body { min-width: 0; }
        .justdy-post-body p { color: #E5EAF2 !important; line-height: 1.75; }
        .justdy-post-body h1, .justdy-post-body h2,
        .justdy-post-body h3, .justdy-post-body strong {
          color: #F8FAFC !important;
        }
        .justdy-post-body img,
        .justdy-post-body video,
        .justdy-post-body iframe {
          max-width: 100%;
          border-radius: 14px;
        }
        .justdy-post-body img {
          display: block;
          height: auto;
          margin-top: 12px;
          margin-bottom: 12px;
          border: 1px solid rgba(148, 163, 184, .2);
        }
        .justdy-post-body video,
        .justdy-post-body iframe {
          display: block;
          width: 100%;
          aspect-ratio: 16 / 9;
          background: #080808;
          margin-top: 12px;
          margin-bottom: 12px;
        }
        .justdy-post-body pre,
        .justdy-post-body code,
        .justdy-post-body blockquote {
          border: 1px solid rgba(148, 163, 184, .2);
          border-radius: 12px;
          background: #101010 !important;
          color: #DCE8FA !important;
          padding: 12px 14px;
          overflow-x: auto;
        }
        .justdy-post-body blockquote {
          border-left: 3px solid #3987FF;
          padding-left: 14px;
        }
        .justdy-card-question .justdy-post-body {
          padding: 2px 0 4px;
        }
        @media (min-width: 640px) and (hover: hover) {
          .justdy-feed-card:hover {
            }
        }
        @media (max-width: 639px) {
          .justdy-feed-card,
          .justdy-feed-card > * {
            border-radius: 14px !important;
          }
          .justdy-feed-card [data-social-post-action-bar],
          .justdy-feed-card .social-post-action-bar {
            gap: 6px;
          }
          .justdy-post-body p {
            font-size: 14px;
            line-height: 1.7;
            overflow-wrap: anywhere;
          }
          .justdy-post-body img,
          .justdy-post-body video,
          .justdy-post-body iframe {
            border-radius: 11px;
          }
          .justdy-feed-card button {
            min-height: 36px;
          }
          .justdy-feed-card input,
          .justdy-feed-card textarea,
          .justdy-feed-card select {
            max-width: 100%;
            font-size: 16px;
          }
        }
        @media (prefers-reduced-motion: reduce) {
          .justdy-feed-card *,
          .justdy-feed-card *::before,
          .justdy-feed-card *::after {
            scroll-behavior: auto !important;
            animation-duration: 0.01ms !important;
            animation-iteration-count: 1 !important;
            transition-duration: 0.01ms !important;
          }
        }
        /* Black canvas + lifted charcoal cards; restrained type accents keep learning content readable. */
        .justdy-feed-card.justdy-card-learning > * {
          background: #191919 !important;
          border-left-color: rgba(52, 211, 153, .38) !important;
        }
        .justdy-feed-card.justdy-card-question > * {
          background: #181B20 !important;
        }
        .justdy-feed-card.justdy-card-challenge > * {
          background: #1B1821 !important;
        }
        .justdy-feed-card.justdy-card-learning > * {
          border-color: rgba(255, 255, 255, .10) !important;
        }
        .justdy-feed-card.justdy-card-question > * {
          border-color: rgba(56, 135, 255, .42) !important;
          box-shadow: inset 3px 0 0 rgba(56, 135, 255, .78), 0 8px 28px rgba(0, 0, 0, .28) !important;
        }
        .justdy-feed-card.justdy-card-challenge > * {
          border-color: rgba(167, 139, 250, .42) !important;
          box-shadow: inset 3px 0 0 rgba(167, 139, 250, .78), 0 8px 28px rgba(0, 0, 0, .28) !important;
        }
        .justdy-feed-card.justdy-card-question > *::before,
        .justdy-feed-card.justdy-card-challenge > *::before {
          content: ""; display: block; height: 2px; width: 100%;
        }
        .justdy-feed-card.justdy-card-question > *::before {
          background: linear-gradient(90deg, #3987FF, #A8CCFF 55%, transparent);
        }
        .justdy-feed-card.justdy-card-challenge > *::before {
          background: linear-gradient(90deg, #A78BFA, #D8B4FE 55%, transparent);
        }
        .justdy-feed-card button { transition: none !important; }
        @media (hover: hover) and (pointer: fine) {
          .justdy-feed-card:hover > * {
            border-color: rgba(120, 176, 255, .42) !important;
            box-shadow: 0 8px 24px rgba(0, 0, 0, .22) !important;
          }
        }
        @media (prefers-reduced-motion: reduce) {
          .justdy-feed-card, .justdy-feed-card button { transition: none; }
        }
        .feed-card-light input,
        .feed-card-light textarea {
          background: #101010 !important;
          border-color: rgba(148, 163, 184, 0.24) !important;
          color: #F4F6FA !important;
        }
        .feed-card-light input::placeholder,
        .feed-card-light textarea::placeholder { color: #8993A4 !important; }
        #community-feed-sort {
          color-scheme: dark;
          background-color: #141414 !important;
          color: #CBD5E1 !important;
        }
        #community-feed-sort option {
          background: #191919;
          color: #E5EAF2;
        }
        .justdy-feed-empty-icon {
          box-shadow: 0 0 0 8px rgba(56, 135, 255, .035);
        }
      `}</style>
      <div className="space-y-2" aria-label="Community feed filters">
        
        <div className="-mx-1 flex gap-2 overflow-x-auto px-1 pb-1 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden" role="group" aria-label="Filter community feed">
          {(["ALL", "POSTS", "QUESTIONS", "CHALLENGES"] as const).map((filter) => {
            const label = filter === "ALL" ? "All" : filter === "POSTS" ? "Posts" : filter === "QUESTIONS" ? "Questions" : "Challenges";
            const count = filter === "ALL"
              ? posts.length
              : filter === "QUESTIONS"
                ? posts.filter((post) => post.postType === "QUESTION").length
                : filter === "CHALLENGES"
                  ? posts.filter((post) => post.postType === "CHALLENGE").length
                  : posts.filter((post) => post.postType !== "QUESTION" && post.postType !== "CHALLENGE").length;
            const active = feedFilter === filter;
            return (
              <button
                key={filter}
                type="button"
                onClick={() => setFeedFilter(filter)}
                aria-pressed={active}
                className={`inline-flex shrink-0 items-center gap-2 rounded-lg border px-3.5 py-2 text-sm font-semibold transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#3987FF] focus-visible:ring-offset-[#090909] ${active ? "border-[#3987FF] bg-[#3987FF]/20 text-[#A8CCFF] shadow-sm" : "border-white/15 bg-[#141414] text-[#CBD5E1] hover:border-[#3987FF]/45 hover:bg-white/[0.06]"}`}
              >
                <span>{label}</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* JUSTDY LEARNER WELCOME — always above posts, scrolls naturally with the feed */}
      <section
        aria-label="Welcome to Justdy"
        className="relative isolate overflow-hidden rounded-lg border border-[#3987FF]/25 bg-gradient-to-r from-[#111923] via-[#17243A] to-[#191919] px-4 py-3.5 shadow-sm sm:px-5"
      >
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -right-8 -top-10 h-32 w-32 rounded-lg bg-[#3987FF]/15 blur-2xl"
        />

        <div className="relative flex items-center gap-3">
          <div className="relative flex h-12 w-12 shrink-0 items-center justify-center rounded-lg border border-[#3987FF]/30 bg-[#3987FF]/10">
            <GraduationCap className="h-7 w-7 text-[#78B0FF]" />
            <span className="absolute -bottom-1 -right-1 flex h-5 w-5 items-center justify-center rounded-full border border-[#17243A] bg-[#3987FF]">
              <BookOpen className="h-3 w-3 text-white" />
            </span>
          </div>

          <div className="min-w-0 flex-1">
            <h2 className="text-base font-black tracking-tight text-white sm:text-lg">
              Welcome to Justdy Learning Community! 👋
            </h2>
            <p className="mt-0.5 text-xs leading-5 text-white/70">
              Learn together. Grow together.
            </p>
          </div>

         
        </div>

        <p className="relative mt-2.5 text-xs leading-5 text-white/75 sm:text-sm">
          Ask questions, connect with other learners, and book tutoring sessions to help you reach your goals.
        </p>

        <div className="relative mt-3 flex flex-wrap items-center gap-2">
          <Link
            href="/tutoring"
            className="inline-flex items-center gap-1.5 rounded-lg border border-white/10 bg-white/[0.05] px-3 py-1.5 text-xs font-bold text-white transition hover:border-[#3987FF]/40 hover:bg-white/[0.08]"
          >
            <BookOpen className="h-3.5 w-3.5 text-[#78B0FF]" />
            Book free consultation
          </Link>
        </div>

        <div className="relative mt-3 flex items-center gap-1.5 border-t border-white/[0.08] pt-2 text-[10px] font-semibold text-white/45">
          <ArrowRight className="h-3 w-3 rotate-90 text-[#78B0FF]" />
          Scroll down to see the latest posts and join the conversation.
        </div>
      </section>

      {pendingNewPosts.length > 0 && (
        <div className="flex justify-center" aria-live="polite">
          <button
            type="button"
            onClick={() => {
              setPosts((current) => {
                const currentIds = new Set(current.map((post) => post.id));
                const additions = pendingNewPosts.filter((post) => !currentIds.has(post.id));
                return [...additions, ...current];
              });
              setPendingNewPosts([]);
              setFeedSort("NEWEST");
              setFeedFilter("ALL");
              setFeedSearch("");
            }}
            className="inline-flex items-center gap-2 rounded-full border border-[#4ab742] bg-[#172B45] px-4 py-2 text-sm font-semibold text-[#A8CCFF] shadow-sm transition hover:bg-[#203B5C] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#3987FF]"
          >
            {pendingNewPosts.length} new {pendingNewPosts.length === 1 ? "post" : "posts"} · Show new posts
          </button>
        </div>
      )}
      {posts.length === 0 ? (
        <section className="rounded-2xl border border-white/15 bg-[#141414] px-6 py-12 text-center text-[#F4F6FA] shadow-sm">
          <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-full border border-[#3987FF]/25 bg-[#3987FF]/10">
            <MessageCircle className="h-7 w-7 text-[#78B0FF]" />
          </div>

          <h3 className="mt-4 text-lg font-bold text-[#F4F6FA]">
            Be part of the first conversations
          </h3>

          <p className="mx-auto mt-2 max-w-sm text-sm leading-6 text-[#9AA6B6]">
            There are no public posts to display yet. Start a
            conversation and help the community grow.
          </p>
        </section>
      ) : (
        <div className="mt-3 grid grid-cols-1 items-start gap-3 sm:mt-4 sm:gap-4" aria-label="Community feed posts">
          {filteredPosts.length === 0 ? (
            <div className="rounded-2xl border border-white/15 bg-[#141414] px-5 py-8 text-center text-sm text-[#9AA6B6] shadow-sm">
              {normalizedSearch
                ? `No results found for “${feedSearch.trim()}”. Try another keyword.`
                : `No ${feedFilter === "QUESTIONS" ? "questions" : feedFilter === "CHALLENGES" ? "challenges" : "posts"} in this feed yet.`}
            </div>
          ) : filteredPosts.map((post) => {
            const activePanel =
              openPanels[post.id] ?? null;

            const authorName =
              post.author.displayName ||
              post.author.name ||
              "Justdy member";

            return (
              <div key={post.id} className="feed-card-light justdy-feed-card overflow-hidden rounded-2xl border border-[#2B3A4D] bg-[#17191D] shadow-[0_8px_24px_rgba(0,0,0,0.18)] transition-colors hover:border-[#3B5068]">
              <SocialPostCardShell
                variant="feed"
              >
                <div className={`relative z-10 ${feedDensity === "COMPACT" ? "p-3 sm:p-4" : "p-4 sm:p-5"} [&_*]:text-[#F4F6FA] [&_a]:text-[#aeff78] [&_button_svg]:text-[#9AA6B6]`}>
                 <SocialPostAuthorHeader
                    authorName={authorName}
                    username={post.author.username}
                    imageUrl={post.author.imageUrl}
                    postDate={post.publishedAt ?? post.createdAt}
                    visibility={post.visibility}
                    subjectName={post.question?.category ?? null}
                    variant="feed"
                    rightActions={
                      <>
                        <Link
                          href={`/post/${post.id}`}
                          aria-label="View post"
                          title="View post"
                          className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-[#9AA6B6] transition-colors hover:bg-white/[0.08] hover:text-[#3987FF] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#3987FF]"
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
                      </>
                    }
                  />

                  <div className="justdy-post-body">
                   
                    <SocialPostContent
                      postId={post.id}
                      content={post.content}
                      media={post.media}
                      layout={post.layout}
                    />
                  </div>
                </div>

                <SocialPostActionBar variant="feed">
                  <div className="col-start-1 row-start-1 flex min-w-0 items-center [&_button]:!text-[#CBD5E1] [&_button_svg]:!text-[#9AA6B6] [&_span]:!text-[#CBD5E1]">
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
                      setOpenPanels((current) => {
                        const currentlyOpen = current[post.id] === "comments";
                        // Toggle on trigger clicks, but always honor explicit close
                        // requests from outside-click handling.
                        const nextPanel = open && currentlyOpen
                          ? null
                          : open
                            ? "comments"
                            : null;

                        return {
                          ...current,
                          [post.id]: nextPanel,
                        };
                      })
                    }
                    postId={post.id}
                    postAuthorId={post.author.id}
                    currentUserId={viewer.id}
                    commentCount={post.commentCount}
                    commentsEnabled={post.commentsEnabled}
                    isAuthenticated={viewer.isAuthenticated}
                    canParticipate={viewer.canParticipate}
                  />

                  <div className="col-start-3 row-start-1 flex items-center [&_button]:!text-[#CBD5E1] [&_button_svg]:!text-[#9AA6B6] [&_span]:!text-[#CBD5E1]">
                    <SocialPostShare
                      postId={post.id}
                      isAuthenticated={viewer.isAuthenticated}
                      canParticipate={viewer.canParticipate}
                      initialShareCount={post.shareCount}
                    />
                  </div>

                  <div className="col-start-4 row-start-1 flex items-center [&_button]:!text-[#CBD5E1] [&_button_svg]:!text-[#9AA6B6]">
                    <SocialPostBookmark
                      postId={post.id}
                      isBookmarked={post.isBookmarked}
                      isAuthenticated={viewer.isAuthenticated}
                      canParticipate={viewer.canParticipate}
                    />
                  </div>

                  <div className="col-start-5 row-start-1 ml-auto flex min-w-0 items-center gap-1 sm:gap-2 [&_button]:!text-[#CBD5E1] [&_button_svg]:!text-[#9AA6B6]">
                    {viewer.id !== post.author.id && (
                      <SocialReportButton
                        targetType="POST"
                        targetId={post.id}
                        isAuthenticated={viewer.isAuthenticated}
                        canParticipate={viewer.canParticipate}
                      />
                    )}
                  </div>

                  {post.postType === "CHALLENGE" &&
                    post.challenge && (
                      <SocialChallengeParticipation
                        challenge={post.challenge}
                        viewer={viewer}
                      />
                    )}

                  {post.postType === "QUESTION" && (
                    <SocialQuestionThread
                      key={post.id}
                      isOpen={activePanel === "question"}
                      onOpenChange={(open) =>
                        setOpenPanels((current) => ({
                          ...current,
                          [post.id]: open
                            ? "question"
                            : null,
                        }))
                      }
                      postId={post.id}
                      isAuthenticated={viewer.isAuthenticated}
                      canParticipate={viewer.canParticipate}
                    />
                  )}
                </SocialPostActionBar>
              </SocialPostCardShell>
              </div>
            );
          })}
        </div>
      )}

      {hasMore && (
        <div
          ref={sentinelRef}
          className="flex min-h-14 items-center justify-center py-4 text-[#CBD5E1]"
          aria-live="polite"
          aria-label={
            loading ? "Loading more posts" : undefined
          }
        >
          {loading && (
            <div role="status" className="flex items-center gap-3 rounded-full border border-white/15 bg-[#141414] px-4 py-2.5 text-xs font-medium text-[#CBD5E1] shadow-sm">
              <span
                aria-hidden="true"
                className="h-4 w-4 animate-spin rounded-full border-2 border-[#3987FF]/25 border-t-[#3987FF]"
              />
              Loading more community posts…
            </div>
          )}
        </div>
      )}

      {error && (
        <div
          className="rounded-2xl border border-red-400/30 bg-[#17131A] px-4 py-4 text-center shadow-[0_8px_24px_rgba(0,0,0,0.22)] sm:px-5"
          role="alert"
        >
          <p className="text-sm font-semibold text-[#FCA5A5]">We couldn’t load more posts</p>
          <p className="mt-1 text-xs leading-5 text-[#9AA6B6]">{error}</p>
          <button
            type="button"
            onClick={() => void loadMore()}
            disabled={loading}
            className="mt-3 inline-flex items-center justify-center rounded-full bg-[#3987FF] px-4 py-2 text-xs font-semibold text-white transition hover:bg-[#2F78E8] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#3987FF] focus-visible:ring-offset-[#090909] disabled:cursor-not-allowed disabled:opacity-50"
          >
            {loading ? "Trying again…" : "Try again"}
          </button>
        </div>
      )}

      {!hasMore && posts.length > 0 && filteredPosts.length > 0 && (
        <div className="mx-auto my-3 max-w-md rounded-2xl border border-white/10 bg-[#141414] px-5 py-5 text-center shadow-[0_8px_24px_rgba(0,0,0,0.2)]">
          <div className="mx-auto flex h-9 w-9 items-center justify-center rounded-full border border-[#3987FF]/25 bg-[#3987FF]/10 text-[#78B0FF]">
            <MessageCircle className="h-4 w-4" aria-hidden="true" />
          </div>
          <p className="mt-2 text-sm font-semibold text-[#E7EDF5]">You’re all caught up</p>
          <p className="mt-1 text-xs leading-5 text-[#9AA6B6]">That’s everything in your feed for now. Check back for new conversations.</p>
        </div>
      )}
    </section>
  );
}
