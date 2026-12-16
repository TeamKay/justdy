
"use server";

import { auth } from "@/lib/auth";
import { headers } from "next/headers";
import prisma from "@/lib/prisma";
import {
  getActiveSocialViewer,
  visibleSocialPostWhere,
} from "@/lib/social/access";

export type VideoWatchEventType =
  | "IMPRESSION"
  | "PLAY"
  | "PROGRESS"
  | "COMPLETE"
  | "SKIP";

export type VideoWatchProvider =
  | "YOUTUBE"
  | "TIKTOK"
  | "FACEBOOK"
  | "DIRECT";

type RecordVideoWatchEventInput = {
  postId: string;
  sessionKey: string;
  event: VideoWatchEventType;
  provider: VideoWatchProvider;
  watchedMs?: number;
  progressPercent?: number;
};

const MAX_WATCH_DELTA_MS = 15_000;

const VALID_EVENTS: VideoWatchEventType[] = [
  "IMPRESSION",
  "PLAY",
  "PROGRESS",
  "COMPLETE",
  "SKIP",
];

const VALID_PROVIDERS: VideoWatchProvider[] = [
  "YOUTUBE",
  "TIKTOK",
  "FACEBOOK",
  "DIRECT",
];

function isValidSessionKey(value: string) {
  return /^[a-zA-Z0-9_-]{16,64}$/.test(value);
}

function isValidOptionalNumber(
  value: unknown,
  maximum?: number,
): value is number | undefined {
  if (value === undefined) return true;

  return (
    typeof value === "number" &&
    Number.isFinite(value) &&
    value >= 0 &&
    (maximum === undefined || value <= maximum)
  );
}

function isValidInput(
  input: unknown,
): input is RecordVideoWatchEventInput {
  if (
    !input ||
    typeof input !== "object" ||
    Array.isArray(input)
  ) {
    return false;
  }

  const value = input as Record<string, unknown>;

  return (
    typeof value.postId === "string" &&
    value.postId.trim().length >= 1 &&
    value.postId.length <= 191 &&
    typeof value.sessionKey === "string" &&
    isValidSessionKey(value.sessionKey) &&
    typeof value.event === "string" &&
    VALID_EVENTS.includes(value.event as VideoWatchEventType) &&
    typeof value.provider === "string" &&
    VALID_PROVIDERS.includes(value.provider as VideoWatchProvider) &&
    isValidOptionalNumber(value.watchedMs) &&
    isValidOptionalNumber(value.progressPercent, 100)
  );
}

export async function recordVideoWatchEvent(
  input: RecordVideoWatchEventInput,
): Promise<{ success: true } | { success: false; error: string }> {
  if (!isValidInput(input)) {
    return {
      success: false,
      error: "Invalid video activity.",
    };
  }

  const session = await auth.api.getSession({
    headers: await headers(),
  });

  const userId = session?.user?.id;

  if (!userId) {
    return {
      success: false,
      error: "You must be signed in to record video activity.",
    };
  }

  const activeViewer = await getActiveSocialViewer(userId);

  if (!activeViewer) {
    return {
      success: false,
      error: "Your social profile is not available.",
    };
  }

  const watchedMs =
    input.event === "PROGRESS" || input.event === "COMPLETE"
      ? Math.min(
          MAX_WATCH_DELTA_MS,
          Math.floor(input.watchedMs ?? 0),
        )
      : 0;

  const progressPercent = Math.floor(input.progressPercent ?? 0);

  const visibleVideoPost = await prisma.socialPost.findFirst({
    where: {
      id: input.postId,
      AND: [
        visibleSocialPostWhere(userId),
        {
          OR: [
            {
              media: {
                some: {
                  media: {
                    is: {
                      type: "VIDEO",
                      purpose: "SOCIAL_POST",
                      status: "ATTACHED",
                    },
                  },
                },
              },
            },
            {
              content: {
                contains: "youtube.com",
                mode: "insensitive",
              },
            },
            {
              content: {
                contains: "youtu.be",
                mode: "insensitive",
              },
            },
            {
              content: {
                contains: "tiktok.com",
                mode: "insensitive",
              },
            },
            {
              content: {
                contains: "facebook.com",
                mode: "insensitive",
              },
            },
            {
              content: {
                contains: "fb.watch",
                mode: "insensitive",
              },
            },
          ],
        },
      ],
    },
    select: { id: true },
  });

  if (!visibleVideoPost) {
    return {
      success: false,
      error: "This video is unavailable.",
    };
  }

  try {
    await prisma.$transaction(async (tx) => {
      const uniqueKey = {
        userId_sessionKey: {
          userId,
          sessionKey: input.sessionKey,
        },
      };

      const existing = await tx.videoWatchSession.findUnique({
        where: uniqueKey,
        select: {
          id: true,
          postId: true,
          maxProgressPercent: true,
          impressionAt: true,
          firstPlayedAt: true,
          completedAt: true,
          skippedAt: true,
          updatedAt: true,
        },
      });

      if (existing && existing.postId !== input.postId) {
        throw new Error("WATCH_SESSION_POST_MISMATCH");
      }

      // Progress and completion must belong to an existing playback session.
      if (
        (input.event === "PROGRESS" || input.event === "COMPLETE") &&
        !existing?.firstPlayedAt
      ) {
        throw new Error(
          input.event === "PROGRESS"
            ? "WATCH_PROGRESS_WITHOUT_PLAY"
            : "WATCH_COMPLETION_WITHOUT_PLAY",
        );
      }

      if (input.event === "COMPLETE") {
        if (existing!.maxProgressPercent < 90) {
          throw new Error("WATCH_COMPLETION_BELOW_THRESHOLD");
        }

        // Do not credit or record completion more than once.
        if (existing!.completedAt) {
          return;
        }
      }

      const eventTime = new Date();

      const elapsedSinceLastEventMs = existing
        ? Math.max(
            0,
            eventTime.getTime() - existing.updatedAt.getTime(),
          )
        : 0;

      const creditedWatchedMs = Math.min(
        watchedMs,
        elapsedSinceLastEventMs + 2_000,
      );

      const shouldRecordEvent =
        input.event === "PROGRESS" ||
        (input.event === "IMPRESSION" && !existing?.impressionAt) ||
        (input.event === "PLAY" && !existing?.firstPlayedAt) ||
        (input.event === "COMPLETE" && !existing?.completedAt) ||
        (input.event === "SKIP" && !existing?.skippedAt);

      const updateData = {
        provider: input.provider,
        watchedDurationMs: {
          increment: creditedWatchedMs,
        },
        maxProgressPercent: Math.max(
          existing?.maxProgressPercent ?? 0,
          progressPercent,
        ),
        ...(input.event === "IMPRESSION" && !existing?.impressionAt
          ? { impressionAt: eventTime }
          : {}),
        ...(input.event === "PLAY" && !existing?.firstPlayedAt
          ? { firstPlayedAt: eventTime }
          : {}),
        ...(input.event === "COMPLETE" && !existing?.completedAt
          ? {
              completedAt: eventTime,
              maxProgressPercent: 100,
            }
          : {}),
        ...(input.event === "SKIP" && !existing?.skippedAt
          ? { skippedAt: eventTime }
          : {}),
      };

      const savedSession = await tx.videoWatchSession.upsert({
        where: uniqueKey,
        create: {
          userId,
          postId: input.postId,
          sessionKey: input.sessionKey,
          provider: input.provider,
          watchedDurationMs: creditedWatchedMs,
          maxProgressPercent:
            input.event === "COMPLETE" ? 100 : progressPercent,
          ...(input.event === "IMPRESSION"
            ? { impressionAt: eventTime }
            : {}),
          ...(input.event === "PLAY"
            ? { firstPlayedAt: eventTime }
            : {}),
          ...(input.event === "COMPLETE"
            ? { completedAt: eventTime }
            : {}),
          ...(input.event === "SKIP"
            ? { skippedAt: eventTime }
            : {}),
        },
        update: updateData,
      });

      if (shouldRecordEvent) {
        await tx.videoWatchEvent.create({
          data: {
            sessionId: savedSession.id,
            userId,
            postId: input.postId,
            eventType: input.event,
            watchedDurationMs: creditedWatchedMs,
            progressPercent:
              input.event === "COMPLETE" ? 100 : progressPercent,
            occurredAt: eventTime,
          },
        });
      }
    });

    return { success: true };
  } catch (error) {
    if (
      error instanceof Error &&
      [
        "WATCH_SESSION_POST_MISMATCH",
        "WATCH_PROGRESS_WITHOUT_PLAY",
        "WATCH_COMPLETION_WITHOUT_PLAY",
        "WATCH_COMPLETION_BELOW_THRESHOLD",
      ].includes(error.message)
    ) {
      return {
        success: false,
        error: "Invalid video session.",
      };
    }

    console.error("Unable to record video watch activity:", error);

    return {
      success: false,
      error: "Unable to record video activity.",
    };
  }
}
