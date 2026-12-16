"use server";

import { headers } from "next/headers";

import { auth } from "@/lib/auth";
import prisma from "@/lib/prisma";
import {
  getActiveSocialViewer,
  visibleSocialPostWhere,
} from "@/lib/social/access";

const MIN_QUERY_LENGTH = 2;
const MAX_QUERY_LENGTH = 100;
const MAX_SEARCH_WORDS = 8;
const MAX_RESULTS = 20;

/**
 * Searches published community posts the current viewer is allowed to see.
 *
 * Search uses all entered keywords independently (case-insensitive), so extra
 * whitespace does not turn a multi-word query into a single phrase search.
 * Profile privacy does not hide active profile identity. Post visibility is
 * enforced separately by visibleSocialPostWhere.
 */
export async function searchSocialPosts(input: unknown) {
  const session = await auth.api.getSession({
    headers: await headers(),
  });

  if (!session?.user?.id) {
    return {
      success: false as const,
      error: "Please sign in to search community posts.",
      posts: [],
    };
  }

  const viewer = await getActiveSocialViewer(session.user.id);

  if (!viewer) {
    return {
      success: false as const,
      error: "An active Justdy social profile is required.",
      posts: [],
    };
  }

  if (typeof input !== "string") {
    return {
      success: false as const,
      error: "Enter a valid search term.",
      posts: [],
    };
  }

  const query = input.trim();

  if (
    query.length < MIN_QUERY_LENGTH ||
    query.length > MAX_QUERY_LENGTH
  ) {
    return {
      success: true as const,
      posts: [],
    };
  }

  // Split on one or more whitespace characters and ignore empty tokens.
  const words = query
    .split(/\s+/)
    .map((word) => word.trim())
    .filter(Boolean)
    .slice(0, MAX_SEARCH_WORDS);

  try {
    const posts = await prisma.socialPost.findMany({
      where: {
        AND: [
          visibleSocialPostWhere(viewer.id),
          ...words.map((word) => ({
            content: {
              contains: word,
              mode: "insensitive" as const,
            },
          })),
          {
            OR: [
              { postType: { not: "CHALLENGE" as const } },
              {
                postType: "CHALLENGE" as const,
                author: {
                  is: {
                    socialProfile: {
                      is: {
                        username: "justdy_official",
                        status: "ACTIVE" as const,
                      },
                    },
                  },
                },
                challenge: {
                  isNot: null,
                },
              },
            ],
          },
        ],
      },
      orderBy: [
        { publishedAt: "desc" },
        { createdAt: "desc" },
      ],
      take: MAX_RESULTS,
      select: {
        id: true,
        content: true,
        postType: true,
        publishedAt: true,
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
        challenge: {
          select: {
            id: true,
            opensAt: true,
            closesAt: true,
            status: true,
            maxScore: true,
          },
        },
      },
    });

    return {
      success: true as const,
      posts: posts.map((post) => {
        const profile = post.author.socialProfile;

        return {
          id: post.id,
          content: post.content,
          postType: post.postType,
          publishedAt: post.publishedAt,
          createdAt: post.createdAt,
          author: {
            id: post.author.id,
            name: post.author.name,
            imageUrl: post.author.imageUrl,
            username: profile?.username ?? null,
            displayName: profile?.displayName ?? null,
          },
          challenge: post.challenge
            ? {
                id: post.challenge.id,
                opensAt: post.challenge.opensAt,
                closesAt: post.challenge.closesAt,
                status: post.challenge.status,
                maxScore: post.challenge.maxScore,
              }
            : null,
        };
      }),
    };
  } catch (error) {
    console.error("searchSocialPosts error:", error);

    return {
      success: false as const,
      error: "Unable to search community posts.",
      posts: [],
    };
  }
}
