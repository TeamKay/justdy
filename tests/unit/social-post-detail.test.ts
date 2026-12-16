import { beforeEach, describe, expect, it, vi } from "vitest";

const { prismaMock, viewerMock, accessMock } = vi.hoisted(() => ({
  prismaMock: {
    socialPost: {
      findFirst: vi.fn(),
    },
  },
  viewerMock: {
    getSocialFeedViewer: vi.fn(),
  },
  accessMock: {
    publicSocialPostWhere: { visibility: "PUBLIC" },
    visibleSocialPostWhere: vi.fn((viewerId: string) => ({
      viewerId,
    })),
  },
}));

vi.mock("@/lib/prisma", () => ({
  default: prismaMock,
}));

vi.mock("@/lib/social/feed", () => ({
  getSocialFeedViewer: viewerMock.getSocialFeedViewer,
}));

vi.mock("@/lib/social/access", () => ({
  publicSocialPostWhere: accessMock.publicSocialPostWhere,
  visibleSocialPostWhere: accessMock.visibleSocialPostWhere,
}));

import { getSocialPostById } from "@/lib/social/post-detail";

const postDate = new Date("2026-12-01T10:00:00.000Z");

function makePost({
  authorId = "author-1",
  isPrivate = true,
  acceptedFollower = false,
} = {}) {
  return {
    id: "post-123",
    content: "A public learning discussion",
    visibility: "PUBLIC",
    layout: "STANDARD",
    postType: "TEXT",
    publishedAt: postDate,
    createdAt: postDate,
    commentsEnabled: true,
    author: {
      id: authorId,
      name: "Original Author",
      imageUrl: "https://example.com/author.jpg",
      socialProfile: {
        username: "original_author",
        displayName: "Original Author",
        isPrivate,
      },
      socialFollowsReceived: acceptedFollower ? [{ id: "follow-1" }] : [],
    },
    media: [
      {
        id: "post-media-1",
        position: 0,
        media: {
          id: "media-1",
          fileName: "lesson.jpg",
          mimeType: "image/jpeg",
          type: "IMAGE",
        },
      },
    ],
    _count: {
      reactions: 5,
      comments: 3,
    },
    reactions: [{ type: "LIKE" }],
    bookmarks: [{ id: "bookmark-1" }],
  };
}

describe("social post detail reader", () => {
  beforeEach(() => {
    vi.clearAllMocks();

    viewerMock.getSocialFeedViewer.mockResolvedValue({
      id: "viewer-1",
      canParticipate: true,
    });

    prismaMock.socialPost.findFirst.mockResolvedValue(makePost());
  });

  it("shows a private-flagged profile author's identity to a non-follower", async () => {
    const result = await getSocialPostById("post-123");

    expect(result.post?.content).toBe("A public learning discussion");
    expect(result.post?.author).toEqual({
      id: "author-1",
      name: "Original Author",
      imageUrl: "https://example.com/author.jpg",
      username: "original_author",
      displayName: "Original Author",
    });
  });

  it("shows the real author identity to an accepted follower", async () => {
    prismaMock.socialPost.findFirst.mockResolvedValue(
      makePost({ acceptedFollower: true }),
    );

    const result = await getSocialPostById("post-123");

    expect(result.post?.author).toEqual({
      id: "author-1",
      name: "Original Author",
      imageUrl: "https://example.com/author.jpg",
      username: "original_author",
      displayName: "Original Author",
    });
  });

  it("shows the real author identity to the post owner", async () => {
    viewerMock.getSocialFeedViewer.mockResolvedValue({
      id: "author-1",
      canParticipate: true,
    });

    const result = await getSocialPostById("post-123");

    expect(result.post?.author).toEqual({
      id: "author-1",
      name: "Original Author",
      imageUrl: "https://example.com/author.jpg",
      username: "original_author",
      displayName: "Original Author",
    });
  });

  it("uses public-only visibility for guests", async () => {
    viewerMock.getSocialFeedViewer.mockResolvedValue({
      id: "",
      canParticipate: false,
    });
    prismaMock.socialPost.findFirst.mockResolvedValue(null);

    const result = await getSocialPostById("post-123");

    expect(result.post).toBeNull();
    expect(prismaMock.socialPost.findFirst).toHaveBeenCalledWith(
      expect.objectContaining({
        where: {
          id: "post-123",
          AND: [accessMock.publicSocialPostWhere],
        },
      }),
    );
  });

  it("preserves media, counts, reactions and bookmark state", async () => {
    const result = await getSocialPostById("post-123");

    expect(result.post?.media).toEqual([
      {
        id: "media-1",
        url: "/api/storage/media/media-1",
        fileName: "lesson.jpg",
        mimeType: "image/jpeg",
        type: "IMAGE",
        position: 0,
      },
    ]);
    expect(result.post?.reactionCount).toBe(5);
    expect(result.post?.commentCount).toBe(3);
    expect(result.post?.viewerReaction).toBe("LIKE");
    expect(result.post?.isBookmarked).toBe(true);
  });

  it("returns null when the post cannot be accessed", async () => {
    prismaMock.socialPost.findFirst.mockResolvedValue(null);

    const result = await getSocialPostById("missing-post");

    expect(result.post).toBeNull();
  });
});
