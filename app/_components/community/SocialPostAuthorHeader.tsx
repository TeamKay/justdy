
import Image from "next/image";
import Link from "next/link";
import { Globe, Lock, Users } from "lucide-react";
import type { ReactNode } from "react";

type SocialPostAuthorHeaderProps = {
  authorName: string;
  username?: string | null;
  imageUrl?: string | null;
  postDate: Date | string;
  visibility?: "PUBLIC" | "FOLLOWERS" | "ONLY_ME" | string | null;
  subjectName?: string | null;
  variant?: "feed" | "detail";
  rightActions?: ReactNode;
};

function getInitials(name: string) {
  return (
    name.trim().split(/\s+/).slice(0, 2)
      .map((part) => part[0]?.toUpperCase() ?? "")
      .join("") || "J"
  );
}

function formatPostDate(date: Date | string) {
  return new Intl.DateTimeFormat("en", {
    dateStyle: "medium",
    timeStyle: "short",
  }).format(new Date(date));
}

function formatRelativeTime(date: Date | string) {
  const seconds = Math.floor(
    (Date.now() - new Date(date).getTime()) / 1000
  );

  if (seconds < 0) return "Just now";
  if (seconds < 60) return "Just now";

  if (seconds < 3600) {
    const minutes = Math.floor(seconds / 60);
    return `${minutes} minute${minutes === 1 ? "" : "s"} ago`;
  }

  if (seconds < 86400) {
    const hours = Math.floor(seconds / 3600);
    return `${hours} hour${hours === 1 ? "" : "s"} ago`;
  }

  if (seconds < 604800) {
    const days = Math.floor(seconds / 86400);
    return `${days} day${days === 1 ? "" : "s"} ago`;
  }

  if (seconds < 2592000) {
    const weeks = Math.floor(seconds / 604800);
    return `${weeks} week${weeks === 1 ? "" : "s"} ago`;
  }

  if (seconds < 31536000) {
    const months = Math.floor(seconds / 2592000);
    return `${months} month${months === 1 ? "" : "s"} ago`;
  }

  const years = Math.floor(seconds / 31536000);
  return `${years} year${years === 1 ? "" : "s"} ago`;
}

export default function SocialPostAuthorHeader({
  authorName,
  username,
  imageUrl,
  postDate,
  visibility,
  subjectName,
  variant = "feed",
  rightActions,
}: SocialPostAuthorHeaderProps) {
  const profileHref = username
    ? `/profile/${encodeURIComponent(username)}`
    : null;

  const avatarSize =
    variant === "feed"
      ? "h-11 w-11 sm:h-12 sm:w-12"
      : "h-12 w-12";

  const nameClass =
    variant === "feed"
      ? "block truncate text-[15px] font-bold leading-tight text-[#F1F5F9] transition hover:text-[#7DB2FF] sm:text-base"
      : "block truncate text-sm font-bold text-[#F1F5F9] transition hover:text-[#7DB2FF]";

  const avatar = imageUrl ? (
    <Image
      src={imageUrl}
      alt={authorName}
      width={48}
      height={48}
      unoptimized
      className={`${avatarSize} rounded-full object-cover`}
    />
  ) : (
    <div
      className={`flex ${avatarSize} shrink-0 items-center justify-center rounded-full border border-[#344254] bg-[#263447] text-sm font-extrabold text-[#E8EEF6]`}
      aria-hidden="true"
    >
      {getInitials(authorName)}
    </div>
  );

  const visibilityInfo =
    visibility === "PUBLIC"
      ? { label: "Public", Icon: Globe }
      : visibility === "FOLLOWERS"
        ? { label: "Followers", Icon: Users }
        : visibility === "ONLY_ME"
          ? { label: "Only me", Icon: Lock }
          : null;

  const formattedDate = new Date(postDate);
  const validDate = !Number.isNaN(formattedDate.getTime());

  return (
    <div className="flex items-center justify-between gap-3">
      <div className="flex min-w-0 items-center gap-3">
        {profileHref ? (
          <Link
            href={profileHref}
            aria-label={`View ${authorName}'s profile`}
            className="shrink-0 rounded-full focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#3987FF]"
          >
            {avatar}
          </Link>
        ) : (
          avatar
        )}

        <div className="min-w-0">
          {profileHref ? (
            <Link href={profileHref} className={nameClass}>
              {authorName}
            </Link>
          ) : (
            <p className={nameClass}>{authorName}</p>
          )}

         <div
            className={`mt-1 flex min-w-0 flex-nowrap items-center gap-1.5 overflow-hidden text-[11px] font-medium leading-4 text-[#94A3B8] ${
              variant === "feed" ? "sm:text-xs" : "text-xs"
            }`}
          >
            {/* Post time */}
            {validDate && (
              <time
                dateTime={formattedDate.toISOString()}
                title={formatPostDate(postDate)}
                className="shrink-0 whitespace-nowrap"
              >
                {formatRelativeTime(postDate)}
              </time>
            )}

            {/* Visibility icon */}
            {visibilityInfo && (
              <>
                <span className="shrink-0 text-[#64748B]" aria-hidden="true">
                  ·
                </span>

                <span
                  title={visibilityInfo.label}
                  aria-label={visibilityInfo.label}
                  className="inline-flex shrink-0 items-center text-[#94A3B8]"
                >
                  <visibilityInfo.Icon
                    aria-hidden="true"
                    className="h-3.5 w-3.5"
                  />
                </span>
              </>
            )}

            {/* Subject */}
            {subjectName?.trim() && (
              <>
                <span className="shrink-0 text-[#64748B]" aria-hidden="true">
                  ·
                </span>

                <span
                  title={subjectName}
                  className="min-w-0 truncate font-normal text-[#7DB2FF]"
                >
                  {subjectName}
                </span>
              </>
            )}
          </div>
        </div>
      </div>

      {rightActions && (
        <div className="flex shrink-0 items-center gap-1">
          {rightActions}
        </div>
      )}
    </div>
  );
}
