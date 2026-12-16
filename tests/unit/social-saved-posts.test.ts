
import { beforeEach, describe, expect, it, vi } from "vitest";

const {
  authMock,
  prismaMock,
  participationMock,
  accessMock,
} = vi.hoisted(() => ({
  authMock: {
    api: { getSession: vi.fn() },
  },
  prismaMock: {
    socialBookmark: { findMany: vi.fn() },
  },
  participationMock: {
    requireSocialParticipation: vi.fn(),
  },
  accessMock: {
    visibleSocialPostWhere: vi.fn(),
  },
}));

vi.mock("@/lib/auth", () => ({ auth: authMock }));
vi.mock("@/lib/prisma", () => ({ default: prismaMock }));
vi.mock("next/headers", () => ({
  headers: vi.fn().mockResolvedValue(new Headers()),
}));
vi.mock("@/lib/social/require-social-participation", () => ({
  requireSocialParticipation:
    participationMock.requireSocialParticipation,
}));
vi.mock("@/lib/social/access", () => ({
  visibleSocialPostWhere: accessMock.visibleSocialPostWhere,
}));

import { getSavedSocialPosts } from "@/lib/social/saved-posts";

const session = {
  user: { id: "current-user-123" },
};

const bookmarkedAt = new Date("2026-12-01T10:00:00.000Z");
const publishedAt = new Date("2026-11-30T09:00:00.000Z");
const createdAt = new Date("2026-11-30T08:00:00.000Z");

function makeBookmark({
  isPrivate = false,
  acceptedFollower = false,
  authorId = "author-123",
} = {}) {
  return {
    createdAt: bookmarkedAt,
    post: {
      id: "post-123",
      content: "A useful learning discussion",
      visibility: "PUBLIC",
      layout: "STANDARD",
      postType: "TEXT",
      publishedAt,
      createdAt,
      commentsEnabled: true,
      author: {
        id: authorId,
        name: "Test Author",
        imageUrl: "https://example.com/author.jpg",
        socialProfile: {
          username: "testauthor",
          displayName: "Test Author",
          isPrivate,
        },
        socialFollowsReceived: acceptedFollower
          ? [{ id: "follow-123" }]
          : [],
      },
      media: [],
      _count: {
        reactions: 3,
        comments: 2,
      },
      reactions: [{ type: "LIKE" }],
    },
  };
}

describe("saved social posts", () => {
  beforeEach(() => {
    vi.clearAllMocks();

    authMock.api.getSession.mockResolvedValue(session);

    participationMock.requireSocialParticipation.mockResolvedValue({
      allowed: true,
      userId: "current-user-123",
    });

    accessMock.visibleSocialPostWhere.mockReturnValue({
      personalizedVisibility: true,
    });

    prismaMock.socialBookmark.findMany.mockResolvedValue([]);
  });

  it("rejects unauthenticated users without querying bookmarks", async () => {
    authMock.api.getSession.mockResolvedValue(null);

    const result = await getSavedSocialPosts();

    expect(result).toEqual({
      authenticated: false,
      eligible: false,
      participationMessage: null,
      posts: [],
    });

    expect(
      participationMock.requireSocialParticipation,
    ).not.toHaveBeenCalled();
    expect(prismaMock.socialBookmark.findMany).not.toHaveBeenCalled();
  });

  it("rejects signed-in users who are not eligible to participate", async () => {
    participationMock.requireSocialParticipation.mockResolvedValue({
      allowed: false,
      error: "Please verify your email address before participating.",
    });

    const result = await getSavedSocialPosts();

    expect(result).toEqual({
      authenticated: true,
      eligible: false,
      participationMessage:
        "Please verify your email address before participating.",
      posts: [],
    });

    expect(prismaMock.socialBookmark.findMany).not.toHaveBeenCalled();
    expect(accessMock.visibleSocialPostWhere).not.toHaveBeenCalled();
  });

  it("retrieves saved posts using the viewer visibility predicate", async () => {
    prismaMock.socialBookmark.findMany.mockResolvedValue([
      makeBookmark(),
    ]);

    const result = await getSavedSocialPosts();

    expect(result.authenticated).toBe(true);
    expect(result.eligible).toBe(true);
    expect(result.posts).toHaveLength(1);

    expect(accessMock.visibleSocialPostWhere).toHaveBeenCalledWith(
      "current-user-123",
    );

    expect(prismaMock.socialBookmark.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: {
          userId: "current-user-123",
          post: { personalizedVisibility: true },
        },
        orderBy: { createdAt: "desc" },
      }),
    );

    expect(result.posts[0]).toMatchObject({
      id: "post-123",
      content: "A useful learning discussion",
      author: {
        id: "author-123",
        name: "Test Author",
        username: "testauthor",
        displayName: "Test Author",
        imageUrl: "https://example.com/author.jpg",
      },
      reactionCount: 3,
      commentCount: 2,
      viewerReaction: "LIKE",
      isBookmarked: true,
    });

    expect(result.posts[0].bookmarkedAt).toEqual(bookmarkedAt);
    expect(result.posts[0].publishedAt).toEqual(publishedAt);
  });

  it("shows a private-flagged profile author to a non-follower", async () => {
    prismaMock.socialBookmark.findMany.mockResolvedValue([
      makeBookmark({ isPrivate: true }),
    ]);

    const result = await getSavedSocialPosts();

    expect(result.posts[0].author).toEqual({
      id: "author-123",
      name: "Test Author",
      imageUrl: "https://example.com/author.jpg",
      username: "testauthor",
      displayName: "Test Author",
    });
  });

  it("shows the real identity to an accepted follower of a private profile", async () => {
    prismaMock.socialBookmark.findMany.mockResolvedValue([
      makeBookmark({
        isPrivate: true,
        acceptedFollower: true,
      }),
    ]);

    const result = await getSavedSocialPosts();

    expect(result.posts[0].author).toEqual({
      id: "author-123",
      name: "Test Author",
      imageUrl: "https://example.com/author.jpg",
      username: "testauthor",
      displayName: "Test Author",
    });
  });

  it("shows the real identity to the author of their own private-profile post", async () => {
    prismaMock.socialBookmark.findMany.mockResolvedValue([
      makeBookmark({
        isPrivate: true,
        authorId: "current-user-123",
      }),
    ]);

    const result = await getSavedSocialPosts();

    expect(result.posts[0].author.id).toBe("current-user-123");
    expect(result.posts[0].author.name).toBe("Test Author");
  });

  it("returns an empty list when an eligible user has no saved posts", async () => {
    const result = await getSavedSocialPosts();

    expect(result).toMatchObject({
      authenticated: true,
      eligible: true,
      participationMessage: null,
      posts: [],
    });

    expect(prismaMock.socialBookmark.findMany).toHaveBeenCalledTimes(1);
  });
});
