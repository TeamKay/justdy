import { NextResponse } from "next/server";
import { r2Storage } from "@/lib/storage/r2";
import prisma from "@/lib/prisma";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

const BATCH_SIZE = 100;
const RETENTION_HOURS = 24;

/**
 * Select only cleanup-eligible media:
 * - SOCIAL_POST: images and videos with no SocialPostMedia relation.
 * - SOCIAL_ANSWER: images with no SocialAnswerMedia relation.
 * - PROFILE_IMAGE: images whose lifecycle is controlled by media status.
 *
 * The caller limits cleanup to UPLOADED and DELETING records. In particular,
 * ATTACHED profile images are never selected. The UPLOADED -> DELETING
 * transition reserves an object before deleting it from R2. Attachment
 * actions must only attach UPLOADED media, so they cannot attach an object
 * after cleanup has reserved it.
 */
const unattachedSocialMediaWhere = {
  OR: [
    {
      purpose: "SOCIAL_POST" as const,
      type: {
        in: ["IMAGE", "VIDEO"] as ("IMAGE" | "VIDEO")[],
      },
      posts: {
        none: {},
      },
    },
    {
      purpose: "SOCIAL_ANSWER" as const,
      type: "IMAGE" as const,
      answerAttachments: {
        none: {},
      },
    },
    {
      purpose: "PROFILE_IMAGE" as const,
      type: "IMAGE" as const,
    },
  ],
};

export async function GET(request: Request) {
  const secret = process.env.CRON_SECRET;

  if (
    !secret ||
    request.headers.get("authorization") !== `Bearer ${secret}`
  ) {
    return NextResponse.json(
      { error: "Unauthorized" },
      { status: 401 },
    );
  }

  const cutoff = new Date(
    Date.now() - RETENTION_HOURS * 60 * 60 * 1000,
  );

  // Abandoned uploads receive a 24-hour grace period. Records already
  // marked DELETING are retried immediately, regardless of their age.
  const mediaWhere = {
    ...unattachedSocialMediaWhere,
    AND: [
      {
        OR: [
          {
            status: "UPLOADED" as const,
            createdAt: { lt: cutoff },
          },
          {
            status: "DELETING" as const,
          },
        ],
      },
    ],
  };

  try {
    const pendingBefore = await prisma.uploadedMedia.count({
      where: {
        ...mediaWhere,
        status: "DELETING",
      },
    });

    const reservedMedia = await prisma.$transaction(async (tx) => {
      // Select both abandoned uploads and records left behind by
      // an earlier failed deletion attempt.
      const eligible = await tx.uploadedMedia.findMany({
        where: {
          ...mediaWhere,
          status: {
            in: ["UPLOADED", "DELETING"],
          },
        },
        orderBy: { createdAt: "asc" },
        take: BATCH_SIZE,
        select: {
          id: true,
          storageKey: true,
          status: true,
        },
      });

      if (eligible.length === 0) return [];

      // Newly eligible uploads must be reserved before touching R2.
      // The relation filters ensure that media already attached to a post
      // or answer is never selected for deletion.
      const uploadedIds = eligible
        .filter((media) => media.status === "UPLOADED")
        .map((media) => media.id);

      if (uploadedIds.length > 0) {
        const reserved = await tx.uploadedMedia.updateMany({
          where: {
            id: { in: uploadedIds },
            ...mediaWhere,
            status: "UPLOADED",
          },
          data: { status: "DELETING" },
        });

        if (reserved.count !== uploadedIds.length) {
          throw new Error(
            "Could not reserve all eligible media records.",
          );
        }
      }

      return eligible;
    });

    let processed = 0;
    let deletionConfirmed = true;

    if (reservedMedia.length > 0) {
      // R2 object deletion is safe to retry. If an earlier attempt
      // already removed an object, deleting it again is harmless.
      const deletionResults = await Promise.allSettled(
        reservedMedia.map((media) =>
          r2Storage.delete(media.storageKey),
        ),
      );

      const failedDeletions = deletionResults
        .map((result, index) => ({
          result,
          mediaId: reservedMedia[index].id,
        }))
        .filter((item) => item.result.status === "rejected");

      deletionConfirmed = failedDeletions.length === 0;

      if (deletionConfirmed) {
        // Re-check attachment relations at deletion time as a final
        // safeguard. Only remove records that remain unattached.
        const removed = await prisma.uploadedMedia.deleteMany({
          where: {
            id: { in: reservedMedia.map((media) => media.id) },
            ...mediaWhere,
            status: "DELETING",
          },
        });

        processed = removed.count;

        if (removed.count !== reservedMedia.length) {
          console.error(
            "Some media records remain after confirmed R2 deletion.",
            {
              expected: reservedMedia.length,
              removed: removed.count,
            },
          );
        }
      } else {
        console.error("R2 social media deletion incomplete.", {
          expected: reservedMedia.length,
          failed: failedDeletions.map((item) => ({
            mediaId: item.mediaId,
            error:
              item.result.status === "rejected"
                ? String(item.result.reason)
                : undefined,
          })),
        });
      }
    }

    const pendingAfter = await prisma.uploadedMedia.count({
      where: {
        ...mediaWhere,
        status: "DELETING",
      },
    });

    const oldestPending = await prisma.uploadedMedia.findFirst({
      where: {
        ...mediaWhere,
        status: "DELETING",
      },
      orderBy: { createdAt: "asc" },
      select: { createdAt: true },
    });

    // Do not report success while unresolved deletion records remain.
    const ok =
      deletionConfirmed &&
      processed === reservedMedia.length &&
      pendingAfter === 0;

    if (pendingAfter > 0) {
      console.warn("Social media cleanup has unresolved records.", {
        pendingBefore,
        pendingAfter,
        oldestPendingCreatedAt: oldestPending?.createdAt ?? null,
      });
    }

    return NextResponse.json(
      {
        ok,
        processed,
        expected: reservedMedia.length,
        pendingBefore,
        pendingAfter,
        oldestPendingCreatedAt: oldestPending?.createdAt ?? null,
        checkedAt: new Date().toISOString(),
      },
      { status: ok ? 200 : 207 },
    );
  } catch (error) {
    console.error("Social media cleanup cron failed:", error);

    return NextResponse.json(
      {
        ok: false,
        error: "Social media cleanup failed.",
      },
      { status: 500 },
    );
  }
}
