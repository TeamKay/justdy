"use client";

import { useCallback, useEffect, useState, useTransition } from "react";
import { useRouter } from "next/navigation";

const CHECK_INTERVAL_MS = 60_000;

type LatestPostResponse = {
  latestPostId?: string | null;
};

type FeedNoticeState = {
  feedPostId: string | null;
  detectedPostId: string | null;
};

/**
 * Checks for newer posts without replacing the feed while someone is reading.
 * The viewer chooses when to load the newer server-rendered feed.
 */
export default function CommunityFeedAutoRefresh({
  latestPostId,
}: {
  latestPostId: string | null;
}) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();

  // Keep the baseline and detected post together. When the server-provided
  // latestPostId changes after router.refresh(), the render below resets the
  // notice without calling setState from an effect.
  const [noticeState, setNoticeState] = useState<FeedNoticeState>({
    feedPostId: latestPostId,
    detectedPostId: null,
  });

  if (noticeState.feedPostId !== latestPostId) {
    setNoticeState({
      feedPostId: latestPostId,
      detectedPostId: null,
    });
  }

  const newPostsAvailable =
    noticeState.feedPostId === latestPostId &&
    noticeState.detectedPostId !== null;

  const checkForNewPosts = useCallback(async () => {
    if (document.visibilityState !== "visible" || isPending) return;

    try {
      const response = await fetch("/api/social/feed/latest", {
        method: "GET",
        cache: "no-store",
        headers: { Accept: "application/json" },
      });

      if (!response.ok) return;

      const data = (await response.json()) as LatestPostResponse;
      const newestId = data.latestPostId ?? null;

      if (newestId && newestId !== latestPostId) {
        setNoticeState((current) => {
          // Ignore a response belonging to an older feed version.
          if (current.feedPostId !== latestPostId) return current;

          return {
            ...current,
            detectedPostId: newestId,
          };
        });
      }
    } catch {
      // A failed background check should never interrupt feed reading.
    }
  }, [isPending, latestPostId]);

  // Poll while mounted, and check immediately when the user returns to the
  // tab or window. This effect only manages external browser subscriptions.
  useEffect(() => {
    const intervalId = window.setInterval(
      () => void checkForNewPosts(),
      CHECK_INTERVAL_MS,
    );

    function handleVisibilityChange() {
      if (document.visibilityState === "visible") {
        void checkForNewPosts();
      }
    }

    document.addEventListener("visibilitychange", handleVisibilityChange);
    window.addEventListener("focus", handleVisibilityChange);

    return () => {
      window.clearInterval(intervalId);
      document.removeEventListener("visibilitychange", handleVisibilityChange);
      window.removeEventListener("focus", handleVisibilityChange);
    };
  }, [checkForNewPosts]);

  function loadNewPosts() {
    if (isPending) return;
    startTransition(() => {
      router.refresh();
    });
  }

  if (!newPostsAvailable) return null;

  return (
    <div className="sticky top-2 z-30 mx-auto flex w-fit max-w-[calc(100%-1rem)] justify-center">
      <button
        type="button"
        onClick={loadNewPosts}
        disabled={isPending}
        aria-live="polite"
        className="inline-flex items-center gap-2 rounded-full border border-[#6ED5C4]/60 bg-[#302044] px-4 py-2.5 text-sm font-bold text-white shadow-[0_8px_24px_rgba(20,12,32,0.24)] transition hover:-translate-y-0.5 hover:bg-[#403052] disabled:cursor-wait disabled:opacity-80"
      >
        <span
          aria-hidden="true"
          className={`h-2 w-2 rounded-full bg-[#6ED5C4] ${
            isPending ? "animate-pulse" : ""
          }`}
        />
        {isPending ? "Loading new posts…" : "New posts available · View now"}
      </button>
    </div>
  );
}
