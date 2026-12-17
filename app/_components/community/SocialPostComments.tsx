
"use client";

import { useRouter } from "next/navigation";
import { MessageCircle, Send, Trash2, CornerDownRight } from "lucide-react";
import SocialReportButton from "@/app/_components/community/SocialReportButton";
import { toast } from "sonner";
import { useEffect, useRef, useState } from "react";
import Image from "next/image";
import Link from "next/link";

import {
  createSocialComment,
  deleteSocialComment,
  getSocialPostComments,
} from "@/app/actions/social-comment";

type CommentsResult = Extract<
  Awaited<ReturnType<typeof getSocialPostComments>>,
  { success: true }
>;

type CommentItem = CommentsResult["comments"][number];

type SocialPostCommentsProps = {
  postId: string;
  postAuthorId: string;
  currentUserId: string;
  commentCount: number;
  commentsEnabled: boolean;
  isAuthenticated: boolean;
  canParticipate: boolean;
  isOpen?: boolean;
  onOpenChange?: (open: boolean) => void;
};

export default function SocialPostComments({
  postId,
  postAuthorId,
  currentUserId,
  commentCount,
  commentsEnabled,
  isAuthenticated,
  canParticipate,
  isOpen,
  onOpenChange,
}: SocialPostCommentsProps) {
  const router = useRouter();
  const panelRootRef = useRef<HTMLDivElement | null>(null);

  const [localExpanded, setLocalExpanded] = useState(false);
  const expanded = isOpen ?? localExpanded;

  // Close the discussion when the user clicks anywhere outside its trigger
  // and panel, matching the feed's delete dialog and reaction popover.
  useEffect(() => {
    if (!expanded) return;

    function handleOutsidePointerDown(event: PointerEvent) {
      const target = event.target;

      if (
        target instanceof Node &&
        !panelRootRef.current?.contains(target)
      ) {
        if (onOpenChange) {
          onOpenChange(false);
        } else {
          setLocalExpanded(false);
        }
      }
    }

    document.addEventListener("pointerdown", handleOutsidePointerDown);
    return () =>
      document.removeEventListener("pointerdown", handleOutsidePointerDown);
  }, [expanded, onOpenChange]);

  const [comments, setComments] = useState<CommentItem[]>([]);
  const [loaded, setLoaded] = useState(false);
  const [loading, setLoading] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [content, setContent] = useState("");
  const [replyingTo, setReplyingTo] = useState<string | null>(null);
  
  async function loadComments() {
    setLoading(true);

    try {
      const result = await getSocialPostComments(postId);

      if (!result.success) {
        toast.error(result.error);
        return;
      }

      setComments(result.comments);
      setLoaded(true);
    } catch {
      toast.error("Unable to load comments.");
    } finally {
      setLoading(false);
    }
  }

  async function toggleComments() {
    const nextExpanded = !expanded;

    if (onOpenChange) {
      onOpenChange(nextExpanded);
    } else {
      setLocalExpanded(nextExpanded);
    }

    if (nextExpanded && !loaded) {
      await loadComments();
    }
  }

  async function submitComment(parentId?: string) {
    if (!isAuthenticated) {
      toast.error("Please sign in to comment.");
      return;
    }

    if (!canParticipate) {
      toast.error("Your account is not currently eligible to comment.");
      return;
    }

    if (!content.trim() || submitting) {
      return;
    }

    setSubmitting(true);

    try {
      const result = await createSocialComment({
        postId,
        parentId,
        content,
      });

      if (!result.success) {
        toast.error(result.error);
        return;
      }

      setContent("");
      setReplyingTo(null);

      toast.success(parentId ? "Reply published." : "Comment published.");

      await loadComments();
      router.refresh();
    } catch {
      toast.error("Unable to publish your comment.");
    } finally {
      setSubmitting(false);
    }
  }

  async function removeComment(commentId: string) {
    const result = await deleteSocialComment(commentId);

    if (!result.success) {
      toast.error(result.error);
      return;
    }

    toast.success("Comment deleted.");
    await loadComments();
    router.refresh();
  }

function renderAuthor(
  author: NonNullable<CommentItem["author"]>,
) {
    const username = author.socialProfile?.username;
    const displayName =
      author.socialProfile?.displayName || author.name || "Community member";

    const identity = (
      <>
        {author.imageUrl ? (
          <Image
            src={author.imageUrl}
            alt=""
            width={32}
            height={32}
            unoptimized
            className="h-8 w-8 rounded-full object-cover"
          />
        ) : (
          <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-[#8AD7C5]/15 text-xs font-bold text-[#8AD7C5]">
            {displayName.slice(0, 1).toUpperCase() || "?"}
          </div>
        )}

        <div className="min-w-0">
          <p className="truncate text-xs font-bold text-[#F1F0EC]">
            {displayName}
          </p>
          {username && (
            <p className="truncate text-[10px] text-[#B8C1C7]">
              @{username}
            </p>
          )}
        </div>
      </>
    );

    return username ? (
      <Link
        href={`/profile/${encodeURIComponent(username)}`}
        aria-label={`View ${displayName}'s profile`}
        className="flex min-w-0 items-center gap-2 rounded-md transition hover:opacity-80 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#147D72]"
      >
        {identity}
      </Link>
    ) : (
      <div className="flex min-w-0 items-center gap-2">
        {identity}
      </div>
    );
  }

function renderComment(comment: CommentItem) {
  const isRemoved = comment.status === "REMOVED";

  const canDelete =
    !isRemoved &&
    isAuthenticated &&
    comment.author !== null &&
    (comment.author.id === currentUserId ||
      postAuthorId === currentUserId);

  return (
    <div key={comment.id} className="space-y-3">
      <div
        className="rounded-xl border border-white/10 bg-[#101923]/80 p-3 shadow-lg shadow-black/20"
      >
        <div className="flex items-start justify-between gap-3">
          {comment.author ? (
            renderAuthor(comment.author)
          ) : (
            <p className="text-xs italic text-[#B8C1C7]">
              Comment removed
            </p>
          )}

          <time className="shrink-0 text-[10px] text-[#B8C1C7]">
            {new Date(comment.createdAt).toLocaleDateString()}
          </time>
        </div>

        {isRemoved ? (
          <p className="mt-2 text-sm italic text-[#B8C1C7]">
            This comment was removed.
          </p>
        ) : (
          <p className="mt-2 whitespace-pre-wrap break-words text-sm leading-6 text-[#E5E9E8]">
            {comment.content}
          </p>
        )}

        <div className="mt-3 flex items-center gap-4">
          {!isRemoved && canParticipate && (
            <button
              type="button"
              onClick={() => {
                setReplyingTo(
                  replyingTo === comment.id ? null : comment.id,
                );
                setContent("");
              }}
              className="text-xs font-semibold text-[#8AD7C5] hover:underline"
            >
              Reply
            </button>
          )}

          {!isRemoved &&
            isAuthenticated &&
            canParticipate &&
            comment.author?.id !== currentUserId && (
              <SocialReportButton
                targetType="COMMENT"
                targetId={comment.id}
                isAuthenticated={isAuthenticated}
                canParticipate={canParticipate}
              />
            )}

          {canDelete && (
            <button
              type="button"
              onClick={() => removeComment(comment.id)}
              className="flex items-center gap-1 text-xs text-red-300 hover:underline"
            >
              <Trash2 size={12} />
              Delete
            </button>
          )}
        </div>

        {!isRemoved && replyingTo === comment.id && (
          <div className="mt-3 flex gap-2">
            <input
              value={content}
              onChange={(event) => setContent(event.target.value)}
              maxLength={1000}
              placeholder="Write a reply..."
              className="min-w-0 flex-1 rounded-lg border border-white/15 bg-[#0B121A]/85 px-3 py-2 text-sm text-[#F1F0EC] placeholder:text-[#AEB8BC] outline-none focus:border-[#8AD7C5]/70"
            />
            <button
              type="button"
              disabled={submitting || !content.trim()}
              onClick={() => submitComment(comment.id)}
              className="flex h-11 w-11 shrink-0 items-center justify-center rounded-lg bg-[#147D72] text-white transition hover:bg-[#10685F] disabled:cursor-not-allowed disabled:opacity-50"
              aria-label="Send reply"
            >
              <Send size={15} />
            </button>
          </div>
        )}
      </div>

      {comment.replies.length > 0 && (
        <div className="ml-5 space-y-3 border-l-2 border-[#8AD7C5]/25 pl-3">
          {comment.replies.map((reply) => {
            const canDeleteReply =
              isAuthenticated &&
              (reply.author.id === currentUserId ||
                postAuthorId === currentUserId);

            return (
              <div
                  key={reply.id}
                  className="rounded-xl border border-white/10 bg-[#101923]/75 p-3 shadow-md shadow-black/20"
                >
                <div className="flex items-center gap-2">
                  <CornerDownRight
                    size={13}
                    className="shrink-0 text-[#8AD7C5]"
                  />
                  {renderAuthor(reply.author)}
                </div>

                <p className="mt-2 whitespace-pre-wrap break-words text-sm leading-6 text-[#E5E9E8]">
                  {reply.content}
                </p>

                <div className="mt-2 flex items-center gap-3">
                  {isAuthenticated &&
                    canParticipate &&
                    reply.author.id !== currentUserId && (
                      <SocialReportButton
                        targetType="COMMENT"
                        targetId={reply.id}
                        isAuthenticated={isAuthenticated}
                        canParticipate={canParticipate}
                      />
                    )}

                  {canDeleteReply && (
                    <button
                      type="button"
                      onClick={() => removeComment(reply.id)}
                      className="flex items-center gap-1 text-xs text-red-300 hover:underline"
                    >
                      <Trash2 size={12} />
                      Delete
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
  if (!commentsEnabled) {
    return null;
  }

  return (
   <div className="contents">
      <button
        type="button"
        onClick={toggleComments}
        aria-expanded={expanded}
        aria-label={expanded ? "Hide comments" : `Show ${commentCount} comments`}
        className="col-start-2 row-start-1 inline-flex h-10 min-h-10 w-fit items-center gap-2 justify-self-start rounded-lg px-2.5 text-sm font-semibold text-[#292719] transition hover:bg-black/[0.06] hover:text-[#147D72] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#147D72]"
      >
        <MessageCircle size={15} className="text-[#287F73]" />
        <span>({commentCount})</span>
      </button>

     {expanded && (
        <section
          ref={panelRootRef}
          aria-label="Post comments"
          className="col-start-1 col-span-full row-start-2 mt-2 w-full min-w-0 space-y-4 rounded-xl border border-[#8A7951]/35 bg-[#000000] bg-cover bg-center p-3 text-[#F1F0EC] shadow-lg shadow-black/20 sm:p-4"
        
        >
          <div className="flex items-center justify-between gap-3 border-b border-white/10 pb-3">
            <div className="flex min-w-0 items-center gap-2">
              <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full border border-[#8AD7C5]/25 bg-[#8AD7C5]/10 text-[#8AD7C5]">
                <MessageCircle size={15} />
              </span>
              <div className="min-w-0">
                <p className="text-xs font-extrabold text-[#F1F0EC]">Classroom discussion</p>
                <p className="text-[10px] font-medium text-[#B8C1C7]">{commentCount} {commentCount === 1 ? "comment" : "comments"} · Ask questions, share hints, and discuss ideas.</p>
              </div>
            </div>
            <span className="rounded-full border border-white/10 bg-white/[0.04] px-2.5 py-1 text-[10px] font-semibold text-[#B8C1C7]">
              {expanded ? "Discussion open" : "Discussion"}
            </span>
          </div>

          {isAuthenticated && canParticipate ? (
            <div className="flex gap-2">
              <input
                value={replyingTo ? "" : content}
                onChange={(event) => setContent(event.target.value)}
                maxLength={1000}
                placeholder="Ask a question, share a hint, or discuss an idea..."
                className="h-11 min-w-0 flex-1 rounded-lg border border-white/15 bg-[#0B121A]/90 px-3 py-2 text-sm text-[#F1F0EC] placeholder:text-[#AEB8BC] outline-none transition focus:border-[#8AD7C5]/70 focus:ring-2 focus:ring-[#8AD7C5]/15"
                disabled={replyingTo !== null}
              />
              <button
                type="button"
                disabled={submitting || !content.trim() || replyingTo !== null}
                onClick={() => submitComment()}
                className="flex h-11 w-11 shrink-0 items-center justify-center rounded-lg bg-[#147D72] text-white transition hover:bg-[#10685F] disabled:cursor-not-allowed disabled:opacity-50"
                aria-label="Send comment"
              >
                <Send size={15} />
              </button>
            </div>
          ) : !isAuthenticated ? (
            <p className="text-xs text-[#D0D7D9]">
              <Link
                href="/auth?mode=signin"
                className="font-bold text-[#8AD7C5] hover:underline"
              >
                Sign in
              </Link>{" "}
              to join the discussion.
            </p>
          ) : (
            <p className="text-xs text-[#D0D7D9]">
              Your account is currently unable to participate in discussions.
            </p>
          )}

          {loading ? (
            <p className="py-3 text-center text-xs text-[#B8C1C7]">
              Loading comments...
            </p>
          ) : comments.length === 0 ? (
            <p className="rounded-lg border border-dashed border-white/15 bg-[#101923]/55 px-4 py-5 text-center text-xs text-[#C4CDD0]">
              No comments yet. Start the discussion.
            </p>
          ) : (
            <div className="space-y-3">
              {comments.map(renderComment)}
            </div>
          )}
        </section>
      )}
    </div>
  );
}
