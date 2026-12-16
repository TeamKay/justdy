
import prisma from "@/lib/prisma";
import type { Prisma } from "@/lib/generated/prisma/client";

/**
 * Public posts are accessible to guests and eligible viewers,
 * regardless of the author's profile privacy setting.
 *
 * Profile identity is viewable by everyone for active profiles.
 * Individual post visibility is enforced independently.
 */
export const publicSocialPostWhere: Prisma.SocialPostWhereInput = {
  status: "PUBLISHED",
  visibility: "PUBLIC",
  author: {
    is: {
      status: "Active",
      socialProfile: {
        is: {
          status: "ACTIVE",
        },
      },
    },
  },
};

/**
 * Returns the Prisma conditions for posts a social user may view.
 *
 * - PUBLIC posts: visible to eligible social users.
 * - FOLLOWERS posts: visible to accepted followers.
 * - ONLY_ME posts: visible only to the author.
 *
 * Profile privacy does not restrict profile identity or profile access.
 *
 * The author can always view their own published posts.
 * Inactive profiles and blocked relationships are excluded.
 */
export function visibleSocialPostWhere(
  viewerId: string,
): Prisma.SocialPostWhereInput {
  const acceptedFollower: Prisma.SocialPostWhereInput = {
    author: {
      is: {
        socialFollowsReceived: {
          some: {
            followerId: viewerId,
            status: "ACCEPTED",
          },
        },
      },
    },
  };

  return {
    status: "PUBLISHED",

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
            blockedId: viewerId,
          },
        },

        socialBlocksReceived: {
          none: {
            blockerId: viewerId,
          },
        },
      },
    },

    OR: [
      // The author can always view their own published posts.
      {
        authorId: viewerId,
      },

      // PUBLIC posts are visible regardless of profile privacy.
      {
        visibility: "PUBLIC",
      },

      // FOLLOWERS posts require an accepted follow relationship.
      {
        AND: [
          {
            visibility: "FOLLOWERS",
          },
          acceptedFollower,
        ],
      },
    ],
  };
}

/**
 * Confirms that the viewer has an active Justdy account
 * and an active social profile.
 */
export async function getActiveSocialViewer(userId: string) {
  const user = await prisma.user.findUnique({
    where: { id: userId },
    select: {
      id: true,
      status: true,
      socialProfile: {
        select: {
          id: true,
          username: true,
          status: true,
        },
      },
    },
  });

  if (
    !user ||
    user.status !== "Active" ||
    !user.socialProfile ||
    user.socialProfile.status !== "ACTIVE"
  ) {
    return null;
  }

  return user;
}
