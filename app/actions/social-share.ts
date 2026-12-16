
"use server";

import { headers } from "next/headers";
import {
  evaluateSocialParticipationEligibility,
  getSocialParticipationError,
} from "@/lib/social/authorization-policy";
import { auth } from "@/lib/auth";
import prisma from "@/lib/prisma";
import { visibleSocialPostWhere } from "@/lib/social/access";

export async function recordSocialPostShare(postId: string) {
  const session = await auth.api.getSession({
    headers: await headers(),
  });

  if (!session?.user) {
    return {
      success: false as const,
      error: "Please sign in to record your share.",
    };
  }

  if (
    typeof postId !== "string" ||
    postId.trim().length < 1 ||
    postId.length > 100
  ) {
    return {
      success: false as const,
      error: "Invalid share request.",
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

      await tx.socialPostShare.create({
        data: {
          postId: post.id,
          userId: user.id,
        },
      });

      return { success: true as const };
    });

    return result;
  } catch (error) {
    console.error("Record social post share error:", error);

    return {
      success: false as const,
      error: "Unable to record this share. Please try again.",
    };
  }
}
