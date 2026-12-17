
import Image from "next/image";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft, Globe, MessageCircle } from "lucide-react";
import type { Metadata } from "next";
import type { CSSProperties } from "react";
import { getPublicSocialPostMetadata } from "@/lib/social/post-metadata";
import SocialPostBookmark from "@/app/_components/community/SocialPostBookmark";
import SocialPostReactions from "@/app/_components/community/SocialPostReactions";
import SocialPostVideoPlayer from "@/app/_components/community/SocialPostVideoPlayer";
import SocialPostComments from "@/app/_components/community/SocialPostComments";
import SocialQuestionThread from "@/app/_components/community/SocialQuestionThread";
import SocialPostShare from "@/app/_components/community/SocialPostShare";
import { getSocialPostById } from "@/lib/social/post-detail";
import { getSocialPostText } from "@/lib/social/rich-text";
import SocialReportButton from "@/app/_components/community/SocialReportButton";

type PostPageProps = {
  params: Promise<{ postId: string }>;
};

function formatPostDate(date: Date | string) {
  return new Intl.DateTimeFormat("en", {
    dateStyle: "medium",
    timeStyle: "short",
  }).format(new Date(date));
}

function formatRelativeTime(date: Date | string) {
  const seconds = Math.floor(
    (Date.now() - new Date(date).getTime()) / 1000,
  );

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


function getInitials(name: string) {
  return (
    name
      .trim()
      .split(/\s+/)
      .slice(0, 2)
      .map((part) => part[0]?.toUpperCase() ?? "")
      .join("") || "J"
  );
}

export async function generateMetadata({
  params,
}: PostPageProps): Promise<Metadata> {
  const { postId } = await params;
  const post = await getPublicSocialPostMetadata(postId);

  if (!post) {
  return {
    title: "Post not available | Justdy",
    description: "This post is unavailable or is not publicly accessible.",
    openGraph: {
      type: "website",
      siteName: "Justdy",
      title: "Post not available | Justdy",
      description:
        "This post is unavailable or is not publicly accessible.",
    },
    twitter: {
      card: "summary",
      title: "Post not available | Justdy",
      description:
        "This post is unavailable or is not publicly accessible.",
    },
    robots: {
      index: false,
      follow: false,
    },
  };
}

  const baseUrl =
    process.env.NEXT_PUBLIC_APP_URL || "http://localhost:3000";

  const imageUrl = post.image
    ? new URL(
        `/api/social/post-preview/${encodeURIComponent(postId)}`,
        baseUrl,
      ).toString()
    : new URL(
        `/api/social/post-preview-fallback/${encodeURIComponent(postId)}`,
        baseUrl,
      ).toString();

  const postUrl = new URL(
    `/post/${encodeURIComponent(postId)}`,
    baseUrl,
  ).toString();

  return {
    title: post.title,
    description: post.description,
    openGraph: {
      type: "article",
      siteName: "Justdy",
      title: post.title,
      description: post.description,
      url: postUrl,
      images: [
        {
          url: imageUrl,
          width: 1200,
          height: 630,
          alt: `${post.authorName} on Justdy`,
        },
      ],
    },
    twitter: {
      card: "summary_large_image",
      title: post.title,
      description: post.description,
      images: [imageUrl],
    },
    robots: {
      index: true,
      follow: true,
    },
  };
}


export default async function SocialPostDetailPage({
  params,
}: PostPageProps) {
  const { postId } = await params;
  const { post, viewer } = await getSocialPostById(postId);

  if (!post) {
    notFound();
  }

  const authorName =
    post.author.displayName ||
    post.author.name ||
    "Justdy member";

  const postText = getSocialPostText(post.content ?? "");

  return (
    <div
      className="relative isolate left-1/2 min-h-[calc(100dvh-64px)] w-screen -translate-x-1/2 overflow-hidden bg-[#000000] bg-cover bg-center bg-fixed bg-no-repeat px-3 py-5 sm:px-5 sm:py-7"
     
    >
      <div className="relative z-10 mx-auto h-[calc(100dvh-104px)] max-h-[calc(100dvh-104px)] max-w-3xl space-y-5 overflow-y-auto overscroll-contain scroll-smooth px-1 pb-6 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden sm:h-[calc(100dvh-120px)] sm:max-h-[calc(100dvh-120px)]">
      <Link
        href="/"
        className="inline-flex items-center gap-2 rounded-lg border border-white/10 bg-transparent px-3 py-2 text-sm font-semibold text-[#D5DDE0] transition hover:border-[#8AD7C5]/40 hover:text-[#8A6417]"
      >
        <ArrowLeft className="h-4 w-4" />
        Back to feed
      </Link>

      <article
        className="group relative isolate overflow-hidden border border-[#D8C57E]/70 text-[#292719] transition-transform duration-300 hover:-translate-y-0.5"
      
      >
        <div className="relative p-4 sm:p-5 lg:p-6">
         <div className="flex items-center gap-3">
  {post.author.username ? (
    <Link
      href={`/profile/${encodeURIComponent(post.author.username)}`}
      aria-label={`View ${authorName}'s profile`}
      className="shrink-0 rounded-full focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#147D72]"
    >
      {post.author.imageUrl ? (
        <Image
          src={post.author.imageUrl}
          alt={authorName}
          width={48}
          height={48}
          unoptimized
          className="h-12 w-12 rounded-full object-cover"
        />
      ) : (
        <div className="flex h-12 w-12 items-center justify-center rounded-full bg-[#292719]/10 text-sm font-bold text-[#8A6417]">
          {getInitials(authorName)}
        </div>
      )}
    </Link>
  ) : post.author.imageUrl ? (
    <Image
      src={post.author.imageUrl}
      alt={authorName}
      width={48}
      height={48}
      unoptimized
      className="h-12 w-12 rounded-full object-cover"
    />
  ) : (
    <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-[#292719]/10 text-sm font-bold text-[#8A6417]">
      {getInitials(authorName)}
    </div>
  )}

  <div className="min-w-0">
    {post.author.username ? (
      <Link
        href={`/profile/${encodeURIComponent(post.author.username)}`}
        className="block truncate text-sm font-bold text-[#292719] transition hover:text-[#8A6417]"
      >
        {authorName}
      </Link>
    ) : (
      <p className="truncate text-sm font-bold text-[#292719]">
        {authorName}
      </p>
    )}

    <div className="mt-1 flex items-center gap-2 text-xs text-[#625A3C]">
      <time
        dateTime={(post.publishedAt ?? post.createdAt).toISOString()}
        title={formatPostDate(post.publishedAt ?? post.createdAt)}
      >
        {formatRelativeTime(post.publishedAt ?? post.createdAt)}
      </time>

      {post.visibility === "PUBLIC" && (
        <>
          <span aria-hidden="true">·</span>
          <Globe
            className="h-3.5 w-3.5 text-[#8A6417]"
            aria-label="Public post"
          />
        </>
      )}
    </div>
  </div>
</div>

          {postText.trim() && (
            <div className="mt-5 whitespace-pre-wrap break-words text-[18px] font-semibold leading-8 tracking-tight text-[#292719] [font-family:Comic_Sans_MS,Segoe_Print,Bradley_Hand,cursive] sm:text-[20px]">
              {postText}
            </div>
          )}

          {post.media.length > 0 && (
            <div className="mt-5 space-y-3">
              {post.media.map((media) => (
                <div
                  key={media.id}
                  className="overflow-hidden rounded-lg border border-[#8A6417]/20 bg-[#FFF8DE] shadow-[0_4px_12px_rgba(41,39,25,0.14)]"
                >
                  {media.type === "VIDEO" ? (
                   <SocialPostVideoPlayer
                      key={media.id}
                      postId={post.id}
                      src={media.url}
                      preload="metadata"
                      className="max-h-[600px] w-full object-contain"
                    />
                  ) : (
                    <Image
                      src={media.url}
                      alt={media.fileName || "Community post image"}
                      width={1200}
                      height={900}
                      unoptimized
                      className="max-h-[600px] w-full object-contain"
                    />
                  )}
                </div>
              ))}
            </div>
          )}

          {!postText.trim() && post.media.length === 0 && (
            <p className="mt-5 text-sm italic text-[#625A3C]">
              This post has no text or attached media.
            </p>
          )}
        </div>
<div
          className="grid w-full grid-cols-[auto_auto_auto_auto_minmax(0,1fr)] grid-rows-[auto_auto] items-center gap-x-1 gap-y-0 border-t border-[#8A6417]/25 bg-[#EEDB91]/80 px-3 py-2.5 text-[#292719] shadow-[inset_0_1px_0_rgba(255,255,255,0.18)] [&_button]:!text-[#292719] [&_button_svg]:!text-[#292719] [&_span]:!text-[#292719] sm:px-5"
         
        >
          <div className="col-start-1 row-start-1 flex min-w-0 items-center [&_button]:!text-[#292719] [&_button_svg]:!text-[#292719] [&_span]:!text-[#292719]">
            <SocialPostReactions
              postId={post.id}
              reactionCount={post.reactionCount}
              viewerReaction={post.viewerReaction}
              isAuthenticated={viewer.isAuthenticated}
              canParticipate={viewer.canParticipate}
            />
          </div>

          <SocialPostComments
            postId={post.id}
            postAuthorId={post.author.id}
            currentUserId={viewer.id}
            commentCount={post.commentCount}
            commentsEnabled={post.commentsEnabled}
            isAuthenticated={viewer.isAuthenticated}
            canParticipate={viewer.canParticipate}
          />

          <div className="col-start-3 row-start-1 flex items-center [&_button]:!text-[#292719] [&_button_svg]:!text-[#292719] [&_span]:!text-[#292719]">
            <SocialPostShare
              postId={post.id}
              initialShareCount={post.shareCount ?? 0}
              isAuthenticated={viewer.isAuthenticated}
              canParticipate={viewer.canParticipate}
            />
          </div>

          <div className="col-start-4 row-start-1 flex items-center [&_button]:!text-[#292719] [&_button_svg]:!text-[#292719]">
            {viewer.id !== post.author.id && (
              <SocialReportButton
                targetType="POST"
                targetId={post.id}
                isAuthenticated={viewer.isAuthenticated}
                canParticipate={viewer.canParticipate}
              />
            )}
            <SocialPostBookmark
              postId={post.id}
              isBookmarked={post.isBookmarked}
              isAuthenticated={viewer.isAuthenticated}
              canParticipate={viewer.canParticipate}
            />
          </div>

          {post.postType === "QUESTION" && (
            <SocialQuestionThread
              postId={post.id}
              isAuthenticated={viewer.isAuthenticated}
              canParticipate={viewer.canParticipate}
            />
          )}
        </div>
      </article>
      </div>
    </div>
  );
}
