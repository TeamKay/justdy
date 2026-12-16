
"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import {
  BookOpen,
  CheckCircle2,
  ChevronDown,
  Clock3,
  Flame,
  HelpCircle,
  LoaderCircle,
  MessageCircle,
  Search,
  Sparkles,
  ThumbsUp,
} from "lucide-react";

import { getSocialPostText } from "@/lib/social/rich-text";
import { socialQuestionCategories } from "@/lib/social/validation";

const FILTERS = [
  { value: "recent", label: "Recent", icon: Clock3 },
  { value: "popular", label: "Popular", icon: Flame },
  { value: "unanswered", label: "Needs answers", icon: HelpCircle },
  { value: "questions", label: "Questions", icon: MessageCircle },
] as const;

type Filter = (typeof FILTERS)[number]["value"];

const CATEGORY_LABELS: Record<string, string> = {
  MATHEMATICS: "Mathematics",
  SCIENCE: "Science",
  ENGLISH: "English",
  COMPUTING: "Computing",
  BUSINESS: "Business",
  GENERAL_KNOWLEDGE: "General Knowledge",
  GENERAL: "General",
};

type DiscoveryPost = {
  id: string;
  content: Parameters<typeof getSocialPostText>[0];
  postType: string;
  publishedAt: string | null;
  createdAt: string;
  author: {
    name: string;
    imageUrl: string | null;
    username: string | null;
    displayName: string | null;
  };
  question: {
    category: string;
    status: string;
    answerCount: number;
    isResolved: boolean;
  } | null;
  reactionCount: number;
  commentCount: number;
};

type DiscoveryResponse = {
  posts?: DiscoveryPost[];
  hasMore?: boolean;
  nextCursor?: string | null;
  nextPage?: number | null;
  error?: string;
};

function formatDate(value: string | null, fallback: string) {
  const date = new Date(value ?? fallback);

  if (Number.isNaN(date.getTime())) return "Recently";

  return new Intl.DateTimeFormat("en", {
    month: "short",
    day: "numeric",
    year: "numeric",
  }).format(date);
}

export default function CommunityDiscovery() {
  const [filter, setFilter] = useState<Filter>("recent");
  const [category, setCategory] = useState("");
  const [posts, setPosts] = useState<DiscoveryPost[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [hasMore, setHasMore] = useState(false);
  const [nextCursor, setNextCursor] = useState<string | null>(null);
  const [nextPage, setNextPage] = useState<number | null>(null);

  useEffect(() => {
    const controller = new AbortController();

    async function loadDiscovery() {
      try {
        const params = new URLSearchParams({ filter });

        if (category) params.set("category", category);

        const response = await fetch(
          `/api/social/discover?${params.toString()}`,
          {
            method: "GET",
            cache: "no-store",
            headers: { Accept: "application/json" },
            signal: controller.signal,
          },
        );

        const data = (await response.json()) as DiscoveryResponse;

        if (!response.ok) {
          throw new Error(
            data.error ?? "Unable to load learning discussions.",
          );
        }

        setPosts(data.posts ?? []);
        setHasMore(data.hasMore ?? false);
        setNextCursor(data.nextCursor ?? null);
        setNextPage(data.nextPage ?? null);
        setError(null);
      } catch (loadError) {
        if (controller.signal.aborted) return;

        setPosts([]);
        setHasMore(false);
        setNextCursor(null);
        setNextPage(null);
        setError(
          loadError instanceof Error
            ? loadError.message
            : "Unable to load learning discussions.",
        );
      } finally {
        if (!controller.signal.aborted) {
          setLoading(false);
        }
      }
    }

    void loadDiscovery();

    return () => controller.abort();
  }, [filter, category]);

  const changeFilter = useCallback((value: Filter) => {
    setFilter(value);
    setLoading(true);
    setError(null);
    setPosts([]);
    setNextCursor(null);
    setNextPage(null);
  }, []);

  const changeCategory = useCallback((value: string) => {
    setCategory(value);
    setLoading(true);
    setError(null);
    setPosts([]);
    setNextCursor(null);
    setNextPage(null);
  }, []);

  async function loadMore() {
    if (loadingMore || !hasMore) return;

    setLoadingMore(true);
    setError(null);

    try {
      const params = new URLSearchParams({ filter });

      if (category) params.set("category", category);

      if (filter === "popular") {
        if (nextPage === null) return;
        params.set("page", String(nextPage));
      } else {
        if (!nextCursor) return;
        params.set("cursor", nextCursor);
      }

      const response = await fetch(
        `/api/social/discover?${params.toString()}`,
        {
          method: "GET",
          cache: "no-store",
          headers: { Accept: "application/json" },
        },
      );

      const data = (await response.json()) as DiscoveryResponse;

      if (!response.ok) {
        throw new Error(
          data.error ?? "Unable to load more discussions.",
        );
      }

      setPosts((current) => {
        const existing = new Set(current.map((post) => post.id));

        return [
          ...current,
          ...(data.posts ?? []).filter(
            (post) => !existing.has(post.id),
          ),
        ];
      });

      setHasMore(data.hasMore ?? false);
      setNextCursor(data.nextCursor ?? null);
      setNextPage(data.nextPage ?? null);
    } catch (loadError) {
      setError(
        loadError instanceof Error
          ? loadError.message
          : "Unable to load more discussions.",
      );
    } finally {
      setLoadingMore(false);
    }
  }

  return (
    <section
      className="rounded-3xl border border-neutral-200 bg-white p-5 shadow-sm sm:p-8"
      aria-labelledby="community-discovery-heading"
    >
      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <div className="inline-flex items-center gap-2 rounded-full bg-[#f0f1dc] px-3 py-1.5 text-xs font-bold text-[#74791b]">
            <Sparkles size={14} />
            Discover and participate
          </div>

          <h2
            id="community-discovery-heading"
            className="mt-4 text-2xl font-bold tracking-tight text-neutral-900 sm:text-3xl"
          >
            Find your next learning conversation
          </h2>

          <p className="mt-2 max-w-2xl text-sm leading-6 text-neutral-600">
            Explore ideas, ask questions and help someone understand
            something new.
          </p>
        </div>

        <Link
          href="/"
          className="inline-flex min-h-10 shrink-0 items-center gap-2 text-sm font-semibold text-[#777c1d] hover:underline"
        >
          <BookOpen size={17} />
          Community home
        </Link>
      </div>

      <div className="mt-7 flex flex-wrap gap-2" aria-label="Discussion filters">
        {FILTERS.map((item) => {
          const Icon = item.icon;
          const active = filter === item.value;

          return (
            <button
              key={item.value}
              type="button"
              onClick={() => changeFilter(item.value)}
              aria-pressed={active}
              className={`inline-flex min-h-10 items-center gap-2 rounded-full border px-4 py-2 text-sm font-semibold transition ${
                active
                  ? "border-[#858a20] bg-[#858a20] text-white shadow-sm"
                  : "border-neutral-200 bg-white text-neutral-700 hover:border-[#858a20]/50 hover:bg-[#f7f7ef]"
              }`}
            >
              <Icon size={15} />
              {item.label}
            </button>
          );
        })}
      </div>

      <div className="mt-5 flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
        <label
          htmlFor="discovery-category"
          className="text-sm font-semibold text-neutral-700"
        >
          Explore by subject
        </label>

        <div className="relative w-full sm:max-w-xs">
          <select
            id="discovery-category"
            value={category}
            onChange={(event) => changeCategory(event.target.value)}
            className="min-h-11 w-full appearance-none rounded-xl border border-neutral-300 bg-white px-4 pr-10 text-sm text-neutral-800 outline-none transition focus:border-[#858a20] focus:ring-2 focus:ring-[#858a20]/15"
          >
            <option value="">All subjects</option>
            {socialQuestionCategories.map((value) => (
              <option key={value} value={value}>
                {CATEGORY_LABELS[value] ?? value}
              </option>
            ))}
          </select>

          <ChevronDown
            size={17}
            className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-neutral-500"
          />
        </div>
      </div>

      <div className="mt-7 border-t border-neutral-100 pt-6">
        {loading && (
          <div
            className="flex min-h-48 flex-col items-center justify-center gap-3 text-sm text-neutral-500"
            role="status"
          >
            <LoaderCircle className="h-7 w-7 animate-spin text-[#858a20]" />
            Finding learning discussions...
          </div>
        )}

        {!loading && error && (
          <div
            className="rounded-xl border border-amber-200 bg-amber-50 p-5"
            role="alert"
          >
            <p className="text-sm font-semibold text-amber-900">
              {error}
            </p>
            <button
              type="button"
              onClick={() => {
                setLoading(true);
                setError(null);
                setPosts([]);
                setFilter((current) => current);
              }}
              className="mt-3 text-sm font-semibold text-amber-900 underline"
            >
              Try again
            </button>
          </div>
        )}

        {!loading && !error && posts.length === 0 && (
          <div className="rounded-2xl border border-dashed border-neutral-300 bg-[#fafaf8] px-5 py-12 text-center">
            <div className="mx-auto flex size-14 items-center justify-center rounded-full bg-[#f0f1dc] text-[#858a20]">
              <Search size={25} />
            </div>

            <h3 className="mt-4 text-lg font-bold text-neutral-900">
              {filter === "unanswered"
                ? "No unanswered questions right now"
                : "No discussions found yet"}
            </h3>

            <p className="mx-auto mt-2 max-w-md text-sm leading-6 text-neutral-500">
              {filter === "unanswered"
                ? "That's a good sign! Check back soon, or explore another subject and join a conversation."
                : "Be the first to start a learning conversation in this subject."}
            </p>

            <button
              type="button"
              onClick={() =>
                window.dispatchEvent(
                  new Event("justdy:open-post-composer"),
                )
              }
              className="mt-5 inline-flex min-h-11 items-center justify-center rounded-xl bg-[#858a20] px-5 py-3 text-sm font-semibold text-white transition hover:bg-[#70751a]"
            >
              Start a discussion
            </button>
          </div>
        )}

        {!loading && !error && posts.length > 0 && (
          <div className="space-y-4">
            <div className="flex items-center justify-between gap-3">
              <p className="text-sm font-semibold text-neutral-700">
                {filter === "unanswered"
                  ? "Questions waiting for help"
                  : filter === "popular"
                    ? "Popular community discussions"
                    : filter === "questions"
                      ? "Learning questions"
                      : "Latest community discussions"}
              </p>

              <span className="text-xs text-neutral-500">
                {posts.length} loaded
              </span>
            </div>

            {posts.map((post) => {
              const content = getSocialPostText(post.content);
              const author =
                post.author.displayName ||
                post.author.name ||
                "Justdy member";
              const date = formatDate(
                post.publishedAt,
                post.createdAt,
              );
              const question = post.question;
              const subject = question
                ? CATEGORY_LABELS[question.category] ??
                  question.category
                : null;

              return (
                <article
                  key={post.id}
                  className="rounded-2xl border border-neutral-200 bg-white p-5 transition hover:border-[#858a20]/50 hover:shadow-sm sm:p-6"
                >
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div className="flex min-w-0 items-center gap-2">
                      <div className="flex size-9 shrink-0 items-center justify-center rounded-full bg-[#f0f1dc] text-sm font-bold text-[#74791b]">
                        {author.trim().charAt(0).toUpperCase() || "J"}
                      </div>

                      <div className="min-w-0">
                        <p className="truncate text-sm font-semibold text-neutral-800">
                          {author}
                        </p>
                        <p className="text-xs text-neutral-500">
                          {date}
                        </p>
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                      {post.postType === "QUESTION" && (
                        <span className="inline-flex items-center gap-1 rounded-full bg-[#eef5f3] px-3 py-1 text-xs font-semibold text-[#147D72]">
                          <HelpCircle size={13} />
                          Question
                        </span>
                      )}

                      {subject && (
                        <span className="rounded-full bg-[#f0f1dc] px-3 py-1 text-xs font-semibold text-[#74791b]">
                          {subject}
                        </span>
                      )}
                    </div>
                  </div>

                  <p className="mt-4 whitespace-pre-wrap break-words text-sm leading-7 text-neutral-700">
                    {content || "This post has no text content."}
                  </p>

                  {question && (
                    <div className="mt-4 flex flex-wrap items-center gap-x-4 gap-y-2 text-xs text-neutral-500">
                      <span className="inline-flex items-center gap-1.5">
                        <MessageCircle size={14} />
                        {question.answerCount}{" "}
                        {question.answerCount === 1 ? "answer" : "answers"}
                      </span>

                      {question.isResolved ? (
                        <span className="inline-flex items-center gap-1.5 font-semibold text-emerald-700">
                          <CheckCircle2 size={14} />
                          Resolved
                        </span>
                      ) : (
                        question.status === "OPEN" && (
                          <span className="inline-flex items-center gap-1.5 font-semibold text-amber-700">
                            <HelpCircle size={14} />
                            Open for answers
                          </span>
                        )
                      )}
                    </div>
                  )}

                  <div className="mt-5 flex flex-wrap items-center justify-between gap-3 border-t border-neutral-100 pt-4">
                    <div className="flex items-center gap-4 text-xs text-neutral-500">
                      <span className="inline-flex items-center gap-1.5">
                        <ThumbsUp size={14} />
                        {post.reactionCount}
                      </span>

                      <span className="inline-flex items-center gap-1.5">
                        <MessageCircle size={14} />
                        {post.commentCount}
                      </span>
                    </div>

                    <Link
                      href={`/post/${post.id}`}
                      className="inline-flex min-h-10 items-center gap-2 rounded-xl bg-[#f0f1dc] px-4 py-2 text-sm font-semibold text-[#74791b] transition hover:bg-[#e6e8c9]"
                    >
                      Join discussion
                      <span aria-hidden="true">→</span>
                    </Link>
                  </div>
                </article>
              );
            })}

            {hasMore && (
              <div className="flex justify-center pt-3">
                <button
                  type="button"
                  onClick={loadMore}
                  disabled={loadingMore}
                  className="inline-flex min-h-11 items-center justify-center gap-2 rounded-xl border border-neutral-300 bg-white px-6 py-3 text-sm font-semibold text-neutral-700 transition hover:border-[#858a20] hover:bg-[#fafaf3] disabled:cursor-not-allowed disabled:opacity-60"
                >
                  {loadingMore ? (
                    <>
                      <LoaderCircle size={16} className="animate-spin" />
                      Loading...
                    </>
                  ) : (
                    "Load more discussions"
                  )}
                </button>
              </div>
            )}
          </div>
        )}
      </div>
    </section>
  );
}
