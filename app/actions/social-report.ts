"use server";

import { headers } from "next/headers";

import { auth } from "@/lib/auth";
import prisma from "@/lib/prisma";
import {
  evaluateSocialParticipationEligibility,
  getSocialParticipationError,
} from "@/lib/social/authorization-policy";
import type { Prisma } from "@/lib/generated/prisma/client";

const TARGET_TYPES = ["PROFILE", "POST", "COMMENT", "ANSWER"] as const;
const REPORT_REASONS = [
  "SPAM",
  "HARASSMENT",
  "CHILD_SAFETY",
  "INAPPROPRIATE_CONTENT",
  "MISINFORMATION",
  "OTHER",
] as const;

type ReportTargetType = (typeof TARGET_TYPES)[number];
type ReportReason = (typeof REPORT_REASONS)[number];

type ReportInput = {
  targetType: ReportTargetType;
  targetId: string;
  reason: ReportReason;
  details: string | null;
};

function parseReportInput(input: unknown): ReportInput | null {
  if (!input || typeof input !== "object" || Array.isArray(input)) {
    return null;
  }

  const value = input as Record<string, unknown>;

  if (
    typeof value.targetType !== "string" ||
    !TARGET_TYPES.includes(value.targetType as ReportTargetType) ||
    typeof value.targetId !== "string" ||
    value.targetId.trim().length < 1 ||
    value.targetId.length > 100 ||
    typeof value.reason !== "string" ||
    !REPORT_REASONS.includes(value.reason as ReportReason)
  ) {
    return null;
  }

  if (
    value.details !== undefined &&
    value.details !== null &&
    typeof value.details !== "string"
  ) {
    return null;
  }

  const details =
    typeof value.details === "string" ? value.details.trim() : "";

  if (details.length > 2000) {
    return null;
  }

  return {
    targetType: value.targetType as ReportTargetType,
    targetId: value.targetId.trim(),
    reason: value.reason as ReportReason,
    details: details || null,
  };
}

async function canViewProfile(
  tx: Prisma.TransactionClient,
  viewerId: string,
  targetUserId: string,
) {
  const block = await tx.socialBlock.findFirst({
    where: {
      OR: [
        { blockerId: viewerId, blockedId: targetUserId },
        { blockerId: targetUserId, blockedId: viewerId },
      ],
    },
    select: { id: true },
  });

  return !block;
}


async function canViewPost(
  tx: Prisma.TransactionClient,
  viewerId: string,
  postId: string,
  allowOwnPost = false,
) {
  const post = await tx.socialPost.findFirst({
    where: {
      id: postId,
      status: "PUBLISHED",
      author: {
        is: {
          status: "Active",
          socialProfile: {
            is: { status: "ACTIVE" },
          },
        },
      },
    },
    select: {
      id: true,
      authorId: true,
      visibility: true,
    },
  });

  if (!post || (!allowOwnPost && post.authorId === viewerId)) {
    return null;
  }

  const allowed = await canViewProfile(tx, viewerId, post.authorId);
  if (!allowed) return null;

  // The author can access their own post when validating a comment report.
  if (post.authorId === viewerId && allowOwnPost) {
    return post;
  }

  // PUBLIC posts are reportable by all eligible viewers,
  // including non-followers of private-profile authors.
  if (post.visibility === "PUBLIC") {
    return post;
  }

  // FOLLOWERS posts require an accepted follow.
  if (post.visibility === "FOLLOWERS") {
    const follow = await tx.socialFollow.findUnique({
      where: {
        followerId_followingId: {
          followerId: viewerId,
          followingId: post.authorId,
        },
      },
      select: { status: true },
    });

    return follow?.status === "ACCEPTED" ? post : null;
  }

  // ONLY_ME posts are not reportable by other members.
  return null;
}


async function validateReportTarget(
  tx: Prisma.TransactionClient,
  reporterId: string,
  targetType: ReportTargetType,
  targetId: string,
) {
  if (targetType === "PROFILE") {
    const profile = await tx.socialProfile.findFirst({
      where: {
        id: targetId,
        status: "ACTIVE",
        user: { is: { status: "Active" } },
      },
      select: {
        id: true,
        userId: true,
      },
    });

    if (!profile || profile.userId === reporterId) return false;

    return canViewProfile(tx, reporterId, profile.userId);
  }

  if (targetType === "POST") {
    return Boolean(await canViewPost(tx, reporterId, targetId));
  }


  if (targetType === "ANSWER") {
    const answer = await tx.socialAnswer.findFirst({
      where: {
        id: targetId,
      },
      select: {
        id: true,
        status: true,
        authorId: true,
        question: {
          select: {
            id: true,
            postId: true,
            post: {
              select: {
                id: true,
                status: true,
                authorId: true,
                visibility: true,
                author: {
                  select: {
                    status: true,
                    socialProfile: {
                      select: {
                        status: true,
                      },
                    },
                  },
                },
              },
            },
          },
        },
      },
    });

    if (!answer) {
      console.info("[Social report diagnostic] ANSWER_NOT_FOUND");
      return false;
    }

    if (answer.status !== "VISIBLE") {
      console.info("[Social report diagnostic] ANSWER_NOT_VISIBLE");
      return false;
    }

    if (answer.authorId === reporterId) {
      console.info("[Social report diagnostic] OWN_ANSWER");
      return false;
    }

    if (!answer.question?.post) {
      console.info("[Social report diagnostic] QUESTION_POST_NOT_FOUND");
      return false;
    }

    if (answer.question.post.status !== "PUBLISHED") {
      console.info("[Social report diagnostic] POST_NOT_PUBLISHED");
      return false;
    }

    const answerAuthorVisible = await canViewProfile(
      tx,
      reporterId,
      answer.authorId,
    );

    if (!answerAuthorVisible) {
      console.info("[Social report diagnostic] ANSWER_AUTHOR_BLOCKED");
      return false;
    }

    const post = await canViewPost(
      tx,
      reporterId,
      answer.question.postId,
      true,
    );

    if (!post) {
      console.info(
        "[Social report diagnostic] QUESTION_POST_NOT_ACCESSIBLE",
        {
          postStatus: answer.question.post.status,
          postVisibility: answer.question.post.visibility,
          postAuthorStatus: answer.question.post.author.status,
          postProfileStatus:
            answer.question.post.author.socialProfile?.status ?? null,
          reporterIsPostAuthor:
            answer.question.post.authorId === reporterId,
        },
      );

      return false;
    }

    return true;
  }


  const comment = await tx.socialComment.findFirst({
    where: {
      id: targetId,
      status: "VISIBLE",
      post: {
        is: {
          status: "PUBLISHED",
        },
      },
    },
    select: {
      id: true,
      authorId: true,
      postId: true,
    },
  });

  if (!comment || comment.authorId === reporterId) return false;

  return Boolean(
  await canViewPost(tx, reporterId, comment.postId, true),
);
}

export async function createSocialReport(input: unknown) {
  const session = await auth.api.getSession({
    headers: await headers(),
  });

  if (!session?.user?.id) {
    return {
      success: false as const,
      error: "Please sign in to report content.",
    };
  }

  const parsed = parseReportInput(input);

  if (!parsed) {
    return {
      success: false as const,
      error: "Invalid report. Please check your selection and try again.",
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

      const targetIsValid = await validateReportTarget(
        tx,
        user.id,
        parsed.targetType,
        parsed.targetId,
      );

      if (!targetIsValid) {
        return {
          success: false as const,
          error: "This content is unavailable or cannot be reported.",
        };
      }

      const existingReport = await tx.socialReport.findFirst({
        where: {
          reporterId: user.id,
          targetType: parsed.targetType,
          targetId: parsed.targetId,
          status: {
            in: ["OPEN", "UNDER_REVIEW"],
          },
        },
        select: { id: true },
      });

      if (existingReport) {
        return {
          success: false as const,
          error: "You have already submitted a report for this content.",
        };
      }

      await tx.socialReport.create({
        data: {
          reporterId: user.id,
          targetType: parsed.targetType,
          targetId: parsed.targetId,
          reason: parsed.reason,
          details: parsed.details,
          status: "OPEN",
        },
        select: { id: true },
      });

      return {
        success: true as const,
        message: "Your report has been submitted for review.",
      };
    });

    return result;
  } catch (error) {
    console.error("Create social report error:", error);

    return {
      success: false as const,
      error: "Unable to submit your report. Please try again.",
    };
  }
}
