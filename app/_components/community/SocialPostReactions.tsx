"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  ThumbsUp,
  Lightbulb,
  Sparkles,
  PartyPopper,
  CircleHelp,
} from "lucide-react";
import { toast } from "sonner";

import {
  toggleSocialPostReaction,
  type SocialReactionType,
} from "@/app/actions/social-reaction";

type SocialPostReactionsProps = {
  postId: string;
  reactionCount: number;
  viewerReaction: string | null;
  isAuthenticated: boolean;
  canParticipate: boolean;
};

const reactionOptions = [
  { type: "LIKE", label: "Like", icon: ThumbsUp },
  { type: "HELPFUL", label: "Helpful", icon: Lightbulb },
  { type: "INSIGHTFUL", label: "Insightful", icon: Sparkles },
  { type: "CELEBRATE", label: "Celebrate", icon: PartyPopper },
  { type: "CURIOUS", label: "Curious", icon: CircleHelp },
] satisfies {
  type: SocialReactionType;
  label: string;
  icon: typeof ThumbsUp;
}[];

export default function SocialPostReactions({
  postId,
  reactionCount,
  viewerReaction,
  isAuthenticated,
  canParticipate,
}: SocialPostReactionsProps) {
  const router = useRouter();

  const backgroundImage =
    "linear-gradient(rgba(13, 18, 25, 0.48), rgba(13, 18, 25, 0.56)), url('/images/justdy-chalkboard-background.webp')";

  const [reaction, setReaction] = useState<SocialReactionType | null>(
    reactionOptions.some((option) => option.type === viewerReaction)
      ? (viewerReaction as SocialReactionType)
      : null,
  );

  const [hasReaction, setHasReaction] = useState(viewerReaction !== null);
  const [count, setCount] = useState(reactionCount);
  const [pending, setPending] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);

  const selectedOption = reactionOptions.find(
    (option) => option.type === reaction,
  );

  const CurrentIcon = selectedOption?.icon ?? ThumbsUp;

  async function handleReaction(type: SocialReactionType) {
    if (!isAuthenticated) {
      toast.error("Please sign in to react to posts.");
      return;
    }

    if (!canParticipate || pending) return;

    setPending(true);

    try {
      const result = await toggleSocialPostReaction(postId, type);

      if (!result.success) {
        toast.error(result.error);
        return;
      }

      if (!hasReaction && result.reaction !== null) {
        setCount((current) => current + 1);
      } else if (hasReaction && result.reaction === null) {
        setCount((current) => Math.max(0, current - 1));
      }

      setReaction(result.reaction);
      setHasReaction(result.reaction !== null);
      setMenuOpen(false);

      router.refresh();
    } catch {
      toast.error("Unable to update your reaction. Please try again.");
    } finally {
      setPending(false);
    }
  }

  return (
    <div className="flex min-w-0 items-center gap-2">
      <div className="relative">
        <button
          type="button"
          onClick={() => {
            if (!isAuthenticated) {
              toast.error("Please sign in to react to posts.");
              return;
            }

            if (!canParticipate) return;

            setMenuOpen((open) => !open);
          }}
          disabled={pending || (isAuthenticated && !canParticipate)}
          aria-label="Choose a reaction"
          aria-expanded={menuOpen}
          className="flex h-10 items-center gap-2 rounded-lg px-2 transition hover:bg-[#1c2734eb] disabled:opacity-50"
        >
          <CurrentIcon
            className={`h-5 w-5 ${
              reaction ? "text-[#8AD7C5]" : "text-[#F1F0EC]"
            }`}
          />

          <span className="text-sm font-medium text-[#F1F0EC]">
            ({count})
          </span>
        </button>

        {menuOpen && (
          <div
            className="absolute bottom-full left-0 z-30 mb-2 flex items-center gap-1 rounded-lg border border-[#8AD7C5]/25 bg-[#101923]/95 p-2 shadow-xl shadow-black/40 backdrop-blur-xl"
            style={{ backgroundImage }}
          >
            {reactionOptions.map((option) => {
              const Icon = option.icon;
              const selected = reaction === option.type;

              return (
                <button
                  key={option.type}
                  type="button"
                  title={option.label}
                  aria-label={option.label}
                  aria-pressed={selected}
                  disabled={pending}
                  onClick={() => handleReaction(option.type)}
                  className={`flex h-10 w-10 items-center justify-center rounded-full transition hover:-translate-y-1 hover:bg-[#8AD7C5]/15 ${
                    selected
                      ? "bg-[#8AD7C5]/20 text-[#8AD7C5]"
                      : "text-[#D5DDE0]"
                  }`}
                >
                  <Icon className="h-5 w-5" />
                </button>
              );
            })}
          </div>
        )}
      </div>

      {!isAuthenticated && (
        <Link
          href="/auth?mode=signin"
          className="text-xs font-semibold text-[#8AD7C5] hover:underline"
        >
          Sign in to react
        </Link>
      )}
    </div>
  );
}
