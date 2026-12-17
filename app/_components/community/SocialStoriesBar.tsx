"use client";

import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ChangeEvent,
  type FormEvent,
} from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import Image from "next/image";
import {
  ArrowRight,
  ChevronLeft,
  ChevronRight,
  Globe2,
  ImagePlus,
  Loader2,
  Lock,
  Play,
  Plus,
  Sparkles,
  Trophy,
  Users,
  X,
} from "lucide-react";
import { toast } from "sonner";
import {
  createSocialStory,
  getVisibleSocialStories,
  recordSocialStoryView,
} from "@/app/actions/social-story";
import { uploadFileToStorage } from "@/lib/storage/client-upload";

type Visibility = "PUBLIC" | "FOLLOWERS" | "ONLY_ME";

type Story = {
  id: string;
  authorId: string;
  author: {
    id: string;
    name: string | null;
    socialProfile: {
      username: string;
      displayName: string | null;
    } | null;
  };
  caption: string | null;
  visibility: Visibility;
  expiresAt: Date | string;
  createdAt: Date | string;
  media: {
    id: string;
    type: "IMAGE" | "VIDEO";
    mimeType: string;
    fileName: string;
    src: string;
  };
  viewCount: number;
  viewedByViewer: boolean;
};

type Props = {
  canParticipate: boolean;
  isAuthenticated: boolean;
  participationMessage?: string | null;
  currentUserImage?: string | null;
  currentUserName?: string | null;
};

const MAX_FILE_SIZE = 256 * 1024 * 1024;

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

const STORY_PAPERS = [
  "#202530", // Slate blue
  "#1C292B", // Deep teal
  "#25212F", // Dark lavender
  "#242831", // Charcoal
  "#202530",
  "#1C292B",
];

const STORY_ROTATIONS = [
  "-rotate-[1.4deg]",
  "rotate-[1.3deg]",
  "-rotate-[1.1deg]",
  "rotate-[1.5deg]",
  "-rotate-[1.2deg]",
  "rotate-[1.15deg]",
];

const VIEWER_NOTE_CLIP =
  "polygon(0% 2%, 8% 0.5%, 19% 2.2%, 31% 0%, 44% 2%, 57% 0.5%, 70% 2.2%, 83% 0.5%, 93% 2%, 100% 1.2%, 98.8% 18%, 100% 36%, 98.6% 55%, 100% 74%, 98.8% 91%, 100% 98.2%, 89% 100%, 75% 98%, 61% 100%, 47% 98.2%, 33% 100%, 19% 98%, 7% 100%, 0% 98.5%, 1.2% 81%, 0% 62%, 1.4% 43%, 0% 24%)";
// Scrambled / hand-notched circular sticky badge silhouette
const SCRAMBLED_CIRCLE_CLIP =
  "polygon(50% 0%, 62% 2%, 73% 0.5%, 83% 5.5%, 92% 13%, 97% 23%, 100% 35%, 98.5% 48%, 100% 60%, 96.5% 72%, 91% 83%, 82% 91%, 72% 97.5%, 60% 99.5%, 48% 98%, 36% 100%, 24% 96.5%, 13% 90%, 5% 81%, 1% 69%, 0% 56%, 2% 43%, 0.5% 30%, 5% 19%, 12% 10%, 22% 4%, 35% 0.5%)";

// Scrambled / torn sticky label strip below each circle
const SCRAMBLED_NAME_CLIP =
  "polygon(1% 12%, 11% 3%, 24% 9%, 38% 1%, 53% 8%, 68% 2%, 82% 10%, 94% 4%, 99% 16%, 98% 45%, 100% 78%, 95% 96%, 81% 92%, 67% 99%, 52% 93%, 37% 99%, 22% 93%, 8% 98%, 1% 88%, 2% 54%)";

function formatInitialSurname(rawName: string) {
  const parts = rawName.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "Justdy member";
  if (parts.length === 1) return parts[0];

  const firstInitial = parts[0][0]?.toUpperCase() ?? "";
  const surname = parts.slice(1).join(" ");
  return firstInitial ? `${firstInitial}. ${surname}` : surname;
}

function displayName(story: Story) {
  const raw =
    story.author.socialProfile?.displayName?.trim() ||
    story.author.name?.trim() ||
    story.author.socialProfile?.username ||
    "Justdy member";

  return formatInitialSurname(raw);
}

function initials(name: string) {
  return (
    name
      .trim()
      .split(/\s+/)
      .slice(0, 2)
      .map((part) => part[0]?.toUpperCase() ?? "")
      .join("") || "J"
  );
}

function timeAgo(value: Date | string) {
  const seconds = Math.max(
    0,
    Math.floor((Date.now() - new Date(value).getTime()) / 1000),
  );

  if (seconds < 60) return "Just now";
  if (seconds < 3600) return `${Math.floor(seconds / 60)}m ago`;
  if (seconds < 86400) return `${Math.floor(seconds / 3600)}h ago`;
  return `${Math.floor(seconds / 86400)}d ago`;
}

export default function SocialStoriesBar({
  canParticipate,
  isAuthenticated,
  participationMessage,
  currentUserImage,
  currentUserName,
}: Props) {
  const router = useRouter();
  const fileInputRef = useRef<HTMLInputElement>(null);
  const previewUrlRef = useRef<string | null>(null);
  const viewerVideoRef = useRef<HTMLVideoElement>(null);

  const [stories, setStories] = useState<Story[]>([]);
  const [loading, setLoading] = useState(true);
  const [challengeStatus, setChallengeStatus] = useState<
    "checking" | "available" | "empty" | "unavailable"
  >("checking");

  const [composerOpen, setComposerOpen] = useState(false);
  const [signInPromptOpen, setSignInPromptOpen] = useState(false);
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [caption, setCaption] = useState("");
  const [visibility, setVisibility] = useState<Visibility>("PUBLIC");
  const [publishing, setPublishing] = useState(false);
  const [uploadProgress, setUploadProgress] = useState(0);
  const [activeStoryIndex, setActiveStoryIndex] = useState<number | null>(
    null,
  );

  const refreshStories = useCallback(async () => {
    try {
      const result = await getVisibleSocialStories();

      if (!result.success) {
        setStories([]);
        return;
      }

      setStories(result.stories as Story[]);
    } catch {
      toast.error("Stories could not be loaded. Please refresh the page.");
    } finally {
      setLoading(false);
    }
  }, []);

useEffect(() => {
  const controller = new AbortController();

  async function checkDailyChallenge() {
    try {
      const response = await fetch("/api/daily-challenge/status", {
        method: "GET",
        cache: "no-store",
        headers: {
          Accept: "application/json",
        },
        signal: controller.signal,
      });

      if (!response.ok) {
        setChallengeStatus("unavailable");
        return;
      }

      const data = (await response.json()) as {
        available?: boolean;
      };

      setChallengeStatus(
        data.available ? "available" : "empty",
      );
    } catch (error) {
      if (error instanceof Error && error.name === "AbortError") {
        return;
      }

      setChallengeStatus("unavailable");
    }
  }

  void checkDailyChallenge();

  return () => controller.abort();
}, []);

  useEffect(() => {
    let cancelled = false;

    void Promise.resolve().then(() => {
      if (!cancelled) return refreshStories();
    });

    return () => {
      cancelled = true;
    };
  }, [refreshStories]);

  useEffect(
    () => () => {
      if (previewUrlRef.current) {
        URL.revokeObjectURL(previewUrlRef.current);
      }
    },
    [],
  );

function requestSignIn() {
  setSignInPromptOpen(true);
}

  const storyGroups = useMemo(() => {
    const groups = new Map<string, Story[]>();

    for (const story of stories) {
      const group = groups.get(story.authorId) ?? [];
      group.push(story);
      groups.set(story.authorId, group);
    }

    return Array.from(groups.entries()).map(([authorId, items]) => ({
      authorId,
      stories: items,
      latest: items[items.length - 1],
      hasUnseen: items.some((item) => !item.viewedByViewer),
    }));
  }, [stories]);

  const activeStory =
    activeStoryIndex === null ? null : stories[activeStoryIndex] ?? null;
  const activeStoryId = activeStory?.id ?? null;

  function clearSelectedFile() {
    if (previewUrlRef.current) {
      URL.revokeObjectURL(previewUrlRef.current);
      previewUrlRef.current = null;
    }

    setPreviewUrl(null);
    setSelectedFile(null);
  }

  function closeComposer() {
    if (publishing) return;

    clearSelectedFile();
    setCaption("");
    setVisibility("PUBLIC");
    setComposerOpen(false);
  }

  function handleFileSelection(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0] ?? null;
    event.target.value = "";

    if (!file) return;

    if (!ACCEPTED_TYPES.includes(file.type)) {
      toast.error("Choose a supported image or video file.");
      return;
    }

    if (file.size <= 0 || file.size > MAX_FILE_SIZE) {
      toast.error("Your Story must be no larger than 256 MiB.");
      return;
    }

    clearSelectedFile();

    const url = URL.createObjectURL(file);
    previewUrlRef.current = url;
    setPreviewUrl(url);
    setSelectedFile(file);
  }

  async function handlePublish(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();

    if (publishing || !selectedFile) return;

    if (!isAuthenticated) {
      requestSignIn();
      return;
    }

    if (!canParticipate) {
      toast.error(
        participationMessage ||
          "Your account is not eligible to publish yet.",
      );
      return;
    }

    setPublishing(true);
    setUploadProgress(0);

    try {
      const uploaded = await uploadFileToStorage({
        file: selectedFile,
        purpose: "SOCIAL_STORY",
        onProgress: (progress: number) => setUploadProgress(progress),
      });

      const result = await createSocialStory({
        mediaId: uploaded.id,
        caption: caption.trim() || undefined,
        visibility,
      });

      if (!result.success) throw new Error(result.error);

      toast.success("Your Story is live for 24 hours.");

      clearSelectedFile();
      setCaption("");
      setVisibility("PUBLIC");
      setComposerOpen(false);

      await refreshStories();
      router.refresh();
    } catch (error) {
      toast.error(
        error instanceof Error
          ? error.message
          : "Unable to publish your Story.",
      );
    } finally {
      setPublishing(false);
      setUploadProgress(0);
    }
  }

  function openStory(storyId: string) {
    const index = stories.findIndex((story) => story.id === storyId);

    if (index >= 0) setActiveStoryIndex(index);
  }

  const moveStory = useCallback(
    (direction: -1 | 1) => {
      setActiveStoryIndex((current) => {
        if (current === null) return null;

        const next = current + direction;
        return next < 0 || next >= stories.length ? null : next;
      });
    },
    [stories.length],
  );

useEffect(() => {
  if (!activeStoryId || !isAuthenticated) {
    return;
  }

  let cancelled = false;

  void recordSocialStoryView({ storyId: activeStoryId })
    .then((result) => {
      if (!cancelled && result.success && result.recorded) {
        setStories((current) =>
          current.map((story) =>
            story.id === activeStoryId
              ? {
                  ...story,
                  viewedByViewer: true,
                  viewCount: story.viewCount + 1,
                }
              : story,
          ),
        );
      }
    })
    .catch(() => {});

  return () => {
    cancelled = true;
  };
}, [activeStoryId, isAuthenticated]);

  useEffect(() => {
    if (!activeStory || activeStory.media.type !== "VIDEO") return;

    void viewerVideoRef.current?.play().catch(() => {});
  }, [activeStory]);

  useEffect(() => {
    if (activeStoryIndex === null) return;

    function onKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") setActiveStoryIndex(null);
      if (event.key === "ArrowRight") moveStory(1);
      if (event.key === "ArrowLeft") moveStory(-1);
    }

    window.addEventListener("keydown", onKeyDown);

    return () => window.removeEventListener("keydown", onKeyDown);
  }, [activeStoryIndex, moveStory]);

  return (
    <>
      <section aria-label="Community Stories" className="relative min-w-0 py-1">
        <div className="mb-2 flex min-w-0 items-center justify-between gap-3">
          {challengeStatus === "available" ? (
            <Link
              href="/daily-challenge"
              aria-label="Daily Challenge is ready. Join now."
              className="group inline-flex shrink-0 items-center gap-1.5 rounded-full border border-[#E6C96F]/45 bg-[#392B45]/90 px-2.5 py-1 text-[9px] font-bold text-[#F7E8A9] shadow-sm transition hover:bg-[#50385D] sm:gap-2 sm:px-3 sm:text-[10px]"
            >
              <Trophy className="h-3.5 w-3.5 text-[#F4D477]" />
              <span>Challenge ready</span>
              <ArrowRight className="h-3.5 w-3.5 transition-transform group-hover:translate-x-0.5" />
            </Link>
          ) : challengeStatus === "empty" ? (
            <span className="inline-flex shrink-0 items-center gap-1.5 rounded-full border border-white/10 bg-white/5 px-2.5 py-1 text-[9px] font-medium text-[#9DA9A9] sm:text-[10px]">
              <Trophy className="h-3.5 w-3.5" />
              Challenge coming soon
            </span>
          ) : null}
        </div>

        {/* Larger cut-edge sticky-note Story cards */}
        <div className="flex snap-x snap-mandatory items-start gap-3 overflow-x-auto overflow-y-visible px-1 pb-3 pt-2 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden sm:gap-4">
          {/* Create Story card */}
          <button
            type="button"
            onClick={() => {
              if (!isAuthenticated) {
                requestSignIn();
                return;
              }
              if (!canParticipate) {
                toast.error(
                  participationMessage ||
                    "Your account is not eligible to publish yet.",
                );
                return;
              }
              setComposerOpen(true);
            }}
            aria-label="Create a Story"
            className="group relative h-[142px] w-[100px] shrink-0 snap-start text-left transition duration-200 hover:-translate-y-1 sm:h-[158px] sm:w-[112px]"
          >
            <span
              aria-hidden="true"
              className="pointer-events-none absolute -top-1.5 left-1/2 z-20 h-3.5 w-11 -translate-x-1/2 -rotate-2 bg-[#3987FF]/55 shadow-sm"
            />
            <span
              className="absolute inset-0 rotate-[-1deg] bg-[#3987FF] p-[5px] shadow-[0_9px_20px_rgba(0,0,0,.4)] transition group-hover:rotate-0"
              style={{ clipPath: VIEWER_NOTE_CLIP }}
            >
              <span className="relative block h-full w-full overflow-hidden bg-[#202530]" style={{ clipPath: VIEWER_NOTE_CLIP }}>
                {currentUserImage ? (
                  <Image
                    src={currentUserImage}
                    alt={currentUserName || "Your profile"}
                    fill
                    sizes="112px"
                    unoptimized
                    className="object-cover opacity-75 transition duration-300 group-hover:scale-105"
                  />
                ) : (
                  <span className="absolute inset-0 flex items-center justify-center text-3xl font-black text-[#DCE8FF]">
                    {currentUserName ? initials(currentUserName) : "J"}
                  </span>
                )}
                <span className="absolute inset-0 bg-gradient-to-t from-[#080B12]/95 via-[#080B12]/20 to-transparent" />
                <span className="absolute inset-x-2 bottom-2 flex items-center justify-center gap-1.5 rounded-lg border border-white/15 bg-[#3987FF] px-2 py-2 text-xs font-extrabold text-white shadow-lg">
                  <Plus className="h-4 w-4" strokeWidth={3} /> Create Story
                </span>
              </span>
            </span>
          </button>

          {loading ? (
            <div className="flex items-center gap-2 px-3 py-8 text-xs text-[#C1C9C9]">
              <Loader2 className="h-4 w-4 animate-spin" />
              Loading stories…
            </div>
          ) : storyGroups.length === 0 ? (
            <div className="flex min-w-0 items-center px-3 py-8 text-[11px] text-[#C1C9C9]">
              No new stories yet.
            </div>
          ) : (
            storyGroups.map((group, index) => {
              const name = displayName(group.latest);
              const paper = STORY_PAPERS[index % STORY_PAPERS.length];
              const tilt = STORY_ROTATIONS[index % STORY_ROTATIONS.length];

              return (
                <button
                  key={group.authorId}
                  type="button"
                  onClick={() => openStory(group.latest.id)}
                  aria-label={`View ${name}'s Story`}
                  className={`group relative h-[142px] w-[100px] shrink-0 snap-start text-left transition duration-200 hover:-translate-y-1 sm:h-[158px] sm:w-[112px] ${tilt}`}
                >
                  <span
                    className={`absolute inset-0 p-[5px] shadow-[0_9px_20px_rgba(0,0,0,.4)] transition group-hover:rotate-0 ${group.hasUnseen ? "ring-1 ring-[#3987FF]/50" : "opacity-90"}`}
                    style={{ backgroundColor: paper, clipPath: VIEWER_NOTE_CLIP }}
                  >
                    <span className="relative block h-full w-full overflow-hidden bg-[#202530]" style={{ clipPath: VIEWER_NOTE_CLIP }}>
                      <span className="absolute inset-0 flex items-center justify-center text-2xl font-extrabold text-white">
                        {initials(name)}
                      </span>
                      {group.latest.media.type === "IMAGE" ? (
                        <Image
                          src={group.latest.media.src}
                          alt={`${name}'s story`}
                          fill
                          sizes="112px"
                          unoptimized
                          className="object-cover transition duration-300 group-hover:scale-105"
                          onError={(event) => {
                            event.currentTarget.style.display = "none";
                          }}
                        />
                      ) : (
                        <video
                          src={group.latest.media.src}
                          muted
                          autoPlay
                          loop
                          playsInline
                          preload="metadata"
                          aria-hidden="true"
                          className="absolute inset-0 h-full w-full object-cover transition duration-300 group-hover:scale-105"
                          onError={(event) => {
                            event.currentTarget.style.display = "none";
                          }}
                        />
                      )}
                      <span className="absolute inset-0 bg-gradient-to-t from-[#080B12]/95 via-[#080B12]/15 to-transparent" />
                      {group.latest.media.type === "VIDEO" && (
                        <span aria-hidden="true" className="absolute right-2 top-2 flex h-6 w-6 items-center justify-center rounded-full bg-black/65 text-white">
                          <Play className="h-3 w-3 fill-current" />
                        </span>
                      )}
                      {group.hasUnseen && (
                        <span aria-hidden="true" className="absolute right-2 top-2 h-2.5 w-2.5 rounded-full border border-[#0B0D12] bg-[#3987FF] shadow-sm" />
                      )}
                      <span className="absolute inset-x-2 bottom-2 truncate border-t border-white/20 pt-1.5 text-center text-[11px] font-extrabold text-white drop-shadow-md">
                        {name}
                      </span>
                    </span>
                  </span>
                </button>
              );
            })
          )}
        </div>
      </section>

      {/* Story composer */}
      {composerOpen && (
        <div
          className="fixed inset-0 z-[100] flex items-center justify-center bg-black/75 p-0 backdrop-blur-sm sm:p-4"
          role="presentation"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget) closeComposer();
          }}
        >
          <section
            role="dialog"
            aria-modal="true"
            aria-labelledby="story-composer-title"
            className="relative max-h-[100dvh] w-full max-w-lg overflow-y-auto border border-white/10 bg-[#171A21] p-4 text-[#F4F6FA] shadow-2xl sm:max-h-[92dvh] sm:rounded-2xl sm:p-6"
          >
            <div className="absolute inset-x-0 top-0 h-1 bg-gradient-to-r from-[#3987FF] via-[#8AD7C5] to-[#3987FF]" />

            <div className="mb-5 flex items-center justify-between gap-3 pt-2">
              <div>
                <h2
                  id="story-composer-title"
                  className="text-lg font-extrabold text-[#F4F6FA]"
                >
                  Pin a new classroom moment
                </h2>
                <p className="mt-1 text-xs text-[#9DA6B5]">
                  Your photo or video disappears after 24 hours.
                </p>
              </div>

              <button
                type="button"
                onClick={closeComposer}
                disabled={publishing}
                className="rounded-full p-2 text-[#DCE5F2] hover:bg-white/10"
                aria-label="Close Story composer"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <form onSubmit={handlePublish} className="space-y-4">
              <input
                ref={fileInputRef}
                type="file"
                accept={ACCEPTED_TYPES.join(",")}
                onChange={handleFileSelection}
                className="hidden"
              />

              {previewUrl && selectedFile ? (
                <div className="relative mx-auto flex h-44 w-44 items-center justify-center">
                  <div
                    className="relative flex h-full w-full items-center justify-center bg-[#F8E9A8] p-1.5 drop-shadow-xl"
                    style={{ clipPath: SCRAMBLED_CIRCLE_CLIP }}
                  >
                    <div className="relative flex h-full w-full items-center justify-center overflow-hidden rounded-full bg-[#10171D]">
                      {selectedFile.type.startsWith("video/") ? (
                        <video
                          src={previewUrl}
                          controls
                          playsInline
                          className="h-full w-full object-cover"
                        />
                      ) : (
                        <Image
                          src={previewUrl}
                          alt="Story preview"
                          fill
                          unoptimized
                          className="object-cover"
                        />
                      )}
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={clearSelectedFile}
                    disabled={publishing}
                    className="absolute right-1 top-1 z-30 rounded-full bg-black/70 p-2 text-white hover:bg-black/90"
                    aria-label="Remove selected media"
                  >
                    <X className="h-4 w-4" />
                  </button>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className="flex min-h-52 w-full flex-col items-center justify-center gap-3 rounded-2xl border-2 border-dashed border-white/15 bg-[#202530] px-5 text-center text-[#F4F6FA] transition hover:border-[#3987FF]/50 hover:bg-[#242B38]"
                >
                  <span className="flex h-14 w-14 items-center justify-center rounded-full bg-[#3987FF]/15 text-[#6AA7FF]">
                    <ImagePlus className="h-7 w-7" />
                  </span>

                  <span className="text-sm font-extrabold">
                    Choose a photo or video
                  </span>

                  <span className="text-xs text-[#9DA6B5]">
                    JPG, PNG, WEBP, GIF, MP4, WEBM or MOV · up to 256 MiB
                  </span>
                </button>
              )}

              <div>
                <label
                  htmlFor="story-caption"
                  className="mb-1.5 block text-xs font-bold text-[#DCE5F2]"
                >
                  Caption (optional)
                </label>

                <textarea
                  id="story-caption"
                  value={caption}
                  onChange={(event) =>
                    setCaption(event.target.value.slice(0, 500))
                  }
                  rows={3}
                  maxLength={500}
                  placeholder="Share what you're learning…"
                  className="w-full resize-none rounded-xl border border-white/10 bg-[#202530] px-3 py-3 text-sm text-[#F4F6FA] outline-none placeholder:text-[#8993A4] focus:ring-2 focus:ring-[#3987FF]/50"
                />

                <p className="mt-1 text-right text-[10px] text-[#9DA6B5]">
                  {caption.length}/500
                </p>
              </div>

              <div>
                <label
                  htmlFor="story-visibility"
                  className="mb-1.5 block text-xs font-bold text-[#DCE5F2]"
                >
                  Who can see this Story?
                </label>

                <select
                  id="story-visibility"
                  value={visibility}
                  onChange={(event) =>
                    setVisibility(event.target.value as Visibility)
                  }
                  className="min-h-11 w-full rounded-xl border border-white/15 bg-[#1C2C34] px-3 text-sm text-white outline-none focus:border-[#3987FF]"
                >
                  <option value="PUBLIC">Everyone</option>
                  <option value="FOLLOWERS">Followers</option>
                  <option value="ONLY_ME">Only me</option>
                </select>

                <p className="mt-1 flex items-center gap-1.5 text-[10px] text-[#9DA6B5]">
                  {visibility === "PUBLIC" ? (
                    <Globe2 className="h-3 w-3" />
                  ) : visibility === "FOLLOWERS" ? (
                    <Users className="h-3 w-3" />
                  ) : (
                    <Lock className="h-3 w-3" />
                  )}

                  {visibility === "PUBLIC"
                    ? "Anyone can view this Story."
                    : visibility === "FOLLOWERS"
                      ? "Only accepted followers can view this Story."
                      : "Only you can view this Story."}
                </p>
              </div>

              {publishing && (
                <div className="space-y-1.5">
                  <div className="h-1.5 overflow-hidden rounded-full bg-white/10">
                    <div
                      className="h-full rounded-full bg-[#3987FF] transition-all"
                      style={{ width: `${uploadProgress}%` }}
                    />
                  </div>

                  <p className="text-right text-[10px] text-[#9DA6B5]">
                    Uploading {uploadProgress}%
                  </p>
                </div>
              )}

              <div className="flex flex-col-reverse gap-2 pt-1 sm:flex-row sm:justify-end">
                <button
                  type="button"
                  onClick={closeComposer}
                  disabled={publishing}
                  className="min-h-11 rounded-xl border border-white/20 px-4 text-sm font-bold text-[#E0E7E2] hover:bg-white/5 disabled:opacity-50"
                >
                  Cancel
                </button>

                <button
                  type="submit"
                  disabled={!selectedFile || publishing}
                  className="inline-flex min-h-11 items-center justify-center gap-2 rounded-xl bg-[#3987FF] px-5 text-sm font-extrabold text-white shadow-sm transition hover:bg-[#2F78E8] disabled:cursor-not-allowed disabled:opacity-50"
                >
                  {publishing ? (
                    <>
                      <Loader2 className="h-4 w-4 animate-spin" />
                      Publishing…
                    </>
                  ) : (
                    "Publish Story"
                  )}
                </button>
              </div>
            </form>
          </section>
        </div>
      )}



      {/* Guest sign-in prompt */}
      {signInPromptOpen && (
        <div
          className="fixed inset-0 z-[120] flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm"
          role="presentation"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget) {
              setSignInPromptOpen(false);
            }
          }}
        >
          <section
            role="dialog"
            aria-modal="true"
            aria-labelledby="story-signin-title"
            className="relative w-full max-w-sm overflow-hidden rounded-2xl border border-[#D6B85F]/30 bg-[#17251F] p-6 text-[#F4F6FA] shadow-2xl"
          >
            <div className="absolute inset-x-0 top-0 h-1 bg-gradient-to-r from-[#3987FF] via-[#8AD7C5] to-[#3987FF]" />

            <button
              type="button"
              onClick={() => setSignInPromptOpen(false)}
              className="absolute right-3 top-3 rounded-full p-2 text-white/60 transition hover:bg-white/10 hover:text-white"
              aria-label="Close sign-in prompt"
            >
              <X className="h-5 w-5" />
            </button>

            <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl border border-[#3987FF]/25 bg-[#3987FF]/10 text-[#6AA7FF]">
              <Sparkles className="h-7 w-7" />
            </div>

            <h2
              id="story-signin-title"
              className="mt-5 text-center text-xl font-extrabold text-[#F4F6FA]"
            >
              Join the learning community
            </h2>

            <p className="mt-3 text-center text-sm leading-6 text-[#9DA6B5]">
              Enjoying these Stories? Sign in to share your own learning
              moments, follow creators and participate in the Justdy community.
            </p>

            <Link
              href="/auth?mode=signin"
              onClick={() => setSignInPromptOpen(false)}
              className="mt-6 flex min-h-12 w-full items-center justify-center gap-2 rounded-xl bg-[#3987FF] px-5 text-sm font-extrabold text-white transition hover:bg-[#2F78E8]"
            >
              Sign in to Justdy
              <ArrowRight className="h-4 w-4" />
            </Link>

            <button
              type="button"
              onClick={() => setSignInPromptOpen(false)}
              className="mt-3 min-h-11 w-full rounded-xl border border-white/10 px-4 text-sm font-semibold text-[#DCE5F2] transition hover:bg-white/5"
            >
              Keep watching Stories
            </button>
          </section>
        </div>
      )}

      {/* Story viewer */}   {/* Story viewer — Scrambled-Edge Sticky Note */}
{activeStory && (() => {
  const authorIndex = storyGroups.findIndex(
    (group) => group.authorId === activeStory.authorId,
  );
  const viewerPaper =
    STORY_PAPERS[(authorIndex >= 0 ? authorIndex : 0) % STORY_PAPERS.length];

  return (
    <div
      className="fixed inset-0 z-[110] flex items-center justify-center bg-black/80 p-4 backdrop-blur-sm sm:p-6"
      role="presentation"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) {
          setActiveStoryIndex(null);
        }
      }}
    >
      <div className="relative w-full max-w-md">
        {/* Top adhesive tape strip */}
        <span
          aria-hidden="true"
          className="pointer-events-none absolute -top-2.5 left-1/2 z-30 h-4 w-20 -translate-x-1/2 -rotate-2 rounded-[2px] border border-[#3987FF]/20 bg-[#3987FF]/25 shadow-xs backdrop-blur-[1px]"
        />

        <div
          className="relative flex rotate-[0.5deg] flex-col overflow-hidden px-4 pb-5 pt-6 text-[#F4F6FA] drop-shadow-[0_22px_40px_rgba(0,0,0,0.65)] transition-all duration-200 sm:px-5 sm:pb-6 sm:pt-7"
          style={{
            clipPath: VIEWER_NOTE_CLIP,
            backgroundColor: viewerPaper,
            backgroundImage:
              "linear-gradient(to bottom, rgba(255,255,255,0.35), rgba(0,0,0,0.04))",
          }}
        >
          {/* Sticky note header */}
          <div className="mb-3 flex items-center justify-between gap-3 border-b border-dashed border-white/15 pb-2.5">
            <div className="min-w-0">
              <p className="truncate font-serif text-base font-extrabold italic text-[#F4F6FA]">
                {displayName(activeStory)}
              </p>
              <p className="text-[11px] font-medium text-[#F4F6FA]/70">
                {timeAgo(activeStory.createdAt)} · {activeStory.viewCount}{" "}
                {activeStory.viewCount === 1 ? "view" : "views"}
              </p>
            </div>

            <button
              type="button"
              onClick={() => setActiveStoryIndex(null)}
              className="rounded-full p-1.5 text-[#F4F6FA]/80 transition hover:bg-[#1E1D19]/10 hover:text-[#F4F6FA]"
              aria-label="Close Story viewer"
            >
              <X className="h-5 w-5" />
            </button>
          </div>

          {/* Story media area */}
          <div className="relative flex aspect-[4/5] w-full items-center justify-center overflow-hidden rounded-xl border border-white/10 bg-[#0B0D12] shadow-inner">
            {activeStory.media.type === "IMAGE" ? (
              <Image
                src={activeStory.media.src}
                alt={`${displayName(activeStory)}'s story`}
                fill
                unoptimized
                className="object-contain"
              />
            ) : (
              <video
                ref={viewerVideoRef}
                src={activeStory.media.src}
                controls
                autoPlay
                playsInline
                className="h-full w-full object-contain"
              />
            )}

            {activeStoryIndex !== null && activeStoryIndex > 0 && (
              <button
                type="button"
                onClick={() => moveStory(-1)}
                className="absolute left-2.5 top-1/2 -translate-y-1/2 rounded-full bg-black/65 p-2 text-white transition hover:bg-black/85"
                aria-label="Previous Story"
              >
                <ChevronLeft className="h-5 w-5" />
              </button>
            )}

            {activeStoryIndex !== null &&
              activeStoryIndex < stories.length - 1 && (
                <button
                  type="button"
                  onClick={() => moveStory(1)}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded-full bg-black/65 p-2 text-white transition hover:bg-black/85"
                  aria-label="Next Story"
                >
                  <ChevronRight className="h-5 w-5" />
                </button>
              )}
          </div>

          {/* Sticky note caption */}
          {activeStory.caption && (
            <div className="mt-3.5 rounded-lg border border-dashed border-white/15 bg-[#3987FF]/25 px-3.5 py-2.5 text-sm font-medium leading-relaxed text-[#F4F6FA]">
              {activeStory.caption}
            </div>
          )}
        </div>
      </div>
    </div>
  );
})()}
    </>
  );
}