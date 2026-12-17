"use client";

import { useEffect, useRef, useState } from "react";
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
  const reactionMenuRef = useRef<HTMLDivElement>(null);

  const [reaction, setReaction] = useState<SocialReactionType | null>(
    reactionOptions.some((option) => option.type === viewerReaction)
      ? (viewerReaction as SocialReactionType)
      : null,
  );

  const [hasReaction, setHasReaction] = useState(viewerReaction !== null);
  const [count, setCount] = useState(reactionCount);
  const [pending, setPending] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);

  useEffect(() => {
    if (!menuOpen) return;

    function handlePointerDown(event: PointerEvent) {
      const target = event.target;

      if (
        target instanceof Node &&
        !reactionMenuRef.current?.contains(target)
      ) {
        setMenuOpen(false);
      }
    }

    document.addEventListener("pointerdown", handlePointerDown);

    return () => {
      document.removeEventListener("pointerdown", handlePointerDown);
    };
  }, [menuOpen]);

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
      <div ref={reactionMenuRef} className="relative">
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
          className="flex h-10 items-center gap-2 rounded-lg px-2 transition hover:bg-[#ced68ce7]"
        >
          <CurrentIcon
            className={`h-5 w-5 ${
              reaction ? "text-[#ffffff]" : "text-[#ffffff]"
            }`}
          />

          <span className="text-sm font-medium text-[#F1F0EC]">
            ({count})
          </span>
        </button>

        {menuOpen && (
          <div
            className="absolute bottom-full left-0 z-30 mb-2 flex items-center gap-1 rounded-xl border border-[#8AD7C5]/35 bg-[#000000] p-1.5 shadow-xl shadow-black/50 backdrop-blur-md"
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
                  className={`flex h-10 w-10 items-center justify-center rounded-lg transition-all duration-150 ${
                    selected
                      ? "bg-[#cfdfdb] shadow-xs"
                      : "bg-white/20 hover:-translate-y-0.5 hover:bg-white/20"
                  }`}
                >
                  <Icon
                    className="h-5 w-5 shrink-0 stroke-[2.25]"
                    stroke={selected ? "#08221D" : "#FFFFFF"}
                    color={selected ? "#08221D" : "#FFFFFF"}
                  />
                </button>
              );
            })}
          </div>
        )}
      </div>

      {!isAuthenticated && (
        <Link
          href="/auth?mode=signin"
          className="text-xs font-semibold text-[#381ba1] hover:underline"
        >
          Sign in to react
        </Link>
      )}
    </div>
  );
}
