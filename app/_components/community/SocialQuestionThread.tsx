
"use client";

import { useCallback, useEffect, useRef, useState, type FormEvent } from "react";
import Image from "next/image";
import {
  CheckCircle2,
  Copy,
  ImagePlus,
  Loader2,
  MessageSquareText,
  RotateCcw,
  Send,
  Trash2,
  X,
  Lightbulb,
  ChevronLeft,
  ChevronRight,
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

type LightboxState = {
  images: AnswerMedia[];
  index: number;
} | null;

type AnswerSortMode = "accepted" | "newest" | "oldest" | "helpful";

type Props = {
  postId: string;
  isAuthenticated: boolean;
  canParticipate: boolean;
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

function getAnswerDateLabel(value: unknown): { iso: string; label: string; title: string } | null {
  if (!(typeof value === "string" || typeof value === "number" || value instanceof Date)) {
    return null;
  }

  const date = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(date.getTime())) return null;

  const seconds = Math.round((date.getTime() - Date.now()) / 1000);
  const absoluteSeconds = Math.abs(seconds);
  const units: Array<[number, Intl.RelativeTimeFormatUnit]> = [
    [60, "second"],
    [60, "minute"],
    [24, "hour"],
    [7, "day"],
    [4.345, "week"],
    [12, "month"],
    [Number.POSITIVE_INFINITY, "year"],
  ];
  let amount = seconds;
  let unit: Intl.RelativeTimeFormatUnit = "second";

  for (const [threshold, nextUnit] of units) {
    unit = nextUnit;
    if (Math.abs(amount) < threshold) break;
    amount /= threshold;
  }

  const label = new Intl.RelativeTimeFormat(undefined, { numeric: "auto" }).format(
    Math.round(amount),
    unit,
  );

  return {
    iso: date.toISOString(),
    label,
    title: date.toLocaleString(),
  };
}

export default function SocialQuestionThread({
  postId,
  isAuthenticated,
  canParticipate,
}: Props) {
  const [question, setQuestion] = useState<QuestionData | null>(null);
  const [loading, setLoading] = useState(false);
  const [questionLoadError, setQuestionLoadError] = useState<string | null>(null);
  const [expanded, setExpanded] = useState(false);
  const [lightbox, setLightbox] = useState<LightboxState>(null);
  const [expandedAnswerIds, setExpandedAnswerIds] = useState<Set<string>>(() => new Set());
  const [answerSortMode, setAnswerSortMode] = useState<AnswerSortMode>("accepted");
  const [busy, setBusy] = useState(false);
  const answerSubmissionLockRef = useRef(false);
  const answerActionLockRef = useRef(false);

  const [answerText, setAnswerText] = useState("");
  const [answerMedia, setAnswerMedia] = useState<DraftMedia[]>([]);

  const [editingAnswerId, setEditingAnswerId] = useState<string | null>(null);
  const [editingText, setEditingText] = useState("");
  const [editingMedia, setEditingMedia] = useState<DraftMedia[]>([]);

  // Keep the latest draft media available to the unmount cleanup without
  // revoking previews during ordinary state changes.
  const answerMediaRef = useRef(answerMedia);
  const editingMediaRef = useRef(editingMedia);
  const editTriggerRef = useRef<HTMLButtonElement | null>(null);
  const restoreEditFocusRef = useRef(false);
  const refreshRequestRef = useRef(0);

  // Update refs after commit, never during render. The unmount cleanup can
  // then revoke the latest temporary previews without violating React rules.
  useEffect(() => {
    answerMediaRef.current = answerMedia;
    editingMediaRef.current = editingMedia;
  }, [answerMedia, editingMedia]);

  useEffect(() => {
    if (editingAnswerId === null && restoreEditFocusRef.current) {
      restoreEditFocusRef.current = false;
      editTriggerRef.current?.focus();
    }
  }, [editingAnswerId]);

  useEffect(() => {
    return () => {
      revokeTemporaryPreviews(answerMediaRef.current);
      revokeTemporaryPreviews(editingMediaRef.current);
    };
  }, []);

  useEffect(() => {
    if (!lightbox) return;

    function handleLightboxKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") {
        setLightbox(null);
      } else if (event.key === "ArrowRight") {
        setLightbox((current) =>
          current
            ? { ...current, index: (current.index + 1) % current.images.length }
            : current,
        );
      } else if (event.key === "ArrowLeft") {
        setLightbox((current) =>
          current
            ? {
                ...current,
                index: (current.index - 1 + current.images.length) % current.images.length,
              }
            : current,
        );
      }
    }

    window.addEventListener("keydown", handleLightboxKeyDown);
    return () => window.removeEventListener("keydown", handleLightboxKeyDown);
  }, [lightbox]);

  const [uploading, setUploading] = useState(false);
  const [uploadProgress, setUploadProgress] = useState(0);
  const [uploadFilePosition, setUploadFilePosition] = useState({ current: 0, total: 0 });
  const [uploadFileName, setUploadFileName] = useState("");
  const [draggingImages, setDraggingImages] = useState(false);

  const refresh = useCallback(async () => {
    const requestId = ++refreshRequestRef.current;
    setLoading(true);
    setQuestionLoadError(null);

    try {
      const result = await getSocialQuestion(postId);

      // Ignore an older response if a newer refresh has already started.
      if (requestId !== refreshRequestRef.current) return;

      if (result.success) {
        setQuestion(result.question);
      } else {
        setQuestion(null);
        setQuestionLoadError(result.error || "Question details could not be loaded.");
      }
    } catch {
      if (requestId === refreshRequestRef.current) {
        setQuestionLoadError("A connection problem prevented the answers from loading.");
      }
    } finally {
      if (requestId === refreshRequestRef.current) {
        setLoading(false);
      }
    }
  }, [postId]);

  // Invalidate in-flight reads when this question changes or the component
  // unmounts, so a late response cannot overwrite newer thread state.
  useEffect(() => {
    return () => {
      refreshRequestRef.current += 1;
    };
  }, [postId]);

  function toggleExpanded() {
    const nextExpanded = !expanded;
    setExpanded(nextExpanded);

    // Load on the user's explicit expand action.
    if (nextExpanded && !question && !loading) {
      void refresh();
    }
  }

  async function copyAnswer(content: string) {
    // Prefer the modern API, but fall back if it is unavailable or rejects.
    try {
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(content);
        toast.success("Answer copied to clipboard.");
        return;
      }
    } catch {
      // Continue to the compatibility fallback below.
    }

    const fallback = document.createElement("textarea");
    fallback.value = content;
    fallback.setAttribute("readonly", "");
    fallback.style.position = "fixed";
    fallback.style.opacity = "0";
    fallback.style.pointerEvents = "none";
    document.body.appendChild(fallback);

    try {
      fallback.select();
      const copied = document.execCommand("copy");

      if (!copied) {
        throw new Error("Clipboard copy was not successful.");
      }

      toast.success("Answer copied to clipboard.");
    } catch {
      toast.error("Unable to copy this answer. Please select and copy it manually.");
    } finally {
      // Always detach the temporary element, including when copying throws.
      fallback.remove();
    }
  }

  async function toggleHelpful(answerId: string) {
    if (answerActionLockRef.current || busy || uploading) return;

    answerActionLockRef.current = true;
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
      answerActionLockRef.current = false;
      setBusy(false);
    }
  }

  async function uploadAnswerImages(
    files: FileList | File[] | null,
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
    setUploadFilePosition({ current: 1, total: selected.length });
    setUploadFileName(selected[0]?.name ?? "");

    const uploaded: DraftMedia[] = [];
    let failedFileName = selected[0]?.name ?? "selected image";

    try {
      for (let index = 0; index < selected.length; index++) {
        const file = selected[index];
        failedFileName = file.name;
        setUploadFilePosition({ current: index + 1, total: selected.length });
        setUploadFileName(file.name);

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
      // Keep files that uploaded successfully before a later file failed.
      // This avoids discarding their media IDs and lets the contributor
      // submit the successful attachments without uploading them again.
      if (uploaded.length > 0) {
        update([...current, ...uploaded]);
        toast.error(
          `Could not upload ${failedFileName}. ${uploaded.length} earlier image(s) were kept in your draft. You can submit them and select the failed image again later.`,
        );
      } else {
        const reason =
          error instanceof Error
            ? error.message
            : "The upload failed.";
        toast.error(`Could not upload ${failedFileName}. ${reason}`);
      }
    } finally {
      setUploading(false);
      setUploadProgress(0);
      setUploadFilePosition({ current: 0, total: 0 });
      setUploadFileName("");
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
    restoreEditFocusRef.current = true;
    revokeTemporaryPreviews(editingMedia);
    setEditingAnswerId(null);
    setEditingText("");
    setEditingMedia([]);
  }

  function requestCancelEdit() {
    const originalAnswer = question?.answers.find(
      (answer) => answer.id === editingAnswerId,
    );

    const originalMediaIds = (originalAnswer?.media ?? [])
      .map((media) => media.id)
      .sort();
    const currentMediaIds = editingMedia
      .map((media) => media.id)
      .sort();

    const hasUnsavedChanges =
      editingText !== (originalAnswer?.content ?? "") ||
      originalMediaIds.length !== currentMediaIds.length ||
      originalMediaIds.some((id, index) => id !== currentMediaIds[index]);

    if (
      hasUnsavedChanges &&
      !window.confirm("Discard your unsaved answer changes?")
    ) {
      return;
    }

    cancelEdit();
  }

  async function submitAnswer(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();

    // The ref lock closes the gap before React applies setBusy(true),
    // preventing rapid clicks or repeated submit events from creating duplicates.
    if (
      answerSubmissionLockRef.current ||
      busy ||
      uploading ||
      !answerText.trim() ||
      !question
    ) {
      return;
    }

    answerSubmissionLockRef.current = true;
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
      answerSubmissionLockRef.current = false;
      setBusy(false);
    }
  }


  async function saveEdit(answerId: string) {
    if (
      answerActionLockRef.current ||
      busy ||
      uploading ||
      !editingText.trim()
    ) {
      return;
    }

    answerActionLockRef.current = true;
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

      restoreEditFocusRef.current = true;
      revokeTemporaryPreviews(editingMedia);
      setEditingAnswerId(null);
      setEditingText("");
      setEditingMedia([]);

      toast.success("Your answer has been updated.");
      await refresh();
    } catch {
      toast.error("Unable to update your answer. Please try again.");
    } finally {
      answerActionLockRef.current = false;
      setBusy(false);
    }
  }

  async function removeAnswer(answerId: string) {
    if (
      answerActionLockRef.current ||
      busy ||
      uploading ||
      !window.confirm("Remove this answer?")
    ) {
      return;
    }

    answerActionLockRef.current = true;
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
      answerActionLockRef.current = false;
      setBusy(false);
    }
  }

  async function acceptAnswer(answerId: string) {
    if (answerActionLockRef.current || busy || uploading) return;

    answerActionLockRef.current = true;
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
      answerActionLockRef.current = false;
      setBusy(false);
    }
  }

  async function reopenQuestion() {
    if (!question || answerActionLockRef.current || busy || uploading) return;

    answerActionLockRef.current = true;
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
      answerActionLockRef.current = false;
      setBusy(false);
    }
  }

  function renderImagePicker(
    media: DraftMedia[],
    update: (media: DraftMedia[]) => void,
    inputId: string,
  ) {
    return (
      <div
        role="group"
        aria-label="Answer image attachments"
        tabIndex={0}
        onPaste={(event) => {
          const pastedImages = Array.from(event.clipboardData.items)
            .filter((item) => item.kind === "file" && item.type.startsWith("image/"))
            .map((item) => item.getAsFile())
            .filter((file): file is File => file !== null);

          if (pastedImages.length > 0) {
            event.preventDefault();
            void uploadAnswerImages(pastedImages, media, update);
          }
        }}
        className={`space-y-3 rounded-xl border border-dashed p-3 transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#8AD7C5] ${
          draggingImages
            ? "border-[#8AD7C5] bg-[#8AD7C5]/10"
            : "border-white/10"
        }`}
        onDragEnter={(event) => {
          event.preventDefault();
          const containsFiles = Array.from(event.dataTransfer.types).includes("Files");
          if (
            containsFiles &&
            !busy &&
            !uploading &&
            media.length < MAX_ANSWER_IMAGES
          ) {
            setDraggingImages(true);
          }
        }}
        onDragOver={(event) => {
          if (Array.from(event.dataTransfer.types).includes("Files")) {
            event.preventDefault();
          }
        }}
        onDragLeave={(event) => {
          if (!event.currentTarget.contains(event.relatedTarget as Node | null)) {
            setDraggingImages(false);
          }
        }}
        onDrop={(event) => {
          const containsFiles = Array.from(event.dataTransfer.types).includes("Files");
          if (containsFiles) event.preventDefault();
          setDraggingImages(false);
          if (
            !containsFiles ||
            busy ||
            uploading ||
            media.length >= MAX_ANSWER_IMAGES
          ) return;
          void uploadAnswerImages(event.dataTransfer.files, media, update);
        }}
      >
        <input
          id={inputId}
          type="file"
          accept={ALLOWED_IMAGE_TYPES.join(",")}
          multiple
          aria-describedby={`${inputId}-help`}
          disabled={
            busy ||
            uploading ||
            media.length >= MAX_ANSWER_IMAGES
          }
          className="peer sr-only"
          onChange={(event) => {
            void uploadAnswerImages(
              event.target.files,
              media,
              update,
            );

            event.target.value = "";
          }}
        />

        <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5">
          <label
            htmlFor={inputId}
            className={`inline-flex items-center gap-2 rounded-lg border border-white/15 bg-[#182630]/90 px-3 py-2 text-xs font-bold text-[#D5DEDF] transition hover:border-[#8AD7C5]/45 hover:bg-[#243641] hover:text-white peer-focus-visible:outline peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-[#8AD7C5] ${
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
          <span
            id={`${inputId}-help`}
            className="text-[10px] leading-4 text-[#AEB8BC]"
          >
            JPEG, PNG, WebP or AVIF · up to 10 MB each · maximum 4 images
          </span>
        </div>
        <p className="text-[10px] text-[#AEB8BC]" aria-live="polite">
          {media.length >= MAX_ANSWER_IMAGES
            ? "Image limit reached. Remove an image before adding another."
            : draggingImages
              ? "Drop images here to attach them."
              : "You can drag and drop images here, or focus this area and paste an image."}
        </p>

        {uploading && (
          <div className="space-y-1">
            <div
              className="flex items-center justify-between text-xs text-[#C4CDD0]"
              role="status"
              aria-live="polite"
              aria-atomic="true"
            >
              <span>
                <span>Uploading image {uploadFilePosition.current} of {uploadFilePosition.total}…</span>
                <span className="ml-2 max-w-[12rem] truncate text-[#AEB8BC]" title={uploadFileName}>
                  {uploadFileName}
                </span>
              </span>
              <span>{uploadProgress}%</span>
            </div>

            <div
              className="h-1.5 overflow-hidden rounded-full bg-white/10"
              role="progressbar"
              aria-label="Image upload progress"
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
                className="flex w-20 flex-col items-center gap-1"
              >
                <div className="relative h-20 w-20 overflow-visible">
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
                    className="absolute -right-2 -top-2 z-10 rounded-full bg-rose-600 p-1 text-white shadow transition hover:bg-rose-700 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#8AD7C5] disabled:cursor-not-allowed disabled:opacity-50"
                  >
                    <X className="h-3 w-3" />
                  </button>
                </div>
                <span
                  title={item.fileName}
                  className="w-full truncate text-center text-[10px] leading-4 text-[#C4CDD0]"
                >
                  {item.fileName}
                </span>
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
        {media.map((item, index) => (
          <button
            key={item.id}
            type="button"
            onClick={() => setLightbox({ images: media, index })}
            className="group relative block h-28 w-28 overflow-hidden rounded-lg border border-white/15 bg-[#0B121A]/90 text-left shadow-md shadow-black/25 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#8AD7C5]"
            aria-label={`View image ${index + 1} of ${media.length}: ${item.fileName}`}
          >
            <Image
              src={item.url}
              alt={item.fileName}
              fill
              unoptimized
              sizes="112px"
              className="object-cover transition duration-200 group-hover:scale-105"
            />
            <span className="absolute inset-x-0 bottom-0 bg-black/65 px-1.5 py-1 text-center text-[9px] font-semibold text-white opacity-0 transition group-hover:opacity-100 group-focus-visible:opacity-100">
              View image
            </span>
          </button>
        ))}
      </div>
    );
  }

  return (
    <section
      className="contents"
    >
      <button
        type="button"
        onClick={toggleExpanded}
        aria-expanded={expanded}
        aria-controls={`answers-${postId}`}
        className="col-start-5 row-start-1 inline-flex min-h-9 max-w-full shrink-0 items-center justify-self-end gap-1.5 whitespace-nowrap rounded-full bg-[#147D72] px-2.5 py-2 text-[11px] font-extrabold text-white shadow-[0_2px_5px_rgba(0,0,0,0.18)] transition hover:bg-[#10685F] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#8AD7C5] sm:gap-2 sm:px-3 sm:text-xs"
      >
        <MessageSquareText className="h-4 w-4" />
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
      {expanded && loading && !question && (
        <div
          role="status"
          aria-live="polite"
          aria-label="Loading answers"
          className="mt-3 space-y-3"
        >
          <div className="flex items-center gap-2 text-xs font-medium text-[#D0D7D9]">
            <Loader2 className="h-4 w-4 animate-spin" />
            Loading answers…
          </div>
          {[0, 1].map((item) => (
            <div
              key={item}
              aria-hidden="true"
              className="animate-pulse rounded-xl border border-white/10 bg-[#101923]/85 p-3.5"
            >
              <div className="flex items-center gap-2 border-b border-white/[0.07] pb-3">
                <div className="h-8 w-8 rounded-full bg-white/10" />
                <div className="min-w-0 flex-1 space-y-2">
                  <div className="h-2.5 w-28 rounded bg-white/10" />
                  <div className="h-2 w-16 rounded bg-white/[0.07]" />
                </div>
              </div>
              <div className="space-y-2 pt-3">
                <div className="h-2.5 w-full rounded bg-white/[0.09]" />
                <div className="h-2.5 w-11/12 rounded bg-white/[0.09]" />
                <div className="h-2.5 w-2/3 rounded bg-white/[0.07]" />
              </div>
            </div>
          ))}
        </div>
      )}
      {expanded && loading && question && (
        <div role="status" aria-live="polite" className="mt-3 flex items-center gap-2 text-xs font-medium text-[#D0D7D9]">
          <Loader2 className="h-4 w-4 animate-spin" />
          Refreshing answers…
        </div>
      )}

      {expanded && !loading && !question && (
        <div
          role="alert"
          className="mt-3 rounded-xl border border-amber-300/25 bg-[#101923]/90 p-4"
        >
          <p className="text-sm font-bold text-[#F1F0EC]">
            We couldn&apos;t load this question.
          </p>
          <p className="mt-1 text-xs leading-5 text-[#C4CDD0]">
            {questionLoadError || "The question details are temporarily unavailable."}
            {" "}Your answer draft, if any, is still here.
          </p>
          <button
            type="button"
            onClick={() => void refresh()}
            disabled={loading}
            className="mt-3 inline-flex items-center gap-2 rounded-lg border border-[#8AD7C5]/35 bg-[#12352F]/70 px-3 py-2 text-xs font-extrabold text-[#BDE9DC] transition hover:bg-[#17473D] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#8AD7C5] disabled:cursor-not-allowed disabled:opacity-50"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            Try again
          </button>
        </div>
      )}
      {expanded && questionLoadError && question && !loading && (
        <div
          role="status"
          className="mt-3 flex flex-wrap items-center justify-between gap-2 rounded-lg border border-amber-300/20 bg-amber-950/20 px-3 py-2"
        >
          <p className="text-xs text-[#E7D9B9]">
            Couldn&apos;t refresh answers. Your currently displayed answers are still available.
          </p>
          <button
            type="button"
            onClick={() => void refresh()}
            className="inline-flex items-center gap-1 text-xs font-bold text-[#BDE9DC] underline underline-offset-2 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#8AD7C5]"
          >
            <RotateCcw className="h-3 w-3" />
            Retry
          </button>
        </div>
      )}

      {expanded && question && (
        <>
          <div className="flex justify-end">
            {question.canManage && question.status === "RESOLVED" && (
              <button
                type="button"
                onClick={() => void reopenQuestion()}
                disabled={busy || uploading}
                className="inline-flex items-center gap-1.5 rounded-md bg-[#E9F3E5] px-2.5 py-1.5 text-xs font-bold text-[#28613B] hover:bg-[#DCEED7] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#8AD7C5] disabled:opacity-50"
              >
                <RotateCcw className="h-3.5 w-3.5" />
                Reopen question
              </button>
            )}
          </div>

          <div className="mt-3 flex min-w-0 flex-wrap items-center justify-between gap-2 sm:mt-4">
            <h4 className="flex items-center gap-2 text-sm font-extrabold text-[#F1F0EC]">
              <MessageSquareText className="h-4 w-4 text-[#8AD7C5]" />
              Answers ({question.answers.length})
            </h4>
            {question.answers.length > 1 && (
              <label className="flex items-center gap-2 text-[11px] font-semibold text-[#C4CDD0]">
                <span>Sort by</span>
                <select
                  value={answerSortMode}
                  onChange={(event) =>
                    setAnswerSortMode(event.target.value as AnswerSortMode)
                  }
                  aria-label="Sort answers"
                  className="max-w-[11rem] rounded-lg border border-white/15 bg-[#101923]/90 px-2.5 py-2 text-xs font-bold text-[#F1F0EC] outline-none transition focus:border-[#8AD7C5]/70 focus:ring-2 focus:ring-[#8AD7C5]/15"
                >
                  <option value="accepted">Accepted first</option>
                  <option value="newest">Newest</option>
                  <option value="oldest">Oldest</option>
                  <option value="helpful">Most helpful</option>
                </select>
              </label>
            )}
          </div>

          {editingAnswerId !== null && (
            <p
              role="status"
              className="rounded-lg border border-[#8AD7C5]/25 bg-[#12352F]/55 px-3 py-2 text-xs leading-5 text-[#CDECE1]"
            >
              You are editing an answer. Save or cancel your edit before reacting to, accepting, or removing another answer.
            </p>
          )}

          {question.answers.length === 0 ? (
            <div className="mt-3 rounded-xl border border-dashed border-[#8AD7C5]/30 bg-[#101923]/75 px-4 py-6 text-center">
              <div className="mx-auto flex h-10 w-10 items-center justify-center rounded-full border border-[#8AD7C5]/25 bg-[#8AD7C5]/10">
                <MessageSquareText className="h-5 w-5 text-[#8AD7C5]" />
              </div>
              <p className="mt-3 text-sm font-extrabold text-[#F1F0EC]">
                No solutions yet
              </p>
              <p className="mx-auto mt-1 max-w-sm text-xs leading-5 text-[#C4CDD0]">
                Be the first to help this learner. Share your answer, explain your steps, or add a diagram to make your solution clearer.
              </p>
              {question.status === "OPEN" && (
                <button
                  type="button"
                  onClick={() => {
                    document.getElementById(`answer-${postId}`)?.focus();
                  }}
                  className="mt-3 inline-flex items-center justify-center rounded-lg border border-[#8AD7C5]/35 bg-[#12352F]/70 px-3 py-2 text-xs font-extrabold text-[#BDE9DC] transition hover:bg-[#17473D] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#8AD7C5]"
                >
                  Write the first solution
                </button>
              )}
            </div>
          ) : (
            <div className="mt-3 space-y-3">
              {[...question.answers]
                .sort((a, b) => {
                  // Keep accepted answers at the top in every sorting mode.
                  const acceptedDifference =
                    Number(b.isAccepted) - Number(a.isAccepted);
                  if (acceptedDifference !== 0) return acceptedDifference;

                  if (answerSortMode === "helpful") {
                    return b.helpfulCount - a.helpfulCount;
                  }

                  if (answerSortMode === "newest" || answerSortMode === "oldest") {
                    const timestamp = (answer: (typeof question.answers)[number]) => {
                      const rawDate = "createdAt" in answer ? answer.createdAt : null;
                      if (rawDate instanceof Date) return rawDate.getTime();
                      if (typeof rawDate === "string") return Date.parse(rawDate) || 0;
                      if (typeof rawDate === "number") return rawDate;
                      return 0;
                    };
                    const dateDifference = timestamp(b) - timestamp(a);
                    return answerSortMode === "newest"
                      ? dateDifference
                      : -dateDifference;
                  }

                  return 0;
                })
                .map((answer) => {
                const hasActiveEdit = editingAnswerId !== null;
                const answerDateValue = "createdAt" in answer ? answer.createdAt : null;
                const answerDateLabel = getAnswerDateLabel(answerDateValue);

                return (
                <article
                  key={answer.id}
                  className={`relative overflow-hidden rounded-xl border p-3.5 shadow-[0_5px_16px_rgba(0,0,0,0.18)] ${
                    answer.isAccepted
                      ? "border-[#65B99C]/45 bg-[#12352F]/90"
                      : "border-white/10 bg-[#101923]/90"
                  }`}
                >
                  <div className="flex min-w-0 flex-wrap items-center justify-between gap-2 border-b border-white/[0.07] pb-2.5">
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
                        {answerDateLabel && (
                          <time
                            dateTime={answerDateLabel.iso}
                            title={answerDateLabel.title}
                            className="mt-0.5 block text-[10px] font-medium text-[#8FA0A8]"
                          >
                            {answerDateLabel.label}
                          </time>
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
                      <p className="text-[11px] text-[#AEB8BC]">Press Ctrl+Enter or ⌘+Enter to save. Press Esc to cancel editing.</p>
                      <textarea
                        id={`edit-answer-${answer.id}`}
                        autoFocus
                        aria-describedby={`edit-answer-count-${answer.id}`}
                        onFocus={(event) => {
                          const end = event.currentTarget.value.length;
                          event.currentTarget.setSelectionRange(end, end);
                        }}
                        value={editingText}
                        onChange={(event) =>
                          setEditingText(event.target.value)
                        }
                        onKeyDown={(event) => {
                          if (
                            (event.metaKey || event.ctrlKey) &&
                            event.key === "Enter"
                          ) {
                            event.preventDefault();
                            void saveEdit(answer.id);
                            return;
                          }

                          if (event.key === "Escape" && !busy && !uploading) {
                            event.preventDefault();
                            requestCancelEdit();
                          }
                        }}
                        maxLength={5000}
                        rows={4}
                        disabled={busy || uploading}
                        className="w-full rounded-lg border border-white/15 bg-[#0B121A]/90 p-3 text-sm leading-6 text-[#F1F0EC] outline-none placeholder:text-[#AEB8BC] shadow-inner shadow-black/20 focus:border-[#8AD7C5]/70 focus:ring-2 focus:ring-[#8AD7C5]/15 disabled:opacity-60"
                      />
                      <p
                        id={`edit-answer-count-${answer.id}`}
                        aria-live="off"
                        className={`text-right text-[10px] ${
                          editingText.length >= 5000
                            ? "font-bold text-rose-300"
                            : editingText.length >= 4500
                              ? "font-semibold text-amber-300"
                              : "text-[#AEB8BC]"
                        }`}
                      >
                        {editingText.length.toLocaleString()} / 5,000 characters
                        <span className="ml-2">
                          ({(5000 - editingText.length).toLocaleString()} remaining)
                        </span>
                      </p>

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
                          className="rounded-lg bg-[#237D70] px-3 py-2 text-xs font-bold text-white shadow-sm focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#8AD7C5] disabled:opacity-50"
                        >
                          {busy ? "Saving…" : "Save edit"}
                        </button>

                        <button
                          type="button"
                          onClick={requestCancelEdit}
                          disabled={busy || uploading}
                          className="rounded-lg border border-white/15 bg-[#182630]/90 px-3 py-2 text-xs font-bold text-[#D5DEDF] transition hover:bg-[#243641] hover:text-white focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#8AD7C5] disabled:opacity-50"
                        >
                          Cancel
                        </button>
                      </div>
                    </div>
                  ) : (
                    <>
                      <p
                        className={`mt-2 whitespace-pre-wrap break-words text-sm leading-6 text-[#E5E9E8] ${
                          answer.content.length > 420 && !expandedAnswerIds.has(answer.id)
                            ? "line-clamp-5"
                            : ""
                        }`}
                      >
                        {answer.content}
                      </p>

                      {answer.content.length > 420 && (
                        <button
                          type="button"
                          aria-expanded={expandedAnswerIds.has(answer.id)}
                          onClick={() =>
                            setExpandedAnswerIds((current) => {
                              const next = new Set(current);
                              if (next.has(answer.id)) next.delete(answer.id);
                              else next.add(answer.id);
                              return next;
                            })
                          }
                          className="mt-1 rounded text-xs font-bold text-[#8AD7C5] transition-colors hover:text-[#B8F0DF] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#8AD7C5]"
                        >
                          {expandedAnswerIds.has(answer.id) ? "Show less" : "Show more"}
                        </button>
                      )}

                      {renderSavedAnswerImages(answer.media)}
                    </>
                  )}

                  <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-2 border-t border-white/10 pt-2.5">
                    {editingAnswerId !== answer.id && (
                      <button
                        type="button"
                        onClick={() => void copyAnswer(answer.content)}
                        className="inline-flex items-center gap-1.5 text-xs font-bold text-[#B8C1C7] transition-colors hover:text-[#8AD7C5] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#8AD7C5]"
                        aria-label="Copy answer text"
                      >
                        <Copy className="h-3.5 w-3.5" />
                        Copy answer
                      </button>
                    )}

                    {answer.canHelpful && (
                      <button
                        type="button"
                        onClick={() => void toggleHelpful(answer.id)}
                        disabled={busy || uploading || hasActiveEdit}
                        title={
                          hasActiveEdit
                            ? "Save or cancel your current edit first."
                            : undefined
                        }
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
                          onClick={(event) => {
                            editTriggerRef.current = event.currentTarget;
                            setEditingAnswerId(answer.id);
                            setEditingText(answer.content);
                            setEditingMedia(
                              toDraftMedia(answer.media),
                            );
                          }}
                          disabled={
                            busy ||
                            uploading ||
                            (editingAnswerId !== null && editingAnswerId !== answer.id)
                          }
                          title={
                            editingAnswerId !== null && editingAnswerId !== answer.id
                              ? "Finish or cancel your current edit first."
                              : undefined
                          }
                          className="text-xs font-bold text-[#8AD7C5] hover:underline focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#8AD7C5] disabled:cursor-not-allowed disabled:opacity-40"
                        >
                          Edit
                        </button>
                      )}

                    {answer.canEdit && (
                      <button
                        type="button"
                        onClick={() => void removeAnswer(answer.id)}
                        disabled={busy || uploading || hasActiveEdit}
                        title={
                          hasActiveEdit
                            ? "Save or cancel your current edit first."
                            : undefined
                        }
                        className="inline-flex items-center gap-1 text-xs font-bold text-rose-300 hover:underline focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#8AD7C5] disabled:opacity-50"
                      >
                        <Trash2 className="h-3 w-3" />
                        Remove
                      </button>
                    )}

                    {answer.canAccept && !answer.isAccepted && (
                      <button
                        type="button"
                        onClick={() => void acceptAnswer(answer.id)}
                        disabled={busy || uploading || hasActiveEdit}
                        title={
                          hasActiveEdit
                            ? "Save or cancel your current edit first."
                            : undefined
                        }
                        className="inline-flex items-center gap-1 rounded-lg bg-[#167D6B] px-3 py-2 text-xs font-bold text-white shadow-sm transition hover:bg-[#116858] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#8AD7C5] disabled:opacity-50"
                      >
                        <CheckCircle2 className="h-3.5 w-3.5" />
                        Accept answer
                      </button>
                    )}
                  </div>
                </article>
                );
              })}
            </div>
          )}

          {question.status === "OPEN" && !canParticipate && (
            <div
              role="note"
              className="mt-4 rounded-xl border border-white/10 bg-[#101923]/75 px-4 py-3"
            >
              <p className="text-sm font-bold text-[#E5E9E8]">
                {isAuthenticated
                  ? "Answering is currently unavailable"
                  : "Sign in to contribute an answer"}
              </p>
              <p className="mt-1 text-xs leading-5 text-[#B8C1C7]">
                {isAuthenticated
                  ? "Your account cannot currently add an answer to this question. You can still read the discussion and report content."
                  : "You can read the discussion now. Sign in to share a solution, explanation or diagram."}
              </p>
            </div>
          )}

          {canParticipate && question.status === "OPEN" && (
            <form
              onSubmit={submitAnswer}
              onKeyDown={(event) => {
                if (
                  (event.metaKey || event.ctrlKey) &&
                  event.key === "Enter"
                ) {
                  event.preventDefault();
                  event.currentTarget.requestSubmit();
                }
              }}
              className="mt-4 min-w-0 space-y-3 rounded-xl border border-white/10 bg-[#101923]/80 p-3 text-[#F1F0EC] shadow-lg shadow-black/20 sm:mt-5 sm:space-y-4 sm:p-4"
            >
              <div>
                <label
                  htmlFor={`answer-${postId}`}
                  className="block text-sm font-extrabold text-[#F1F0EC]"
                >
                  Submit a solution
                </label>
                <p className="mt-1 text-xs leading-5 text-[#C4CDD0]">
                  Use this space for your actual answer and working. For hints or general discussion, use the comments. Press Ctrl+Enter or ⌘+Enter to submit.
                </p>
              </div>

              <textarea
                id={`answer-${postId}`}
                aria-describedby={`answer-count-${postId}`}
                value={answerText}
                onChange={(event) => setAnswerText(event.target.value)}
                maxLength={5000}
                rows={3}
                placeholder="Explain your answer clearly. Show your working where helpful…"
                disabled={busy || uploading}
                className="w-full rounded-lg border border-white/15 bg-[#0B121A]/90 p-3.5 text-sm leading-6 text-[#F1F0EC] outline-none placeholder:text-[#AEB8BC] shadow-inner shadow-black/20 focus:border-[#8AD7C5]/70 focus:ring-2 focus:ring-[#8AD7C5]/15 disabled:opacity-60"
              />
              <p
                id={`answer-count-${postId}`}
                aria-live="off"
                className={`text-right text-[10px] ${
                  answerText.length >= 5000
                    ? "font-bold text-rose-300"
                    : answerText.length >= 4500
                      ? "font-semibold text-amber-300"
                      : "text-[#AEB8BC]"
                }`}
              >
                {answerText.length.toLocaleString()} / 5,000 characters
                <span className="ml-2">
                  ({(5000 - answerText.length).toLocaleString()} remaining)
                </span>
              </p>

              {renderImagePicker(
                answerMedia,
                setAnswerMedia,
                `answer-images-${postId}`,
              )}

              <div className="flex flex-wrap items-center justify-between gap-2">
                <button
                  type="button"
                  onClick={() => {
                    const hasDraftContent =
                      answerText.trim().length > 0 || answerMedia.length > 0;

                    if (
                      hasDraftContent &&
                      !window.confirm("Clear your answer draft and remove its attached images?")
                    ) {
                      return;
                    }

                    revokeTemporaryPreviews(answerMedia);
                    setAnswerText("");
                    setAnswerMedia([]);
                  }}
                  disabled={
                    busy ||
                    uploading ||
                    (!answerText && answerMedia.length === 0)
                  }
                  className="rounded-full border border-white/15 bg-[#182630]/90 px-4 py-2.5 text-xs font-bold text-[#D5DEDF] transition hover:border-white/25 hover:bg-[#243641] hover:text-white disabled:cursor-not-allowed disabled:opacity-40"
                >
                  Clear draft
                </button>

                <button
                  type="submit"
                  disabled={
                    busy ||
                    uploading ||
                    !answerText.trim()
                  }
                  className="inline-flex items-center gap-2 rounded-full bg-[#147D72] px-5 py-3 text-sm font-extrabold text-white shadow-[0_4px_12px_rgba(20,125,114,0.25)] transition hover:bg-[#10685F] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#8AD7C5] disabled:cursor-not-allowed disabled:bg-[#52615F] disabled:text-[#E0E7E4] disabled:opacity-100"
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

      {lightbox && lightbox.images[lightbox.index] && (
        <div
          className="fixed inset-0 z-[100] flex items-center justify-center bg-black/90 p-3 backdrop-blur-sm sm:p-6"
          role="dialog"
          aria-modal="true"
          aria-label="Answer image viewer"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget) setLightbox(null);
          }}
        >
          <button
            type="button"
            onClick={() => setLightbox(null)}
            className="absolute right-3 top-3 z-20 rounded-full border border-white/20 bg-[#17232B] p-2.5 text-white shadow-lg transition hover:bg-[#263A45] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#8AD7C5]"
            aria-label="Close image viewer"
          >
            <X className="h-5 w-5" />
          </button>

          {lightbox.images.length > 1 && (
            <>
              <button
                type="button"
                onClick={() => setLightbox((current) => current ? { ...current, index: (current.index - 1 + current.images.length) % current.images.length } : current)}
                className="absolute left-2 top-1/2 z-20 -translate-y-1/2 rounded-full border border-white/20 bg-[#17232B]/90 p-2.5 text-white shadow-lg transition hover:bg-[#263A45] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#8AD7C5] sm:left-5"
                aria-label="Previous image"
              >
                <ChevronLeft className="h-6 w-6" />
              </button>
              <button
                type="button"
                onClick={() => setLightbox((current) => current ? { ...current, index: (current.index + 1) % current.images.length } : current)}
                className="absolute right-2 top-1/2 z-20 -translate-y-1/2 rounded-full border border-white/20 bg-[#17232B]/90 p-2.5 text-white shadow-lg transition hover:bg-[#263A45] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#8AD7C5] sm:right-5"
                aria-label="Next image"
              >
                <ChevronRight className="h-6 w-6" />
              </button>
            </>
          )}

          <div className="relative flex h-full max-h-[88vh] w-full max-w-6xl flex-col items-center justify-center gap-3">
            <div className="relative min-h-0 w-full flex-1">
              <Image
                key={lightbox.images[lightbox.index].id}
                src={lightbox.images[lightbox.index].url}
                alt={lightbox.images[lightbox.index].fileName}
                fill
                unoptimized
                sizes="(max-width: 768px) 100vw, 90vw"
                className="object-contain"
                priority
              />
            </div>
            <div className="max-w-full truncate rounded-full border border-white/15 bg-[#17232B]/90 px-4 py-2 text-center text-xs font-semibold text-[#F1F0EC]" aria-live="polite">
              {lightbox.images[lightbox.index].fileName} · {lightbox.index + 1} of {lightbox.images.length}
            </div>
          </div>
        </div>
      )}
    </section>
  );
}
