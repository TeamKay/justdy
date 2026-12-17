
"use client";

import {
  useEffect,
  useRef,
  useState,
  type ChangeEvent,
  type FormEvent,
  type PointerEvent,
} from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import Image from "next/image";
import {
  ImagePlus,
  Loader2,
  Save,
  Send,
  X,
  Video,
  Globe2,
  Users,
  Lock,
  HelpCircle,
  Calculator,
  Sigma,
  Radical,
  Divide,
  ChevronDown,
} from "lucide-react";
import { toast } from "sonner";
import { authClient } from "@/lib/auth-client";

import {
  createSocialPost,
  updateSocialPost,
  cleanupUnattachedSocialPostMedia,
} from "@/app/actions/social-post";
import { uploadFileToStorage } from "@/lib/storage/client-upload";
import { getSocialPostText } from "@/lib/social/rich-text";

type Visibility = "PUBLIC" | "FOLLOWERS" | "ONLY_ME";
type ComposerPostType = "GENERAL" | "QUESTION";

const QUESTION_CATEGORIES = [
  ["MATHEMATICS", "Mathematics"],
  ["SCIENCE", "Science"],
  ["ENGLISH", "English"],
  ["COMPUTING", "Computing"],
  ["BUSINESS", "Business"],
  ["GENERAL_KNOWLEDGE", "General knowledge"],
  ["GENERAL", "General"],
] as const;

type ExistingMedia = {
  kind: "existing";
  id: string;
  url: string;
  fileName: string;
  mimeType: string;
  type: "IMAGE" | "VIDEO" | "FILE";
};

type NewMedia = {
  kind: "new";
  id: string;
  file: File;
  previewUrl: string;
  progress: number;
  uploadedId?: string;
  uploading: boolean;
  type: "IMAGE" | "VIDEO";
};

type SelectedMedia = ExistingMedia | NewMedia;
type PostLayout = "IMAGE_LEFT" | "TEXT_LEFT" | "IMAGE_TOP" | "TEXT_TOP";

type ComposerInitialMedia = {
  id: string;
  url: string;
  fileName: string;
  mimeType: string;
  type: "IMAGE" | "VIDEO" | "FILE";
  position: number;
};

type SocialPostComposerProps = {
  canParticipate: boolean;
  isAuthenticated: boolean;
  participationMessage?: string | null;
  mode?: "create" | "edit";
  postId?: string;
  initialContent?: string | null;
  initialVisibility?: Visibility;
  initialLayout?: PostLayout;
  initialMedia?: ComposerInitialMedia[];
  onClose?: () => void;
};

const backgroundImage =
  "linear-gradient(rgba(13, 18, 25, 0.48), rgba(13, 18, 25, 0.56)), url('/images/justdy-chalkboard-background.webp')";

const MAX_FILES = 6;
const MAX_FILE_SIZE = 256 * 1024 * 1024;
const MAX_TEXT_LENGTH = 3000;

const ACCEPTED_TYPES = [
  "image/jpeg",
  "image/png",
  "image/webp",
  "image/avif",
  "image/gif",
  "video/mp4",
  "video/webm",
  "video/quicktime",
];

function isVideo(file: File) {
  return file.type.startsWith("video/");
}

export default function SocialPostComposer({
  canParticipate,
  isAuthenticated,
  participationMessage,
  mode = "create",
  postId,
  initialContent = "",
  initialVisibility = "PUBLIC",
  initialLayout = "TEXT_TOP",
  initialMedia = [],
  onClose,
}: SocialPostComposerProps) {
  const router = useRouter();
  const { data: session } = authClient.useSession();
  const composerUser = session?.user;
  const composerName =
    typeof composerUser?.name === "string" && composerUser.name.trim()
      ? composerUser.name.trim()
      : "Your profile";
  const composerImage =
    typeof composerUser?.image === "string" && composerUser.image.trim()
      ? composerUser.image.trim()
      : null;
  const composerInitials = composerName
    .split(/\\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase())
    .join("") || "U";
  const fileInputRef = useRef<HTMLInputElement>(null);
  const videoInputRef = useRef<HTMLInputElement>(null);
  const contentTextareaRef = useRef<HTMLTextAreaElement>(null);
  const drawingCanvasRef = useRef<HTMLCanvasElement>(null);
  const [mathToolTab, setMathToolTab] = useState<"equations" | "shapes" | "drawing">("equations");
  const [isDrawing, setIsDrawing] = useState(false);

  const [content, setContent] = useState(() =>
    mode === "edit" ? getSocialPostText(initialContent) : initialContent ?? "",
  );
  const [visibility, setVisibility] = useState<Visibility>(initialVisibility);
  const [layout, setLayout] = useState<PostLayout>(initialLayout);
  const [postType, setPostType] = useState<ComposerPostType>("GENERAL");
  const [category, setCategory] =
    useState<(typeof QUESTION_CATEGORIES)[number][0]>("GENERAL");
  const [media, setMedia] = useState<SelectedMedia[]>(() =>
    mode === "edit"
      ? [...initialMedia]
          .sort((a, b) => a.position - b.position)
          .map((item) => ({ kind: "existing" as const, ...item }))
      : [],
  );
  const [publishing, setPublishing] = useState(false);
  const [showMathTools, setShowMathTools] = useState(false);
  const [latexInput, setLatexInput] = useState("\\frac{a}{b}");

  // Keep the latest media collection available to event handlers
  // and the unmount cleanup without relying on stale closures.
  const mediaRef = useRef<SelectedMedia[]>([]);

  useEffect(() => {
    mediaRef.current = media;
  }, [media]);

  // Delayed cleanup allows React Strict Mode's effect replay
  // to cancel a development-only cleanup before previews are revoked.
  const cleanupTimerRef =
    useRef<ReturnType<typeof setTimeout> | null>(null);

  const publishingRef = useRef(false);

  const busy =
    publishing || media.some((item) => item.kind === "new" && item.uploading);

  const extractedTextLength = getSocialPostText(content).length;

  const shapeLibrary = [
    {
      category: "Geometry & shapes",
      items: [
        ["Triangle", "△"], ["Square", "□"], ["Rectangle", "▭"], ["Circle", "○"],
        ["Ellipse", "⬭"], ["Diamond", "◇"], ["Pentagon", "⬠"], ["Hexagon", "⬡"],
        ["Octagon", "⯃"], ["Star", "☆"], ["Cube", "□"], ["Sphere", "◯"],
        ["Angle", "∠"], ["Right angle", "∟"], ["Arc", "⌒"], ["Perpendicular", "⊥"],
        ["Parallel", "∥"], ["Congruent", "≅"], ["Similar", "∼"], ["Degrees", "°"],
      ],
    },
    {
      category: "Algebra & number theory",
      items: [
        ["Plus", "+"], ["Minus", "−"], ["Multiply", "×"], ["Divide", "÷"],
        ["Not equal", "≠"], ["Approximately", "≈"], ["Less than or equal", "≤"], ["Greater than or equal", "≥"],
        ["Plus or minus", "±"], ["Infinity", "∞"], ["Square root", "√"], ["Pi", "π"],
        ["Therefore", "∴"], ["Because", "∵"], ["Proportional", "∝"], ["Factorial", "!"],
        ["Element of", "∈"], ["Not an element", "∉"], ["Subset", "⊂"], ["Empty set", "∅"],
      ],
    },
    {
      category: "Calculus & analysis",
      items: [
        ["Integral", "∫"], ["Double integral", "∬"], ["Triple integral", "∭"], ["Contour integral", "∮"],
        ["Partial derivative", "∂"], ["Nabla", "∇"], ["Summation", "∑"], ["Product", "∏"],
        ["Limit", "lim"], ["Delta", "Δ"], ["Epsilon", "ε"], ["Theta", "θ"],
      ],
    },
    {
      category: "Set theory, logic & statistics",
      items: [
        ["Union", "∪"], ["Intersection", "∩"], ["Universal", "∀"], ["Exists", "∃"],
        ["And", "∧"], ["Or", "∨"], ["Not", "¬"], ["Implies", "⇒"],
        ["Equivalent", "⇔"], ["Probability", "P( )"], ["Mean", "x̄"], ["Sample", "n"],
        ["Standard deviation", "σ"], ["Variance", "σ²"], ["Correlation", "ρ"], ["Median", "M"],
      ],
    },
    {
      category: "Physics & engineering",
      items: [
        ["Force", "F⃗"], ["Velocity", "v⃗"], ["Acceleration", "a⃗"], ["Omega", "ω"],
        ["Lambda", "λ"], ["Mu", "μ"], ["Micro", "µ"], ["Ohm", "Ω"],
        ["Degree Celsius", "°C"], ["Degree Fahrenheit", "°F"], ["Per mille", "‰"], ["Vector", "→"],
        ["Right arrow", "⟶"], ["Double arrow", "↔"], ["Up arrow", "↑"], ["Down arrow", "↓"],
      ],
    },
    {
      category: "Chemistry & biology",
      items: [
        ["Reaction arrow", "⟶"], ["Reversible reaction", "⇌"], ["Equilibrium", "⇄"], ["Male", "♂"],
        ["Female", "♀"], ["Micro symbol", "µ"], ["Delta change", "Δ"], ["Alpha", "α"],
        ["Beta", "β"], ["Gamma", "γ"], ["Kappa", "κ"], ["Chi", "χ"],
      ],
    },
    {
      category: "Charts, diagrams & flow",
      items: [
        ["Arrow", "→"], ["Double arrow", "↔"], ["Up arrow", "↑"], ["Down arrow", "↓"],
        ["Left arrow", "←"], ["Right angle arrow", "↳"], ["Box", "▢"], ["Filled circle", "●"],
        ["Open circle", "○"], ["Diamond node", "◇"], ["Dashed line", "┄"], ["Solid line", "─"],
      ],
    },
  ] as const;

  const mathSymbols = [
    { label: "Fraction", value: "\\frac{a}{b}" },
    { label: "Square root", value: "\\sqrt{x}" },
    { label: "Power", value: "x^{2}" },
    { label: "Subscript", value: "x_{1}" },
    { label: "Pi", value: "\\pi" },
    { label: "Theta", value: "\\theta" },
    { label: "Plus/minus", value: "\\pm" },
    { label: "Not equal", value: "\\neq" },
    { label: "Less/equal", value: "\\leq" },
    { label: "Greater/equal", value: "\\geq" },
    { label: "Integral", value: "\\int_{a}^{b}" },
    { label: "Summation", value: "\\sum_{i=1}^{n}" },
    { label: "Infinity", value: "\\infty" },
    { label: "Multiply", value: "\\times" },
    { label: "Divide", value: "\\div" },
    { label: "Angle", value: "\\angle" },
  ];

  function insertLatex(value: string) {
    const textarea = contentTextareaRef.current;
    const insertion = ` \\(${value}\\) `;

    if (!textarea) {
      setContent((current) => `${current}${insertion}`);
      return;
    }

    const start = textarea.selectionStart;
    const end = textarea.selectionEnd;
    const nextContent =
      content.slice(0, start) + insertion + content.slice(end);

    setContent(nextContent);
    requestAnimationFrame(() => {
      textarea.focus();
      const cursor = start + insertion.length;
      textarea.setSelectionRange(cursor, cursor);
    });
  }

  function insertAtCursor(value: string) {
    const textarea = contentTextareaRef.current;
    if (!textarea) {
      setContent((current) => `${current}${value}`);
      return;
    }
    const start = textarea.selectionStart;
    const end = textarea.selectionEnd;
    const next = content.slice(0, start) + value + content.slice(end);
    setContent(next);
    requestAnimationFrame(() => {
      textarea.focus();
      const cursor = start + value.length;
      textarea.setSelectionRange(cursor, cursor);
    });
  }

  function startDrawing(event: PointerEvent<HTMLCanvasElement>) {
    const canvas = drawingCanvasRef.current;
    const context = canvas?.getContext("2d");
    if (!canvas || !context) return;
    const rect = canvas.getBoundingClientRect();
    const scaleX = canvas.width / rect.width;
    const scaleY = canvas.height / rect.height;
    const x = (event.clientX - rect.left) * scaleX;
    const y = (event.clientY - rect.top) * scaleY;
    canvas.setPointerCapture(event.pointerId);
    context.beginPath();
    context.moveTo(x, y);
    context.strokeStyle = "#3987FF";
    context.lineWidth = 4;
    context.lineCap = "round";
    context.lineJoin = "round";
    setIsDrawing(true);
  }

  function continueDrawing(event: PointerEvent<HTMLCanvasElement>) {
    if (!isDrawing) return;
    const canvas = drawingCanvasRef.current;
    const context = canvas?.getContext("2d");
    if (!canvas || !context) return;
    const rect = canvas.getBoundingClientRect();
    context.lineTo((event.clientX - rect.left) * (canvas.width / rect.width), (event.clientY - rect.top) * (canvas.height / rect.height));
    context.stroke();
  }

  function finishDrawing() {
    setIsDrawing(false);
  }

  function clearDrawing() {
    const canvas = drawingCanvasRef.current;
    const context = canvas?.getContext("2d");
    if (canvas && context) context.clearRect(0, 0, canvas.width, canvas.height);
  }

  function addDrawingToPost() {
    const canvas = drawingCanvasRef.current;
    if (!canvas) return;
    canvas.toBlob((blob) => {
      if (!blob) {
        toast.error("Could not save your drawing. Please try again.");
        return;
      }
      const file = new File([blob], `justdy-drawing-${Date.now()}.png`, { type: "image/png" });
      const item: SelectedMedia = {
        kind: "new",
        id: crypto.randomUUID(),
        file,
        previewUrl: URL.createObjectURL(file),
        progress: 0,
        uploading: false,
        type: "IMAGE",
      };
      updateMedia((current) => [...current, item]);
      setShowMathTools(false);
      toast.success("Drawing added to your post.");
    }, "image/png");
  }

  function updateMedia(
    updater: (current: SelectedMedia[]) => SelectedMedia[],
  ) {
    const next = updater(mediaRef.current);

    mediaRef.current = next;
    setMedia(next);
  }

  useEffect(() => {
    if (cleanupTimerRef.current) {
      clearTimeout(cleanupTimerRef.current);
      cleanupTimerRef.current = null;
    }

    return () => {
      cleanupTimerRef.current = setTimeout(() => {
        mediaRef.current.forEach((item) => {
          if (item.kind === "new") URL.revokeObjectURL(item.previewUrl);
        });

        mediaRef.current = [];
        cleanupTimerRef.current = null;
      }, 0);
    };
  }, []);

  function handleFileSelection(
    event: ChangeEvent<HTMLInputElement>,
  ) {
    const selectedFiles = Array.from(
      event.target.files ?? [],
    );

    // Allow selecting the same file again later.
    event.target.value = "";

    if (selectedFiles.length === 0) return;

    const currentMedia = mediaRef.current;
    const accepted: SelectedMedia[] = [];

    let videoCount = currentMedia.filter((item) => item.type === "VIDEO").length;

    for (const file of selectedFiles) {
      if (currentMedia.length + accepted.length >= MAX_FILES) {
        toast.error(
          `You can attach up to ${MAX_FILES} files.`,
        );
        break;
      }

      if (!ACCEPTED_TYPES.includes(file.type)) {
        toast.error(`Unsupported file type: ${file.name}`);
        continue;
      }

      if (file.size <= 0 || file.size > MAX_FILE_SIZE) {
        toast.error(
          `${file.name} must be no larger than 256 MiB.`,
        );
        continue;
      }

      if (isVideo(file)) {
        videoCount += 1;

        if (videoCount > 1) {
          videoCount -= 1;
          toast.error(
            "You can attach only one video per post.",
          );
          continue;
        }
      }

      accepted.push({
        kind: "new",
        id: crypto.randomUUID(),
        file,
        previewUrl: URL.createObjectURL(file),
        progress: 0,
        uploading: false,
        type: isVideo(file) ? "VIDEO" : "IMAGE",
      });
    }

    if (accepted.length > 0) {
      updateMedia((current) => [
        ...current,
        ...accepted,
      ]);
    }
  }

  function removeMedia(id: string) {
    const item = mediaRef.current.find(
      (entry) => entry.id === id,
    );

    if (!item || (item.kind === "new" && item.uploading) || publishingRef.current) {
      return;
    }

    updateMedia((current) =>
      current.filter((entry) => entry.id !== id),
    );

    if (item.kind === "new") URL.revokeObjectURL(item.previewUrl);
  }

  async function uploadSelectedMedia() {
    const uploadedIds: string[] = [];

    // Existing attachments remain attached unless the user removes them.
    const selectedItems = [...mediaRef.current];

    for (const item of selectedItems) {
      if (item.kind === "existing") {
        uploadedIds.push(item.id);
        continue;
      }
      if (item.uploadedId) {
        uploadedIds.push(item.uploadedId);
        continue;
      }

      updateMedia((current) =>
        current.map((entry) =>
          entry.kind === "new" && entry.id === item.id
            ? {
                ...entry,
                uploading: true,
                progress: 0,
              }
            : entry,
        ),
      );

      try {
        const result = await uploadFileToStorage({
          file: item.file,
          purpose: "SOCIAL_POST",

          onProgress: (progress) => {
            updateMedia((current) =>
              current.map((entry) =>
                entry.kind === "new" && entry.id === item.id
                  ? { ...entry, progress }
                  : entry,
              ),
            );
          },
        });

        uploadedIds.push(result.id);

        updateMedia((current) =>
          current.map((entry) =>
            entry.kind === "new" && entry.id === item.id
              ? {
                  ...entry,
                  uploading: false,
                  progress: 100,
                  uploadedId: result.id,
                }
              : entry,
          ),
        );
      } catch (error) {
        updateMedia((current) =>
          current.map((entry) =>
            entry.kind === "new" && entry.id === item.id
              ? {
                  ...entry,
                  uploading: false,
                }
              : entry,
          ),
        );

        throw error;
      }
    }

    return uploadedIds;
  }

  async function handleSubmit(
    event: FormEvent<HTMLFormElement>,
  ) {
    event.preventDefault();

    if (publishingRef.current || busy) return;

    if (!isAuthenticated) {
      toast.error(
        "Please sign in to publish a post.",
      );
      return;
    }

    if (!canParticipate) {
      toast.error(
        participationMessage ||
          "Your account is not eligible to publish yet.",
      );
      return;
    }

    if (postType === "QUESTION" && !content.trim()) {
      toast.error("Write your question before publishing.");
      return;
    }

    if (
      postType === "GENERAL" &&
      !content.trim() &&
      mediaRef.current.length === 0
    ) {
      toast.error(
        "Write something or attach at least one photo or video.",
      );
      return;
    }

    if (extractedTextLength > MAX_TEXT_LENGTH) {
      toast.error(
        "Your post cannot exceed 3,000 characters.",
      );
      return;
    }

    publishingRef.current = true;
    setPublishing(true);
    window.dispatchEvent(new Event("justdy:post-submitting"));

    let newlyUploadedIds: string[] = [];

    try {
      const mediaIds = await uploadSelectedMedia();
      newlyUploadedIds = mediaRef.current
        .filter(
          (item): item is NewMedia =>
            item.kind === "new" && Boolean(item.uploadedId),
        )
        .map((item) => item.uploadedId as string);

      const result =
        mode === "edit" && postId
          ? await updateSocialPost({
              postId,
              content,
              mediaIds,
              visibility,
              layout,
            })
          : await createSocialPost({
              content,
              mediaIds,
              visibility,
              layout,
              postType,
              category,
            });

      if (!result.success) {
        throw new Error(result.error);
      }

      mediaRef.current.forEach((item) => {
        if (item.kind === "new") URL.revokeObjectURL(item.previewUrl);
      });
      updateMedia(() => []);

      if (mode === "edit") {
        toast.success("Your post has been updated.");
        onClose?.();
      } else {
        setContent("");
        setVisibility("PUBLIC");
        setLayout("TEXT_TOP");
        setPostType("GENERAL");
        setCategory("GENERAL");
        setShowMathTools(false);
        setLatexInput("\\frac{a}{b}");
        toast.success("Your post has been published.");
      }

      window.dispatchEvent(
        new Event(mode === "edit" ? "justdy:post-updated" : "justdy:post-published"),
      );
      router.refresh();
    } catch (error) {
      if (mode === "edit" && newlyUploadedIds.length > 0) {
        const cleanup = await cleanupUnattachedSocialPostMedia(newlyUploadedIds);
        if (!cleanup.success) {
          console.error("Uploaded media cleanup failed:", cleanup.error);
        }
      }

      toast.error(mode === "edit" ? "Unable to update your post" : "Unable to publish your post", {
        description:
          error instanceof Error
            ? error.message
            : "Please try again.",
      });
    } finally {
      publishingRef.current = false;
      setPublishing(false);
      window.dispatchEvent(
        new Event("justdy:post-submission-finished"),
      );
    }
  }

  // Guest browsing remains available, but guests cannot publish.
  if (!isAuthenticated) {
    return (
      <section className="rounded-2xl border border-white/[0.09] bg-[#171A21] p-5 text-[#F1F0EC] shadow-[0_12px_35px_rgba(0,0,0,0.28)]">
        <h2 className="text-lg font-bold text-[#F1F0EC]">
          Join the conversation
        </h2>

        <p className="mt-2 text-sm leading-6 text-[#9DA6B5]">
          Sign in and create your learning profile to share
          posts, ask questions and participate in the
          Justdy community.
        </p>

        <Link
          href="/auth?mode=signin"
          className="mt-4 inline-flex rounded-xl bg-[#3987FF] px-5 py-3 text-sm font-bold text-white transition hover:bg-[#2F76E5]"
        >
          Sign in to participate
        </Link>
      </section>
    );
  }

  // Authenticated users who have not met the centralized
  // participation requirements cannot publish.
  if (!canParticipate) {
    return (
      <section className="rounded-2xl border border-white/[0.09] bg-[#171A21] p-5 text-[#F1F0EC] shadow-[0_12px_35px_rgba(0,0,0,0.28)]">
        <h2 className="text-lg font-bold text-[#F1F0EC]">
          Complete your community access
        </h2>

        <p className="mt-2 text-sm leading-6 text-[#9DA6B5]">
          {participationMessage ||
            "Your account needs an active, verified community profile before you can publish."}
        </p>

        <Link
          href="/auth?mode=signin"
          className="mt-4 inline-flex rounded-xl bg-[#3987FF] px-5 py-3 text-sm font-bold text-white transition hover:bg-[#2F76E5]"
        >
          Continue
        </Link>
      </section>
    );
  }

  return (
    <form
      onSubmit={handleSubmit}
      style={{ backgroundImage }}
      className="mx-auto flex h-full min-h-0 w-full max-w-3xl flex-col overflow-hidden rounded-none border border-[#8b7355]/50 bg-[#17211f] bg-cover bg-center bg-no-repeat text-[#F1F0EC] shadow-[0_20px_60px_rgba(0,0,0,0.4)] sm:h-auto sm:max-h-[90dvh] sm:rounded-2xl"
    >
      {/* Composer heading */}
      <div className="shrink-0 border-b border-white/[0.08] bg-[#171A21]/95 px-4 py-3 sm:px-6 sm:py-4">
        <div className={`flex min-w-0 items-center gap-3 ${mode === "create" ? "pr-11" : ""}`}>
          <div className="relative h-11 w-11 shrink-0 overflow-hidden rounded-full bg-[#202530] ring-1 ring-white/10">
            {composerImage ? (
              <Image
                src={composerImage}
                alt={`${composerName}'s profile`}
                fill
                sizes="44px"
                unoptimized
                className="object-cover"
              />
            ) : (
              <span className="flex h-full w-full items-center justify-center text-sm font-extrabold text-[#3987FF]">
                {composerInitials}
              </span>
            )}
          </div>
          <div className="min-w-0 flex-1">
            <h2 className="truncate text-base font-extrabold tracking-tight text-[#F1F0EC] sm:text-lg">
              {mode === "edit" ? "Edit post" : "Create post"}
            </h2>
            <p className="mt-0.5 truncate text-xs text-[#9DA6B5]">
              {mode === "edit" ? `Posting as ${composerName} · Update your community post` : `Posting as ${composerName}`}
            </p>
          </div>
          {mode === "edit" && (
            <button
              type="button"
              onClick={onClose}
              disabled={busy}
              aria-label="Close editor"
              className="shrink-0 rounded-full border border-white/10 p-2 text-[#9DA6B5] transition hover:border-white/20 hover:bg-white/10 hover:text-white disabled:opacity-50"
            >
              <X className="h-5 w-5" />
            </button>
          )}
        </div>

      </div>

      {mode === "create" && (
      <div className="shrink-0 border-b border-white/[0.08] bg-[#171A21]/95 px-4 py-3 sm:px-6">
        <p className="mb-2 text-[10px] font-extrabold uppercase tracking-[0.16em] text-[#8993A4]">What are you sharing today?</p>
        <div className="grid grid-cols-2 gap-2">
          <button
            type="button"
            onClick={() => setPostType("GENERAL")}
            disabled={busy}
            aria-pressed={postType === "GENERAL"}
            className={`flex min-w-0 items-center gap-2.5 rounded-xl border px-3 py-2.5 text-left transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#3987FF] ${
              postType === "GENERAL"
                ? "border-[#3987FF]/60 bg-[#3987FF]/[0.12] text-[#EAF2FF]"
                : "border-white/[0.08] bg-[#202530]/70 text-[#AAB4C3] hover:border-white/20 hover:bg-[#202530]"
            }`}
          >
            <span className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-lg ${postType === "GENERAL" ? "bg-[#3987FF] text-white" : "bg-white/[0.06] text-[#9DA6B5]"}`}><Send className="h-4 w-4" /></span>
            <span className="min-w-0"><span className="block text-xs font-bold">Share a post</span><span className="mt-0.5 block text-[10px] text-[#8993A4]">An idea, note, or media</span></span>
          </button>
          <button
            type="button"
            onClick={() => setPostType("QUESTION")}
            disabled={busy}
            aria-pressed={postType === "QUESTION"}
            className={`flex min-w-0 items-center gap-2.5 rounded-xl border px-3 py-2.5 text-left transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#3987FF] ${
              postType === "QUESTION"
                ? "border-[#3987FF]/60 bg-[#3987FF]/[0.12] text-[#EAF2FF]"
                : "border-white/[0.08] bg-[#202530]/70 text-[#AAB4C3] hover:border-white/20 hover:bg-[#202530]"
            }`}
          >
            <span className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-lg ${postType === "QUESTION" ? "bg-[#3987FF] text-white" : "bg-white/[0.06] text-[#9DA6B5]"}`}><HelpCircle className="h-4 w-4" /></span>
            <span className="min-w-0"><span className="block text-xs font-bold">Ask a question</span><span className="mt-0.5 block text-[10px] text-[#8993A4]">Invite explanations and answers</span></span>
          </button>
        </div>
        {postType === "QUESTION" && (
          <label className="mt-3 flex items-center justify-between gap-3 text-xs font-semibold text-[#9DA6B5]">
            <span>Choose a subject</span>
            <select
              value={category}
              onChange={(event) => setCategory(event.target.value as (typeof QUESTION_CATEGORIES)[number][0])}
              disabled={busy}
              className="max-w-44 rounded-lg border border-white/[0.10] bg-[#202530] px-3 py-2 text-xs text-[#F1F0EC] outline-none focus:border-[#3987FF] focus:ring-2 focus:ring-[#3987FF]/25"
            >
              {QUESTION_CATEGORIES.map(([value, label]) => <option key={value} value={value}>{label}</option>)}
            </select>
          </label>
        )}
      </div>
      )}

      {/* Main writing area */}
      <div className="flex min-h-0 flex-1 flex-col overflow-y-auto px-4 pb-4 pt-4 sm:px-6 sm:pb-6 sm:pt-5">
        <label
          htmlFor="social-post-content"
          className="sr-only"
        >
          Write a community post
        </label>
        <textarea
          ref={contentTextareaRef}
          id="social-post-content"
          value={content}
          onChange={(event) => setContent(event.target.value)}
          placeholder={
            postType === "QUESTION"
              ? "Write your question clearly. Include what you have tried and where you are stuck..."
              : "What's on your mind? Share an idea, explain something you learned, or start a discussion..."
          }
          rows={5}
          maxLength={100000}
          disabled={busy}
          className="min-h-[38vh] w-full flex-1 resize-none border border-white/[0.08] bg-[#202530] px-5 py-5 text-[15px] leading-8 text-[#F1F0EC] shadow-[0_8px_24px_rgba(0,0,0,0.24)] outline-none transition placeholder:text-[#8993A4] focus:ring-4 focus:ring-[#3987FF]/15 disabled:opacity-60 sm:min-h-[220px] sm:flex-none sm:text-base [clip-path:polygon(1.1%_0.7%,8%_0.2%,16%_0.8%,24%_0.1%,32%_0.6%,40%_0%,48%_0.7%,56%_0.2%,64%_0.8%,72%_0.1%,80%_0.6%,88%_0%,98.8%_0.7%,99.4%_8%,100%_16%,99.3%_24%,100%_32%,99.4%_40%,100%_48%,99.2%_56%,99.8%_64%,99.3%_72%,100%_80%,99.5%_88%,99%_99.1%,92%_99.6%,84%_99%,76%_100%,68%_99.3%,60%_100%,52%_99.4%,44%_100%,36%_99.2%,28%_99.8%,20%_99.3%,12%_100%,1%_99.2%,0.5%_92%,0%_84%,0.7%_76%,0%_68%,0.8%_60%,0%_52%,0.6%_44%,0%_36%,0.7%_28%,0%_20%,0.6%_12%)] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#3987FF]"
        />
        <div className="flex pt-2 min-w-0 items-end justify-end gap-3 sm:justify-end">

            <p
              className={`shrink-0 text-xs ${
                extractedTextLength > MAX_TEXT_LENGTH
                  ? "font-semibold text-red-600"
                  : "text-[#C4C7CC]"
              }`}
            >
              {extractedTextLength.toLocaleString()}/{MAX_TEXT_LENGTH}
            </p>
          </div>

        {/* Selected media previews */}
        {media.length > 0 && (
          <div className="mt-4">
            <div className="mb-2 flex items-center justify-between">
              <p className="text-xs font-bold text-[#F1F0EC]">
                Attachments
              </p>
              <span className="text-xs text-[#8993A4]">
                {media.length} of {MAX_FILES}
              </span>
            </div>
            <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3 sm:gap-3">
              {media.map((item) => {
                const mediaUrl = item.kind === "existing" ? item.url : item.previewUrl;
                const mediaName = item.kind === "existing" ? item.fileName : item.file.name;
                return (
                <div
                  key={item.id}
                  className="relative aspect-square overflow-hidden border border-white/[0.10] bg-[#202530] shadow-[0_8px_20px_rgba(0,0,0,0.28)] [clip-path:polygon(1%_1%,10%_0%,20%_1%,30%_0%,40%_1%,50%_0%,60%_1%,70%_0%,80%_1%,90%_0%,99%_1%,100%_10%,99%_20%,100%_30%,99%_40%,100%_50%,99%_60%,100%_70%,99%_80%,100%_90%,99%_99%,90%_100%,80%_99%,70%_100%,60%_99%,50%_100%,40%_99%,30%_100%,20%_99%,10%_100%,1%_99%,0%_90%,1%_80%,0%_70%,1%_60%,0%_50%,1%_40%,0%_30%,1%_20%,0%_10%)]"
                >
                  {item.type === "VIDEO" ? (
                    <video
                      src={mediaUrl}
                      controls
                      className="h-full w-full object-cover"
                    />
                  ) : item.type === "FILE" ? (
                    <div className="flex h-full flex-col items-center justify-center gap-2 p-3 text-center text-[#9DA6B5]">
                      <ImagePlus className="h-8 w-8" />
                      <span className="break-all text-xs">{mediaName}</span>
                    </div>
                  ) : (
                    <Image
                      src={mediaUrl}
                      alt={mediaName}
                      width={400}
                      height={400}
                      unoptimized
                      className="h-full w-full object-cover"
                    />
                  )}

                  <button
                    type="button"
                    onClick={() => removeMedia(item.id)}
                    disabled={busy}
                    aria-label={`Remove ${mediaName}`}
                    className="absolute right-2 top-2 rounded-full bg-black/70 p-2 text-white shadow-md transition hover:bg-black/85 disabled:opacity-50"
                  >
                    <X className="h-4 w-4" />
                  </button>

                  {item.kind === "new" && item.uploading && (
                    <div className="absolute inset-x-0 bottom-0 bg-black/70 px-2.5 py-2 text-xs text-white">
                      Uploading {item.progress}%
                      <div className="mt-1.5 h-1 overflow-hidden rounded-full bg-white/30">
                        <div
                          className="h-full rounded-full bg-[#6ED5C4] transition-all"
                          style={{ width: `${item.progress}%` }}
                        />
                      </div>
                    </div>
                  )}

                  {item.kind === "new" && item.uploadedId && (
                    <div className="absolute bottom-2 left-2 rounded-full bg-[#147D72] px-2.5 py-1 text-[10px] font-bold text-white shadow">
                      Uploaded
                    </div>
                  )}
                </div>
              );})}
            </div>
          </div>
        )}

        {/* Media and subject tools */}
        <div className="mt-2 shrink-0 rounded-lg border border-white/[0.08] bg-[#171A21]/95 p-3 shadow-inner shadow-black/20">
          <div className="flex w-full flex-nowrap items-center gap-2">
            <div className="relative w-[108px] min-w-0 shrink-0 sm:w-[132px]">

              <label className="sr-only" htmlFor="social-post-visibility">Post visibility</label>
              <select
                id="social-post-visibility"
                value={visibility}
                onChange={(event) => setVisibility(event.target.value as Visibility)}
                disabled={busy}
                aria-label="Post visibility"
                className="w-full appearance-none rounded-xl border border-white/[0.10] bg-[#202530] py-2.5 pl-2.5 pr-7 text-[11px] font-bold text-[#F1F0EC] outline-none transition focus:border-[#3987FF]/70 focus:ring-2 focus:ring-[#3987FF]/15 disabled:opacity-50 sm:pl-3 sm:pr-9 sm:text-xs"
              >
                <option value="PUBLIC">Public</option>
                <option value="FOLLOWERS">Followers</option>
                <option value="ONLY_ME">Only me</option>
              </select>
              {visibility === "PUBLIC" ? (
                <Globe2 className="pointer-events-none absolute right-2 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[#3987FF] sm:right-3" />
              ) : visibility === "FOLLOWERS" ? (
                <Users className="pointer-events-none absolute right-2 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[#3987FF] sm:right-3" />
              ) : (
                <Lock className="pointer-events-none absolute right-2 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[#3987FF] sm:right-3" />
              )}
            </div>

            {mode === "edit" && (
              <div className="relative min-w-0 w-[132px] shrink-0 sm:w-[165px]">
                <label className="sr-only" htmlFor="social-post-layout">
                  Post layout
                </label>
                <select
                  id="social-post-layout"
                  value={layout}
                  onChange={(event) =>
                    setLayout(event.target.value as PostLayout)
                  }
                  disabled={busy}
                  aria-label="Post layout"
                  className="w-full appearance-none rounded-xl border border-white/[0.10] bg-[#202530] py-2.5 pl-2.5 pr-7 text-[10px] font-semibold text-[#F1F0EC] outline-none transition focus:border-[#3987FF]/60 sm:px-3 sm:pr-8 sm:text-xs"
                >
                  <option value="TEXT_TOP">Text above media</option>
                  <option value="IMAGE_TOP">Media above text</option>
                  <option value="IMAGE_LEFT">Media on left</option>
                  <option value="TEXT_LEFT">Text on left</option>
                </select>
                <ChevronDown className="pointer-events-none absolute right-2 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[#C4C7CC]" />
              </div>
            )}

            <input
              ref={fileInputRef}
            type="file"
            accept="image/jpeg,image/png,image/webp,image/avif,image/gif"
            multiple
            onChange={handleFileSelection}
            disabled={busy || media.length >= MAX_FILES}
            className="hidden"
          />
          <input
            ref={videoInputRef}
            type="file"
            accept="video/mp4,video/webm,video/quicktime"
            onChange={handleFileSelection}
            disabled={busy || media.length >= MAX_FILES}
            className="hidden"
          />

          <div className="ml-auto flex min-w-0 flex-1 items-center justify-end gap-1.5 sm:gap-2">
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              disabled={busy || media.length >= MAX_FILES}
              aria-label="Add photos"
              title="Add photos"
              className="inline-flex size-10 shrink-0 items-center justify-center gap-2 rounded-xl border border-[#3987FF]/25 bg-[#202C40] px-2 py-2 text-xs font-bold text-[#C9DDFF] transition hover:border-[#3987FF]/60 hover:bg-[#263B5B] disabled:cursor-not-allowed disabled:opacity-40 sm:h-11 sm:w-auto sm:min-w-[104px] sm:px-3"
            >
              <ImagePlus className="h-4 w-4" />
              <span className="hidden sm:inline">Photos</span>
            </button>

            <button
              type="button"
              onClick={() => videoInputRef.current?.click()}
              disabled={busy || media.length >= MAX_FILES || media.some((item) => item.type === "VIDEO")}
              aria-label="Add video"
              title="Add video"
              className="inline-flex size-10 shrink-0 items-center justify-center gap-2 rounded-xl border border-white/[0.10] bg-[#202530] px-2 py-2 text-xs font-bold text-[#F1F0EC] transition hover:border-[#3987FF]/40 hover:bg-[#263040] disabled:cursor-not-allowed disabled:opacity-40 sm:h-11 sm:w-auto sm:min-w-[104px] sm:px-3"
            >
              <Video className="h-4 w-4 text-[#3987FF]" />
              <span className="hidden sm:inline">Video</span>
            </button>

            <button
              type="button"
              onClick={() => setShowMathTools((open) => !open)}
              disabled={busy}
              aria-expanded={showMathTools}
              aria-controls="social-post-math-tools"
              className={`inline-flex size-10 shrink-0 items-center justify-center gap-1 rounded-xl border px-2 py-2 text-xs font-bold transition sm:h-11 sm:w-auto sm:min-w-[124px] sm:px-3 ${
                showMathTools
                  ? "border-[#3987FF]/65 bg-[#263B5B] text-[#DCE9FF]"
                  : "border-white/[0.10] bg-[#202530] text-[#9DA6B5] hover:border-[#3987FF]/45 hover:bg-[#263040]"
              }`}
            >
              <Calculator className="h-4 w-4" />
              <span className="hidden sm:inline">Math tools</span>
              <Sigma className="hidden h-3.5 w-3.5 opacity-75 sm:inline" />
            </button>
            </div>
          </div>



          {showMathTools && (
            <div className="fixed inset-0 z-[1000] flex items-end justify-center bg-black/70 px-3 pb-[8dvh] pt-4 backdrop-blur-sm sm:items-center sm:p-4" onMouseDown={(event) => { if (event.target === event.currentTarget) setShowMathTools(false); }}>
              <section id="social-post-math-tools" role="dialog" aria-modal="true" aria-label="Post creation tools" className="flex max-h-[78dvh] w-full max-w-xl flex-col overflow-hidden rounded-3xl border border-white/[0.10] bg-[#171A21] text-[#F1F0EC] shadow-[0_24px_80px_rgba(0,0,0,0.6)]">
                <header className="flex items-center justify-between border-b border-white/10 px-4 py-3 sm:px-5">
                  <div className="flex items-center gap-2">
                    <div className="flex size-9 items-center justify-center rounded-xl bg-[#263B5B] text-[#C9DDFF]"><Calculator className="size-5" /></div>
                    <div><h3 className="text-sm font-bold">Post toolbox</h3><p className="text-[11px] text-[#9DA6B5]">Equations, shapes and handwriting</p></div>
                  </div>
                  <button type="button" onClick={() => setShowMathTools(false)} aria-label="Close toolbox" className="rounded-full p-2 text-white/70 hover:bg-white/10 hover:text-white"><X className="size-5" /></button>
                </header>

                <div className="grid grid-cols-3 gap-1 border-b border-white/10 bg-black/15 p-2">
                  {([
                    ["equations", "Equations", Sigma],
                    ["shapes", "Shapes", Radical],
                    ["drawing", "Draw / Write", ImagePlus],
                  ] as const).map(([tab, label, Icon]) => (
                    <button key={tab} type="button" onClick={() => setMathToolTab(tab)} aria-pressed={mathToolTab === tab} className={`inline-flex min-h-10 items-center justify-center gap-2 rounded-xl px-2 text-xs font-semibold transition ${mathToolTab === tab ? "bg-[#263B5B] text-[#DCE9FF] ring-1 ring-[#3987FF]/40" : "text-[#9DA6B5] hover:bg-white/[0.06] hover:text-white"}`}>
                      <Icon className="size-4" />{label}
                    </button>
                  ))}
                </div>

                <div className="min-h-0 flex-1 overflow-y-auto p-4 sm:p-5">
                  {mathToolTab === "equations" && (
                    <div>
                      <p className="mb-2 text-xs font-semibold text-[#C9DDFF]">LaTeX equation</p>
                      <div className="flex items-center gap-2 rounded-xl border border-[#3987FF]/25 bg-[#0B0D12] p-2 focus-within:border-[#3987FF]/70">
                        <span className="px-2 font-serif text-lg text-[#3987FF]">ƒ(x)</span>
                        <input value={latexInput} onChange={(event) => setLatexInput(event.target.value)} onKeyDown={(event) => { if (event.key === "Enter") { event.preventDefault(); if (latexInput.trim()) insertLatex(latexInput.trim()); } }} placeholder="\frac{a}{b} + x^2" disabled={busy} className="min-w-0 flex-1 bg-transparent py-2 font-mono text-sm text-white outline-none placeholder:text-white/35" />
                        <button type="button" onClick={() => { insertLatex(latexInput.trim()); setShowMathTools(false); }} disabled={busy || !latexInput.trim()} className="rounded-lg bg-[#3987FF] px-3 py-2 text-xs font-bold text-white hover:bg-[#2F76E5] disabled:opacity-40">Insert</button>
                      </div>
                      <p className="mb-2 mt-4 text-[10px] font-bold uppercase tracking-wider text-[#9DA6B5]">Common symbols</p>
                      <div className="grid grid-cols-4 gap-2 sm:grid-cols-8">
                        {mathSymbols.map((symbol) => <button key={symbol.label} type="button" title={symbol.label} onClick={() => setLatexInput((current) => `${current}${symbol.value}`)} disabled={busy} className="min-h-10 rounded-lg border border-white/[0.08] bg-[#202530] px-2 text-xs text-[#C9DDFF] hover:border-[#3987FF]/45 hover:bg-[#263B5B]">{symbol.label === "Square root" ? <Radical className="mx-auto size-4" /> : symbol.label === "Summation" ? <Sigma className="mx-auto size-4" /> : symbol.label === "Divide" ? <Divide className="mx-auto size-4" /> : symbol.value.replaceAll("\\", "").replace(/[{}]/g, "")}</button>)}
                      </div>
                      <p className="mt-3 text-[10px] leading-4 text-[#8993A4]">Equations are inserted as LaTeX. The post feed needs KaTeX or MathJax to render them as formatted mathematics.</p>
                    </div>
                  )}

                  {mathToolTab === "shapes" && (
                    <div className="space-y-5">
                      <div>
                        <h4 className="mb-1 text-sm font-bold text-[#B8F0E2]">Shapes library</h4>
                        <p className="text-xs leading-5 text-[#9DA6B5]">Browse symbols for mathematics, science, geometry, diagrams and more. Select any item to insert it into your post.</p>
                      </div>
                      {shapeLibrary.map((group) => (
                        <section key={group.category}>
                          <h5 className="mb-2 border-b border-white/10 pb-2 text-[11px] font-bold uppercase tracking-wider text-[#3987FF]">{group.category}</h5>
                          <div className="grid grid-cols-3 gap-2 sm:grid-cols-4">
                            {group.items.map(([label, value]) => (
                              <button key={`${group.category}-${label}`} type="button" title={`Insert ${label}`} onClick={() => { insertAtCursor(` ${value} `); setShowMathTools(false); }} disabled={busy} className="flex min-h-[68px] flex-col items-center justify-center gap-1 rounded-xl border border-white/[0.08] bg-[#202530] px-2 py-2 text-center transition hover:border-[#3987FF]/50 hover:bg-[#263B5B] disabled:opacity-40">
                                <span className="text-xl font-semibold text-[#F1F0EC]">{value}</span>
                                <span className="text-[9px] leading-3 text-[#9DA6B5]">{label}</span>
                              </button>
                            ))}
                          </div>
                        </section>
                      ))}
                    </div>
                  )}

                  {mathToolTab === "drawing" && (
                    <div>
                      <div className="mb-3 flex items-center justify-between gap-2"><p className="text-xs text-[#B8C2C6]">Draw a diagram or write by hand.</p><button type="button" onClick={clearDrawing} className="rounded-lg border border-white/15 px-3 py-1.5 text-xs text-[#D5E0E2] hover:bg-white/10">Clear</button></div>
                      <canvas ref={drawingCanvasRef} width={900} height={460} onPointerDown={startDrawing} onPointerMove={continueDrawing} onPointerUp={finishDrawing} onPointerCancel={finishDrawing} onPointerLeave={finishDrawing} className="h-[220px] w-full touch-none rounded-xl border border-white/[0.10] bg-[#202530] sm:h-[280px]" aria-label="Drawing canvas" />
                      <div className="mt-3 flex justify-end"><button type="button" onClick={addDrawingToPost} disabled={busy || media.length >= MAX_FILES} className="rounded-xl bg-[#3987FF] px-4 py-2.5 text-xs font-bold text-white hover:bg-[#2F76E5] disabled:opacity-40">Add drawing to post</button></div>
                    </div>
                  )}
                </div>
              </section>
            </div>
          )}
        </div>
      </div>

      {/* Publishing footer */}
      <div className="mt-auto shrink-0 border-t border-white/[0.08] bg-[#171A21]/95 px-4 pb-[max(1rem,env(safe-area-inset-bottom))] pt-4 backdrop-blur-md sm:px-6 sm:pb-4">
        <div className="flex flex-col-reverse gap-3 sm:flex-row sm:items-center sm:justify-between">
          <button
            type="submit"
            disabled={
              busy ||
              (postType === "QUESTION"
                ? !content.trim()
                : !content.trim() && media.length === 0) ||
              extractedTextLength > MAX_TEXT_LENGTH
            }
            className="inline-flex min-h-12 w-full items-center justify-center gap-2 rounded-xl bg-[#3987FF] px-6 py-3 text-sm font-extrabold text-white shadow-[0_3px_0_#1E56A6] transition hover:bg-[#2F76E5] hover:shadow-md disabled:cursor-not-allowed disabled:opacity-50 sm:w-auto sm:min-w-[160px]"
          >
            {publishing ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin" />
                {mode === "edit" ? "Saving..." : "Publishing..."}
              </>
            ) : (
              <>
                {mode === "edit" ? (
                  <Save className="h-4 w-4" />
                ) : postType === "QUESTION" ? (
                  <HelpCircle className="h-4 w-4" />
                ) : (
                  <Send className="h-4 w-4" />
                )}
                {mode === "edit"
                  ? "Save changes"
                  : postType === "QUESTION" ? "Publish question" : "Publish post"}
              </>
            )}
          </button>
        </div>
        <p className="mt-3 text-center text-[11px] text-[#8993A4] sm:text-left">
          {mode === "edit" ? "Your changes will update this post. The original post and its discussions will remain." : "Your ideas can inspire someone else&apos;s learning journey."}
        </p>
      </div>
    </form>
  );
}
