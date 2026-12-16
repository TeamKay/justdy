import { beforeEach, describe, expect, it, vi } from "vitest";

const { prismaMock } = vi.hoisted(() => ({
  prismaMock: {
    socialPost: {
      findMany: vi.fn(),
    },
  },
}));

vi.mock("@/lib/prisma", () => ({ default: prismaMock }));
vi.mock("next/headers", () => ({ headers: vi.fn() }));
vi.mock("@/lib/auth", () => ({ auth: { api: { getSession: vi.fn() } } }));
vi.mock("@/lib/social/authorization-policy", () => ({
  evaluateSocialParticipationEligibility: vi.fn(() => ({ allowed: true })),
  getSocialParticipationError: vi.fn(() => null),
}));
vi.mock("@/lib/social/access", () => ({
  publicSocialPostWhere: { status: "PUBLISHED", visibility: "PUBLIC" },
  visibleSocialPostWhere: vi.fn((viewerId: string) => ({ status: "PUBLISHED", viewerId })),
}));

import { getSocialFeedPostsPage, type SocialFeedViewer } from "@/lib/social/feed";

const privateAuthor = {
  id: "author-1",
  name: "Private Author",
  imageUrl: "https://example.com/avatar.png",
  socialProfile: {
    username: "privateauthor",
    displayName: "Private Display",
    isPrivate: true,
  },
};

function viewer(overrides: Partial<SocialFeedViewer> = {}): SocialFeedViewer {
  return {
    id: "viewer-1",
    name: "Viewer",
    imageUrl: null,
    username: "viewer",
    isAuthenticated: true,
    hasActiveSocialProfile: true,
    canParticipate: true,
    participationMessage: null,
    ...overrides,
  };
}

function postForAuthor(author: typeof privateAuthor) {
  return {
    id: "post-1",
    content: "A public learning question",
    visibility: "PUBLIC",
    layout: "DEFAULT",
    postType: "QUESTION",
    publishedAt: new Date("2026-01-01T00:00:00.000Z"),
    createdAt: new Date("2026-01-01T00:00:00.000Z"),
    commentsEnabled: true,
    question: null,
    author: { ...author, socialFollowsReceived: [] },
    media: [],
    _count: { reactions: 2, comments: 1, shares: 0 },
    reactions: [],
    bookmarks: [],
  };
}

async function loadAuthor(
  author = privateAuthor,
  currentViewer = viewer(),
) {
  prismaMock.socialPost.findMany.mockResolvedValue([postForAuthor(author)]);
  const result = await getSocialFeedPostsPage(currentViewer);
  return result.posts[0];
}

describe("social feed profile visibility", () => {
  beforeEach(() => vi.clearAllMocks());

  it("shows a private-profile author's identity to guests while keeping the public post visible", async () => {
    const result = await loadAuthor(
      privateAuthor,
      viewer({ id: "", canParticipate: false, isAuthenticated: false }),
    );

    expect(result.content).toBe("A public learning question");
    expect(result.visibility).toBe("PUBLIC");
    expect(result.author).toEqual({
      id: "author-1",
      name: "Private Author",
      imageUrl: "https://example.com/avatar.png",
      username: "privateauthor",
      displayName: "Private Display",
    });
  });

  it("shows a private-profile author's identity to a non-follower", async () => {
    const result = await loadAuthor(privateAuthor);
    expect(result.author).toEqual({
      id: "author-1",
      name: "Private Author",
      imageUrl: "https://example.com/avatar.png",
      username: "privateauthor",
      displayName: "Private Display",
    });
  });

  it("shows a private-profile author's identity to the author", async () => {
    const result = await loadAuthor(privateAuthor, viewer({ id: "author-1" }));
    expect(result.author.name).toBe("Private Author");
    expect(result.author.username).toBe("privateauthor");
  });

  it("shows identity details for a public profile as well", async () => {
    const publicAuthor = {
      ...privateAuthor,
      socialProfile: { ...privateAuthor.socialProfile, isPrivate: false },
    };
    const result = await loadAuthor(publicAuthor);
    expect(result.author).toEqual({
      id: "author-1",
      name: "Private Author",
      imageUrl: "https://example.com/avatar.png",
      username: "privateauthor",
      displayName: "Private Display",
    });
  });
});
