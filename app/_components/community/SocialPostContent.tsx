import Image from "next/image";
import SocialPostVideoPlayer from "@/app/_components/community/SocialPostVideoPlayer";
import { getSocialPostText } from "@/lib/social/rich-text";
import type { SocialFeedPost } from "@/lib/social/feed";

type SocialPostContentProps = {
  postId: string;
  content: string | null;
  media: SocialFeedPost["media"];
  layout?: "IMAGE_TOP" | "IMAGE_LEFT" | "TEXT_LEFT" | "TEXT_TOP";
  emptyMessage?: boolean;
};

export default function SocialPostContent({
  postId,
  content,
  media,
  layout = "TEXT_TOP",
  emptyMessage = false,
}: SocialPostContentProps) {
  const postContent = content ?? "";
  const postText = getSocialPostText(postContent);
  const hasText = Boolean(postText.trim());
  const hasMedia = media.length > 0;

  const textContent = hasText ? (
    <div className="whitespace-pre-wrap break-words text-[15px] font-medium leading-7 tracking-normal text-[#E2E8F0] sm:text-base">
      {postText}
    </div>
  ) : null;

  const mediaContent = hasMedia ? (
    <div className="flex w-full min-w-0 flex-col gap-3 sm:gap-4">
      {media.map((item) => (
        <div
          key={item.id}
          className="flex w-full min-w-0 items-center justify-center overflow-hidden rounded-xl border border-[#344254] bg-[#101722]"
        >
          {item.type === "VIDEO" ? (
            <SocialPostVideoPlayer
              key={item.id}
              postId={postId}
              src={item.url}
              preload="metadata"
              className="mx-auto block h-auto max-h-140 w-full max-w-full object-contain"
            />
          ) : item.type === "IMAGE" ? (
            <Image
              src={item.url}
              alt={item.fileName || "Community post image"}
              width={1200}
              height={900}
              unoptimized
              sizes="(max-width: 768px) 100vw, 720px"
              className="mx-auto block h-auto max-h-140 w-full max-w-full object-contain"
            />
          ) : (
            <a
              href={item.url}
              target="_blank"
              rel="noopener noreferrer"
              className="flex w-full items-center justify-between gap-3 p-4 text-sm font-semibold text-[#7DB2FF] transition hover:bg-white/5"
            >
              <span className="min-w-0 break-all">
                {item.fileName || "Open attachment"}
              </span>
              <span className="shrink-0 rounded-full bg-[#17443E]/70 px-3 py-1.5 text-xs text-[#7DB2FF]">
                Open file
              </span>
            </a>
          )}
        </div>
      ))}
    </div>
  ) : null;

  if (layout === "IMAGE_LEFT") {
    return (
      <div className="mt-4 grid min-w-0 grid-cols-1 items-start gap-3 md:grid-cols-2">
        {mediaContent}
        {textContent}
      </div>
    );
  }

  if (layout === "TEXT_LEFT") {
    return (
      <div className="mt-4 grid min-w-0 grid-cols-1 items-start gap-3 md:grid-cols-2">
        {textContent}
        {mediaContent}
      </div>
    );
  }

  if (layout === "IMAGE_TOP") {
    return (
      <div className="mt-4 space-y-4">
        {mediaContent}
        {textContent}
      </div>
    );
  }

  return (
    <div className="mt-4 space-y-3">
      {textContent}
      {mediaContent}
      {emptyMessage && !hasText && !hasMedia && (
        <p className="text-sm italic text-[#94A3B8]">
          This post has no text or attached media.
        </p>
      )}
    </div>
  );
}
