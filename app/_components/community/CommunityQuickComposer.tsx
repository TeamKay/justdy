"use client";

import Image from "next/image";
import { ImagePlus, Plus, Video } from "lucide-react";

type Props = {
  profileImage?: string | null;
  profileName?: string | null;
};

export default function CommunityQuickComposer({
  profileImage,
  profileName,
}: Props) {
  function openComposer() {
    window.dispatchEvent(new Event("justdy:open-create-post"));
  }

  return (
    <section
      aria-label="Create a community post"
      className="relative overflow-hidden rounded-[20px] border border-white/20 bg-[#111C25]/80 p-3 shadow-[0_10px_28px_rgba(0,0,0,.28)] backdrop-blur-md sm:p-4"
    >
      <div className="flex items-center gap-3">
        <span className="relative h-10 w-10 shrink-0 overflow-hidden rounded-full border-2 border-[#E7D38F] bg-[#D9E6D8] shadow-md">
          {profileImage ? (
            <Image src={profileImage} alt={profileName ? `${profileName}'s profile` : "Your profile"} fill sizes="40px" unoptimized className="object-cover" />
          ) : (
            <span className="flex h-full w-full items-center justify-center text-sm font-black text-[#244239]">
              {(profileName?.trim()?.[0] || "J").toUpperCase()}
            </span>
          )}
        </span>
        <button
          type="button"
          onClick={openComposer}
          className="min-h-12 min-w-0 flex-1 rounded-full border border-white/20 bg-white/[0.08] px-4 text-left text-sm font-medium text-white/90 shadow-inner transition hover:border-[#E7D38F]/70 hover:bg-white/[0.13] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#E7D38F]"
        >
          <span className="block truncate">Share a question, idea, or learning moment...</span>
        </button>


        <button type="button" onClick={openComposer} className="inline-flex h-10 shrink-0 items-center gap-1.5 rounded-full bg-[#6B35B8] px-3 text-xs font-extrabold text-white shadow-md transition hover:bg-[#7D43CC] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#E7D38F] sm:px-4 sm:text-sm">
          <Plus className="h-4 w-4" />
        </button>
      </div>

    </section>
  );
}
