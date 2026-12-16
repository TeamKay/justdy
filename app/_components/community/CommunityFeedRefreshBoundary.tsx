"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";

export default function CommunityFeedRefreshBoundary({
  children,
  refreshKey,
}: {
  children: ReactNode;
  /** Changes when the server returns a different feed (new post or changed feed size). */
  refreshKey: string;
}) {
  const [refreshing, setRefreshing] = useState(false);
  const refreshKeyAtStart = useRef(refreshKey);
  const fallbackTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    function handlePostPublished() {
      refreshKeyAtStart.current = refreshKey;
      setRefreshing(true);

      // Repeated publish events reuse one indicator and one fallback timer.
      if (fallbackTimer.current) clearTimeout(fallbackTimer.current);
      fallbackTimer.current = setTimeout(() => {
        setRefreshing(false);
        fallbackTimer.current = null;
      }, 12000);
    }

    window.addEventListener("justdy:post-published", handlePostPublished);

    return () => {
      window.removeEventListener("justdy:post-published", handlePostPublished);
      if (fallbackTimer.current) clearTimeout(fallbackTimer.current);
    };
  }, [refreshKey]);

  useEffect(() => {
    if (!refreshing || refreshKey === refreshKeyAtStart.current) return;

    setRefreshing(false);
    if (fallbackTimer.current) {
      clearTimeout(fallbackTimer.current);
      fallbackTimer.current = null;
    }
  }, [refreshKey, refreshing]);

  return (
    <div className="relative min-w-0">
      {refreshing && (
        <div
          className="sticky top-0 z-20 mb-3 flex items-center gap-2 rounded-xl border border-[#147D72]/20 bg-white/95 px-4 py-3 text-sm font-medium text-[#302044] shadow-sm backdrop-blur"
          role="status"
          aria-live="polite"
        >
          <span
            aria-hidden="true"
            className="h-4 w-4 shrink-0 animate-spin rounded-full border-2 border-[#147D72]/25 border-t-[#147D72]"
          />
          Updating the community feed with the latest post…
        </div>
      )}
      {children}
    </div>
  );
}
