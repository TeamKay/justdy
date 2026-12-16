
import Image from "next/image";
import Link from "next/link";
import { Bookmark, BookOpen } from "lucide-react";

import SocialPostBookmark from "@/app/_components/community/SocialPostBookmark";
import SocialPostReactions from "@/app/_components/community/SocialPostReactions";
import SocialPostComments from "@/app/_components/community/SocialPostComments";
import SocialPostVideoPlayer from "@/app/_components/community/SocialPostVideoPlayer";
import { getSavedSocialPosts } from "@/lib/social/saved-posts";
import { getSocialFeedViewer } from "@/lib/social/feed";
import { getSocialPostText } from "@/lib/social/rich-text";

function formatPostDate(date: Date | string) {
  return new Intl.DateTimeFormat("en", {
    dateStyle: "medium",
    timeStyle: "short",
  }).format(new Date(date));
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

export default async function SavedPostsPage() {
  const [result, viewer] = await Promise.all([
    getSavedSocialPosts(),
    getSocialFeedViewer(),
  ]);

  if (!result.authenticated) {
    return (
      <section className="mx-auto max-w-3xl rounded-2xl border border-[#302044]/10 bg-white p-8 text-center shadow-sm">
        <Bookmark className="mx-auto h-10 w-10 text-[#147D72]" />

        <h1 className="mt-4 text-2xl font-extrabold text-[#302044]">
          Your saved posts
        </h1>

        <p className="mt-3 text-sm leading-6 text-[#655B70]">
          Sign in to access the posts you have saved.
        </p>

        <Link
          href="/auth?mode=signin"
          className="mt-5 inline-flex rounded-xl bg-[#147D72] px-5 py-3 text-sm font-bold text-white hover:bg-[#10685F]"
        >
          Sign in
        </Link>
      </section>
    );
  }

  if (!result.eligible) {
    return (
      <section className="mx-auto max-w-3xl rounded-2xl border border-[#302044]/10 bg-white p-8 text-center shadow-sm">
        <Bookmark className="mx-auto h-10 w-10 text-[#147D72]" />
        <h1 className="mt-4 text-2xl font-extrabold text-[#302044]">
          Saved posts are unavailable
        </h1>
        <p className="mt-3 text-sm leading-6 text-[#655B70]">
          {result.participationMessage ||
            "Your account is not currently eligible to access saved posts."}
        </p>
      </section>
    );
  }

  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <header className="rounded-2xl border border-[#302044]/10 bg-white p-6 shadow-sm">
        <div className="flex items-center gap-3">
          <div className="rounded-xl bg-[#147D72]/10 p-3">
            <Bookmark className="h-6 w-6 text-[#147D72]" />
          </div>

          <div>
            <h1 className="text-2xl font-extrabold text-[#302044]">
              Saved posts
            </h1>

            <p className="mt-1 text-sm text-[#655B70]">
              Keep useful lessons, discussions and ideas close at hand.
            </p>
          </div>
        </div>

        <p className="mt-5 text-sm font-semibold text-[#91889A]">
          {result.posts.length}{" "}
          {result.posts.length === 1 ? "saved post" : "saved posts"}
        </p>
      </header>

      {result.posts.length === 0 ? (
        <section className="rounded-2xl border border-dashed border-[#302044]/20 bg-white px-6 py-14 text-center">
          <BookOpen className="mx-auto h-10 w-10 text-[#91889A]" />

          <h2 className="mt-4 text-lg font-bold text-[#302044]">
            No saved posts yet
          </h2>

          <p className="mx-auto mt-2 max-w-md text-sm leading-6 text-[#655B70]">
            When you find a useful lesson, discussion or learning resource,
            select the bookmark icon to save it here.
          </p>

          <Link
            href="/"
            className="mt-5 inline-flex rounded-xl bg-[#147D72] px-5 py-3 text-sm font-bold text-white transition hover:bg-[#10685F]"
          >
            Explore community posts
          </Link>
        </section>
      ) : (
        <div className="space-y-5">
          {result.posts.map((post) => {
            const authorName =
              post.author.displayName ||
              post.author.name ||
              "Justdy member";

            const postText = getSocialPostText(post.content ?? "");

            return (
              <article
                key={post.id}
                className="overflow-hidden rounded-2xl border border-[#302044]/10 bg-white shadow-sm"
              >
                <div className="p-4 sm:p-5">
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex min-w-0 items-center gap-3">
                      {post.author.imageUrl ? (
                        <Image
                          src={post.author.imageUrl}
                          alt={authorName}
                          width={44}
                          height={44}
                          unoptimized
                          className="h-11 w-11 rounded-full object-cover"
                        />
                      ) : (
                        <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-[#147D72]/10 text-sm font-bold text-[#147D72]">
                          {getInitials(authorName)}
                        </div>
                      )}

                      <div className="min-w-0">
                        <p className="truncate text-sm font-bold text-[#302044]">
                          {authorName}
                        </p>

                        {post.author.username && (
                          <p className="text-xs text-[#91889A]">
                            @{post.author.username}
                          </p>
                        )}

                        <p className="mt-1 text-xs text-[#91889A]">
                          Published {formatPostDate(
                            post.publishedAt ?? post.createdAt,
                          )}
                        </p>
                      </div>
                    </div>

                    <div className="flex shrink-0 items-center gap-1 rounded-full bg-[#147D72]/10 px-2.5 py-1 text-xs font-semibold text-[#147D72]">
                      <Bookmark className="h-3.5 w-3.5" />
                      Saved
                    </div>
                  </div>

                  {postText && (
                    <div className="mt-4 whitespace-pre-wrap break-words text-sm leading-7 text-[#302044]">
                      {postText}
                    </div>
                  )}

                  {post.media.length > 0 && (
                    <div className="mt-4 space-y-3">
                      {post.media.map((media) => (
                        <div
                          key={media.id}
                          className="overflow-hidden rounded-xl bg-[#F7F8FC]"
                        >
                          {media.type === "VIDEO" ? (
                           <SocialPostVideoPlayer
                              key={media.id}
                              postId={post.id}
                              src={media.url}
                              preload="metadata"
                              className="max-h-[480px] w-full object-contain"
                            />
                          ) : (
                            <Image
                              src={media.url}
                              alt={media.fileName || "Saved community post image"}
                              width={900}
                              height={700}
                              unoptimized
                              className="max-h-[480px] w-full object-contain"
                            />
                          )}
                        </div>
                      ))}
                    </div>
                  )}

                  <p className="mt-4 text-xs text-[#91889A]">
                    Saved on {formatPostDate(post.bookmarkedAt)}
                  </p>
                </div>

                <div className="grid grid-cols-[minmax(0,1fr)_auto_auto] items-center gap-x-3 gap-y-3 border-t border-[#302044]/10 bg-[#FCFBFD] px-4 py-3 sm:px-5">
                  <SocialPostReactions
                    postId={post.id}
                    reactionCount={post.reactionCount}
                    viewerReaction={post.viewerReaction}
                    isAuthenticated={viewer.isAuthenticated}
                    canParticipate={viewer.canParticipate}
                  />

                  <SocialPostComments
                    postId={post.id}
                    postAuthorId={post.author.id}
                    currentUserId={viewer.id}
                    commentCount={post.commentCount}
                    commentsEnabled={post.commentsEnabled}
                    isAuthenticated={viewer.isAuthenticated}
                    canParticipate={viewer.canParticipate}
                  />

                  <SocialPostBookmark
                    postId={post.id}
                    isBookmarked={post.isBookmarked}
                    isAuthenticated={viewer.isAuthenticated}
                    canParticipate={viewer.canParticipate}
                  />
                </div>
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
}
