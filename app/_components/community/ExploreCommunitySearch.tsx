
"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { Search, MessageCircle, LoaderCircle } from "lucide-react";
import { getSocialPostText } from "@/lib/social/rich-text";

type SearchPost = {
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
  challenge: {
    id: string;
    opensAt: string;
    closesAt: string;
    status: string;
    maxScore: number;
  } | null;
};

type SearchResponse = {
  posts?: SearchPost[];
  error?: string;
};

type Props = {
  initialQuery: string;
};

export default function ExploreCommunitySearch({
  initialQuery,
}: Props) {
  const query = initialQuery.trim();

  const [posts, setPosts] = useState<SearchPost[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
   if (query.length < 2 || query.length > 100) {
      return;
    }

    const controller = new AbortController();

    async function searchPosts() {
      setLoading(true);
      setError(null);

      try {
        const response = await fetch(
          `/api/social/search?q=${encodeURIComponent(query)}`,
          {
            method: "GET",
            cache: "no-store",
            headers: { Accept: "application/json" },
            signal: controller.signal,
          },
        );

        const data = (await response.json()) as SearchResponse;

        if (!response.ok) {
          throw new Error(
            data.error || "Unable to search community posts.",
          );
        }

        setPosts(data.posts ?? []);
      } catch (searchError) {
        if (controller.signal.aborted) return;

        setPosts([]);
        setError(
          searchError instanceof Error
            ? searchError.message
            : "Unable to search community posts.",
        );
      } finally {
        if (!controller.signal.aborted) {
          setLoading(false);
        }
      }
    }

    void searchPosts();

    return () => controller.abort();
  }, [query]);

  if (!query) {
    return (
      <section className="rounded-2xl border border-neutral-200 bg-white p-6 sm:p-8">
        <div className="flex items-center gap-3">
          <Search className="h-6 w-6 text-[#858a20]" />
          <div>
            <h2 className="text-xl font-bold">
              Search the Justdy community
            </h2>
            <p className="mt-1 text-sm text-neutral-600">
              Search discussions and learning conversations by topic.
            </p>
          </div>
        </div>

        <SearchForm initialQuery="" />
      </section>
    );
  }

  return (
    <section
      className="rounded-2xl border border-neutral-200 bg-white p-6 shadow-sm sm:p-8"
      aria-labelledby="community-search-heading"
    >
      <div className="flex items-start gap-3">
        <Search className="mt-1 h-6 w-6 shrink-0 text-[#858a20]" />
        <div className="min-w-0 flex-1">
          <h2
            id="community-search-heading"
            className="text-xl font-bold"
          >
            Community post search
          </h2>
          <p className="mt-1 break-words text-sm text-neutral-600">
            Results for <strong>{query}</strong>
          </p>
        </div>
      </div>

      <SearchForm initialQuery={query} />

      {query.length < 2 && (
        <p className="mt-5 text-sm text-neutral-600">
          Enter at least two characters to search.
        </p>
      )}

      {query.length > 100 && (
        <p className="mt-5 text-sm text-red-700" role="alert">
          Search terms must be no longer than 100 characters.
        </p>
      )}

      {loading && (
        <div
          className="mt-8 flex items-center justify-center gap-3 py-8 text-sm text-neutral-600"
          role="status"
        >
          <LoaderCircle className="h-5 w-5 animate-spin" />
          Searching community posts...
        </div>
      )}

      {!loading && error && (
        <div
          className="mt-6 rounded-xl border border-amber-200 bg-amber-50 p-5"
          role="alert"
        >
          <p className="text-sm font-semibold text-amber-900">
            {error}
          </p>

          {error.toLowerCase().includes("sign in") && (
            <Link
              href="/auth?mode=signin"
              className="mt-3 inline-flex font-semibold text-[#777c1d] underline"
            >
              Sign in to search community posts
            </Link>
          )}

          {error.toLowerCase().includes("active justdy social profile") && (
            <Link
              href="/settings"
              className="mt-3 inline-flex font-semibold text-[#777c1d] underline"
            >
              Review your account settings
            </Link>
          )}
        </div>
      )}

      {!loading && !error && query.length >= 2 && posts.length === 0 && (
        <div className="mt-8 rounded-xl border border-dashed border-neutral-300 px-5 py-10 text-center">
          <MessageCircle className="mx-auto h-9 w-9 text-neutral-400" />
          <h3 className="mt-3 font-semibold text-neutral-800">
            No matching community posts
          </h3>
          <p className="mt-2 text-sm leading-6 text-neutral-500">
            Try another topic or a different search phrase.
          </p>
        </div>
      )}

      {!loading && !error && posts.length > 0 && (
        <div className="mt-7 space-y-4">
          <p className="text-sm text-neutral-500">
            {posts.length} {posts.length === 1 ? "result" : "results"}
            {posts.length === 20 ? " (showing up to 20)" : ""}
          </p>

          {posts.map((post) => {
            const authorName =
              post.author.displayName ||
              post.author.name ||
              "Justdy member";

            const content = getSocialPostText(post.content);
            const date = post.publishedAt ?? post.createdAt;

            return (
              <article
                key={post.id}
                className="rounded-xl border border-neutral-200 p-5 transition hover:border-[#858a20]/50 hover:shadow-sm"
              >
                <div className="flex items-center justify-between gap-3">
                  <p className="text-sm font-semibold text-neutral-800">
                    {authorName}
                  </p>
                  <time
                    dateTime={date}
                    className="shrink-0 text-xs text-neutral-500"
                  >
                    {new Intl.DateTimeFormat("en", {
                      dateStyle: "medium",
                    }).format(new Date(date))}
                  </time>
                </div>

                <p className="mt-3 whitespace-pre-wrap break-words text-sm leading-7 text-neutral-700">
                  {content || "This post has no text content."}
                </p>

                {post.postType === "CHALLENGE" && (
                  <span className="mt-3 inline-flex rounded-full bg-[#f0f1dc] px-3 py-1 text-xs font-semibold text-[#74791b]">
                    Learning challenge
                  </span>
                )}

                <div className="mt-4 border-t border-neutral-100 pt-3">
                  <Link
                    href={`/post/${post.id}`}
                    className="inline-flex items-center gap-2 text-sm font-semibold text-[#777c1d] hover:underline"
                  >
                    View discussion
                    <span aria-hidden="true">→</span>
                  </Link>
                </div>
              </article>
            );
          })}
        </div>
      )}

      <p className="mt-6 text-xs leading-5 text-neutral-500">
        Search currently covers community posts. Member and lesson
        discovery will be implemented separately.
      </p>
    </section>
  );
}

function SearchForm({ initialQuery }: { initialQuery: string }) {
  return (
    <form
      action="/explore"
      method="GET"
      role="search"
      className="mt-6 flex flex-col gap-3 sm:flex-row"
    >
      <label htmlFor="explore-community-query" className="sr-only">
        Search community posts
      </label>

      <input
        id="explore-community-query"
        type="search"
        name="q"
        defaultValue={initialQuery}
        maxLength={100}
        minLength={2}
        placeholder="Search mathematics, science, technology..."
        className="min-h-12 min-w-0 flex-1 rounded-xl border border-neutral-300 bg-white px-4 text-sm outline-none transition focus:border-[#858a20] focus:ring-2 focus:ring-[#858a20]/15"
      />

      <button
        type="submit"
        className="inline-flex min-h-12 items-center justify-center gap-2 rounded-xl bg-[#858a20] px-6 py-3 text-sm font-semibold text-white transition hover:bg-[#70751a]"
      >
        <Search className="h-4 w-4" />
        Search posts
      </button>
    </form>
  );
}
