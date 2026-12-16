import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  getSession: vi.fn(),
  getActiveSocialViewer: vi.fn(),
  visibleSocialPostWhere: vi.fn(),
  findMany: vi.fn(),
}));

vi.mock("next/headers", () => ({
  headers: vi.fn(async () => new Headers()),
}));

vi.mock("@/lib/auth", () => ({
  auth: {
    api: {
      getSession: mocks.getSession,
    },
  },
}));

vi.mock("@/lib/prisma", () => ({
  default: {
    socialPost: {
      findMany: mocks.findMany,
    },
  },
}));

vi.mock("@/lib/social/access", () => ({
  getActiveSocialViewer: mocks.getActiveSocialViewer,
  visibleSocialPostWhere: mocks.visibleSocialPostWhere,
}));

import { searchSocialPosts } from "@/app/actions/social-search";

const viewer = { id: "viewer-1" };
const visibilityWhere = {
  status: "PUBLISHED",
  marker: "viewer-visible-post-policy",
};

function makePost(overrides: {
  authorId?: string;
  isPrivate?: boolean;
  postType?: "GENERAL" | "CHALLENGE";
} = {}) {
  const authorId = overrides.authorId ?? "author-1";
  const isPrivate = overrides.isPrivate ?? true;

  return {
    id: "post-1",
    content: "A public learning discussion",
    postType: overrides.postType ?? "GENERAL",
    publishedAt: new Date("2026-12-01T12:00:00.000Z"),
    createdAt: new Date("2026-12-01T11:00:00.000Z"),
    author: {
      id: authorId,
      name: "Author Name",
      imageUrl: "https://example.com/avatar.png",
      socialProfile: {
        username: "author_handle",
        displayName: "Author Display",
        isPrivate,
      },
    },
    challenge: null,
  };
}

function prepareAuthenticatedViewer() {
  mocks.getSession.mockResolvedValue({ user: { id: viewer.id } });
  mocks.getActiveSocialViewer.mockResolvedValue(viewer);
  mocks.visibleSocialPostWhere.mockReturnValue(visibilityWhere);
}

describe("searchSocialPosts", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    prepareAuthenticatedViewer();
    mocks.findMany.mockResolvedValue([]);
  });

  it("requires authentication", async () => {
    mocks.getSession.mockResolvedValue(null);

    const result = await searchSocialPosts("algebra");

    expect(result).toMatchObject({ success: false, posts: [] });
    expect(mocks.findMany).not.toHaveBeenCalled();
  });

  it("requires an active social profile", async () => {
    mocks.getActiveSocialViewer.mockResolvedValue(null);

    const result = await searchSocialPosts("algebra");

    expect(result).toMatchObject({ success: false, posts: [] });
    expect(mocks.findMany).not.toHaveBeenCalled();
  });

  it("returns no results for invalid query lengths", async () => {
    expect(await searchSocialPosts("a")).toMatchObject({
      success: true,
      posts: [],
    });
    expect(await searchSocialPosts("x".repeat(101))).toMatchObject({
      success: true,
      posts: [],
    });
    expect(mocks.findMany).not.toHaveBeenCalled();
  });

  it("uses the viewer's post-visibility policy and bounds the search", async () => {
    mocks.findMany.mockResolvedValue([makePost({ isPrivate: false })]);

    await searchSocialPosts("  algebra   geometry  ");

    expect(mocks.visibleSocialPostWhere).toHaveBeenCalledWith(viewer.id);
    const args = mocks.findMany.mock.calls[0][0];
    expect(args.where.AND[0]).toBe(visibilityWhere);
    expect(args.where.AND).toEqual(
      expect.arrayContaining([
        { content: { contains: "algebra", mode: "insensitive" } },
        { content: { contains: "geometry", mode: "insensitive" } },
      ]),
    );
    expect(args.take).toBe(20);
    expect(args.orderBy).toEqual([
      { publishedAt: "desc" },
      { createdAt: "desc" },
    ]);
  });

  it("returns a private-profile author's identity to a non-follower", async () => {
    mocks.findMany.mockResolvedValue([makePost({ isPrivate: true })]);

    const result = await searchSocialPosts("learning");

    expect(result.success).toBe(true);
    if (!result.success) throw new Error("Expected search to succeed");
    expect(result.posts).toHaveLength(1);
    expect(result.posts[0]!.content).toBe("A public learning discussion");
    expect(result.posts[0]!.author).toEqual({
      id: "author-1",
      name: "Author Name",
      imageUrl: "https://example.com/avatar.png",
      username: "author_handle",
      displayName: "Author Display",
    });
  });

  it("returns a private-profile author's identity to an accepted follower", async () => {
    mocks.findMany.mockResolvedValue([makePost({ isPrivate: true })]);

    const result = await searchSocialPosts("learning");

    expect(result.success).toBe(true);
    if (!result.success) throw new Error("Expected search to succeed");
    expect(result.posts[0]!.author).toEqual({
      id: "author-1",
      name: "Author Name",
      imageUrl: "https://example.com/avatar.png",
      username: "author_handle",
      displayName: "Author Display",
    });
  });

  it("shows a public author's identity", async () => {
    mocks.findMany.mockResolvedValue([makePost({ isPrivate: false })]);

    const result = await searchSocialPosts("learning");

    expect(result.success).toBe(true);
    if (!result.success) throw new Error("Expected search to succeed");
    expect(result.posts[0]!.author.name).toBe("Author Name");
    expect(result.posts[0]!.author.username).toBe("author_handle");
  });

  it("shows the viewer their own private-profile identity", async () => {
    mocks.findMany.mockResolvedValue([
      makePost({ authorId: viewer.id, isPrivate: true }),
    ]);

    const result = await searchSocialPosts("learning");

    expect(result.success).toBe(true);
    if (!result.success) throw new Error("Expected search to succeed");
    expect(result.posts[0]!.author.name).toBe("Author Name");
    expect(result.posts[0]!.author.username).toBe("author_handle");
  });
});
