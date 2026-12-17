import prisma from "@/lib/prisma";
import { getSocialFeedViewer } from "@/lib/social/feed";
import type { Prisma } from "@/lib/generated/prisma/client";
import {
  publicSocialPostWhere,
  visibleSocialPostWhere,
} from "@/lib/social/access";

const profilePostSelect = {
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
        select: {
          id: true,
        },
      },
    },
  },
  media: {
    orderBy: { position: "asc" as const },
    where: {
      media: {
        is: {
          purpose: "SOCIAL_POST" as const,
          status: "ATTACHED" as const,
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
        where: { status: "VISIBLE" as const },
      },
    },
  },
} satisfies Prisma.SocialPostSelect;

async function getProfilePosts(
  userId: string,
  viewerId: string,
  canParticipate: boolean,
) {
  const visibilityWhere = canParticipate
    ? visibleSocialPostWhere(viewerId)
    : publicSocialPostWhere;

  const posts = await prisma.socialPost.findMany({
    where: {
      AND: [visibilityWhere, { authorId: userId }],
    },
    orderBy: [
      { publishedAt: "desc" },
      { createdAt: "desc" },
      { id: "desc" },
    ],
    take: 21,
    select: {
      ...profilePostSelect,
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
              followerId: canParticipate ? viewerId : "",
              status: "ACCEPTED",
            },
            select: {
              id: true,
            },
            take: 1,
          },
        },
      },
      reactions: canParticipate
        ? {
            where: { userId: viewerId },
            select: { type: true },
            take: 1,
          }
        : false,
      bookmarks: canParticipate
        ? {
            where: { userId: viewerId },
            select: { id: true },
            take: 1,
          }
        : false,
    },
  });

  const hasMore = posts.length > 20;
  const page = hasMore ? posts.slice(0, 20) : posts;

  return {
    posts: page.map((post) => ({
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
      shareCount: post._count.shares,
      commentCount: post._count.comments,
      viewerReaction: post.reactions?.[0]?.type ?? null,
      isBookmarked: (post.bookmarks?.length ?? 0) > 0,
    })),
    hasMore,
    nextCursor: hasMore ? page[page.length - 1]?.id ?? null : null,
  };
}

async function getProfileQuestions(
  userId: string,
  viewerId: string,
  canParticipate: boolean,
) {
  const visibilityWhere = canParticipate
    ? visibleSocialPostWhere(viewerId)
    : publicSocialPostWhere;

  return prisma.socialQuestion.findMany({
    where: {
      post: {
        is: {
          AND: [
            visibilityWhere,
            { authorId: userId },
          ],
        },
      },
    },
    orderBy: [
      { createdAt: "desc" },
      { id: "desc" },
    ],
    take: 20,
    select: {
      id: true,
      category: true,
      status: true,
      createdAt: true,
      acceptedAnswerId: true,
      post: {
        select: {
          id: true,
          content: true,
          createdAt: true,
          publishedAt: true,
        },
      },
      _count: {
        select: {
          answers: {
            where: { status: "VISIBLE" },
          },
        },
      },
    },
  });
}

async function getProfileAnswers(
  userId: string,
  viewerId: string,
  canParticipate: boolean,
) {
  const visibilityWhere = canParticipate
    ? visibleSocialPostWhere(viewerId)
    : publicSocialPostWhere;

  return prisma.socialAnswer.findMany({
    where: {
      authorId: userId,
      status: "VISIBLE",
      question: {
        is: {
          post: {
            is: {
              AND: [visibilityWhere],
            },
          },
        },
      },
    },
    orderBy: [
      { createdAt: "desc" },
      { id: "desc" },
    ],
    take: 20,
    select: {
      id: true,
      content: true,
      createdAt: true,
      acceptedFor: {
        select: { id: true },
      },
      question: {
        select: {
          id: true,
          category: true,
          status: true,
          post: {
            select: {
              id: true,
              content: true,
            },
          },
        },
      },
    },
  });
}

export async function getSocialProfilePageData(username: string) {
  const normalizedUsername = username.trim().replace(/^@/, "");

  if (
    normalizedUsername.length < 1 ||
    normalizedUsername.length > 50
  ) {
    return null;
  }

  const viewer = await getSocialFeedViewer();

  const profile = await prisma.socialProfile.findFirst({
    where: {
      username: normalizedUsername,
      status: "ACTIVE",
      user: {
        is: { status: "Active" },
      },
    },
    select: {
      id: true,
      userId: true,
      username: true,
      displayName: true,
      bio: true,
      user: {
        select: {
          id: true,
          name: true,
          imageUrl: true,
        },
      },
    },
  });

  if (!profile) return null;

  const isOwner =
    viewer.isAuthenticated && viewer.id === profile.userId;

  // A block in either direction hides the profile from the other account.
  if (viewer.isAuthenticated && !isOwner) {
    const block = await prisma.socialBlock.findFirst({
      where: {
        OR: [
          {
            blockerId: viewer.id,
            blockedId: profile.userId,
          },
          {
            blockerId: profile.userId,
            blockedId: viewer.id,
          },
        ],
      },
      select: { id: true },
    });

    if (block) return null;
  }

  let followStatus: string | null = null;
  let isAcceptedFollower = false;

  if (viewer.canParticipate && !isOwner) {
    const follow = await prisma.socialFollow.findUnique({
      where: {
        followerId_followingId: {
          followerId: viewer.id,
          followingId: profile.userId,
        },
      },
      select: { status: true },
    });

    followStatus = follow?.status ?? null;
    isAcceptedFollower = followStatus === "ACCEPTED";
  }

  // Profile identity and details are public for every active, unblocked
  // profile. Post visibility remains independently enforced below.
  const canViewProfileDetails = true;

  const visibilityWhere = viewer.canParticipate
    ? visibleSocialPostWhere(viewer.id)
    : publicSocialPostWhere;

  const [
    postResult,
    questions,
    answers,
    followersCount,
    followingCount,
    postsCount,
  ] = await Promise.all([
    getProfilePosts(profile.userId, viewer.id, viewer.canParticipate),
    getProfileQuestions(profile.userId, viewer.id, viewer.canParticipate),
    getProfileAnswers(profile.userId, viewer.id, viewer.canParticipate),
    prisma.socialFollow.count({
      where: { followingId: profile.userId, status: "ACCEPTED" },
    }),
    prisma.socialFollow.count({
      where: { followerId: profile.userId, status: "ACCEPTED" },
    }),
    prisma.socialPost.count({
      where: {
        AND: [visibilityWhere, { authorId: profile.userId }],
      },
    }),
  ]);

  // Only the profile owner can retrieve incoming follow requests.
  const incomingRequests =
    isOwner && viewer.canParticipate
      ? await prisma.socialFollow.findMany({
          where: {
            followingId: profile.userId,
            status: "PENDING",
            follower: {
              is: {
                status: "Active",
                socialProfile: {
                  is: { status: "ACTIVE" },
                },
              },
            },
          },
          orderBy: { createdAt: "asc" },
          take: 50,
          select: {
            id: true,
            createdAt: true,
            follower: {
              select: {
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
        })
      : [];

  return {
    viewer,
    profile: {
      id: profile.id,
      username: profile.username,
      displayName: profile.displayName,
      bio: profile.bio,
      name: profile.user.name,
      imageUrl: profile.user.imageUrl,
    },
    isOwner,
    followersCount,
    followingCount,
    postsCount,
    isAcceptedFollower,
    followStatus,
    canViewProfileDetails,
    canFollow:
      viewer.canParticipate &&
      !isOwner &&
      !isAcceptedFollower &&
      followStatus !== "PENDING",
    canCancelRequest:
      viewer.canParticipate && followStatus === "PENDING",
    canUnfollow:
      viewer.canParticipate && followStatus === "ACCEPTED",
    posts: postResult.posts,
    questions,
    answers,
    hasMorePosts: postResult.hasMore,
    nextPostCursor: postResult.nextCursor,
    incomingRequests,
  };
}
