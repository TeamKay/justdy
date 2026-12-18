import type { ReactNode } from "react";

type SocialPostCardShellProps = {
  variant: "feed" | "detail";
  children: ReactNode;
};

/**
 * Shared outer post-card surface used by the community feed and post detail.
 * Keep page-specific content and interactions inside this shell.
 */
export default function SocialPostCardShell({
  variant,
  children,
}: SocialPostCardShellProps) {
  const className =
    variant === "feed"
      ? "group relative overflow-hidden rounded-2xl border border-[#344254] bg-[#18212D] text-[#E8EEF6] shadow-sm transition-colors duration-200 hover:border-[#3987FF]/50"
      : "group relative overflow-hidden rounded-2xl border border-[#344254] bg-[#18212D] text-[#E8EEF6] shadow-sm";

  return <article className={className}>{children}</article>;
}
