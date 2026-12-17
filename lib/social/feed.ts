import { headers } from "next/headers";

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

const FEED_PAGE_SIZE = 20;

export type SocialFeedViewer = {
  id: string;
  name: string | null;
  imageUrl: string | null;
  username: string | null;
  isAuthenticated: boolean;
  hasActiveSocialProfile: boolean;
  canParticipate: boolean;
  participationMessage: string | null;
};

function guestViewer(): SocialFeedViewer {
  return {
    id: "",
    name: null,
    imageUrl: null,
    username: null,
    isAuthenticated: false,
    hasActiveSocialProfile: false,
    canParticipate: false,
    participationMessage: null,
  };
}

export async function getSocialFeedViewer(): Promise<SocialFeedViewer> {
  const session = await auth.api.getSession({
    headers: await headers(),
  });

  if (!session?.user?.id) return guestViewer();

  const user = await prisma.user.findUnique({
    where: { id: session.user.id },
    select: {
      id: true,
      name: true,
      imageUrl: true,
      status: true,
      emailVerified: true,
      socialProfile: {
        select: {
          status: true,
          username: true,
        },
      },
    },
  });

  if (!user) return guestViewer();

  const eligibility = evaluateSocialParticipationEligibility(user);
  const hasActiveSocialProfile =
    user.status === "Active" && user.socialProfile?.status === "ACTIVE";

  return {
    id: user.id,
    name: user.name,
    imageUrl: user.imageUrl,
    isAuthenticated: true,
    hasActiveSocialProfile,
    username: user.socialProfile?.username ?? null,
    canParticipate: eligibility.allowed,
    participationMessage: getSocialParticipationError(eligibility),
  };
}

function getFeedWhere(viewer: SocialFeedViewer) {
  return viewer.canParticipate
    ? visibleSocialPostWhere(viewer.id)
    : publicSocialPostWhere;
}

async function queryFeedPage(
  viewer: SocialFeedViewer,
  cursor?: string | null,
) {
  const posts = await prisma.socialPost.findMany({
    where: getFeedWhere(viewer),
    orderBy: [
      { publishedAt: "desc" },
      { createdAt: "desc" },
      { id: "desc" },
    ],
    take: FEED_PAGE_SIZE + 1,
    ...(cursor ? { cursor: { id: cursor }, skip: 1 } : {}),
    select: {
      id: true,
      content: true,
      visibility: true,
      layout: true,
      postType: true,
      publishedAt: true,
      createdAt: true,
      commentsEnabled: true,

      question: {
        select: {
          category: true,
          status: true,
        },
      },

      // Select only the viewer's own participation and submission.
      // Other learners' answer content is never loaded into the feed.
      challenge: {
        select: {
          id: true,
          opensAt: true,
          closesAt: true,
          maxScore: true,
          status: true,
          _count: {
            select: {
              participants: true,
            },
          },
          participants: viewer.canParticipate
            ? {
                where: { userId: viewer.id },
                select: { id: true },
                take: 1,
              }
            : false,
          submissions: viewer.canParticipate
            ? {
                where: { userId: viewer.id },
                select: {
                  answer: true,
                  status: true,
                  score: true,
                  feedback: true,
                  submittedAt: true,
                },
                take: 1,
              }
            : false,
        },
      },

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
        orderBy: { position: "asc" },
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
            where: { status: "VISIBLE" },
          },
          shares: true,
        },
      },
      reactions: viewer.canParticipate
        ? {
            where: { userId: viewer.id },
            select: { type: true },
            take: 1,
          }
        : false,

      bookmarks: viewer.canParticipate
        ? {
            where: { userId: viewer.id },
            select: { id: true },
            take: 1,
          }
        : false,
    },
  });

  const hasMore = posts.length > FEED_PAGE_SIZE;
  const page = hasMore ? posts.slice(0, FEED_PAGE_SIZE) : posts;
  const nextCursor = hasMore
    ? page[page.length - 1]?.id ?? null
    : null;

  return {
    posts: page.map((post) => ({
      id: post.id,
      content: post.content,
      visibility: post.visibility,
      layout: post.layout,
      postType: post.postType,
      shareCount: post._count.shares,
      publishedAt: post.publishedAt,
      createdAt: post.createdAt,
      commentsEnabled: post.commentsEnabled,

      question: post.question
        ? {
            category: post.question.category,
            status: post.question.status,
          }
        : null,

      challenge: post.challenge
        ? {
            id: post.challenge.id,
            opensAt: post.challenge.opensAt,
            closesAt: post.challenge.closesAt,
            maxScore: post.challenge.maxScore,
            status: post.challenge.status,
            participantCount: post.challenge._count.participants,
            viewerJoined: (post.challenge.participants?.length ?? 0) > 0,
            viewerSubmission: post.challenge.submissions?.[0]
              ? {
                  answer: post.challenge.submissions[0].answer,
                  status: post.challenge.submissions[0].status,
                  score: post.challenge.submissions[0].score,
                  feedback: post.challenge.submissions[0].feedback,
                  submittedAt: post.challenge.submissions[0].submittedAt,
                }
              : null,
          }
        : null,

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
      viewerReaction: post.reactions?.[0]?.type ?? null,
      isBookmarked: (post.bookmarks?.length ?? 0) > 0,
    })),
    hasMore,
    nextCursor,
  };
}

export async function getSocialFeedPostsPage(
  viewer: SocialFeedViewer,
  cursor?: string | null,
) {
  return queryFeedPage(viewer, cursor);
}

export type SocialFeedPost = Awaited<
  ReturnType<typeof queryFeedPage>
>["posts"][number];

export async function getSocialFeedPosts() {
  const viewer = await getSocialFeedViewer();
  const page = await queryFeedPage(viewer);

  return {
    viewer,
    ...page,
  };
}
