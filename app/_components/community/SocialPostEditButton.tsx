
"use client";

import { useEffect, useSyncExternalStore } from "react";
import { createPortal } from "react-dom";

import SocialPostComposer from "./SocialPostComposer";

export type SocialPostVisibility = "PUBLIC" | "FOLLOWERS" | "ONLY_ME";

export type SocialPostLayout =
  | "IMAGE_LEFT"
  | "TEXT_LEFT"
  | "IMAGE_TOP"
  | "TEXT_TOP";

export type SocialPostEditMedia = {
  id: string;
  url: string;
  fileName: string;
  mimeType: string;
  type: "IMAGE" | "VIDEO" | "FILE";
  position: number;
};

export type SocialPostEditButtonProps = {
  postId: string;
  content: string | null;
  visibility: SocialPostVisibility;
  layout: SocialPostLayout;
  onClose: () => void;
  media: SocialPostEditMedia[];
};

const subscribe = () => () => {};
const getSnapshot = () => true;
const getServerSnapshot = () => false;

export default function SocialPostEditButton({
  postId,
  content,
  visibility,
  layout,
  media,
  onClose,
}: SocialPostEditButtonProps) {
  const mounted = useSyncExternalStore(
    subscribe,
    getSnapshot,
    getServerSnapshot,
  );

  useEffect(() => {
    if (!mounted) return;

    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";

    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") {
        onClose();
      }
    }

    document.addEventListener("keydown", handleKeyDown);

    return () => {
      document.body.style.overflow = previousOverflow;
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, [mounted, onClose]);

  if (!mounted) return null;

  return createPortal(
    <div
      className="fixed inset-0 z-[99999] flex h-[100dvh] w-screen items-center justify-center overflow-y-auto bg-black/75 p-0 backdrop-blur-md sm:p-4"
      role="presentation"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) {
          onClose();
        }
      }}
    >
      <div className="relative flex h-full w-full min-h-0 flex-col sm:h-auto sm:max-h-[94dvh] sm:max-w-3xl">
        <SocialPostComposer
          canParticipate
          isAuthenticated
          mode="edit"
          postId={postId}
          initialContent={content}
          initialVisibility={visibility}
          initialLayout={layout}
          initialMedia={media}
          onClose={onClose}
        />
      </div>
    </div>,
    document.body,
  );
}
