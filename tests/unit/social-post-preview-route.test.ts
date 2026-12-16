
import { beforeEach, describe, expect, it, vi } from "vitest";

const { prismaMock, accessMock, storageMock } = vi.hoisted(() => ({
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
  storageMock: {
    createR2DownloadUrl: vi.fn(),
  },
}));

vi.mock("@/lib/prisma", () => ({
  default: prismaMock,
}));

vi.mock("@/lib/social/access", () => ({
  publicSocialPostWhere: accessMock.publicSocialPostWhere,
}));

vi.mock("@/lib/storage/r2", () => ({
  createR2DownloadUrl: storageMock.createR2DownloadUrl,
}));

import { GET } from "@/app/api/social/post-preview/[postId]/route";

function makeContext(postId = "post-123") {
  return {
    params: Promise.resolve({ postId }),
  };
}

describe("Social post preview image API", () => {
  beforeEach(() => {
    vi.clearAllMocks();

    prismaMock.socialPost.findFirst.mockResolvedValue(null);

    storageMock.createR2DownloadUrl.mockResolvedValue(
      "https://storage.example.com/signed-image.jpg",
    );
  });

  it("returns 404 for an empty post ID", async () => {
    const response = await GET(
      new Request("http://localhost/api/social/post-preview/"),
      makeContext(" "),
    );

    expect(response.status).toBe(404);
    expect(prismaMock.socialPost.findFirst).not.toHaveBeenCalled();
  });

  it("uses the shared public visibility predicate", async () => {
    await GET(
      new Request("http://localhost/api/social/post-preview/post-123"),
      makeContext(),
    );

    expect(prismaMock.socialPost.findFirst).toHaveBeenCalledWith(
      expect.objectContaining({
        where: {
          AND: [
            accessMock.publicSocialPostWhere,
            { id: "post-123" },
          ],
        },
      }),
    );
  });

  it("does not restrict public posts based on profile privacy", async () => {
    expect(accessMock.publicSocialPostWhere).toEqual({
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
    });

    expect(
      accessMock.publicSocialPostWhere.author.is.socialProfile.is,
    ).not.toHaveProperty("isPrivate");
  });

  it("returns 404 and does not sign an image for an inaccessible post", async () => {
    prismaMock.socialPost.findFirst.mockResolvedValue(null);

    const response = await GET(
      new Request("http://localhost/api/social/post-preview/post-123"),
      makeContext(),
    );

    expect(response.status).toBe(404);
    expect(storageMock.createR2DownloadUrl).not.toHaveBeenCalled();
  });

  it("returns 404 when an accessible post has no attached image", async () => {
    prismaMock.socialPost.findFirst.mockResolvedValue({
      media: [],
    });

    const response = await GET(
      new Request("http://localhost/api/social/post-preview/post-123"),
      makeContext(),
    );

    expect(response.status).toBe(404);
    expect(storageMock.createR2DownloadUrl).not.toHaveBeenCalled();
  });

  it("redirects to a signed image URL for an eligible public post", async () => {
    prismaMock.socialPost.findFirst.mockResolvedValue({
      media: [
        {
          media: {
            storageKey: "social-posts/public-image.jpg",
          },
        },
      ],
    });

    const response = await GET(
      new Request("http://localhost/api/social/post-preview/post-123"),
      makeContext(),
    );

    expect(response.status).toBe(302);
    expect(response.headers.get("location")).toBe(
      "https://storage.example.com/signed-image.jpg",
    );

    expect(storageMock.createR2DownloadUrl).toHaveBeenCalledWith(
      "social-posts/public-image.jpg",
    );

    expect(response.headers.get("cache-control")).toBe(
      "private, no-store",
    );

    expect(response.headers.get("referrer-policy")).toBe(
      "no-referrer",
    );
  });

  it("serves the preview image for a public post from a private profile", async () => {
    prismaMock.socialPost.findFirst.mockResolvedValue({
      media: [
        {
          media: {
            storageKey: "social-posts/private-profile-public-image.jpg",
          },
        },
      ],
    });

    const response = await GET(
      new Request("http://localhost/api/social/post-preview/post-123"),
      makeContext(),
    );

    expect(response.status).toBe(302);

    expect(response.headers.get("location")).toBe(
      "https://storage.example.com/signed-image.jpg",
    );

    expect(storageMock.createR2DownloadUrl).toHaveBeenCalledWith(
      "social-posts/private-profile-public-image.jpg",
    );
  });
});
