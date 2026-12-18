
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import type { Metadata } from "next";

import { getPublicSocialPostMetadata } from "@/lib/social/post-metadata";
import { getSocialPostById } from "@/lib/social/post-detail";

import SocialPostBookmark from "@/app/_components/community/SocialPostBookmark";
import SocialPostReactions from "@/app/_components/community/SocialPostReactions";
import SocialPostContent from "@/app/_components/community/SocialPostContent";
import SocialPostCardShell from "@/app/_components/community/SocialPostCardShell";
import SocialPostAuthorHeader from "@/app/_components/community/SocialPostAuthorHeader";
import SocialPostActionBar from "@/app/_components/community/SocialPostActionBar";
import SocialPostComments from "@/app/_components/community/SocialPostComments";
import SocialQuestionThread from "@/app/_components/community/SocialQuestionThread";
import SocialPostShare from "@/app/_components/community/SocialPostShare";
import SocialReportButton from "@/app/_components/community/SocialReportButton";

type PostPageProps = {
  params: Promise<{ postId: string }>;
};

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

  return (
    <main className="relative isolate left-1/2 min-h-[calc(100dvh-64px)] w-screen -translate-x-1/2 bg-[#0B1118] px-3 py-5 text-[#E8EEF6] sm:px-5 sm:py-7">
      <div className="relative z-10 mx-auto w-full max-w-3xl space-y-5">
        <Link
          href="/"
          className="inline-flex min-h-10 items-center gap-2 rounded-xl border border-[#344254] bg-[#18212D] px-3 py-2 text-sm font-semibold text-[#CBD5E1] transition hover:border-[#3987FF]/50 hover:text-[#7DB2FF] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#3987FF] focus-visible:ring-offset-2 focus-visible:ring-offset-[#0B1118]"
        >
          <ArrowLeft className="h-4 w-4" />
          Back to feed
        </Link>

        <SocialPostCardShell variant="detail">
          <div className="relative min-w-0 p-3 sm:p-5 lg:p-6">
            <SocialPostAuthorHeader
              authorName={authorName}
              username={post.author.username}
              imageUrl={post.author.imageUrl}
              postDate={post.publishedAt ?? post.createdAt}
              visibility={post.visibility}
              variant="detail"
            />

            <SocialPostContent
              postId={post.id}
              content={post.content ?? ""}
              media={post.media}
              emptyMessage
            />
          </div>

          <SocialPostActionBar variant="detail">
            <div className="col-start-1 row-start-1 flex min-w-0 items-center">
              <SocialPostReactions
                postId={post.id}
                reactionCount={post.reactionCount}
                viewerReaction={post.viewerReaction}
                isAuthenticated={viewer.isAuthenticated}
                canParticipate={viewer.canParticipate}
              />
            </div>

            <div className="col-start-2 row-start-1 flex min-w-0 items-center">
              <SocialPostComments
                postId={post.id}
                postAuthorId={post.author.id}
                currentUserId={viewer.id}
                commentCount={post.commentCount}
                commentsEnabled={post.commentsEnabled}
                isAuthenticated={viewer.isAuthenticated}
                canParticipate={viewer.canParticipate}
              />
            </div>

            <div className="col-start-3 row-start-1 flex min-w-0 items-center">
              <SocialPostShare
                postId={post.id}
                initialShareCount={post.shareCount ?? 0}
                isAuthenticated={viewer.isAuthenticated}
                canParticipate={viewer.canParticipate}
              />
            </div>

            <div className="col-start-4 row-start-1 flex min-w-0 items-center">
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
          </SocialPostActionBar>
        </SocialPostCardShell>
      </div>
    </main>
  );
}
