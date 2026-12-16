
"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { MoreHorizontal, Pencil, Trash2, X } from "lucide-react";
import { toast } from "sonner";

import { deleteSocialPost } from "@/app/actions/social-post";
import SocialPostEditButton, {
  type SocialPostEditMedia,
  type SocialPostLayout,
  type SocialPostVisibility,
} from "@/app/_components/community/SocialPostEditButton";
import { parseSocialPostBlockDocument } from "@/lib/social/post-blocks";

type SocialPostDeleteButtonProps = {
  postId: string;
  content: string | null;
  visibility: SocialPostVisibility;
  layout: SocialPostLayout;
  media: SocialPostEditMedia[];
};

const chalkboardBackground =
  "linear-gradient(rgba(13, 18, 25, 0.48), rgba(13, 18, 25, 0.56)), url('/images/justdy-chalkboard-background.webp')";

export default function SocialPostDeleteButton({
  postId,
  content,
  visibility,
  layout,
  media,
}: SocialPostDeleteButtonProps) {
  const router = useRouter();

  const [menuOpen, setMenuOpen] = useState(false);
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [editOpen, setEditOpen] = useState(false);
  const [pending, setPending] = useState(false);

  const structuredPost = Boolean(parseSocialPostBlockDocument(content));

  function handleEdit() {
    setMenuOpen(false);

    if (structuredPost) {
      toast.error(
        "This post uses structured blocks. Block-aware editing is not available yet.",
      );
      return;
    }

    setEditOpen(true);
  }

  async function handleDelete() {
    if (pending) return;

    setPending(true);

    try {
      const result = await deleteSocialPost(postId);

      if (!result.success) {
        toast.error(result.error || "Unable to delete this post.");
        return;
      }

      toast.success("Post deleted successfully.");
      setConfirmOpen(false);
      setMenuOpen(false);
      router.refresh();
    } catch {
      toast.error("Unable to delete this post. Please try again.");
    } finally {
      setPending(false);
    }
  }

  return (
    <div className="relative">
      <button
        type="button"
        onClick={() => setMenuOpen((open) => !open)}
        aria-label="Post options"
        aria-expanded={menuOpen}
        title="Post options"
        className="flex h-9 w-9 items-center justify-center rounded-full text-[#E4E5E7] transition hover:bg-white/10 hover:text-white"
      >
        <MoreHorizontal className="h-5 w-5" />
      </button>

      {menuOpen && (
        <div
          className="absolute right-0 top-11 z-30 w-48 overflow-hidden rounded-xl border border-white/15 bg-[#20242B] p-1.5 shadow-xl"
          style={{
            backgroundImage: chalkboardBackground,
            backgroundSize: "cover",
            backgroundPosition: "center",
          }}
        >
          <button
            type="button"
            onClick={handleEdit}
            className="flex w-full items-center gap-2 rounded-lg px-3 py-2.5 text-left text-sm font-medium text-[#E4E5E7] transition hover:bg-white/10 hover:text-[#8AD7C5]"
          >
            <Pencil className="h-4 w-4" />
            Edit post
          </button>

          <button
            type="button"
            onClick={() => {
              setMenuOpen(false);
              setConfirmOpen(true);
            }}
            className="flex w-full items-center gap-2 rounded-lg px-3 py-2.5 text-left text-sm font-medium text-red-300 transition hover:bg-red-500/15 hover:text-red-200"
          >
            <Trash2 className="h-4 w-4" />
            Delete post
          </button>
        </div>
      )}

      {confirmOpen && (
        <div
          className="fixed inset-0 z-[100] flex items-center justify-center bg-black/70 p-4 backdrop-blur-sm"
          role="presentation"
          onClick={() => {
            if (!pending) setConfirmOpen(false);
          }}
        >
          <section
            role="alertdialog"
            aria-modal="true"
            aria-labelledby="delete-post-title"
            aria-describedby="delete-post-description"
            className="w-full max-w-sm overflow-hidden rounded-2xl border border-white/15 bg-[#20242B] p-6 shadow-2xl"
            style={{
              backgroundImage: chalkboardBackground,
              backgroundSize: "cover",
              backgroundPosition: "center",
            }}
            onClick={(event) => event.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-4">
              <div>
                <h2
                  id="delete-post-title"
                  className="text-lg font-bold text-white"
                >
                  Delete this post?
                </h2>

                <p
                  id="delete-post-description"
                  className="mt-2 text-sm leading-6 text-[#D0D3D8]"
                >
                  This post will be removed from the community feed. This
                  action cannot be undone from the feed.
                </p>
              </div>

              <button
                type="button"
                onClick={() => setConfirmOpen(false)}
                disabled={pending}
                aria-label="Close confirmation"
                className="rounded-full p-1 text-[#C4C7CC] transition hover:bg-white/10 hover:text-white disabled:opacity-50"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="mt-6 flex justify-end gap-3">
              <button
                type="button"
                onClick={() => setConfirmOpen(false)}
                disabled={pending}
                className="rounded-xl border border-white/20 bg-white/5 px-4 py-2.5 text-sm font-semibold text-[#E4E5E7] transition hover:bg-white/10 disabled:opacity-50"
              >
                Cancel
              </button>

              <button
                type="button"
                onClick={handleDelete}
                disabled={pending}
                className="rounded-xl bg-red-600 px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-red-700 disabled:cursor-not-allowed disabled:opacity-60"
              >
                {pending ? "Deleting..." : "Delete post"}
              </button>
            </div>
          </section>
        </div>
      )}

      {editOpen && (
        <SocialPostEditButton
          postId={postId}
          content={content}
          visibility={visibility}
          layout={layout}
          media={media}
          onClose={() => setEditOpen(false)}
        />
      )}
    </div>
  );
}
