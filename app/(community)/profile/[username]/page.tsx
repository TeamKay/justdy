
import Image from "next/image";
import Link from "next/link";
import { notFound } from "next/navigation";
import {
  ArrowLeft,
  FileText,
  Globe,
  MessageCircle,
} from "lucide-react";

import SocialPostReactions from "@/app/_components/community/SocialPostReactions";
import SocialPostComments from "@/app/_components/community/SocialPostComments";
import SocialPostBookmark from "@/app/_components/community/SocialPostBookmark";
import SocialPostShare from "@/app/_components/community/SocialPostShare";
import SocialPostVideoPlayer from "@/app/_components/community/SocialPostVideoPlayer";
import SocialPostDeleteButton from "@/app/_components/community/SocialPostDeleteButton";
import SocialProfileActions from "@/app/_components/community/SocialProfileActions";
import SocialReportButton from "@/app/_components/community/SocialReportButton";

import { getSocialProfilePageData } from "@/lib/social/profile";
import { getSocialPostText } from "@/lib/social/rich-text";

type ProfilePageProps = {
  params: Promise<{ username: string }>;
};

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

function formatRelativeTime(date: Date | string) {
  const seconds = Math.max(
    0,
    Math.floor((Date.now() - new Date(date).getTime()) / 1000),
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

  return new Intl.DateTimeFormat("en", {
    dateStyle: "medium",
  }).format(new Date(date));
}

export default async function SocialProfilePage({
  params,
}: ProfilePageProps) {
  const { username } = await params;
  const data = await getSocialProfilePageData(username);

  if (!data) notFound();

  const { profile, viewer } = data;
  const displayName = profile.displayName || profile.name || "Justdy member";

  return (
    <main className="mx-auto min-h-screen w-full max-w-3xl bg-white pb-28 text-[#171717] sm:my-6 sm:min-h-0 sm:overflow-hidden sm:rounded-2xl sm:border sm:border-slate-200 sm:shadow-xl">
      {/* Cover and overlapping profile identity */}
      <section className="relative bg-white">
        <div className="relative h-28 bg-black sm:h-36">
          <Link
            href="/"
            aria-label="Back to community"
            className="absolute left-4 top-4 z-10 inline-flex h-9 w-9 items-center justify-center rounded-full text-white transition hover:bg-white/15"
          >
            <ArrowLeft className="h-5 w-5" />
          </Link>
        </div>

        <div className="relative rounded-t-2xl bg-white px-4 pb-4 pt-0 sm:px-6">
          <div className="-mt-10 flex justify-center sm:justify-start">
            <div className="flex h-20 w-20 items-center justify-center overflow-hidden rounded-full border-4 border-white bg-[#0878F9] text-2xl font-bold text-white shadow-sm sm:h-24 sm:w-24">
              {profile.imageUrl ? (
                <Image
                  src={profile.imageUrl}
                  alt={displayName}
                  width={112}
                  height={112}
                  unoptimized
                  className="h-full w-full object-cover"
                />
              ) : (
                getInitials(displayName)
              )}
            </div>
          </div>

          <div className="mt-2 text-center sm:mt-[-3.5rem] sm:pl-28 sm:text-left">
            <h1 className="text-lg font-bold leading-6 text-black sm:text-xl">
              {displayName}
            </h1>
            <p className="text-xs text-slate-500">@{profile.username}</p>
          </div>

          <div className="mx-auto mt-4 grid max-w-md grid-cols-3 divide-x divide-slate-200 sm:mt-5">
            <div className="text-center">
              <p className="text-sm font-semibold text-black">{data.postsCount}</p>
              <p className="text-[11px] text-slate-500">Posts</p>
            </div>
            <div className="text-center">
              <p className="text-sm font-semibold text-black">{data.followersCount}</p>
              <p className="text-[11px] text-slate-500">Followers</p>
            </div>
            <div className="text-center">
              <p className="text-sm font-semibold text-black">{data.followingCount}</p>
              <p className="text-[11px] text-slate-500">Following</p>
            </div>
          </div>

          {profile.bio && (
            <p className="mt-4 whitespace-pre-wrap break-words text-left text-xs leading-[1.55] text-slate-700">
              {profile.bio}
            </p>
          )}

          <div className="mt-4 flex flex-col gap-2 sm:max-w-md sm:flex-row">
            <div className="min-w-0 flex-1 [&_button]:!w-full">
              <SocialProfileActions
                profileId={profile.id}
                username={profile.username}
                isOwner={data.isOwner}
                isAuthenticated={viewer.isAuthenticated}
                canParticipate={viewer.canParticipate}
                canFollow={data.canFollow}
                canCancelRequest={data.canCancelRequest}
                canUnfollow={data.canUnfollow}
                incomingRequests={data.incomingRequests}
              />
            </div>
          </div>
        </div>
      </section>

      <div className="h-2.5 bg-slate-100" />

      <section className="bg-white">
        <div className="flex h-10 items-stretch border-b border-slate-200 px-4">
          <div className="relative flex min-w-0 flex-1 items-center justify-center border-b-2 border-[#0878F9] text-xs font-semibold text-[#0878F9]">
            Posts
          </div>
          <div
            aria-disabled="true"
            title="Reposts are not available yet"
            className="flex min-w-0 flex-1 items-center justify-center text-xs text-slate-400"
          >
            Reposts
          </div>
        </div>

        {data.posts.length === 0 ? (
          <div
            className="rounded-xl border border-dashed border-slate-200 bg-white px-5 py-10 text-center text-slate-700"
          >
            <>
              <FileText className="mx-auto h-8 w-8 text-[#0878F9]" />
              <h3 className="mt-3 font-bold text-black">
                No posts available
              </h3>
              <p className="mt-2 text-sm text-slate-500">
                There are no posts available to display here yet. Some posts
                may only be visible to their intended audience.
              </p>
            </>
          </div>
        ) : (
          <div className="space-y-3.5">
            {data.posts.map((post) => {
              const authorName =
                post.author.displayName ||
                post.author.name ||
                "Justdy member";

              const postText = getSocialPostText(post.content);

              return (
                <article
                  key={post.id}
                  className="group relative overflow-hidden rounded-xl border border-slate-200 bg-white text-slate-900 shadow-sm"
                >
                  <div className="p-3.5 sm:p-5">
                    <div className="flex items-center justify-between gap-3">
                      {post.author.username ? (
                        <Link
                          href={`/profile/${encodeURIComponent(post.author.username)}`}
                          className="flex min-w-0 items-center gap-3"
                        >
                          {post.author.imageUrl ? (
                            <Image
                              src={post.author.imageUrl}
                              alt=""
                              width={44}
                              height={44}
                              unoptimized
                              className="h-11 w-11 shrink-0 rounded-full border border-slate-200 object-cover"
                            />
                          ) : (
                            <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full border border-blue-100 bg-blue-50 text-sm font-bold text-[#0878F9]">
                              {getInitials(authorName)}
                            </div>
                          )}

                          <div className="min-w-0">
                            <p className="truncate text-sm font-bold text-black">
                              {authorName}
                            </p>
                            <p className="mt-1 flex items-center gap-2 text-xs text-slate-500">
                              {formatRelativeTime(
                                post.publishedAt ?? post.createdAt,
                              )}
                              {post.visibility === "PUBLIC" && (
                                <>
                                  <span aria-hidden="true">·</span>
                                  <Globe className="h-3 w-3" />
                                  Public
                                </>
                              )}
                            </p>
                          </div>
                        </Link>
                      ) : (
                        <div className="flex min-w-0 items-center gap-3">
                          <div
                            aria-hidden="true"
                            className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full border border-blue-100 bg-blue-50 text-sm font-bold text-[#0878F9]"
                          >
                            {getInitials(authorName)}
                          </div>

                          <div className="min-w-0">
                            <p className="truncate text-sm font-bold text-black">
                              {authorName}
                            </p>
                            <p className="mt-1 flex items-center gap-2 text-xs text-slate-500">
                              {formatRelativeTime(
                                post.publishedAt ?? post.createdAt,
                              )}
                              {post.visibility === "PUBLIC" && (
                                <>
                                  <span aria-hidden="true">·</span>
                                  <Globe className="h-3 w-3" />
                                  Public
                                </>
                              )}
                            </p>
                          </div>
                        </div>
                      )}

                      <div className="flex shrink-0 items-center gap-1">
                        <Link
                          href={`/post/${encodeURIComponent(post.id)}`}
                          aria-label="View post"
                          title="View post"
                          className="rounded-full p-2 text-slate-500 transition hover:bg-blue-50 hover:text-[#0878F9]"
                        >
                          <MessageCircle className="h-4 w-4" />
                        </Link>

                        {viewer.isAuthenticated &&
                          viewer.id === post.author.id && (
                            <SocialPostDeleteButton
                              postId={post.id}
                              content={post.content}
                              visibility={post.visibility}
                              layout={post.layout}
                              media={post.media}
                            />
                          )}
                      </div>
                    </div>

                    {postText.trim() && (
                      <div className="mt-3 whitespace-pre-wrap break-words text-sm leading-6 text-slate-700">
                        {postText}
                      </div>
                    )}

                    {post.media.length > 0 && (
                      <div className="mt-3.5 space-y-3">
                        {post.media.map((media) => (
                          <div
                            key={media.id}
                            className="overflow-hidden rounded-xl border border-slate-200 bg-slate-100"
                          >
                            {media.type === "VIDEO" ? (
                              <SocialPostVideoPlayer
                                postId={post.id}
                                src={media.url}
                                className="max-h-[560px] w-full object-contain"
                              />
                            ) : media.type === "IMAGE" ? (
                              <Image
                                src={media.url}
                                alt={media.fileName || "Community post image"}
                                width={1200}
                                height={900}
                                unoptimized
                                className="max-h-[560px] w-full object-contain"
                              />
                            ) : (
                              <a
                                href={media.url}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="flex items-center justify-between gap-3 p-4 text-sm font-semibold text-[#0878F9] transition hover:bg-slate-50"
                              >
                                <span className="min-w-0 break-all">
                                  {media.fileName || "Open attachment"}
                                </span>
                                <span className="shrink-0 text-xs">
                                  Open file
                                </span>
                              </a>
                            )}
                          </div>
                        ))}
                      </div>
                    )}

                    {!postText.trim() && post.media.length === 0 && (
                      <p className="mt-3.5 text-sm text-slate-500">
                        This post has no text or attached media.
                      </p>
                    )}
                  </div>

                  <div className="flex items-center justify-between gap-2 border-t border-slate-200 bg-white px-3 py-2.5 sm:gap-3 sm:px-5 sm:py-3">
                    <div className="flex min-w-0 items-center gap-2 sm:gap-3">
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

                     <SocialPostShare
                        postId={post.id}
                        initialShareCount={post.shareCount ?? 0}
                        isAuthenticated={viewer.isAuthenticated}
                        canParticipate={viewer.canParticipate}
                      />
                    </div>

                    <div className="flex items-center gap-1">
                      {!data.isOwner && (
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
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </section>

      {data.hasMorePosts && (
        <p
          className="rounded-xl border border-slate-200 bg-white p-4 text-center text-xs text-slate-500"
        >
          Showing the latest 20 posts. More posts are available; profile
          pagination will be added in a later step.
        </p>
      )}
    </main>
  );
}
