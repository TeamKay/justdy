
"use client";

import { useState } from "react";
import { CornerUpRight, Forward, Share2 } from "lucide-react";
import { toast } from "sonner";

import { recordSocialPostShare } from "@/app/actions/social-share";

type SocialPostShareProps = {
  postId: string;
  isAuthenticated: boolean;
  canParticipate: boolean;
  initialShareCount: number;
};

export default function SocialPostShare({
  postId,
  isAuthenticated,
  canParticipate,
  initialShareCount,
}: SocialPostShareProps) {
  const [pending, setPending] = useState(false);
  const [shareCount, setShareCount] = useState(initialShareCount);

  async function handleShare() {
    if (pending) return;

    setPending(true);

    try {
      const shareUrl = `${window.location.origin}/post/${encodeURIComponent(postId)}`;

      let shared = false;

      if (navigator.share) {
        try {
          await navigator.share({
            title: "Justdy Learning Community",
            text: "Check out this learning community post on Justdy.",
            url: shareUrl,
          });

          shared = true;
        } catch (error) {
          if (
            error instanceof DOMException &&
            error.name === "AbortError"
          ) {
            return;
          }

          toast.error("Unable to open the sharing menu.");
          return;
        }
      } else {
        if (!navigator.clipboard?.writeText) {
          toast.error("Copying links is not supported in this browser.");
          return;
        }

        await navigator.clipboard.writeText(shareUrl);
        shared = true;
        toast.success("Post link copied to clipboard.");
      }

      if (shared && isAuthenticated && canParticipate) {
        const result = await recordSocialPostShare(postId);

        if (!result.success) {
          toast.error(result.error);
          return;
        }

        setShareCount((count) => count + 1);
      }
    } catch {
      toast.error("Unable to share this post. Please try again.");
    } finally {
      setPending(false);
    }
  }

  return (
    <button
      type="button"
      onClick={handleShare}
      disabled={pending}
      aria-label={`Share post. ${shareCount} shares`}
      title={`${shareCount} shares`}
      className="inline-flex h-10 items-center justify-center gap-1.5 rounded-full px-2 text-[#ffffff] transition hover:bg-[#147D72]/10 hover:text-[#147D72] disabled:cursor-not-allowed disabled:opacity-50"
    >
      <Share2 className="h-5 w-5" />
      <span className="min-w-[1ch] text-sm font-semibold tabular-nums">
        ({shareCount})
      </span>
    </button>
  );
}
