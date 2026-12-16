
"use server";

import { headers } from "next/headers";
import { revalidatePath } from "next/cache";
import { getSocialFeedViewer } from "@/lib/social/feed";
import {
  evaluateSocialParticipationEligibility,
  getSocialParticipationError,
} from "@/lib/social/authorization-policy";
import { auth } from "@/lib/auth";
import prisma from "@/lib/prisma";
import { createSocialCommentSchema } from "@/lib/social/validation";
import {
  publicSocialPostWhere,
  visibleSocialPostWhere,
} from "@/lib/social/access";


export async function getSocialPostComments(postId: unknown) {
  if (
    typeof postId !== "string" ||
    postId.length < 1 ||
    postId.length > 100
  ) {
    return {
      success: false as const,
      error: "Invalid post.",
    };
  }

  try {
    const viewer = await getSocialFeedViewer();

    const postWhere = viewer.canParticipate
      ? {
          id: postId,
          commentsEnabled: true,
          ...visibleSocialPostWhere(viewer.id),
        }
      : {
        id: postId,
        commentsEnabled: true,
        ...publicSocialPostWhere,
      };

    const post = await prisma.socialPost.findFirst({
      where: postWhere,
      select: {
        id: true,
      },
    });

    if (!post) {
      return {
        success: false as const,
        error: "This post is unavailable for comments.",
      };
    }

    const comments = await prisma.socialComment.findMany({
     where: {
        postId: post.id,
        parentId: null,
        status: {
          in: ["VISIBLE", "REMOVED"],
        },
      },
      orderBy: {
        createdAt: "asc",
      },
      take: 50,
      select: {
        id: true,
         status: true,
        content: true,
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
        replies: {
          where: {
            status: "VISIBLE",
          },
          orderBy: {
            createdAt: "asc",
          },
          take: 20,
          select: {
            id: true,
            content: true,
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
      },
    });

    const sanitizeAuthor = (
      author: (typeof comments)[number]["author"],
    ) => ({
      id: author.id,
      name: author.name,
      imageUrl: author.imageUrl,
      socialProfile: author.socialProfile
        ? {
            username: author.socialProfile.username,
            displayName: author.socialProfile.displayName,
          }
        : null,
    });

    const visibleComments = comments
      .filter(
        (comment) =>
          comment.status === "VISIBLE" || comment.replies.length > 0,
      )
      .map((comment) => {
        const replies = comment.replies.map((reply) => ({
          ...reply,
          author: sanitizeAuthor(reply.author),
        }));

        if (comment.status !== "REMOVED") {
          return {
            ...comment,
            author: sanitizeAuthor(comment.author),
            replies,
          };
        }

        return {
          ...comment,
          content: "",
          author: null,
          replies,
        };
      });

    return {
      success: true as const,
      comments: visibleComments,
    };
  } catch (error) {
    console.error("Get social post comments error:", error);

    return {
      success: false as const,
      error: "Unable to load comments. Please try again.",
    };
  }
}


export async function createSocialComment(input: unknown) {
  const session = await auth.api.getSession({
    headers: await headers(),
  });

  if (!session?.user) {
    return {
      success: false as const,
      error: "Please sign in to comment.",
    };
  }

  const parsed = createSocialCommentSchema.safeParse(input);

  if (!parsed.success) {
    return {
      success: false as const,
      error:
        parsed.error.issues[0]?.message ?? "Please check your comment.",
    };
  }

const { postId, parentId, content } = parsed.data;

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
          commentsEnabled: true,
          ...visibleSocialPostWhere(user.id),
        },
        select: { id: true },
      });

      if (!post) {
        return {
          success: false as const,
          error: "This post is unavailable for commenting.",
        };
      }

      if (parentId) {
          const parentComment = await tx.socialComment.findFirst({
            where: {
              id: parentId,
              postId: post.id,
              status: "VISIBLE",
            },
            select: {
              id: true,
            },
          });

          if (!parentComment) {
            return {
              success: false as const,
              error: "The comment you are replying to is unavailable.",
            };
          }
        }

      const comment = await tx.socialComment.create({
       data: {
          postId: post.id,
          authorId: user.id,
          parentId: parentId ?? null,
          content,
          status: "VISIBLE",
        },
        select: {
          id: true,
          authorId: true,
          content: true,
          createdAt: true,
        },
      });

      return {
        success: true as const,
        comment,
      };
    });

   if (result.success) {
    revalidatePath("/");
  }

    return result;
  } catch (error) {
    console.error("Create social comment error:", error);

    return {
      success: false as const,
      error: "Unable to publish your comment. Please try again.",
    };
  }
}

export async function deleteSocialComment(commentId: unknown) {
  const session = await auth.api.getSession({
    headers: await headers(),
  });

  if (!session?.user) {
    return {
      success: false as const,
      error: "Please sign in to delete a comment.",
    };
  }

  if (
    typeof commentId !== "string" ||
    commentId.length < 1 ||
    commentId.length > 100
  ) {
    return {
      success: false as const,
      error: "Invalid comment.",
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

      const comment = await tx.socialComment.findFirst({
        where: {
          id: commentId,
          status: "VISIBLE",
          post: {
            is: visibleSocialPostWhere(user.id),
          },
        },
        select: {
          id: true,
          authorId: true,
          post: {
            select: {
              authorId: true,
            },
          },
        },
      });

      if (
        !comment ||
        (comment.authorId !== user.id &&
          comment.post.authorId !== user.id)
      ) {
        return {
          success: false as const,
          error: "Comment not found or you cannot delete it.",
        };
      }

     const deletion = await tx.socialComment.updateMany({
        where: {
          id: comment.id,
          status: "VISIBLE",
        },
        data: {
          status: "REMOVED",
        },
      });

      if (deletion.count !== 1) {
        return {
          success: false as const,
          error: "Comment not found or already removed.",
        };
      }

      return {
        success: true as const,
      };
    });

    if (result.success) {
      revalidatePath("/");
    }

    return result;
  } catch (error) {
    console.error("Delete social comment error:", error);

    return {
      success: false as const,
      error: "Unable to delete your comment. Please try again.",
    };
  }
}
