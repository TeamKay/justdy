"use client";

import { PlusCircle } from "lucide-react";

export default function OpenPostComposerButton() {
  function openComposer() {
    window.dispatchEvent(new Event("justdy:open-post-composer"));
  }

  return (
    <button
      type="button"
      onClick={openComposer}
      className="flex w-full items-center gap-3 rounded-2xl border border-white/20 bg-white p-4 text-left shadow-sm transition hover:border-[#6ED5C4] hover:shadow-md"
    >
      <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-[#147D72]/10 text-[#147D72]">
        <PlusCircle className="h-6 w-6" />
      </span>

      <span className="flex-1 rounded-full bg-[#F3F6F2] px-4 py-3 text-sm text-[#718078]">
        What&apos;s on your mind? Share something with the community...
      </span>
    </button>
  );
}
