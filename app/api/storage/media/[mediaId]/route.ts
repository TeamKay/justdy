import { headers } from "next/headers";
import { NextResponse } from "next/server";

import { auth } from "@/lib/auth";
import prisma from "@/lib/prisma";
import { createR2DownloadUrl } from "@/lib/storage/r2";
import {
  getActiveSocialViewer,
  publicSocialPostWhere,
  visibleSocialPostWhere,
} from "@/lib/social/access";

export const runtime = "nodejs";

type RouteContext = {
  params: Promise<{
    mediaId: string;
  }>;
};

export async function GET(
  _request: Request,
  context: RouteContext,
) {
  try {
    const session = await auth.api.getSession({
      headers: await headers(),
    });

    const { mediaId } = await context.params;

    if (!mediaId || typeof mediaId !== "string") {
      return NextResponse.json(
        { error: "Media not found." },
        { status: 404 },
      );
    }

    const viewerId = session?.user?.id ?? null;
    const viewer = viewerId
      ? await getActiveSocialViewer(viewerId)
      : null;

    const accessiblePostWhere = viewer
      ? visibleSocialPostWhere(viewer.id)
      : publicSocialPostWhere;

    const now = new Date();

    const storyVisibilityWhere = viewer
      ? {
          OR: [
            // Authors can view their own Stories, including ONLY_ME.
            { authorId: viewer.id },
            // PUBLIC Stories are available to eligible active viewers.
            { visibility: "PUBLIC" as const },
            // FOLLOWERS Stories require an accepted follow.
            {
              visibility: "FOLLOWERS" as const,
              author: {
                is: {
                  socialFollowsReceived: {
                    some: {
                      followerId: viewer.id,
                      status: "ACCEPTED" as const,
                    },
                  },
                },
              },
            },
          ],
        }
      : {
          // Guests and accounts without an active social profile
          // can only retrieve PUBLIC Stories.
          visibility: "PUBLIC" as const,
        };


        if (viewerId && !viewer) {
  return NextResponse.json(
    { error: "An active Justdy social profile is required." },
    {
      status: 403,
      headers: {
        "Cache-Control": "private, no-store",
      },
    },
  );
}

    const storyAuthorWhere = {
      is: {
        status: "Active" as const,
        socialProfile: {
          is: {
            status: "ACTIVE" as const,
          },
        },
        ...(viewerId
          ? {
              socialBlocksInitiated: {
                none: {
                  blockedId: viewerId,
                },
              },
              socialBlocksReceived: {
                none: {
                  blockerId: viewerId,
                },
              },
            }
          : {}),
      },
    };

    const media = await prisma.uploadedMedia.findFirst({
      where: {
        id: mediaId,
        status: "ATTACHED",
        OR: [
          {
            purpose: "SOCIAL_POST",
            type: {
              in: ["IMAGE", "VIDEO"],
            },
            posts: {
              some: {
                post: {
                  is: accessiblePostWhere,
                },
              },
            },
          },
          {
            purpose: "SOCIAL_ANSWER",
            type: "IMAGE",
            answerAttachments: {
              some: {
                answer: {
                  is: {
                    status: "VISIBLE",
                    question: {
                      is: {
                        post: {
                          is: accessiblePostWhere,
                        },
                      },
                    },
                  },
                },
              },
            },
          },
          {
            purpose: "SOCIAL_STORY",
            type: {
              in: ["IMAGE", "VIDEO"],
            },
            story: {
              is: {
                status: "ACTIVE",
                expiresAt: {
                  gt: now,
                },
                author: storyAuthorWhere,
                ...storyVisibilityWhere,
              },
            },
          },
        ],
      },
      select: {
        storageKey: true,
      },
    });

    if (!media) {
      return NextResponse.json(
        { error: "Media not found." },
        { status: 404 },
      );
    }

    const downloadUrl = await createR2DownloadUrl(
      media.storageKey,
    );

    return NextResponse.redirect(downloadUrl, {
      status: 302,
      headers: {
        "Cache-Control": "private, no-store",
        "Referrer-Policy": "no-referrer",
      },
    });
  } catch (error) {
    console.error("R2 media delivery error:", error);

    return NextResponse.json(
      {
        error: "Unable to retrieve this media.",
      },
      { status: 500 },
    );
  }
}
