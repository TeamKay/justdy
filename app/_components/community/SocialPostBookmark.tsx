
"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Bookmark } from "lucide-react";
import { toast } from "sonner";

import { setSocialPostBookmark } from "@/app/actions/social-bookmark";

type SocialPostBookmarkProps = {
  postId: string;
  isBookmarked: boolean;
  isAuthenticated: boolean;
  canParticipate: boolean;
};

export default function SocialPostBookmark({
  postId,
  isBookmarked,
  isAuthenticated,
  canParticipate,
}: SocialPostBookmarkProps) {
  const router = useRouter();

  const [bookmarked, setBookmarked] = useState(isBookmarked);
  const [pending, setPending] = useState(false);

  async function handleBookmark() {
    if (!isAuthenticated) {
      toast.error("Please sign in to save posts.");
      return;
    }

    if (!canParticipate || pending) return;

    const nextState = !bookmarked;

    setPending(true);

    try {
      const result = await setSocialPostBookmark(postId, nextState);

      if (!result.success) {
        toast.error(result.error);
        return;
      }

      setBookmarked(nextState);

      toast.success(
        nextState ? "Post saved successfully." : "Post removed from saved posts.",
      );

      router.refresh();
    } catch {
      toast.error("Unable to update your saved posts. Please try again.");
    } finally {
      setPending(false);
    }
  }

  return (
    <button
      type="button"
      onClick={handleBookmark}
      disabled={pending || (isAuthenticated && !canParticipate)}
      aria-label={bookmarked ? "Remove saved post" : "Save post"}
      aria-pressed={bookmarked}
      title={bookmarked ? "Saved" : "Save post"}
      className={`flex h-10 w-10 items-center justify-center rounded-full transition hover:bg-[#147D72]/10 disabled:cursor-not-allowed disabled:opacity-50 ${
        bookmarked ? "text-[#f8f8f8]" : "text-[#f8fafc]"
      }`}
    >
      <Bookmark
        className="h-5 w-5"
        fill={bookmarked ? "currentColor" : "none"}
      />
    </button>
  );
}
