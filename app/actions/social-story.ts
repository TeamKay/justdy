"use server";

import { headers } from "next/headers";
import { revalidatePath } from "next/cache";

import { auth } from "@/lib/auth";
import prisma from "@/lib/prisma";
import {
  evaluateSocialParticipationEligibility,
  getSocialParticipationError,
} from "@/lib/social/authorization-policy";
import { getActiveSocialViewer } from "@/lib/social/access";
import {
  createSocialStorySchema,
  socialStoryIdSchema,
} from "@/lib/social/validation";

const STORY_LIFETIME_MS = 24 * 60 * 60 * 1000;

function getFirstIssue(error: { issues: Array<{ message: string }> }, fallback: string) {
  return error.issues[0]?.message ?? fallback;
}

/** Create one independent 24-hour image/video Story. */
export async function createSocialStory(input: unknown) {
  const session = await auth.api.getSession({ headers: await headers() });
  if (!session?.user) {
    return { success: false as const, error: "Please sign in before publishing a Story." };
  }

  const parsed = createSocialStorySchema.safeParse(input);
  if (!parsed.success) {
    return { success: false as const, error: getFirstIssue(parsed.error, "Please check your Story.") };
  }

  const user = await prisma.user.findUnique({
    where: { id: session.user.id },
    select: {
      id: true,
      status: true,
      emailVerified: true,
      socialProfile: { select: { id: true, status: true } },
    },
  });

  const authorizationError = getSocialParticipationError(
    evaluateSocialParticipationEligibility(user),
  );
  if (authorizationError) {
    return { success: false as const, error: authorizationError };
  }
  if (!user) {
    return { success: false as const, error: "Your account could not be found." };
  }

  const { mediaId, caption, visibility } = parsed.data;
  const now = new Date();

  try {
    const story = await prisma.$transaction(async (tx) => {
      const media = await tx.uploadedMedia.findFirst({
        where: {
          id: mediaId,
          uploaderId: user.id,
          purpose: "SOCIAL_STORY",
          type: { in: ["IMAGE", "VIDEO"] },
          status: "UPLOADED",
        },
        select: { id: true },
      });
      if (!media) {
        throw new Error("This photo or video is invalid, already attached, or does not belong to you.");
      }

      const attached = await tx.uploadedMedia.updateMany({
        where: {
          id: mediaId,
          uploaderId: user.id,
          purpose: "SOCIAL_STORY",
          type: { in: ["IMAGE", "VIDEO"] },
          status: "UPLOADED",
        },
        data: { status: "ATTACHED" },
      });
      if (attached.count !== 1) {
        throw new Error("This media could not be attached. Please upload it again.");
      }

      return tx.socialStory.create({
        data: {
          authorId: user.id,
          mediaId,
          caption: caption ?? null,
          visibility,
          status: "ACTIVE",
          expiresAt: new Date(now.getTime() + STORY_LIFETIME_MS),
        },
        select: {
          id: true,
          caption: true,
          visibility: true,
          status: true,
          expiresAt: true,
          createdAt: true,
          media: { select: { id: true, type: true, mimeType: true, fileName: true } },
        },
      });
    });

    revalidatePath("/");
    return { success: true as const, story };
  } catch (error) {
    console.error("Create social Story error:", error);
    return {
      success: false as const,
      error: error instanceof Error ? error.message : "Unable to publish your Story.",
    };
  }
}

/**
 * Return Stories the current viewer may access. Story visibility is independent
 * of SocialProfile.isPrivate; a Story's own visibility setting is authoritative.
 * Guests and users without an active social profile can see PUBLIC Stories only.
 */
export async function getVisibleSocialStories(input?: unknown) {
  const parsed = input === undefined ? null : socialStoryIdSchema.safeParse(input);
  if (parsed && !parsed.success) {
    return { success: false as const, error: getFirstIssue(parsed.error, "Invalid Story request."), stories: [] };
  }

  const session = await auth.api.getSession({ headers: await headers() });
  const viewerId = session?.user?.id ?? null;
  const viewer = viewerId ? await getActiveSocialViewer(viewerId) : null;
  const now = new Date();

  const visibilityWhere = viewer
    ? {
        OR: [
          { authorId: viewer.id },
          { visibility: "PUBLIC" as const },
          {
            visibility: "FOLLOWERS" as const,
            author: {
              socialFollowsReceived: {
                some: { followerId: viewer.id, status: "ACCEPTED" as const },
              },
            },
          },
        ],
      }
    : { visibility: "PUBLIC" as const };

  // Blocks apply to every signed-in viewer, including accounts that do not
  // currently have an active social profile.
  const blockWhere = viewerId
    ? {
        author: {
          socialBlocksInitiated: { none: { blockedId: viewerId } },
          socialBlocksReceived: { none: { blockerId: viewerId } },
        },
      }
    : {};

  const stories = await prisma.socialStory.findMany({
    where: {
      ...(parsed?.success ? { id: parsed.data.storyId } : {}),
      status: "ACTIVE",
      expiresAt: { gt: now },
      author: {
        status: "Active",
        socialProfile: { is: { status: "ACTIVE" } },
      },
      AND: [visibilityWhere, blockWhere],
    },
    orderBy: [{ createdAt: "asc" }],
    select: {
      id: true,
      authorId: true,
      caption: true,
      visibility: true,
      expiresAt: true,
      createdAt: true,
      author: {
        select: {
          id: true,
          name: true,
          socialProfile: {
            select: { username: true, displayName: true },
          },
        },
      },
      media: {
        select: { id: true, type: true, mimeType: true, fileName: true },
      },
      _count: { select: { views: true } },
      views: { where: { viewerId: viewer?.id ?? "__anonymous_viewer__" }, select: { id: true } },
    },
  });

  return {
    success: true as const,
    stories: stories.map((story) => ({
      id: story.id,
      authorId: story.authorId,
      author: story.author,
      caption: story.caption,
      visibility: story.visibility,
      expiresAt: story.expiresAt,
      createdAt: story.createdAt,
      media: {
        ...story.media,
        src: `/api/storage/media/${story.media.id}`,
      },
      viewCount: story._count.views,
      viewedByViewer: viewer ? story.views.length > 0 : false,
    })),
  };
}

/** Record at most one view per authenticated viewer and Story. */
export async function recordSocialStoryView(input: unknown) {
  const parsed = socialStoryIdSchema.safeParse(input);
  if (!parsed.success) {
    return { success: false as const, error: getFirstIssue(parsed.error, "Invalid Story.") };
  }

  const session = await auth.api.getSession({ headers: await headers() });
  if (!session?.user) {
    return { success: false as const, error: "Sign in to record Story views." };
  }

  const viewer = await getActiveSocialViewer(session.user.id);
  if (!viewer) {
    return { success: false as const, error: "Your active social profile is required to view this Story." };
  }

  const story = await prisma.socialStory.findFirst({
    where: {
      id: parsed.data.storyId,
      status: "ACTIVE",
      expiresAt: { gt: new Date() },
      author: {
        status: "Active",
        socialProfile: { is: { status: "ACTIVE" } },
        socialBlocksInitiated: { none: { blockedId: viewer.id } },
        socialBlocksReceived: { none: { blockerId: viewer.id } },
      },
      OR: [
        { authorId: viewer.id },
        { visibility: "PUBLIC" },
        {
          visibility: "FOLLOWERS",
          author: {
            socialFollowsReceived: {
              some: { followerId: viewer.id, status: "ACCEPTED" },
            },
          },
        },
      ],
    },
    select: { id: true, authorId: true },
  });

  if (!story) {
    return { success: false as const, error: "This Story is unavailable." };
  }
  if (story.authorId === viewer.id) {
    return { success: true as const, recorded: false as const };
  }

  await prisma.socialStoryView.upsert({
    where: { storyId_viewerId: { storyId: story.id, viewerId: viewer.id } },
    create: { storyId: story.id, viewerId: viewer.id },
    update: {},
  });

  return { success: true as const, recorded: true as const };
}

/** Soft-remove a Story; retain its media for moderation/audit integrity. */
export async function deleteSocialStory(input: unknown) {
  const parsed = socialStoryIdSchema.safeParse(input);
  if (!parsed.success) {
    return { success: false as const, error: getFirstIssue(parsed.error, "Invalid Story.") };
  }

  const session = await auth.api.getSession({ headers: await headers() });
  if (!session?.user) {
    return { success: false as const, error: "Please sign in before deleting a Story." };
  }

  try {
    const user = await prisma.user.findUnique({
      where: { id: session.user.id },
      select: {
        id: true,
        status: true,
        emailVerified: true,
        socialProfile: { select: { id: true, status: true } },
      },
    });
    const authorizationError = getSocialParticipationError(
      evaluateSocialParticipationEligibility(user),
    );
    if (authorizationError) throw new Error(authorizationError);
    if (!user) throw new Error("Your account could not be found.");

    const removed = await prisma.socialStory.updateMany({
      where: {
        id: parsed.data.storyId,
        authorId: user.id,
        status: "ACTIVE",
      },
      data: { status: "REMOVED" },
    });
    if (removed.count !== 1) {
      throw new Error("This Story could not be found or you are not allowed to delete it.");
    }

    revalidatePath("/");
    return { success: true as const };
  } catch (error) {
    console.error("Delete social Story error:", error);
    return {
      success: false as const,
      error: error instanceof Error ? error.message : "Unable to delete this Story.",
    };
  }
}
