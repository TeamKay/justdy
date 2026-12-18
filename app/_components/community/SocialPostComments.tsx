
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

  const [commentsState, setCommentsState] = useState<{
    postId: string;
    comments: CommentItem[];
  } | null>(null);
  const [loadedPostId, setLoadedPostId] = useState<string | null>(null);
  const [loadingPostId, setLoadingPostId] = useState<string | null>(null);
  const [errorPostId, setErrorPostId] = useState<string | null>(null);
  const comments = commentsState?.postId === postId ? commentsState.comments : [];
  const loaded = loadedPostId === postId;
  const loading = loadingPostId === postId;
  const loadError = errorPostId === postId;
  const [submittingPostId, setSubmittingPostId] = useState<string | null>(null);
  const submitting = submittingPostId === postId;
  const [deletingState, setDeletingState] = useState<{
    postId: string;
    commentId: string;
  } | null>(null);
  const deletingCommentId = deletingState?.postId === postId
    ? deletingState.commentId
    : null;
  const loadRequestRef = useRef(0);
  const loadingRef = useRef(false);
  const [composerState, setComposerState] = useState<{
    postId: string;
    content: string;
    replyingTo: string | null;
  }>({ postId, content: "", replyingTo: null });
  const content = composerState.postId === postId ? composerState.content : "";
  const replyingTo = composerState.postId === postId
    ? composerState.replyingTo
    : null;
  const setContent = (nextContent: string) =>
    setComposerState({ postId, content: nextContent, replyingTo });
  const setReplyingTo = (nextReplyingTo: string | null) =>
    setComposerState({ postId, content, replyingTo: nextReplyingTo });
  
  async function loadComments() {
    if (loadingRef.current) return;

    loadingRef.current = true;
    const requestedPostId = postId;
    const requestId = ++loadRequestRef.current;
    setLoadingPostId(requestedPostId);
    setErrorPostId(null);

    try {
      const result = await getSocialPostComments(postId);
      if (requestId !== loadRequestRef.current || requestedPostId !== postId) return;

      if (!result.success) {
        setErrorPostId(requestedPostId);
        toast.error(result.error);
        return;
      }

      setCommentsState({ postId: requestedPostId, comments: result.comments });
      setLoadedPostId(requestedPostId);
    } catch {
      if (requestId === loadRequestRef.current && requestedPostId === postId) {
        setErrorPostId(requestedPostId);
        toast.error("Unable to load comments. Please try again.");
      }
    } finally {
      if (requestId === loadRequestRef.current) {
        setLoadingPostId(null);
        loadingRef.current = false;
      }
    }
  }

  useEffect(() => {
    return () => {
      loadRequestRef.current += 1;
      loadingRef.current = false;
    };
  }, [postId]);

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

    const targetPostId = postId;
    const submittedContent = content;
    setSubmittingPostId(targetPostId);

    try {
      const result = await createSocialComment({
        postId: targetPostId,
        parentId,
        content: submittedContent,
      });

      if (!result.success) {
        toast.error(result.error);
        return;
      }

      toast.success(parentId ? "Reply published." : "Comment published.");

      // A completed action for a previous post must not reset or reload the
      // discussion currently displayed for a different post.
      if (targetPostId === postId) {
        setComposerState({ postId: targetPostId, content: "", replyingTo: null });
        await loadComments();
      }
      router.refresh();
    } catch {
      toast.error("Unable to publish your comment.");
    } finally {
      setSubmittingPostId((current) =>
        current === targetPostId ? null : current,
      );
    }
  }

  async function removeComment(commentId: string) {
    if (submitting || deletingCommentId) return;
    const targetPostId = postId;
    setDeletingState({ postId: targetPostId, commentId });

    try {
      const result = await deleteSocialComment(commentId);

      if (!result.success) {
        toast.error(result.error);
        return;
      }

      toast.success("Comment deleted.");
      if (targetPostId === postId) {
        await loadComments();
      }
      router.refresh();
    } catch {
      toast.error("Unable to delete this comment. Please try again.");
    } finally {
      setDeletingState((current) =>
        current?.postId === targetPostId && current.commentId === commentId
          ? null
          : current,
      );
    }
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
                setComposerState({
                  postId,
                  content: "",
                  replyingTo: replyingTo === comment.id ? null : comment.id,
                });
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
              onClick={() => void removeComment(comment.id)}
              disabled={deletingCommentId !== null || submitting}
              className="flex items-center gap-1 text-xs text-red-300 hover:underline disabled:cursor-not-allowed disabled:opacity-50"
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
                      onClick={() => void removeComment(reply.id)}
                      disabled={deletingCommentId !== null || submitting}
                      className="flex items-center gap-1 text-xs text-red-300 hover:underline disabled:cursor-not-allowed disabled:opacity-50"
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
   <div ref={panelRootRef} className="contents">
      <button
        type="button"
        onClick={toggleComments}
        aria-expanded={expanded}
        aria-label={expanded ? "Hide comments" : `Show ${commentCount} comments`}
        className="col-start-2 row-start-1 inline-flex h-10 min-h-10 w-fit items-center gap-2 justify-self-start rounded-lg px-2.5 text-sm font-semibold text-[#292719] transition hover:bg-[#202020] hover:text-[#7DB2FF] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#3987FF]"
      >
        <MessageCircle size={15} className="text-[#7DB2FF]" />
        <span>({commentCount})</span>
      </button>

     {expanded && (
        <section
          aria-label="Post comments"
          className="col-start-1 col-span-full row-start-2 mt-2 w-full min-w-0 space-y-4 rounded-xl border border-[#292929] bg-[#141414] bg-cover bg-center p-3 text-[#F1F0EC] shadow-lg shadow-black/20 sm:p-4"
        
        >
          <div className="flex items-center justify-between gap-3 border-b border-white/10 pb-3">
            <div className="flex min-w-0 items-center gap-2">
              <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full border border-[#3987FF]/25 bg-[#3987FF]/10 text-[#7DB2FF]">
                <MessageCircle size={15} />
              </span>
              <div className="min-w-0">
                <p className="text-xs font-extrabold text-[#F1F0EC]">Classroom discussion</p>
                <p className="text-[10px] font-medium text-[#B8C1C7]">{commentCount} {commentCount === 1 ? "comment" : "comments"} · Ask questions, share hints, and discuss ideas.</p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => {
                if (onOpenChange) onOpenChange(false);
                else setLocalExpanded(false);
              }}
              aria-label="Close comments"
              className="rounded-full border border-[#292929] bg-[#141414] px-2.5 py-1 text-[10px] font-semibold text-[#A1A1AA] hover:border-[#3987FF]/50 hover:text-[#7DB2FF] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#3987FF]"
            >
              Close discussion
            </button>
          </div>

          {isAuthenticated && canParticipate ? (
            <div className="flex gap-2">
              <input
                value={replyingTo ? "" : content}
                onChange={(event) => setContent(event.target.value)}
                maxLength={1000}
                placeholder="Ask a question, share a hint, or discuss an idea..."
                className="h-11 min-w-0 flex-1 rounded-lg border border-white/15 bg-[#0B121A]/90 px-3 py-2 text-sm text-[#F1F0EC] placeholder:text-[#AEB8BC] outline-none transition focus:border-[#3987FF]/70 focus:ring-2 focus:ring-[#3987FF]/15"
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
            <p role="status" aria-live="polite" className="py-3 text-center text-xs text-[#B8C1C7]">
              Loading comments...
            </p>
          ) : loadError ? (
            <div role="alert" className="rounded-lg border border-rose-300/20 bg-rose-950/20 px-4 py-4 text-center text-xs text-[#E5E9E8]">
              Could not load comments. <button type="button" onClick={() => void loadComments()} className="ml-1 font-bold text-[#8AD7C5] underline">Try again</button>
            </div>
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
