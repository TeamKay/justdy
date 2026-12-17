
"use client";

import { useCallback, useEffect, useRef, useState, type FormEvent } from "react";
import Image from "next/image";
import {
  CheckCircle2,
  ImagePlus,
  Loader2,
  MessageSquareText,
  RotateCcw,
  Send,
  Trash2,
  X,
  Lightbulb,
} from "lucide-react";
import { toast } from "sonner";

import {
  acceptSocialAnswer,
  createSocialAnswer,
  deleteSocialAnswer,
  getSocialQuestion,
  reopenSocialQuestion,
  updateSocialAnswer,
  toggleSocialAnswerHelpful,
} from "@/app/actions/social-question";
import SocialReportButton from "@/app/_components/community/SocialReportButton";
import { uploadFileToStorage } from "@/lib/storage/client-upload";

type QuestionData = Extract<
  Awaited<ReturnType<typeof getSocialQuestion>>,
  { success: true }
>["question"];

type AnswerMedia = {
  id: string;
  fileName: string;
  mimeType: string;
  url: string;
};

type DraftMedia = AnswerMedia & {
  previewUrl: string;
};

type Props = {
  postId: string;
  isAuthenticated: boolean;
  canParticipate: boolean;
  isOpen?: boolean;
  onOpenChange?: (open: boolean) => void;
};

const MAX_ANSWER_IMAGES = 4;
const MAX_IMAGE_SIZE = 10 * 1024 * 1024;

const ALLOWED_IMAGE_TYPES = [
  "image/jpeg",
  "image/png",
  "image/webp",
  "image/avif",
];

function revokeTemporaryPreviews(media: DraftMedia[]) {
  media.forEach((item) => {
    if (item.previewUrl.startsWith("blob:")) {
      URL.revokeObjectURL(item.previewUrl);
    }
  });
}

function toDraftMedia(media: AnswerMedia[]): DraftMedia[] {
  return media.map((item) => ({
    ...item,
    previewUrl: item.url,
  }));
}

export default function SocialQuestionThread({
  postId,
  isAuthenticated,
  canParticipate,
  isOpen,
  onOpenChange,
}: Props) {
  const panelRootRef = useRef<HTMLElement | null>(null);
  const [question, setQuestion] = useState<QuestionData | null>(null);
  const [loading, setLoading] = useState(false);
  const [localExpanded, setLocalExpanded] = useState(false);
  const expanded = isOpen ?? localExpanded;

  // Close the answer thread when the pointer lands outside its trigger
  // and panel. The parent remains responsible for coordinating panels.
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

  const [busy, setBusy] = useState(false);

  const [answerText, setAnswerText] = useState("");
  const [answerMedia, setAnswerMedia] = useState<DraftMedia[]>([]);

  const [editingAnswerId, setEditingAnswerId] = useState<string | null>(null);
  const [editingText, setEditingText] = useState("");
  const [editingMedia, setEditingMedia] = useState<DraftMedia[]>([]);

  const [uploading, setUploading] = useState(false);
  const [uploadProgress, setUploadProgress] = useState(0);

  const refresh = useCallback(async () => {
    setLoading(true);

    try {
      const result = await getSocialQuestion(postId);

      if (result.success) {
        setQuestion(result.question);
      } else {
        setQuestion(null);
        toast.error(result.error);
      }
    } catch {
      toast.error("Unable to load this question. Please try again.");
    } finally {
      setLoading(false);
    }
  }, [postId]);

  function toggleExpanded() {
    const nextExpanded = !expanded;

    if (onOpenChange) {
      onOpenChange(nextExpanded);
    } else {
      setLocalExpanded(nextExpanded);
    }

    // Load on the user's explicit expand action.
    if (nextExpanded && !question && !loading) {
      void refresh();
    }
  }

  async function toggleHelpful(answerId: string) {
    if (busy || uploading) return;

    setBusy(true);

    try {
      const result = await toggleSocialAnswerHelpful(answerId);

      if (!result.success) {
        toast.error(result.error);
        return;
      }

      toast.success(
        result.helpful
          ? "Marked as helpful."
          : "Helpful reaction removed.",
      );

      await refresh();
    } catch {
      toast.error("Unable to update your reaction. Please try again.");
    } finally {
      setBusy(false);
    }
  }

  async function uploadAnswerImages(
    files: FileList | null,
    current: DraftMedia[],
    update: (media: DraftMedia[]) => void,
  ) {
    if (!files || files.length === 0 || uploading || busy) return;

    const selected = Array.from(files);
    const remaining = MAX_ANSWER_IMAGES - current.length;

    if (selected.length > remaining) {
      toast.error(
        `You can attach only ${remaining} more image(s).`,
      );
      return;
    }

    for (const file of selected) {
      if (!ALLOWED_IMAGE_TYPES.includes(file.type)) {
        toast.error(
          `${file.name} is not a supported image format. Use JPEG, PNG, WebP, or AVIF.`,
        );
        return;
      }

      if (file.size <= 0 || file.size > MAX_IMAGE_SIZE) {
        toast.error(
          `${file.name} must be larger than 0 bytes and no larger than 10 MB.`,
        );
        return;
      }
    }

    setUploading(true);
    setUploadProgress(0);

    const uploaded: DraftMedia[] = [];

    try {
      for (let index = 0; index < selected.length; index++) {
        const file = selected[index];

        const result = await uploadFileToStorage({
          file,
          purpose: "SOCIAL_ANSWER",
          onProgress: (progress) => {
            setUploadProgress(
              Math.round(
                ((index + progress / 100) / selected.length) * 100,
              ),
            );
          },
        });

        uploaded.push({
          id: result.id,
          fileName: file.name,
          mimeType: file.type,
          url: "",
          previewUrl: URL.createObjectURL(file),
        });
      }

      update([...current, ...uploaded]);

      toast.success(
        `${uploaded.length} image(s) uploaded. Submit or save your answer to attach them.`,
      );
    } catch (error) {
      revokeTemporaryPreviews(uploaded);

      toast.error(
        error instanceof Error
          ? error.message
          : "Unable to upload the selected images.",
      );
    } finally {
      setUploading(false);
      setUploadProgress(0);
    }
  }

  function removeDraftImage(
    mediaId: string,
    current: DraftMedia[],
    update: (media: DraftMedia[]) => void,
  ) {
    const removed = current.find((item) => item.id === mediaId);

    if (removed?.previewUrl.startsWith("blob:")) {
      URL.revokeObjectURL(removed.previewUrl);
    }

    update(current.filter((item) => item.id !== mediaId));
  }

  function cancelEdit() {
    revokeTemporaryPreviews(editingMedia);
    setEditingAnswerId(null);
    setEditingText("");
    setEditingMedia([]);
  }

  async function submitAnswer(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();

    if (
      busy ||
      uploading ||
      !answerText.trim() ||
      !question
    ) {
      return;
    }

    setBusy(true);

    try {
      const result = await createSocialAnswer({
        questionId: question.id,
        content: answerText,
        mediaIds: answerMedia.map((media) => media.id),
      });

      if (!result.success) {
        toast.error(result.error);
        return;
      }

      setAnswerText("");
      revokeTemporaryPreviews(answerMedia);
      setAnswerMedia([]);

      toast.success("Your answer has been published.");
      await refresh();
    } catch {
      toast.error("Unable to publish your answer. Please try again.");
    } finally {
      setBusy(false);
    }
  }
  

  async function saveEdit(answerId: string) {
    if (
      busy ||
      uploading ||
      !editingText.trim()
    ) {
      return;
    }

    setBusy(true);

    try {
      const result = await updateSocialAnswer({
        answerId,
        content: editingText,
        mediaIds: editingMedia.map((media) => media.id),
      });

      if (!result.success) {
        toast.error(result.error);
        return;
      }

      revokeTemporaryPreviews(editingMedia);
      setEditingAnswerId(null);
      setEditingText("");
      setEditingMedia([]);

      toast.success("Your answer has been updated.");
      await refresh();
    } catch {
      toast.error("Unable to update your answer. Please try again.");
    } finally {
      setBusy(false);
    }
  }

  async function removeAnswer(answerId: string) {
    if (busy || uploading || !window.confirm("Remove this answer?")) {
      return;
    }

    setBusy(true);

    try {
      const result = await deleteSocialAnswer(answerId);

      if (!result.success) {
        toast.error(result.error);
        return;
      }

      if (editingAnswerId === answerId) {
        cancelEdit();
      }

      toast.success("Answer removed.");
      await refresh();
    } catch {
      toast.error("Unable to remove this answer. Please try again.");
    } finally {
      setBusy(false);
    }
  }

  async function acceptAnswer(answerId: string) {
    if (busy || uploading) return;

    setBusy(true);

    try {
      const result = await acceptSocialAnswer(answerId);

      if (!result.success) {
        toast.error(result.error);
        return;
      }

      toast.success("Answer accepted.");
      await refresh();
    } catch {
      toast.error("Unable to accept this answer. Please try again.");
    } finally {
      setBusy(false);
    }
  }

  async function reopenQuestion() {
    if (!question || busy || uploading) return;

    setBusy(true);

    try {
      const result = await reopenSocialQuestion(question.id);

      if (!result.success) {
        toast.error(result.error);
        return;
      }

      toast.success("Question reopened.");
      await refresh();
    } catch {
      toast.error("Unable to reopen this question. Please try again.");
    } finally {
      setBusy(false);
    }
  }

function renderImagePicker(
  media: DraftMedia[],
  update: (media: DraftMedia[]) => void,
  inputId: string,
  showPickerButton = true,
) {
  return (
    <div className="space-y-3">
      {showPickerButton && (
        <label
          htmlFor={inputId}
          className={`inline-flex items-center gap-2 rounded-lg border border-white/15 bg-[#182630]/90 px-3 py-2 text-xs font-bold text-[#D5DEDF] transition hover:border-[#8AD7C5]/45 hover:bg-[#243641] hover:text-white focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#8AD7C5] ${
            busy ||
            uploading ||
            media.length >= MAX_ANSWER_IMAGES
              ? "cursor-not-allowed opacity-50"
              : "cursor-pointer"
          }`}
        >
          <ImagePlus className="h-4 w-4" />
          Add images ({media.length}/{MAX_ANSWER_IMAGES})
        </label>
      )}

      <input
        id={inputId}
        type="file"
        accept={ALLOWED_IMAGE_TYPES.join(",")}
        multiple
        disabled={
          busy ||
          uploading ||
          media.length >= MAX_ANSWER_IMAGES
        }
        className="sr-only"
        onChange={(event) => {
          void uploadAnswerImages(
            event.target.files,
            media,
            update,
          );

          event.target.value = "";
        }}
      />

      {uploading && (
        <div className="space-y-1">
          <div className="flex items-center justify-between text-xs text-[#C4CDD0]">
            <span>Uploading images…</span>
            <span>{uploadProgress}%</span>
          </div>

          <div
            className="h-1.5 overflow-hidden rounded-full bg-white/10"
            role="progressbar"
            aria-valuenow={uploadProgress}
            aria-valuemin={0}
            aria-valuemax={100}
          >
            <div
              className="h-full rounded-full bg-[#8AD7C5] transition-all"
              style={{ width: `${uploadProgress}%` }}
            />
          </div>
        </div>
      )}

      {media.length > 0 && (
        <div className="flex flex-wrap gap-3">
          {media.map((item) => (
            <div
              key={item.id}
              className="relative h-20 w-20 overflow-visible"
            >
              <Image
                src={item.previewUrl}
                alt={item.fileName}
                fill
                unoptimized
                sizes="80px"
                className="rounded-lg border border-white/20 object-cover shadow-md shadow-black/25"
              />

              <button
                type="button"
                onClick={() =>
                  removeDraftImage(item.id, media, update)
                }
                disabled={busy || uploading}
                aria-label={`Remove ${item.fileName}`}
                className="absolute -right-2 -top-2 z-10 rounded-full bg-rose-600 p-1 text-white shadow transition hover:bg-rose-700 disabled:opacity-50"
              >
                <X className="h-3 w-3" />
              </button>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

  function renderSavedAnswerImages(media: AnswerMedia[]) {
    if (media.length === 0) return null;

    return (
      <div className="mt-3 flex flex-wrap gap-2">
        {media.map((item) => (
          <a
            key={item.id}
            href={item.url}
            target="_blank"
            rel="noreferrer"
            className="relative block h-28 w-28 overflow-hidden rounded-lg border border-white/15 bg-[#0B121A]/90 shadow-md shadow-black/25"
            aria-label={`Open image ${item.fileName}`}
          >
            <Image
              src={item.url}
              alt={item.fileName}
              fill
              unoptimized
              sizes="112px"
              className="object-cover transition hover:scale-105"
            />
          </a>
        ))}
      </div>
    );
  }

  return (
    <section
      ref={panelRootRef}
      className="contents"
    >
     <button
        type="button"
        onClick={toggleExpanded}
        aria-expanded={expanded}
        aria-controls={`answers-${postId}`}
        className="col-start-5 row-start-1 inline-flex min-h-9 max-w-full shrink-0 items-center justify-self-end gap-1.5 whitespace-nowrap rounded-lg bg-[#495654] px-2.5 py-2 text-[11px] font-extrabold !text-white shadow-[0_2px_5px_rgba(0,0,0,0.18)] transition hover:bg-[#10685F] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#8AD7C5] sm:gap-2 sm:px-3 sm:text-xs"
      >
        <MessageSquareText className="h-4 w-4 text-white" />
        {expanded
          ? "Hide answers"
          : question?.canManage
            ? "View answers"
            : "Submit answer"}
      </button>

      {expanded && (
        <section
          id={`answers-${postId}`}
          aria-label="Question answers"
          aria-busy={loading || busy || uploading}
          className="col-start-1 col-span-full row-start-2 mt-2 w-full min-w-0 space-y-3 overflow-hidden rounded-xl border border-[#8A7951]/35 bg-[#17232B] bg-cover bg-center p-2.5 text-[#F1F0EC] shadow-lg shadow-black/20 sm:space-y-4 sm:p-4"
          style={{
            backgroundImage: "linear-gradient(rgba(13, 18, 25, 0.48), rgba(13, 18, 25, 0.56)), url('/images/justdy-chalkboard-background.webp')",
          }}
        >
          <div className="border-b border-white/10 pb-3">
            <p className="text-[10px] font-bold uppercase tracking-[0.16em] text-[#8AD7C5]">Structured solutions</p>
            <h3 className="text-base font-extrabold text-[#F7F4E9]">Answers to this question</h3>
            <p className="mt-1 text-xs leading-5 text-[#C4CDD0]">Share a complete solution, show your working, or explain each step.</p>
          </div>
      {expanded && loading && (
        <div role="status" aria-live="polite" className="mt-3 flex items-center gap-2 text-xs font-medium text-[#D0D7D9]">
          <Loader2 className="h-4 w-4 animate-spin" />
          Loading answers…
        </div>
      )}

      {expanded && !loading && !question && (
        <p className="mt-3 rounded-xl border border-white/10 bg-[#101923]/85 p-4 text-sm text-[#E5E9E8]">
          Question details are currently unavailable. Try again.
          <button
            type="button"
            onClick={() => void refresh()}
            className="ml-2 font-bold text-[#8AD7C5] underline"
          >
            Retry
          </button>
        </p>
      )}

      {expanded && question && (
        <>
          <div className="flex justify-end">
            {question.canManage && question.status === "RESOLVED" && (
              <button
                type="button"
                onClick={() => void reopenQuestion()}
                disabled={busy || uploading}
                className="inline-flex items-center gap-1.5 rounded-md bg-[#E9F3E5] px-2.5 py-1.5 text-xs font-bold text-[#28613B] hover:bg-[#DCEED7] disabled:opacity-50"
              >
                <RotateCcw className="h-3.5 w-3.5" />
                Reopen question
              </button>
            )}
          </div>

          <div className="mt-3 flex min-w-0 items-center justify-between gap-2 sm:mt-4">
            <h4 className="flex items-center gap-2 text-sm font-extrabold text-[#F1F0EC]">
              <MessageSquareText className="h-4 w-4 text-[#8AD7C5]" />
              Answers ({question.answers.length})
            </h4>
          </div>

          {question.answers.length === 0 ? (
            <p className="mt-3 rounded-xl border border-dashed border-white/20 bg-[#101923]/85 px-4 py-4 text-sm text-[#D0D7D9]">
              No answers yet. Be the first to help.
            </p>
          ) : (
            <div className="mt-3 space-y-3">
              {question.answers.map((answer) => (
                <article
                  key={answer.id}
                  className={`relative overflow-hidden rounded-xl border p-3.5 shadow-[0_5px_16px_rgba(0,0,0,0.18)] ${
                    answer.isAccepted
                      ? "border-[#65B99C]/45 bg-[#12352F]/90"
                      : "border-white/10 bg-[#101923]/90"
                  }`}
                >
                  <div className="flex min-w-0 flex-wrap items-center justify-between gap-2">
                    <div className="flex min-w-0 items-center gap-2">
                      {answer.author.imageUrl ? (
                        <Image
                          src={answer.author.imageUrl}
                          alt=""
                          width={32}
                          height={32}
                          unoptimized
                          className="h-8 w-8 shrink-0 rounded-full border border-white/10 object-cover"
                        />
                      ) : (
                        <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full border border-white/10 bg-[#8AD7C5]/15 text-xs font-extrabold text-[#8AD7C5]">
                          {(answer.author.socialProfile?.displayName || answer.author.name || "J").slice(0, 1).toUpperCase()}
                        </span>
                      )}
                      <div className="min-w-0">
                        <p className="truncate text-xs font-extrabold text-[#F1F0EC]">
                          {answer.author.socialProfile?.displayName ||
                            answer.author.name ||
                            "Justdy member"}
                        </p>
                        {answer.author.socialProfile?.username && (
                          <p className="truncate text-[10px] text-[#B8C1C7]">
                            @{answer.author.socialProfile.username}
                          </p>
                        )}
                      </div>

                      {answer.isAccepted && (
                        <span className="inline-flex items-center gap-1 rounded-full border border-[#65B99C]/35 bg-[#1C5A4B]/35 px-2 py-1 text-[10px] font-bold text-[#A7E8D1]">
                          <CheckCircle2 className="h-3 w-3" />
                          Accepted answer
                        </span>
                      )}
                    </div>

                    {answer.author.id && answer.author.id !== "" && (
                      <SocialReportButton
                        targetType="ANSWER"
                        targetId={answer.id}
                        isAuthenticated={isAuthenticated}
                        canParticipate={canParticipate}
                      />
                    )}
                  </div>

                  {editingAnswerId === answer.id ? (
                    <div className="mt-3 space-y-3">
                      <label htmlFor={`edit-answer-${answer.id}`} className="sr-only">Edit your answer</label>
                      <textarea
                        id={`edit-answer-${answer.id}`}
                        value={editingText}
                        onChange={(event) =>
                          setEditingText(event.target.value)
                        }
                        maxLength={5000}
                        rows={4}
                        disabled={busy || uploading}
                        className="w-full rounded-lg border border-white/15 bg-[#0B121A]/90 p-3 text-sm leading-6 text-[#F1F0EC] outline-none placeholder:text-[#AEB8BC] shadow-inner shadow-black/20 focus:border-[#8AD7C5]/70 focus:ring-2 focus:ring-[#8AD7C5]/15 disabled:opacity-60"
                      />

                      {renderImagePicker(
                        editingMedia,
                        setEditingMedia,
                        `edit-answer-images-${answer.id}`,
                      )}

                      <div className="flex flex-wrap gap-2">
                        <button
                          type="button"
                          onClick={() => void saveEdit(answer.id)}
                          disabled={
                            busy ||
                            uploading ||
                            !editingText.trim()
                          }
                          className="rounded-lg bg-[#237D70] px-3 py-2 text-xs font-bold text-white shadow-sm disabled:opacity-50"
                        >
                          {busy ? "Saving…" : "Save edit"}
                        </button>

                        <button
                          type="button"
                          onClick={cancelEdit}
                          disabled={busy || uploading}
                          className="rounded-lg border border-white/15 bg-[#182630]/90 px-3 py-2 text-xs font-bold text-[#D5DEDF] transition hover:bg-[#243641] hover:text-white disabled:opacity-50"
                        >
                          Cancel
                        </button>
                      </div>
                    </div>
                  ) : (
                    <>
                      <p className="mt-2 whitespace-pre-wrap break-words text-sm leading-6 text-[#E5E9E8]">
                        {answer.content}
                      </p>

                      {renderSavedAnswerImages(answer.media)}
                    </>
                  )}

                  <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-2 border-t border-white/10 pt-2.5">
                    {answer.canHelpful && (
                      <button
                        type="button"
                        onClick={() => void toggleHelpful(answer.id)}
                        disabled={busy || uploading}
                        aria-pressed={answer.isHelpful}
                        className={`inline-flex items-center gap-1.5 text-xs font-bold transition-colors disabled:opacity-50 ${
                          answer.isHelpful
                            ? "text-[#8AD7C5]"
                            : "text-[#B8C1C7] hover:text-[#8AD7C5]"
                        }`}
                      >
                        <Lightbulb
                          className={`h-3.5 w-3.5 ${
                            answer.isHelpful ? "fill-current" : ""
                          }`}
                        />
                        Helpful ({answer.helpfulCount})
                      </button>
                    )}

                    {answer.canEdit &&
                      editingAnswerId !== answer.id && (
                        <button
                          type="button"
                          onClick={() => {
                            setEditingAnswerId(answer.id);
                            setEditingText(answer.content);
                            setEditingMedia(
                              toDraftMedia(answer.media),
                            );
                          }}
                          disabled={busy || uploading}
                          className="text-xs font-bold text-[#8AD7C5] hover:underline disabled:opacity-50"
                        >
                          Edit
                        </button>
                      )}

                    {answer.canEdit && (
                      <button
                        type="button"
                        onClick={() => void removeAnswer(answer.id)}
                        disabled={busy || uploading}
                        className="inline-flex items-center gap-1 text-xs font-bold text-[#ffff] hover:underline"
                      >
                        <Trash2 className="h-3 w-3 text-amber-50" />
                        Remove
                      </button>
                    )}

                    {answer.canAccept && !answer.isAccepted && (
                      <button
                        type="button"
                        onClick={() => void acceptAnswer(answer.id)}
                        disabled={busy || uploading}
                        className="inline-flex items-center gap-1 rounded-lg bg-[#167D6B] px-3 py-2 text-xs font-bold text-white shadow-sm transition hover:bg-[#116858] disabled:opacity-50"
                      >
                        <CheckCircle2 className="h-3.5 w-3.5" />
                        Accept answer
                      </button>
                    )}
                  </div>
                </article>
              ))}
            </div>
          )}

         {canParticipate && question.status === "OPEN" && (
            <form
              onSubmit={submitAnswer}
              className="mt-4 flex min-w-0 flex-col rounded-xl border border-white/10 bg-[#101923]/80 p-3 text-[#F1F0EC] shadow-lg shadow-black/20 sm:mt-5 sm:p-4"
            >
              <label
                htmlFor={`answer-${postId}`}
                className="mb-3 block text-sm font-extrabold text-[#F1F0EC]"
              >
                Submit a solution
              </label>

              <textarea
                id={`answer-${postId}`}
                value={answerText}
                onChange={(event) => setAnswerText(event.target.value)}
                maxLength={5000}
                rows={3}
                placeholder="Explain your answer clearly. Show your working where helpful…"
                disabled={busy || uploading}
                className="w-full rounded-lg border border-white/15 bg-[#0B121A]/90 p-3.5 text-sm leading-6 text-[#F1F0EC] outline-none placeholder:text-[#AEB8BC] shadow-inner shadow-black/20 focus:border-[#8AD7C5]/70 focus:ring-2 focus:ring-[#8AD7C5]/15 disabled:opacity-60"
              />

              {/* Selected image previews */}
              <div className="mt-3 min-w-0">
                {renderImagePicker(
                  answerMedia,
                  setAnswerMedia,
                  `answer-images-${postId}`,
                  false,
                )}
              </div>

              {/* Bottom action row */}
              <div className="mt-4 flex w-full items-center justify-between gap-3">
                {/* Image picker button on the left */}
                <label
                  htmlFor={`answer-images-${postId}`}
                  className={`inline-flex shrink-0 items-center gap-2 rounded-lg border border-white/15 bg-[#182630]/90 px-3 py-2 text-xs font-bold text-[#D5DEDF] transition hover:border-[#8AD7C5]/45 hover:bg-[#243641] hover:text-white focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#8AD7C5] ${
                    busy ||
                    uploading ||
                    answerMedia.length >= MAX_ANSWER_IMAGES
                      ? "cursor-not-allowed opacity-50"
                      : "cursor-pointer"
                  }`}
                >
                  <ImagePlus className="h-4 w-4" />
                  ({answerMedia.length}/{MAX_ANSWER_IMAGES})
                </label>

                {/* Submit button on the right */}
                <button
                  type="submit"
                  disabled={busy || uploading || !answerText.trim()}
                  className="inline-flex shrink-0 items-center gap-2 rounded-lg bg-[#147D72] px-5 py-3 text-sm font-extrabold text-white shadow-[0_4px_12px_rgba(20,125,114,0.25)] transition hover:bg-[#10685F] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#8AD7C5] disabled:cursor-not-allowed disabled:bg-[#52615F] disabled:text-[#E0E7E4] disabled:opacity-100"
                >
                  {busy ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  ) : (
                    <Send className="h-4 w-4" />
                  )}
                  Submit answer
                </button>
              </div>
            </form>
          )}
        </>
      )}
        </section>
      )}
    </section>
  );
}
