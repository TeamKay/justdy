import { beforeEach, describe, expect, it, vi } from "vitest";

const { prismaMock, accessMock, feedMock } = vi.hoisted(() => ({
  prismaMock: { socialPost: { findMany: vi.fn() } },
  accessMock: {
    publicSocialPostWhere: { status: "PUBLISHED", visibility: "PUBLIC" },
    visibleSocialPostWhere: vi.fn((viewerId: string) => ({ status: "PUBLISHED", viewerId })),
  },
  feedMock: { getSocialFeedViewer: vi.fn() },
}));

vi.mock("@/lib/prisma", () => ({ default: prismaMock }));
vi.mock("@/lib/social/access", () => ({
  publicSocialPostWhere: accessMock.publicSocialPostWhere,
  visibleSocialPostWhere: accessMock.visibleSocialPostWhere,
}));
vi.mock("@/lib/social/feed", () => ({ getSocialFeedViewer: feedMock.getSocialFeedViewer }));
vi.mock("@/lib/social/validation", () => ({ socialQuestionCategories: ["MATHEMATICS", "SCIENCE", "ENGLISH"] }));

import { GET } from "@/app/api/social/discover/route";

const guestViewer = {
  id: "", isAuthenticated: false, hasActiveSocialProfile: false,
  canParticipate: false, participationMessage: null,
};
const memberViewer = {
  id: "viewer-123", isAuthenticated: true, hasActiveSocialProfile: true,
  canParticipate: true, participationMessage: null,
};

function makePost(overrides: Record<string, unknown> = {}) {
  return {
    id: "post-123",
    content: "A public learning discussion",
    postType: "TEXT",
    publishedAt: new Date("2026-12-10T10:00:00.000Z"),
    createdAt: new Date("2026-12-10T09:00:00.000Z"),
    author: {
      id: "author-123",
      name: "Private Author",
      imageUrl: "https://example.com/private-author.jpg",
      socialProfile: {
        username: "private_author",
        displayName: "Private Display Name",
        isPrivate: true,
      },
    },
    question: null,
    _count: { reactions: 3, comments: 2 },
    ...overrides,
  };
}

function makeRequest(query = "") {
  return new Request(`http://localhost/api/social/discover${query}`);
}

describe("Social discovery API profile identity", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    feedMock.getSocialFeedViewer.mockResolvedValue(guestViewer);
    prismaMock.socialPost.findMany.mockResolvedValue([]);
  });

  it("uses public post visibility for guests without excluding private-profile authors", async () => {
    const response = await GET(makeRequest());
    expect(response.status).toBe(200);
    expect(prismaMock.socialPost.findMany).toHaveBeenCalledWith(expect.objectContaining({
      where: { AND: [accessMock.publicSocialPostWhere] },
      take: 21,
    }));
    expect(accessMock.visibleSocialPostWhere).not.toHaveBeenCalled();
  });

  it("shows a private-profile author's identity to guests when the post is public", async () => {
    prismaMock.socialPost.findMany.mockResolvedValue([makePost()]);
    const response = await GET(makeRequest());
    const body = await response.json();
    expect(body.posts).toHaveLength(1);
    expect(body.posts[0].content).toBe("A public learning discussion");
    expect(body.posts[0].author).toEqual({
      name: "Private Author",
      imageUrl: "https://example.com/private-author.jpg",
      username: "private_author",
      displayName: "Private Display Name",
    });
  });

  it("shows a private-profile author's identity to a signed-in non-follower", async () => {
    feedMock.getSocialFeedViewer.mockResolvedValue(memberViewer);
    prismaMock.socialPost.findMany.mockResolvedValue([makePost()]);
    const response = await GET(makeRequest());
    const body = await response.json();
    expect(body.posts[0].author).toEqual({
      name: "Private Author",
      imageUrl: "https://example.com/private-author.jpg",
      username: "private_author",
      displayName: "Private Display Name",
    });
  });

  it("shows a private-profile author's identity to the author", async () => {
    feedMock.getSocialFeedViewer.mockResolvedValue({ ...memberViewer, id: "author-123" });
    prismaMock.socialPost.findMany.mockResolvedValue([makePost()]);
    const response = await GET(makeRequest());
    const body = await response.json();
    expect(body.posts[0].author.name).toBe("Private Author");
    expect(body.posts[0].author.username).toBe("private_author");
  });

  it("shows identity details for public profiles", async () => {
    prismaMock.socialPost.findMany.mockResolvedValue([makePost({
      author: {
        ...makePost().author,
        socialProfile: { username: "public_author", displayName: "Public Author", isPrivate: false },
      },
    })]);
    const response = await GET(makeRequest());
    const body = await response.json();
    expect(body.posts[0].author).toEqual({
      name: "Private Author",
      imageUrl: "https://example.com/private-author.jpg",
      username: "public_author",
      displayName: "Public Author",
    });
  });

  it("rejects an invalid discovery filter", async () => {
    const response = await GET(makeRequest("?filter=unknown"));
    const body = await response.json();
    expect(response.status).toBe(400);
    expect(body.error).toBe("Invalid discovery filter.");
    expect(prismaMock.socialPost.findMany).not.toHaveBeenCalled();
  });

  it("preserves category filtering and cursor pagination", async () => {
    feedMock.getSocialFeedViewer.mockResolvedValue(memberViewer);
    const response = await GET(makeRequest("?filter=questions&category=MATHEMATICS&cursor=cursor-123"));
    expect(response.status).toBe(200);
    expect(accessMock.visibleSocialPostWhere).toHaveBeenCalledWith("viewer-123");
    expect(prismaMock.socialPost.findMany).toHaveBeenCalledWith(expect.objectContaining({
      where: { AND: [
        { status: "PUBLISHED", viewerId: "viewer-123" },
        { postType: "QUESTION" },
        { question: { is: { category: "MATHEMATICS" } } },
      ] },
      cursor: { id: "cursor-123" },
      skip: 1,
      take: 21,
    }));
  });
});
