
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
import SocialProfileEditDialog from "@/app/_components/community/SocialProfileEditDialog";
import SocialProfileTabs from "@/app/_components/community/SocialProfileTabs";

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
    <main className="mx-auto min-h-screen w-full max-w-3xl bg-[#171b20] pb-28 text-[#f4f0e8] sm:my-6 sm:min-h-0 overflow-y-auto sm:rounded-2xl sm:border sm:border-[#3b4148] sm:shadow-2xl">
      {/* Cover and overlapping profile identity */}
      <section className="relative bg-[#20252b]">
        <div className="relative h-36 overflow-hidden bg-[#222a30] sm:h-48">
          <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_top_left,_rgba(20,184,166,0.30),_transparent_55%),linear-gradient(135deg,#20252b,#30343a_55%,#172a2c)]" />
          <div className="absolute -right-16 -top-20 h-64 w-64 rounded-full border border-teal-300/10" />
          <div className="absolute -right-8 -top-12 h-48 w-48 rounded-full border border-teal-300/10" />
          <div className="absolute bottom-5 left-6 text-[10px] font-bold uppercase tracking-[0.35em] text-teal-100/50">Justdy • Learning community</div>
          <Link
            href="/"
            aria-label="Back to community"
            className="absolute left-4 top-4 z-10 inline-flex h-9 w-9 items-center justify-center rounded-full text-white transition hover:bg-white/15"
          >
            <ArrowLeft className="h-5 w-5" />
          </Link>
        </div>

        <div className="relative rounded-t-2xl bg-[#20252b] px-4 pb-5 pt-0 sm:px-6">
          <div className="-mt-10 flex justify-center sm:justify-start">
            <div className="flex h-20 w-20 items-center justify-center overflow-hidden rounded-full border-4 border-[#20252b] bg-teal-600 text-2xl font-bold text-white shadow-sm sm:h-24 sm:w-24">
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
            <h1 className="text-lg font-bold leading-6 text-[#f8f5ed] sm:text-xl">
              {displayName}
            </h1>
            <p className="text-xs text-teal-300">@{profile.username}</p>
          </div>

          <div className="mx-auto mt-4 grid max-w-md grid-cols-3 divide-x divide-[#41474e] sm:mt-5">
            <div className="text-center">
              <p className="text-sm font-semibold text-[#f4f0e8]">{data.postsCount}</p>
              <p className="text-[11px] text-slate-400">Posts</p>
            </div>
            <div className="text-center">
              <p className="text-sm font-semibold text-[#f4f0e8]">{data.followersCount}</p>
              <p className="text-[11px] text-slate-400">Followers</p>
            </div>
            <div className="text-center">
              <p className="text-sm font-semibold text-[#f4f0e8]">{data.followingCount}</p>
              <p className="text-[11px] text-slate-400">Following</p>
            </div>
          </div>

          {profile.bio && (
            <p className="mt-4 whitespace-pre-wrap break-words text-left text-xs leading-[1.65] text-slate-300">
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

      <div className="h-2.5 bg-[#171b20]" />



      <SocialProfileTabs
        questions={
          <section className="space-y-3 px-3 py-4 sm:px-4" aria-label="Questions">
            {data.questions.length === 0 ? (
              <div className="rounded-xl border border-dashed border-[#485058] bg-[#22282e] px-5 py-10 text-center text-slate-300">
                <MessageCircle className="mx-auto h-8 w-8 text-teal-300" />
                <h2 className="mt-3 font-bold text-[#f4f0e8]">No questions yet</h2>
                <p className="mt-2 text-sm text-slate-400">Questions visible to you from this member will appear here.</p>
              </div>
            ) : (
              data.questions.map((question) => (
                <article key={question.id} className="rounded-xl border border-[#454b52] bg-[#252b31] p-4">
                  <div className="flex flex-wrap items-center gap-2 text-[11px] text-slate-400">
                    <span className="rounded-full bg-teal-400/10 px-2 py-1 text-teal-300">{question.category}</span>
                    <span>{formatRelativeTime(question.post.publishedAt ?? question.createdAt)}</span>
                    <span>· {question._count.answers} visible answer{question._count.answers === 1 ? "" : "s"}</span>
                  </div>
                  <p className="mt-3 whitespace-pre-wrap break-words text-sm leading-6 text-slate-200">{getSocialPostText(question.post.content)}</p>
                  <Link href={`/post/${encodeURIComponent(question.post.id)}`} className="mt-3 inline-flex text-xs font-semibold text-teal-300 hover:text-teal-200">View question and answers →</Link>
                </article>
              ))
            )}
          </section>
        }
        answers={
          <section className="space-y-3 px-3 py-4 sm:px-4" aria-label="Answers">
            {data.answers.length === 0 ? (
              <div className="rounded-xl border border-dashed border-[#485058] bg-[#22282e] px-5 py-10 text-center text-slate-300">
                <MessageCircle className="mx-auto h-8 w-8 text-teal-300" />
                <h2 className="mt-3 font-bold text-[#f4f0e8]">No answers yet</h2>
                <p className="mt-2 text-sm text-slate-400">Answers this member has contributed to questions you can view will appear here.</p>
              </div>
            ) : (
              data.answers.map((answer) => (
                <article key={answer.id} className="rounded-xl border border-[#454b52] bg-[#252b31] p-4">
                  <div className="flex flex-wrap items-center gap-2 text-[11px] text-slate-400">
                    <span className="rounded-full bg-teal-400/10 px-2 py-1 text-teal-300">{answer.question.category}</span>
                    <span>{formatRelativeTime(answer.createdAt)}</span>
                    {answer.acceptedFor && <span className="rounded-full bg-emerald-400/10 px-2 py-1 text-emerald-300">Accepted answer</span>}
                  </div>
                  <p className="mt-3 whitespace-pre-wrap break-words text-sm leading-6 text-slate-200">{answer.content}</p>
                  <div className="mt-3 border-t border-[#454b52] pt-3">
                    <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">In response to</p>
                    <p className="mt-1 whitespace-pre-wrap break-words text-sm text-slate-300">{getSocialPostText(answer.question.post.content)}</p>
                    <Link href={`/post/${encodeURIComponent(answer.question.post.id)}`} className="mt-2 inline-flex text-xs font-semibold text-teal-300 hover:text-teal-200">Open question →</Link>
                  </div>
                </article>
              ))
            )}
          </section>
        }
        about={
          <>
      <section id="about" className="scroll-mt-12 mx-3 my-4 rounded-xl border border-[#454b52] bg-[#252b31] p-4 sm:mx-4">
        <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-[0.16em] text-teal-300">
          <Globe className="h-3.5 w-3.5" /> About
        </div>
        <p className="mt-3 whitespace-pre-wrap break-words text-sm leading-6 text-slate-300">
          {profile.bio || "This member hasn’t added a bio yet."}
        </p>
        <p className="mt-3 text-xs text-slate-500">Community profile · @{profile.username}</p>
      </section>

          </>
        }
        posts={
          <>
      <section id="posts" className="scroll-mt-12 bg-[#171b20]">
        {data.posts.length === 0 ? (
          <div
            className="mx-4 my-5 rounded-xl border border-dashed border-[#485058] bg-[#22282e] px-5 py-10 text-center text-slate-300"
          >
            <>
              <FileText className="mx-auto h-8 w-8 text-teal-300" />
              <h3 className="mt-3 font-bold text-[#f4f0e8]">
                No posts available
              </h3>
              <p className="mt-2 text-sm text-slate-400">
                There are no posts available to display here yet. Some posts
                may only be visible to their intended audience.
              </p>
            </>
          </div>
        ) : (
          <div className="space-y-4 px-3 py-4 sm:px-4">
            {data.posts.map((post) => {
              const authorName =
                post.author.displayName ||
                post.author.name ||
                "Justdy member";

              const postText = getSocialPostText(post.content);

              return (
                <article
                  key={post.id}
                  className="group relative overflow-hidden rounded-xl border border-[#454b52] bg-[#252b31] text-[#f4f0e8] shadow-[0_8px_24px_rgba(0,0,0,0.16)]"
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
                            <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full border border-blue-100 bg-blue-50 text-sm font-bold text-teal-300">
                              {getInitials(authorName)}
                            </div>
                          )}

                          <div className="min-w-0">
                            <p className="truncate text-sm font-bold text-[#f4f0e8]">
                              {authorName}
                            </p>
                            <p className="mt-1 flex items-center gap-2 text-xs text-slate-400">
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
                            className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full border border-blue-100 bg-blue-50 text-sm font-bold text-teal-300"
                          >
                            {getInitials(authorName)}
                          </div>

                          <div className="min-w-0">
                            <p className="truncate text-sm font-bold text-[#f4f0e8]">
                              {authorName}
                            </p>
                            <p className="mt-1 flex items-center gap-2 text-xs text-slate-400">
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
                          className="rounded-full p-2 text-slate-500 transition hover:bg-teal-300/10 hover:text-teal-300"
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
                      <div className="mt-3 whitespace-pre-wrap break-words text-sm leading-6 text-slate-200">
                        {postText}
                      </div>
                    )}

                    {post.media.length > 0 && (
                      <div className="mt-3.5 space-y-3">
                        {post.media.map((media) => (
                          <div
                            key={media.id}
                            className="overflow-hidden rounded-xl border border-[#454b52] bg-[#171b20]"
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
                                className="flex items-center justify-between gap-3 p-4 text-sm font-semibold text-teal-300 transition hover:bg-slate-50"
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
                      <p className="mt-3.5 text-sm text-slate-400">
                        This post has no text or attached media.
                      </p>
                    )}
                  </div>

                  <div className="flex items-center justify-between gap-2 border-t border-[#454b52] bg-[#20252b] px-3 py-2.5 sm:gap-3 sm:px-5 sm:py-3">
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
        <p className="mx-3 my-4 rounded-xl border border-[#454b52] bg-[#252b31] p-4 text-center text-xs text-slate-400 sm:mx-4">
          Showing the latest 20 posts. More posts are available; profile
          pagination will be added in a later step.
        </p>
      )}

          </>
        }
        settings={
          <>
      {data.isOwner && (
        <section id="settings" className="scroll-mt-14 mx-3 my-5 rounded-xl border border-[#454b52] bg-[#252b31] p-4 sm:mx-4 sm:p-6">
          <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-[0.16em] text-teal-300">
            <Globe className="h-3.5 w-3.5" /> Profile settings
          </div>
          <h2 className="mt-3 text-base font-semibold text-[#f4f0e8]">Manage your profile</h2>
          <p className="mt-2 text-sm leading-6 text-slate-400">
            Update your public display name and bio here without leaving your profile.
          </p>
          <div className="mt-4">
            <SocialProfileEditDialog displayName={displayName} bio={profile.bio} />
          </div>
        </section>
      )}
          </>
        }
        showSettings={data.isOwner}
      />
    </main>
  );
}
