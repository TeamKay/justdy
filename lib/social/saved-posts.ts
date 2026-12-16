
import { headers } from "next/headers";

import { auth } from "@/lib/auth";
import prisma from "@/lib/prisma";
import { visibleSocialPostWhere } from "@/lib/social/access";
import { requireSocialParticipation } from "@/lib/social/require-social-participation";

export async function getSavedSocialPosts() {
  const session = await auth.api.getSession({
    headers: await headers(),
  });

  if (!session?.user?.id) {
    return {
      authenticated: false as const,
      eligible: false as const,
      participationMessage: null,
      posts: [],
    };
  }

  const userId = session.user.id;
  const eligibility = await requireSocialParticipation(userId);

  if (!eligibility.allowed) {
    return {
      authenticated: true as const,
      eligible: false as const,
      participationMessage: eligibility.error,
      posts: [],
    };
  }

  const bookmarks = await prisma.socialBookmark.findMany({
    where: {
      userId,
      post: visibleSocialPostWhere(userId),
    },
    orderBy: {
      createdAt: "desc",
    },
    select: {
      createdAt: true,
      post: {
        select: {
          id: true,
          content: true,
          visibility: true,
          layout: true,
          postType: true,
          publishedAt: true,
          createdAt: true,
          commentsEnabled: true,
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
              socialFollowsReceived: {
                where: {
                  followerId: userId,
                  status: "ACCEPTED",
                },
                select: {
                  id: true,
                },
                take: 1,
              },
            },
          },
          media: {
            orderBy: {
              position: "asc",
            },
            where: {
              media: {
                is: {
                  purpose: "SOCIAL_POST",
                  status: "ATTACHED",
                },
              },
            },
            select: {
              id: true,
              position: true,
              media: {
                select: {
                  id: true,
                  fileName: true,
                  mimeType: true,
                  type: true,
                },
              },
            },
          },
          _count: {
            select: {
              reactions: true,
              comments: {
                where: {
                  status: "VISIBLE",
                },
              },
            },
          },
          reactions: {
            where: {
              userId,
            },
            select: {
              type: true,
            },
            take: 1,
          },
        },
      },
    },
  });

  return {
    authenticated: true as const,
    eligible: true as const,
    participationMessage: null,
    posts: bookmarks.map((bookmark) => {
      const post = bookmark.post;

            return {
        id: post.id,
        content: post.content,
        visibility: post.visibility,
        layout: post.layout,
        postType: post.postType,
        publishedAt: post.publishedAt,
        createdAt: post.createdAt,
        bookmarkedAt: bookmark.createdAt,
        commentsEnabled: post.commentsEnabled,

        author: {
          id: post.author.id,
          name: post.author.name,
          imageUrl: post.author.imageUrl,
          username: post.author.socialProfile?.username ?? null,
          displayName: post.author.socialProfile?.displayName ?? null,
        },

        media: post.media.map((item) => ({
          id: item.media.id,
          url: `/api/storage/media/${item.media.id}`,
          fileName: item.media.fileName,
          mimeType: item.media.mimeType,
          type: item.media.type,
          position: item.position,
        })),

        reactionCount: post._count.reactions,
        commentCount: post._count.comments,
        viewerReaction: post.reactions[0]?.type ?? null,
        isBookmarked: true,
      };
    }),
  };
}
