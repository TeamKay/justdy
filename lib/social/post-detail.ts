import prisma from "@/lib/prisma";
import { getSocialFeedViewer } from "@/lib/social/feed";
import {
  publicSocialPostWhere,
  visibleSocialPostWhere,
} from "@/lib/social/access";

export async function getSocialPostById(postId: string) {
  const viewer = await getSocialFeedViewer();

  const where = viewer.canParticipate
    ? {
        id: postId,
        AND: [visibleSocialPostWhere(viewer.id)],
      }
    : {
        id: postId,
        AND: [publicSocialPostWhere],
      };

  const post = await prisma.socialPost.findFirst({
    where,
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
          shares: true,
          comments: {
            where: {
              status: "VISIBLE",
            },
          },
        },
      },

      reactions: {
        where: {
          userId: viewer.canParticipate ? viewer.id : "",
        },
        select: {
          type: true,
        },
        take: 1,
      },

      bookmarks: {
        where: {
          userId: viewer.canParticipate ? viewer.id : "",
        },
        select: {
          id: true,
        },
        take: 1,
      },
    },
  });

  if (!post) {
    return {
      viewer,
      post: null,
    };
  }

  return {
    viewer,
    post: {
      id: post.id,
      content: post.content,
      visibility: post.visibility,
      layout: post.layout,
      postType: post.postType,
      publishedAt: post.publishedAt,
      createdAt: post.createdAt,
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
      shareCount: post._count.shares,
      viewerReaction: post.reactions[0]?.type ?? null,
      isBookmarked: post.bookmarks.length > 0,
    },
  };
}
