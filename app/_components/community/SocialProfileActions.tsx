"use client";

import Image from "next/image";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { toast } from "sonner";
import SocialReportButton from "@/app/_components/community/SocialReportButton";

import {
  createSocialFollow,
  cancelSocialFollowRequest,
  unfollowSocialUser,
  respondToSocialFollowRequest,
} from "@/app/actions/social-follow";

type IncomingRequest = {
  id: string;
  createdAt: Date | string;
  follower: {
    name: string | null;
    imageUrl: string | null;
    socialProfile: {
      username: string;
      displayName: string | null;
    } | null;
  };
};

type Props = {
   profileId: string;
  username: string;
  isOwner: boolean;
  isAuthenticated: boolean;
  canParticipate: boolean;
  canFollow: boolean;
  canCancelRequest: boolean;
  canUnfollow: boolean;
  incomingRequests: IncomingRequest[];
};

export default function SocialProfileActions({
   profileId,
  username,
  isOwner,
  isAuthenticated,
  canParticipate,
  canFollow,
  canCancelRequest,
  canUnfollow,
  incomingRequests,
}: Props) {
  const router = useRouter();
  const [busy, setBusy] = useState<string | null>(null);

  async function handleFollow() {
    if (busy) return;
    setBusy("follow");

    try {
      const result = await createSocialFollow({ username });

      if (!result.success) {
        toast.error(result.error);
        return;
      }

      toast.success(result.message);
      router.refresh();
    } catch {
      toast.error("Unable to follow this profile. Please try again.");
    } finally {
      setBusy(null);
    }
  }

  async function handleCancelRequest() {
    if (busy) return;
    setBusy("cancel");

    try {
      const result = await cancelSocialFollowRequest({ username });

      if (!result.success) {
        toast.error(result.error);
        return;
      }

      toast.success(result.message);
      router.refresh();
    } catch {
      toast.error("Unable to cancel the follow request.");
    } finally {
      setBusy(null);
    }
  }

  async function handleUnfollow() {
    if (busy) return;
    setBusy("unfollow");

    try {
      const result = await unfollowSocialUser({ username });

      if (!result.success) {
        toast.error(result.error);
        return;
      }

      toast.success(result.message);
      router.refresh();
    } catch {
      toast.error("Unable to unfollow this profile.");
    } finally {
      setBusy(null);
    }
  }

  async function handleRequest(
    followId: string,
    decision: "ACCEPT" | "REJECT",
  ) {
    if (busy) return;
    setBusy(followId);

    try {
      const result = await respondToSocialFollowRequest({
        followId,
        decision,
      });

      if (!result.success) {
        toast.error(result.error);
        return;
      }

      toast.success(result.message);
      router.refresh();
    } catch {
      toast.error("Unable to update this follow request.");
    } finally {
      setBusy(null);
    }
  }

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center gap-2">
        {!isOwner && (
          <SocialReportButton
            targetType="PROFILE"
            targetId={profileId}
            isAuthenticated={isAuthenticated}
            canParticipate={canParticipate}
          />
        )}
        {isOwner ? (
          <Link
            href="/settings"
            className="inline-flex items-center justify-center rounded-xl bg-[#147D72] px-5 py-2.5 text-sm font-semibold text-white transition hover:bg-[#10685F]"
          >
            Edit profile settings
          </Link>
        ) : !isAuthenticated ? (
          <Link
            href="/auth?mode=signin"
            className="inline-flex items-center justify-center rounded-xl bg-[#147D72] px-5 py-2.5 text-sm font-semibold text-white transition hover:bg-[#10685F]"
          >
            Sign in to follow
          </Link>
        ) : !canParticipate ? (
          <p className="text-sm text-[#655B70]">
            Following is unavailable for this account right now.
          </p>
        ) : canFollow ? (
          <button
            type="button"
            onClick={handleFollow}
            disabled={busy !== null}
            className="rounded-xl bg-[#147D72] px-5 py-2.5 text-sm font-semibold text-white transition hover:bg-[#10685F] disabled:opacity-50"
          >
            {busy === "follow" ? "Following..." : "Follow"}
          </button>
        ) : canCancelRequest ? (
          <button
            type="button"
            onClick={handleCancelRequest}
            disabled={busy !== null}
            className="rounded-xl border border-[#147D72]/30 px-5 py-2.5 text-sm font-semibold text-[#147D72] transition hover:bg-[#147D72]/5 disabled:opacity-50"
          >
            {busy === "cancel" ? "Cancelling..." : "Cancel follow request"}
          </button>
        ) : canUnfollow ? (
          <button
            type="button"
            onClick={handleUnfollow}
            disabled={busy !== null}
            className="rounded-xl border border-[#147D72]/30 px-5 py-2.5 text-sm font-semibold text-[#147D72] transition hover:bg-[#147D72]/5 disabled:opacity-50"
          >
            {busy === "unfollow" ? "Updating..." : "Following · Unfollow"}
          </button>
        ) : null}
      </div>

      {isOwner && incomingRequests.length > 0 && (
        <section className="rounded-2xl border border-[#302044]/10 bg-[#FCFBFD] p-4">
          <h2 className="font-bold text-[#302044]">
            Follow requests ({incomingRequests.length})
          </h2>

          <div className="mt-3 space-y-3">
            {incomingRequests.map((request) => {
              const followerName =
                request.follower.socialProfile?.displayName ||
                request.follower.name ||
                "Justdy member";

              const followerUsername =
                request.follower.socialProfile?.username;

              return (
                <div
                  key={request.id}
                  className="flex flex-wrap items-center justify-between gap-3 rounded-xl bg-white p-3"
                >
                  <div className="flex min-w-0 items-center gap-3">
                    {request.follower.imageUrl ? (
                      <Image
                        src={request.follower.imageUrl}
                        alt=""
                        width={40}
                        height={40}
                        unoptimized
                        className="h-10 w-10 rounded-full object-cover"
                      />
                    ) : (
                      <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-[#147D72]/10 text-sm font-bold text-[#147D72]">
                        {followerName.slice(0, 1).toUpperCase()}
                      </div>
                    )}

                    <div className="min-w-0">
                      {followerUsername ? (
                        <Link
                          href={`/profile/${encodeURIComponent(followerUsername)}`}
                          className="block truncate text-sm font-semibold text-[#302044] hover:text-[#147D72]"
                        >
                          {followerName}
                        </Link>
                      ) : (
                        <p className="truncate text-sm font-semibold text-[#302044]">
                          {followerName}
                        </p>
                      )}

                      {followerUsername && (
                        <p className="text-xs text-[#91889A]">
                          @{followerUsername}
                        </p>
                      )}

                      <p className="text-[11px] text-[#91889A]">
                        Requested{" "}
                        {new Date(request.createdAt).toLocaleDateString()}
                      </p>
                    </div>
                  </div>

                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => handleRequest(request.id, "ACCEPT")}
                      disabled={busy !== null}
                      className="rounded-lg bg-[#147D72] px-3 py-2 text-xs font-semibold text-white disabled:opacity-50"
                    >
                      {busy === request.id ? "Saving..." : "Accept"}
                    </button>
                    <button
                      type="button"
                      onClick={() => handleRequest(request.id, "REJECT")}
                      disabled={busy !== null}
                      className="rounded-lg border border-red-200 px-3 py-2 text-xs font-semibold text-red-600 disabled:opacity-50"
                    >
                      Decline
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </section>
      )}
    </div>
  );
}
