import { beforeEach, describe, expect, it, vi } from "vitest";

const { authMock, prismaMock, accessMock } = vi.hoisted(() => ({
  authMock: {
    api: { getSession: vi.fn() },
  },
  prismaMock: {
    socialPost: { findMany: vi.fn() },
  },
  accessMock: {
    getActiveSocialViewer: vi.fn(),
    visibleSocialPostWhere: vi.fn(),
  },
}));

vi.mock("@/lib/auth", () => ({ auth: authMock }));
vi.mock("@/lib/prisma", () => ({ default: prismaMock }));
vi.mock("next/headers", () => ({
  headers: vi.fn().mockResolvedValue(new Headers()),
}));
vi.mock("@/lib/social/access", () => ({
  getActiveSocialViewer: accessMock.getActiveSocialViewer,
  visibleSocialPostWhere: accessMock.visibleSocialPostWhere,
}));

import { GET } from "@/app/api/social/search/route";

const activeViewer = { id: "viewer-123" };

function makeRequest(query = "mathematics") {
  return new Request(
    `http://localhost/api/social/search?q=${encodeURIComponent(query)}`,
  );
}

function makePost({
  authorId = "author-123",
} = {}) {
  return {
    id: "public-post-123",
    content: "A mathematics discussion",
    postType: "GENERAL",
    publishedAt: new Date("2026-12-01T10:00:00.000Z"),
    createdAt: new Date("2026-12-01T09:00:00.000Z"),
    author: {
      id: authorId,
      name: "Original Author",
      imageUrl: "https://example.com/author.jpg",
      socialProfile: {
        username: "math_author",
        displayName: "Math Author",
      },
    },
    challenge: null,
  };
}

describe("Social search API", () => {
  beforeEach(() => {
    vi.clearAllMocks();

    authMock.api.getSession.mockResolvedValue({
      user: { id: "viewer-123" },
    });

    accessMock.getActiveSocialViewer.mockResolvedValue(activeViewer);
    accessMock.visibleSocialPostWhere.mockReturnValue({
      status: "PUBLISHED",
      visibility: "VISIBLE_TO_VIEWER",
    });

    prismaMock.socialPost.findMany.mockResolvedValue([]);
  });

  it("requires authentication", async () => {
    authMock.api.getSession.mockResolvedValue(null);

    const response = await GET(makeRequest());

    expect(response.status).toBe(401);
    expect(prismaMock.socialPost.findMany).not.toHaveBeenCalled();
  });

  it("requires an active social profile", async () => {
    accessMock.getActiveSocialViewer.mockResolvedValue(null);

    const response = await GET(makeRequest());

    expect(response.status).toBe(403);
    expect(prismaMock.socialPost.findMany).not.toHaveBeenCalled();
  });

  it("does not query posts for a search term shorter than two characters", async () => {
    const response = await GET(makeRequest("a"));

    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ posts: [] });
    expect(prismaMock.socialPost.findMany).not.toHaveBeenCalled();
  });

  it("uses the viewer visibility predicate and preserves block exclusions", async () => {
    await GET(makeRequest());

    const query = prismaMock.socialPost.findMany.mock.calls[0][0];

    expect(accessMock.visibleSocialPostWhere).toHaveBeenCalledWith(
      activeViewer.id,
    );

    expect(query.where.AND).toContainEqual({
      status: "PUBLISHED",
      visibility: "VISIBLE_TO_VIEWER",
    });

    expect(query.where.AND).toContainEqual({
      author: {
        is: {
          socialBlocksInitiated: {
            none: { blockedId: activeViewer.id },
          },
          socialBlocksReceived: {
            none: { blockerId: activeViewer.id },
          },
        },
      },
    });
  });

  it("preserves search terms, ordering and the 20-post limit", async () => {
    await GET(makeRequest("algebra geometry"));

    const query = prismaMock.socialPost.findMany.mock.calls[0][0];

    expect(query.where.AND).toContainEqual({
      content: { contains: "algebra", mode: "insensitive" },
    });

    expect(query.where.AND).toContainEqual({
      content: { contains: "geometry", mode: "insensitive" },
    });

    expect(query.orderBy).toEqual([
      { publishedAt: "desc" },
      { createdAt: "desc" },
    ]);

    expect(query.take).toBe(20);
  });

  it("returns the expected author data and private no-cache headers", async () => {
    prismaMock.socialPost.findMany.mockResolvedValue([makePost()]);

    const response = await GET(makeRequest());

    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({
      posts: [
        {
          id: "public-post-123",
          content: "A mathematics discussion",
          postType: "GENERAL",
          publishedAt: "2026-12-01T10:00:00.000Z",
          createdAt: "2026-12-01T09:00:00.000Z",
          author: {
            name: "Original Author",
            imageUrl: "https://example.com/author.jpg",
            username: "math_author",
            displayName: "Math Author",
          },
          challenge: null,
        },
      ],
    });

    expect(response.headers.get("cache-control")).toBe("private, no-store");
  });

  it("shows a private-flagged profile author's identity to a non-follower", async () => {
    // The profile's isPrivate flag does not restrict profile identity visibility.
    prismaMock.socialPost.findMany.mockResolvedValue([
      {
        ...makePost(),
        author: {
          ...makePost().author,
          socialProfile: {
            ...makePost().author.socialProfile,
            isPrivate: true,
          },
        },
      },
    ]);

    const response = await GET(makeRequest());
    const body = await response.json();

    expect(response.status).toBe(200);
    expect(body.posts[0].author).toEqual({
      name: "Original Author",
      imageUrl: "https://example.com/author.jpg",
      username: "math_author",
      displayName: "Math Author",
    });
  });

  it("shows the real identity to the author of their own private-profile post", async () => {
    prismaMock.socialPost.findMany.mockResolvedValue([
      makePost({ authorId: "viewer-123" }),
    ]);

    const response = await GET(makeRequest());
    const body = await response.json();

    expect(response.status).toBe(200);
    expect(body.posts[0].author.name).toBe("Original Author");
    expect(body.posts[0].author.username).toBe("math_author");
  });

  it("keeps official challenge validation in the query", async () => {
    await GET(makeRequest());

    const query = prismaMock.socialPost.findMany.mock.calls[0][0];
    expect(query.where.AND).toContainEqual({
      OR: [
        { postType: { not: "CHALLENGE" } },
        {
          postType: "CHALLENGE",
          author: {
            is: {
              socialProfile: {
                is: {
                  username: "justdy_official",
                  status: "ACTIVE",
                },
              },
            },
          },
          challenge: { isNot: null },
        },
      ],
    });
  });
});
