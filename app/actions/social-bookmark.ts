
"use server";

import { headers } from "next/headers";
import { revalidatePath } from "next/cache";
import {
  evaluateSocialParticipationEligibility,
  getSocialParticipationError,
} from "@/lib/social/authorization-policy";
import { auth } from "@/lib/auth";
import prisma from "@/lib/prisma";
import { visibleSocialPostWhere } from "@/lib/social/access";

/**
 * Sets the signed-in user's bookmark state for a visible social post.
 * This is intentionally idempotent: repeated save/remove requests produce
 * the same result instead of accidentally toggling the state twice.
 */
export async function setSocialPostBookmark(
  postId: string,
  bookmarked: boolean,
) {
  const session = await auth.api.getSession({
    headers: await headers(),
  });

  if (!session?.user) {
    return {
      success: false as const,
      error: "Please sign in to save posts.",
    };
  }

  if (
    typeof postId !== "string" ||
    postId.trim().length < 1 ||
    postId.length > 100 ||
    typeof bookmarked !== "boolean"
  ) {
    return {
      success: false as const,
      error: "Invalid bookmark request.",
    };
  }

  try {
    const result = await prisma.$transaction(async (tx) => {
      const user = await tx.user.findUnique({
        where: { id: session.user.id },
        select: {
          id: true,
          status: true,
          emailVerified: true,
          socialProfile: {
            select: { status: true },
          },
        },
      });

      const eligibility =
        evaluateSocialParticipationEligibility(user);

      const authorizationError =
        getSocialParticipationError(eligibility);

      if (authorizationError) {
        return {
          success: false as const,
          error: authorizationError,
        };
      }

      if (!user) {
        return {
          success: false as const,
          error: "Your account could not be found.",
        };
      }

      const post = await tx.socialPost.findFirst({
        where: {
          id: postId,
          ...visibleSocialPostWhere(user.id),
        },
        select: { id: true },
      });

      if (!post) {
        return {
          success: false as const,
          error: "Post not found or unavailable.",
        };
      }

      if (bookmarked) {
        await tx.socialBookmark.upsert({
          where: {
            postId_userId: {
              postId: post.id,
              userId: user.id,
            },
          },
          create: {
            postId: post.id,
            userId: user.id,
          },
          update: {},
        });
      } else {
        await tx.socialBookmark.deleteMany({
          where: {
            postId: post.id,
            userId: user.id,
          },
        });
      }

      return {
        success: true as const,
        bookmarked,
      };
    });

      if (result.success) {
        revalidatePath("/");
        revalidatePath("/saved");
        revalidatePath(`/post/${postId}`);
      }

    return result;
  } catch (error) {
    console.error("Set social post bookmark error:", error);

    return {
      success: false as const,
      error: "Unable to update your saved videos. Please try again.",
    };
  }
}
