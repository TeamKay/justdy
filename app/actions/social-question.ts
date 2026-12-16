"use server";

import { headers } from "next/headers";
import { revalidatePath } from "next/cache";
import { auth } from "@/lib/auth";
import prisma from "@/lib/prisma";
import {
  evaluateSocialParticipationEligibility,
  getSocialParticipationError,
} from "@/lib/social/authorization-policy";
import {
  publicSocialPostWhere,
  visibleSocialPostWhere,
} from "@/lib/social/access";

import {
  socialAnswerInputSchema,
  updateSocialAnswerInputSchema,
  MAX_SOCIAL_ANSWER_IMAGES,
  MAX_SOCIAL_ANSWER_IMAGE_SIZE,
  SOCIAL_ANSWER_IMAGE_MIME_TYPES,
} from "@/lib/social/validation";
import { getSocialFeedViewer } from "@/lib/social/feed";
import { Prisma } from "@/lib/generated/prisma/client";

const MAX_QUESTION_ID_LENGTH = 100;

type ActionResult =
  | { success: true }
  | { success: false; error: string };

function isSerializationConflict(error: unknown): boolean {
  return (
    typeof error === "object" &&
    error !== null &&
    "code" in error &&
    error.code === "P2034"
  );
}

function parseSocialAnswerInput(input: unknown) {
  return socialAnswerInputSchema.safeParse(input);
}

function parseSocialAnswerUpdateInput(input: unknown) {
  return updateSocialAnswerInputSchema.safeParse(input);
}

async function attachNewAnswerMedia(
  tx: Prisma.TransactionClient,
  input: {
    answerId: string;
    uploaderId: string;
    mediaIds: string[];
  },
) {
  const { answerId, uploaderId, mediaIds } = input;

  if (mediaIds.length === 0) return true;

  if (
    mediaIds.length > MAX_SOCIAL_ANSWER_IMAGES ||
    new Set(mediaIds).size !== mediaIds.length
  ) {
    return false;
  }

  const media = await tx.uploadedMedia.findMany({
    where: {
      id: { in: mediaIds },
      uploaderId,
      purpose: "SOCIAL_ANSWER",
      type: "IMAGE",
      status: "UPLOADED",
      mimeType: { in: [...SOCIAL_ANSWER_IMAGE_MIME_TYPES] },
      sizeBytes: { lte: BigInt(MAX_SOCIAL_ANSWER_IMAGE_SIZE) },
    },
    select: { id: true },
  });

  if (media.length !== mediaIds.length) return false;

  const reserved = await tx.uploadedMedia.updateMany({
    where: {
      id: { in: mediaIds },
      uploaderId,
      purpose: "SOCIAL_ANSWER",
      type: "IMAGE",
      status: "UPLOADED",
      mimeType: { in: [...SOCIAL_ANSWER_IMAGE_MIME_TYPES] },
      sizeBytes: { lte: BigInt(MAX_SOCIAL_ANSWER_IMAGE_SIZE) },
    },
    data: { status: "ATTACHED" },
  });

  if (reserved.count !== mediaIds.length) {
    throw new Error("SOCIAL_ANSWER_MEDIA_RESERVATION_FAILED");
  }

  await tx.socialAnswerMedia.createMany({
    data: mediaIds.map((mediaId, position) => ({
      answerId,
      mediaId,
      position,
    })),
  });

  return true;
}

async function replaceAnswerMedia(
  tx: Prisma.TransactionClient,
  input: {
    answerId: string;
    uploaderId: string;
    mediaIds: string[];
  },
) {
  const { answerId, uploaderId, mediaIds } = input;

  if (
    mediaIds.length > MAX_SOCIAL_ANSWER_IMAGES ||
    new Set(mediaIds).size !== mediaIds.length
  ) {
    return false;
  }

  const existing = await tx.socialAnswerMedia.findMany({
    where: { answerId },
    select: { mediaId: true },
  });

  const existingIds = existing.map((item) => item.mediaId);
  const desiredIds = new Set(mediaIds);

  const removedIds = existingIds.filter((id) => !desiredIds.has(id));
  const newIds = mediaIds.filter((id) => !existingIds.includes(id));

  if (newIds.length > 0) {
    const validNewMedia = await tx.uploadedMedia.findMany({
      where: {
        id: { in: newIds },
        uploaderId,
        purpose: "SOCIAL_ANSWER",
        type: "IMAGE",
        status: "UPLOADED",
        mimeType: { in: [...SOCIAL_ANSWER_IMAGE_MIME_TYPES] },
        sizeBytes: { lte: BigInt(MAX_SOCIAL_ANSWER_IMAGE_SIZE) },
      },
      select: { id: true },
    });

    if (validNewMedia.length !== newIds.length) return false;
  }

  if (removedIds.length > 0) {
    await tx.socialAnswerMedia.deleteMany({
      where: {
        answerId,
        mediaId: { in: removedIds },
      },
    });

    const stillAttached = await tx.socialAnswerMedia.findMany({
      where: { mediaId: { in: removedIds } },
      select: { mediaId: true },
    });

    const stillAttachedIds = new Set(
      stillAttached.map((item) => item.mediaId),
    );

    const releasableIds = removedIds.filter(
      (id) => !stillAttachedIds.has(id),
    );

    if (releasableIds.length > 0) {
      await tx.uploadedMedia.updateMany({
        where: {
          id: { in: releasableIds },
          uploaderId,
          purpose: "SOCIAL_ANSWER",
          status: "ATTACHED",
        },
        data: { status: "UPLOADED" },
      });
    }
  }

  if (newIds.length > 0) {
    const reserved = await tx.uploadedMedia.updateMany({
      where: {
        id: { in: newIds },
        uploaderId,
        purpose: "SOCIAL_ANSWER",
        type: "IMAGE",
        status: "UPLOADED",
        mimeType: { in: [...SOCIAL_ANSWER_IMAGE_MIME_TYPES] },
        sizeBytes: { lte: BigInt(MAX_SOCIAL_ANSWER_IMAGE_SIZE) },
      },
      data: { status: "ATTACHED" },
    });

    if (reserved.count !== newIds.length) {
      throw new Error("SOCIAL_ANSWER_MEDIA_RESERVATION_FAILED");
    }
  }

  await tx.socialAnswerMedia.deleteMany({
    where: { answerId },
  });

  if (mediaIds.length > 0) {
    await tx.socialAnswerMedia.createMany({
      data: mediaIds.map((mediaId, position) => ({
        answerId,
        mediaId,
        position,
      })),
    });
  }

  return true;
}

async function detachAnswerMedia(
  tx: Prisma.TransactionClient,
  answerId: string,
  uploaderId: string,
) {
  const attachments = await tx.socialAnswerMedia.findMany({
    where: { answerId },
    select: { mediaId: true },
  });

  if (attachments.length === 0) return;

  const mediaIds = attachments.map((item) => item.mediaId);

  await tx.socialAnswerMedia.deleteMany({
    where: { answerId },
  });

  const stillAttached = await tx.socialAnswerMedia.findMany({
    where: { mediaId: { in: mediaIds } },
    select: { mediaId: true },
  });

  const stillAttachedIds = new Set(
    stillAttached.map((item) => item.mediaId),
  );

  const releasableIds = mediaIds.filter(
    (id) => !stillAttachedIds.has(id),
  );

  if (releasableIds.length > 0) {
    await tx.uploadedMedia.updateMany({
      where: {
        id: { in: releasableIds },
        uploaderId,
        purpose: "SOCIAL_ANSWER",
        status: "ATTACHED",
      },
      data: { status: "UPLOADED" },
    });
  }
}

function validId(value: unknown): value is string {
  return (
    typeof value === "string" &&
    value.trim().length > 0 &&
    value.length <= MAX_QUESTION_ID_LENGTH
  );
}


function sanitizeAuthor(author: {
  id: string;
  name: string | null;
  imageUrl: string | null;
  socialProfile: {
    username: string;
    displayName: string | null;
  } | null;
}) {
  // Profile identity is viewable by everyone. Post and answer visibility are
  // enforced separately by the parent-post and answer access filters.
  return {
    name: author.name,
    imageUrl: author.imageUrl,
    socialProfile: author.socialProfile
      ? {
          username: author.socialProfile.username,
          displayName: author.socialProfile.displayName,
        }
      : null,
    id: author.id,
  };
}

/**
 * Loads a question only when its parent social post is visible to the viewer.
 * Guests and ineligible members receive only public questions.
 */
export async function getSocialQuestion(questionId: unknown) {
  if (!validId(questionId)) {
    return { success: false as const, error: "Invalid question." };
  }

  try {
    const viewer = await getSocialFeedViewer();
    const postWhere = viewer.canParticipate
      ? visibleSocialPostWhere(viewer.id)
      : publicSocialPostWhere;

    const question = await prisma.socialQuestion.findFirst({
      where: {
        OR: [{ id: questionId }, { postId: questionId }],
        post: { is: postWhere },
      },
      select: {
        id: true,
        category: true,
        status: true,
        acceptedAnswerId: true,
        createdAt: true,
        updatedAt: true,
        post: {
          select: {
            id: true,
            authorId: true,
            content: true,
            visibility: true,
            createdAt: true,
            author: {
              select: {
                id: true,
                name: true,
                imageUrl: true,
                socialProfile: {
                  select: {
                    username: true,
                    displayName: true,
                  },
                },
              },
            },
          },
        },
        answers: {
          where: {
            status: "VISIBLE",
            author: {
              is: {
                status: "Active",
                socialProfile: {
                  is: {
                    status: "ACTIVE",
                  },
                },
                socialBlocksInitiated: {
                  none: {
                    blockedId: viewer.id ?? "",
                  },
                },
                socialBlocksReceived: {
                  none: {
                    blockerId: viewer.id ?? "",
                  },
                },
              },
            },
          },
          orderBy: { createdAt: "asc" },
          take: 100,
          select: {
            id: true,
            content: true,
            status: true,
            media: {
              orderBy: { position: "asc" },
              select: {
                media: {
                  select: {
                    id: true,
                    fileName: true,
                    mimeType: true,
                  },
                },
              },
            },
            _count: {
              select: {
                reactions: true,
              },
            },
            reactions: {
              where: {
                userId: viewer.id ?? "",
              },
              select: {
                id: true,
              },
              take: 1,
            },
            createdAt: true,
            updatedAt: true,
            authorId: true,
            author: {
              select: {
                id: true,
                name: true,
                imageUrl: true,
                socialProfile: {
                  select: {
                    username: true,
                    displayName: true,
                  },
                },
              },
            },
          },
        },
      },
    });

    if (!question) {
      return {
        success: false as const,
        error: "This question is unavailable.",
      };
    }

    return {
      success: true as const,
      question: {
        id: question.id,
        category: question.category,
        status: question.status,
        acceptedAnswerId: question.answers.some(
          (answer) => answer.id === question.acceptedAnswerId,
        )
          ? question.acceptedAnswerId
          : null,
        createdAt: question.createdAt,
        updatedAt: question.updatedAt,
        canManage: Boolean(
          viewer.canParticipate && question.post.authorId === viewer.id,
        ),
        post: {
          id: question.post.id,
          content: question.post.content,
          visibility: question.post.visibility,
          createdAt: question.post.createdAt,
          author: sanitizeAuthor(question.post.author),
        },
        answers: question.answers.map((answer) => ({
          id: answer.id,
          content: answer.content,
          createdAt: answer.createdAt,
          media: answer.media.map(({ media }) => ({
            id: media.id,
            fileName: media.fileName,
            mimeType: media.mimeType,
            url: `/api/storage/media/${media.id}`,
          })),
          updatedAt: answer.updatedAt,
          helpfulCount: answer._count?.reactions ?? 0,
          isHelpful: (answer.reactions?.length ?? 0) > 0,
          canHelpful: Boolean(
            viewer.canParticipate && answer.authorId !== viewer.id,
          ),
          isAccepted: question.acceptedAnswerId === answer.id,
          canEdit: Boolean(
            viewer.canParticipate &&
              answer.authorId === viewer.id &&
              ["OPEN", "RESOLVED"].includes(question.status),
          ),
          canAccept: Boolean(
            viewer.canParticipate &&
              question.post.authorId === viewer.id &&
              answer.authorId !== viewer.id &&
              question.status !== "CLOSED",
          ),
          author: sanitizeAuthor(answer.author),
        })),
      },
    };
  } catch (error) {
    console.error("Get social question error:", error);
    return {
      success: false as const,
      error: "Unable to load this question. Please try again.",
    };
  }
}

export async function createSocialAnswer(input: unknown) {
  const session = await auth.api.getSession({ headers: await headers() });

  if (!session?.user) {
    return { success: false as const, error: "Please sign in to answer." };
  }

  const parsed = parseSocialAnswerInput(input);

  if (!parsed.success) {
    return {
      success: false as const,
      error: parsed.error.issues[0]?.message ?? "Please check your answer.",
    };
  }

  try {
    const result = await prisma.$transaction(
      async (tx) => {
        const user = await tx.user.findUnique({
          where: { id: session.user.id },
          select: {
            id: true,
            status: true,
            emailVerified: true,
            socialProfile: { select: { status: true } },
          },
        });

        const eligibility = evaluateSocialParticipationEligibility(user);
        const authorizationError = getSocialParticipationError(eligibility);

        if (authorizationError) {
          return { success: false as const, error: authorizationError };
        }

        if (!user) {
          return {
            success: false as const,
            error: "Your account could not be found.",
          };
        }

        const question = await tx.socialQuestion.findFirst({
          where: {
            id: parsed.data.questionId,
            status: "OPEN",
            post: {
              is: {
                ...visibleSocialPostWhere(user.id),
                status: "PUBLISHED",
              },
            },
          },
          select: { id: true },
        });

        if (!question) {
          return {
            success: false as const,
            error: "This question is unavailable or is no longer open.",
          };
        }

        const answer = await tx.socialAnswer.create({
          data: {
            questionId: question.id,
            authorId: user.id,
            content: parsed.data.content,
            status: "VISIBLE",
          },
          select: { id: true, questionId: true },
        });

        const attached = await attachNewAnswerMedia(tx, {
          answerId: answer.id,
          uploaderId: user.id,
          mediaIds: parsed.data.mediaIds,
        });

        if (!attached) {
          throw new Error("SOCIAL_ANSWER_MEDIA_INVALID");
        }

        return { success: true as const, answer };
      },
      { isolationLevel: Prisma.TransactionIsolationLevel.Serializable },
    );

    if (result.success) revalidatePath("/");
    return result;
  } catch (error) {
    console.error("Create social answer error:", error);

    return {
      success: false as const,
      error:
        error instanceof Error &&
        error.message === "SOCIAL_ANSWER_MEDIA_INVALID"
          ? "One or more selected images are unavailable or invalid. Please upload them again."
          : error instanceof Error &&
              error.message === "SOCIAL_ANSWER_MEDIA_RESERVATION_FAILED"
            ? "One or more images have already been attached. Refresh and try again."
            : isSerializationConflict(error)
              ? "The question changed at the same time. Refresh and try again."
              : "Unable to publish your answer. Please try again.",
    };
  }
}

/** Edits the author's own visible answer while its question is open or resolved. */
/** Edits the author's own visible answer and optionally replaces its images. */
export async function updateSocialAnswer(input: unknown) {
  const session = await auth.api.getSession({ headers: await headers() });

  if (!session?.user) {
    return {
      success: false as const,
      error: "Please sign in to edit an answer.",
    };
  }

  const parsed = parseSocialAnswerUpdateInput(input);

  if (!parsed.success) {
    return {
      success: false as const,
      error:
        parsed.error.issues[0]?.message ??
        "Please provide a valid answer.",
    };
  }

  try {
    const result = await prisma.$transaction(
      async (tx) => {
        const user = await tx.user.findUnique({
          where: { id: session.user.id },
          select: {
            id: true,
            status: true,
            emailVerified: true,
            socialProfile: { select: { status: true } },
          },
        });

        const eligibility = evaluateSocialParticipationEligibility(user);
        const authorizationError = getSocialParticipationError(eligibility);

        if (authorizationError) {
          return { success: false as const, error: authorizationError };
        }

        if (!user) {
          return {
            success: false as const,
            error: "Your account could not be found.",
          };
        }

        const answer = await tx.socialAnswer.findFirst({
          where: {
            id: parsed.data.answerId,
            authorId: user.id,
            status: "VISIBLE",
            question: {
              is: {
                status: { in: ["OPEN", "RESOLVED"] },
                post: { is: visibleSocialPostWhere(user.id) },
              },
            },
          },
          select: {
            id: true,
            questionId: true,
            question: {
              select: {
                status: true,
                acceptedAnswerId: true,
              },
            },
          },
        });

        if (!answer) {
          return {
            success: false as const,
            error: "This answer cannot be edited.",
          };
        }

        const updated = await tx.socialAnswer.updateMany({
          where: {
            id: answer.id,
            authorId: user.id,
            status: "VISIBLE",
            question: {
              is: {
                status: { in: ["OPEN", "RESOLVED"] },
                post: { is: visibleSocialPostWhere(user.id) },
              },
            },
          },
          data: { content: parsed.data.content },
        });

        if (updated.count !== 1) {
          return {
            success: false as const,
            error:
              "This answer changed before it could be updated. Refresh and try again.",
          };
        }

        // Only replace attachments when the client explicitly supplies mediaIds.
        // Older clients that omit mediaIds retain their existing attachments.
        if (parsed.data.mediaIds !== undefined) {
          const replaced = await replaceAnswerMedia(tx, {
            answerId: answer.id,
            uploaderId: user.id,
            mediaIds: parsed.data.mediaIds,
          });

          if (!replaced) {
            throw new Error("SOCIAL_ANSWER_MEDIA_INVALID");
          }
        }

        // Editing the accepted answer invalidates its accepted status.
        if (answer.question.acceptedAnswerId === answer.id) {
          const reopened = await tx.socialQuestion.updateMany({
            where: {
              id: answer.questionId,
              status: answer.question.status,
              acceptedAnswerId: answer.id,
            },
            data: {
              acceptedAnswerId: null,
              status: "OPEN",
            },
          });

          if (reopened.count !== 1) {
            throw new Error("SOCIAL_QUESTION_ACCEPTED_ANSWER_CHANGED");
          }
        }

        return { success: true as const, answerId: answer.id };
      },
      { isolationLevel: Prisma.TransactionIsolationLevel.Serializable },
    );

    if (result.success) revalidatePath("/");
    return result;
  } catch (error) {
    console.error("Update social answer error:", error);

    return {
      success: false as const,
      error:
        error instanceof Error &&
        error.message === "SOCIAL_ANSWER_MEDIA_INVALID"
          ? "One or more selected images are unavailable or invalid. Please upload them again."
          : error instanceof Error &&
              error.message === "SOCIAL_ANSWER_MEDIA_RESERVATION_FAILED"
            ? "One or more images have already been attached. Refresh and try again."
            : error instanceof Error &&
                error.message === "SOCIAL_QUESTION_ACCEPTED_ANSWER_CHANGED"
              ? "The accepted answer changed. Refresh the question and try again."
              : isSerializationConflict(error)
                ? "The question changed at the same time. Refresh and try again."
                : "Unable to update your answer. Please try again.",
    };
  }
}

/**
 * Soft-removes an author's own answer. If it was accepted, the question is
 * atomically reopened and its accepted-answer reference is cleared.
 */

/**
 * Soft-removes an author's own answer. If it was accepted, the question is
 * atomically reopened and its accepted-answer reference is cleared.
 */
export async function deleteSocialAnswer(
  answerId: unknown,
): Promise<ActionResult> {
  const session = await auth.api.getSession({ headers: await headers() });

  if (!session?.user) {
    return {
      success: false,
      error: "Please sign in to remove an answer.",
    };
  }

  if (!validId(answerId)) {
    return { success: false, error: "Invalid answer." };
  }

  try {
    const result = await prisma.$transaction(
      async (tx) => {
        const user = await tx.user.findUnique({
          where: { id: session.user.id },
          select: {
            id: true,
            status: true,
            emailVerified: true,
            socialProfile: { select: { status: true } },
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

        const answer = await tx.socialAnswer.findFirst({
          where: {
            id: answerId,
            authorId: user.id,
            status: "VISIBLE",
            question: {
              is: {
                post: {
                  is: visibleSocialPostWhere(user.id),
                },
              },
            },
          },
          select: {
            id: true,
            authorId: true,
            questionId: true,
            question: {
              select: {
                acceptedAnswerId: true,
              },
            },
          },
        });

        if (!answer) {
          return {
            success: false as const,
            error:
              "This answer could not be found or you cannot remove it.",
          };
        }

        const removed = await tx.socialAnswer.updateMany({
          where: { id: answer.id, authorId: user.id, status: "VISIBLE" },
          data: { status: "REMOVED" },
        });

        if (removed.count !== 1) {
          return {
            success: false as const,
            error: "This answer has already changed.",
          };
        }

        // Only detach images after the answer has been successfully removed.
        await detachAnswerMedia(tx, answer.id, answer.authorId);

        // Re-read after removal. Do not rely on the earlier accepted-answer
        // snapshot because a concurrent acceptance may have committed.
        const currentQuestion =
          await tx.socialQuestion.findUnique({
            where: { id: answer.questionId },
            select: {
              status: true,
              acceptedAnswerId: true,
            },
          });

        if (currentQuestion?.acceptedAnswerId === answer.id) {
          const reopened = await tx.socialQuestion.updateMany({
            where: {
              id: answer.questionId,
              status: currentQuestion.status,
              acceptedAnswerId: answer.id,
            },
            data: {
              acceptedAnswerId: null,
              ...(currentQuestion.status === "RESOLVED"
                ? { status: "OPEN" }
                : {}),
            },
          });

          if (reopened.count !== 1) {
            throw new Error(
              "SOCIAL_QUESTION_ACCEPTED_ANSWER_CHANGED",
            );
          }
        }

        return { success: true as const };
      },
      {
        isolationLevel:
          Prisma.TransactionIsolationLevel.Serializable,
      },
    );

    if (result.success) {
      revalidatePath("/");
    }

    return result;
  } catch (error) {
    console.error("Delete social answer error:", error);

    return {
      success: false,
      error:
        error instanceof Error &&
        error.message ===
          "SOCIAL_QUESTION_ACCEPTED_ANSWER_CHANGED"
          ? "The accepted answer changed. Refresh the question and try again."
          : isSerializationConflict(error)
            ? "The question changed at the same time. Refresh and try again."
            : "Unable to remove your answer. Please try again.",
    };
  }
}


/** Only the question author may accept another member's visible answer. */
export async function acceptSocialAnswer(answerId: unknown): Promise<ActionResult> {
  const session = await auth.api.getSession({ headers: await headers() });

  if (!session?.user) {
    return { success: false, error: "Please sign in to accept an answer." };
  }
  if (!validId(answerId)) {
    return { success: false, error: "Invalid answer." };
  }

  try {
    const result = await prisma.$transaction(async (tx) => {
      const user = await tx.user.findUnique({
        where: { id: session.user.id },
        select: {
          id: true,
          status: true,
          emailVerified: true,
          socialProfile: { select: { status: true } },
        },
      });
      const eligibility = evaluateSocialParticipationEligibility(user);
      const authorizationError = getSocialParticipationError(eligibility);
      if (authorizationError) return { success: false as const, error: authorizationError };
      if (!user) return { success: false as const, error: "Your account could not be found." };

      const answer = await tx.socialAnswer.findFirst({
        where: {
          id: answerId,
          status: "VISIBLE",
          authorId: { not: user.id },
          question: {
            is: {
              status: { in: ["OPEN", "RESOLVED"] },
              post: {
                is: {
                  authorId: user.id,
                  ...visibleSocialPostWhere(user.id),
                },
              },
            },
          },
        },
        select: {
          id: true,
          questionId: true,
          question: {
            select: {
              status: true,
              acceptedAnswerId: true,
            },
          },
        },
      });

      if (!answer) {
        return {
          success: false as const,
          error: "Only the question author can accept another member's visible answer.",
        };
      }

      const updated = await tx.socialQuestion.updateMany({
        where: {
          id: answer.questionId,
          status: answer.question.status,
          acceptedAnswerId: answer.question.acceptedAnswerId,
          // Recheck answer visibility in the same conditional database
          // statement that accepts it. This prevents accepting an answer
          // already removed by a concurrent moderation transaction.
          answers: {
            some: {
              id: answer.id,
              status: "VISIBLE",
            },
          },
        },
        data: {
          acceptedAnswerId: answer.id,
          status: "RESOLVED",
        },
      });

      if (updated.count !== 1) {
        return {
          success: false as const,
          error: "The question changed before the answer could be accepted. Refresh and try again.",
        };
      }

      return { success: true as const };
    }, { isolationLevel: Prisma.TransactionIsolationLevel.Serializable });

    if (result.success) revalidatePath("/");
    return result;
  } catch (error) {
    console.error("Accept social answer error:", error);
    return {
      success: false,
      error: isSerializationConflict(error)
        ? "The question changed at the same time. Refresh and try again."
        : "Unable to accept this answer. Please try again.",
    };
  }
}

/** Reopens a resolved question; only its author can do this. */
export async function reopenSocialQuestion(questionId: unknown): Promise<ActionResult> {
  const session = await auth.api.getSession({ headers: await headers() });

  if (!session?.user) {
    return { success: false, error: "Please sign in to reopen a question." };
  }
  if (!validId(questionId)) {
    return { success: false, error: "Invalid question." };
  }

  try {
    const result = await prisma.$transaction(async (tx) => {
      const user = await tx.user.findUnique({
        where: { id: session.user.id },
        select: {
          id: true,
          status: true,
          emailVerified: true,
          socialProfile: { select: { status: true } },
        },
      });
      const eligibility = evaluateSocialParticipationEligibility(user);
      const authorizationError = getSocialParticipationError(eligibility);
      if (authorizationError) return { success: false as const, error: authorizationError };
      if (!user) return { success: false as const, error: "Your account could not be found." };

      const question = await tx.socialQuestion.findFirst({
        where: {
          id: questionId,
          status: "RESOLVED",
          post: {
            is: {
              authorId: user.id,
              ...visibleSocialPostWhere(user.id),
            },
          },
        },
        select: {
          id: true,
          acceptedAnswerId: true,
        },
      });

      if (!question) {
        return {
          success: false as const,
          error: "Only the author of a resolved question can reopen it.",
        };
      }

      const reopened = await tx.socialQuestion.updateMany({
        where: {
          id: question.id,
          status: "RESOLVED",
          acceptedAnswerId: question.acceptedAnswerId,
        },
        data: {
          status: "OPEN",
          acceptedAnswerId: null,
        },
      });

      if (reopened.count !== 1) {
        return {
          success: false as const,
          error: "The question changed before it could be reopened. Refresh and try again.",
        };
      }

      return { success: true as const };
    });

    if (result.success) revalidatePath("/");
    return result;
  } catch (error) {
    console.error("Reopen social question error:", error);
    return {
      success: false,
      error: "Unable to reopen this question. Please try again.",
    };
  }
}


export async function toggleSocialAnswerHelpful(answerId: unknown) {
  const session = await auth.api.getSession({
    headers: await headers(),
  });

  if (!session?.user) {
    return {
      success: false as const,
      error: "Please sign in to mark an answer helpful.",
    };
  }

  if (!validId(answerId)) {
    return {
      success: false as const,
      error: "Invalid answer.",
    };
  }

  try {
    const result = await prisma.$transaction(
      async (tx) => {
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

        const answer = await tx.socialAnswer.findFirst({
          where: {
            id: answerId,
            status: "VISIBLE",
            authorId: { not: user.id },
            author: {
              is: {
                status: "Active",
                socialProfile: {
                  is: { status: "ACTIVE" },
                },
                socialBlocksInitiated: {
                  none: { blockedId: user.id },
                },
                socialBlocksReceived: {
                  none: { blockerId: user.id },
                },
              },
            },
            question: {
              is: {
                post: {
                  is: visibleSocialPostWhere(user.id),
                },
              },
            },
          },
          select: {
            id: true,
            question: {
              select: {
                post: {
                  select: { id: true },
                },
              },
            },
          },
        });

        if (!answer) {
          return {
            success: false as const,
            error: "This answer is unavailable.",
          };
        }

        const existing =
          await tx.socialAnswerReaction.findUnique({
            where: {
              answerId_userId: {
                answerId: answer.id,
                userId: user.id,
              },
            },
            select: { id: true },
          });

        if (existing) {
          await tx.socialAnswerReaction.delete({
            where: { id: existing.id },
          });

          return {
            success: true as const,
            helpful: false,
          };
        }

        await tx.socialAnswerReaction.create({
          data: {
            answerId: answer.id,
            userId: user.id,
          },
        });

        return {
          success: true as const,
          helpful: true,
        };
      },
      {
        isolationLevel: Prisma.TransactionIsolationLevel.Serializable,
      },
    );

    if (result.success) {
      revalidatePath("/");
    }

    return result;
  } catch (error) {
    if (
      typeof error === "object" &&
      error !== null &&
      "code" in error &&
      (error.code === "P2034" || error.code === "P2002")
    ) {
      return {
        success: false as const,
        error: "Your reaction changed at the same time. Refresh and try again.",
      };
    }

    console.error("Toggle social answer helpful error:", error);

    return {
      success: false as const,
      error: "Unable to update your reaction. Please try again.",
    };
  }
}
