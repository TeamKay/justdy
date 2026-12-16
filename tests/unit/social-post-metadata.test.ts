
import { beforeEach, describe, expect, it, vi } from "vitest";

const { prismaMock, accessMock } = vi.hoisted(() => ({
  prismaMock: {
    socialPost: {
      findFirst: vi.fn(),
    },
  },
  accessMock: {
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

vi.mock("@/lib/social/access", () => ({
  publicSocialPostWhere: accessMock.publicSocialPostWhere,
}));

vi.mock("@/lib/social/rich-text", () => ({
  getSocialPostText: vi.fn((content: string) => content),
}));

import { getPublicSocialPostMetadata } from "@/lib/social/post-metadata";

describe("public social post metadata", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("does not query the database for an empty post ID", async () => {
    const result = await getPublicSocialPostMetadata(" ");

    expect(result).toBeNull();
    expect(prismaMock.socialPost.findFirst).not.toHaveBeenCalled();
  });

  it("applies the shared public visibility predicate", async () => {
    prismaMock.socialPost.findFirst.mockResolvedValue(null);

    await getPublicSocialPostMetadata("private-post-123");

    expect(prismaMock.socialPost.findFirst).toHaveBeenCalledWith(
      expect.objectContaining({
        where: {
          AND: [
            accessMock.publicSocialPostWhere,
            { id: "private-post-123" },
          ],
        },
      }),
    );
  });

  it("returns no metadata when a post is not publicly accessible", async () => {
    prismaMock.socialPost.findFirst.mockResolvedValue(null);

    const result =
      await getPublicSocialPostMetadata("inaccessible-post-123");

    expect(result).toBeNull();
  });

  it("returns metadata for an eligible public post", async () => {
    prismaMock.socialPost.findFirst.mockResolvedValue({
      id: "public-post-123",
      content: "A useful mathematics learning discussion.",
      author: {
        name: "Original Author",
        socialProfile: {
          displayName: "Math Educator",
          isPrivate: false,
        },
      },
      media: [
        {
          media: {
            id: "media-123",
            storageKey: "social-posts/public-image.jpg",
            mimeType: "image/jpeg",
          },
        },
      ],
    });

    const result =
      await getPublicSocialPostMetadata("public-post-123");

    expect(result).toEqual({
      id: "public-post-123",
      authorName: "Math Educator",
      title: "Math Educator on Justdy",
      description: "A useful mathematics learning discussion.",
      image: {
        id: "media-123",
        storageKey: "social-posts/public-image.jpg",
        mimeType: "image/jpeg",
      },
    });
  });

  it("shows author identity in metadata for a public post from a private-flagged profile", async () => {
    prismaMock.socialPost.findFirst.mockResolvedValue({
      id: "private-profile-public-post",
      content: "A public mathematics learning discussion.",
      author: {
        name: "Real Author Name",
        socialProfile: {
          displayName: "Real Display Name",
          isPrivate: true,
        },
      },
      media: [
        {
          media: {
            id: "media-456",
            storageKey: "social-posts/private-profile-public-image.jpg",
            mimeType: "image/jpeg",
          },
        },
      ],
    });

    const result = await getPublicSocialPostMetadata(
      "private-profile-public-post",
    );

    expect(result).toEqual({
      id: "private-profile-public-post",
      authorName: "Real Display Name",
      title: "Real Display Name on Justdy",
      description: "A public mathematics learning discussion.",
      image: {
        id: "media-456",
        storageKey: "social-posts/private-profile-public-image.jpg",
        mimeType: "image/jpeg",
      },
    });

    expect(result?.authorName).toBe("Real Display Name");
    expect(result?.title).toBe("Real Display Name on Justdy");
  });

  it("uses the real author name in the fallback description when a post has no text", async () => {
    prismaMock.socialPost.findFirst.mockResolvedValue({
      id: "private-empty-post",
      content: "",
      author: {
        name: "Real Author Name",
        socialProfile: {
          displayName: "Real Display Name",
          isPrivate: true,
        },
      },
      media: [],
    });

    const result =
      await getPublicSocialPostMetadata("private-empty-post");

    expect(result?.authorName).toBe("Real Display Name");
    expect(result?.title).toBe("Real Display Name on Justdy");
    expect(result?.description).toBe(
      "See what Real Display Name shared with the Justdy learning community.",
    );
  });
});
