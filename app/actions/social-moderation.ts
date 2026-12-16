
"use server";

import { revalidatePath } from "next/cache";
import prisma from "@/lib/prisma";
import { Prisma } from "@/lib/generated/prisma/client";
import { requireSocialModerator } from "@/lib/social/admin-authorization";

const REPORT_STATUSES = [
  "OPEN",
  "UNDER_REVIEW",
  "ACTIONED",
  "DISMISSED",
] as const;

const MODERATION_ACTIONS = [
  "REVIEW",
  "DISMISS",
  "WARNING",
  "REMOVE",
  "RESTRICT",
  "SUSPEND",
  "RESTORE",
] as const;

type TargetType =
  | "PROFILE"
  | "POST"
  | "COMMENT"
  | "ANSWER"
  | "STORY";
type ReportStatus = (typeof REPORT_STATUSES)[number];

function isOneOf<T extends readonly string[]>(
  value: unknown,
  values: T,
): value is T[number] {
  return typeof value === "string" && values.includes(value);
}

function isSerializationConflict(error: unknown): boolean {
  return (
    typeof error === "object" &&
    error !== null &&
    "code" in error &&
    error.code === "P2034"
  );
}

function safeReason(value: unknown): string | null {
  if (typeof value !== "string") return null;

  const reason = value.trim();

  return reason.length > 0 && reason.length <= 2000 ? reason : null;
}

async function getTargetSummary(
  targetType: TargetType,
  targetId: string,
) {
  if (targetType === "PROFILE") {
    const profile = await prisma.socialProfile.findUnique({
      where: { id: targetId },
      select: {
        id: true,
        username: true,
        displayName: true,
        status: true,
        user: {
          select: {
            name: true,
            status: true,
          },
        },
      },
    });

    return profile
      ? {
          exists: true,
          label: `${profile.displayName} (@${profile.username})`,
          excerpt: `Profile status: ${profile.status}; account status: ${profile.user.status}`,
          currentStatus: profile.status,
        }
      : {
          exists: false,
          label: "Profile no longer exists",
          excerpt: "The reported profile could not be found.",
          currentStatus: null,
        };
  }

  if (targetType === "POST") {
    const post = await prisma.socialPost.findUnique({
      where: { id: targetId },
      select: {
        id: true,
        content: true,
        status: true,
        author: {
          select: {
            name: true,
            socialProfile: {
              select: {
                username: true,
                displayName: true,
              },
            },
          },
        },
      },
    });

    return post
      ? {
          exists: true,
          label:
            post.author.socialProfile?.displayName ||
            post.author.name ||
            "Member post",
          excerpt: post.content || "[Post has no text content]",
          currentStatus: post.status,
        }
      : {
          exists: false,
          label: "Post no longer exists",
          excerpt: "The reported post could not be found.",
          currentStatus: null,
        };
  }

  if (targetType === "ANSWER") {
  const answer = await prisma.socialAnswer.findUnique({
    where: { id: targetId },
    select: {
      id: true,
      content: true,
      status: true,
      author: {
        select: {
          name: true,
          socialProfile: {
            select: {
              displayName: true,
            },
          },
        },
      },
      question: {
        select: {
          postId: true,
        },
      },
    },
  });

  return answer
    ? {
        exists: true,
        label:
          answer.author.socialProfile?.displayName ||
          answer.author.name ||
          "Member answer",
        excerpt: answer.content,
        currentStatus: answer.status,
      }
    : {
        exists: false,
        label: "Answer no longer exists",
        excerpt: "The reported answer could not be found.",
        currentStatus: null,
      };
}

if (targetType === "STORY") {
  const story = await prisma.socialStory.findUnique({
    where: { id: targetId },
    select: {
      id: true,
      caption: true,
      status: true,
      visibility: true,
      expiresAt: true,
      author: {
        select: {
          name: true,
          socialProfile: {
            select: {
              displayName: true,
            },
          },
        },
      },
    },
  });

  return story
    ? {
        exists: true,
        label:
          story.author.socialProfile?.displayName ||
          story.author.name ||
          "Member Story",
        excerpt: [
          story.caption || "[Story has no caption]",
          `Visibility: ${story.visibility}`,
          `Expires: ${story.expiresAt.toISOString()}`,
        ].join("\n"),
        currentStatus: story.status,
      }
    : {
        exists: false,
        label: "Story no longer exists",
        excerpt: "The reported Story could not be found.",
        currentStatus: null,
      };
}

  const comment = await prisma.socialComment.findUnique({
    where: { id: targetId },
    select: {
      id: true,
      content: true,
      status: true,
      author: {
        select: {
          name: true,
          socialProfile: {
            select: {
              displayName: true,
              username: true,
            },
          },
        },
      },
    },
  });

  return comment
    ? {
        exists: true,
        label:
          comment.author.socialProfile?.displayName ||
          comment.author.name ||
          "Member comment",
        excerpt: comment.content,
        currentStatus: comment.status,
      }
    : {
        exists: false,
        label: "Comment no longer exists",
        excerpt: "The reported comment could not be found.",
        currentStatus: null,
      };
}

export async function getSocialModerationQueue(
  statusInput: unknown = "OPEN",
) {
  await requireSocialModerator();

  const status: ReportStatus | "ALL" =
    statusInput === "ALL"
      ? "ALL"
      : isOneOf(statusInput, REPORT_STATUSES)
        ? statusInput
        : "OPEN";

  const reports = await prisma.socialReport.findMany({
    where: status === "ALL" ? undefined : { status },
    orderBy: [{ createdAt: "desc" }, { id: "desc" }],
    take: 100,
    select: {
      id: true,
      targetType: true,
      targetId: true,
      reason: true,
      details: true,
      status: true,
      reviewedAt: true,
      createdAt: true,
      reviewer: {
        select: {
          name: true,
        },
      },
    },
  });

  const items = await Promise.all(
    reports.map(async (report) => ({
      ...report,
      createdAt: report.createdAt.toISOString(),
      reviewedAt: report.reviewedAt?.toISOString() ?? null,
      target: await getTargetSummary(
        report.targetType,
        report.targetId,
      ),
    })),
  );

  return {
    success: true as const,
    status,
    items,
  };
}

export async function moderateSocialReport(input: unknown) {
  const moderator = await requireSocialModerator();

  if (!input || typeof input !== "object" || Array.isArray(input)) {
    return {
      success: false as const,
      error: "Invalid moderation request.",
    };
  }

  const value = input as Record<string, unknown>;

  const reportId =
    typeof value.reportId === "string" ? value.reportId.trim() : "";

  const action = value.action;
  const reason = safeReason(value.reason);

  if (
    !reportId ||
    reportId.length > 100 ||
    !isOneOf(action, MODERATION_ACTIONS)
  ) {
    return {
      success: false as const,
      error: "Invalid moderation request.",
    };
  }

  if (
    ["WARNING", "REMOVE", "RESTRICT", "SUSPEND"].includes(action) &&
    !reason
  ) {
    return {
      success: false as const,
      error: "Please provide a moderation reason.",
    };
  }

  try {
    const result = await prisma.$transaction(async (tx) => {
      const report = await tx.socialReport.findUnique({
        where: { id: reportId },
      });

      if (!report) {
        return {
          success: false as const,
          error: "This report no longer exists.",
        };
      }

      if (action === "RESTORE" && report.status !== "ACTIONED") {
        return {
          success: false as const,
          error: "Only an actioned report can be restored.",
        };
      }

      if (
        action !== "RESTORE" &&
        ["ACTIONED", "DISMISSED"].includes(report.status)
      ) {
        return {
          success: false as const,
          error: "This report has already been closed.",
        };
      }

      // Review and dismissal only change the report record.
      // They do not change the reported target.
      if (action === "REVIEW" || action === "DISMISS") {
        const changed = await tx.socialReport.updateMany({
          where: {
            id: report.id,
            status: report.status,
          },
          data: {
            status:
              action === "REVIEW" ? "UNDER_REVIEW" : "DISMISSED",
            reviewerId: moderator.id,
            reviewedAt:
              action === "DISMISS" ? new Date() : null,
          },
        });

        if (changed.count !== 1) {
          return {
            success: false as const,
            error:
              "This report was updated by another administrator. Refresh and try again.",
          };
        }

        return {
          success: true as const,
          message:
            action === "REVIEW"
              ? "Report moved to review."
              : "Report dismissed.",
        };
      }

      let auditAction:
        | "WARNING"
        | "CONTENT_REMOVED"
        | "CONTENT_RESTORED"
        | "ACCOUNT_RESTRICTED"
        | "ACCOUNT_SUSPENDED"
        | "ACCOUNT_RESTORED";

      let metadata: Prisma.InputJsonObject = {
        reportId: report.id,
      };

      if (action === "WARNING") {
        // A warning is an internal moderation audit record.
        // It does not send a notification to the reported member.
        if (report.targetType === "PROFILE") {
          const target = await tx.socialProfile.findUnique({
            where: { id: report.targetId },
            select: { id: true },
          });

          if (!target) {
            return {
              success: false as const,
              error: "The reported profile no longer exists.",
            };
          }
        } else if (report.targetType === "POST") {
          const target = await tx.socialPost.findUnique({
            where: { id: report.targetId },
            select: { id: true },
          });

          if (!target) {
            return {
              success: false as const,
              error: "The reported post no longer exists.",
            };
          }
        } else if (report.targetType === "COMMENT") {
          const target = await tx.socialComment.findUnique({
            where: { id: report.targetId },
            select: { id: true },
          });

          if (!target) {
            return {
              success: false as const,
              error: "The reported comment no longer exists.",
            };
          }
        } else if (report.targetType === "ANSWER") {
          const target = await tx.socialAnswer.findUnique({
            where: { id: report.targetId },
            select: { id: true },
          });

          if (!target) {
            return {
              success: false as const,
              error: "The reported answer no longer exists.",
            };
          }
        } else if (report.targetType === "STORY") {
          const target = await tx.socialStory.findUnique({
            where: { id: report.targetId },
            select: { id: true },
          });

          if (!target) {
            return {
              success: false as const,
              error: "The reported Story no longer exists.",
            };
          }
        }

        auditAction = "WARNING";
      } else if (action === "REMOVE") {
        if (report.targetType === "PROFILE") {
          return {
            success: false as const,
            error:
              "Use a profile restriction or suspension for profile moderation.",
          };
        }

        if (report.targetType === "POST") {
          const target = await tx.socialPost.findUnique({
            where: { id: report.targetId },
            select: { status: true },
          });

          if (!target || target.status !== "PUBLISHED") {
            return {
              success: false as const,
              error: "The post is no longer in a removable state.",
            };
          }

          const changed = await tx.socialPost.updateMany({
            where: {
              id: report.targetId,
              status: "PUBLISHED",
            },
            data: {
              status: "REMOVED",
            },
          });

          if (changed.count !== 1) {
            return {
              success: false as const,
              error:
                "The post changed before moderation could be applied.",
            };
          }

          metadata = {
            reportId: report.id,
            previousStatus: target.status,
          };

        } else if (report.targetType === "COMMENT") {
          const target = await tx.socialComment.findUnique({
            where: { id: report.targetId },
            select: { status: true },
          });

          if (!target || target.status !== "VISIBLE") {
            return {
              success: false as const,
              error: "The comment is no longer in a removable state.",
            };
          }

          const changed = await tx.socialComment.updateMany({
            where: {
              id: report.targetId,
              status: "VISIBLE",
            },
            data: {
              status: "REMOVED",
            },
          });

          if (changed.count !== 1) {
            return {
              success: false as const,
              error:
                "The comment changed before moderation could be applied.",
            };
          }

          metadata = {
            reportId: report.id,
            previousStatus: target.status,
          };
        } else if (report.targetType === "ANSWER") {
          const target = await tx.socialAnswer.findUnique({
            where: { id: report.targetId },
            select: {
              status: true,
              questionId: true,
            },
          });

          if (!target || target.status !== "VISIBLE") {
            return {
              success: false as const,
              error: "The answer is no longer in a removable state.",
            };
          }

          const changed = await tx.socialAnswer.updateMany({
            where: {
              id: report.targetId,
              status: "VISIBLE",
            },
            data: {
              status: "REMOVED",
            },
          });

          if (changed.count !== 1) {
            return {
              success: false as const,
              error:
                "The answer changed before moderation could be applied.",
            };
          }

          // Re-read the question after removing the answer. The earlier
          // acceptedAnswerId value could be stale if acceptance happened
          // concurrently with this moderation transaction.
          const currentQuestion = await tx.socialQuestion.findUnique({
            where: { id: target.questionId },
            select: { status: true, acceptedAnswerId: true },
          });

          if (currentQuestion?.acceptedAnswerId === report.targetId) {
            const questionChanged = await tx.socialQuestion.updateMany({
              where: {
                id: target.questionId,
                status: currentQuestion.status,
                acceptedAnswerId: report.targetId,
              },
              data: {
                acceptedAnswerId: null,
                ...(currentQuestion.status === "RESOLVED"
                  ? { status: "OPEN" }
                  : {}),
              },
            });

            if (questionChanged.count !== 1) {
              throw new Error("SOCIAL_QUESTION_ACCEPTED_ANSWER_CHANGED");
            }
          }

          metadata = {
            reportId: report.id,
            previousStatus: target.status,
          };
        } else if (report.targetType === "STORY") {
          const target = await tx.socialStory.findUnique({
            where: { id: report.targetId },
            select: { status: true, expiresAt: true },
          });

          if (
            !target ||
            target.status !== "ACTIVE" ||
            target.expiresAt <= new Date()
          ) {
            return {
              success: false as const,
              error: "The Story is no longer in a removable state.",
            };
          }

          const changed = await tx.socialStory.updateMany({
            where: {
              id: report.targetId,
              status: "ACTIVE",
              expiresAt: { gt: new Date() },
            },
            data: {
              status: "REMOVED",
            },
          });

          if (changed.count !== 1) {
            return {
              success: false as const,
              error: "The Story changed before moderation could be applied.",
            };
          }

          metadata = {
            reportId: report.id,
            previousStatus: target.status,
          };
        }

        auditAction = "CONTENT_REMOVED";
      } else if (action === "RESTRICT" || action === "SUSPEND") {
        if (report.targetType !== "PROFILE") {
          return {
            success: false as const,
            error:
              "Profile restrictions can only be applied to profile reports.",
          };
        }

        const target = await tx.socialProfile.findUnique({
          where: { id: report.targetId },
          select: { status: true },
        });

        if (!target || target.status !== "ACTIVE") {
          return {
            success: false as const,
            error: "The profile is no longer active.",
          };
        }

        const nextStatus =
          action === "RESTRICT" ? "RESTRICTED" : "SUSPENDED";

        const changed = await tx.socialProfile.updateMany({
          where: {
            id: report.targetId,
            status: "ACTIVE",
          },
          data: {
            status: nextStatus,
          },
        });

        if (changed.count !== 1) {
          return {
            success: false as const,
            error:
              "The profile changed before moderation could be applied.",
          };
        }

        metadata = {
          reportId: report.id,
          previousStatus: target.status,
          appliedStatus: nextStatus,
        };

        auditAction =
          action === "RESTRICT"
            ? "ACCOUNT_RESTRICTED"
            : "ACCOUNT_SUSPENDED";
      } else {
        // RESTORE: only reverse a moderation action recorded for this
        // exact report and target. Never restore from an unrelated action.
        const previousAction =
          await tx.socialModerationAction.findFirst({
            where: {
              targetType: report.targetType,
              targetId: report.targetId,
              action:
                report.targetType === "PROFILE"
                  ? {
                      in: [
                        "ACCOUNT_RESTRICTED",
                        "ACCOUNT_SUSPENDED",
                      ],
                    }
                  : "CONTENT_REMOVED",
            },
            orderBy: [
              { createdAt: "desc" },
              { id: "desc" },
            ],
            select: {
              action: true,
              metadata: true,
            },
          });

        const previousMetadata = previousAction?.metadata;

        if (
          !previousAction ||
          !previousMetadata ||
          typeof previousMetadata !== "object" ||
          Array.isArray(previousMetadata)
        ) {
          return {
            success: false as const,
            error: "The original moderation record is unavailable.",
          };
        }

        const metadataRecord =
          previousMetadata as Record<string, unknown>;

        if (metadataRecord.reportId !== report.id) {
          return {
            success: false as const,
            error:
              "This moderation record belongs to a different report.",
          };
        }

        const previousStatus = metadataRecord.previousStatus;
        const appliedStatus = metadataRecord.appliedStatus;

        if (report.targetType === "POST") {
          if (
            previousAction.action !== "CONTENT_REMOVED" ||
            previousStatus !== "PUBLISHED"
          ) {
            return {
              success: false as const,
              error:
                "The recorded post state cannot be restored automatically.",
            };
          }

          const changed = await tx.socialPost.updateMany({
            where: {
              id: report.targetId,
              status: "REMOVED",
            },
            data: {
              status: "PUBLISHED",
            },
          });

          if (changed.count !== 1) {
            return {
              success: false as const,
              error:
                "The post is not currently in the expected removed state.",
            };
          }

          auditAction = "CONTENT_RESTORED";
        } else if (report.targetType === "COMMENT") {
          if (
            previousAction.action !== "CONTENT_REMOVED" ||
            previousStatus !== "VISIBLE"
          ) {
            return {
              success: false as const,
              error:
                "The recorded comment state cannot be restored automatically.",
            };
          }

          const changed = await tx.socialComment.updateMany({
            where: {
              id: report.targetId,
              status: "REMOVED",
            },
            data: {
              status: "VISIBLE",
            },
          });

          if (changed.count !== 1) {
            return {
              success: false as const,
              error:
                "The comment is not currently in the expected removed state.",
            };
          }

          auditAction = "CONTENT_RESTORED";
        } else if (report.targetType === "ANSWER") {
          if (
            previousAction.action !== "CONTENT_REMOVED" ||
            previousStatus !== "VISIBLE"
          ) {
            return {
              success: false as const,
              error:
                "The recorded answer state cannot be restored automatically.",
            };
          }

          const changed = await tx.socialAnswer.updateMany({
            where: {
              id: report.targetId,
              status: "REMOVED",
            },
            data: {
              status: "VISIBLE",
            },
          });

          if (changed.count !== 1) {
            return {
              success: false as const,
              error:
                "The answer is not currently in the expected removed state.",
            };
          }

          // Do not re-accept a restored answer. The question remains OPEN.
          auditAction = "CONTENT_RESTORED";
        } else if (report.targetType === "STORY") {
          if (
            previousAction.action !== "CONTENT_REMOVED" ||
            previousStatus !== "ACTIVE"
          ) {
            return {
              success: false as const,
              error: "The recorded Story state cannot be restored automatically.",
            };
          }

          const changed = await tx.socialStory.updateMany({
            where: {
              id: report.targetId,
              status: "REMOVED",
              expiresAt: { gt: new Date() },
            },
            data: {
              status: "ACTIVE",
            },
          });

          if (changed.count !== 1) {
            return {
              success: false as const,
              error:
                "The Story has expired, changed, or is no longer in the expected removed state.",
            };
          }

          auditAction = "CONTENT_RESTORED";
        } else {
          const validProfileAction =
            (previousAction.action === "ACCOUNT_RESTRICTED" &&
              appliedStatus === "RESTRICTED") ||
            (previousAction.action === "ACCOUNT_SUSPENDED" &&
              appliedStatus === "SUSPENDED");

          if (
            !validProfileAction ||
            previousStatus !== "ACTIVE"
          ) {
            return {
              success: false as const,
              error:
                "The recorded profile state cannot be restored automatically.",
            };
          }

          const changed = await tx.socialProfile.updateMany({
            where: {
              id: report.targetId,
              status: appliedStatus as
                | "RESTRICTED"
                | "SUSPENDED",
            },
            data: {
              status: "ACTIVE",
            },
          });

          if (changed.count !== 1) {
            return {
              success: false as const,
              error:
                "The profile is not currently in the expected moderated state.",
            };
          }

          auditAction = "ACCOUNT_RESTORED";
        }

        metadata = {
          reportId: report.id,
          restoredFrom:
            typeof appliedStatus === "string"
              ? appliedStatus
              : "REMOVED",
          restoredTo: previousStatus as string,
        };
      }

      await tx.socialModerationAction.create({
        data: {
          moderatorId: moderator.id,
          targetType: report.targetType,
          targetId: report.targetId,
          action: auditAction,
          reason: reason ?? null,
          metadata,
        },
      });

      // Compare-and-set the report status. Throwing here is intentional:
      // it rolls back the target change and audit insert if another
      // administrator has already changed the report.
      const reportChanged = await tx.socialReport.updateMany({
        where: {
          id: report.id,
          status: report.status,
        },
        data: {
          status: "ACTIONED",
          reviewerId: moderator.id,
          reviewedAt: new Date(),
        },
      });

      if (reportChanged.count !== 1) {
        throw new Error("SOCIAL_REPORT_CONCURRENT_UPDATE");
      }

      return {
        success: true as const,
        message:
          action === "RESTORE"
            ? "The original state was safely restored."
            : "Moderation action recorded.",
      };
    }, { isolationLevel: Prisma.TransactionIsolationLevel.Serializable });

    if (result.success) {
      revalidatePath("/admin/social-moderation");
      revalidatePath("/");
      revalidatePath("/profile/[username]", "page");
    }

    return result;
  } catch (error) {
    console.error("Social moderation action failed:", error);

    if (
      error instanceof Error &&
      error.message === "SOCIAL_REPORT_CONCURRENT_UPDATE"
    ) {
      return {
        success: false as const,
        error:
          "This report was updated by another administrator. Refresh and try again.",
      };
    }

    if (
      error instanceof Error &&
      error.message === "SOCIAL_QUESTION_ACCEPTED_ANSWER_CHANGED"
    ) {
      return {
        success: false as const,
        error:
          "The accepted answer changed while moderation was being applied. Refresh and try again.",
      };
    }

    if (isSerializationConflict(error)) {
      return {
        success: false as const,
        error:
          "The content or question changed during moderation. Refresh and try again.",
      };
    }

    return {
      success: false as const,
      error:
        "Unable to complete this moderation action. Please try again.",
    };
  }
}
