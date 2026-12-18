import type { ReactNode } from "react";

type SocialPostActionBarProps = {
  children: ReactNode;
  variant?: "feed" | "detail";
};

export default function SocialPostActionBar({ children, variant = "feed" }: SocialPostActionBarProps) {
  const layoutClass = variant === "feed"
    ? "grid min-w-0 grid-cols-[repeat(4,minmax(0,auto))_minmax(0,1fr)] grid-rows-[auto_auto] gap-x-1.5 px-3 py-2.5 sm:gap-x-4 sm:px-5 sm:py-3"
    : "grid w-full grid-cols-[auto_auto_auto_auto_minmax(0,1fr)] grid-rows-[auto_auto] gap-x-1 gap-y-0 px-3 py-3 sm:px-5";

  return (
    <div className={`relative z-10 ${layoutClass} items-center border-t border-[#344254] bg-[#141C27] text-[#CBD5E1] [&_button]:!text-[#CBD5E1] [&_button_svg]:!text-[#CBD5E1] [&_span]:!text-[#CBD5E1]`}>
      {children}
    </div>
  );
}
