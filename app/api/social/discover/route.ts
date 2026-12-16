import { NextResponse } from "next/server";

import prisma from "@/lib/prisma";
import {
  publicSocialPostWhere,
  visibleSocialPostWhere,
} from "@/lib/social/access";
import { getSocialFeedViewer } from "@/lib/social/feed";
import { socialQuestionCategories } from "@/lib/social/validation";

export const dynamic = "force-dynamic";
export const revalidate = 0;

const PAGE_SIZE = 20;
const MAX_POPULAR_PAGE = 50;

const DISCOVERY_FILTERS = [
  "recent",
  "popular",
  "unanswered",
  "questions",
] as const;

type DiscoveryFilter = (typeof DISCOVERY_FILTERS)[number];

function isDiscoveryFilter(value: string): value is DiscoveryFilter {
  return DISCOVERY_FILTERS.includes(value as DiscoveryFilter);
}

function jsonError(message: string, status: number) {
  return NextResponse.json(
    { error: message },
    {
      status,
      headers: { "Cache-Control": "private, no-store" },
    },
  );
}

export async function GET(request: Request) {
  try {
    const { searchParams } = new URL(request.url);

    const rawFilter = searchParams.get("filter") ?? "recent";
    const category = searchParams.get("category");
    const cursor = searchParams.get("cursor");
    const rawPage = searchParams.get("page") ?? "0";

    if (!isDiscoveryFilter(rawFilter)) {
      return jsonError("Invalid discovery filter.", 400);
    }

    const filter = rawFilter;

    if (
      category &&
      !socialQuestionCategories.includes(
        category as (typeof socialQuestionCategories)[number],
      )
    ) {
      return jsonError("Invalid question category.", 400);
    }

    if (cursor && (cursor.length > 128 || filter === "popular")) {
      return jsonError("Invalid discovery cursor.", 400);
    }

    const page = Number(rawPage);

    if (
      !Number.isInteger(page) ||
      page < 0 ||
      page > MAX_POPULAR_PAGE
    ) {
      return jsonError("Invalid discovery page.", 400);
    }

    const viewer = await getSocialFeedViewer();

    const accessWhere = viewer.canParticipate
      ? visibleSocialPostWhere(viewer.id)
      : publicSocialPostWhere;

    const conditions = [accessWhere];

    if (
      filter === "questions" ||
      filter === "unanswered" ||
      category
    ) {
      conditions.push({ postType: "QUESTION" });
    }

    if (filter === "unanswered") {
      conditions.push({
        question: {
          is: {
            status: "OPEN",
            acceptedAnswerId: null,
            answers: {
              none: {
                status: "VISIBLE",
              },
            },
          },
        },
      });
    }

    if (category) {
      conditions.push({
        question: {
          is: {
            category,
          },
        },
      });
    }

    const where = {
      AND: conditions,
    };

    const orderBy =
      filter === "popular"
        ? [
            { reactions: { _count: "desc" as const } },
            { publishedAt: "desc" as const },
            { createdAt: "desc" as const },
            { id: "desc" as const },
          ]
        : [
            { publishedAt: "desc" as const },
            { createdAt: "desc" as const },
            { id: "desc" as const },
          ];

    const posts = await prisma.socialPost.findMany({
      where,
      orderBy,
      take: PAGE_SIZE + 1,
      ...(filter === "popular"
        ? { skip: page * PAGE_SIZE }
        : cursor
          ? { cursor: { id: cursor }, skip: 1 }
          : {}),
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

        question: {
          select: {
            category: true,
            status: true,
            acceptedAnswerId: true,
            _count: {
              select: {
                answers: {
                  where: { status: "VISIBLE" },
                },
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
          },
        },
      },
    });

    const hasMore = posts.length > PAGE_SIZE;
    const pagePosts = hasMore
      ? posts.slice(0, PAGE_SIZE)
      : posts;

    const nextCursor =
      filter !== "popular" && hasMore
        ? pagePosts[pagePosts.length - 1]?.id ?? null
        : null;

    const nextPage =
      filter === "popular" && hasMore
        ? page + 1
        : null;

    const results = pagePosts.map((post) => ({
      id: post.id,
      content: post.content,
      postType: post.postType,
      publishedAt: post.publishedAt,
      createdAt: post.createdAt,

      author: {
        name: post.author.name,
        imageUrl: post.author.imageUrl,
        username: post.author.socialProfile?.username ?? null,
        displayName: post.author.socialProfile?.displayName ?? null,
      },

      question: post.question
        ? {
            category: post.question.category,
            status: post.question.status,
            answerCount: post.question._count.answers,
            isResolved: Boolean(post.question.acceptedAnswerId),
          }
        : null,

      reactionCount: post._count.reactions,
      commentCount: post._count.comments,
    }));

    return NextResponse.json(
      {
        posts: results,
        filter,
        category: category ?? null,
        hasMore,
        nextCursor,
        nextPage,
      },
      {
        headers: {
          "Cache-Control": "private, no-store",
        },
      },
    );
  } catch (error) {
    console.error("GET /api/social/discover error:", error);

    return jsonError(
      "Unable to discover community discussions.",
      500,
    );
  }
}
