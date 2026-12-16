
import { beforeEach, describe, expect, it, vi } from "vitest";

const { prismaMock, feedMock, accessMock } = vi.hoisted(() => ({
  prismaMock: {
    socialPost: {
      findMany: vi.fn(),
    },
  },
  feedMock: {
    getSocialFeedViewer: vi.fn(),
  },
  accessMock: {
    visibleSocialPostWhere: vi.fn(),
    publicSocialPostWhere: {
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
    },
  },
}));

vi.mock("@/lib/prisma", () => ({
  default: prismaMock,
}));

vi.mock("@/lib/social/feed", () => ({
  getSocialFeedViewer: feedMock.getSocialFeedViewer,
}));

vi.mock("@/lib/social/access", () => ({
  visibleSocialPostWhere: accessMock.visibleSocialPostWhere,
  publicSocialPostWhere: accessMock.publicSocialPostWhere,
}));

import { GET } from "@/app/api/social/discover/route";

const guestViewer = {
  id: "",
  isAuthenticated: false,
  hasActiveSocialProfile: false,
  canParticipate: false,
  participationMessage: null,
};

const activeViewer = {
  id: "viewer-123",
  isAuthenticated: true,
  hasActiveSocialProfile: true,
  canParticipate: true,
  participationMessage: null,
};

const visiblePredicate = {
  status: "PUBLISHED",
  viewerVisibility: "viewer-123",
};

function makeRequest(params = "") {
  return new Request(
    `http://localhost/api/social/discover${params ? `?${params}` : ""}`,
  );
}

function makePost({
  id = "post-123",
  isPrivate = false,
  acceptedFollower = false,
  authorId = "author-123",
  answerCount = 0,
  questionStatus = "OPEN",
  acceptedAnswerId = null,
  category = "MATHEMATICS",
  reactionCount = 5,
  commentCount = 3,
} = {}) {
  return {
    id,
    content: "A mathematics learning discussion",
    postType: "QUESTION",
    publishedAt: new Date("2026-12-01T10:00:00.000Z"),
    createdAt: new Date("2026-12-01T09:00:00.000Z"),
    author: {
      id: authorId,
      name: "Original Author",
      imageUrl: "https://example.com/author.jpg",
      socialProfile: {
        username: "math_author",
        displayName: "Math Author",
        isPrivate,
      },
      socialFollowsReceived: acceptedFollower
        ? [{ id: "follow-123" }]
        : [],
    },
    question: {
      category,
      status: questionStatus,
      acceptedAnswerId,
      _count: {
        answers: answerCount,
      },
    },
    _count: {
      reactions: reactionCount,
      comments: commentCount,
    },
  };
}

describe("Social discovery API", () => {
  beforeEach(() => {
    vi.clearAllMocks();

    feedMock.getSocialFeedViewer.mockResolvedValue(guestViewer);

    accessMock.visibleSocialPostWhere.mockReturnValue(
      visiblePredicate,
    );

    prismaMock.socialPost.findMany.mockResolvedValue([]);
  });

  it("uses public-only visibility for guests", async () => {
    const response = await GET(makeRequest());

    expect(response.status).toBe(200);

    const query = prismaMock.socialPost.findMany.mock.calls[0][0];

    expect(query.where.AND[0]).toEqual(
      accessMock.publicSocialPostWhere,
    );
  });

  it("uses the existing viewer visibility predicate for eligible participants", async () => {
    feedMock.getSocialFeedViewer.mockResolvedValue(activeViewer);

    await GET(makeRequest());

    expect(accessMock.visibleSocialPostWhere).toHaveBeenCalledWith(
      activeViewer.id,
    );

    const query = prismaMock.socialPost.findMany.mock.calls[0][0];

    expect(query.where.AND[0]).toEqual(visiblePredicate);
  });

  it("returns recent posts in chronological order with a bounded page", async () => {
    await GET(makeRequest("filter=recent"));

    const query = prismaMock.socialPost.findMany.mock.calls[0][0];

    expect(query.orderBy).toEqual([
      { publishedAt: "desc" },
      { createdAt: "desc" },
      { id: "desc" },
    ]);

    expect(query.take).toBe(21);
  });

  it("ranks popular posts by reaction count before publication date", async () => {
    await GET(makeRequest("filter=popular"));

    const query = prismaMock.socialPost.findMany.mock.calls[0][0];

    expect(query.orderBy).toEqual([
      { reactions: { _count: "desc" } },
      { publishedAt: "desc" },
      { createdAt: "desc" },
      { id: "desc" },
    ]);
  });

  it("filters unanswered questions to open questions without accepted or visible answers", async () => {
    await GET(makeRequest("filter=unanswered"));

    const query = prismaMock.socialPost.findMany.mock.calls[0][0];

    expect(query.where.AND).toContainEqual({
      postType: "QUESTION",
    });

    expect(query.where.AND).toContainEqual({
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
  });

  it("filters questions by their existing category", async () => {
    await GET(
      makeRequest("filter=questions&category=MATHEMATICS"),
    );

    const query = prismaMock.socialPost.findMany.mock.calls[0][0];

    expect(query.where.AND).toContainEqual({
      postType: "QUESTION",
    });

    expect(query.where.AND).toContainEqual({
      question: {
        is: {
          category: "MATHEMATICS",
        },
      },
    });
  });

  it("rejects an invalid discovery filter", async () => {
    const response = await GET(makeRequest("filter=trending"));

    expect(response.status).toBe(400);
    expect(prismaMock.socialPost.findMany).not.toHaveBeenCalled();
  });

  it("rejects an invalid question category", async () => {
    const response = await GET(
      makeRequest("category=MEDICINE"),
    );

    expect(response.status).toBe(400);
    expect(prismaMock.socialPost.findMany).not.toHaveBeenCalled();
  });

  it("rejects invalid popular page values", async () => {
    const response = await GET(
      makeRequest("filter=popular&page=-1"),
    );

    expect(response.status).toBe(400);
    expect(prismaMock.socialPost.findMany).not.toHaveBeenCalled();
  });

  it("shows private-flagged profile authors to non-followers", async () => {
    prismaMock.socialPost.findMany.mockResolvedValue([
      makePost({ isPrivate: true }),
    ]);

    const response = await GET(makeRequest());
    const body = await response.json();

    expect(body.posts[0].author).toEqual({
      name: "Original Author",
      imageUrl: "https://example.com/author.jpg",
      username: "math_author",
      displayName: "Math Author",
    });
  });

  it("shows private-profile identity to accepted followers", async () => {
    feedMock.getSocialFeedViewer.mockResolvedValue(activeViewer);

    prismaMock.socialPost.findMany.mockResolvedValue([
      makePost({
        isPrivate: true,
        acceptedFollower: true,
      }),
    ]);

    const response = await GET(makeRequest());
    const body = await response.json();

    expect(body.posts[0].author).toEqual({
      name: "Original Author",
      imageUrl: "https://example.com/author.jpg",
      username: "math_author",
      displayName: "Math Author",
    });
  });

  it("returns answer and engagement counts without exposing answer content", async () => {
    prismaMock.socialPost.findMany.mockResolvedValue([
      makePost({
        answerCount: 2,
        reactionCount: 8,
        commentCount: 4,
      }),
    ]);

    const response = await GET(makeRequest());
    const body = await response.json();

    expect(body.posts[0].question.answerCount).toBe(2);
    expect(body.posts[0].reactionCount).toBe(8);
    expect(body.posts[0].commentCount).toBe(4);
    expect(body.posts[0]).not.toHaveProperty("answers");
  });

  it("returns chronological cursor pagination metadata", async () => {
    const posts = Array.from({ length: 21 }, (_, index) =>
      makePost({ id: `post-${index}` }),
    );

    prismaMock.socialPost.findMany.mockResolvedValue(posts);

    const response = await GET(makeRequest("filter=recent"));
    const body = await response.json();

    expect(body.posts).toHaveLength(20);
    expect(body.hasMore).toBe(true);
    expect(body.nextCursor).toBe("post-19");
    expect(body.nextPage).toBeNull();
  });

  it("returns page pagination metadata for popular discussions", async () => {
    const posts = Array.from({ length: 21 }, (_, index) =>
      makePost({ id: `popular-${index}` }),
    );

    prismaMock.socialPost.findMany.mockResolvedValue(posts);

    const response = await GET(
      makeRequest("filter=popular&page=2"),
    );

    const body = await response.json();
    const query = prismaMock.socialPost.findMany.mock.calls[0][0];

    expect(query.skip).toBe(40);
    expect(body.posts).toHaveLength(20);
    expect(body.hasMore).toBe(true);
    expect(body.nextPage).toBe(3);
    expect(body.nextCursor).toBeNull();
  });

  it("does not expose cacheable discovery responses", async () => {
    const response = await GET(makeRequest());

    expect(response.headers.get("cache-control")).toBe(
      "private, no-store",
    );
  });
});
