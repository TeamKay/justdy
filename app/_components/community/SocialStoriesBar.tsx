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
  ArrowRight, ChevronLeft, ChevronRight, Globe2, ImagePlus, Loader2,
  Lock, Play, Plus, Sparkles, Trophy, Users, X,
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
    socialProfile: { username: string; displayName: string | null } | null;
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
  "image/jpeg", "image/png", "image/webp", "image/avif", "image/gif",
  "video/mp4", "video/webm", "video/quicktime",
];

function displayName(story: Story) {
  return story.author.socialProfile?.displayName?.trim() ||
    story.author.name?.trim() || story.author.socialProfile?.username || "Justdy member";
}
function initials(name: string) {
  return name.trim().split(/\s+/).slice(0, 2)
    .map((part) => part[0]?.toUpperCase() ?? "").join("") || "J";
}
function timeAgo(value: Date | string) {
  const seconds = Math.max(0, Math.floor((Date.now() - new Date(value).getTime()) / 1000));
  if (seconds < 60) return "Just now";
  if (seconds < 3600) return `${Math.floor(seconds / 60)}m ago`;
  if (seconds < 86400) return `${Math.floor(seconds / 3600)}h ago`;
  return `${Math.floor(seconds / 86400)}d ago`;
}

export default function SocialStoriesBar({
  canParticipate, isAuthenticated, participationMessage,
  currentUserImage, currentUserName,
}: Props) {
  const router = useRouter();
  const fileInputRef = useRef<HTMLInputElement>(null);
  const previewUrlRef = useRef<string | null>(null);
  const viewerVideoRef = useRef<HTMLVideoElement>(null);
  const [stories, setStories] = useState<Story[]>([]);
  const [loading, setLoading] = useState(true);
  const [challengeStatus, setChallengeStatus] = useState<"checking" | "available" | "empty" | "unavailable">("checking");
  const [composerOpen, setComposerOpen] = useState(false);
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [caption, setCaption] = useState("");
  const [visibility, setVisibility] = useState<Visibility>("FOLLOWERS");
  const [publishing, setPublishing] = useState(false);
  const [uploadProgress, setUploadProgress] = useState(0);
  const [activeStoryIndex, setActiveStoryIndex] = useState<number | null>(null);

  const refreshStories = useCallback(async () => {
    try {
      const result = await getVisibleSocialStories();
      if (!result.success) { setStories([]); return; }
      setStories(result.stories as Story[]);
    } catch {
      toast.error("Stories could not be loaded. Please refresh the page.");
    } finally { setLoading(false); }
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    async function checkDailyChallenge() {
      try {
        const response = await fetch("/api/daily-challenge", {
          method: "GET", cache: "no-store", headers: { Accept: "application/json" },
          signal: controller.signal,
        });
        if (!response.ok) { setChallengeStatus("unavailable"); return; }
        const data = await response.json() as { challenge?: { id?: string } | null };
        setChallengeStatus(data.challenge?.id ? "available" : "empty");
      } catch (error) {
        if (error instanceof Error && error.name === "AbortError") return;
        setChallengeStatus("unavailable");
      }
    }
    void checkDailyChallenge();
    return () => controller.abort();
  }, []);

  useEffect(() => {
    let cancelled = false;
    void Promise.resolve().then(() => { if (!cancelled) return refreshStories(); });
    return () => { cancelled = true; };
  }, [refreshStories]);

  useEffect(() => () => {
    if (previewUrlRef.current) URL.revokeObjectURL(previewUrlRef.current);
  }, []);

  const storyGroups = useMemo(() => {
    const groups = new Map<string, Story[]>();
    for (const story of stories) {
      const group = groups.get(story.authorId) ?? [];
      group.push(story);
      groups.set(story.authorId, group);
    }
    return Array.from(groups.entries()).map(([authorId, items]) => ({
      authorId, stories: items, latest: items[items.length - 1],
      hasUnseen: items.some((item) => !item.viewedByViewer),
    }));
  }, [stories]);

  const activeStory = activeStoryIndex === null ? null : stories[activeStoryIndex] ?? null;
  const activeStoryId = activeStory?.id ?? null;

  function clearSelectedFile() {
    if (previewUrlRef.current) {
      URL.revokeObjectURL(previewUrlRef.current);
      previewUrlRef.current = null;
    }
    setPreviewUrl(null); setSelectedFile(null);
  }
  function closeComposer() {
    if (publishing) return;
    clearSelectedFile(); setCaption(""); setVisibility("FOLLOWERS"); setComposerOpen(false);
  }
  function handleFileSelection(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0] ?? null;
    event.target.value = "";
    if (!file) return;
    if (!ACCEPTED_TYPES.includes(file.type)) { toast.error("Choose a supported image or video file."); return; }
    if (file.size <= 0 || file.size > MAX_FILE_SIZE) { toast.error("Your Story must be no larger than 256 MiB."); return; }
    clearSelectedFile();
    const url = URL.createObjectURL(file);
    previewUrlRef.current = url; setPreviewUrl(url); setSelectedFile(file);
  }
  async function handlePublish(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (publishing || !selectedFile) return;
    if (!isAuthenticated) { toast.error("Please sign in to publish a Story."); return; }
    if (!canParticipate) { toast.error(participationMessage || "Your account is not eligible to publish yet."); return; }
    setPublishing(true); setUploadProgress(0);
    try {
      const uploaded = await uploadFileToStorage({
        file: selectedFile, purpose: "SOCIAL_STORY",
        onProgress: (progress: number) => setUploadProgress(progress),
      });
      const result = await createSocialStory({ mediaId: uploaded.id, caption: caption.trim() || undefined, visibility });
      if (!result.success) throw new Error(result.error);
      toast.success("Your Story is live for 24 hours.");
      clearSelectedFile(); setCaption(""); setVisibility("FOLLOWERS"); setComposerOpen(false);
      await refreshStories(); router.refresh();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Unable to publish your Story.");
    } finally { setPublishing(false); setUploadProgress(0); }
  }
  function openStory(storyId: string) {
    const index = stories.findIndex((story) => story.id === storyId);
    if (index >= 0) setActiveStoryIndex(index);
  }
  const moveStory = useCallback((direction: -1 | 1) => {
    setActiveStoryIndex((current) => {
      if (current === null) return null;
      const next = current + direction;
      return next < 0 || next >= stories.length ? null : next;
    });
  }, [stories.length]);

  useEffect(() => {
    if (!activeStoryId) return;
    let cancelled = false;
    void recordSocialStoryView({ storyId: activeStoryId }).then((result) => {
      if (!cancelled && result.success && result.recorded) {
        setStories((current) => current.map((story) => story.id === activeStoryId
          ? { ...story, viewedByViewer: true, viewCount: story.viewCount + 1 } : story));
      }
    }).catch(() => {});
    return () => { cancelled = true; };
  }, [activeStoryId]);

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

  return <>
    <section aria-label="Community Stories" className="relative min-w-0 py-1">
      <div className="mb-1.5 flex min-w-0 items-center justify-between gap-3">
        <div className="flex min-w-0 items-center gap-2">
          <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-lg border border-[#E8D28B]/30 bg-[#D6B85F]/10 text-[#F0D88F]"><Sparkles className="h-3.5 w-3.5" /></span>
          <div className="min-w-0">
            <h2 className="text-[11px] font-extrabold tracking-wide text-[#F5F0E4]">Stories</h2>
          </div>
        </div>
        {challengeStatus === "available" ? <Link href="/daily-challenge" aria-label="Daily Challenge is ready. Join now." className="group inline-flex shrink-0 items-center gap-1.5 rounded-full border border-[#E6C96F]/45 bg-[#392B45]/90 px-2.5 py-1 text-[9px] font-bold text-[#F7E8A9] shadow-sm transition hover:bg-[#50385D] sm:gap-2 sm:px-3 sm:text-[10px]"><Trophy className="h-3.5 w-3.5 text-[#F4D477]" /><span>Challenge ready</span><ArrowRight className="h-3.5 w-3.5 transition-transform group-hover:translate-x-0.5" /></Link>
          : challengeStatus === "empty" ? <span className="inline-flex shrink-0 items-center gap-1.5 rounded-full border border-white/10 bg-white/5 px-2.5 py-1 text-[9px] font-medium text-[#9DA9A9] sm:text-[10px]"><Trophy className="h-3.5 w-3.5" />Challenge coming soon</span> : null}
      </div>

      <div className="flex items-center gap-2 overflow-x-auto pb-1 [scrollbar-width:none]">
        <button type="button" onClick={() => {
          if (!isAuthenticated) { toast.error("Please sign in to add a Story."); return; }
          if (!canParticipate) { toast.error(participationMessage || "Your account is not eligible to publish yet."); return; }
          setComposerOpen(true);
        }} className="group relative flex h-[58px] w-[52px] shrink-0 flex-col overflow-visible rounded-[5px] border border-[#D5C28B] bg-[#F5E6A8] text-center shadow-[1px_3px_8px_rgba(0,0,0,.25)] transition duration-200 hover:-translate-y-0.5 hover:rotate-[-1deg] hover:shadow-[2px_5px_12px_rgba(0,0,0,.3)] sm:h-[64px] sm:w-[58px]" aria-label="Create Story">
          <span className="relative block h-[38px] w-full shrink-0 overflow-hidden bg-[#D8D2B8] sm:h-[43px]">
            {currentUserImage ? <Image src={currentUserImage} alt="" fill sizes="106px" unoptimized className="object-cover object-center" /> : <span className="absolute inset-0 flex items-center justify-center text-2xl font-extrabold text-[#35423D]">{currentUserName ? initials(currentUserName) : "J"}</span>}
            <span className="absolute inset-0 bg-gradient-to-t from-black/20 to-transparent" />
          </span>
          <span className="flex min-h-0 flex-1 items-center justify-center px-0.5 text-[8px] font-extrabold tracking-tight text-[#26332E] sm:text-[9px]">Create story</span>
          <span aria-hidden="true" className="absolute left-1/2 top-[38px] z-10 flex h-5 w-5 -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-full border-2 border-[#F5E6A8] bg-[#147D72] text-white shadow-md transition group-hover:scale-110 sm:top-[43px]"><Plus className="h-4 w-4" strokeWidth={2.8} /></span>
          <span aria-hidden="true" className="absolute -right-1 top-2 h-3 w-3 rotate-45 rounded-[2px] border border-[#C7AE70] bg-[#F5E6A8] shadow-sm" />
        </button>

        {loading ? <div className="flex items-center gap-2 px-2 py-5 text-xs text-[#C1C9C9]"><Loader2 className="h-4 w-4 animate-spin" />Loading stories…</div>
          : storyGroups.length === 0 ? <div className="flex min-w-0 items-center px-2 py-5 text-[10px] text-[#C1C9C9]">No new stories yet.</div>
          : storyGroups.map((group, index) => {
            const name = displayName(group.latest);
            const paper = ["#D5EBDD", "#F3DDA0", "#D7E7F5", "#F1D4E1"][index % 4];
            return <button key={group.authorId} type="button" onClick={() => openStory(group.latest.id)} className={`group relative flex h-[58px] w-[52px] shrink-0 flex-col overflow-hidden rounded-[5px] border p-[2px] text-left shadow-[1px_3px_8px_rgba(0,0,0,.25)] transition duration-200 hover:-translate-y-0.5 hover:rotate-[1deg] hover:shadow-[2px_5px_12px_rgba(0,0,0,.3)] sm:h-[64px] sm:w-[58px] ${group.hasUnseen ? "border-[#E4C66C]" : "border-white/20 grayscale-[.12]"}`} style={{ backgroundColor: paper }} aria-label={`View ${name}'s Story`}>
              <span className="relative flex min-h-0 flex-1 items-center justify-center overflow-hidden bg-[#24352F] text-sm font-extrabold text-white">
                <span aria-hidden="true">{initials(name)}</span>
                {group.latest.media.type === "IMAGE" ? <Image src={group.latest.media.src} alt="" fill sizes="106px" unoptimized className="object-cover" onError={(event) => { event.currentTarget.style.display = "none"; }} /> : <><video src={group.latest.media.src} muted autoPlay loop playsInline preload="metadata" aria-hidden="true" className="absolute inset-0 h-full w-full object-cover" onError={(event) => { event.currentTarget.style.display = "none"; }} /><span className="absolute right-1 top-1 z-10 rounded-full bg-black/60 p-1 text-white"><Play className="h-2.5 w-2.5 fill-current" /></span></>}
                <span className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/85 to-transparent px-1 pb-0.5 pt-4 text-[8px] font-bold text-white drop-shadow-sm sm:text-[9px]">{name}</span>
              </span>
              <span className="absolute left-1/2 top-0.5 z-10 h-2.5 w-2.5 -translate-x-1/2 rounded-full border border-[#A98A45] bg-gradient-to-br from-[#F8E7A7] to-[#A9863F] shadow-[0_2px_4px_rgba(0,0,0,.45)]" />
            </button>;
          })}
      </div>
    </section>

    {composerOpen && <div className="fixed inset-0 z-[100] flex items-center justify-center bg-black/75 p-0 backdrop-blur-sm sm:p-4" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget) closeComposer(); }}>
      <section role="dialog" aria-modal="true" aria-labelledby="story-composer-title" className="relative max-h-[100dvh] w-full max-w-lg overflow-y-auto border border-[#C6B27A]/40 bg-[#142029] p-4 text-[#F4F0E5] shadow-2xl sm:max-h-[92dvh] sm:rounded-2xl sm:p-6">
        <div className="absolute inset-x-0 top-0 h-1 bg-gradient-to-r from-[#D8B85D] via-[#8AD7C5] to-[#D8B85D]" />
        <div className="mb-5 flex items-center justify-between gap-3 pt-2"><div><h2 id="story-composer-title" className="text-lg font-extrabold text-[#F7EBC4]">Pin a new classroom moment</h2><p className="mt-1 text-xs text-[#BBC7C5]">Your photo or video disappears after 24 hours.</p></div><button type="button" onClick={closeComposer} disabled={publishing} className="rounded-full p-2 text-[#D4DEDA] hover:bg-white/10" aria-label="Close Story composer"><X className="h-5 w-5" /></button></div>
        <form onSubmit={handlePublish} className="space-y-4">
          <input ref={fileInputRef} type="file" accept={ACCEPTED_TYPES.join(",")} onChange={handleFileSelection} className="hidden" />
          {previewUrl && selectedFile ? <div className="relative flex max-h-[48vh] min-h-48 items-center justify-center overflow-hidden border-[6px] border-[#E9D99E] bg-[#10171D] shadow-lg">{selectedFile.type.startsWith("video/") ? <video src={previewUrl} controls playsInline className="max-h-[48vh] w-full object-contain" /> : <Image src={previewUrl} alt="Story preview" width={1200} height={800} unoptimized className="max-h-[48vh] w-auto max-w-full object-contain" />}<button type="button" onClick={clearSelectedFile} disabled={publishing} className="absolute right-3 top-3 rounded-full bg-black/65 p-2 text-white hover:bg-black/85" aria-label="Remove selected media"><X className="h-4 w-4" /></button></div>
            : <button type="button" onClick={() => fileInputRef.current?.click()} className="flex min-h-52 w-full flex-col items-center justify-center gap-3 border-2 border-dashed border-[#C8B778]/60 bg-[#F3E8B8] px-5 text-center text-[#28352F] transition hover:bg-[#F8EDC8]"><span className="flex h-14 w-14 items-center justify-center rounded-xl bg-[#147D72]/15 text-[#147D72]"><ImagePlus className="h-7 w-7" /></span><span className="text-sm font-extrabold">Choose a photo or video</span><span className="text-xs text-[#5D655B]">JPG, PNG, WEBP, GIF, MP4, WEBM or MOV · up to 256 MiB</span></button>}
          <div><label htmlFor="story-caption" className="mb-1.5 block text-xs font-bold text-[#D9E6DF]">Caption (optional)</label><textarea id="story-caption" value={caption} onChange={(event) => setCaption(event.target.value.slice(0, 500))} rows={3} maxLength={500} placeholder="Share what you're learning…" className="w-full resize-none border border-[#CDBB82] bg-[#F8EDC8] px-3 py-3 text-sm text-[#26332E] outline-none placeholder:text-[#77745F] focus:ring-2 focus:ring-[#8AD7C5]/40" /><p className="mt-1 text-right text-[10px] text-[#BBC7C5]">{caption.length}/500</p></div>
          <div><label htmlFor="story-visibility" className="mb-1.5 block text-xs font-bold text-[#D9E6DF]">Who can see this Story?</label><select id="story-visibility" value={visibility} onChange={(event) => setVisibility(event.target.value as Visibility)} className="min-h-11 w-full border border-white/15 bg-[#1C2C34] px-3 text-sm text-white outline-none focus:border-[#8AD7C5]"><option value="PUBLIC">Everyone</option><option value="FOLLOWERS">Followers</option><option value="ONLY_ME">Only me</option></select><p className="mt-1 flex items-center gap-1.5 text-[10px] text-[#BBC7C5]">{visibility === "PUBLIC" ? <Globe2 className="h-3 w-3" /> : visibility === "FOLLOWERS" ? <Users className="h-3 w-3" /> : <Lock className="h-3 w-3" />}{visibility === "PUBLIC" ? "Anyone can view this Story." : visibility === "FOLLOWERS" ? "Only accepted followers can view this Story." : "Only you can view this Story."}</p></div>
          {publishing && <div className="space-y-1.5"><div className="h-1.5 overflow-hidden rounded-full bg-white/10"><div className="h-full rounded-full bg-[#8AD7C5] transition-all" style={{ width: `${uploadProgress}%` }} /></div><p className="text-right text-[10px] text-[#BBC7C5]">Uploading {uploadProgress}%</p></div>}
          <div className="flex flex-col-reverse gap-2 pt-1 sm:flex-row sm:justify-end"><button type="button" onClick={closeComposer} disabled={publishing} className="min-h-11 border border-white/20 px-4 text-sm font-bold text-[#E0E7E2] hover:bg-white/5 disabled:opacity-50">Cancel</button><button type="submit" disabled={!selectedFile || publishing} className="inline-flex min-h-11 items-center justify-center gap-2 bg-[#147D72] px-5 text-sm font-extrabold text-white shadow-sm transition hover:bg-[#19897D] disabled:cursor-not-allowed disabled:opacity-50">{publishing ? <><Loader2 className="h-4 w-4 animate-spin" />Publishing…</> : <><Play className="h-4 w-4" />Share Story</>}</button></div>
        </form>
      </section>
    </div>}

    {activeStory && activeStoryIndex !== null && <div className="fixed inset-0 z-[110] flex items-center justify-center bg-black/95 p-0 sm:p-5" role="dialog" aria-modal="true" aria-label={`${displayName(activeStory)}'s Story`}>
      <button type="button" onClick={() => setActiveStoryIndex(null)} className="absolute right-4 top-4 z-20 rounded-full bg-white/10 p-2 text-white transition hover:bg-white/20" aria-label="Close Story viewer"><X className="h-6 w-6" /></button>
      <div className="relative flex h-[100dvh] w-full max-w-[520px] flex-col overflow-hidden bg-[#17151B] sm:h-[min(88dvh,900px)] sm:rounded-2xl">
        <div className="absolute left-0 right-0 top-0 z-10 p-4"><div className="mb-4 flex gap-1">{stories.map((story, index) => <span key={story.id} className="h-1 flex-1 overflow-hidden rounded-full bg-white/30"><span className={`block h-full rounded-full ${index <= activeStoryIndex ? "bg-white" : "bg-transparent"}`} /></span>)}</div><div className="flex items-center gap-3 text-white"><span className="flex h-9 w-9 items-center justify-center rounded-full bg-gradient-to-br from-[#147D72] to-[#173D35] text-xs font-extrabold">{initials(displayName(activeStory))}</span><span className="min-w-0"><span className="block truncate text-sm font-bold">{displayName(activeStory)}</span><span className="block text-[11px] text-white/70">{timeAgo(activeStory.createdAt)}</span></span>{activeStory.author.socialProfile?.username && <Link href={`/profile/${encodeURIComponent(activeStory.author.socialProfile.username)}`} className="ml-auto text-xs font-semibold text-white/80 underline underline-offset-2">Profile</Link>}</div></div>
        <div className="flex min-h-0 flex-1 items-center justify-center">{activeStory.media.type === "VIDEO" ? <video ref={viewerVideoRef} key={activeStory.id} src={activeStory.media.src} controls autoPlay playsInline className="max-h-full w-full object-contain" /> : <Image key={activeStory.id} src={activeStory.media.src} alt={activeStory.caption || "Community Story"} width={1200} height={800} unoptimized className="max-h-full w-full object-contain" />}</div>
        {activeStory.caption && <div className="absolute bottom-0 left-0 right-0 bg-gradient-to-t from-black/85 via-black/50 to-transparent px-5 pb-7 pt-16 text-center text-sm leading-6 text-white">{activeStory.caption}</div>}
        {activeStoryIndex > 0 && <button type="button" onClick={() => moveStory(-1)} className="absolute left-2 top-1/2 z-10 -translate-y-1/2 rounded-full bg-black/30 p-2 text-white hover:bg-black/60" aria-label="Previous Story"><ChevronLeft className="h-7 w-7" /></button>}
        {activeStoryIndex < stories.length - 1 && <button type="button" onClick={() => moveStory(1)} className="absolute right-2 top-1/2 z-10 -translate-y-1/2 rounded-full bg-black/30 p-2 text-white hover:bg-black/60" aria-label="Next Story"><ChevronRight className="h-7 w-7" /></button>}
        <div className="absolute bottom-3 left-0 right-0 z-10 text-center text-[10px] text-white/70">{activeStory.viewCount.toLocaleString()} views</div>
      </div>
    </div>}
  </>;
}
